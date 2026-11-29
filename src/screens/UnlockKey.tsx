import React, { useRef } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { captureRef } from 'react-native-view-shot';
import * as Sharing from 'expo-sharing';
import { useNavigation } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { strictLocked, useBlock } from '../lib/blocking';
import { useNow } from '../lib/streak';
import { reportError } from '../lib/telemetry';
import {
  createKey,
  keyPayload,
  removeKey,
  setKeyForMore,
  setKeyForStrict,
  useKeyForMore,
  useKeyForStrict,
  useKeySecret,
  useStrictOpenUntil,
} from '../lib/unlockKey';
import { radius } from '../theme';
import { AppText } from '../components/AppText';
import { Button } from '../components/Button';
import { GlowMark } from '../components/GlowMark';
import { Group, Row, RowIcon, rowPad } from '../components/Group';
import { IconButton } from '../components/IconButton';
import { QrCode } from '../components/QrCode';
import { Screen } from '../components/Screen';
import { ToggleRow } from '../components/ToggleRow';

/**
 * The unlock key: make it, save or send it (to print, or to keep on another device), and choose what
 * needs a scan of it. While Strict mode holds, the key can't be changed (like every other rule).
 */
export function UnlockKeyScreen() {
  const { t } = useTranslation();
  const navigation = useNavigation();
  const secret = useKeySecret();
  const forMore = useKeyForMore();
  const forStrict = useKeyForStrict();
  useStrictOpenUntil(); // re-render when the key opens Strict mode
  const locked = strictLocked(useBlock(), useNow());
  const cardRef = useRef<React.ComponentRef<typeof View>>(null);

  const save = async () => {
    try {
      const uri = await captureRef(cardRef, { format: 'png', result: 'tmpfile' });
      await Sharing.shareAsync(uri, { mimeType: 'image/png', dialogTitle: t('unlockKey.save') });
    } catch (e) {
      reportError(e, 'unlock key share');
    }
  };
  const confirm = (title: string, body: string, ok: string, run: () => void, destructive = false) =>
    Alert.alert(title, body, [
      { text: t('common.cancel'), style: 'cancel' },
      { text: ok, style: destructive ? 'destructive' : 'default', onPress: run },
    ]);

  return (
    <Screen scroll edges={['top', 'bottom']}>
      <View style={s.topRow}>
        <AppText variant="title" style={s.flex}>{t('unlockKey.title')}</AppText>
        <IconButton icon="close" label={t('setup.close')} onPress={navigation.goBack} filled />
      </View>

      {!secret ? (
        <View style={s.intro}>
          <GlowMark icon="key" size={96} style={s.mark} />
          <AppText variant="heading" center>{t('unlockKey.introTitle')}</AppText>
          <AppText variant="muted" center>{t('unlockKey.introBody')}</AppText>
          <Button icon="qr-code-outline" label={t('unlockKey.make')} onPress={() => createKey()} style={s.wide} />
        </View>
      ) : (
        <>
          <View style={s.keyWrap}>
            <View ref={cardRef} collapsable={false} style={s.keyCard}>
              <QrCode value={keyPayload(secret)} size={220} />
              <AppText style={s.keyLabel} color="#1D1B29">{t('unlockKey.printLabel')}</AppText>
            </View>
          </View>
          <AppText variant="muted" center style={s.steps}>{t('unlockKey.steps')}</AppText>
          <Button variant="soft" icon="share-outline" label={t('unlockKey.save')} onPress={() => void save()} style={s.saveButton} />
          {locked && <AppText variant="caption" center style={s.locked}>{t('unlockKey.lockedNote')}</AppText>}

          <View pointerEvents={locked ? 'none' : 'auto'} style={locked && s.dim}>
            <Group>
              <ToggleRow
                leading={<RowIcon icon="play-forward-outline" />}
                title={t('unlockKey.forMore')}
                sub={t('unlockKey.forMoreSub')}
                value={forMore}
                onChange={setKeyForMore}
                style={rowPad}
              />
              <ToggleRow
                leading={<RowIcon icon="lock-closed-outline" />}
                title={t('unlockKey.forStrict')}
                sub={t('unlockKey.forStrictSub')}
                value={forStrict}
                onChange={setKeyForStrict}
                style={rowPad}
              />
            </Group>
            <Group>
              <Row
                icon="refresh-outline"
                title={t('unlockKey.renew')}
                onPress={() => confirm(t('unlockKey.renewTitle'), t('unlockKey.renewBody'), t('unlockKey.renew'), () => createKey())}
              />
              <Row
                icon="trash-outline"
                danger
                title={t('unlockKey.remove')}
                onPress={() => confirm(t('unlockKey.removeTitle'), t('unlockKey.removeBody'), t('unlockKey.remove'), removeKey, true)}
              />
            </Group>
          </View>
        </>
      )}
    </Screen>
  );
}

const s = StyleSheet.create({
  flex: { flex: 1 },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 16 },
  intro: { alignItems: 'center', gap: 8, marginTop: 24 },
  mark: { marginBottom: 16 },
  wide: { alignSelf: 'stretch', marginTop: 20 },
  keyWrap: { alignItems: 'center' },
  keyCard: { backgroundColor: '#FFFFFF', borderRadius: radius.lg, padding: 16, alignItems: 'center', gap: 4 },
  keyLabel: { fontSize: 13, lineHeight: 18, fontWeight: '600' },
  steps: { marginTop: 16, marginBottom: 12 },
  saveButton: { marginBottom: 20 },
  locked: { marginBottom: 12 },
  dim: { opacity: 0.5 },
});
