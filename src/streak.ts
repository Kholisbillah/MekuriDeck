const STREAK_KEY = 'kado-study-streak';

export type StoredStreak = {
  streak: number;
  lastActiveDate: string | null;
  reviewDate: string | null;
  reviews: number;
};

export type StreakState = {
  streak: number;
  studiedToday: boolean;
};

const today = (): string => {
  const date = new Date();
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const dayNumber = (date: string): number => {
  const [year, month, day] = date.split('-').map(Number);
  return new Date(year, month - 1, day).getTime();
};

const daysBetween = (from: string, to: string): number => Math.round((dayNumber(to) - dayNumber(from)) / 86400000);

const emptyStreak = (): StoredStreak => ({ streak: 0, lastActiveDate: null, reviewDate: null, reviews: 0 });

const readStreak = (): StoredStreak => {
  try {
    const saved = localStorage.getItem(STREAK_KEY);
    if (!saved) return emptyStreak();
    const parsed = JSON.parse(saved) as Partial<StoredStreak>;
    return {
      streak: typeof parsed.streak === 'number' ? parsed.streak : 0,
      lastActiveDate: typeof parsed.lastActiveDate === 'string' ? parsed.lastActiveDate : null,
      reviewDate: typeof parsed.reviewDate === 'string' ? parsed.reviewDate : null,
      reviews: typeof parsed.reviews === 'number' ? parsed.reviews : 0,
    };
  } catch {
    return emptyStreak();
  }
};

const writeStreak = (streak: StoredStreak): void => {
  localStorage.setItem(STREAK_KEY, JSON.stringify(streak));
};

const normalizedStreak = (): StoredStreak => {
  const date = today();
  const saved = readStreak();
  if (!saved.lastActiveDate || daysBetween(saved.lastActiveDate, date) <= 1) {
    return saved;
  }
  const reset = { ...saved, streak: 0, lastActiveDate: null };
  writeStreak(reset);
  return reset;
};

export const getStreakState = (): StreakState => {
  const saved = normalizedStreak();
  return { streak: saved.streak, studiedToday: saved.lastActiveDate === today() };
};

export const getRawStreak = (): StoredStreak => normalizedStreak();

export const applyRawStreak = (next: StoredStreak): StreakState => {
  writeStreak(next);
  return getStreakState();
};

const markActiveToday = (saved: StoredStreak, date: string): StoredStreak => {
  if (saved.lastActiveDate === date) return saved;
  const nextStreak = saved.lastActiveDate && daysBetween(saved.lastActiveDate, date) === 1 ? saved.streak + 1 : 1;
  return { ...saved, streak: nextStreak, lastActiveDate: date };
};

export const recordStudyReview = (): StreakState => {
  const date = today();
  const saved = normalizedStreak();
  const reviews = saved.reviewDate === date ? saved.reviews + 1 : 1;
  const next = reviews >= 5 ? markActiveToday(saved, date) : saved;
  const updated = { ...next, reviewDate: date, reviews };
  writeStreak(updated);
  return { streak: updated.streak, studiedToday: updated.lastActiveDate === date };
};

export const completeStudySession = (): StreakState => {
  const date = today();
  const updated = markActiveToday(normalizedStreak(), date);
  writeStreak(updated);
  return { streak: updated.streak, studiedToday: true };
};
