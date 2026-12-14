export type Accent = 'sage' | 'ice' | 'peach' | 'lavender' | 'sand' | 'amber' | 'slate' | 'rose';
export type CardMode = 'flip' | 'reveal' | 'list';

export type Flashcard = {
  front: string;
  back: string;
};

export type Deck = {
  id: string;
  title: string;
  category: string;
  accent: Accent;
  sticker: string;
  cards: Flashcard[];
  lastOpenedAt?: number;
};

export type StudyCard = Flashcard & {
  originalIndex: number;
  sourceDeckId?: string;
  sourceCardIndex?: number;
};

export type SavedSession = {
  cardOrder: number[];
  studyIndex: number;
  answers: Record<number, 'got' | 'missed'>;
  updatedAt: number;
};

export type SessionCardRef = {
  deckId: string;
  cardIndex: number;
};

export type SessionHistoryItem = {
  id: string;
  deckId: string;
  title: string;
  category: string;
  accent: Accent;
  isCombined: boolean;
  isSubset: boolean;
  status: 'in_progress' | 'completed';
  cardRefs: SessionCardRef[];
  studyIndex: number;
  answers: Record<number, 'got' | 'missed'>;
  gotCount: number;
  missedCount: number;
  updatedAt: number;
};

export type RepetitiveRating = 'again' | 'hard' | 'good' | 'easy';
export type RepetitiveCardPhase = 'new' | 'learning' | 'review';

export type RepetitiveCardState = {
  status: 'new' | RepetitiveRating;
  phase?: RepetitiveCardPhase;
  dueRound: number;
  reps: number;
  streak?: number;
  interval?: number;
};

export type RepetitiveSet = {
  id: string;
  title: string;
  deckIds: string[];
  batchSize: number;
  currentRound: number;
  swapped?: boolean;
  cardStates: Record<string, RepetitiveCardState>;
  createdAt: number;
  updatedAt: number;
};
