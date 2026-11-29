import { useMMKVBoolean, useMMKVNumber, useMMKVString } from 'react-native-mmkv';
import { storage } from './storage';

/**
 * Unlock key (Brick-style friction): a QR code the person prints or keeps on another device somewhere
 * they'd have to walk to. When they choose, "keep scrolling" on the pause screen (5 more, no more
 * pauses today) and ending Strict mode early need a scan of it. The secret never leaves the phone;
 * losing the key is fine: turn the option off (not while Strict mode holds; Android settings always work).
 */

const SECRET_KEY = 'unlockKey.secret';
const FOR_MORE_KEY = 'unlockKey.forMore';
const FOR_STRICT_KEY = 'unlockKey.forStrict';
const STRICT_OPEN_KEY = 'unlockKey.strictOpenUntil';
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export const keyPayload = (secret: string) => `quitengine-key:1:${secret}`;

export const readKeySecret = () => storage.getString(SECRET_KEY);
export const useKeySecret = () => useMMKVString(SECRET_KEY, storage)[0];
export const readKeyForMore = () => !!readKeySecret() && (storage.getBoolean(FOR_MORE_KEY) ?? true);
export const useKeyForMore = () => useMMKVBoolean(FOR_MORE_KEY, storage)[0] ?? true;
export const readKeyForStrict = () => !!readKeySecret() && (storage.getBoolean(FOR_STRICT_KEY) ?? true);
export const useKeyForStrict = () => useMMKVBoolean(FOR_STRICT_KEY, storage)[0] ?? true;
export const setKeyForMore = (on: boolean) => storage.set(FOR_MORE_KEY, on);
export const setKeyForStrict = (on: boolean) => storage.set(FOR_STRICT_KEY, on);

/** A new random key (an older printed one stops working). */
export function createKey() {
  const secret = Array.from({ length: 20 }, () => ALPHABET[Math.floor(Math.random() * ALPHABET.length)]).join('');
  storage.set(SECRET_KEY, secret);
  return secret;
}

export function removeKey() {
  for (const k of [SECRET_KEY, STRICT_OPEN_KEY]) storage.remove(k);
}

/** Whether scanned QR text is this phone's key. */
export const isMyKey = (data: string) => {
  const secret = readKeySecret();
  return !!secret && data.trim() === keyPayload(secret);
};

/** Strict mode was opened with the key until this time (the end of the reel-free time running then). */
export const readStrictOpenUntil = () => storage.getNumber(STRICT_OPEN_KEY) ?? 0;
export const openStrictUntil = (until: number) => storage.set(STRICT_OPEN_KEY, until);
/** Re-renders when the key opens Strict mode (screens that show the lock call this). */
export const useStrictOpenUntil = () => useMMKVNumber(STRICT_OPEN_KEY, storage)[0] ?? 0;
