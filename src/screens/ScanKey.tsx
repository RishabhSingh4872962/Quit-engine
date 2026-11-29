import React, { useEffect, useRef, useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import { BarcodeScanningResult, CameraView, useCameraPermissions } from 'expo-camera';
import * as Haptics from 'expo-haptics';
import { StackActions, StaticScreenProps, useNavigation } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { HABIT_LIST } from '../habits';
import { actions } from '../lib/actions';
import { activeBlockUntil, readBlock } from '../lib/blocking';
import { allowMoreReelsToday, openReelApp, stopPausesToday } from '../lib/reels';
import { isMyKey, openStrictUntil } from '../lib/unlockKey';
import { radius, useColors } from '../theme';
import { AppText } from '../components/AppText';
import { Button } from '../components/Button';
import { IconButton } from '../components/IconButton';
import { Screen } from '../components/Screen';

type Purpose = 'more' | 'stopPauses' | 'strict';
type Props = StaticScreenProps<{ purpose: Purpose; app?: string }>;

/**
 * Scans the unlock key, then does what it was asked for: 5 more reels or no more pauses today (back
 * into the reel app, like the pause screen does), or opens Strict mode until this reel-free time ends.
 * The camera only looks for the QR code: nothing is recorded or saved.
 */
export function ScanKeyScreen({ route }: Props) {
  const { t } = useTranslation();
  const c = useColors();
  const navigation = useNavigation();
  const { purpose, app } = route.params;
  const [permission, requestPermission] = useCameraPermissions();
  const [wrong, setWrong] = useState(false);
  const done = useRef(false);

  useEffect(() => {
    if (permission && !permission.granted && permission.canAskAgain) void requestPermission();
  }, [permission, requestPermission]);

  const onScan = ({ data }: BarcodeScanningResult) => {
    if (done.current) return;
    if (!isMyKey(data)) return setWrong(true);
    done.current = true;
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    if (purpose === 'strict') {
      const until = activeBlockUntil(readBlock());
      if (until) openStrictUntil(until);
      return navigation.goBack();
    }
    if (purpose === 'more') allowMoreReelsToday(5, HABIT_LIST.flatMap((h) => h.reelApps?.map((a) => a.id) ?? []));
    else {
      stopPausesToday();
      actions.checkReelLimit();
    }
    if (app) openReelApp(app);
    navigation.dispatch(StackActions.popTo('Main')); // closes this and the pause screen
  };

  const denied = permission && !permission.granted && !permission.canAskAgain;
  return (
    <Screen edges={['top', 'bottom']} style={s.root}>
      <View style={s.topRow}>
        <AppText variant="title" style={s.flex}>{t('unlockKey.scanTitle')}</AppText>
        <IconButton icon="close" label={t('setup.close')} onPress={navigation.goBack} filled />
      </View>
      <AppText variant="muted">{purpose === 'strict' ? t('unlockKey.scanStrict') : t('unlockKey.scanMore')}</AppText>

      <View style={[s.frame, { borderColor: wrong ? c.danger : c.accent, backgroundColor: c.surface }]}>
        {permission?.granted ? (
          <CameraView
            style={StyleSheet.absoluteFill}
            facing="back"
            barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
            onBarcodeScanned={onScan}
          />
        ) : (
          <View style={s.noCamera}>
            <AppText variant="muted" center>{t('unlockKey.noCamera')}</AppText>
            <Button
              variant="soft"
              icon="camera-outline"
              label={t('unlockKey.allowCamera')}
              onPress={() => (denied ? void Linking.openSettings() : void requestPermission())}
            />
          </View>
        )}
      </View>
      {wrong && <AppText variant="caption" center color={c.danger}>{t('unlockKey.wrong')}</AppText>}
      <AppText variant="caption" center style={s.lost}>{t('unlockKey.lost')}</AppText>
    </Screen>
  );
}

const s = StyleSheet.create({
  root: { gap: 12 },
  flex: { flex: 1 },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  frame: { width: '100%', aspectRatio: 1, borderRadius: radius.xl, borderWidth: 2, overflow: 'hidden', marginTop: 8 },
  noCamera: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, padding: 24 },
  lost: { marginTop: 'auto' },
});
