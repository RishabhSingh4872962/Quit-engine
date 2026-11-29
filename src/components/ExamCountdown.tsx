import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useNavigation } from '@react-navigation/native';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { useLang } from '../i18n';
import { dateOf, examDaysLeft, ExamPlan, useExam } from '../lib/exam';
import { fonts, useColors } from '../theme';
import { AppText } from './AppText';
import { Card } from './Card';

export const examLabel = (plan: ExamPlan, t: TFunction) => (plan.id === 'other' ? plan.name ?? '' : t(`exam.names.${plan.id}`));

export const examDateLabel = (day: string, lang: string) =>
  dateOf(day).toLocaleDateString(lang === 'hi' ? 'hi-IN' : 'en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

/** "54 days to JEE Main" (or "… is today"), or null when no exam is set or it has passed. */
export function useExamLine(now: number): string | null {
  const { t } = useTranslation();
  const plan = useExam();
  if (!plan) return null;
  const left = examDaysLeft(plan.date, now);
  if (left < 0) return null;
  const exam = examLabel(plan, t);
  return left === 0 ? t('exam.today', { exam }) : t('exam.daysTo', { count: left, exam });
}

/** Home: the days left to the exam, big; opens the Study screen (where it is set). */
export function ExamCard({ now }: { now: number }) {
  const { t } = useTranslation();
  const lang = useLang();
  const c = useColors();
  const navigation = useNavigation();
  const plan = useExam();
  if (!plan) return null;
  const left = examDaysLeft(plan.date, now);
  if (left < 0) return null;
  const exam = examLabel(plan, t);
  const line = left === 0 ? t('exam.today', { exam }) : t('exam.daysTo', { count: left, exam });

  return (
    <Pressable
      onPress={() => navigation.navigate('Study')}
      accessibilityRole="button"
      accessibilityLabel={`${line}, ${examDateLabel(plan.date, lang)}`}
      accessibilityHint={t('exam.open')}
      style={({ pressed }) => pressed && s.pressed}
    >
      <Card style={s.card}>
        <View style={[s.icon, { backgroundColor: c.accentSoft }]}>
          <Ionicons name="calendar" size={20} color={c.accentText} />
        </View>
        <View style={s.flex}>
          {left === 0 ? (
            <AppText style={s.today}>{line}</AppText>
          ) : (
            <>
              <AppText style={s.big}>
                {left}
                <AppText style={s.unit} color={c.textMuted}>{` ${t('exam.daysBig', { count: left })}`}</AppText>
              </AppText>
              <AppText variant="caption" numberOfLines={1}>{t('exam.toExam', { exam, date: examDateLabel(plan.date, lang) })}</AppText>
            </>
          )}
        </View>
        <Ionicons name="chevron-forward" size={18} color={c.textMuted} />
      </Card>
    </Pressable>
  );
}

const s = StyleSheet.create({
  flex: { flex: 1 },
  pressed: { opacity: 0.85 },
  card: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  icon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  big: { fontFamily: fonts.bold, fontSize: 24, lineHeight: 32, includeFontPadding: false },
  unit: { fontFamily: fonts.regular, fontSize: 15 },
  today: { fontFamily: fonts.semibold, fontSize: 16, lineHeight: 24 },
});
