import { useMemo } from 'react';
import { useMMKVString } from 'react-native-mmkv';
import { DAY_MS } from './streak';
import { remote } from './remoteConfig';
import { storage } from './storage';

/**
 * Exam countdown: the person's exam and its date, so the days left can show where they help
 * (Focus, Home, the pause screen). App-wide, not per habit; only on this phone, never in analytics.
 * Dates come from the person, or pre-filled from Remote Config `exam_dates` once officially announced
 * (we don't ship guessed dates: a wrong date would mislead).
 */

export const EXAMS = ['jeeMain', 'jeeAdvanced', 'neet', 'upsc', 'cuet', 'boards10', 'boards12', 'gate', 'cat', 'ssc', 'other'] as const;
export type ExamId = (typeof EXAMS)[number];
export const isExamId = (v: unknown): v is ExamId => EXAMS.includes(v as ExamId);
export const EXAM_NAME_MAX = 30;

export interface ExamPlan {
  id: ExamId;
  name?: string; // the person's own name for "other"
  date: string; // YYYY-MM-DD, local
}

const KEY = 'exam.plan';
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const parse = (raw: string | undefined): ExamPlan | null => {
  try {
    const v = raw ? (JSON.parse(raw) as Partial<ExamPlan>) : null;
    if (!v || !isExamId(v.id) || typeof v.date !== 'string' || !DATE_RE.test(v.date)) return null;
    const name = typeof v.name === 'string' ? v.name.trim().slice(0, EXAM_NAME_MAX) : undefined;
    if (v.id === 'other' && !name) return null;
    return { id: v.id, date: v.date, ...(v.id === 'other' ? { name } : {}) };
  } catch {
    return null;
  }
};

export const readExam = () => parse(storage.getString(KEY));

export function useExam(): ExamPlan | null {
  const [raw] = useMMKVString(KEY, storage);
  return useMemo(() => parse(raw), [raw]);
}

export function saveExam(plan: ExamPlan) {
  const name = plan.name?.trim().slice(0, EXAM_NAME_MAX);
  storage.set(KEY, JSON.stringify({ id: plan.id, date: plan.date, ...(plan.id === 'other' ? { name } : {}) }));
}

export const clearExam = () => storage.remove(KEY);

export const dateOf = (day: string) => {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d);
};

/** Whole days from today to the exam day: 0 on the day, negative once it has passed. */
export function examDaysLeft(day: string, now: number) {
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  return Math.round((dateOf(day).getTime() - today.getTime()) / DAY_MS);
}

/** Officially announced dates from Remote Config (`{"neet": "2027-05-02", ...}`), only valid future ones. */
export function officialDates(now = Date.now()): Partial<Record<ExamId, string>> {
  try {
    const raw = remote.examDates();
    const v: unknown = raw ? JSON.parse(raw) : {};
    if (!v || typeof v !== 'object') return {};
    const out: Partial<Record<ExamId, string>> = {};
    for (const [id, day] of Object.entries(v as Record<string, unknown>)) {
      if (isExamId(id) && id !== 'other' && typeof day === 'string' && DATE_RE.test(day) && examDaysLeft(day, now) >= 0) {
        out[id] = day;
      }
    }
    return out;
  } catch {
    return {};
  }
}
