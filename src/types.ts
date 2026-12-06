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
};

export type SavedSession = {
  cardOrder: number[];
  studyIndex: number;
  answers: Record<number, 'got' | 'missed'>;
  updatedAt: number;
};
