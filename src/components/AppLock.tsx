import React, { useEffect, useRef } from 'react';
import { BackHandler, StyleSheet, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { useColors } from '../theme';
import { AppText } from './AppText';
import { Button } from './Button';
import { GlowMark } from './GlowMark';

/**
 * Covers the whole app while it is locked (private mode). Neutral on purpose: no habit, no numbers.
 * Asks for the fingerprint, face or screen lock right away; the button asks again.
 */
export function AppLock({ onUnlock }: { onUnlock: () => void }) {
  const { t } = useTranslation();
  const c = useColors();
  const insets = useSafeAreaInsets();
  const asked = useRef(false);

  // Back must not reach the screens behind the lock (it would quietly navigate them).
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => true);
    return () => sub.remove();
  }, []);

  useEffect(() => {
    if (asked.current) return;
    asked.current = true;
    onUnlock();
  }, [onUnlock]);

  return (
    <Animated.View
      entering={FadeIn.duration(150)}
      style={[StyleSheet.absoluteFill, s.root, { backgroundColor: c.bg, paddingBottom: insets.bottom + 24 }]}
      accessibilityViewIsModal
    >
      <View style={s.center}>
        <GlowMark icon="lock-closed" size={96} style={s.mark} />
        <AppText variant="title" center>{t('privacy.lockedTitle')}</AppText>
        <AppText variant="muted" center>{t('privacy.lockedSub')}</AppText>
      </View>
      <Button icon="finger-print" label={t('privacy.unlock')} onPress={onUnlock} style={s.button} />
    </Animated.View>
  );
}

const s = StyleSheet.create({
  root: { justifyContent: 'space-between', paddingHorizontal: 20, zIndex: 100, elevation: 100 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 6 },
  mark: { marginBottom: 18 },
  button: { alignSelf: 'stretch' },
});
