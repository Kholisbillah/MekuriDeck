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
  MoreVertical,
  Pencil,
  Plus,
  RotateCcw,
  Shuffle,
  Trash2,
  Volume2,
  VolumeX,
  XCircle,
} from 'lucide-react';
import type { Deck, StudyCard } from './types';

export type Answer = 'got' | 'missed';
type TextAlign = 'left' | 'center' | 'right';

const TEXT_ALIGN_KEY = 'kado-text-align';
const FRONT_FONT_SIZE_KEY = 'kado-front-font-size';
const BACK_FONT_SIZE_KEY = 'kado-back-font-size';

function loadTextAlign(): TextAlign {
  try {
    const saved = localStorage.getItem(TEXT_ALIGN_KEY);
    if (saved === 'left' || saved === 'center' || saved === 'right') return saved;
  } catch {
    // ignore storage errors
  }
  return 'center';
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

function getScaledFontSize(text: string, baseSize: number): number {
  if (text.length <= 18) return baseSize;
  return Math.max(18, Math.round(baseSize * Math.min(1, 24 / text.length)));
}

interface StudyViewProps {
  deck: Deck | null;
  cards: StudyCard[];
  card: StudyCard;
  index: number;
  total: number;
  flipped: boolean;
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
  onRestart: () => void;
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
  onRestart,
  onShuffle,
  onSwap,
  onAdd,
  onEdit,
  onDelete,
}: StudyViewProps) {
  const [dragX, setDragX] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [exitDirection, setExitDirection] = useState<Answer | null>(null);
  const [enterFromLeft, setEnterFromLeft] = useState(false);
  const [textAlign, setTextAlign] = useState<TextAlign>(loadTextAlign);
  const [frontFontSize, setFrontFontSize] = useState<number>(() => loadFontSize(FRONT_FONT_SIZE_KEY, 36));
  const [backFontSize, setBackFontSize] = useState<number>(() => loadFontSize(BACK_FONT_SIZE_KEY, 24));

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
  }, []);

  const triggerExit = (answer: Answer) => {
    if (exitDirection) return;
    setExitDirection(answer);
    swipeTimer.current = window.setTimeout(() => {
      setDragX(0);
      setExitDirection(null);
      onAnswer(answer);
    }, 210);
  };

  const handlePointerDown = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (exitDirection) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    pointerStartX.current = event.clientX;
    pointerMoved.current = false;
    setIsDragging(true);
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (pointerStartX.current === null || exitDirection) return;
    const offset = Math.max(-240, Math.min(240, event.clientX - pointerStartX.current));
    if (Math.abs(offset) >= 8) pointerMoved.current = true;
    setDragX(offset);
  };

  const handlePointerUp = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (pointerStartX.current === null) return;
    const offset = event.clientX - pointerStartX.current;
    pointerStartX.current = null;
    setIsDragging(false);
    if (Math.abs(offset) < 80) {
      setDragX(0);
      return;
    }
    triggerExit(offset > 0 ? 'got' : 'missed');
  };

  const handlePointerCancel = () => {
    pointerStartX.current = null;
    pointerMoved.current = true;
    setIsDragging(false);
    setDragX(0);
  };

  const handleCardClick = (event: MouseEvent<HTMLButtonElement>) => {
    if (pointerMoved.current) {
      event.preventDefault();
      pointerMoved.current = false;
      return;
    }
    onFlip();
  };

  const handlePreviousClick = () => {
    if (index === 0 || exitDirection) return;
    setEnterFromLeft(true);
    onPrevious();
    window.setTimeout(() => setEnterFromLeft(false), 360);
  };

  // Dynamic stack interpolation as user drags or exits
  const dragProgress = exitDirection ? 1 : Math.min(Math.abs(dragX) / 160, 1);
  const card2Scale = 0.95 + 0.05 * dragProgress;
  const card2Y = 12 * (1 - dragProgress);
  const card3Scale = 0.90 + 0.05 * dragProgress;
  const card3Y = 24 - 12 * dragProgress;

  const swipeProgress = Math.min(Math.abs(dragX) / 120, 1);
  const activeTransform = exitDirection
    ? `translate3d(${exitDirection === 'got' ? '120%' : '-120%'}, 0, 0) rotate(${exitDirection === 'got' ? 14 : -14}deg)`
    : `translate3d(${dragX}px, 0, 0) rotate(${dragX / 18}deg)${flipped ? ' rotateY(180deg)' : ''}`;

  return (
    <div className="app-grid h-[100dvh] max-h-[100dvh] overflow-hidden overscroll-none flex flex-col px-4 pt-[calc(env(safe-area-inset-top)+1rem)] text-[#F3F3F3] sm:px-8">
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col min-h-0">
        {/* Header with liquid-glass buttons */}
        <header className="flex items-center justify-between gap-4">
          <button
            onClick={onBack}
            aria-label="Back to decks"
            className="grid h-11 w-11 min-h-[44px] min-w-[44px] place-items-center rounded-xl border border-white/[0.12] bg-white/[0.06] text-[#D5D5D8] backdrop-blur-md shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] transition hover:bg-white/[0.1] hover:text-white active:scale-95"
          >
            <ArrowLeft size={18} />
          </button>

          <div className="min-w-0 text-center">
            <p className="truncate text-sm font-medium text-[#F3F3F3]">{deck?.title}</p>
            <p className="mt-0.5 text-xs tabular-nums text-[#8E8E93]">
              {index + 1} / {total}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={onToggleSound}
              aria-label={soundMuted ? 'Turn sound on' : 'Mute sounds'}
              className="grid h-11 w-11 min-h-[44px] min-w-[44px] place-items-center rounded-xl border border-white/[0.12] bg-white/[0.06] text-[#D5D5D8] backdrop-blur-md shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] transition hover:bg-white/[0.1] hover:text-white active:scale-95"
            >
              {soundMuted ? <VolumeX size={17} /> : <Volume2 size={17} />}
            </button>
            <div className="relative">
              <button
                onClick={onMenu}
                aria-label="Study options"
                className="grid h-11 w-11 min-h-[44px] min-w-[44px] place-items-center rounded-xl border border-white/[0.12] bg-white/[0.06] text-[#D5D5D8] backdrop-blur-md shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] transition hover:bg-white/[0.1] hover:text-white active:scale-95"
              >
                <MoreVertical size={18} />
              </button>
              {menuOpen && (
                <StudyMenu
                  textAlign={textAlign}
                  fontSize={flipped ? backFontSize : frontFontSize}
                  fontSizeLabel={flipped ? 'Back font size' : 'Front font size'}
                  onChangeTextAlign={handleTextAlignChange}
                  onChangeFontSize={flipped ? handleBackFontSizeChange : handleFrontFontSizeChange}
                  onRestart={onRestart}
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

        {/* Ultra-slim progress bar */}
        <div className="mt-5 h-1 w-full overflow-hidden rounded-full bg-white/[0.08]">
          <div
            className="h-full rounded-full bg-[#A3C9A8] transition-all duration-300"
            style={{ width: `${((index + 1) / total) * 100}%` }}
          />
        </div>

        {/* 3D Stacked Deck Stage (3-card sliding window) */}
        <div className="flex flex-1 items-center justify-center py-6 sm:py-10">
          <div className="card-scene relative w-full max-w-[540px] min-h-[380px] sm:min-h-[450px]">
            {[...windowCards].reverse().map((item, revIdx) => {
              const stackOffset = windowCards.length - 1 - revIdx;
              const frontSize = getScaledFontSize(item.front, frontFontSize);
              const backSize = getScaledFontSize(item.back, backFontSize);

              if (stackOffset === 2) {
                return (
                  <div
                    key={item.originalIndex}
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
                    aria-hidden="true"
                    className={`pointer-events-none absolute inset-0 flex flex-col justify-center overflow-hidden rounded-[28px] border border-white/[0.07] bg-[#18191C] px-7 py-8 shadow-2xl transition-transform duration-200 ease-out md:px-10 sm:py-12 ${alignClasses}`}
                    style={{
                      transform: `translate3d(0, ${card2Y}px, 0) scale(${card2Scale})`,
                    }}
                  >
                    <p
                      style={{ fontSize: `${frontSize}px` }}
                      className="max-w-full break-words font-medium leading-[1.2] tracking-[-.03em] text-[#F3F3F3]/90"
                    >
                      {item.front}
                    </p>
                  </div>
                );
              }

              const swipeGradient =
                dragX > 0
                  ? 'linear-gradient(to left, rgba(163, 201, 168, 0.22), transparent 65%)'
                  : 'linear-gradient(to right, rgba(239, 108, 108, 0.22), transparent 65%)';
              const swipeBorderColor =
                dragX !== 0 && !exitDirection
                  ? dragX > 0
                    ? 'rgba(163, 201, 168, 0.35)'
                    : 'rgba(239, 108, 108, 0.35)'
                  : undefined;

              return (
                <button
                  key={item.originalIndex}
                  onClick={handleCardClick}
                  onPointerDown={handlePointerDown}
                  onPointerMove={handlePointerMove}
                  onPointerUp={handlePointerUp}
                  onPointerCancel={handlePointerCancel}
                  aria-label="Flip or swipe card"
                  className={`card-flipper relative min-h-[380px] w-full select-none text-left sm:min-h-[450px] ${
                    isDragging ? 'is-dragging' : ''
                  } ${flipped ? 'is-flipped' : ''} ${enterFromLeft ? 'animate-card-enter-left' : ''}`}
                  style={{
                    transform: activeTransform,
                    opacity: exitDirection ? 0 : 1,
                    touchAction: 'pan-y',
                  }}
                >
                  {/* Front Face — card-front keeps the face at rotateY(0deg)+translateZ(1px) */}
                  <div
                    className={`card-face card-front absolute inset-0 flex flex-col justify-center rounded-[28px] border border-white/[0.1] bg-[#1C1D20] px-7 py-8 shadow-[0_24px_60px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.08)] md:px-10 sm:py-12 ${alignClasses} transition-opacity duration-[280ms]`}
                    style={{
                      ...(swipeBorderColor ? { borderColor: swipeBorderColor } : undefined),
                      // Failsafe: hide & mute the front face when card is flipped, so WebKit can never bleed it through
                      opacity: flipped ? 0 : 1,
                      pointerEvents: flipped ? 'none' : undefined,
                    }}
                  >
                    {dragX !== 0 && !exitDirection && (
                      <div
                        className="pointer-events-none absolute inset-0 z-0 overflow-hidden rounded-[28px]"
                        style={{ background: swipeGradient, opacity: swipeProgress }}
                      />
                    )}
                    <div className="card-specular pointer-events-none absolute inset-y-0 left-0 z-0 w-1/2 bg-gradient-to-r from-transparent via-white/10 to-transparent opacity-0" />
                    <p
                      style={{ fontSize: `${frontSize}px` }}
                      className="relative z-10 max-w-full break-words font-medium leading-[1.2] tracking-[-.03em] text-[#F3F3F3]"
                    >
                      {item.front}
                    </p>
                  </div>

                  {/* Back Face — card-back keeps the face at rotateY(180deg)+translateZ(1px) */}
                  <div
                    className={`card-face card-back absolute inset-0 flex flex-col justify-center rounded-[28px] border border-white/[0.14] bg-[#222428] px-7 py-8 shadow-[inset_0_1px_1px_rgba(255,255,255,0.12),0_20px_40px_rgba(0,0,0,0.45)] md:px-10 sm:py-12 ${alignClasses} transition-opacity duration-[280ms]`}
                    style={{
                      ...(swipeBorderColor ? { borderColor: swipeBorderColor } : undefined),
                      // Failsafe: hide & mute the back face when card is not flipped
                      opacity: flipped ? 1 : 0,
                      pointerEvents: flipped ? undefined : 'none',
                    }}
                  >
                    {dragX !== 0 && !exitDirection && (
                      <div
                        className="pointer-events-none absolute inset-0 z-0 overflow-hidden rounded-[28px]"
                        style={{ background: swipeGradient, opacity: swipeProgress }}
                      />
                    )}
                    <div className="card-specular pointer-events-none absolute inset-y-0 left-0 z-0 w-1/2 bg-gradient-to-r from-transparent via-white/10 to-transparent opacity-0" />
                    <p
                      style={{ fontSize: `${backSize}px` }}
                      className="relative z-10 max-w-[90%] whitespace-pre-wrap break-words leading-[1.45] tracking-[-.02em] text-[#EAEAEA]"
                    >
                      {item.back}
                    </p>
                  </div>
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
            className="grid h-12 w-12 min-h-[44px] min-w-[44px] place-items-center rounded-xl border border-white/[0.12] bg-white/[0.06] text-[#A1A1AA] backdrop-blur-md shadow-[inset_0_1px_0_rgba(255,255,255,0.1)] transition hover:bg-white/[0.1] hover:text-white active:scale-95 disabled:cursor-not-allowed disabled:opacity-35"
          >
            <ChevronLeft size={19} />
          </button>

          <button
            onClick={() => triggerExit('missed')}
            className="flex h-12 min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[#d77f78]/25 bg-[#3a2728]/75 text-sm font-medium text-[#e6a39d] backdrop-blur-md shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] transition hover:bg-[#4a2d2e] active:scale-95"
          >
            <XCircle size={18} />
            <span className="hidden sm:inline">Missed</span>
            <span className="text-xs tabular-nums opacity-80">{missedCount}</span>
          </button>

          <button
            onClick={() => triggerExit('got')}
            className="flex h-12 min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[#A3C9A8]/25 bg-[#26342b]/75 text-sm font-medium text-[#B8D9BC] backdrop-blur-md shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] transition hover:bg-[#2e4234] active:scale-95"
          >
            <Check size={18} />
            <span className="hidden sm:inline">Got it</span>
            <span className="text-xs tabular-nums opacity-80">{gotCount}</span>
          </button>

          <button
            onClick={onNext}
            disabled={index === total - 1}
            aria-label="Next card"
            className="grid h-12 w-12 min-h-[44px] min-w-[44px] place-items-center rounded-xl border border-white/[0.12] bg-white/[0.06] text-[#A1A1AA] backdrop-blur-md shadow-[inset_0_1px_0_rgba(255,255,255,0.1)] transition hover:bg-white/[0.1] hover:text-white active:scale-95 disabled:cursor-not-allowed disabled:opacity-35"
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
  onChangeTextAlign,
  onChangeFontSize,
  onRestart,
  onShuffle,
  onSwap,
  onAdd,
  onEdit,
  onDelete,
}: {
  textAlign: TextAlign;
  fontSize: number;
  fontSizeLabel: string;
  onChangeTextAlign: (align: TextAlign) => void;
  onChangeFontSize: (size: number) => void;
  onRestart: () => void;
  onShuffle: () => void;
  onSwap: () => void;
  onAdd: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const actions = [
    { label: 'Restart set', icon: RotateCcw, action: onRestart },
    { label: 'Shuffle set', icon: Shuffle, action: onShuffle },
    { label: 'Swap front / back', icon: ArrowLeftRight, action: onSwap },
    { label: 'Add card', icon: Plus, action: onAdd },
    { label: 'Edit current card', icon: Pencil, action: onEdit },
  ];
  const alignOptions: { value: TextAlign; icon: typeof AlignLeft; label: string }[] = [
    { value: 'left', icon: AlignLeft, label: 'Align left' },
    { value: 'center', icon: AlignCenter, label: 'Align center' },
    { value: 'right', icon: AlignRight, label: 'Align right' },
  ];
  return (
    <div className="absolute right-0 top-12 z-30 w-52 overflow-hidden rounded-2xl border border-white/10 bg-[#242529]/95 p-1.5 shadow-2xl backdrop-blur-xl">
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
      <div className="my-1 border-t border-white/[.07]" />
      <button
        onClick={onDelete}
        className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-xs text-[#E8A69E] transition hover:bg-white/[.07]"
      >
        <Trash2 size={15} />
        Delete card
      </button>
    </div>
  );
}
