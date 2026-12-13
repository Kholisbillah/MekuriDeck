import type {
  Deck,
  RepetitiveCardPhase,
  RepetitiveCardState,
  RepetitiveRating,
  RepetitiveSet,
  StudyCard,
} from './types';

export const REPETITIVE_STORAGE_KEY = 'kado-repetitive-sets';
export const BATCH_SIZE_OPTIONS = [15, 25, 30, 40] as const;
export const DEFAULT_BATCH_SIZE = 25;

export function repCardKey(deckId: string, cardIndex: number): string {
  return `${deckId}:${cardIndex}`;
}

export function loadRepetitiveSets(): RepetitiveSet[] {
  try {
    const saved = localStorage.getItem(REPETITIVE_STORAGE_KEY);
    if (!saved) return [];
    const parsed: unknown = JSON.parse(saved);
    return Array.isArray(parsed) ? (parsed as RepetitiveSet[]) : [];
  } catch {
    return [];
  }
}

export function saveRepetitiveSets(sets: RepetitiveSet[]): void {
  try {
    localStorage.setItem(REPETITIVE_STORAGE_KEY, JSON.stringify(sets));
  } catch {
    // ignore storage errors
  }
}

export type RepetitiveSetStats = {
  totalCards: number;
  dueCount: number;
  newCount: number;
  masteredCount: number;
  againCount: number;
  hardCount: number;
  goodCount: number;
  easyCount: number;
  nextBatchCount: number;
};

function collectSetCards(set: RepetitiveSet, decks: Deck[]): StudyCard[] {
  const deckMap = new Map(decks.map((d) => [d.id, d]));
  const cards: StudyCard[] = [];
  for (const deckId of set.deckIds) {
    const deck = deckMap.get(deckId);
    if (!deck) continue;
    deck.cards.forEach((card, cardIdx) => {
      cards.push({
        front: card.front,
        back: card.back,
        originalIndex: cards.length,
        sourceDeckId: deck.id,
        sourceCardIndex: cardIdx,
      });
    });
  }
  return cards;
}

export function getCardPhase(state: RepetitiveCardState | undefined): RepetitiveCardPhase {
  if (!state || state.status === 'new') return 'new';
  if (state.phase) return state.phase;
  return state.status === 'good' || state.status === 'easy' ? 'review' : 'learning';
}

function getCardInterval(state: RepetitiveCardState | undefined): number {
  if (typeof state?.interval === 'number' && state.interval >= 1) return state.interval;
  if (state?.status === 'easy') return 4;
  if (state?.status === 'good') return 2;
  return 1;
}

export function getRepetitiveSetStats(set: RepetitiveSet, decks: Deck[]): RepetitiveSetStats {
  const cards = collectSetCards(set, decks);
  let dueCount = 0;
  let newCount = 0;
  let masteredCount = 0;
  let againCount = 0;
  let hardCount = 0;
  let goodCount = 0;
  let easyCount = 0;

  let earliestDueRound = Infinity;

  for (const card of cards) {
    const key = repCardKey(card.sourceDeckId!, card.sourceCardIndex!);
    const state = set.cardStates[key];
    const phase = getCardPhase(state);
    if (phase === 'new' || !state) {
      newCount += 1;
      continue;
    }
    if (phase === 'review') masteredCount += 1;
    if (state.status === 'again') againCount += 1;
    else if (state.status === 'hard') hardCount += 1;
    else if (state.status === 'good') goodCount += 1;
    else if (state.status === 'easy') easyCount += 1;
    if (state.dueRound < earliestDueRound) {
      earliestDueRound = state.dueRound;
    }
    if (state.dueRound <= set.currentRound) {
      dueCount += 1;
    }
  }

  const available = dueCount + newCount;
  let nextBatchCount = 0;
  if (cards.length > 0) {
    if (available > 0) {
      nextBatchCount = Math.min(set.batchSize, available);
    } else if (Number.isFinite(earliestDueRound)) {
      let earliestCount = 0;
      for (const card of cards) {
        const key = repCardKey(card.sourceDeckId!, card.sourceCardIndex!);
        const state = set.cardStates[key];
        if (state && state.dueRound <= earliestDueRound) earliestCount += 1;
      }
      nextBatchCount = Math.min(set.batchSize, earliestCount > 0 ? earliestCount : cards.length);
    } else {
      nextBatchCount = Math.min(set.batchSize, cards.length);
    }
  }

  return {
    totalCards: cards.length,
    dueCount,
    newCount,
    masteredCount,
    againCount,
    hardCount,
    goodCount,
    easyCount,
    nextBatchCount,
  };
}

function shuffleCards<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Sorts due cards by most overdue (`dueRound` ascending) to prevent starvation,
 * while lightly shuffling ties at the exact same `dueRound` to break deck-order memorization.
 */
function orderOverdueWithTierShuffle(
  entries: { card: StudyCard; dueRound: number }[],
): StudyCard[] {
  if (entries.length <= 1) return entries.map((e) => e.card);
  const byDueRound = new Map<number, StudyCard[]>();
  for (const entry of entries) {
    const group = byDueRound.get(entry.dueRound);
    if (group) group.push(entry.card);
    else byDueRound.set(entry.dueRound, [entry.card]);
  }
  const sortedRounds = Array.from(byDueRound.keys()).sort((a, b) => a - b);
  const result: StudyCard[] = [];
  for (const round of sortedRounds) {
    const group = byDueRound.get(round)!;
    result.push(...(group.length > 1 ? shuffleCards(group) : group));
  }
  return result;
}

const MAX_INTERVAL_ROUNDS = 32;

/**
 * Applies proportional ±10% round fuzz (capped at ±3 rounds) for intervals >= 4 when scheduling `dueRound`,
 * spreading long-interval reviews smoothly across neighboring rounds to prevent Review Avalanches.
 */
function applyIntervalFuzz(baseOffset: number): number {
  if (baseOffset < 4) return baseOffset;
  const range = Math.min(3, Math.max(1, Math.round(baseOffset * 0.1)));
  const delta = Math.floor(Math.random() * (range * 2 + 1)) - range;
  return Math.max(3, baseOffset + delta);
}

/**
 * Computes progressive Anki-style round spacing separated by true card phase (`new` / `learning` / `review`).
 * - Shared ceiling (`MAX_INTERVAL_ROUNDS = 32`) keeps `Hard <= Good <= Easy` monotonic so `Hard` never shrinks a mature card.
 * - Pressing `Again` (or passing after lapsing in the same session) resets to `learning` (+1 round).
 */
export function getNextRepetitiveInterval(
  state: RepetitiveCardState | undefined,
  rating: RepetitiveRating,
  lapsedInSession = false,
): { offset: number; nextStreak: number; nextPhase: RepetitiveCardPhase } {
  const phase = getCardPhase(state);
  const prevInterval = getCardInterval(state);
  const currentStreak =
    state?.streak ?? (phase === 'review' ? Math.max(1, state?.reps ?? 1) : 0);

  if (rating === 'again' || lapsedInSession) {
    return { offset: 1, nextStreak: 0, nextPhase: 'learning' };
  }

  if (rating === 'hard') {
    if (phase === 'review') {
      const offset = Math.min(MAX_INTERVAL_ROUNDS, Math.max(2, Math.round(prevInterval * 1.2)));
      return { offset, nextStreak: currentStreak, nextPhase: 'review' };
    }
    return { offset: 1, nextStreak: 0, nextPhase: 'learning' };
  }

  if (rating === 'good') {
    if (phase !== 'review') {
      return { offset: 2, nextStreak: 1, nextPhase: 'review' };
    }
    const offset = Math.min(
      MAX_INTERVAL_ROUNDS,
      Math.max(prevInterval + 2, Math.round(prevInterval * 1.85)),
    );
    return { offset, nextStreak: currentStreak + 1, nextPhase: 'review' };
  }

  // Easy
  if (phase !== 'review') {
    return { offset: 4, nextStreak: 2, nextPhase: 'review' };
  }
  const offset = Math.min(
    MAX_INTERVAL_ROUNDS,
    Math.max(prevInterval + 3, Math.round(prevInterval * 2.4)),
  );
  return { offset, nextStreak: currentStreak + 2, nextPhase: 'review' };
}

export function buildRepetitiveBatch(
  set: RepetitiveSet,
  decks: Deck[],
): { cards: StudyCard[]; effectiveRound: number } {
  const allCards = collectSetCards(set, decks);
  if (allCards.length === 0) return { cards: [], effectiveRound: set.currentRound };

  let effectiveRound = set.currentRound;

  const pickForRound = (round: number): StudyCard[] => {
    const learningDue: { card: StudyCard; dueRound: number }[] = [];
    const reviewDue: { card: StudyCard; dueRound: number }[] = [];
    const freshNew: StudyCard[] = [];

    for (const card of allCards) {
      const key = repCardKey(card.sourceDeckId!, card.sourceCardIndex!);
      const state = set.cardStates[key];
      const phase = getCardPhase(state);
      if (phase === 'new' || !state) {
        freshNew.push(card);
      } else if (state.dueRound <= round) {
        if (phase === 'learning') learningDue.push({ card, dueRound: state.dueRound });
        else reviewDue.push({ card, dueRound: state.dueRound });
      }
    }

    const orderedLearning = orderOverdueWithTierShuffle(learningDue);
    const orderedReview = orderOverdueWithTierShuffle(reviewDue);

    // Priority: learningDue (most overdue first) -> reviewDue (most overdue first) -> freshNew (strict deck order)
    // Reserve ~20% slots for freshNew when available so heavy review rounds never completely starve new material
    const pickedLearning = orderedLearning.slice(0, set.batchSize);
    const slotsAfterLearning = set.batchSize - pickedLearning.length;
    if (slotsAfterLearning <= 0) return pickedLearning;

    const reservedNewSlots =
      freshNew.length > 0
        ? Math.min(freshNew.length, Math.max(3, Math.floor(set.batchSize * 0.2)), slotsAfterLearning)
        : 0;
    const maxReviewSlots = slotsAfterLearning - reservedNewSlots;
    const pickedReview = orderedReview.slice(0, maxReviewSlots);
    const remainingSlots = slotsAfterLearning - pickedReview.length;
    const pickedNew = freshNew.slice(0, remainingSlots);

    // If freshNew didn't fill all remaining slots, backfill with extra overdue reviews
    const leftover = remainingSlots - pickedNew.length;
    const extraReview = leftover > 0 ? orderedReview.slice(pickedReview.length, pickedReview.length + leftover) : [];

    return [...pickedLearning, ...pickedReview, ...extraReview, ...pickedNew];
  };

  let batch = pickForRound(effectiveRound);

  // If all cards are resting for future rounds, smoothly advance to the earliest dueRound so the user is never locked out
  if (batch.length === 0) {
    let earliest = Infinity;
    for (const card of allCards) {
      const key = repCardKey(card.sourceDeckId!, card.sourceCardIndex!);
      const state = set.cardStates[key];
      if (state && state.dueRound < earliest) earliest = state.dueRound;
    }
    if (Number.isFinite(earliest)) {
      effectiveRound = Math.max(effectiveRound, earliest);
      batch = pickForRound(effectiveRound);
    }
    if (batch.length === 0) {
      batch = allCards.slice(0, set.batchSize);
    }
  }

  return { cards: batch, effectiveRound };
}

export function applyRepetitiveRating(
  set: RepetitiveSet,
  deckId: string,
  cardIndex: number,
  rating: RepetitiveRating,
  effectiveRound: number,
  lapsedInSession = false,
): RepetitiveSet {
  const key = repCardKey(deckId, cardIndex);
  const prev: RepetitiveCardState = set.cardStates[key] ?? {
    status: 'new',
    phase: 'new',
    dueRound: effectiveRound,
    reps: 0,
    streak: 0,
    interval: 1,
  };

  const { offset, nextStreak, nextPhase } = getNextRepetitiveInterval(
    prev,
    rating,
    lapsedInSession,
  );
  const fuzzedOffset = applyIntervalFuzz(offset);

  const nextState: RepetitiveCardState = {
    status: rating === 'again' ? 'again' : lapsedInSession ? 'hard' : rating,
    phase: nextPhase,
    dueRound: effectiveRound + fuzzedOffset,
    reps: prev.reps + 1,
    streak: nextStreak,
    interval: offset,
  };

  return {
    ...set,
    cardStates: {
      ...set.cardStates,
      [key]: nextState,
    },
    updatedAt: Date.now(),
  };
}
