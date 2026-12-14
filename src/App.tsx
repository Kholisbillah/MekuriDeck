import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent, type ReactNode } from 'react';
import { Check, X } from 'lucide-react';
import { accentOptions, aiPrompt } from './data';
import { HomeView } from './HomeView';
import type { Answer } from './StudyView';
import type { Summary } from './SummaryView';
import sound from './sound';
import {
  applyRawStreak,
  completeStudySession,
  getRawStreak,
  getStreakState,
  recordStudyReview,
  type StreakState,
} from './streak';
import {
  AUTH_HINT_KEY,
  loadLastSyncedAt,
  loadLastSyncUid,
  loadSyncTombstones,
  mergeSyncPayloads,
  saveLastSyncedAt,
  saveLastSyncUid,
  saveSyncTombstones,
  type SyncPayload,
  type SyncStatus,
  type SyncTombstones,
  type SyncUser,
} from './sync';
import {
  applyRepetitiveRating,
  buildRepetitiveBatch,
  DEFAULT_BATCH_SIZE,
  loadRepetitiveSets,
  saveRepetitiveSets,
} from './repetitive';
import type {
  Accent,
  CardMode,
  Deck,
  Flashcard,
  RepetitiveRating,
  RepetitiveSet,
  SavedSession,
  SessionCardRef,
  SessionHistoryItem,
  StudyCard,
} from './types';

const DeckModal = lazy(() => import('./DeckModal').then((m) => ({ default: m.DeckModal })));
const HistoryModal = lazy(() => import('./HistoryModal').then((m) => ({ default: m.HistoryModal })));
const RepetitiveModal = lazy(() => import('./RepetitiveModal').then((m) => ({ default: m.RepetitiveModal })));
const SyncModal = lazy(() => import('./SyncModal').then((m) => ({ default: m.SyncModal })));
const RepetitiveStudyView = lazy(() => import('./RepetitiveStudyView').then((m) => ({ default: m.RepetitiveStudyView })));
const StudyView = lazy(() => import('./StudyView').then((m) => ({ default: m.StudyView })));
const ListView = lazy(() => import('./ListView').then((m) => ({ default: m.ListView })));
const SummaryView = lazy(() => import('./SummaryView').then((m) => ({ default: m.SummaryView })));

type FirebaseModule = typeof import('./firebase');
let firebaseModulePromise: Promise<FirebaseModule> | null = null;
function loadFirebase(): Promise<FirebaseModule> {
  if (!firebaseModulePromise) firebaseModulePromise = import('./firebase');
  return firebaseModulePromise;
}

const FIREBASE_CONFIGURED = Boolean(
  import.meta.env.VITE_FIREBASE_API_KEY &&
    import.meta.env.VITE_FIREBASE_AUTH_DOMAIN &&
    import.meta.env.VITE_FIREBASE_PROJECT_ID &&
    import.meta.env.VITE_FIREBASE_APP_ID,
);

function hasAuthHint(): boolean {
  try {
    return localStorage.getItem(AUTH_HINT_KEY) === '1';
  } catch {
    return false;
  }
}

function setAuthHint(active: boolean): void {
  try {
    if (active) localStorage.setItem(AUTH_HINT_KEY, '1');
    else localStorage.removeItem(AUTH_HINT_KEY);
  } catch {
    // ignore
  }
}

type View = 'home' | 'study' | 'summary' | 'list' | 'repetitive';
type Modal = 'new' | 'edit' | 'card' | 'history' | 'repetitive' | 'sync' | null;

const STORAGE_KEY = 'kado-flashcards-decks';
const DELETED_BUNDLED_KEY = 'kado-deleted-bundled-decks';
const SESSIONS_STORAGE_KEY = 'kado-deck-sessions';
const HISTORY_STORAGE_KEY = 'kado-session-history';
const MAX_HISTORY_ITEMS = 8;
const ACTIVE_DECK_KEY = 'kado-active-deck-id';
const COMBINED_DECK_ID = 'combined-session';
const LAST_OPENED_KEY = 'kado-deck-last-opened';
const CARD_MODE_KEY = 'kado-card-mode';

function loadHistory(): SessionHistoryItem[] {
  try {
    const saved = localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!saved) return [];
    const parsed: unknown = JSON.parse(saved);
    return Array.isArray(parsed)
      ? (parsed as SessionHistoryItem[]).slice(0, MAX_HISTORY_ITEMS)
      : [];
  } catch {
    return [];
  }
}

function buildCardRefs(deck: Deck, cards: StudyCard[]): SessionCardRef[] {
  return cards.map((card) => ({
    deckId: card.sourceDeckId ?? deck.id,
    cardIndex: card.sourceCardIndex ?? card.originalIndex,
  }));
}

function buildPositionalAnswers(
  cards: StudyCard[],
  answers: Record<number, Answer>,
): Record<number, Answer> {
  const result: Record<number, Answer> = {};
  cards.forEach((card, pos) => {
    const ans = answers[card.originalIndex];
    if (ans === 'got' || ans === 'missed') result[pos] = ans;
  });
  return result;
}

function hydrateHistoryItem(
  item: SessionHistoryItem,
  allDecks: Deck[],
): { deck: Deck; cards: StudyCard[]; index: number; answers: Record<number, Answer> } | null {
  const deckMap = new Map(allDecks.map((d) => [d.id, d]));
  const cards: StudyCard[] = [];
  const answers: Record<number, Answer> = {};

  item.cardRefs.forEach((ref, pos) => {
    const sourceDeck = deckMap.get(ref.deckId);
    const sourceCard = sourceDeck?.cards[ref.cardIndex];
    if (!sourceCard) return;
    const originalIndex = item.isCombined ? cards.length : ref.cardIndex;
    cards.push({
      front: sourceCard.front,
      back: sourceCard.back,
      originalIndex,
      sourceDeckId: ref.deckId,
      sourceCardIndex: ref.cardIndex,
    });
    const ans = item.answers?.[pos];
    if (ans === 'got' || ans === 'missed') {
      answers[originalIndex] = ans;
    }
  });

  if (!cards.length) return null;

  const realDeck = !item.isCombined ? deckMap.get(item.deckId) : undefined;
  const deck: Deck = realDeck ?? {
    id: COMBINED_DECK_ID,
    title: item.title,
    category: item.category,
    accent: item.accent,
    sticker: 'folder',
    cards: cards.map((c) => ({ front: c.front, back: c.back })),
  };

  const safeIndex = Math.max(0, Math.min(item.studyIndex ?? 0, cards.length - 1));
  return { deck, cards, index: safeIndex, answers };
}

function loadCardMode(): CardMode {
  try {
    const saved = localStorage.getItem(CARD_MODE_KEY);
    if (saved === 'flip' || saved === 'reveal' || saved === 'list') return saved;
  } catch {
    // ignore storage errors
  }
  return 'flip';
}

function loadLastOpened(): Record<string, number> {
  try {
    const saved = localStorage.getItem(LAST_OPENED_KEY);
    if (!saved) return {};
    const parsed: unknown = JSON.parse(saved);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, number>)
      : {};
  } catch {
    return {};
  }
}

function loadSessions(): Record<string, SavedSession> {
  try {
    const saved = localStorage.getItem(SESSIONS_STORAGE_KEY);
    if (!saved) return {};
    const parsed: unknown = JSON.parse(saved);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, SavedSession>)
      : {};
  } catch {
    return {};
  }
}

function loadActiveDeckId(): string | null {
  try {
    return localStorage.getItem(ACTIVE_DECK_KEY);
  } catch {
    return null;
  }
}

function saveActiveDeckId(deckId: string | null) {
  try {
    if (deckId) localStorage.setItem(ACTIVE_DECK_KEY, deckId);
    else localStorage.removeItem(ACTIVE_DECK_KEY);
  } catch {
    // ignore storage errors
  }
}

function hydrateSession(
  deck: Deck,
  session: SavedSession | undefined,
): { cards: StudyCard[]; index: number; answers: Record<number, Answer> } | null {
  if (!session || !Array.isArray(session.cardOrder) || session.cardOrder.length === 0) return null;
  const cards: StudyCard[] = [];
  const validIndices = new Set<number>();
  for (const originalIndex of session.cardOrder) {
    if (
      typeof originalIndex === 'number' &&
      originalIndex >= 0 &&
      originalIndex < deck.cards.length &&
      !validIndices.has(originalIndex)
    ) {
      validIndices.add(originalIndex);
      cards.push({ ...deck.cards[originalIndex], originalIndex });
    }
  }
  if (!cards.length) return null;
  const safeIndex = Math.max(0, Math.min(session.studyIndex ?? 0, cards.length - 1));
  const safeAnswers: Record<number, Answer> = {};
  if (session.answers && typeof session.answers === 'object') {
    for (const [key, val] of Object.entries(session.answers)) {
      const idx = Number(key);
      if (validIndices.has(idx) && (val === 'got' || val === 'missed')) {
        safeAnswers[idx] = val;
      }
    }
  }
  return { cards, index: safeIndex, answers: safeAnswers };
}

function hasMeaningfulProgress(
  deck: Deck,
  cards: StudyCard[],
  index: number,
  answers: Record<number, Answer>,
): boolean {
  if (index > 0 || Object.keys(answers).length > 0) return true;
  if (cards.length < deck.cards.length) return true;
  return cards.some((card, i) => card.originalIndex !== i);
}

const bundledDeckModules = import.meta.glob('./decks/*.json', { eager: true }) as Record<
  string,
  { default?: unknown } | unknown
>;

function makeId(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

let cachedBundledDecks: Deck[] | null = null;
let cachedBundledMap: Map<string, Deck> | null = null;

function getBundledDecks(): Deck[] {
  if (cachedBundledDecks) return cachedBundledDecks;
  const result: Deck[] = [];
  for (const [path, mod] of Object.entries(bundledDeckModules)) {
    const raw = mod && typeof mod === 'object' && 'default' in mod ? (mod as { default: unknown }).default : mod;
    const parsed = parseDeck(raw);
    if (!parsed) continue;
    const fileName = path.split('/').pop()?.replace(/\.json$/i, '') ?? makeId();
    result.push({ ...parsed, id: `bundled-${fileName}` });
  }
  cachedBundledDecks = result;
  cachedBundledMap = new Map(result.map((deck) => [deck.id, deck]));
  return result;
}

function getBundledMap(): Map<string, Deck> {
  if (!cachedBundledMap) getBundledDecks();
  return cachedBundledMap!;
}

function isDeckIdenticalToBundled(deck: Deck, bundled: Deck): boolean {
  if (
    deck.title !== bundled.title ||
    deck.category !== bundled.category ||
    deck.accent !== bundled.accent ||
    deck.sticker !== bundled.sticker ||
    deck.cards.length !== bundled.cards.length
  ) {
    return false;
  }
  for (let i = 0; i < deck.cards.length; i += 1) {
    if (deck.cards[i].front !== bundled.cards[i].front || deck.cards[i].back !== bundled.cards[i].back) {
      return false;
    }
  }
  return true;
}

function loadDeletedBundledIds(): string[] {
  try {
    const saved = localStorage.getItem(DELETED_BUNDLED_KEY);
    if (!saved) return [];
    const parsed: unknown = JSON.parse(saved);
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

function loadDecks(): Deck[] {
  const bundled = getBundledDecks();
  const deletedIds = new Set(loadDeletedBundledIds());
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    const stored: Deck[] = saved ? (JSON.parse(saved) as Deck[]) : [];
    const validStored = Array.isArray(stored) ? stored : [];
    const existingIds = new Set(validStored.map((deck) => deck.id));
    const newBundled = bundled.filter((deck) => !existingIds.has(deck.id) && !deletedIds.has(deck.id));
    return [...validStored, ...newBundled];
  } catch {
    return bundled.filter((deck) => !deletedIds.has(deck.id));
  }
}

function isAccent(value: unknown): value is Accent {
  return typeof value === 'string' && accentOptions.includes(value as Accent);
}

const MAX_IMPORT_BYTES = 2 * 1024 * 1024;
const MAX_CARDS_PER_DECK = 2000;
const MAX_CARD_TEXT_LEN = 4000;

function parseDeck(input: unknown): Omit<Deck, 'id'> | null {
  const source = Array.isArray(input) ? { title: 'Imported deck', cards: input } : input;
  if (!source || typeof source !== 'object') return null;
  const record = source as Record<string, unknown>;
  if (!Array.isArray(record.cards)) return null;
  const cards = record.cards
    .slice(0, MAX_CARDS_PER_DECK)
    .filter((card): card is Record<string, unknown> => Boolean(card) && typeof card === 'object')
    .filter((card) => typeof card.front === 'string' && typeof card.back === 'string')
    .map((card) => ({
      front: (card.front as string).slice(0, MAX_CARD_TEXT_LEN),
      back: (card.back as string).slice(0, MAX_CARD_TEXT_LEN),
    }))
    .filter((card) => card.front.trim() && card.back.trim());
  if (!cards.length) return null;
  return {
    title:
      typeof record.title === 'string' && record.title.trim()
        ? record.title.trim().slice(0, 160)
        : 'Imported deck',
    category:
      typeof record.category === 'string' && record.category.trim()
        ? record.category.trim().slice(0, 80)
        : 'Imported',
    accent: isAccent(record.accent) ? record.accent : 'ice',
    sticker: typeof record.sticker === 'string' ? record.sticker.slice(0, 32) : 'folder',
    cards,
  };
}

function App() {
  const [decks, setDecks] = useState<Deck[]>(loadDecks);
  const [sessions, setSessions] = useState<Record<string, SavedSession>>(loadSessions);
  const [history, setHistory] = useState<SessionHistoryItem[]>(loadHistory);
  const [repetitiveSets, setRepetitiveSets] = useState<RepetitiveSet[]>(loadRepetitiveSets);
  const [homeTab, setHomeTab] = useState<'decks' | 'repetitive'>('decks');
  const [activeRepSetId, setActiveRepSetId] = useState<string | null>(null);
  const [activeRepBatch, setActiveRepBatch] = useState<{
    cards: StudyCard[];
    effectiveRound: number;
    sessionNonce: number;
  } | null>(null);
  const [lastOpenedMap, setLastOpenedMap] = useState<Record<string, number>>(loadLastOpened);
  const [view, setView] = useState<View>('home');
  const [modal, setModal] = useState<Modal>(null);
  const [editingDeck, setEditingDeck] = useState<Deck | null>(null);
  const [selectedDeck, setSelectedDeck] = useState<Deck | null>(null);
  const [category, setCategory] = useState('All');
  const [isGrid, setIsGrid] = useState(true);
  const [importText, setImportText] = useState('');
  const [importError, setImportError] = useState('');
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const [editingCardIndex, setEditingCardIndex] = useState<number | null>(null);
  const [studyCards, setStudyCards] = useState<StudyCard[]>([]);
  const [listCards, setListCards] = useState<StudyCard[] | null>(null);
  const [studyIndex, setStudyIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);
  const [answers, setAnswers] = useState<Record<number, Answer>>({});
  const [studyMenuOpen, setStudyMenuOpen] = useState(false);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [soundMuted, setSoundMuted] = useState(sound.isMuted);
  const [cardMode, setCardMode] = useState<CardMode>(loadCardMode);
  const [flashcardMode, setFlashcardMode] = useState<'flip' | 'reveal'>(() => {
    const initial = loadCardMode();
    return initial === 'reveal' ? 'reveal' : 'flip';
  });
  const [streak, setStreak] = useState<StreakState>(() => getStreakState());
  const [syncUser, setSyncUser] = useState<SyncUser | null>(null);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('idle');
  const [syncError, setSyncError] = useState('');
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(loadLastSyncedAt);
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );
  const [authBooted, setAuthBooted] = useState<boolean>(() => FIREBASE_CONFIGURED && hasAuthHint());
  const sessionStartRef = useRef<number>(Date.now());
  const navTimerRef = useRef<number | null>(null);
  const activeHistoryIdRef = useRef<string | null>(null);
  const tombstonesRef = useRef<SyncTombstones>(loadSyncTombstones());
  const syncInFlightRef = useRef(false);
  const applyingRemoteRef = useRef(false);
  const syncDirtyRef = useRef(false);
  const didMountSyncWatchRef = useRef(false);
  const syncNowRef = useRef<(() => void) | null>(null);
  const autoSyncTimerRef = useRef<number | null>(null);
  const latestDataRef = useRef({ decks, repetitiveSets, sessions, history });
  latestDataRef.current = { decks, repetitiveSets, sessions, history };

  useEffect(() => () => {
    if (navTimerRef.current !== null) window.clearTimeout(navTimerRef.current);
  }, []);

  useEffect(() => {
    try {
      const bundledMap = getBundledMap();
      const deltaDecks = decks.filter((deck) => {
        const bundled = bundledMap.get(deck.id);
        return !bundled || !isDeckIdenticalToBundled(deck, bundled);
      });
      if (deltaDecks.length === 0) {
        localStorage.removeItem(STORAGE_KEY);
      } else {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(deltaDecks));
      }
    } catch {
      // ignore storage errors
    }
  }, [decks]);

  useEffect(() => {
    try {
      localStorage.setItem(SESSIONS_STORAGE_KEY, JSON.stringify(sessions));
    } catch {
      // ignore storage errors
    }
  }, [sessions]);

  useEffect(() => {
    try {
      localStorage.setItem(LAST_OPENED_KEY, JSON.stringify(lastOpenedMap));
    } catch {
      // ignore storage errors
    }
  }, [lastOpenedMap]);

  useEffect(() => {
    try {
      localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(history.slice(0, MAX_HISTORY_ITEMS)));
    } catch {
      // ignore storage errors
    }
  }, [history]);

  useEffect(() => {
    saveRepetitiveSets(repetitiveSets);
  }, [repetitiveSets]);

  const clearDeckSession = (deckId: string) => {
    setSessions((current) => {
      if (!(deckId in current)) return current;
      const next = { ...current };
      delete next[deckId];
      return next;
    });
  };

  const categories = useMemo(() => ['All', ...Array.from(new Set(decks.map((deck) => deck.category).filter(Boolean)))], [decks]);
  const visibleDecks = category === 'All' ? decks : decks.filter((deck) => deck.category === category);
  const totalCards = decks.reduce((total, deck) => total + deck.cards.length, 0);
  const currentCard = studyCards[studyIndex];
  const currentStudyDeck = selectedDeck;

  const startStudy = useCallback((
    deck: Deck,
    cards: StudyCard[] = deck.cards.map((card, originalIndex) => ({
      ...card,
      originalIndex,
      sourceDeckId: deck.id,
      sourceCardIndex: originalIndex,
    })),
    initialIndex = 0,
    initialAnswers: Record<number, Answer> = {},
    historyId?: string,
  ) => {
    const now = Date.now();
    sessionStartRef.current = now;
    activeHistoryIdRef.current = historyId ?? makeId();
    if (deck.id !== COMBINED_DECK_ID) {
      setLastOpenedMap((current) => ({ ...current, [deck.id]: now }));
    }
    setSelectedDeck(deck);
    setStudyCards(cards);
    setStudyIndex(initialIndex);
    setAnswers(initialAnswers);
    setIsFlipped(false);
    setStudyMenuOpen(false);
    setSummary(null);
    saveActiveDeckId(deck.id === COMBINED_DECK_ID ? null : deck.id);
    setView('study');
  }, []);

  const openFlashcardDeck = useCallback((deck: Deck) => {
    const restored = hydrateSession(deck, sessions[deck.id]);
    if (restored) {
      startStudy(deck, restored.cards, restored.index, restored.answers);
      return;
    }
    startStudy(deck);
  }, [sessions, startStudy]);

  const openDeck = useCallback((deck: Deck) => {
    if (cardMode === 'list') {
      const now = Date.now();
      setLastOpenedMap((current) => ({ ...current, [deck.id]: now }));
      setSelectedDeck(deck);
      setListCards(null);
      saveActiveDeckId(null);
      setView('list');
      return;
    }
    openFlashcardDeck(deck);
  }, [cardMode, openFlashcardDeck]);

  const startCombinedSession = useCallback((chosenDecks: Deck[]) => {
    if (chosenDecks.length === 0) return;
    if (chosenDecks.length === 1) {
      openDeck(chosenDecks[0]);
      return;
    }
    const combinedStudyCards: StudyCard[] = [];
    for (const d of chosenDecks) {
      d.cards.forEach((card, cardIdx) => {
        combinedStudyCards.push({
          front: card.front,
          back: card.back,
          originalIndex: combinedStudyCards.length,
          sourceDeckId: d.id,
          sourceCardIndex: cardIdx,
        });
      });
    }
    if (!combinedStudyCards.length) return;
    const uniqueCategories = Array.from(new Set(chosenDecks.map((d) => d.category).filter(Boolean)));
    const title =
      chosenDecks.length === 2
        ? `${chosenDecks[0].title} & ${chosenDecks[1].title}`
        : `${chosenDecks[0].title} + ${chosenDecks.length - 1} more`;
    const virtualDeck: Deck = {
      id: COMBINED_DECK_ID,
      title,
      category: uniqueCategories.length === 1 ? uniqueCategories[0] : 'Combined',
      accent: chosenDecks[0].accent,
      sticker: chosenDecks[0].sticker,
      cards: combinedStudyCards.map((c) => ({ front: c.front, back: c.back })),
    };
    if (cardMode === 'list') {
      setSelectedDeck(virtualDeck);
      setListCards(null);
      saveActiveDeckId(null);
      setView('list');
      return;
    }
    startStudy(virtualDeck, combinedStudyCards);
  }, [cardMode, openDeck, startStudy]);

  // Auto-resume active study session if PWA was closed/killed mid-session
  const didAutoResumeRef = useRef(false);
  useEffect(() => {
    if (didAutoResumeRef.current) return;
    didAutoResumeRef.current = true;
    const activeId = loadActiveDeckId();
    if (!activeId) return;
    const deck = decks.find((item) => item.id === activeId);
    if (!deck || !deck.cards.length) {
      saveActiveDeckId(null);
      return;
    }
    const restored = hydrateSession(deck, sessions[deck.id]);
    if (restored) {
      startStudy(deck, restored.cards, restored.index, restored.answers);
    } else {
      startStudy(deck);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Persist per-deck session progress & Session History (max 8) whenever active session changes
  useEffect(() => {
    if (view !== 'study' || !selectedDeck || !studyCards.length) return;
    const isCombined = selectedDeck.id === COMBINED_DECK_ID;
    const isSubset = studyCards.length < selectedDeck.cards.length;
    const meaningful = hasMeaningfulProgress(selectedDeck, studyCards, studyIndex, answers);

    if (!isCombined) {
      if (meaningful) {
        setSessions((current) => ({
          ...current,
          [selectedDeck.id]: {
            cardOrder: studyCards.map((card) => card.originalIndex),
            studyIndex,
            answers,
            updatedAt: Date.now(),
          },
        }));
      } else {
        clearDeckSession(selectedDeck.id);
      }
    }

    // Record in Session History immediately for combined/subset sessions, or once progress starts
    if (isCombined || isSubset || meaningful) {
      const historyId = activeHistoryIdRef.current ?? makeId();
      activeHistoryIdRef.current = historyId;
      const posAnswers = buildPositionalAnswers(studyCards, answers);
      const gotCount = Object.values(posAnswers).filter((v) => v === 'got').length;
      const missedCount = Object.values(posAnswers).filter((v) => v === 'missed').length;
      const entry: SessionHistoryItem = {
        id: historyId,
        deckId: selectedDeck.id,
        title: selectedDeck.title,
        category: selectedDeck.category,
        accent: selectedDeck.accent,
        isCombined,
        isSubset,
        status: 'in_progress',
        cardRefs: buildCardRefs(selectedDeck, studyCards),
        studyIndex,
        answers: posAnswers,
        gotCount,
        missedCount,
        updatedAt: Date.now(),
      };
      setHistory((current) => [entry, ...current.filter((h) => h.id !== historyId)].slice(0, MAX_HISTORY_ITEMS));
    }
  }, [view, selectedDeck, studyCards, studyIndex, answers]);

  const goPrevious = useCallback(() => {
    if (studyIndex <= 0) return;
    if (navTimerRef.current !== null) {
      window.clearTimeout(navTimerRef.current);
      navTimerRef.current = null;
    }
    if (cardMode === 'reveal' && isFlipped) {
      setIsFlipped(false);
      navTimerRef.current = window.setTimeout(() => {
        navTimerRef.current = null;
        setStudyIndex((index) => Math.max(0, index - 1));
      }, 180);
      return;
    }
    setIsFlipped(false);
    setStudyIndex((index) => Math.max(0, index - 1));
  }, [studyIndex, cardMode, isFlipped]);

  const goNext = useCallback(() => {
    if (studyIndex >= studyCards.length - 1) return;
    if (navTimerRef.current !== null) {
      window.clearTimeout(navTimerRef.current);
      navTimerRef.current = null;
    }
    if (cardMode === 'reveal' && isFlipped) {
      setIsFlipped(false);
      navTimerRef.current = window.setTimeout(() => {
        navTimerRef.current = null;
        setStudyIndex((index) => Math.min(studyCards.length - 1, index + 1));
      }, 180);
      return;
    }
    setIsFlipped(false);
    setStudyIndex((index) => Math.min(studyCards.length - 1, index + 1));
  }, [studyIndex, studyCards.length, cardMode, isFlipped]);

  const goAutoNext = useCallback(() => {
    if (!studyCards.length) return;
    setIsFlipped(false);
    setStudyIndex((index) => (index + 1) % studyCards.length);
  }, [studyCards.length]);

  useEffect(() => {
    if (view !== 'study' || modal !== null) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) {
        return;
      }
      if (event.code === 'Space') {
        event.preventDefault();
        setIsFlipped((flipped) => !flipped);
      }
      if (event.key === 'ArrowLeft') goPrevious();
      if (event.key === 'ArrowRight') goNext();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [view, modal, goPrevious, goNext]);

  const toggleSound = () => {
    const nextMuted = !soundMuted;
    sound.setMuted(nextMuted);
    setSoundMuted(nextMuted);
  };

  const recordAnswer = (answer: Answer) => {
    if (!currentCard || !selectedDeck) return;
    const nextAnswers = { ...answers, [currentCard.originalIndex]: answer };
    const nextStreak = recordStudyReview();
    setStreak(nextStreak);
    setAnswers(nextAnswers);
    setIsFlipped(false);
    if (answer === 'got') sound.playGot();
    else sound.playMissed();
    const isLastCard = studyIndex >= studyCards.length - 1;
    const allAnswered = Object.keys(nextAnswers).length === studyCards.length;
    if (isLastCard || allAnswered) {
      // Any skipped (unanswered) card is treated as missed and included in missedCards for review
      const missedCards = studyCards.filter((card) => nextAnswers[card.originalIndex] !== 'got');
      const gotCount = studyCards.length - missedCards.length;
      const historyId = activeHistoryIdRef.current ?? makeId();
      const completedEntry: SessionHistoryItem = {
        id: historyId,
        deckId: selectedDeck.id,
        title: selectedDeck.title,
        category: selectedDeck.category,
        accent: selectedDeck.accent,
        isCombined: selectedDeck.id === COMBINED_DECK_ID,
        isSubset: studyCards.length < selectedDeck.cards.length,
        status: 'completed',
        cardRefs: buildCardRefs(selectedDeck, studyCards),
        studyIndex: studyCards.length - 1,
        answers: buildPositionalAnswers(studyCards, nextAnswers),
        gotCount,
        missedCount: missedCards.length,
        updatedAt: Date.now(),
      };
      setHistory((current) => [completedEntry, ...current.filter((h) => h.id !== historyId)].slice(0, MAX_HISTORY_ITEMS));
      setStreak(completeStudySession());
      window.setTimeout(() => sound.playComplete(), 120);
      setSummary({
        deck: selectedDeck,
        got: gotCount,
        missed: missedCards.length,
        sessionCards: studyCards,
        missedCards,
        sessionSeconds: Math.max(1, Math.round((Date.now() - sessionStartRef.current) / 1000)),
      });
      clearDeckSession(selectedDeck.id);
      saveActiveDeckId(null);
      setView('summary');
      return;
    }
    setStudyIndex((index) => index + 1);
  };

  const saveCard = (card: Flashcard) => {
    if (!selectedDeck) return;
    const cardIndex = editingCardIndex ?? selectedDeck.cards.length;
    const nextCards = [...selectedDeck.cards];
    nextCards[cardIndex] = card;
    const updatedDeck = { ...selectedDeck, cards: nextCards };
    setDecks((current) => current.map((deck) => deck.id === updatedDeck.id ? updatedDeck : deck));
    setSelectedDeck(updatedDeck);
    if (view === 'study') {
      if (editingCardIndex === null) {
        setStudyCards((current) => [...current, { ...card, originalIndex: cardIndex }]);
      } else {
        setStudyCards((current) => current.map((studyCard) => studyCard.originalIndex === cardIndex ? { ...card, originalIndex: cardIndex } : studyCard));
      }
    }
    setModal(null);
    setEditingCardIndex(null);
  };

  const deleteDeck = useCallback((deck: Deck) => {
    if (!window.confirm(`Delete “${deck.title}”?`)) return;
    tombstonesRef.current = {
      ...tombstonesRef.current,
      decks: { ...tombstonesRef.current.decks, [deck.id]: Date.now() },
    };
    saveSyncTombstones(tombstonesRef.current);
    if (deck.id.startsWith('bundled-')) {
      try {
        const deleted = loadDeletedBundledIds();
        if (!deleted.includes(deck.id)) {
          localStorage.setItem(DELETED_BUNDLED_KEY, JSON.stringify([...deleted, deck.id]));
        }
      } catch {
        // ignore storage errors
      }
    }
    setDecks((current) => current.filter((item) => item.id !== deck.id));
    clearDeckSession(deck.id);
    setLastOpenedMap((current) => {
      if (!(deck.id in current)) return current;
      const next = { ...current };
      delete next[deck.id];
      return next;
    });
    if (loadActiveDeckId() === deck.id) saveActiveDeckId(null);
    setSelectedDeck((current) => {
      if (current?.id === deck.id) {
        setView('home');
        return null;
      }
      return current;
    });
  }, []);

  const exportDeck = useCallback((deck: Deck) => {
    const payload = JSON.stringify({ title: deck.title, category: deck.category, accent: deck.accent, sticker: deck.sticker, cards: deck.cards }, null, 2);
    const url = URL.createObjectURL(new Blob([payload], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `${deck.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.json`;
    link.click();
    URL.revokeObjectURL(url);
  }, []);

  const handleImport = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (importText.length > MAX_IMPORT_BYTES) {
      setImportError('JSON is too large (maximum 2 MB per deck).');
      return;
    }
    try {
      const parsed: unknown = JSON.parse(importText);
      const deck = parseDeck(parsed);
      if (!deck) throw new Error('invalid');
      const nextDeck = { ...deck, id: makeId() };
      setDecks((current) => [nextDeck, ...current]);
      setModal(null);
      setImportText('');
      setImportError('');
    } catch {
      setImportError('That JSON does not look like a deck yet. Check the card front and back fields.');
    }
  };

  const handleFile = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (file.size > MAX_IMPORT_BYTES) {
      setImportError('File is too large (maximum 2 MB per deck).');
      event.target.value = '';
      return;
    }
    setImportError('');
    const reader = new FileReader();
    reader.onload = () => setImportText(typeof reader.result === 'string' ? reader.result : '');
    reader.readAsText(file);
  };

  const copyPrompt = async () => {
    await navigator.clipboard.writeText(aiPrompt);
    setCopiedPrompt(true);
    window.setTimeout(() => setCopiedPrompt(false), 1800);
  };

  const closeModal = () => {
    setModal(null);
    setImportError('');
    setEditingCardIndex(null);
    setEditingDeck(null);
  };

  const handleEditDeck = useCallback((deck: Deck) => {
    setEditingDeck(deck);
    setModal('edit');
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(CARD_MODE_KEY, cardMode);
    } catch {
      // ignore storage errors
    }
  }, [cardMode]);

  const handleChangeCardMode = useCallback((nextMode: CardMode) => {
    setCardMode(nextMode);
    if (nextMode === 'flip' || nextMode === 'reveal') {
      setFlashcardMode(nextMode);
    }
  }, []);

  const handleSwitchModeInSession = useCallback((nextMode: CardMode) => {
    handleChangeCardMode(nextMode);
    setStudyMenuOpen(false);
    if (!selectedDeck) return;

    if (nextMode === 'list') {
      // Preserve the active session's cards (e.g., missed-cards subset) when switching to Study List
      setListCards(studyCards.length > 0 ? studyCards : null);
      saveActiveDeckId(null);
      setView('list');
      return;
    }

    // Switching from ListView -> Flashcard ('flip' or 'reveal')
    if (view === 'list') {
      if (listCards && listCards.length > 0 && studyCards.length > 0) {
        saveActiveDeckId(selectedDeck.id === COMBINED_DECK_ID ? null : selectedDeck.id);
        setView('study');
      } else {
        openFlashcardDeck(selectedDeck);
      }
    }
  }, [handleChangeCardMode, selectedDeck, studyCards, view, listCards, openFlashcardDeck]);

  const handleResumeHistory = useCallback((item: SessionHistoryItem) => {
    const hydrated = hydrateHistoryItem(item, decks);
    if (!hydrated) return;
    setModal(null);
    startStudy(hydrated.deck, hydrated.cards, hydrated.index, hydrated.answers, item.id);
  }, [decks, startStudy]);

  const handleReviewHistoryMissed = useCallback((item: SessionHistoryItem) => {
    const hydrated = hydrateHistoryItem(item, decks);
    if (!hydrated) return;
    const missedCards = hydrated.cards.filter((card) => hydrated.answers[card.originalIndex] !== 'got');
    if (!missedCards.length) return;
    setModal(null);
    startStudy(hydrated.deck, missedCards);
  }, [decks, startStudy]);

  const handleRestartHistory = useCallback((item: SessionHistoryItem) => {
    const hydrated = hydrateHistoryItem(item, decks);
    if (!hydrated) return;
    setModal(null);
    startStudy(hydrated.deck, hydrated.cards);
  }, [decks, startStudy]);

  const handleDeleteHistory = useCallback((id: string) => {
    setHistory((current) => current.filter((item) => item.id !== id));
  }, []);

  const handleClearHistory = useCallback(() => {
    setHistory([]);
  }, []);

  const hasInProgressHistory = useMemo(
    () => history.some((item) => item.status === 'in_progress'),
    [history],
  );

  const activeRepSet = useMemo(
    () => (activeRepSetId ? repetitiveSets.find((s) => s.id === activeRepSetId) ?? null : null),
    [activeRepSetId, repetitiveSets],
  );

  const handleStartRepetitiveSet = useCallback(
    (set: RepetitiveSet) => {
      const batch = buildRepetitiveBatch(set, decks);
      if (batch.cards.length === 0) return;
      setActiveRepSetId(set.id);
      setActiveRepBatch({
        cards: batch.cards,
        effectiveRound: batch.effectiveRound,
        sessionNonce: Date.now(),
      });
      saveActiveDeckId(null);
      setView('repetitive');
    },
    [decks],
  );

  const handleCreateRepetitiveSet = useCallback(
    (title: string, deckIds: string[], batchSize: number) => {
      if (deckIds.length === 0) return;
      const now = Date.now();
      const newSet: RepetitiveSet = {
        id: makeId(),
        title: title.trim() || 'Repetitive Set',
        deckIds,
        batchSize,
        currentRound: 1,
        cardStates: {},
        createdAt: now,
        updatedAt: now,
      };
      setRepetitiveSets((current) => [newSet, ...current]);
      setModal(null);
      setHomeTab('repetitive');
      const batch = buildRepetitiveBatch(newSet, decks);
      if (batch.cards.length > 0) {
        setActiveRepSetId(newSet.id);
        setActiveRepBatch({
          cards: batch.cards,
          effectiveRound: batch.effectiveRound,
          sessionNonce: now,
        });
        saveActiveDeckId(null);
        setView('repetitive');
      }
    },
    [decks],
  );

  const handleStartRepetitiveFromDecks = useCallback(
    (chosenDecks: Deck[], customTitle?: string) => {
      if (chosenDecks.length === 0) return;
      const defaultTitle =
        customTitle?.trim() ||
        (chosenDecks.length === 1
          ? chosenDecks[0].title
          : chosenDecks.length === 2
            ? `${chosenDecks[0].title} & ${chosenDecks[1].title}`
            : `${chosenDecks[0].title} + ${chosenDecks.length - 1} more`);
      handleCreateRepetitiveSet(
        defaultTitle,
        chosenDecks.map((d) => d.id),
        DEFAULT_BATCH_SIZE,
      );
    },
    [handleCreateRepetitiveSet],
  );

  const handleRateRepetitiveCard = useCallback(
    (
      deckId: string,
      cardIndex: number,
      rating: RepetitiveRating,
      effectiveRound: number,
      lapsedInSession: boolean,
    ) => {
      if (!activeRepSetId) return;
      if (rating === 'again') sound.playMissed();
      else sound.playGot();
      setStreak(recordStudyReview());
      setRepetitiveSets((current) =>
        current.map((s) =>
          s.id === activeRepSetId
            ? applyRepetitiveRating(s, deckId, cardIndex, rating, effectiveRound, lapsedInSession)
            : s,
        ),
      );
    },
    [activeRepSetId],
  );

  const handleCompleteRepetitiveRound = useCallback(
    (completedRound: number) => {
      if (!activeRepSetId) return;
      setRepetitiveSets((current) =>
        current.map((s) =>
          s.id === activeRepSetId
            ? { ...s, currentRound: completedRound + 1, updatedAt: Date.now() }
            : s,
        ),
      );
      setStreak(completeStudySession());
      window.setTimeout(() => sound.playComplete(), 120);
      window.setTimeout(() => syncNowRef.current?.(), 350);
    },
    [activeRepSetId],
  );

  const handleStartNextRepetitiveRound = useCallback(() => {
    if (!activeRepSetId) return;
    const target = repetitiveSets.find((s) => s.id === activeRepSetId);
    if (!target) return;
    const batch = buildRepetitiveBatch(target, decks);
    if (batch.cards.length === 0) {
      setView('home');
      return;
    }
    setActiveRepBatch({
      cards: batch.cards,
      effectiveRound: batch.effectiveRound,
      sessionNonce: Date.now(),
    });
  }, [activeRepSetId, repetitiveSets, decks]);

  const handleUpdateRepBatchSize = useCallback((setId: string, batchSize: number) => {
    setRepetitiveSets((current) =>
      current.map((s) => (s.id === setId ? { ...s, batchSize, updatedAt: Date.now() } : s)),
    );
  }, []);

  const handleToggleActiveRepSwap = useCallback(() => {
    if (!activeRepSetId) return;
    setRepetitiveSets((current) =>
      current.map((s) =>
        s.id === activeRepSetId ? { ...s, swapped: !s.swapped, updatedAt: Date.now() } : s,
      ),
    );
  }, [activeRepSetId]);

  const handleResetRepSet = useCallback((setId: string) => {
    if (!window.confirm('Reset all round progress for this repetitive set?')) return;
    setRepetitiveSets((current) =>
      current.map((s) =>
        s.id === setId ? { ...s, currentRound: 1, cardStates: {}, updatedAt: Date.now() } : s,
      ),
    );
  }, []);

  const handleDeleteRepSet = useCallback((setId: string) => {
    if (!window.confirm('Delete this repetitive set?')) return;
    tombstonesRef.current = {
      ...tombstonesRef.current,
      repSets: { ...tombstonesRef.current.repSets, [setId]: Date.now() },
    };
    saveSyncTombstones(tombstonesRef.current);
    setRepetitiveSets((current) => current.filter((s) => s.id !== setId));
    setActiveRepSetId((current) => (current === setId ? null : current));
  }, []);

  // Track online/offline status for offline-first sync
  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => {
      setIsOnline(false);
      setSyncStatus((s) => (s === 'syncing' ? 'offline' : s));
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const buildLocalSyncPayload = useCallback((): SyncPayload => {
    const { decks: curDecks, repetitiveSets: curRep, sessions: curSessions, history: curHistory } =
      latestDataRef.current;
    const bundledMap = getBundledMap();
    const deltaDecks = curDecks.filter((deck) => {
      const bundled = bundledMap.get(deck.id);
      return !bundled || !isDeckIdenticalToBundled(deck, bundled);
    });
    const deletedDeckIds: Record<string, number> = { ...tombstonesRef.current.decks };
    for (const id of loadDeletedBundledIds()) {
      if (!deletedDeckIds[id]) deletedDeckIds[id] = 1;
    }
    return {
      v: 1,
      updatedAt: Date.now(),
      repetitiveSets: curRep,
      deletedRepSetIds: { ...tombstonesRef.current.repSets },
      deltaDecks,
      deletedDeckIds,
      sessions: curSessions,
      history: curHistory.slice(0, MAX_HISTORY_ITEMS),
      streak: getRawStreak(),
    };
  }, []);

  const applyMergedSyncPayload = useCallback((merged: SyncPayload) => {
    applyingRemoteRef.current = true;
    try {
      const bundled = getBundledDecks();
      const deltaIds = new Set(merged.deltaDecks.map((d) => d.id));
      const deletedBundled = Object.keys(merged.deletedDeckIds).filter((id) =>
        id.startsWith('bundled-'),
      );
      try {
        localStorage.setItem(DELETED_BUNDLED_KEY, JSON.stringify(deletedBundled));
      } catch {
        // ignore storage errors
      }
      const nextDecks = [
        ...merged.deltaDecks,
        ...bundled.filter((d) => !deltaIds.has(d.id) && !merged.deletedDeckIds[d.id]),
      ];
      tombstonesRef.current = {
        repSets: merged.deletedRepSetIds,
        decks: merged.deletedDeckIds,
      };
      saveSyncTombstones(tombstonesRef.current);
      setDecks(nextDecks);
      setRepetitiveSets(merged.repetitiveSets);
      setSessions(merged.sessions);
      setHistory(merged.history.slice(0, MAX_HISTORY_ITEMS));
      setStreak(applyRawStreak(merged.streak));
    } finally {
      window.setTimeout(() => {
        applyingRemoteRef.current = false;
      }, 250);
    }
  }, []);

  const syncNow = useCallback(
    async (uidOverride?: string) => {
      const uid = uidOverride ?? syncUser?.uid;
      if (!uid || !FIREBASE_CONFIGURED) return;
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setSyncStatus('offline');
        return;
      }
      if (syncInFlightRef.current) return;
      syncInFlightRef.current = true;
      setSyncStatus('syncing');
      setSyncError('');
      try {
        const fb = await loadFirebase();
        const remotePayload = await fb.pullUserSyncDoc(uid);
        const prevUid = loadLastSyncUid();
        const isAccountSwitch = Boolean(prevUid && prevUid !== uid);

        let shouldReplaceLocal = false;
        if (isAccountSwitch) {
          shouldReplaceLocal = window.confirm(
            'This browser still has local study data from another account. Replace local data with this account instead of merging them?',
          );
        }

        const emptyPayload: SyncPayload = {
          v: 1,
          updatedAt: Date.now(),
          repetitiveSets: [],
          deletedRepSetIds: {},
          deltaDecks: [],
          deletedDeckIds: {},
          sessions: {},
          history: [],
          streak: { streak: 0, lastActiveDate: null, reviewDate: null, reviews: 0 },
        };

        const baseLocal = shouldReplaceLocal ? emptyPayload : buildLocalSyncPayload();
        const merged = remotePayload ? mergeSyncPayloads(baseLocal, remotePayload) : baseLocal;
        applyMergedSyncPayload(merged);
        await fb.pushUserSyncDoc(uid, merged);
        syncDirtyRef.current = false;
        saveLastSyncUid(uid);
        const now = Date.now();
        setLastSyncedAt(now);
        saveLastSyncedAt(now);
        setSyncStatus('synced');
      } catch (err) {
        setSyncStatus('error');
        setSyncError(err instanceof Error ? err.message : 'Sync failed. Try again when online.');
      } finally {
        syncInFlightRef.current = false;
      }
    },
    [syncUser?.uid, buildLocalSyncPayload, applyMergedSyncPayload],
  );

  // Lazy-boot Firebase Auth only if previously signed in OR user opens Sync modal
  useEffect(() => {
    if (!FIREBASE_CONFIGURED || !authBooted) return;
    let active = true;
    let unsubscribe = () => {};
    void loadFirebase().then((fb) => {
      if (!active) return;
      unsubscribe = fb.subscribeAuth((user) => {
        setSyncUser(user);
        setAuthHint(Boolean(user));
        if (user) {
          void syncNow(user.uid);
        } else {
          setSyncStatus('idle');
          setSyncError('');
        }
      });
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, [authBooted, syncNow]);

  // Auto-sync immediately when connection comes back online
  useEffect(() => {
    if (isOnline && syncUser) {
      void syncNow(syncUser.uid);
    }
  }, [isOnline, syncUser, syncNow]);

  syncNowRef.current = () => {
    if (syncUser) void syncNow(syncUser.uid);
  };

  // Mark local changes dirty; defer cloud sync while actively answering cards to save quota & battery
  useEffect(() => {
    if (!didMountSyncWatchRef.current) {
      didMountSyncWatchRef.current = true;
      return;
    }
    if (applyingRemoteRef.current) return;
    syncDirtyRef.current = true;
  }, [decks, repetitiveSets, sessions, history, streak]);

  useEffect(() => {
    if (!syncUser || !isOnline || applyingRemoteRef.current) return;
    if (view === 'study' || view === 'repetitive') return;
    if (!syncDirtyRef.current) return;

    if (autoSyncTimerRef.current !== null) window.clearTimeout(autoSyncTimerRef.current);
    autoSyncTimerRef.current = window.setTimeout(() => {
      autoSyncTimerRef.current = null;
      if (syncDirtyRef.current) void syncNow(syncUser.uid);
    }, 1500);
    return () => {
      if (autoSyncTimerRef.current !== null) {
        window.clearTimeout(autoSyncTimerRef.current);
        autoSyncTimerRef.current = null;
      }
    };
  }, [view, decks, repetitiveSets, sessions, history, streak, syncUser, isOnline, syncNow]);

  // Flush any pending mid-session progress when user backgrounds the app or closes the tab
  useEffect(() => {
    if (!syncUser) return;
    const flushOnHide = () => {
      if (document.visibilityState === 'hidden' && syncDirtyRef.current) {
        void syncNow(syncUser.uid);
      }
    };
    const flushOnPageHide = () => {
      if (syncDirtyRef.current) void syncNow(syncUser.uid);
    };
    document.addEventListener('visibilitychange', flushOnHide);
    window.addEventListener('pagehide', flushOnPageHide);
    return () => {
      document.removeEventListener('visibilitychange', flushOnHide);
      window.removeEventListener('pagehide', flushOnPageHide);
    };
  }, [syncUser, syncNow]);

  const handleOpenSync = useCallback(() => {
    if (FIREBASE_CONFIGURED && !authBooted) setAuthBooted(true);
    setModal('sync');
  }, [authBooted]);

  const handleGoogleSignIn = useCallback(async () => {
    setAuthHint(true);
    setAuthBooted(true);
    const fb = await loadFirebase();
    await fb.signInWithGoogle();
  }, []);

  const handleEmailSignIn = useCallback(async (email: string, password: string) => {
    setAuthHint(true);
    setAuthBooted(true);
    const fb = await loadFirebase();
    await fb.signInWithEmail(email, password);
  }, []);

  const handleEmailSignUp = useCallback(async (email: string, password: string) => {
    setAuthHint(true);
    setAuthBooted(true);
    const fb = await loadFirebase();
    await fb.signUpWithEmail(email, password);
  }, []);

  const handleSignOut = useCallback(async () => {
    const fb = await loadFirebase();
    await fb.signOutUser();
    setAuthHint(false);
    setSyncUser(null);
    setSyncStatus('idle');
    setSyncError('');
  }, []);

  if (view === 'repetitive' && activeRepSet && activeRepBatch) {
    return (
      <Suspense fallback={<div className="app-grid min-h-[100dvh]" />}>
        <RepetitiveStudyView
          key={`${activeRepSet.id}-${activeRepBatch.sessionNonce}`}
          set={activeRepSet}
          decks={decks}
          initialCards={activeRepBatch.cards}
          effectiveRound={activeRepBatch.effectiveRound}
          cardMode={flashcardMode}
          soundMuted={soundMuted}
          onToggleSound={toggleSound}
          onChangeCardMode={(mode) => handleChangeCardMode(mode)}
          onToggleSwap={handleToggleActiveRepSwap}
          onRateCard={handleRateRepetitiveCard}
          onCompleteRound={handleCompleteRepetitiveRound}
          onStartNextRound={handleStartNextRepetitiveRound}
          onBack={() => {
            setHomeTab('repetitive');
            setView('home');
          }}
          onFlipSound={() => sound.playFlip()}
        />
      </Suspense>
    );
  }

  if (view === 'list' && selectedDeck) {
    const listKey = `${selectedDeck.id}-${listCards ? listCards.map((c) => c.originalIndex).join(',') : 'all'}`;
    return (
      <Suspense fallback={<div className="app-grid min-h-[100dvh]" />}>
        <ListView
          key={listKey}
          deck={selectedDeck}
          cards={listCards ?? undefined}
          onBack={() => {
            setListCards(null);
            setView('home');
          }}
          onChangeMode={handleSwitchModeInSession}
        />
      </Suspense>
    );
  }

  if (view === 'study' && selectedDeck && currentCard) {
    return (
      <Suspense fallback={<div className="app-grid min-h-[100dvh]" />}>
        <StudyView
          deck={currentStudyDeck}
          cards={studyCards}
          card={currentCard}
          index={studyIndex}
          total={studyCards.length}
          flipped={isFlipped}
          cardMode={flashcardMode}
          answers={answers}
          menuOpen={studyMenuOpen}
          soundMuted={soundMuted}
          onBack={() => { saveActiveDeckId(null); setView('home'); }}
          onFlip={() => { sound.playFlip(); setIsFlipped((flipped) => !flipped); }}
          onToggleSound={toggleSound}
          onMenu={() => setStudyMenuOpen((open) => !open)}
          onAnswer={recordAnswer}
          onPrevious={goPrevious}
          onNext={goNext}
          onAutoNext={goAutoNext}
          onChangeMode={handleSwitchModeInSession}
          onRestartSession={() => startStudy(selectedDeck, studyCards)}
          onRestartFullDeck={() => startStudy(selectedDeck)}
          isSubsetSession={studyCards.length < selectedDeck.cards.length}
          isCombined={selectedDeck.id === COMBINED_DECK_ID}
          onShuffle={() => startStudy(selectedDeck, shuffleCards(studyCards))}
          onSwap={() => {
            const swapped = { ...selectedDeck, cards: selectedDeck.cards.map((item) => ({ front: item.back, back: item.front })) };
            setSelectedDeck(swapped);
            if (swapped.id !== COMBINED_DECK_ID) {
              setDecks((current) => current.map((deck) => deck.id === swapped.id ? swapped : deck));
            }
            setStudyCards((current) => current.map((item) => ({ ...item, front: item.back, back: item.front })));
          }}
          onAdd={() => { setStudyMenuOpen(false); setEditingCardIndex(null); setModal('card'); }}
          onEdit={() => { setStudyMenuOpen(false); setEditingCardIndex(currentCard.originalIndex); setModal('card'); }}
          onDelete={() => {
            const nextCards = selectedDeck.cards.filter((_, index) => index !== currentCard.originalIndex);
            if (!nextCards.length) { deleteDeck(selectedDeck); return; }
            const updatedDeck = { ...selectedDeck, cards: nextCards };
            setDecks((current) => current.map((deck) => deck.id === updatedDeck.id ? updatedDeck : deck));
            startStudy(updatedDeck);
          }}
        />
        {modal === 'card' && (
          <CardModal
            deck={selectedDeck}
            editingIndex={editingCardIndex}
            onSave={saveCard}
            onClose={closeModal}
          />
        )}
      </Suspense>
    );
  }

  if (view === 'summary' && summary) {
    return (
      <Suspense fallback={<div className="app-grid min-h-[100dvh]" />}>
        <SummaryView
          summary={summary}
          streak={streak}
          onBack={() => setView('home')}
          onRestartAll={() => startStudy(summary.deck)}
          onRestartSame={() => startStudy(summary.deck, summary.sessionCards)}
          onRestartMissed={() => startStudy(summary.deck, summary.missedCards)}
        />
      </Suspense>
    );
  }

  return (
    <>
      <HomeView
        decks={decks}
        sessions={sessions}
        lastOpenedMap={lastOpenedMap}
        categories={categories}
        selectedCategory={category}
        totalCards={totalCards}
        streak={streak}
        soundMuted={soundMuted}
        cardMode={cardMode}
        hasInProgressHistory={hasInProgressHistory}
        homeTab={homeTab}
        repetitiveSets={repetitiveSets}
        syncUser={syncUser}
        syncStatus={syncStatus}
        isOnline={isOnline}
        onChangeHomeTab={setHomeTab}
        onSelectCategory={setCategory}
        onToggleSound={toggleSound}
        onChangeCardMode={handleChangeCardMode}
        onOpenSync={handleOpenSync}
        onOpenHistory={() => setModal('history')}
        onOpenImport={() => setModal('new')}
        onOpenNewRepetitive={() => setModal('repetitive')}
        onStudyDeck={openDeck}
        onStudyCombined={startCombinedSession}
        onStartRepetitiveSet={handleStartRepetitiveSet}
        onStartRepetitiveDecks={handleStartRepetitiveFromDecks}
        onUpdateRepBatchSize={handleUpdateRepBatchSize}
        onResetRepSet={handleResetRepSet}
        onDeleteRepSet={handleDeleteRepSet}
        onExportDeck={exportDeck}
        onDeleteDeck={deleteDeck}
        onEditDeck={handleEditDeck}
      />

      {(modal === 'new' || modal === 'edit') && (
        <Suspense fallback={null}>
          <DeckModal
            mode={modal === 'edit' ? 'edit' : 'new'}
            deck={editingDeck ?? undefined}
            defaultCategory={category !== 'All' ? category : undefined}
            existingCategories={categories}
            importText={importText}
            importError={importError}
            copiedPrompt={copiedPrompt}
            onTextChange={setImportText}
            onSubmitImport={handleImport}
            onFile={handleFile}
            onCopyPrompt={copyPrompt}
            onSaveDeck={(deckData) => {
              if (deckData.id) {
                setDecks((current) => current.map((d) => d.id === deckData.id ? { ...deckData, id: deckData.id } as Deck : d));
              } else {
                setDecks((current) => [{ ...deckData, id: makeId() } as Deck, ...current]);
              }
              closeModal();
            }}
            onClose={closeModal}
          />
        </Suspense>
      )}
      {modal === 'history' && (
        <Suspense fallback={null}>
          <HistoryModal
            items={history}
            onResume={handleResumeHistory}
            onReviewMissed={handleReviewHistoryMissed}
            onRestart={handleRestartHistory}
            onDelete={handleDeleteHistory}
            onClearAll={handleClearHistory}
            onClose={closeModal}
          />
        </Suspense>
      )}
      {modal === 'repetitive' && (
        <Suspense fallback={null}>
          <RepetitiveModal
            decks={decks}
            onCreate={handleCreateRepetitiveSet}
            onClose={closeModal}
          />
        </Suspense>
      )}
      {modal === 'sync' && (
        <Suspense fallback={null}>
          <SyncModal
            configured={FIREBASE_CONFIGURED}
            user={syncUser}
            status={syncStatus}
            error={syncError}
            lastSyncedAt={lastSyncedAt}
            isOnline={isOnline}
            onGoogleSignIn={handleGoogleSignIn}
            onEmailSignIn={handleEmailSignIn}
            onEmailSignUp={handleEmailSignUp}
            onSyncNow={() => syncNow()}
            onSignOut={handleSignOut}
            onClose={closeModal}
          />
        </Suspense>
      )}
      {modal === 'card' && selectedDeck && (
        <CardModal
          deck={selectedDeck}
          editingIndex={editingCardIndex}
          onSave={saveCard}
          onClose={closeModal}
        />
      )}
    </>
  );
}

function shuffleCards(cards: StudyCard[]): StudyCard[] {
  const shuffled = [...cards];
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const randomIndex = Math.floor(Math.random() * (index + 1));
    [shuffled[index], shuffled[randomIndex]] = [shuffled[randomIndex], shuffled[index]];
  }
  return shuffled;
}

function ModalShell({ title, children, onClose }: { title: string; children: ReactNode; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-3 backdrop-blur-sm sm:items-center sm:p-6">
      <div className="glass max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-3xl bg-[#1C1D20] shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/[.08] px-5 py-4">
          <h2 className="font-medium text-[#F3F3F3]">{title}</h2>
          <button onClick={onClose} aria-label="Close" className="grid h-9 w-9 min-h-[36px] min-w-[36px] place-items-center rounded-lg text-[#8E8E93] transition hover:bg-white/[.08] hover:text-white">
            <X size={17} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

function CardModal({ deck, editingIndex, onSave, onClose }: { deck: Deck; editingIndex: number | null; onSave: (card: Flashcard) => void; onClose: () => void }) {
  const existing = editingIndex === null ? { front: '', back: '' } : deck.cards[editingIndex];
  const [front, setFront] = useState(existing?.front ?? '');
  const [back, setBack] = useState(existing?.back ?? '');
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (front.trim() && back.trim()) onSave({ front: front.trim(), back: back.trim() });
  };
  return (
    <ModalShell title={editingIndex === null ? 'Add a card' : 'Edit card'} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4 p-5">
        <label className="block">
          <span className="mb-2 block text-xs font-medium text-[#77777E]">Front</span>
          <textarea autoFocus value={front} onChange={(event) => setFront(event.target.value)} rows={3} placeholder="Term, question, or prompt" className="w-full resize-none rounded-xl border border-white/[.1] bg-[#121214] p-3 text-sm leading-6 text-[#F3F3F3] outline-none focus:border-[#A3C9A8]/50" />
        </label>
        <label className="block">
          <span className="mb-2 block text-xs font-medium text-[#77777E]">Back</span>
          <textarea value={back} onChange={(event) => setBack(event.target.value)} rows={4} placeholder="Definition, translation, or answer" className="w-full resize-none rounded-xl border border-white/[.1] bg-[#121214] p-3 text-sm leading-6 text-[#F3F3F3] outline-none focus:border-[#A3C9A8]/50" />
        </label>
        <button type="submit" disabled={!front.trim() || !back.trim()} className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#F3F3F3] py-3 text-sm font-semibold text-[#171719] transition hover:bg-white disabled:cursor-not-allowed disabled:opacity-40">
          <Check size={16} /> Save card
        </button>
      </form>
    </ModalShell>
  );
}

export default App;
