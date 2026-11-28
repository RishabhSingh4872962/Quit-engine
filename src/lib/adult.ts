import { Linking } from 'react-native';
import { useMMKVBoolean } from 'react-native-mmkv';
import ReelGuard from '../../modules/reel-guard';
import i18n from '../i18n';
import { remote } from './remoteConfig';
import { storage } from './storage';
import { reportError } from './telemetry';

/**
 * Adult content (habit "porn"), Android extras, both optional:
 * - Block adult sites in browsers: the reel service reads the browser's address bar (only that, and
 *   not while the user types) and goes Back with a short note when the site is on the block list
 *   (built in natively, plus Remote Config `adult_domains`). On the phone only: addresses are never
 *   stored or sent. Needs the reel service and its own consent.
 * - Private DNS: Android's own setting filters adult sites in every app and browser with a family
 *   DNS. Apps can't set it, so we show where it is and what to type.
 * Nothing here goes to analytics.
 */

const KEY = 'adult.block';
/** Cloudflare's family DNS (blocks adult content and malware), for Android's "Private DNS" setting. */
export const FAMILY_DNS = 'family.cloudflare-dns.com';

export const readAdultBlock = () => storage.getBoolean(KEY) ?? false;
export const useAdultBlock = () => useMMKVBoolean(KEY, storage)[0] ?? false;

/** Remote extra domains: a JSON array of strings like "example.com". */
function extraDomains(): string[] {
  try {
    const v: unknown = JSON.parse(remote.adultDomains() || '[]');
    return Array.isArray(v) ? v.filter((d): d is string => typeof d === 'string' && /^[a-z0-9.-]{3,80}$/.test(d)).slice(0, 2000) : [];
  } catch {
    return [];
  }
}

/** Sends the setting, the extra domains and the note text (app language) to the native service. */
export function syncAdultBlock() {
  try {
    if (!ReelGuard) return;
    ReelGuard.setAdult(readAdultBlock() ? JSON.stringify({ extra: extraDomains(), note: i18n.t('adult.blockedNote') }) : null);
  } catch (e) {
    reportError(e, 'adult block sync');
  }
}

export function setAdultBlock(on: boolean) {
  storage.set(KEY, on);
  syncAdultBlock();
}

/** Opens Android's network settings, where "Private DNS" lives (its exact place differs by phone). */
export const openNetworkSettings = () =>
  Linking.sendIntent('android.settings.WIRELESS_SETTINGS').catch(() => Linking.openSettings());
