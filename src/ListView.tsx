import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowLeftRight,
  Check,
  Eye,
  EyeOff,
  FlipHorizontal2,
  List,
  Search,
  Shuffle,
  Type,
  X,
} from 'lucide-react';
import type { CardMode, Deck, StudyCard } from './types';

const MODE_OPTIONS: {
  value: CardMode;
  label: string;
  desc: string;
  icon: typeof FlipHorizontal2;
}[] = [
  { value: 'flip', label: '3D Flip', desc: 'Tap card to flip over', icon: FlipHorizontal2 },
  { value: 'reveal', label: 'Single-side reveal', desc: 'Tap to unblur answer', icon: Eye },
  { value: 'list', label: 'Study list', desc: '2-column table with blur', icon: List },
];

const LIST_FONT_SIZE_KEY = 'kado-list-font-size';

function loadListFontSize(): number {
  try {
    const saved = Number(localStorage.getItem(LIST_FONT_SIZE_KEY));
    if (!Number.isNaN(saved) && saved >= 12 && saved <= 26) return saved;
  } catch {
    // ignore storage errors
  }
  return 15;
}

function renderCellText(text: string) {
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

function shuffleList<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

interface ListViewProps {
  deck: Deck;
  cards?: StudyCard[];
  onBack: () => void;
  onChangeMode: (mode: CardMode) => void;
}

export function ListView({ deck, cards, onBack, onChangeMode }: ListViewProps) {
  const [rows, setRows] = useState<StudyCard[]>(() =>
    cards && cards.length > 0
      ? [...cards]
      : deck.cards.map((card, originalIndex) => ({ ...card, originalIndex })),
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [swapped, setSwapped] = useState(false);
  const [blurLeft, setBlurLeft] = useState(false);
  const [blurRight, setBlurRight] = useState(false);
  const [peekedLeft, setPeekedLeft] = useState<Set<number>>(() => new Set());
  const [peekedRight, setPeekedRight] = useState<Set<number>>(() => new Set());
  const [fontSize, setFontSize] = useState<number>(loadListFontSize);
  const [fontMenuOpen, setFontMenuOpen] = useState(false);
  const [modeMenuOpen, setModeMenuOpen] = useState(false);
  const fontMenuRef = useRef<HTMLDivElement>(null);
  const modeMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!fontMenuOpen && !modeMenuOpen) return;
    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (fontMenuOpen && fontMenuRef.current && !fontMenuRef.current.contains(target)) {
        setFontMenuOpen(false);
      }
      if (modeMenuOpen && modeMenuRef.current && !modeMenuRef.current.contains(target)) {
        setModeMenuOpen(false);
      }
    };
    document.addEventListener('pointerdown', handlePointerDown);
    return () => document.removeEventListener('pointerdown', handlePointerDown);
  }, [fontMenuOpen, modeMenuOpen]);

  const handleFontSizeChange = (size: number) => {
    setFontSize(size);
    try {
      localStorage.setItem(LIST_FONT_SIZE_KEY, String(size));
    } catch {
      // ignore storage errors
    }
  };

  const visibleRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(
      (card) => card.front.toLowerCase().includes(q) || card.back.toLowerCase().includes(q),
    );
  }, [rows, searchQuery]);

  const toggleBlurLeft = () => {
    setBlurLeft((prev) => !prev);
    setPeekedLeft(new Set());
  };

  const toggleBlurRight = () => {
    setBlurRight((prev) => !prev);
    setPeekedRight(new Set());
  };

  const togglePeekLeft = (id: number) => {
    if (!blurLeft) return;
    setPeekedLeft((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const togglePeekRight = (id: number) => {
    if (!blurRight) return;
    setPeekedRight((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleShuffle = () => {
    setRows((current) => shuffleList(current));
  };

  const handleSwap = () => {
    setSwapped((prev) => !prev);
    setPeekedLeft(new Set());
    setPeekedRight(new Set());
  };

  const leftHeaderLabel = swapped ? 'Answer' : 'Question';
  const rightHeaderLabel = swapped ? 'Question' : 'Answer';

  return (
    <div className="app-grid min-h-[100dvh] text-[#F3F3F3]">
      {/* Sticky Top Header + Search + Column Controls */}
      <div className="sticky top-0 z-20 border-b border-white/[0.06] bg-[#121214]/[0.98]">
        <div className="mx-auto max-w-4xl px-4 pt-[calc(env(safe-area-inset-top)+0.75rem)] pb-3 sm:px-8 space-y-3">
          {/* Row 1: Navigation & Actions */}
          <header className="flex items-center justify-between gap-2.5 sm:gap-3">
            <button
              onClick={onBack}
              aria-label="Back to decks"
              className="grid h-9 w-9 sm:h-10 sm:w-10 shrink-0 place-items-center rounded-xl border border-white/[0.12] bg-[#1C1D20] text-[#D5D5D8] shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] transition hover:bg-white/[0.1] hover:text-white active:scale-95"
            >
              <ArrowLeft size={17} />
            </button>

            <div className="min-w-0 flex-1 text-left sm:text-center">
              <p className="truncate text-sm font-medium text-[#F3F3F3]">{deck.title}</p>
              <p className="mt-0.5 text-xs tabular-nums text-[#8E8E93]">
                {searchQuery.trim()
                  ? `${visibleRows.length} / ${rows.length} cards`
                  : `${rows.length} cards`}
              </p>
            </div>

            <div className="inline-flex h-9 sm:h-10 shrink-0 items-center rounded-xl border border-white/[0.11] bg-[#1C1D20] p-0.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.1)]">
              <div ref={fontMenuRef} className="relative">
                <button
                  type="button"
                  onClick={() => setFontMenuOpen((open) => !open)}
                  aria-label="Adjust font size"
                  aria-expanded={fontMenuOpen}
                  title={`Font size (${fontSize}px)`}
                  className={`grid h-8 w-8 sm:h-9 sm:w-9 place-items-center rounded-[10px] transition active:scale-95 ${
                    fontMenuOpen
                      ? 'bg-white/[0.1] text-white'
                      : 'text-[#A1A1AA] hover:bg-white/[0.08] hover:text-white'
                  }`}
                >
                  <Type size={15} />
                </button>

                {fontMenuOpen && (
                  <div className="absolute right-0 top-11 z-30 w-48 overflow-hidden rounded-2xl border border-white/10 bg-[#242529]/95 px-3.5 py-3 shadow-2xl backdrop-blur-xl">
                    <div className="mb-2 flex items-center justify-between">
                      <span className="text-[11px] font-medium text-[#8E8E93]">Font size</span>
                      <span className="text-[11px] tabular-nums text-[#D5D5D8]">{fontSize}px</span>
                    </div>
                    <input
                      type="range"
                      min={12}
                      max={26}
                      step={1}
                      value={fontSize}
                      onChange={(e) => handleFontSizeChange(Number(e.target.value))}
                      aria-label="Table font size"
                      className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-white/[0.12] accent-[#F3F3F3]"
                    />
                  </div>
                )}
              </div>

              <span className="mx-0.5 h-4 w-px bg-white/[0.08]" aria-hidden />

              <button
                type="button"
                onClick={handleShuffle}
                aria-label="Shuffle list"
                title="Shuffle list"
                className="grid h-8 w-8 sm:h-9 sm:w-9 place-items-center rounded-[10px] text-[#A1A1AA] transition hover:bg-white/[0.08] hover:text-white active:scale-95"
              >
                <Shuffle size={15} />
              </button>

              <span className="mx-0.5 h-4 w-px bg-white/[0.08]" aria-hidden />

              <button
                type="button"
                onClick={handleSwap}
                aria-label="Swap left and right columns"
                title="Swap columns"
                className="grid h-8 w-8 sm:h-9 sm:w-9 place-items-center rounded-[10px] text-[#A1A1AA] transition hover:bg-white/[0.08] hover:text-white active:scale-95"
              >
                <ArrowLeftRight size={15} />
              </button>

              <span className="mx-0.5 h-4 w-px bg-white/[0.08]" aria-hidden />

              <div ref={modeMenuRef} className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setFontMenuOpen(false);
                    setModeMenuOpen((open) => !open);
                  }}
                  aria-label="Switch study mode"
                  aria-expanded={modeMenuOpen}
                  title="Switch study mode"
                  className={`grid h-8 w-8 sm:h-9 sm:w-9 place-items-center rounded-[10px] transition active:scale-95 ${
                    modeMenuOpen
                      ? 'bg-white/[0.1] text-white'
                      : 'text-[#A1A1AA] hover:bg-white/[0.08] hover:text-white'
                  }`}
                >
                  <List size={15} />
                </button>

                {modeMenuOpen && (
                  <div className="absolute right-0 top-11 z-30 w-56 overflow-hidden rounded-2xl border border-white/10 bg-[#242529]/95 p-1.5 shadow-2xl backdrop-blur-xl">
                    {MODE_OPTIONS.map(({ value, label, desc, icon: ModeIcon }) => {
                      const active = value === 'list';
                      return (
                        <button
                          key={value}
                          type="button"
                          onClick={() => {
                            setModeMenuOpen(false);
                            if (value !== 'list') onChangeMode(value);
                          }}
                          className={`flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left transition ${
                            active
                              ? 'bg-white/[0.1] text-[#F3F3F3]'
                              : 'text-[#B5B5BC] hover:bg-white/[0.06] hover:text-white'
                          }`}
                        >
                          <div className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-white/[0.06] text-[#D5D5D8]">
                            <ModeIcon size={14} />
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-medium leading-tight">{label}</p>
                            <p className="mt-0.5 text-[10px] text-[#8E8E93]">{desc}</p>
                          </div>
                          {active && <Check size={14} className="shrink-0 text-[#A3C9A8]" />}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </header>

          {/* Row 2: Compact Search Bar */}
          <div className="relative">
            <Search
              size={14}
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#6E6E75]"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder="Search in this deck…"
              aria-label="Search cards in this deck"
              className="h-9 w-full rounded-xl border border-white/[0.09] bg-[#18191C] pl-9 pr-9 text-xs sm:text-sm text-[#F3F3F3] placeholder-[#6E6E75] outline-none transition focus:border-white/25 focus:bg-[#1C1D20]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute right-2 top-1/2 grid h-6 w-6 -translate-y-1/2 place-items-center rounded-lg text-[#8E8E93] transition hover:bg-white/[0.08] hover:text-white"
              >
                <X size={13} />
              </button>
            )}
          </div>

          {/* Row 3: 2-Column Blur Controls */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={toggleBlurLeft}
              className={`flex h-9 items-center justify-between rounded-xl border px-3 text-xs font-medium transition active:scale-[0.98] ${
                blurLeft
                  ? 'border-[#A3C9A8]/30 bg-[#26342b]/60 text-[#B8D9BC]'
                  : 'border-white/[0.08] bg-[#18191C] text-[#A1A1AA] hover:text-[#F3F3F3]'
              }`}
            >
              <span>{leftHeaderLabel}</span>
              <span className="inline-flex items-center gap-1 text-[11px] opacity-85">
                {blurLeft ? <EyeOff size={13} /> : <Eye size={13} />}
                <span className="hidden sm:inline">{blurLeft ? 'Hidden' : 'Visible'}</span>
              </span>
            </button>

            <button
              type="button"
              onClick={toggleBlurRight}
              className={`flex h-9 items-center justify-between rounded-xl border px-3 text-xs font-medium transition active:scale-[0.98] ${
                blurRight
                  ? 'border-[#A3C9A8]/30 bg-[#26342b]/60 text-[#B8D9BC]'
                  : 'border-white/[0.08] bg-[#18191C] text-[#A1A1AA] hover:text-[#F3F3F3]'
              }`}
            >
              <span>{rightHeaderLabel}</span>
              <span className="inline-flex items-center gap-1 text-[11px] opacity-85">
                {blurRight ? <EyeOff size={13} /> : <Eye size={13} />}
                <span className="hidden sm:inline">{blurRight ? 'Hidden' : 'Visible'}</span>
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* Scrollable 2-Column Table */}
      <main className="mx-auto max-w-4xl px-4 pt-3 pb-[calc(env(safe-area-inset-bottom)+2rem)] sm:px-8">
        {visibleRows.length > 0 ? (
          <div className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#18191C] divide-y divide-white/[0.06]">
            {visibleRows.map((card) => {
              const leftText = swapped ? card.back : card.front;
              const rightText = swapped ? card.front : card.back;
              const isLeftHidden = blurLeft && !peekedLeft.has(card.originalIndex);
              const isRightHidden = blurRight && !peekedRight.has(card.originalIndex);

              return (
                <div
                  key={card.originalIndex}
                  className="list-row grid grid-cols-2 divide-x divide-white/[0.05]"
                >
                  {/* Left Cell */}
                  <button
                    type="button"
                    onClick={() => togglePeekLeft(card.originalIndex)}
                    disabled={!blurLeft}
                    className={`px-3.5 py-3.5 sm:px-5 sm:py-4 text-left align-top transition ${
                      blurLeft ? 'cursor-pointer hover:bg-white/[0.03] active:bg-white/[0.05]' : 'cursor-default'
                    }`}
                  >
                    <p
                      style={{ fontSize: `${fontSize}px`, wordBreak: 'keep-all', overflowWrap: 'anywhere' }}
                      className={`whitespace-pre-wrap leading-[1.45] transition-[filter,opacity] duration-200 ease-out ${
                        swapped ? 'text-[#EAEAEA]' : 'font-medium text-[#F3F3F3]'
                      } ${isLeftHidden ? 'blur-[6px] opacity-30 select-none' : 'blur-0 opacity-100'}`}
                    >
                      {renderCellText(leftText)}
                    </p>
                  </button>

                  {/* Right Cell */}
                  <button
                    type="button"
                    onClick={() => togglePeekRight(card.originalIndex)}
                    disabled={!blurRight}
                    className={`px-3.5 py-3.5 sm:px-5 sm:py-4 text-left align-top transition ${
                      blurRight ? 'cursor-pointer hover:bg-white/[0.03] active:bg-white/[0.05]' : 'cursor-default'
                    }`}
                  >
                    <p
                      style={{ fontSize: `${fontSize}px`, wordBreak: 'keep-all', overflowWrap: 'anywhere' }}
                      className={`whitespace-pre-wrap leading-[1.45] transition-[filter,opacity] duration-200 ease-out ${
                        swapped ? 'font-medium text-[#F3F3F3]' : 'text-[#EAEAEA]'
                      } ${isRightHidden ? 'blur-[6px] opacity-30 select-none' : 'blur-0 opacity-100'}`}
                    >
                      {renderCellText(rightText)}
                    </p>
                  </button>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="rounded-2xl border border-white/[0.08] bg-[#18191C] px-6 py-14 text-center">
            <div className="mx-auto grid h-11 w-11 place-items-center rounded-2xl bg-white/[0.06] text-[#8E8E93]">
              <Search size={18} />
            </div>
            <p className="mt-3 text-sm font-medium text-[#F3F3F3]">No matching cards</p>
            <p className="mt-1 text-xs text-[#8E8E93]">Try another keyword or clear your search.</p>
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="mt-4 rounded-xl border border-white/[0.12] bg-white/[0.06] px-3.5 py-2 text-xs font-medium text-[#F3F3F3] transition hover:bg-white/[0.1]"
            >
              Clear search
            </button>
          </div>
        )}
      </main>
    </div>
  );
}
