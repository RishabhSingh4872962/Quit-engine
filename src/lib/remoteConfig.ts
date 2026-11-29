import { fetchAndActivate, getRemoteConfig, getValue } from '@react-native-firebase/remote-config';
import { reportError } from './telemetry';

/**
 * Values that can be changed from the Firebase console without an app update.
 * The app always works with these defaults, even offline or before the first fetch.
 */
const DEFAULTS = {
  cloud_backup_enabled: true, // kill switch for the backup feature
  breathing_rounds: 4, // rounds in the urge breathing exercise
  paywall_after_onboarding: true, // offer Premium once after onboarding (only if it has value for the user)
  reel_rules: '', // JSON detection rules for the reel counter; '' = built-in (see modules/reel-guard)
  media_catalog: '', // JSON array of extra sounds, music, guided audio and videos (see src/media/catalog.ts)
  learn_decks: '', // JSON array of extra question decks for "Learn instead" (see src/learn/decks.ts)
  adult_domains: '', // JSON array of extra adult site domains to block in browsers (see src/lib/adult.ts)
  exam_dates: '', // JSON object of officially announced exam dates, e.g. {"neet": "2027-05-02"} (see src/lib/exam.ts)
};

export function initRemoteConfig() {
  const rc = getRemoteConfig();
  rc.defaultConfig = DEFAULTS;
  rc.settings = {
    minimumFetchIntervalMillis: __DEV__ ? 0 : 12 * 60 * 60 * 1000,
    fetchTimeoutMillis: 10_000,
  };
  // New values apply from the next time they are read; nothing waits on this.
  fetchAndActivate(rc).catch((e) => reportError(e, 'remote config fetch'));
}

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Math.round(n)));

export const remote = {
  cloudBackupEnabled: () => getValue(getRemoteConfig(), 'cloud_backup_enabled').asBoolean(),
  reelRules: () => getValue(getRemoteConfig(), 'reel_rules').asString(),
  mediaCatalog: () => getValue(getRemoteConfig(), 'media_catalog').asString(),
  learnDecks: () => getValue(getRemoteConfig(), 'learn_decks').asString(),
  adultDomains: () => getValue(getRemoteConfig(), 'adult_domains').asString(),
  examDates: () => getValue(getRemoteConfig(), 'exam_dates').asString(),
  paywallAfterOnboarding: () => getValue(getRemoteConfig(), 'paywall_after_onboarding').asBoolean(),
  breathingRounds: () => clamp(getValue(getRemoteConfig(), 'breathing_rounds').asNumber() || 4, 1, 10),
};
