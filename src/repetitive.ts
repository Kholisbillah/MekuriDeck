import type { Deck, RepetitiveCardState, RepetitiveRating, RepetitiveSet, StudyCard } from './types';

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

export function getRepetitiveSetStats(set: RepetitiveSet, decks: Deck[]): RepetitiveSetStats {
  const cards = collectSetCards(set, decks);
  let dueCount = 0;
  let newCount = 0;
  let masteredCount = 0;
  let againCount = 0;
  let hardCount = 0;
  let goodCount = 0;
  let easyCount = 0;

  for (const card of cards) {
    const key = repCardKey(card.sourceDeckId!, card.sourceCardIndex!);
    const state = set.cardStates[key];
    if (!state || state.status === 'new') {
      newCount += 1;
      continue;
    }
    if (state.status === 'again') againCount += 1;
    else if (state.status === 'hard') hardCount += 1;
    else if (state.status === 'good') {
      goodCount += 1;
      masteredCount += 1;
    } else if (state.status === 'easy') {
      easyCount += 1;
      masteredCount += 1;
    }
    if (state.dueRound <= set.currentRound) {
      dueCount += 1;
    }
  }

  const available = dueCount + newCount;
  const nextBatchCount =
    cards.length === 0
      ? 0
      : available > 0
        ? Math.min(set.batchSize, available)
        : Math.min(set.batchSize, cards.length);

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

const GOOD_INTERVAL_STEPS = [2, 4, 7, 12] as const;
const EASY_INTERVAL_STEPS = [4, 8, 14] as const;

function shuffleCards<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Computes progressive Anki-style round spacing for a card.
 * - If a card lapsed (`again`) earlier in the same session, passing it still schedules
 *   for the very next round (+1) and keeps streak reset to avoid the 15-second memory trap.
 */
export function getNextRepetitiveInterval(
  state: RepetitiveCardState | undefined,
  rating: RepetitiveRating,
  lapsedInSession = false,
): { offset: number; nextStreak: number } {
  const currentStreak =
    state?.streak ??
    (state && (state.status === 'good' || state.status === 'easy') ? Math.max(1, state.reps) : 0);

  if (rating === 'again' || lapsedInSession) {
    return { offset: 1, nextStreak: 0 };
  }
  if (rating === 'hard') {
    return { offset: 1, nextStreak: Math.max(0, currentStreak) };
  }
  if (rating === 'good') {
    const stepIndex = Math.min(currentStreak, GOOD_INTERVAL_STEPS.length - 1);
    return { offset: GOOD_INTERVAL_STEPS[stepIndex], nextStreak: currentStreak + 1 };
  }
  const stepIndex = Math.min(currentStreak, EASY_INTERVAL_STEPS.length - 1);
  return { offset: EASY_INTERVAL_STEPS[stepIndex], nextStreak: currentStreak + 2 };
}

export function buildRepetitiveBatch(
  set: RepetitiveSet,
  decks: Deck[],
): { cards: StudyCard[]; effectiveRound: number } {
  const allCards = collectSetCards(set, decks);
  if (allCards.length === 0) return { cards: [], effectiveRound: set.currentRound };

  let effectiveRound = set.currentRound;
  let hasNewCards = false;
  for (const card of allCards) {
    const key = repCardKey(card.sourceDeckId!, card.sourceCardIndex!);
    const state = set.cardStates[key];
    if (!state || state.status === 'new') {
      hasNewCards = true;
      break;
    }
  }

  const pickForRound = (round: number): StudyCard[] => {
    const againDue: StudyCard[] = [];
    const hardDue: StudyCard[] = [];
    const reviewDue: StudyCard[] = [];
    const freshNew: StudyCard[] = [];

    for (const card of allCards) {
      const key = repCardKey(card.sourceDeckId!, card.sourceCardIndex!);
      const state = set.cardStates[key];
      if (!state || state.status === 'new') {
        freshNew.push(card);
      } else if (state.dueRound <= round) {
        if (state.status === 'again') againDue.push(card);
        else if (state.status === 'hard') hardDue.push(card);
        else reviewDue.push(card);
      }
    }

    return [...againDue, ...hardDue, ...reviewDue, ...freshNew].slice(0, set.batchSize);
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

  // Keep ordered progression while new cards remain; auto-shuffle once all cards have been introduced
  if (!hasNewCards && batch.length > 1) {
    batch = shuffleCards(batch);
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
    dueRound: effectiveRound,
    reps: 0,
    streak: 0,
  };

  const { offset, nextStreak } = getNextRepetitiveInterval(prev, rating, lapsedInSession);
  const effectiveStatus: RepetitiveRating =
    rating !== 'again' && lapsedInSession ? 'hard' : rating;

  const nextState: RepetitiveCardState = {
    status: effectiveStatus,
    dueRound: effectiveRound + offset,
    reps: prev.reps + 1,
    streak: nextStreak,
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
