import { useEffect, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowLeft,
  ArrowLeftRight,
  ChevronRight,
  Eye,
  FlipHorizontal2,
  MoreVertical,
  RotateCcw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { getNextRepetitiveInterval, getRepetitiveSetStats, repCardKey } from './repetitive';
import { getScaledFontSize, renderCardText } from './cardText';
import type { Deck, RepetitiveRating, RepetitiveSet, StudyCard } from './types';

type TextAlign = 'left' | 'center' | 'right';

const TEXT_ALIGN_KEY = 'kado-text-align';
const FRONT_FONT_SIZE_KEY = 'kado-front-font-size';
const BACK_FONT_SIZE_KEY = 'kado-back-font-size';
const REP_SHORTCUTS_KEY = 'kado-rep-shortcuts';

type RepShortcutAction = 'flip' | RepetitiveRating;
type RepShortcutMap = Record<RepShortcutAction, string>;

const DEFAULT_REP_SHORTCUTS: RepShortcutMap = {
  flip: ' ',
  again: 'ArrowLeft',
  hard: 'ArrowUp',
  good: 'ArrowDown',
  easy: 'ArrowRight',
};

const IGNORED_BIND_KEYS = new Set([
  'Shift',
  'Control',
  'Alt',
  'Meta',
  'CapsLock',
  'Tab',
  'ContextMenu',
  'Dead',
  'Unidentified',
]);

function normalizeShortcutKey(event: KeyboardEvent): string | null {
  if (event.code === 'Space' || event.key === ' ') return ' ';
  if (IGNORED_BIND_KEYS.has(event.key)) return null;
  return event.key.length === 1 ? event.key.toLowerCase() : event.key;
}

function formatShortcutKey(key: string): string {
  switch (key) {
    case ' ':
      return 'Space';
    case 'ArrowLeft':
      return '←';
    case 'ArrowUp':
      return '↑';
    case 'ArrowDown':
      return '↓';
    case 'ArrowRight':
      return '→';
    case 'Enter':
      return '↵';
    case 'Backspace':
      return '⌫';
    default:
      return key.length === 1 ? key.toUpperCase() : key;
  }
}

function loadRepShortcuts(): RepShortcutMap {
  try {
    const raw = localStorage.getItem(REP_SHORTCUTS_KEY);
    if (!raw) return { ...DEFAULT_REP_SHORTCUTS };
    const parsed = JSON.parse(raw) as Partial<RepShortcutMap>;
    const valid = (v: unknown, fallback: string) =>
      typeof v === 'string' && (v === ' ' || v.trim().length > 0) ? v : fallback;
    return {
      flip: valid(parsed.flip, DEFAULT_REP_SHORTCUTS.flip),
      again: valid(parsed.again, DEFAULT_REP_SHORTCUTS.again),
      hard: valid(parsed.hard, DEFAULT_REP_SHORTCUTS.hard),
      good: valid(parsed.good, DEFAULT_REP_SHORTCUTS.good),
      easy: valid(parsed.easy, DEFAULT_REP_SHORTCUTS.easy),
    };
  } catch {
    return { ...DEFAULT_REP_SHORTCUTS };
  }
}

function saveRepShortcuts(map: RepShortcutMap): void {
  try {
    localStorage.setItem(REP_SHORTCUTS_KEY, JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
}

function loadTextAlign(): TextAlign {
  try {
    const saved = localStorage.getItem(TEXT_ALIGN_KEY);
    if (saved === 'left' || saved === 'center' || saved === 'right') return saved;
  } catch {
    // ignore storage errors
  }
  return 'left';
}

function loadFontSize(key: string, fallback: number): number {
  try {
    const saved = Number(localStorage.getItem(key));
    if (!Number.isNaN(saved) && saved >= 20 && saved <= 52) return saved;
  } catch {
    // ignore storage errors
  }
  return fallback;
}

export interface RepetitiveStudyViewProps {
  set: RepetitiveSet;
  decks: Deck[];
  initialCards: StudyCard[];
  effectiveRound: number;
  cardMode: 'flip' | 'reveal';
  soundMuted: boolean;
  onToggleSound: () => void;
  onChangeCardMode: (mode: 'flip' | 'reveal') => void;
  onToggleSwap: () => void;
  onRateCard: (
    deckId: string,
    cardIndex: number,
    rating: RepetitiveRating,
    effectiveRound: number,
    lapsedInSession: boolean,
  ) => void;
  onCompleteRound: (completedRound: number) => void;
  onStartNextRound: () => void;
  onBack: () => void;
  onFlipSound: () => void;
}

export function RepetitiveStudyView({
  set,
  decks,
  initialCards,
  effectiveRound,
  cardMode,
  soundMuted,
  onToggleSound,
  onChangeCardMode,
  onToggleSwap,
  onRateCard,
  onCompleteRound,
  onStartNextRound,
  onBack,
  onFlipSound,
}: RepetitiveStudyViewProps) {
  const [queue, setQueue] = useState<StudyCard[]>(initialCards);
  const [cursor, setCursor] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [roundDone, setRoundDone] = useState(false);
  const [counts, setCounts] = useState<Record<RepetitiveRating, number>>({
    again: 0,
    hard: 0,
    good: 0,
    easy: 0,
  });
  const [requeuedCount, setRequeuedCount] = useState(0);
  const [lapsedKeys, setLapsedKeys] = useState<Set<string>>(() => new Set());
  const [textAlign, setTextAlign] = useState<TextAlign>(loadTextAlign);
  const [frontFontSize, setFrontFontSize] = useState<number>(() =>
    loadFontSize(FRONT_FONT_SIZE_KEY, 36),
  );
  const [backFontSize, setBackFontSize] = useState<number>(() =>
    loadFontSize(BACK_FONT_SIZE_KEY, 24),
  );
  const [shortcuts, setShortcuts] = useState<RepShortcutMap>(loadRepShortcuts);
  const [listeningAction, setListeningAction] = useState<RepShortcutAction | null>(null);
  const [armedRating, setArmedRating] = useState<RepetitiveRating | null>(null);
  const [viewportWidth, setViewportWidth] = useState<number>(() =>
    typeof window !== 'undefined' ? window.innerWidth : 390,
  );
  const leaveTimerRef = useRef<number | null>(null);
  const menuWrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!menuOpen) {
      setListeningAction(null);
      return;
    }
    const onPointerDown = (event: PointerEvent) => {
      if (menuWrapRef.current && !menuWrapRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
        setListeningAction(null);
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [menuOpen]);

  useEffect(() => {
    const onResize = () => setViewportWidth(window.innerWidth);
    window.addEventListener('resize', onResize, { passive: true });
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => () => {
    if (leaveTimerRef.current !== null) window.clearTimeout(leaveTimerRef.current);
  }, []);

  const currentCard = queue[cursor];
  const remaining = Math.max(0, queue.length - cursor);
  const isRevealMode = cardMode === 'reveal';

  const alignClasses =
    textAlign === 'left'
      ? 'text-left items-start'
      : textAlign === 'right'
        ? 'text-right items-end'
        : 'text-center items-center';

  const handleTextAlignChange = (align: TextAlign) => {
    setTextAlign(align);
    try {
      localStorage.setItem(TEXT_ALIGN_KEY, align);
    } catch {
      // ignore
    }
  };

  const handleFrontFontSizeChange = (size: number) => {
    setFrontFontSize(size);
    try {
      localStorage.setItem(FRONT_FONT_SIZE_KEY, String(size));
    } catch {
      // ignore
    }
  };

  const handleBackFontSizeChange = (size: number) => {
    setBackFontSize(size);
    try {
      localStorage.setItem(BACK_FONT_SIZE_KEY, String(size));
    } catch {
      // ignore
    }
  };

  const handleRate = (rating: RepetitiveRating) => {
    if (!currentCard || leaving || roundDone) return;
    setArmedRating(null);
    setLeaving(true);
    const cardKey = repCardKey(currentCard.sourceDeckId!, currentCard.sourceCardIndex!);
    const wasLapsed = lapsedKeys.has(cardKey);
    if (rating === 'again' && !wasLapsed) {
      setLapsedKeys((prev) => {
        const next = new Set(prev);
        next.add(cardKey);
        return next;
      });
    }
    onRateCard(
      currentCard.sourceDeckId!,
      currentCard.sourceCardIndex!,
      rating,
      effectiveRound,
      wasLapsed,
    );
    setCounts((prev) => ({ ...prev, [rating]: prev[rating] + 1 }));

    leaveTimerRef.current = window.setTimeout(() => {
      let nextQueue = queue;
      if (rating === 'again') {
        // Re-insert 3-4 cards ahead inside this same batch until user remembers it
        const insertAt = Math.min(queue.length, cursor + 4);
        const clone: StudyCard = {
          ...currentCard,
          originalIndex: currentCard.originalIndex + 100000 + cursor,
        };
        nextQueue = [...queue.slice(0, insertAt), clone, ...queue.slice(insertAt)];
        setQueue(nextQueue);
        setRequeuedCount((c) => c + 1);
      }

      const nextCursor = cursor + 1;
      setFlipped(false);
      setLeaving(false);

      if (nextCursor >= nextQueue.length) {
        setRoundDone(true);
        onCompleteRound(effectiveRound);
      } else {
        setCursor(nextCursor);
      }
    }, 170);
  };

  const handleRateRef = useRef(handleRate);
  handleRateRef.current = handleRate;
  const handleFlipRef = useRef(() => {
    onFlipSound();
    setFlipped((f) => !f);
  });
  handleFlipRef.current = () => {
    onFlipSound();
    setFlipped((f) => !f);
  };

  const shortcutsRef = useRef(shortcuts);
  shortcutsRef.current = shortcuts;
  const listeningRef = useRef(listeningAction);
  listeningRef.current = listeningAction;
  const armedRef = useRef(armedRating);
  armedRef.current = armedRating;
  const leavingRef = useRef(leaving);
  leavingRef.current = leaving;

  const isDefaultShortcuts =
    shortcuts.flip === DEFAULT_REP_SHORTCUTS.flip &&
    shortcuts.again === DEFAULT_REP_SHORTCUTS.again &&
    shortcuts.hard === DEFAULT_REP_SHORTCUTS.hard &&
    shortcuts.good === DEFAULT_REP_SHORTCUTS.good &&
    shortcuts.easy === DEFAULT_REP_SHORTCUTS.easy;

  const handleResetShortcuts = () => {
    const reset = { ...DEFAULT_REP_SHORTCUTS };
    setShortcuts(reset);
    saveRepShortcuts(reset);
    setListeningAction(null);
  };

  useEffect(() => {
    if (roundDone) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;

      // In-session key-rebinding capture mode
      const targetAction = listeningRef.current;
      if (targetAction) {
        event.preventDefault();
        event.stopPropagation();
        if (event.key === 'Escape') {
          setListeningAction(null);
          return;
        }
        const nextKey = normalizeShortcutKey(event);
        if (!nextKey) return;
        setShortcuts((prev) => {
          const next = { ...prev };
          const oldKey = prev[targetAction];
          // If another action already uses nextKey, swap cleanly so bindings stay unique
          (Object.keys(next) as RepShortcutAction[]).forEach((action) => {
            if (action !== targetAction && next[action] === nextKey) {
              next[action] = oldKey;
            }
          });
          next[targetAction] = nextKey;
          saveRepShortcuts(next);
          return next;
        });
        setListeningAction(null);
        return;
      }

      const target = event.target as HTMLElement | null;
      if (
        target &&
        ((target.tagName === 'INPUT' && (target as HTMLInputElement).type !== 'range') ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (event.repeat) return;

      if (event.key === 'Escape' && armedRef.current !== null) {
        event.preventDefault();
        setArmedRating(null);
        return;
      }

      const pressed = normalizeShortcutKey(event);
      if (!pressed) return;
      const map = shortcutsRef.current;

      if (pressed === map.flip) {
        event.preventDefault();
        handleFlipRef.current();
        return;
      }

      if (leavingRef.current) return;
      let matched: RepetitiveRating | null = null;
      if (pressed === map.again) matched = 'again';
      else if (pressed === map.hard) matched = 'hard';
      else if (pressed === map.good) matched = 'good';
      else if (pressed === map.easy) matched = 'easy';

      if (!matched) return;
      event.preventDefault();
      if (armedRef.current === matched) {
        armedRef.current = null;
        setArmedRating(null);
        handleRateRef.current(matched);
      } else {
        armedRef.current = matched;
        setArmedRating(matched);
      }
    };
    window.addEventListener('keydown', onKeyDown, { capture: true });
    return () => window.removeEventListener('keydown', onKeyDown, { capture: true });
  }, [roundDone]);

  if (roundDone) {
    const stats = getRepetitiveSetStats(set, decks);
    const masteryPct =
      stats.totalCards > 0 ? Math.round((stats.masteredCount / stats.totalCards) * 100) : 0;

    return (
      <div className="app-grid min-h-[100dvh] px-4 pb-[calc(env(safe-area-inset-bottom)+1.5rem)] pt-[calc(env(safe-area-inset-top)+1rem)] text-[#F3F3F3] sm:px-8">
        <main className="mx-auto flex min-h-[calc(100dvh-2.5rem)] max-w-md flex-col justify-between gap-6">
          <header className="flex items-center justify-between">
            <button
              onClick={onBack}
              aria-label="Back to Repetitive"
              className="grid h-10 w-10 place-items-center rounded-xl border border-white/[0.12] bg-[#1C1D20] text-[#D5D5D8] transition hover:bg-white/[0.1] hover:text-white active:scale-95"
            >
              <ArrowLeft size={17} />
            </button>
            <span className="text-xs font-medium tabular-nums text-[#8E8E93]">
              Round {effectiveRound} complete
            </span>
            <div className="w-10" />
          </header>

          <div className="space-y-5">
            <div className="rounded-3xl border border-white/[0.1] bg-[#18191C] p-6 shadow-2xl">
              <p className="text-xs text-[#8E8E93]">{set.title}</p>
              <div className="mt-2 flex items-baseline justify-between">
                <h1 className="text-3xl font-semibold tracking-tight tabular-nums text-[#F3F3F3]">
                  {masteryPct}%
                </h1>
                <span className="text-xs tabular-nums text-[#8E8E93]">
                  {stats.masteredCount} / {stats.totalCards} mastered
                </span>
              </div>
              <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
                <div
                  className="h-full rounded-full bg-[#A3C9A8] transition-all duration-500"
                  style={{ width: `${masteryPct}%` }}
                />
              </div>

              <div className="mt-5 grid grid-cols-4 gap-2 text-center">
                <div className="rounded-xl border border-[#d77f78]/20 bg-[#3a2728]/50 py-2.5">
                  <p className="text-base font-semibold tabular-nums text-[#e6a39d]">{counts.again}</p>
                  <p className="mt-0.5 text-[10px] text-[#e6a39d]/75">Again</p>
                </div>
                <div className="rounded-xl border border-[#E5C687]/20 bg-[#382f1e]/60 py-2.5">
                  <p className="text-base font-semibold tabular-nums text-[#E5C687]">{counts.hard}</p>
                  <p className="mt-0.5 text-[10px] text-[#E5C687]/75">Hard</p>
                </div>
                <div className="rounded-xl border border-[#A3C9A8]/20 bg-[#26342b]/60 py-2.5">
                  <p className="text-base font-semibold tabular-nums text-[#B8D9BC]">{counts.good}</p>
                  <p className="mt-0.5 text-[10px] text-[#B8D9BC]/75">Good</p>
                </div>
                <div className="rounded-xl border border-[#9EC5E5]/20 bg-[#1e2d3f]/60 py-2.5">
                  <p className="text-base font-semibold tabular-nums text-[#9EC5E5]">{counts.easy}</p>
                  <p className="mt-0.5 text-[10px] text-[#9EC5E5]/75">Easy</p>
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-white/[0.07] bg-white/[0.03] px-4 py-3 text-xs text-[#8E8E93] flex items-center justify-between">
              <span>Up next · Round {set.currentRound}</span>
              <span className="tabular-nums text-[#D5D5D8]">
                {stats.dueCount} due · {stats.newCount} new
              </span>
            </div>
          </div>

          <div className="space-y-2.5">
            <button
              type="button"
              onClick={onStartNextRound}
              className="flex min-h-[48px] w-full items-center justify-between rounded-2xl border border-white/[0.16] bg-[#F3F3F3] px-5 py-3.5 text-left text-sm font-semibold text-[#121214] transition hover:bg-white active:scale-[0.98]"
            >
              <span>
                Start Round {set.currentRound} ({stats.nextBatchCount} cards)
              </span>
              <ChevronRight size={17} />
            </button>
            <button
              type="button"
              onClick={onBack}
              className="flex min-h-[46px] w-full items-center justify-center rounded-2xl border border-white/[0.1] bg-white/[0.05] px-5 py-3 text-sm font-medium text-[#D5D5D8] transition hover:bg-white/[0.1] active:scale-[0.98]"
            >
              Back to Repetitive
            </button>
          </div>
        </main>
      </div>
    );
  }

  if (!currentCard) return null;

  const swapped = Boolean(set.swapped);
  const displayFront = swapped ? currentCard.back : currentCard.front;
  const displayBack = swapped ? currentCard.front : currentCard.back;
  const frontSize = getScaledFontSize(displayFront, frontFontSize, 'front', isRevealMode, viewportWidth);
  const backSize = getScaledFontSize(displayBack, backFontSize, 'back', isRevealMode, viewportWidth);
  const progressPct = queue.length > 0 ? Math.round(((cursor + 1) / queue.length) * 100) : 0;
  const currentCardKey = repCardKey(currentCard.sourceDeckId!, currentCard.sourceCardIndex!);
  const currentCardState = set.cardStates[currentCardKey];
  const isCurrentLapsed = lapsedKeys.has(currentCardKey);
  const hardOffset = getNextRepetitiveInterval(currentCardState, 'hard', isCurrentLapsed).offset;
  const goodOffset = getNextRepetitiveInterval(currentCardState, 'good', isCurrentLapsed).offset;
  const easyOffset = getNextRepetitiveInterval(currentCardState, 'easy', isCurrentLapsed).offset;

  return (
    <div className="app-grid h-[100dvh] max-h-[100dvh] overflow-hidden overscroll-none flex flex-col px-4 pt-[calc(env(safe-area-inset-top)+1rem)] text-[#F3F3F3] sm:px-8">
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col min-h-0">
        {/* Header */}
        <header className="flex items-center justify-between gap-2.5 sm:gap-3">
          <button
            onClick={onBack}
            aria-label="Back to Repetitive"
            className="grid h-10 w-10 sm:h-11 sm:w-11 shrink-0 place-items-center rounded-xl border border-white/[0.12] bg-[#1C1D20] text-[#D5D5D8] shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] transition hover:bg-white/[0.1] hover:text-white active:scale-95"
          >
            <ArrowLeft size={18} />
          </button>

          <div className="min-w-0 flex-1 text-left sm:text-center">
            <p className="truncate text-sm font-medium text-[#F3F3F3]">{set.title}</p>
            <p className="mt-0.5 text-xs tabular-nums text-[#8E8E93]">
              Round {effectiveRound} · {remaining} left
              {requeuedCount > 0 ? ` · ${requeuedCount} again` : ''}
            </p>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2">
            <button
              onClick={onToggleSound}
              aria-label={soundMuted ? 'Turn sound on' : 'Mute sounds'}
              className="grid h-10 w-10 sm:h-11 sm:w-11 place-items-center rounded-xl border border-white/[0.12] bg-[#1C1D20] text-[#D5D5D8] shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] transition hover:bg-white/[0.1] hover:text-white active:scale-95"
            >
              {soundMuted ? <VolumeX size={17} /> : <Volume2 size={17} />}
            </button>
            <div ref={menuWrapRef} className="relative">
              <button
                onClick={() => setMenuOpen((o) => !o)}
                aria-label="Options"
                className="grid h-10 w-10 sm:h-11 sm:w-11 place-items-center rounded-xl border border-white/[0.12] bg-[#1C1D20] text-[#D5D5D8] shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] transition hover:bg-white/[0.1] hover:text-white active:scale-95"
              >
                <MoreVertical size={18} />
              </button>

              {menuOpen && (
                <div className="absolute right-0 top-12 z-30 w-56 overflow-hidden rounded-2xl border border-white/10 bg-[#242529]/95 p-1.5 shadow-2xl backdrop-blur-xl">
                  <div className="px-2.5 pb-1 pt-2">
                    <span className="mb-1.5 block text-[11px] font-medium text-[#8E8E93]">Card style</span>
                    <div className="grid grid-cols-2 gap-1 rounded-xl border border-white/[.08] bg-[#18191C] p-1">
                      <button
                        type="button"
                        onClick={() => onChangeCardMode('flip')}
                        className={`flex h-7 items-center justify-center gap-1.5 rounded-lg text-[11px] transition ${
                          cardMode === 'flip' ? 'bg-white/[.14] text-[#F3F3F3]' : 'text-[#8E8E93] hover:text-white'
                        }`}
                      >
                        <FlipHorizontal2 size={13} /> Flip
                      </button>
                      <button
                        type="button"
                        onClick={() => onChangeCardMode('reveal')}
                        className={`flex h-7 items-center justify-center gap-1.5 rounded-lg text-[11px] transition ${
                          cardMode === 'reveal' ? 'bg-white/[.14] text-[#F3F3F3]' : 'text-[#8E8E93] hover:text-white'
                        }`}
                      >
                        <Eye size={13} /> Reveal
                      </button>
                    </div>
                  </div>
                  <div className="px-2.5 py-2">
                    <span className="mb-1.5 block text-[11px] font-medium text-[#8E8E93]">Text align</span>
                    <div className="grid grid-cols-3 gap-1 rounded-xl border border-white/[.08] bg-[#18191C] p-1">
                      {(
                        [
                          { value: 'left', icon: AlignLeft },
                          { value: 'center', icon: AlignCenter },
                          { value: 'right', icon: AlignRight },
                        ] as const
                      ).map(({ value, icon: Icon }) => (
                        <button
                          key={value}
                          type="button"
                          onClick={() => handleTextAlignChange(value)}
                          className={`grid h-7 place-items-center rounded-lg transition ${
                            textAlign === value ? 'bg-white/[.14] text-[#F3F3F3]' : 'text-[#8E8E93] hover:text-white'
                          }`}
                        >
                          <Icon size={14} />
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="px-2.5 pb-2 pt-1">
                    <div className="mb-1.5 flex items-center justify-between">
                      <span className="text-[11px] font-medium text-[#8E8E93]">
                        {flipped ? 'Back font size' : 'Front font size'}
                      </span>
                      <span className="text-[11px] tabular-nums text-[#8E8E93]">
                        {flipped ? backFontSize : frontFontSize}px
                      </span>
                    </div>
                    <input
                      type="range"
                      min={20}
                      max={52}
                      step={2}
                      value={flipped ? backFontSize : frontFontSize}
                      onChange={(e) =>
                        flipped
                          ? handleBackFontSizeChange(Number(e.target.value))
                          : handleFrontFontSizeChange(Number(e.target.value))
                      }
                      className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-white/[0.12] accent-[#F3F3F3]"
                    />
                  </div>

                  {/* Customizable Keyboard Shortcuts */}
                  <div className="border-t border-white/[0.08] px-2.5 pb-2 pt-2">
                    <div className="mb-1.5 flex items-center justify-between">
                      <span className="text-[11px] font-medium text-[#8E8E93]">Shortcuts</span>
                      {!isDefaultShortcuts && (
                        <button
                          type="button"
                          onClick={handleResetShortcuts}
                          className="text-[10px] text-[#9EC5E5] transition-colors hover:text-white"
                        >
                          Reset
                        </button>
                      )}
                    </div>
                    <div className="space-y-1">
                      <button
                        type="button"
                        onClick={() =>
                          setListeningAction((cur) => (cur === 'flip' ? null : 'flip'))
                        }
                        className={`flex h-7 w-full items-center justify-between rounded-lg border px-2 text-[11px] transition-colors ${
                          listeningAction === 'flip'
                            ? 'border-[#F3F3F3]/60 bg-white/[0.14] text-[#F3F3F3]'
                            : 'border-white/[0.07] bg-[#18191C] text-[#B8B8BF] hover:border-white/[0.16] hover:text-white'
                        }`}
                      >
                        <span>Flip card</span>
                        <kbd className="font-sans text-[11px] font-semibold text-[#F3F3F3]">
                          {listeningAction === 'flip' ? 'Press…' : formatShortcutKey(shortcuts.flip)}
                        </kbd>
                      </button>

                      <div className="grid grid-cols-2 gap-1">
                        {(
                          [
                            { rating: 'again', label: 'Again' },
                            { rating: 'hard', label: 'Hard' },
                            { rating: 'good', label: 'Good' },
                            { rating: 'easy', label: 'Easy' },
                          ] as const
                        ).map(({ rating, label }) => {
                          const listening = listeningAction === rating;
                          return (
                            <button
                              key={rating}
                              type="button"
                              onClick={() =>
                                setListeningAction((cur) => (cur === rating ? null : rating))
                              }
                              className={`flex h-7 items-center justify-between rounded-lg border px-2 text-[11px] transition-colors ${
                                listening
                                  ? 'border-[#F3F3F3]/60 bg-white/[0.14] text-[#F3F3F3]'
                                  : 'border-white/[0.07] bg-[#18191C] text-[#B8B8BF] hover:border-white/[0.16] hover:text-white'
                              }`}
                            >
                              <span>{label}</span>
                              <kbd className="font-sans text-[11px] font-semibold text-[#F3F3F3]">
                                {listening ? 'Press…' : formatShortcutKey(shortcuts[rating])}
                              </kbd>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  {/* Swap Front & Back */}
                  <div className="border-t border-white/[0.08] p-1">
                    <button
                      type="button"
                      onClick={() => {
                        setFlipped(false);
                        setMenuOpen(false);
                        onToggleSwap();
                      }}
                      className="flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-left text-xs text-[#D8D8DB] transition-colors hover:bg-white/[0.07]"
                    >
                      <span className="inline-flex items-center gap-2.5">
                        <ArrowLeftRight size={14} className="text-[#96969C]" />
                        <span>Swap front &amp; back</span>
                      </span>
                      {swapped && (
                        <span className="text-[10px] font-medium text-[#A3C9A8]">Swapped</span>
                      )}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Continuous Progress Bar */}
        <div className="mt-5 h-1 w-full overflow-hidden rounded-full bg-white/[0.08]">
          <div
            className="h-full rounded-full bg-[#A3C9A8] transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        {/* Card Stage */}
        <div className="flex flex-1 min-h-0 items-center justify-center py-5 sm:py-8">
          <div
            className={`${isRevealMode ? '' : 'card-scene '}relative h-full max-h-[520px] min-h-[360px] w-full max-w-[540px] sm:max-h-[540px]`}
          >
            {queue[cursor + 1] && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 rounded-[28px] border border-white/[0.07] bg-[#18191C] shadow-2xl transition-transform duration-200 ease-out"
                style={{
                  transform: `translate3d(0, ${leaving ? 0 : 12}px, 0) scale(${leaving ? 1 : 0.95})`,
                }}
              />
            )}

            <button
              key={currentCard.originalIndex}
              onClick={() => {
                if (menuOpen) {
                  setMenuOpen(false);
                  return;
                }
                onFlipSound();
                setFlipped((f) => !f);
              }}
              aria-label={isRevealMode ? 'Reveal answer' : 'Flip card'}
              className={`${isRevealMode ? 'card-reveal' : 'card-flipper'} relative h-full w-full select-none text-left ${
                !isRevealMode && flipped ? 'is-flipped' : ''
              }`}
              style={{
                transform: leaving
                  ? `translate3d(-32px, 0, 0) scale(0.98)${!isRevealMode && flipped ? ' rotateY(180deg)' : ''}`
                  : `translate3d(0, 0, 0)${!isRevealMode && flipped ? ' rotateY(180deg)' : ''}`,
                opacity: leaving ? 0 : 1,
              }}
            >
              {isRevealMode ? (
                <div className="absolute inset-0 overflow-hidden rounded-[28px] border border-white/[0.11] bg-[#1C1D20] shadow-[0_14px_32px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(255,255,255,0.08)]">
                  <div className="relative z-10 flex h-full w-full flex-col overflow-y-auto overscroll-contain px-6 py-7 md:px-10 sm:py-10">
                    <div className={`my-auto flex w-full flex-col ${alignClasses}`}>
                      <p
                        style={{
                          fontSize: `${frontSize}px`,
                          wordBreak: 'keep-all',
                          overflowWrap: 'break-word',
                        }}
                        className="animate-card-text-fade-in w-full whitespace-pre-wrap font-medium leading-[1.3] tracking-[-.03em] text-[#F3F3F3]"
                      >
                        {renderCardText(displayFront)}
                      </p>
                      <div
                        className={`my-4 h-px w-12 shrink-0 rounded-full bg-white/[0.12] transition-opacity duration-[260ms] ${
                          flipped ? 'opacity-100' : 'opacity-40'
                        }`}
                      />
                      <div className="relative w-full">
                        <p
                          style={{
                            fontSize: `${backSize}px`,
                            wordBreak: 'keep-all',
                            overflowWrap: 'break-word',
                          }}
                          aria-hidden={!flipped}
                          className={`w-full whitespace-pre-wrap leading-[1.45] tracking-[-.02em] text-[#EAEAEA] transition-[opacity,filter,transform] duration-[280ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
                            flipped
                              ? 'opacity-100 blur-0 translate-y-0 scale-100'
                              : 'opacity-0 blur-[6px] translate-y-1.5 scale-[0.98] pointer-events-none'
                          }`}
                        >
                          {renderCardText(displayBack)}
                        </p>
                        <span
                          aria-hidden={flipped}
                          className={`pointer-events-none absolute inset-x-0 top-0 text-xs text-[#686870] transition-[opacity,transform] duration-[220ms] ${
                            flipped ? 'opacity-0 -translate-y-1' : 'opacity-100 translate-y-0'
                          }`}
                        >
                          Tap to reveal
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                <>
                  <div className="card-face card-front absolute inset-0 rounded-[28px] border border-white/[0.1] bg-[#1C1D20] shadow-[0_14px_32px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(255,255,255,0.08)]">
                    <div className="relative z-10 flex h-full w-full flex-col overflow-y-auto overscroll-contain px-6 py-7 md:px-10 sm:py-10">
                      <div className={`my-auto flex w-full flex-col ${alignClasses}`}>
                        <p
                          style={{
                            fontSize: `${frontSize}px`,
                            wordBreak: 'keep-all',
                            overflowWrap: 'break-word',
                          }}
                          className="animate-card-text-fade-in w-full whitespace-pre-wrap font-medium leading-[1.3] tracking-[-.03em] text-[#F3F3F3]"
                        >
                          {renderCardText(displayFront)}
                        </p>
                      </div>
                    </div>
                  </div>
                  <div className="card-face card-back absolute inset-0 rounded-[28px] border border-white/[0.14] bg-[#222428] shadow-[inset_0_1px_1px_rgba(255,255,255,0.12),0_14px_32px_rgba(0,0,0,0.4)]">
                    <div className="relative z-10 flex h-full w-full flex-col overflow-y-auto overscroll-contain px-6 py-7 md:px-10 sm:py-10">
                      <div className={`my-auto flex w-full flex-col ${alignClasses}`}>
                        <p
                          style={{
                            fontSize: `${backSize}px`,
                            wordBreak: 'keep-all',
                            overflowWrap: 'break-word',
                          }}
                          className="w-full whitespace-pre-wrap leading-[1.45] tracking-[-.02em] text-[#EAEAEA]"
                        >
                          {renderCardText(displayBack)}
                        </p>
                      </div>
                    </div>
                  </div>
                </>
              )}
            </button>
          </div>
        </div>

        {/* 4-Button Anki-Style Session Rating Bar */}
        <div className="mx-auto grid w-full max-w-[540px] grid-cols-4 gap-2 pb-[calc(env(safe-area-inset-bottom)+1rem)] sm:gap-2.5">
          <button
            type="button"
            onClick={() => handleRate('again')}
            className={`relative flex flex-col items-center justify-center rounded-xl border py-2.5 text-[#e6a39d] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] transition-[transform,background-color,border-color,box-shadow] duration-150 active:scale-95 ${
              armedRating === 'again'
                ? '-translate-y-0.5 border-[#e6a39d] bg-[#523234] ring-2 ring-[#e6a39d]/45'
                : 'border-[#d77f78]/30 bg-[#3a2728]/85 hover:bg-[#4a2d2e]'
            }`}
          >
            <kbd
              className={`pointer-events-none absolute right-2 top-1.5 hidden font-sans text-[10px] sm:inline ${
                armedRating === 'again' ? 'font-semibold opacity-100' : 'opacity-45'
              }`}
            >
              {formatShortcutKey(shortcuts.again)}
            </kbd>
            <span className="inline-flex items-center gap-1 text-xs sm:text-sm font-medium">
              <RotateCcw size={12} className="hidden sm:inline" />
              Again
            </span>
            <span className="mt-0.5 text-[10px] opacity-70">Soon</span>
          </button>

          <button
            type="button"
            onClick={() => handleRate('hard')}
            className={`relative flex flex-col items-center justify-center rounded-xl border py-2.5 text-[#E5C687] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] transition-[transform,background-color,border-color,box-shadow] duration-150 active:scale-95 ${
              armedRating === 'hard'
                ? '-translate-y-0.5 border-[#E5C687] bg-[#4e3f24] ring-2 ring-[#E5C687]/45'
                : 'border-[#E5C687]/30 bg-[#382f1e]/85 hover:bg-[#483b24]'
            }`}
          >
            <kbd
              className={`pointer-events-none absolute right-2 top-1.5 hidden font-sans text-[10px] sm:inline ${
                armedRating === 'hard' ? 'font-semibold opacity-100' : 'opacity-45'
              }`}
            >
              {formatShortcutKey(shortcuts.hard)}
            </kbd>
            <span className="text-xs sm:text-sm font-medium">Hard</span>
            <span className="mt-0.5 text-[10px] tabular-nums opacity-70">+{hardOffset} rnd</span>
          </button>

          <button
            type="button"
            onClick={() => handleRate('good')}
            className={`relative flex flex-col items-center justify-center rounded-xl border py-2.5 text-[#B8D9BC] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] transition-[transform,background-color,border-color,box-shadow] duration-150 active:scale-95 ${
              armedRating === 'good'
                ? '-translate-y-0.5 border-[#A3C9A8] bg-[#334b3a] ring-2 ring-[#A3C9A8]/45'
                : 'border-[#A3C9A8]/30 bg-[#26342b]/85 hover:bg-[#2e4234]'
            }`}
          >
            <kbd
              className={`pointer-events-none absolute right-2 top-1.5 hidden font-sans text-[10px] sm:inline ${
                armedRating === 'good' ? 'font-semibold opacity-100' : 'opacity-45'
              }`}
            >
              {formatShortcutKey(shortcuts.good)}
            </kbd>
            <span className="text-xs sm:text-sm font-medium">Good</span>
            <span className="mt-0.5 text-[10px] tabular-nums opacity-70">+{goodOffset} rnd</span>
          </button>

          <button
            type="button"
            onClick={() => handleRate('easy')}
            className={`relative flex flex-col items-center justify-center rounded-xl border py-2.5 text-[#9EC5E5] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] transition-[transform,background-color,border-color,box-shadow] duration-150 active:scale-95 ${
              armedRating === 'easy'
                ? '-translate-y-0.5 border-[#9EC5E5] bg-[#28405c] ring-2 ring-[#9EC5E5]/45'
                : 'border-[#9EC5E5]/30 bg-[#1e2d3f]/85 hover:bg-[#253952]'
            }`}
          >
            <kbd
              className={`pointer-events-none absolute right-2 top-1.5 hidden font-sans text-[10px] sm:inline ${
                armedRating === 'easy' ? 'font-semibold opacity-100' : 'opacity-45'
              }`}
            >
              {formatShortcutKey(shortcuts.easy)}
            </kbd>
            <span className="text-xs sm:text-sm font-medium">Easy</span>
            <span className="mt-0.5 text-[10px] tabular-nums opacity-70">+{easyOffset} rnd</span>
          </button>
        </div>
      </main>
    </div>
  );
}
