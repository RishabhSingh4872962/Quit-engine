import { useEffect, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';
import { useMMKVBoolean, useMMKVNumber } from 'react-native-mmkv';
import * as LocalAuthentication from 'expo-local-authentication';
import ReelGuard from '../../modules/reel-guard';
import i18n from '../i18n';
import { storage } from './storage';
import { reportError } from './telemetry';

/**
 * Private mode, for shared phones: an app lock (fingerprint, face or the phone's screen lock) and a
 * blank card in recent apps. All on the phone; nothing goes to analytics.
 */

const LOCK_KEY = 'privacy.lock';
const AFTER_KEY = 'privacy.lockAfter'; // seconds in the background before it locks again
const RECENTS_KEY = 'privacy.hideRecents';
export const LOCK_AFTER_OPTIONS = [0, 60, 300] as const;

export const readLock = () => storage.getBoolean(LOCK_KEY) ?? false;
export const useLock = () => useMMKVBoolean(LOCK_KEY, storage)[0] ?? false;
export const useLockAfter = () => useMMKVNumber(AFTER_KEY, storage)[0] ?? 60;
export const setLockAfter = (seconds: number) => storage.set(AFTER_KEY, seconds);
export const useHideRecents = () => useMMKVBoolean(RECENTS_KEY, storage)[0] ?? false;

/** Recent apps can hide the app's screen on Android 13+. */
export const recentsHidingAvailable = Platform.OS === 'android' && typeof Platform.Version === 'number' && Platform.Version >= 33;

/** The phone has a screen lock (PIN, pattern, password or biometrics) the app can ask for. */
export async function canLock() {
  try {
    return (await LocalAuthentication.getEnrolledLevelAsync()) !== LocalAuthentication.SecurityLevel.NONE;
  } catch {
    return false;
  }
}

let authenticating = false; // the system prompt (or PIN screen) is up: leaving for it must not re-lock

/** Asks for the fingerprint, face or screen lock. True if the person passed. */
export async function authenticate(): Promise<boolean> {
  authenticating = true;
  try {
    const r = await LocalAuthentication.authenticateAsync({
      promptMessage: i18n.t('privacy.prompt'),
      cancelLabel: i18n.t('common.cancel'),
      disableDeviceFallback: false, // PIN or pattern works too
    });
    return r.success;
  } catch (e) {
    reportError(e, 'app lock');
    return false;
  } finally {
    authenticating = false;
  }
}

/** Turning the lock on asks once, so nobody locks themselves out with a lock they can't pass. */
export async function setLock(on: boolean) {
  if (on && !(await authenticate())) return false;
  storage.set(LOCK_KEY, on);
  return true;
}

/** The plain "Focus" home-screen icon instead of Quit Engine's (Android). Read from the system. */
export function readNeutralIcon() {
  try {
    return ReelGuard?.isNeutralIcon() ?? false;
  } catch {
    return false;
  }
}

export function setNeutralIcon(on: boolean) {
  try {
    return ReelGuard?.setNeutralIcon(on) ?? false;
  } catch (e) {
    reportError(e, 'neutral icon');
    return false;
  }
}

export function setHideRecents(on: boolean) {
  storage.set(RECENTS_KEY, on);
  applyHideRecents();
}

/** Applies "hide in recent apps" to the current screen (again after the app comes back). */
export function applyHideRecents() {
  if (!recentsHidingAvailable) return;
  try {
    ReelGuard?.setRecentsHidden(storage.getBoolean(RECENTS_KEY) ?? false);
  } catch (e) {
    reportError(e, 'hide recents');
  }
}

/**
 * App-wide: locked at a cold start when the lock is on, and again after the app has been in the
 * background longer than the chosen time. Unlocking asks the system prompt.
 */
export function useAppLock() {
  const [locked, setLocked] = useState(readLock);
  const lockOn = useLock();
  const hiddenAt = useRef<number | null>(null);

  useEffect(() => {
    applyHideRecents();
    const sub = AppState.addEventListener('change', (s) => {
      if (authenticating) return;
      if (s === 'background') hiddenAt.current = Date.now();
      if (s !== 'active') return;
      applyHideRecents();
      const away = hiddenAt.current === null ? 0 : Date.now() - hiddenAt.current;
      hiddenAt.current = null;
      const after = (storage.getNumber(AFTER_KEY) ?? 60) * 1000;
      if (readLock() && away >= Math.max(after, 1)) setLocked(true);
    });
    return () => sub.remove();
  }, []);

  const unlock = async () => {
    // The phone's screen lock was removed since: nothing left to ask for, so the app lock turns off
    // instead of shutting the owner out (removing a screen lock itself needs that lock).
    if (!(await canLock())) {
      storage.set(LOCK_KEY, false);
      return setLocked(false);
    }
    if (await authenticate()) setLocked(false);
  };
  return { locked: locked && lockOn, unlock };
}
