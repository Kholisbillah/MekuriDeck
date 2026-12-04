import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUpDown, Check, Eye, Flame, FlipHorizontal2, Folder, Plus, Search, Volume2, VolumeX, X } from 'lucide-react';
import { accentOptions } from './data';
import { GlassFolder } from './GlassFolder';
import type { CardMode, Deck, SavedSession } from './types';
import type { StreakState } from './streak';

type SortOption = 'alpha' | 'recent' | 'color';

const SORT_STORAGE_KEY = 'kado-deck-sort';

const SORT_OPTIONS: { value: SortOption; label: string; shortLabel: string }[] = [
  { value: 'alpha', label: 'Alphabetical', shortLabel: 'A–Z' },
  { value: 'recent', label: 'Last opened', shortLabel: 'Recent' },
  { value: 'color', label: 'Color', shortLabel: 'Color' },
];

function loadSortOption(): SortOption {
  try {
    const saved = localStorage.getItem(SORT_STORAGE_KEY);
    if (saved === 'alpha' || saved === 'recent' || saved === 'color') return saved;
  } catch {
    // ignore storage errors
  }
  return 'alpha';
}

function compareAlpha(a: Deck, b: Deck): number {
  return a.title.localeCompare(b.title, undefined, { numeric: true, sensitivity: 'base' });
}

interface HomeViewProps {
  decks: Deck[];
  sessions: Record<string, SavedSession>;
  lastOpenedMap: Record<string, number>;
  categories: string[];
  selectedCategory: string;
  totalCards: number;
  streak: StreakState;
  soundMuted: boolean;
  cardMode: CardMode;
  onSelectCategory: (category: string) => void;
  onToggleSound: () => void;
  onToggleCardMode: () => void;
  onOpenImport: () => void;
  onStudyDeck: (deck: Deck) => void;
  onExportDeck: (deck: Deck) => void;
  onDeleteDeck: (deck: Deck) => void;
  onEditDeck: (deck: Deck) => void;
}

export function HomeView({
  decks,
  sessions,
  lastOpenedMap,
  categories,
  selectedCategory,
  totalCards,
  streak,
  soundMuted,
  cardMode,
  onSelectCategory,
  onToggleSound,
  onToggleCardMode,
  onOpenImport,
  onStudyDeck,
  onExportDeck,
  onDeleteDeck,
  onEditDeck,
}: HomeViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<SortOption>(loadSortOption);
  const [sortMenuOpen, setSortMenuOpen] = useState(false);
  const [openMenuDeckId, setOpenMenuDeckId] = useState<string | null>(null);
  const [modeToast, setModeToast] = useState<{ mode: CardMode; visible: boolean } | null>(null);
  const sortMenuRef = useRef<HTMLDivElement>(null);
  const toastTimerRef = useRef<number | null>(null);
  const toastHideTimerRef = useRef<number | null>(null);

  useEffect(() => () => {
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    if (toastHideTimerRef.current !== null) window.clearTimeout(toastHideTimerRef.current);
  }, []);

  const handleToggleModeWithToast = () => {
    const nextMode: CardMode = cardMode === 'flip' ? 'reveal' : 'flip';
    onToggleCardMode();
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    if (toastHideTimerRef.current !== null) window.clearTimeout(toastHideTimerRef.current);
    setModeToast({ mode: nextMode, visible: true });
    toastTimerRef.current = window.setTimeout(() => {
      setModeToast((current) => (current ? { ...current, visible: false } : null));
      toastHideTimerRef.current = window.setTimeout(() => setModeToast(null), 240);
    }, 2200);
  };

  useEffect(() => {
    if (!openMenuDeckId) return;
    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest('[data-folder-menu]')) return;
      setOpenMenuDeckId(null);
    };
    document.addEventListener('pointerdown', handlePointerDown);
    return () => document.removeEventListener('pointerdown', handlePointerDown);
  }, [openMenuDeckId]);

  const handleToggleFolderMenu = useCallback((deckId: string) => {
    setOpenMenuDeckId((current) => (current === deckId ? null : deckId));
  }, []);

  const handleCloseFolderMenu = useCallback(() => {
    setOpenMenuDeckId(null);
  }, []);

  useEffect(() => {
    if (!sortMenuOpen) return;
    const handlePointerDown = (event: PointerEvent) => {
      if (sortMenuRef.current && !sortMenuRef.current.contains(event.target as Node)) {
        setSortMenuOpen(false);
      }
    };
    document.addEventListener('pointerdown', handlePointerDown);
    return () => document.removeEventListener('pointerdown', handlePointerDown);
  }, [sortMenuOpen]);

  const handleSortChange = (next: SortOption) => {
    setSortBy(next);
    setSortMenuOpen(false);
    try {
      localStorage.setItem(SORT_STORAGE_KEY, next);
    } catch {
      // ignore storage errors
    }
  };

  const activeSortLabel = SORT_OPTIONS.find((opt) => opt.value === sortBy)?.shortLabel ?? 'A–Z';

  const visibleDecks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = decks.filter((deck) => {
      if (selectedCategory !== 'All' && deck.category !== selectedCategory) return false;
      if (!q) return true;
      return deck.title.toLowerCase().includes(q) || deck.category.toLowerCase().includes(q);
    });

    return [...filtered].sort((a, b) => {
      if (sortBy === 'recent') {
        const diff = (lastOpenedMap[b.id] ?? b.lastOpenedAt ?? 0) - (lastOpenedMap[a.id] ?? a.lastOpenedAt ?? 0);
        return diff !== 0 ? diff : compareAlpha(a, b);
      }
      if (sortBy === 'color') {
        const colorDiff = accentOptions.indexOf(a.accent) - accentOptions.indexOf(b.accent);
        return colorDiff !== 0 ? colorDiff : compareAlpha(a, b);
      }
      return compareAlpha(a, b);
    });
  }, [decks, selectedCategory, searchQuery, sortBy, lastOpenedMap]);

  return (
    <div className="app-grid min-h-screen text-[#F3F3F3]">
      <main className="mx-auto max-w-5xl px-5 pt-[calc(env(safe-area-inset-top)+1rem)] pb-12 md:px-8 md:pt-[calc(env(safe-area-inset-top)+1.5rem)] space-y-4 sm:space-y-5">
        {/* 1. Header Row */}
        <header className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-[26px] leading-tight font-semibold tracking-[-0.03em] sm:text-4xl text-[#F3F3F3]">
              My decks
            </h1>
            <div className="mt-1.5 flex items-center gap-2 whitespace-nowrap text-xs text-[#8E8E93]">
              <span className="tabular-nums">{totalCards} cards</span>
              <span className="h-1 w-1 shrink-0 rounded-full bg-[#59595F]" />
              <div
                className={`inline-flex items-center gap-1 text-xs tabular-nums ${
                  streak.studiedToday
                    ? 'text-[#DFCFA6]'
                    : 'text-[#8E8E93]'
                }`}
              >
                <Flame size={13} fill="currentColor" className="shrink-0" />
                <span>
                  {streak.streak
                    ? `${streak.streak} day streak`
                    : 'Start a streak'}
                </span>
              </div>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {/* Compact grouped utility pill: Card Mode + Sound */}
            <div className="inline-flex h-9 items-center rounded-xl border border-white/[0.11] bg-[#1C1D20] p-0.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.1)]">
              <button
                onClick={handleToggleModeWithToast}
                aria-label={
                  cardMode === 'reveal'
                    ? 'Card mode: Single-side reveal (switch to 3D flip)'
                    : 'Card mode: 3D flip (switch to single-side reveal)'
                }
                title={
                  cardMode === 'reveal'
                    ? 'Single-side reveal (tap to switch to 3D flip)'
                    : '3D flip (tap to switch to single-side reveal)'
                }
                className="grid h-8 w-8 place-items-center rounded-[10px] text-[#A1A1AA] transition hover:bg-white/[0.08] hover:text-white active:scale-95"
              >
                {cardMode === 'reveal' ? <Eye size={15} /> : <FlipHorizontal2 size={15} />}
              </button>

              <span className="mx-0.5 h-4 w-px bg-white/[0.08]" aria-hidden />

              <button
                onClick={onToggleSound}
                aria-label={soundMuted ? 'Turn sound on' : 'Mute sounds'}
                title={soundMuted ? 'Sound muted (tap to unmute)' : 'Sound on (tap to mute)'}
                className={`grid h-8 w-8 place-items-center rounded-[10px] transition active:scale-95 ${
                  soundMuted
                    ? 'text-[#6E6E75] hover:bg-white/[0.08] hover:text-white'
                    : 'text-[#A1A1AA] hover:bg-white/[0.08] hover:text-white'
                }`}
              >
                {soundMuted ? <VolumeX size={15} /> : <Volume2 size={15} />}
              </button>
            </div>

            {/* Glossy off-white pill + New button */}
            <button
              onClick={onOpenImport}
              className="flex h-9 items-center gap-1 rounded-xl bg-[#F3F3F3]/95 px-3.5 text-xs font-semibold text-[#121214] shadow-[inset_0_1px_0_rgba(255,255,255,0.6),0_4px_14px_rgba(0,0,0,0.3)] transition hover:bg-[#F3F3F3] active:scale-[0.98]"
            >
              <Plus size={14} strokeWidth={2.5} />
              <span>New</span>
            </button>
          </div>
        </header>

        {/* 2. Compact Search & Sort Bar */}
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search
              size={15}
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#6E6E75]"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder="Search decks…"
              aria-label="Search decks"
              className="h-10 w-full rounded-xl border border-white/[0.1] bg-[#18191C] pl-9 pr-9 text-sm text-[#F3F3F3] placeholder-[#6E6E75] outline-none transition focus:border-white/25 focus:bg-[#1C1D20]"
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

          <div ref={sortMenuRef} className="relative shrink-0">
            <button
              type="button"
              onClick={() => setSortMenuOpen((open) => !open)}
              aria-label="Sort decks"
              aria-expanded={sortMenuOpen}
              className="flex h-10 items-center gap-1.5 rounded-xl border border-white/[0.1] bg-[#18191C] px-3 text-xs font-medium text-[#D5D5D8] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] transition hover:bg-white/[0.08] hover:text-white active:scale-95"
            >
              <ArrowUpDown size={13} className="text-[#8E8E93]" />
              <span>{activeSortLabel}</span>
            </button>

            {sortMenuOpen && (
              <div className="absolute right-0 top-12 z-30 w-44 overflow-hidden rounded-2xl border border-white/10 bg-[#242529]/95 p-1.5 shadow-2xl backdrop-blur-xl">
                {SORT_OPTIONS.map((option) => {
                  const active = sortBy === option.value;
                  return (
                    <button
                      key={option.value}
                      type="button"
                      onClick={() => handleSortChange(option.value)}
                      className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs transition ${
                        active
                          ? 'bg-white/[0.1] font-medium text-[#F3F3F3]'
                          : 'text-[#B5B5BC] hover:bg-white/[0.06] hover:text-white'
                      }`}
                    >
                      <span>{option.label}</span>
                      {active && <Check size={14} className="text-[#A3C9A8]" />}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* 3. Glassmorphism Category Filter Pills */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {categories.map((item) => {
            const isSelected = selectedCategory === item;
            return (
              <button
                key={item}
                onClick={() => onSelectCategory(item)}
                className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs transition min-h-[34px] ${
                  isSelected
                    ? 'bg-[#F3F3F3]/95 font-semibold text-[#121214] shadow-[0_2px_12px_rgba(243,243,243,0.15),inset_0_1px_0_rgba(255,255,255,0.8)]'
                    : 'border border-white/[0.12] bg-[#1C1D20] text-[#A1A1AA] shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] hover:bg-white/[0.1] hover:text-white'
                }`}
              >
                {item}
              </button>
            );
          })}
        </div>

        {/* 3. Folder Grid */}
        {visibleDecks.length ? (
          <div className="grid grid-cols-2 gap-4 md:grid-cols-3 md:gap-6">
            {visibleDecks.map((deck, index) => (
              <GlassFolder
                key={deck.id}
                deck={deck}
                index={index}
                session={sessions[deck.id]}
                menuOpen={openMenuDeckId === deck.id}
                onToggleMenu={handleToggleFolderMenu}
                onCloseMenu={handleCloseFolderMenu}
                onStudy={onStudyDeck}
                onExport={onExportDeck}
                onDelete={onDeleteDeck}
                onEdit={onEditDeck}
              />
            ))}
          </div>
        ) : (
          <div className="glass rounded-3xl px-6 py-16 text-center">
            <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-white/[.07] text-[#A3C9A8]">
              {searchQuery.trim() ? <Search size={20} /> : <Folder size={22} />}
            </div>
            <h2 className="mt-4 text-base font-medium">
              {searchQuery.trim() ? 'No matching decks' : 'No decks here yet'}
            </h2>
            <p className="mt-1 text-xs text-[#8E8E93]">
              {searchQuery.trim()
                ? 'Try a different keyword or clear your search.'
                : 'Import a JSON deck to start building your library.'}
            </p>
            {searchQuery.trim() && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="mt-4 rounded-xl border border-white/[0.12] bg-white/[0.06] px-3.5 py-2 text-xs font-medium text-[#F3F3F3] transition hover:bg-white/[0.1]"
              >
                Clear search
              </button>
            )}
          </div>
        )}
      </main>

      {/* Brief floating mode indicator */}
      {modeToast && (
        <div className="pointer-events-none fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+1.25rem)] z-50 flex justify-center px-4">
          <div
            className={`flex items-center gap-2.5 rounded-2xl border border-white/[0.12] bg-[#1C1D20]/95 px-4 py-2.5 shadow-2xl backdrop-blur-xl transition-[opacity,transform] duration-[220ms] ease-out ${
              modeToast.visible ? 'opacity-100 translate-y-0 scale-100' : 'opacity-0 translate-y-2 scale-95'
            }`}
          >
            <div className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-white/[0.08] text-[#F3F3F3]">
              {modeToast.mode === 'reveal' ? <Eye size={14} /> : <FlipHorizontal2 size={14} />}
            </div>
            <div className="text-left">
              <p className="text-xs font-medium text-[#F3F3F3]">
                {modeToast.mode === 'reveal' ? 'Single-side reveal' : '3D flip mode'}
              </p>
              <p className="text-[11px] text-[#8E8E93]">
                {modeToast.mode === 'reveal' ? 'Tap card to unblur answer' : 'Tap card to flip over'}
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
