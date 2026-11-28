const fs = require('fs');
const path = require('path');
const { withAndroidManifest, withDangerousMod, withStringsXml, AndroidConfig } = require('expo/config-plugins');

/**
 * Private mode: an optional neutral launcher icon ("Focus") for shared phones.
 * The launcher entry moves from MainActivity to two activity-aliases; the app switches which one is
 * enabled (modules/reel-guard setNeutralIcon). Deep links and notifications still open MainActivity.
 * Notifications and Android settings keep the real app name: only the home-screen icon changes.
 */
const DEFAULT_ALIAS = '.MainDefault';
const NEUTRAL_ALIAS = '.MainNeutral';

const launcherFilter = () => ({
  action: [{ $: { 'android:name': 'android.intent.action.MAIN' } }],
  category: [{ $: { 'android:name': 'android.intent.category.LAUNCHER' } }],
});

const isLauncher = (filter) =>
  (filter.action ?? []).some((a) => a.$['android:name'] === 'android.intent.action.MAIN') &&
  (filter.category ?? []).some((c) => c.$['android:name'] === 'android.intent.category.LAUNCHER');

function withAliases(config) {
  return withAndroidManifest(config, (cfg) => {
    const app = AndroidConfig.Manifest.getMainApplicationOrThrow(cfg.modResults);
    const main = app.activity?.find((a) => a.$['android:name'] === '.MainActivity');
    if (!main) throw new Error('withNeutralIcon: .MainActivity not found');
    main['intent-filter'] = (main['intent-filter'] ?? []).filter((f) => !isLauncher(f));
    const base = { 'android:targetActivity': '.MainActivity', 'android:exported': 'true' };
    app['activity-alias'] = [
      ...(app['activity-alias'] ?? []).filter((a) => ![DEFAULT_ALIAS, NEUTRAL_ALIAS].includes(a.$['android:name'])),
      {
        $: { ...base, 'android:name': DEFAULT_ALIAS, 'android:enabled': 'true', 'android:icon': '@mipmap/ic_launcher', 'android:roundIcon': '@mipmap/ic_launcher_round', 'android:label': '@string/app_name' },
        'intent-filter': [launcherFilter()],
      },
      {
        $: { ...base, 'android:name': NEUTRAL_ALIAS, 'android:enabled': 'false', 'android:icon': '@drawable/ic_neutral', 'android:roundIcon': '@drawable/ic_neutral', 'android:label': '@string/neutral_name' },
        'intent-filter': [launcherFilter()],
      },
    ];
    return cfg;
  });
}

function withLabel(config) {
  return withStringsXml(config, (cfg) => {
    cfg.modResults = AndroidConfig.Strings.setStringItem([{ $: { name: 'neutral_name', translatable: 'false' }, _: 'Focus' }], cfg.modResults);
    return cfg;
  });
}

// A calm ring with a dot: no hint of the app's purpose. Adaptive on Android 8+, plain vector before.
const FOREGROUND = `<vector xmlns:android="http://schemas.android.com/apk/res/android" android:width="108dp" android:height="108dp" android:viewportWidth="108" android:viewportHeight="108">
  <path android:fillColor="#00000000" android:strokeColor="#FFFFFF" android:strokeWidth="5" android:pathData="M54,34a20,20 0,1 1,0 40a20,20 0,1 1,0 -40z"/>
  <path android:fillColor="#FFFFFF" android:pathData="M54,48a6,6 0,1 1,0 12a6,6 0,1 1,0 -12z"/>
</vector>
`;
const ADAPTIVE = `<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
  <background android:drawable="@color/neutral_icon_bg"/>
  <foreground android:drawable="@drawable/ic_neutral_fg"/>
  <monochrome android:drawable="@drawable/ic_neutral_fg"/>
</adaptive-icon>
`;
const LEGACY = `<layer-list xmlns:android="http://schemas.android.com/apk/res/android">
  <item><shape android:shape="oval"><solid android:color="#3A4A5C"/></shape></item>
  <item android:drawable="@drawable/ic_neutral_fg"/>
</layer-list>
`;
const COLORS = `<resources>
  <color name="neutral_icon_bg">#3A4A5C</color>
</resources>
`;

function withIconFiles(config) {
  return withDangerousMod(config, [
    'android',
    (cfg) => {
      const res = path.join(cfg.modRequest.platformProjectRoot, 'app/src/main/res');
      const write = (rel, text) => {
        fs.mkdirSync(path.dirname(path.join(res, rel)), { recursive: true });
        fs.writeFileSync(path.join(res, rel), text);
      };
      write('drawable/ic_neutral_fg.xml', FOREGROUND);
      write('drawable/ic_neutral.xml', LEGACY);
      write('drawable-anydpi-v26/ic_neutral.xml', ADAPTIVE);
      write('values/neutral_icon.xml', COLORS);
      return cfg;
    },
  ]);
}

module.exports = function withNeutralIcon(config) {
  return withIconFiles(withLabel(withAliases(config)));
};
