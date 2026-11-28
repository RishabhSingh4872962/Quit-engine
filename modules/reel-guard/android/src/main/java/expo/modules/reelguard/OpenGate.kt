package expo.modules.reelguard

import android.content.Context
import android.graphics.PixelFormat
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.os.Handler
import android.os.Looper
import android.util.TypedValue
import android.view.Gravity
import android.view.KeyEvent
import android.view.View
import android.view.WindowManager
import android.view.animation.AccelerateDecelerateInterpolator
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView

/**
 * "Pause before opening": a calm full-screen breathing screen when a chosen app comes to the front.
 * Leaving ("Not now", or Back) is possible right away; the way in appears after one breath (longer once
 * the day's open limit is passed), optionally as a "what for?" choice. Also the check-in after some
 * minutes inside the app. Rules the user set up in the app; it never decides for them.
 */
class OpenGate(
  private val ctx: Context,
  private val onChoice: (pkg: String, open: Boolean, reason: Int) -> Unit,
  private val onCheck: (pkg: String, close: Boolean) -> Unit,
) {
  private companion object {
    const val BG = 0xFF0A0A12.toInt() // the app's background, opaque: nothing to tempt behind it
    const val ACCENT = 0xFF6C5CE7.toInt()
    const val TEXT = 0xFFF4F3FA.toInt()
    const val MUTED = 0xFFA3A1B8.toInt()
    const val CHIP = 0xFF1D1D2C.toInt()
    const val BORDER = 0xFF2C2C3E.toInt()
    const val MAX_WAIT_SEC = 60
  }

  private val handler = Handler(Looper.getMainLooper())
  private var root: View? = null
  var pkg: String? = null
    private set
  val showing get() = root != null

  private fun dp(v: Float) = TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v, ctx.resources.displayMetrics).toInt()

  private fun text(value: String, sizeSp: Float, color: Int, bold: Boolean = false) = TextView(ctx).apply {
    text = value
    setTextColor(color)
    setTextSize(TypedValue.COMPLEX_UNIT_SP, sizeSp)
    gravity = Gravity.CENTER
    if (bold) typeface = Typeface.DEFAULT_BOLD
  }

  private fun pill(value: String, filled: Boolean, onClick: () -> Unit) =
    text(value, if (filled) 17f else 15.5f, if (filled) 0xFF1D1B29.toInt() else TEXT, bold = filled).apply {
      background = GradientDrawable().apply {
        cornerRadius = dp(28f).toFloat()
        setColor(if (filled) TEXT else CHIP)
        if (!filled) setStroke(dp(1f), BORDER)
      }
      setPadding(dp(20f), dp(if (filled) 16f else 13f), dp(20f), dp(if (filled) 16f else 13f))
      setOnClickListener { onClick() }
    }

  private fun appName(pkg: String, cfg: GateConfig) = cfg.names[pkg] ?: pkg.substringAfterLast('.').replaceFirstChar { it.uppercase() }

  /** Full-screen overlay; Back runs `onBack`. Content is centred and scrolls on small screens. */
  private fun attach(pkg: String, column: LinearLayout, onBack: () -> Unit): FrameLayout? {
    val frame = object : FrameLayout(ctx) {
      override fun dispatchKeyEvent(event: KeyEvent): Boolean {
        if (event.keyCode == KeyEvent.KEYCODE_BACK) {
          if (event.action == KeyEvent.ACTION_UP) onBack()
          return true
        }
        return super.dispatchKeyEvent(event)
      }
    }.apply { setBackgroundColor(BG) }
    val scroll = ScrollView(ctx).apply { isFillViewport = true }
    val center = FrameLayout(ctx)
    center.addView(column, FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.WRAP_CONTENT, Gravity.CENTER))
    scroll.addView(center, FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT))
    frame.addView(scroll, FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT))
    val params = WindowManager.LayoutParams(
      WindowManager.LayoutParams.MATCH_PARENT,
      WindowManager.LayoutParams.MATCH_PARENT,
      WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY,
      WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
      PixelFormat.TRANSLUCENT,
    )
    try {
      (ctx.getSystemService(Context.WINDOW_SERVICE) as WindowManager).addView(frame, params)
    } catch (e: Exception) {
      return null
    }
    this.pkg = pkg
    root = frame
    frame.requestFocus()
    return frame
  }

  private fun column() = LinearLayout(ctx).apply {
    orientation = LinearLayout.VERTICAL
    gravity = Gravity.CENTER_HORIZONTAL
    setPadding(dp(32f), dp(48f), dp(32f), dp(48f))
  }

  private fun LinearLayout.gap(h: Float) = addView(View(ctx), LinearLayout.LayoutParams(1, dp(h)))
  private fun LinearLayout.wide(v: View) =
    addView(v, LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT))

  fun show(pkg: String, cfg: GateConfig, opensToday: Int) {
    if (showing) return
    val app = appName(pkg, cfg)
    // Past the day's open limit: one more breath for every extra open (at most a minute).
    val over = if (cfg.openLimit > 0) opensToday - cfg.openLimit else 0
    val waitSec = if (over > 0) (cfg.breathSec * (1 + over)).coerceAtMost(MAX_WAIT_SEC) else cfg.breathSec

    val column = column()
    val size = dp(190f)
    val circleBox = FrameLayout(ctx)
    val circle = View(ctx).apply {
      background = GradientDrawable().apply { shape = GradientDrawable.OVAL; setColor(ACCENT) }
      alpha = 0.85f
      scaleX = 0.55f
      scaleY = 0.55f
    }
    circleBox.addView(circle, FrameLayout.LayoutParams(size, size))
    val phase = text(cfg.breatheIn, 20f, TEXT, bold = true)
    val title = text(cfg.title, 26f, TEXT, bold = true)
    val subText = if (over > 0) {
      cfg.overSub.replace("{count}", opensToday.toString()).replace("{limit}", cfg.openLimit.toString())
    } else {
      (if (opensToday == 1) cfg.opensOne else cfg.opensOther).replace("{app}", app).replace("{count}", opensToday.toString())
    }
    val sub = text(subText, 15f, MUTED)
    val stay = pill(cfg.stay, filled = true) { choose(false, -1) }
    // The way in: one quiet link, or the "what for?" choices.
    val way: View = if (cfg.why && cfg.reasons.isNotEmpty()) {
      LinearLayout(ctx).apply {
        orientation = LinearLayout.VERTICAL
        cfg.reasons.forEachIndexed { i, reason ->
          if (i > 0) gap(8f)
          wide(pill(reason, filled = false) { choose(true, i) })
        }
      }
    } else {
      text(cfg.open.replace("{app}", app), 15f, MUTED).apply {
        setPadding(dp(16f), dp(14f), dp(16f), dp(14f))
        setOnClickListener { choose(true, -1) }
      }
    }
    way.visibility = View.GONE // after the breath

    column.addView(title)
    column.gap(8f)
    column.addView(sub)
    column.gap(36f)
    column.addView(circleBox, LinearLayout.LayoutParams(size, size))
    column.gap(20f)
    column.addView(phase)
    column.gap(40f)
    column.wide(stay)
    column.gap(14f)
    column.wide(way)
    val frame = attach(pkg, column) { choose(false, -1) } ?: return

    // Breathe: in for half, out for half, repeating while the screen stays. The handler keeps the
    // rhythm (so the words still change if the system turned animations off); the view animates.
    val half = cfg.breathSec * 500L
    fun breathe(inhale: Boolean) {
      if (root !== frame) return
      phase.text = if (inhale) cfg.breatheIn else cfg.breatheOut
      val target = if (inhale) 1f else 0.55f
      circle.animate().scaleX(target).scaleY(target).setDuration(half).setInterpolator(AccelerateDecelerateInterpolator()).start()
      handler.postDelayed({ breathe(!inhale) }, half)
    }
    breathe(true)
    handler.postDelayed({
      if (root !== frame) return@postDelayed
      title.text = (if (cfg.why) cfg.whyAsk else cfg.ask).replace("{app}", app)
      if (cfg.why) { // make room for the choices: the breathing has done its job
        circleBox.visibility = View.GONE
        phase.visibility = View.GONE
      }
      way.visibility = View.VISIBLE
      way.alpha = 0f
      way.animate().alpha(1f).setDuration(400).start()
    }, waitSec * 1000L)
  }

  /** After some minutes inside the app: "Still doing what you came for?" Close it, or a few more minutes. */
  fun showCheckin(pkg: String, cfg: GateConfig, minutes: Int) {
    if (showing) return
    val app = appName(pkg, cfg)
    val column = column()
    column.addView(text(cfg.checkTitle.replace("{min}", minutes.toString()).replace("{app}", app), 26f, TEXT, bold = true))
    column.gap(10f)
    column.addView(text(cfg.checkSub, 16f, MUTED))
    column.gap(40f)
    column.wide(pill(cfg.checkClose.replace("{app}", app), filled = true) { check(true) })
    column.gap(10f)
    column.wide(pill(cfg.checkMore.replace("{min}", cfg.checkinMin.toString()), filled = false) { check(false) })
    attach(pkg, column) { check(false) }
  }

  fun hide() {
    val view = root ?: return
    root = null
    pkg = null
    handler.removeCallbacksAndMessages(null)
    runCatching { (ctx.getSystemService(Context.WINDOW_SERVICE) as WindowManager).removeView(view) }
  }

  private fun choose(open: Boolean, reason: Int) {
    val p = pkg ?: return
    hide()
    onChoice(p, open, reason)
  }

  private fun check(close: Boolean) {
    val p = pkg ?: return
    hide()
    onCheck(p, close)
  }
}
