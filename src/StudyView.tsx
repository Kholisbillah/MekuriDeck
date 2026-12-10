import { useEffect, useRef, useState, type MouseEvent, type PointerEvent as ReactPointerEvent } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowLeft,
  ArrowLeftRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Eye,
  FlipHorizontal2,
  List,
  MoreVertical,
  Pause,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Shuffle,
  Trash2,
  Volume2,
  VolumeX,
  XCircle,
} from 'lucide-react';
import type { CardMode, Deck, StudyCard } from './types';

export type Answer = 'got' | 'missed';
type TextAlign = 'left' | 'center' | 'right';

const TEXT_ALIGN_KEY = 'kado-text-align';
const FRONT_FONT_SIZE_KEY = 'kado-front-font-size';
const BACK_FONT_SIZE_KEY = 'kado-back-font-size';
const AUTOPLAY_SPEED_KEY = 'kado-autoplay-speed';

function loadAutoPlaySpeed(): number {
  try {
    const saved = Number(localStorage.getItem(AUTOPLAY_SPEED_KEY));
    if (!Number.isNaN(saved) && saved >= 1.5 && saved <= 8) return saved;
  } catch {
    // ignore storage errors
  }
  return 3;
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

const CJK_RE = /[\u3000-\u9FFF\uF900-\uFAFF\uFF00-\uFFEF]/;

function getVisualWeight(text: string): number {
  let weight = 0;
  for (const ch of text) {
    weight += CJK_RE.test(ch) ? 1.75 : 1;
  }
  return weight;
}

function getScaledFontSize(
  text: string,
  baseSize: number,
  role: 'front' | 'back',
  isRevealMode = false,
): number {
  const lines = text.split('\n');
  const totalWeight = getVisualWeight(text);
  const extraLines = Math.max(0, lines.length - (role === 'front' ? 2 : 3));
  const effectiveWeight = totalWeight + extraLines * (role === 'front' ? 14 : 18);

  // Comfort thresholds before scaling starts (smaller slightly in single-side reveal since front & back share height)
  const threshold = role === 'front' ? (isRevealMode ? 14 : 16) : isRevealMode ? 34 : 42;
  const minSize = role === 'front' ? (isRevealMode ? 17 : 18) : isRevealMode ? 15 : 16;

  if (effectiveWeight <= threshold) return baseSize;

  // Square-root curve matches 2D card area (fontSize²), keeping long text readable and never tiny
  const scale = Math.sqrt(threshold / effectiveWeight);
  return Math.max(minSize, Math.min(baseSize, Math.round(baseSize * scale)));
}

function renderCardText(text: string) {
  const parts = text.split(/(（[^）]+）|\([^)]+\))/g);
  if (parts.length === 1) return text;
  return parts.map((part, idx) => {
    if (!part) return null;
    const isParen =
      (part.startsWith('（') && part.endsWith('）')) ||
      (part.startsWith('(') && part.endsWith(')'));
    if (isParen) {
      return (
        <span key={idx} className="inline-block max-w-full align-baseline">
          {part}
        </span>
      );
    }
    return part;
  });
}

interface StudyViewProps {
  deck: Deck | null;
  cards: StudyCard[];
  card: StudyCard;
  index: number;
  total: number;
  flipped: boolean;
  cardMode: 'flip' | 'reveal';
  answers: Record<number, Answer>;
  menuOpen: boolean;
  soundMuted: boolean;
  onBack: () => void;
  onFlip: () => void;
  onToggleSound: () => void;
  onMenu: () => void;
  onAnswer: (answer: Answer) => void;
  onPrevious: () => void;
  onNext: () => void;
  onAutoNext: () => void;
  onChangeMode: (mode: CardMode) => void;
  onRestartSession: () => void;
  onRestartFullDeck: () => void;
  isSubsetSession: boolean;
  isCombined?: boolean;
  onShuffle: () => void;
  onSwap: () => void;
  onAdd: () => void;
  onEdit: () => void;
  onDelete: () => void;
}

export function StudyView({
  deck,
  cards,
  card,
  index,
  total,
  flipped,
  cardMode,
  answers,
  menuOpen,
  soundMuted,
  onBack,
  onFlip,
  onToggleSound,
  onMenu,
  onAnswer,
  onPrevious,
  onNext,
  onAutoNext,
  onChangeMode,
  onRestartSession,
  onRestartFullDeck,
  isSubsetSession,
  isCombined = false,
  onShuffle,
  onSwap,
  onAdd,
  onEdit,
  onDelete,
}: StudyViewProps) {
  const [exitDirection, setExitDirection] = useState<Answer | null>(null);
  const [enterFromLeft, setEnterFromLeft] = useState(false);
  const [textAlign, setTextAlign] = useState<TextAlign>(loadTextAlign);
  const [frontFontSize, setFrontFontSize] = useState<number>(() => loadFontSize(FRONT_FONT_SIZE_KEY, 36));
  const [backFontSize, setBackFontSize] = useState<number>(() => loadFontSize(BACK_FONT_SIZE_KEY, 24));
  const [isAutoPlay, setIsAutoPlay] = useState(false);
  const [autoPlaySpeed, setAutoPlaySpeed] = useState<number>(loadAutoPlaySpeed);
  const [autoAdvancing, setAutoAdvancing] = useState(false);

  const activeCardRef = useRef<HTMLButtonElement | null>(null);
  const card2Ref = useRef<HTMLDivElement | null>(null);
  const card3Ref = useRef<HTMLDivElement | null>(null);
  const frontFaceRef = useRef<HTMLDivElement | null>(null);
  const backFaceRef = useRef<HTMLDivElement | null>(null);
  const frontGlowRef = useRef<HTMLDivElement | null>(null);
  const backGlowRef = useRef<HTMLDivElement | null>(null);
  const dragXRef = useRef(0);
  const rafRef = useRef<number | null>(null);
  const flippedRef = useRef(flipped);
  flippedRef.current = flipped;
  const cardModeRef = useRef(cardMode);
  cardModeRef.current = cardMode;

  const handleTextAlignChange = (align: TextAlign) => {
    setTextAlign(align);
    try {
      localStorage.setItem(TEXT_ALIGN_KEY, align);
    } catch {
      // ignore storage errors
    }
  };

  const handleFrontFontSizeChange = (size: number) => {
    setFrontFontSize(size);
    try {
      localStorage.setItem(FRONT_FONT_SIZE_KEY, String(size));
    } catch {
      // ignore storage errors
    }
  };

  const handleBackFontSizeChange = (size: number) => {
    setBackFontSize(size);
    try {
      localStorage.setItem(BACK_FONT_SIZE_KEY, String(size));
    } catch {
      // ignore storage errors
    }
  };

  const handleAutoPlaySpeedChange = (speed: number) => {
    setAutoPlaySpeed(speed);
    try {
      localStorage.setItem(AUTOPLAY_SPEED_KEY, String(speed));
    } catch {
      // ignore storage errors
    }
  };

  const alignClasses =
    textAlign === 'left'
      ? 'text-left items-start'
      : textAlign === 'right'
        ? 'text-right items-end'
        : 'text-center items-center';

  const pointerStartX = useRef<number | null>(null);
  const pointerMoved = useRef(false);
  const swipeTimer = useRef<number | null>(null);

  const gotCount = Object.values(answers).filter((a) => a === 'got').length;
  const missedCount = Object.values(answers).filter((a) => a === 'missed').length;
  const windowCards = cards.slice(index, index + 3);

  useEffect(() => () => {
    if (swipeTimer.current !== null) window.clearTimeout(swipeTimer.current);
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
  }, []);

  const applyDragVisuals = (offset: number) => {
    const dragProgress = Math.min(Math.abs(offset) / 160, 1);
    const swipeProgress = Math.min(Math.abs(offset) / 120, 1);

    if (activeCardRef.current) {
      const shouldRotate = cardModeRef.current === 'flip' && flippedRef.current;
      activeCardRef.current.style.transform = `translate3d(${offset}px, 0, 0) rotate(${offset / 18}deg)${
        shouldRotate ? ' rotateY(180deg)' : ''
      }`;
    }
    if (card2Ref.current) {
      const s2 = 0.95 + 0.05 * dragProgress;
      const y2 = 12 * (1 - dragProgress);
      card2Ref.current.style.transform = `translate3d(0, ${y2}px, 0) scale(${s2})`;
    }
    if (card3Ref.current) {
      const s3 = 0.90 + 0.05 * dragProgress;
      const y3 = 24 - 12 * dragProgress;
      card3Ref.current.style.transform = `translate3d(0, ${y3}px, 0) scale(${s3})`;
    }

    const borderColor =
      offset !== 0
        ? offset > 0
          ? 'rgba(163, 201, 168, 0.35)'
          : 'rgba(239, 108, 108, 0.35)'
        : '';
    if (frontFaceRef.current) frontFaceRef.current.style.borderColor = borderColor;
    if (backFaceRef.current) backFaceRef.current.style.borderColor = borderColor;

    const gradient =
      offset > 0
        ? 'linear-gradient(to left, rgba(163, 201, 168, 0.22), transparent 65%)'
        : 'linear-gradient(to right, rgba(239, 108, 108, 0.22), transparent 65%)';
    if (frontGlowRef.current) {
      frontGlowRef.current.style.background = offset !== 0 ? gradient : '';
      frontGlowRef.current.style.opacity = offset !== 0 ? String(swipeProgress) : '0';
    }
    if (backGlowRef.current) {
      backGlowRef.current.style.background = offset !== 0 ? gradient : '';
      backGlowRef.current.style.opacity = offset !== 0 ? String(swipeProgress) : '0';
    }
  };

  const resetDragVisuals = () => {
    dragXRef.current = 0;
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    activeCardRef.current?.classList.remove('is-dragging');
    applyDragVisuals(0);
  };

  // Keep screen awake (iOS 16.4+ / Android) while Auto-Play is active, and pause if app goes to background
  useEffect(() => {
    if (!isAutoPlay) return;
    let wakeLock: { release: () => Promise<void> } | null = null;
    let cancelled = false;

    const requestWakeLock = async () => {
      try {
        const nav = navigator as Navigator & {
          wakeLock?: { request: (type: 'screen') => Promise<{ release: () => Promise<void> }> };
        };
        if (nav.wakeLock) {
          const sentinel = await nav.wakeLock.request('screen');
          if (cancelled) {
            void sentinel.release();
          } else {
            wakeLock = sentinel;
          }
        }
      } catch {
        // ignore unsupported or rejected wake lock
      }
    };

    void requestWakeLock();

    const handleVisibility = () => {
      if (document.hidden) setIsAutoPlay(false);
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', handleVisibility);
      if (wakeLock) void wakeLock.release().catch(() => {});
    };
  }, [isAutoPlay]);

  // 2-stage Auto-Play loop: Front -> (speed) -> Flip/Reveal -> (speed) -> Smooth advance & loop
  const onFlipRef = useRef(onFlip);
  onFlipRef.current = onFlip;
  const onAutoNextRef = useRef(onAutoNext);
  onAutoNextRef.current = onAutoNext;

  useEffect(() => {
    if (!isAutoPlay || menuOpen || total === 0 || exitDirection) {
      setAutoAdvancing(false);
      return;
    }

    const delayMs = Math.round(autoPlaySpeed * 1000);
    let stepTimer: number | null = null;
    let nextTimer: number | null = null;

    if (!flipped) {
      // Stage 1: Show front, then reveal/flip answer
      stepTimer = window.setTimeout(() => {
        onFlipRef.current();
      }, delayMs);
    } else {
      // Stage 2: Show answer, then smoothly fade/slide out and advance to next card (looping at end)
      stepTimer = window.setTimeout(() => {
        setAutoAdvancing(true);
        nextTimer = window.setTimeout(() => {
          onAutoNextRef.current();
          setAutoAdvancing(false);
        }, 220);
      }, delayMs);
    }

    return () => {
      if (stepTimer !== null) window.clearTimeout(stepTimer);
      if (nextTimer !== null) window.clearTimeout(nextTimer);
    };
  }, [isAutoPlay, flipped, index, autoPlaySpeed, cardMode, menuOpen, total, exitDirection]);

  const triggerExit = (answer: Answer) => {
    if (exitDirection) return;
    if (isAutoPlay) setIsAutoPlay(false);
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    dragXRef.current = 0;
    activeCardRef.current?.classList.remove('is-dragging');
    if (frontFaceRef.current) frontFaceRef.current.style.borderColor = '';
    if (backFaceRef.current) backFaceRef.current.style.borderColor = '';
    if (frontGlowRef.current) frontGlowRef.current.style.opacity = '0';
    if (backGlowRef.current) backGlowRef.current.style.opacity = '0';
    setExitDirection(answer);
    swipeTimer.current = window.setTimeout(() => {
      setExitDirection(null);
      onAnswer(answer);
    }, 210);
  };

  const triggerExitRef = useRef(triggerExit);
  triggerExitRef.current = triggerExit;

  useEffect(() => {
    const handleAnswerKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) {
        return;
      }
      const key = event.key.toLowerCase();
      if (event.key === 'ArrowUp' || key === 'd') {
        event.preventDefault();
        triggerExitRef.current('got');
      } else if (event.key === 'ArrowDown' || key === 'a') {
        event.preventDefault();
        triggerExitRef.current('missed');
      }
    };
    window.addEventListener('keydown', handleAnswerKeyDown);
    return () => window.removeEventListener('keydown', handleAnswerKeyDown);
  }, []);

  const handlePointerDown = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (exitDirection) return;
    if (isAutoPlay) setIsAutoPlay(false);
    event.currentTarget.setPointerCapture(event.pointerId);
    pointerStartX.current = event.clientX;
    pointerMoved.current = false;
    activeCardRef.current?.classList.add('is-dragging');
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (pointerStartX.current === null || exitDirection) return;
    const offset = Math.max(-240, Math.min(240, event.clientX - pointerStartX.current));
    if (Math.abs(offset) >= 8) pointerMoved.current = true;
    dragXRef.current = offset;
    if (rafRef.current === null) {
      rafRef.current = requestAnimationFrame(() => {
        rafRef.current = null;
        applyDragVisuals(dragXRef.current);
      });
    }
  };

  const handlePointerUp = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (pointerStartX.current === null) return;
    const offset = event.clientX - pointerStartX.current;
    pointerStartX.current = null;
    if (Math.abs(offset) < 80) {
      resetDragVisuals();
      return;
    }
    triggerExit(offset > 0 ? 'got' : 'missed');
  };

  const handlePointerCancel = () => {
    pointerStartX.current = null;
    pointerMoved.current = true;
    resetDragVisuals();
  };

  const handleCardClick = (event: MouseEvent<HTMLButtonElement>) => {
    if (pointerMoved.current) {
      event.preventDefault();
      pointerMoved.current = false;
      return;
    }
    onFlip();
  };

  const prevIndexRef = useRef(index);
  useEffect(() => {
    if (index < prevIndexRef.current) {
      setEnterFromLeft(true);
      const timer = window.setTimeout(() => setEnterFromLeft(false), 360);
      prevIndexRef.current = index;
      return () => window.clearTimeout(timer);
    }
    prevIndexRef.current = index;
  }, [index]);

  const handlePreviousClick = () => {
    if (index === 0 || exitDirection) return;
    if (isAutoPlay) setIsAutoPlay(false);
    onPrevious();
  };

  const handleNextClick = () => {
    if (index === total - 1 || exitDirection) return;
    if (isAutoPlay) setIsAutoPlay(false);
    onNext();
  };

  // Resting & exit transforms (live drag transforms are applied directly via refs)
  const isLeaving = Boolean(exitDirection || autoAdvancing);
  const card2Scale = isLeaving ? 1 : 0.95;
  const card2Y = isLeaving ? 0 : 12;
  const card3Scale = isLeaving ? 0.95 : 0.90;
  const card3Y = isLeaving ? 12 : 24;

  const activeTransform = exitDirection
    ? `translate3d(${exitDirection === 'got' ? '120%' : '-120%'}, 0, 0) rotate(${exitDirection === 'got' ? 14 : -14}deg)`
    : autoAdvancing
      ? `translate3d(-105%, 0, 0) rotate(-6deg)${cardMode === 'flip' && flipped ? ' rotateY(180deg)' : ''}`
      : `translate3d(0px, 0, 0) rotate(0deg)${cardMode === 'flip' && flipped ? ' rotateY(180deg)' : ''}`;

  return (
    <div className="app-grid h-[100dvh] max-h-[100dvh] overflow-hidden overscroll-none flex flex-col px-4 pt-[calc(env(safe-area-inset-top)+1rem)] text-[#F3F3F3] sm:px-8">
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col min-h-0">
        {/* Header with liquid-glass buttons */}
        <header className="flex items-center justify-between gap-4">
          <button
            onClick={onBack}
            aria-label="Back to decks"
            className="grid h-11 w-11 min-h-[44px] min-w-[44px] place-items-center rounded-xl border border-white/[0.12] bg-[#1C1D20] text-[#D5D5D8] shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] transition hover:bg-white/[0.1] hover:text-white active:scale-95"
          >
            <ArrowLeft size={18} />
          </button>

          <div className="min-w-0 text-center">
            <p className="truncate text-sm font-medium text-[#F3F3F3]">{deck?.title}</p>
            <p className="mt-0.5 text-xs tabular-nums text-[#8E8E93]">
              {index + 1} / {total}
            </p>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2">
            <button
              onClick={() => setIsAutoPlay((playing) => !playing)}
              aria-label={isAutoPlay ? 'Pause auto-play' : 'Start auto-play'}
              title={isAutoPlay ? 'Pause auto-play' : `Auto-play (${autoPlaySpeed.toFixed(1)}s)`}
              className={`grid h-10 w-10 sm:h-11 sm:w-11 min-h-[40px] min-w-[40px] place-items-center rounded-xl border bg-[#1C1D20] shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] transition hover:bg-white/[0.1] active:scale-95 ${
                isAutoPlay
                  ? 'border-[#A3C9A8]/35 text-[#A3C9A8]'
                  : 'border-white/[0.12] text-[#D5D5D8] hover:text-white'
              }`}
            >
              {isAutoPlay ? <Pause size={16} /> : <Play size={16} className="translate-x-[1px]" />}
            </button>
            <button
              onClick={onToggleSound}
              aria-label={soundMuted ? 'Turn sound on' : 'Mute sounds'}
              className="grid h-10 w-10 sm:h-11 sm:w-11 min-h-[40px] min-w-[40px] place-items-center rounded-xl border border-white/[0.12] bg-[#1C1D20] text-[#D5D5D8] shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] transition hover:bg-white/[0.1] hover:text-white active:scale-95"
            >
              {soundMuted ? <VolumeX size={17} /> : <Volume2 size={17} />}
            </button>
            <div className="relative">
              <button
                onClick={() => {
                  if (isAutoPlay) setIsAutoPlay(false);
                  onMenu();
                }}
                aria-label="Study options"
                className="grid h-10 w-10 sm:h-11 sm:w-11 min-h-[40px] min-w-[40px] place-items-center rounded-xl border border-white/[0.12] bg-[#1C1D20] text-[#D5D5D8] shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] transition hover:bg-white/[0.1] hover:text-white active:scale-95"
              >
                <MoreVertical size={18} />
              </button>
              {menuOpen && (
                <StudyMenu
                  textAlign={textAlign}
                  fontSize={flipped ? backFontSize : frontFontSize}
                  fontSizeLabel={flipped ? 'Back font size' : 'Front font size'}
                  cardMode={cardMode}
                  autoPlaySpeed={autoPlaySpeed}
                  onChangeTextAlign={handleTextAlignChange}
                  onChangeFontSize={flipped ? handleBackFontSizeChange : handleFrontFontSizeChange}
                  onChangeAutoPlaySpeed={handleAutoPlaySpeedChange}
                  onChangeMode={onChangeMode}
                  onRestartSession={onRestartSession}
                  onRestartFullDeck={onRestartFullDeck}
                  isSubsetSession={isSubsetSession}
                  isCombined={isCombined}
                  onShuffle={onShuffle}
                  onSwap={onSwap}
                  onAdd={onAdd}
                  onEdit={onEdit}
                  onDelete={onDelete}
                />
              )}
            </div>
          </div>
        </header>

        {/* Continuous ultra-slim status progress bar (Green = Got it, Red = Missed, Soft Gray = Skipped) */}
        <div
          className="mt-5 flex h-1 w-full overflow-hidden rounded-full bg-white/[0.08]"
          aria-label={`Progress: ${index + 1} of ${total}`}
        >
          {cards.map((c, i) => {
            const status = answers[c.originalIndex];
            const colorClass =
              status === 'got'
                ? 'bg-[#A3C9A8]'
                : status === 'missed'
                  ? 'bg-[#d77f78]'
                  : i < index
                    ? 'bg-white/25'
                    : i === index
                      ? 'bg-[#A3C9A8]/75'
                      : 'bg-transparent';
            return (
              <div
                key={c.originalIndex}
                className={`h-full flex-1 transition-colors duration-200 ${colorClass}`}
              />
            );
          })}
        </div>

        {/* 3D Stacked Deck Stage (3-card sliding window) */}
        <div className="flex flex-1 min-h-0 items-center justify-center py-5 sm:py-8">
          <div className={`${cardMode === 'reveal' ? '' : 'card-scene '}relative h-full max-h-[520px] min-h-[360px] w-full max-w-[540px] sm:max-h-[540px]`}>
            {[...windowCards].reverse().map((item, revIdx) => {
              const stackOffset = windowCards.length - 1 - revIdx;
              const isRevealMode = cardMode === 'reveal';
              const frontSize = getScaledFontSize(item.front, frontFontSize, 'front', isRevealMode);
              const backSize = getScaledFontSize(item.back, backFontSize, 'back', isRevealMode);

              if (stackOffset === 2) {
                return (
                  <div
                    key={item.originalIndex}
                    ref={card3Ref}
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 rounded-[28px] border border-white/[0.04] bg-[#141518] shadow-xl transition-transform duration-200 ease-out"
                    style={{
                      transform: `translate3d(0, ${card3Y}px, 0) scale(${card3Scale})`,
                    }}
                  />
                );
              }

              if (stackOffset === 1) {
                return (
                  <div
                    key={item.originalIndex}
                    ref={card2Ref}
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 rounded-[28px] border border-white/[0.07] bg-[#18191C] shadow-2xl transition-transform duration-200 ease-out"
                    style={{
                      transform: `translate3d(0, ${card2Y}px, 0) scale(${card2Scale})`,
                    }}
                  />
                );
              }

              const currentStatus = answers[item.originalIndex];
              const statusBadge = currentStatus ? (
                <span
                  className={`pointer-events-none absolute right-5 top-5 z-20 inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${
                    currentStatus === 'got'
                      ? 'border-[#A3C9A8]/30 bg-[#26342b]/90 text-[#A3C9A8]'
                      : 'border-[#d77f78]/30 bg-[#3a2728]/90 text-[#e6a39d]'
                  }`}
                >
                  {currentStatus === 'got' ? <Check size={11} /> : <XCircle size={11} />}
                  {currentStatus === 'got' ? 'Got it' : 'Missed'}
                </span>
              ) : null;

              return (
                <button
                  key={item.originalIndex}
                  ref={activeCardRef}
                  onClick={handleCardClick}
                  onPointerDown={handlePointerDown}
                  onPointerMove={handlePointerMove}
                  onPointerUp={handlePointerUp}
                  onPointerCancel={handlePointerCancel}
                  aria-label={isRevealMode ? 'Reveal answer or swipe card' : 'Flip or swipe card'}
                  className={`${isRevealMode ? 'card-reveal' : 'card-flipper'} relative h-full w-full select-none text-left ${
                    !isRevealMode && flipped ? 'is-flipped' : ''
                  } ${enterFromLeft ? 'animate-card-enter-left' : ''}`}
                  style={{
                    transform: activeTransform,
                    opacity: exitDirection || autoAdvancing ? 0 : 1,
                    touchAction: 'pan-y',
                  }}
                >
                  {isRevealMode ? (
                    /* Single-Side Reveal Mode: front stays steady, answer smoothly unblurs & fades in/out below */
                    <div
                      ref={frontFaceRef}
                      className="absolute inset-0 overflow-hidden rounded-[28px] border border-white/[0.11] bg-[#1C1D20] shadow-[0_14px_32px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(255,255,255,0.08)]"
                    >
                      {statusBadge}
                      <div
                        ref={frontGlowRef}
                        className="pointer-events-none absolute inset-0 z-0 overflow-hidden rounded-[28px]"
                        style={{ opacity: 0 }}
                      />

                      <div className="relative z-10 flex h-full w-full flex-col overflow-y-auto overscroll-contain px-6 py-7 md:px-10 sm:py-10">
                        <div className={`my-auto flex w-full flex-col ${alignClasses}`}>
                          <p
                            style={{
                              fontSize: `${frontSize}px`,
                              wordBreak: 'keep-all',
                              overflowWrap: 'anywhere',
                            }}
                            className="animate-card-text-fade-in max-w-full whitespace-pre-wrap font-medium leading-[1.3] tracking-[-.03em] text-[#F3F3F3]"
                          >
                            {renderCardText(item.front)}
                          </p>

                          {/* Subtle hairline divider */}
                          <div
                            className={`my-4 h-px w-12 shrink-0 rounded-full bg-white/[0.12] transition-opacity duration-[260ms] ease-out ${
                              flipped ? 'opacity-100' : 'opacity-40'
                            }`}
                          />

                          {/* Smooth Reveal / Hide Answer Area */}
                          <div className="relative w-full">
                            <p
                              style={{
                                fontSize: `${backSize}px`,
                                wordBreak: 'keep-all',
                                overflowWrap: 'anywhere',
                              }}
                              aria-hidden={!flipped}
                              className={`max-w-full whitespace-pre-wrap leading-[1.45] tracking-[-.02em] text-[#EAEAEA] transition-[opacity,filter,transform] duration-[280ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
                                flipped
                                  ? 'opacity-100 blur-0 translate-y-0 scale-100'
                                  : 'opacity-0 blur-[6px] translate-y-1.5 scale-[0.98] pointer-events-none'
                              }`}
                            >
                              {renderCardText(item.back)}
                            </p>

                            <span
                              aria-hidden={flipped}
                              className={`pointer-events-none absolute inset-x-0 top-0 text-xs text-[#686870] transition-[opacity,transform] duration-[220ms] ease-out ${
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
                      {/* Front Face — solid opaque, no opacity fade; backface-visibility hides it when flipped */}
                      <div
                        ref={frontFaceRef}
                        className="card-face card-front absolute inset-0 rounded-[28px] border border-white/[0.1] bg-[#1C1D20] shadow-[0_14px_32px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(255,255,255,0.08)]"
                      >
                        {statusBadge}
                        <div
                          ref={frontGlowRef}
                          className="pointer-events-none absolute inset-0 z-0 overflow-hidden rounded-[28px]"
                          style={{ opacity: 0 }}
                        />
                        <div className="card-specular pointer-events-none absolute inset-y-0 left-0 z-0 w-1/2 bg-gradient-to-r from-transparent via-white/10 to-transparent opacity-0" />
                        <div className="relative z-10 flex h-full w-full flex-col overflow-y-auto overscroll-contain px-6 py-7 md:px-10 sm:py-10">
                          <div className={`my-auto flex w-full flex-col ${alignClasses}`}>
                            <p
                              style={{
                                fontSize: `${frontSize}px`,
                                wordBreak: 'keep-all',
                                overflowWrap: 'anywhere',
                              }}
                              className="animate-card-text-fade-in max-w-full whitespace-pre-wrap font-medium leading-[1.3] tracking-[-.03em] text-[#F3F3F3]"
                            >
                              {renderCardText(item.front)}
                            </p>
                          </div>
                        </div>
                      </div>

                      {/* Back Face — solid opaque, no opacity fade; backface-visibility hides it when un-flipped */}
                      <div
                        ref={backFaceRef}
                        className="card-face card-back absolute inset-0 rounded-[28px] border border-white/[0.14] bg-[#222428] shadow-[inset_0_1px_1px_rgba(255,255,255,0.12),0_14px_32px_rgba(0,0,0,0.4)]"
                      >
                        {statusBadge}
                        <div
                          ref={backGlowRef}
                          className="pointer-events-none absolute inset-0 z-0 overflow-hidden rounded-[28px]"
                          style={{ opacity: 0 }}
                        />
                        <div className="card-specular pointer-events-none absolute inset-y-0 left-0 z-0 w-1/2 bg-gradient-to-r from-transparent via-white/10 to-transparent opacity-0" />
                        <div className="relative z-10 flex h-full w-full flex-col overflow-y-auto overscroll-contain px-6 py-7 md:px-10 sm:py-10">
                          <div className={`my-auto flex w-full flex-col ${alignClasses}`}>
                            <p
                              style={{
                                fontSize: `${backSize}px`,
                                wordBreak: 'keep-all',
                                overflowWrap: 'anywhere',
                              }}
                              className="max-w-full whitespace-pre-wrap leading-[1.45] tracking-[-.02em] text-[#EAEAEA]"
                            >
                              {renderCardText(item.back)}
                            </p>
                          </div>
                        </div>
                      </div>
                    </>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Clean Bottom Action Bar */}
        <div className="mx-auto grid w-full max-w-[540px] grid-cols-[auto_1fr_1fr_auto] items-center gap-2.5 pb-[calc(env(safe-area-inset-bottom)+1rem)] sm:gap-3">
          <button
            onClick={handlePreviousClick}
            disabled={index === 0}
            aria-label="Previous card"
            className="grid h-12 w-12 min-h-[44px] min-w-[44px] place-items-center rounded-xl border border-white/[0.12] bg-[#1C1D20] text-[#A1A1AA] shadow-[inset_0_1px_0_rgba(255,255,255,0.1)] transition hover:bg-white/[0.1] hover:text-white active:scale-95 disabled:cursor-not-allowed disabled:opacity-35"
          >
            <ChevronLeft size={19} />
          </button>

          <button
            onClick={() => triggerExit('missed')}
            className="flex h-12 min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[#d77f78]/25 bg-[#3a2728]/90 text-sm font-medium text-[#e6a39d] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] transition hover:bg-[#4a2d2e] active:scale-95"
          >
            <XCircle size={18} />
            <span className="hidden sm:inline">Missed</span>
            <span className="text-xs tabular-nums opacity-80">{missedCount}</span>
          </button>

          <button
            onClick={() => triggerExit('got')}
            className="flex h-12 min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[#A3C9A8]/25 bg-[#26342b]/90 text-sm font-medium text-[#B8D9BC] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] transition hover:bg-[#2e4234] active:scale-95"
          >
            <Check size={18} />
            <span className="hidden sm:inline">Got it</span>
            <span className="text-xs tabular-nums opacity-80">{gotCount}</span>
          </button>

          <button
            onClick={handleNextClick}
            disabled={index === total - 1}
            aria-label="Next card"
            className="grid h-12 w-12 min-h-[44px] min-w-[44px] place-items-center rounded-xl border border-white/[0.12] bg-[#1C1D20] text-[#A1A1AA] shadow-[inset_0_1px_0_rgba(255,255,255,0.1)] transition hover:bg-white/[0.1] hover:text-white active:scale-95 disabled:cursor-not-allowed disabled:opacity-35"
          >
            <ChevronRight size={19} />
          </button>
        </div>
      </main>
    </div>
  );
}

function StudyMenu({
  textAlign,
  fontSize,
  fontSizeLabel,
  cardMode,
  autoPlaySpeed,
  onChangeTextAlign,
  onChangeFontSize,
  onChangeAutoPlaySpeed,
  onChangeMode,
  onRestartSession,
  onRestartFullDeck,
  isSubsetSession,
  isCombined,
  onShuffle,
  onSwap,
  onAdd,
  onEdit,
  onDelete,
}: {
  textAlign: TextAlign;
  fontSize: number;
  fontSizeLabel: string;
  cardMode: 'flip' | 'reveal';
  autoPlaySpeed: number;
  onChangeTextAlign: (align: TextAlign) => void;
  onChangeFontSize: (size: number) => void;
  onChangeAutoPlaySpeed: (speed: number) => void;
  onChangeMode: (mode: CardMode) => void;
  onRestartSession: () => void;
  onRestartFullDeck: () => void;
  isSubsetSession: boolean;
  isCombined: boolean;
  onShuffle: () => void;
  onSwap: () => void;
  onAdd: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const actions = [
    ...(isSubsetSession
      ? [
          { label: 'Restart this set', icon: RotateCcw, action: onRestartSession },
          { label: 'Restart full deck', icon: RotateCcw, action: onRestartFullDeck },
        ]
      : [{ label: 'Restart set', icon: RotateCcw, action: onRestartFullDeck }]),
    { label: 'Shuffle set', icon: Shuffle, action: onShuffle },
    { label: 'Swap front / back', icon: ArrowLeftRight, action: onSwap },
    ...(!isCombined
      ? [
          { label: 'Add card', icon: Plus, action: onAdd },
          { label: 'Edit current card', icon: Pencil, action: onEdit },
        ]
      : []),
  ];
  const alignOptions: { value: TextAlign; icon: typeof AlignLeft; label: string }[] = [
    { value: 'left', icon: AlignLeft, label: 'Align left' },
    { value: 'center', icon: AlignCenter, label: 'Align center' },
    { value: 'right', icon: AlignRight, label: 'Align right' },
  ];
  const modeOptions: { value: CardMode; icon: typeof FlipHorizontal2; label: string }[] = [
    { value: 'flip', icon: FlipHorizontal2, label: '3D Flip' },
    { value: 'reveal', icon: Eye, label: 'Single-side reveal' },
    { value: 'list', icon: List, label: 'Study list' },
  ];
  return (
    <div className="absolute right-0 top-12 z-30 w-52 overflow-hidden rounded-2xl border border-white/10 bg-[#242529]/95 p-1.5 shadow-2xl backdrop-blur-xl">
      <div className="px-2.5 pb-1 pt-2">
        <span className="mb-1.5 block text-[11px] font-medium text-[#8E8E93]">Study mode</span>
        <div className="grid grid-cols-3 gap-1 rounded-xl border border-white/[.08] bg-[#18191C] p-1">
          {modeOptions.map(({ value, icon: ModeIcon, label }) => {
            const active = cardMode === value;
            return (
              <button
                key={value}
                type="button"
                aria-label={label}
                title={label}
                onClick={() => onChangeMode(value)}
                className={`grid h-7 place-items-center rounded-lg transition ${
                  active ? 'bg-white/[.14] text-[#F3F3F3]' : 'text-[#8E8E93] hover:text-white'
                }`}
              >
                <ModeIcon size={14} />
              </button>
            );
          })}
        </div>
      </div>
      <div className="px-2.5 py-2">
        <span className="mb-1.5 block text-[11px] font-medium text-[#8E8E93]">Text align</span>
        <div className="grid grid-cols-3 gap-1 rounded-xl border border-white/[.08] bg-[#18191C] p-1">
          {alignOptions.map(({ value, icon: AlignIcon, label }) => {
            const active = textAlign === value;
            return (
              <button
                key={value}
                type="button"
                aria-label={label}
                onClick={() => onChangeTextAlign(value)}
                className={`grid h-7 place-items-center rounded-lg transition ${
                  active ? 'bg-white/[.14] text-[#F3F3F3]' : 'text-[#8E8E93] hover:text-white'
                }`}
              >
                <AlignIcon size={14} />
              </button>
            );
          })}
        </div>
      </div>
      <div className="px-2.5 pb-2 pt-1">
        <div className="mb-1.5 flex items-center justify-between">
          <span className="text-[11px] font-medium text-[#8E8E93]">{fontSizeLabel}</span>
          <span className="text-[11px] tabular-nums text-[#8E8E93]">{fontSize}px</span>
        </div>
        <input
          type="range"
          min={20}
          max={52}
          step={2}
          value={fontSize}
          onChange={(e) => onChangeFontSize(Number(e.target.value))}
          aria-label="Card font size"
          className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-white/[0.12] accent-[#F3F3F3]"
        />
      </div>
      <div className="px-2.5 pb-2 pt-1">
        <div className="mb-1.5 flex items-center justify-between">
          <span className="text-[11px] font-medium text-[#8E8E93]">Auto-play speed</span>
          <span className="text-[11px] tabular-nums text-[#8E8E93]">{autoPlaySpeed.toFixed(1)}s</span>
        </div>
        <input
          type="range"
          min={1.5}
          max={8}
          step={0.5}
          value={autoPlaySpeed}
          onChange={(e) => onChangeAutoPlaySpeed(Number(e.target.value))}
          aria-label="Auto-play speed"
          className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-white/[0.12] accent-[#F3F3F3]"
        />
      </div>
      <div className="my-1 border-t border-white/[.07]" />
      {actions.map(({ label, icon: ActionIcon, action }) => (
        <button
          key={label}
          onClick={action}
          className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-xs text-[#D8D8DB] transition hover:bg-white/[.07]"
        >
          <ActionIcon size={15} className="text-[#96969C]" />
          {label}
        </button>
      ))}
      {!isCombined && (
        <>
          <div className="my-1 border-t border-white/[.07]" />
          <button
            onClick={onDelete}
            className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-xs text-[#E8A69E] transition hover:bg-white/[.07]"
          >
            <Trash2 size={15} />
            Delete card
          </button>
        </>
      )}
    </div>
  );
}
