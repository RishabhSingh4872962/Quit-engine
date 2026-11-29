import { HabitId } from '../habits/types';
import { requestPermission, syncNotifications } from './notifications';
import {
  storage,
  CheckinPref,
  readActive,
  readScreenTimeOff,
  readState,
  readTracked,
  writeActive,
  writeCheckin,
  writeDailySpend,
  writeMilestoneAlerts,
  writePaywallOffered,
  writeScreenTimeOff,
  writeState,
  writeTracked,
} from './storage';
import { streakDays } from './streak';
import { HABITS } from '../habits';
import { BlockPrefs, syncReelBlock, writeBlock } from './blocking';
import { GatePrefs, syncGate, writeGate } from './gate';
import { addUrge, checkInDay, clearJournal, NOTE_MAX, writeDay } from './journal';
import { publishBuddyStatus } from './buddy';
import { endFocusDnd, startFocusDnd } from './dnd';
import { addCare, CARE } from './companion';
import { earnReels, readEarned } from './earn';
import {
  addFocusMinutes,
  focusedMinutes,
  focusEnd,
  FocusPlan,
  FocusPrefs,
  readFocusPrefs,
  readSession,
  sessionMode,
  writeExactAsked,
  writeFocusDone,
  writeFocusPrefs,
  writeSession,
} from './focus';
import {
  addReelExtraToday,
  dayTotals,
  endOfDay,
  localDay,
  openReelSettings,
  readReelDays,
  readReelLimit,
  reelCounterAvailable,
  resetReelPausesToday,
  syncReelLimit,
  writeReelBubble,
  writeReelConsent,
  writeReelLimit,
  writeWebReels,
} from './reels';
import { shareFocus, syncRoomPresence } from './rooms';
import { track } from './telemetry';
import { updateStreakWidget } from '../widget';

const BASE_DAY_KEY = 'reels.baseDay';
const BASE_COUNT_KEY = 'reels.baseCount';

/** Remembers today's reel count, so the streak check only counts reels watched after now (today). */
function markReelBase() {
  const today = readReelDays(1).at(-1);
  const apps = Object.values(HABITS).flatMap((h) => h.reelApps?.map((a) => a.id) ?? []);
  storage.set(BASE_DAY_KEY, localDay(Date.now()));
  storage.set(BASE_COUNT_KEY, dayTotals(today, apps).count);
}

/** Every change to habit progress goes through here, so side effects (notifications, sync) have one home. */
export const actions = {
  /** End of onboarding or "add a habit": save answers, start tracking, and show the first new habit. */
  addHabits(entries: { id: HabitId; quizAnswers: Record<string, number> }[]) {
    if (!entries.length) return;
    for (const { id, quizAnswers } of entries) writeState(id, { quizAnswers });
    const tracked = readTracked();
    const next = [...tracked, ...entries.map((e) => e.id).filter((id) => !tracked.includes(id))];
    writeTracked(next);
    writeActive(entries[0].id);
    track(tracked.length ? 'habit_added' : 'onboarding_complete', { habit_count: next.length });
    updateStreakWidget();
  },

  /** Stops tracking a habit. Its data is kept, so adding it back restores the streak. */
  removeHabit(id: HabitId) {
    const remaining = readTracked().filter((h) => h !== id);
    if (!remaining.length) return; // always keep at least one
    writeTracked(remaining);
    if (readActive() === undefined || readActive() === id) writeActive(remaining[0]);
    track('habit_removed', { habit_count: remaining.length });
    void syncNotifications();
    updateStreakWidget();
  },

  setActive(id: HabitId) {
    writeActive(id);
    updateStreakWidget(); // the widget follows the selected habit
  },

  async startStreak(id: HabitId) {
    writeState(id, { streakStart: Date.now(), celebrated: 0 });
    if (HABITS[id].reelApps) markReelBase(); // reels already watched today don't count against the new streak
    track('streak_started');
    updateStreakWidget();
    // Ask at a meaningful moment rather than on first launch.
    await requestPermission();
    await syncNotifications();
  },

  /** A slip, now or (for automatic reel-limit slips found later) at the end of an earlier day. */
  relapse(id: HabitId, now = Date.now()) {
    const s = readState(id);
    const days = streakDays(s.streakStart, now);
    writeState(id, {
      relapses: [...s.relapses, now],
      streakStart: now,
      bestStreakDays: Math.max(s.bestStreakDays, days),
      pastDaysFree: s.pastDaysFree + days, // the days still count
      celebrated: 0,
    });
    track('slip_logged');
    void publishBuddyStatus(); // days on track changed
    void syncNotifications();
    updateStreakWidget();
  },

  /** The urge passed after the exercise. The diary part (trigger, strength) stays on the phone. */
  resistUrge(id: HabitId, diary: { trigger?: string; strength?: number } = {}) {
    writeState(id, { urgesResisted: readState(id).urgesResisted + 1 });
    addUrge(id, { at: Date.now(), ...diary });
    addCare(CARE.urge);
    track('urge_exercise_done');
  },

  /** Money saved: what the habit cost a day (₹). Phone only, no analytics. */
  setDailySpend(id: HabitId, rupees: number) {
    writeDailySpend(id, rupees);
  },

  /** Today's promise (Home). */
  pledge(id: HabitId) {
    writeDay(id, localDay(Date.now()), { pledgedAt: Date.now() });
    addCare(CARE.pledge);
    track('pledge_made');
  },

  /** Evening check-in: mood, promise kept, a private note. Only the fact that it happened is counted. */
  checkIn(id: HabitId, entry: { mood?: number; kept?: boolean; note?: string }) {
    const note = entry.note?.trim().slice(0, NOTE_MAX);
    writeDay(id, checkInDay(Date.now()), { mood: entry.mood, kept: entry.kept, note: note || undefined, checkedAt: Date.now() });
    addCare(CARE.checkin);
    track('checkin_done');
    void publishBuddyStatus(); // "kept their promise" for my buddy
  },

  /** Deletes this habit's urge diary, promises and check-ins from the phone. The streak stays. */
  clearJournal(id: HabitId) {
    clearJournal(id);
  },

  markCelebrated(id: HabitId, milestone: number) {
    writeState(id, { celebrated: milestone });
    track('milestone_reached', { days: milestone });
  },

  /** Daily reel limit (0 = off). The native service nudges and pauses based on it. */
  setReelLimit(limit: number) {
    writeReelLimit(limit);
    syncReelLimit();
    resetPausesKeepEarned(); // a new limit means fresh rules for today
    markReelBase(); // reels already watched today don't count against the new limit
  },

  /** Reel blocking rules (Premium). The Blocking screen enforces Strict mode before calling this. */
  setReelBlock(patch: Partial<BlockPrefs>) {
    writeBlock(patch);
    syncReelBlock();
  },

  /** Count Shorts/Reels opened in browsers too (the Settings switch asks for consent first). */
  setWebReels(on: boolean) {
    writeWebReels(on);
    syncReelLimit();
  },

  /** Live counter bubble while watching reels. */
  setReelBubble(on: boolean) {
    writeReelBubble(on);
    syncReelLimit();
  },

  /** Undo "No more pauses today". */
  resumeReelPauses() {
    resetPausesKeepEarned();
  },

  /**
   * Automatic reel-free streak: a day over the daily limit ends the streak of each tracked habit
   * that counts reels. Checked when the app opens; recorded once per day. On the day the streak
   * starts or the limit changes, only reels after that moment count (see markReelBase).
   */
  checkReelLimit() {
    const limit = readReelLimit();
    if (!limit || !reelCounterAvailable) return;
    const days = readReelDays(60);
    const today = localDay(Date.now());
    for (const id of readTracked()) {
      const apps = HABITS[id].reelApps?.map((a) => a.id);
      const s = readState(id);
      if (!apps || s.streakStart === null) continue;
      const startDay = localDay(s.streakStart);
      const lastSlip = storage.getString(`reels.slipDay.${id}`) ?? '';
      for (let i = days.length - 1; i >= 0; i--) {
        const d = days[i];
        if (d.day < startDay || d.day <= lastSlip) break;
        const before = d.day === storage.getString(BASE_DAY_KEY) ? storage.getNumber(BASE_COUNT_KEY) ?? 0 : 0;
        if (dayTotals(d, apps).count - before <= limit + readEarned(d.day)) continue; // earned reels don't count
        storage.set(`reels.slipDay.${id}`, d.day);
        this.relapse(id, d.day === today ? Date.now() : endOfDay(d.day));
        break;
      }
    }
  },

  /** Agreed on the reel-counter disclosure: remember consent, then open Accessibility settings. */
  agreeToReelCounting() {
    writeReelConsent();
    openReelSettings();
  },

  /** The after-onboarding Premium offer is shown at most once. */
  markPaywallOffered() {
    writePaywallOffered();
  },

  /** Count (or stop counting) an app in Reels screen time. No analytics: it would hint at the habit. */
  setScreenTimeApp(packageId: string, counted: boolean) {
    const off = readScreenTimeOff().filter((p) => p !== packageId);
    writeScreenTimeOff(counted ? off : [...off, packageId]);
  },

  async setCheckin(patch: Partial<CheckinPref>) {
    writeCheckin(patch);
    if (patch.enabled) await requestPermission();
    await syncNotifications();
  },

  async setMilestoneAlerts(on: boolean) {
    writeMilestoneAlerts(on);
    if (on) await requestPermission();
    await syncNotifications();
  },

  /**
   * Starts a focus session. With blockReels (Premium) the reel service blocks reels until it ends.
   * `endsAt` lines the end up with a room's round (the start moves back by under a minute).
   * `earn`: reels added to today's limit if the session is completed (pause screen).
   */
  startFocus(plan: FocusPlan, blockReels: boolean, opts: { endsAt?: number; earn?: number } = {}) {
    writeFocusDone(null);
    const { tag, subject, dnd } = readFocusPrefs();
    const session = {
      startedAt: opts.endsAt ? opts.endsAt - plan.minutes * 60_000 : Date.now(),
      blockReels,
      ...plan,
      ...(tag ? { tag } : {}),
      ...(opts.earn ? { earn: opts.earn } : {}),
      ...(subject ? { subject } : {}),
    };
    // Silence notifications until the end (the native side turns it off just before, even if the app is closed).
    writeSession({ ...session, ...(dnd && startFocusDnd(focusEnd(session)) ? { dnd: true } : {}) });
    armFocusTimer();
    syncReelBlock();
    syncRoomPresence(); // "focusing · N min left" in the room I'm in
    void syncNotifications(); // "focus complete" alert at the end
    track('focus_started', { minutes: plan.minutes, mode: plan.mode });
  },

  /**
   * Ends the session now. The minutes so far still count. Stopping a stopwatch is how it's meant to
   * end, so that counts as finished; a timer or pomodoro ended early does not get a room post.
   */
  endFocus() {
    const s = readSession();
    if (!s) return;
    const now = Date.now();
    const minutes = focusedMinutes(s, now);
    const complete = sessionMode(s) === 'stopwatch' && minutes > 0;
    addFocusMinutes(now, minutes, s.subject);
    addCare(Math.floor(minutes / CARE.focusPer));
    writeFocusDone(minutes > 0 ? { minutes, complete } : null);
    finishFocus();
    void shareFocus(minutes, complete, s.subject);
    if (complete) track('focus_completed', { minutes, mode: 'stopwatch' });
  },

  /**
   * Completes the session once its time is up (call on app start/resume and from the timer).
   * JS timers don't run in the background, so the OS notification covers the exact moment.
   */
  checkFocus() {
    const s = readSession();
    if (!s) return;
    if (Date.now() < focusEnd(s)) return armFocusTimer();
    const minutes = focusedMinutes(s, focusEnd(s)); // pomodoro: focus rounds only
    addFocusMinutes(focusEnd(s), minutes, s.subject);
    addCare(Math.floor(minutes / CARE.focusPer));
    const earned = s.earn ? earnReels(s.earn) : 0; // only a completed session earns
    writeFocusDone({ minutes, complete: true, ...(earned ? { earned } : {}) });
    finishFocus();
    void shareFocus(minutes, true, s.subject); // "finished a 50-min session" in the room, + leaderboards
    track('focus_completed', { minutes, mode: sessionMode(s) });
  },

  /** "Pause before opening": which apps, breath length and grace time. */
  setGate(patch: Partial<GatePrefs>) {
    writeGate(patch);
    syncGate();
  },

  /** The "end sessions on time?" question is asked at most once. */
  markExactAlarmsAsked() {
    writeExactAsked();
  },

  dismissFocusDone() {
    writeFocusDone(null);
  },

  setFocusPrefs(patch: Partial<FocusPrefs>) {
    writeFocusPrefs(patch);
    if ('goal' in patch) syncReelBlock(); // "study first" depends on the daily goal
  },
};

let focusTimer: ReturnType<typeof setTimeout> | null = null;

/**
 * Completes the session on time while the app is open. Hops of at most a minute instead of one
 * long timer (long timers are unreliable on Android); checkFocus re-arms until the end.
 */
function armFocusTimer() {
  if (focusTimer) clearTimeout(focusTimer);
  const s = readSession();
  const wait = s ? focusEnd(s) - Date.now() + 250 : 0;
  focusTimer = s ? setTimeout(() => actions.checkFocus(), Math.max(0, Math.min(wait, 60_000))) : null;
}

/** Clears today's pause state in the service ("5 more", pauses off); reels earned today stay added. */
function resetPausesKeepEarned() {
  resetReelPausesToday();
  const earned = readEarned(localDay(Date.now()));
  if (earned) addReelExtraToday(earned);
}

function finishFocus() {
  writeSession(null);
  endFocusDnd(); // no-op unless we turned it on
  void publishBuddyStatus(); // focus minutes today
  armFocusTimer();
  syncReelBlock(); // lifts the focus block (other blocking rules stay)
  syncRoomPresence();
  void syncNotifications(); // drops the pending "focus complete" alert
}
