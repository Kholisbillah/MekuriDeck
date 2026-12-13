import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpDown,
  Check,
  CheckSquare,
  ChevronRight,
  Cloud,
  CloudOff,
  Eye,
  Flame,
  FlipHorizontal2,
  Folder,
  History,
  LayoutGrid,
  List,
  MoreVertical,
  Play,
  Plus,
  RefreshCw,
  Repeat,
  RotateCcw,
  Search,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { accentOptions } from './data';
import { CATEGORY_COLOR_SWATCHES, CategoryFolder } from './CategoryFolder';
import { DeckFileItem, DeckFileSvgDefs } from './DeckFileItem';
import { BATCH_SIZE_OPTIONS, getRepetitiveSetStats } from './repetitive';
import type { Accent, CardMode, Deck, RepetitiveSet, SavedSession } from './types';
import type { StreakState } from './streak';
import type { SyncStatus, SyncUser } from './sync';

type SortOption = 'alpha' | 'recent';
type FileLayout = 'grid' | 'list';

const SORT_STORAGE_KEY = 'kado-deck-sort';
const FILE_LAYOUT_KEY = 'kado-file-layout';
const CATEGORY_COLORS_KEY = 'kado-category-colors';

const CARD_MODE_OPTIONS: {
  value: CardMode;
  label: string;
  desc: string;
  icon: typeof FlipHorizontal2;
}[] = [
  { value: 'flip', label: '3D Flip', desc: 'Tap card to flip over', icon: FlipHorizontal2 },
  { value: 'reveal', label: 'Single-side reveal', desc: 'Tap to unblur answer', icon: Eye },
  { value: 'list', label: 'Study list', desc: '2-column table with blur', icon: List },
];

const SORT_OPTIONS: { value: SortOption; label: string; shortLabel: string }[] = [
  { value: 'alpha', label: 'Alphabetical', shortLabel: 'A–Z' },
  { value: 'recent', label: 'Last opened', shortLabel: 'Recent' },
];

function loadSortOption(): SortOption {
  try {
    const saved = localStorage.getItem(SORT_STORAGE_KEY);
    if (saved === 'alpha' || saved === 'recent') return saved;
  } catch {
    // ignore storage errors
  }
  return 'alpha';
}

function loadFileLayout(): FileLayout {
  try {
    const saved = localStorage.getItem(FILE_LAYOUT_KEY);
    if (saved === 'grid' || saved === 'list') return saved;
  } catch {
    // ignore storage errors
  }
  return 'grid';
}

function loadCategoryColors(): Record<string, Accent> {
  try {
    const saved = localStorage.getItem(CATEGORY_COLORS_KEY);
    if (!saved) return {};
    const parsed: unknown = JSON.parse(saved);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const valid: Record<string, Accent> = {};
    for (const [key, val] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof val === 'string' && accentOptions.includes(val as Accent)) {
        valid[key] = val as Accent;
      }
    }
    return valid;
  } catch {
    return {};
  }
}

function compareAlpha(a: string, b: string): number {
  return a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });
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
  hasInProgressHistory: boolean;
  homeTab: 'decks' | 'repetitive';
  repetitiveSets: RepetitiveSet[];
  syncUser: SyncUser | null;
  syncStatus: SyncStatus;
  isOnline: boolean;
  onChangeHomeTab: (tab: 'decks' | 'repetitive') => void;
  onSelectCategory: (category: string) => void;
  onToggleSound: () => void;
  onChangeCardMode: (mode: CardMode) => void;
  onOpenSync: () => void;
  onOpenHistory: () => void;
  onOpenImport: () => void;
  onOpenNewRepetitive: () => void;
  onStudyDeck: (deck: Deck) => void;
  onStudyCombined: (selectedDecks: Deck[]) => void;
  onStartRepetitiveSet: (set: RepetitiveSet) => void;
  onStartRepetitiveDecks: (selectedDecks: Deck[], customTitle?: string) => void;
  onUpdateRepBatchSize: (setId: string, batchSize: number) => void;
  onResetRepSet: (setId: string) => void;
  onDeleteRepSet: (setId: string) => void;
  onExportDeck: (deck: Deck) => void;
  onDeleteDeck: (deck: Deck) => void;
  onEditDeck: (deck: Deck) => void;
}

export function HomeView({
  decks,
  sessions,
  lastOpenedMap,
  selectedCategory,
  totalCards,
  streak,
  soundMuted,
  cardMode,
  hasInProgressHistory,
  homeTab,
  repetitiveSets,
  syncUser,
  syncStatus,
  isOnline,
  onChangeHomeTab,
  onSelectCategory,
  onToggleSound,
  onChangeCardMode,
  onOpenSync,
  onOpenHistory,
  onOpenImport,
  onOpenNewRepetitive,
  onStudyDeck,
  onStudyCombined,
  onStartRepetitiveSet,
  onStartRepetitiveDecks,
  onUpdateRepBatchSize,
  onResetRepSet,
  onDeleteRepSet,
  onExportDeck,
  onDeleteDeck,
  onEditDeck,
}: HomeViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<SortOption>(loadSortOption);
  const [fileLayout, setFileLayout] = useState<FileLayout>(loadFileLayout);
  const [categoryColors, setCategoryColors] = useState<Record<string, Accent>>(loadCategoryColors);
  const [sortMenuOpen, setSortMenuOpen] = useState(false);
  const [modeMenuOpen, setModeMenuOpen] = useState(false);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [selectMode, setSelectMode] = useState(false);
  const [selectedDeckIds, setSelectedDeckIds] = useState<Set<string>>(() => new Set());
  const sortMenuRef = useRef<HTMLDivElement>(null);
  const modeMenuRef = useRef<HTMLDivElement>(null);

  const openCategory = selectedCategory !== 'All' ? selectedCategory : null;
  const isRepetitiveTab = !openCategory && homeTab === 'repetitive';
  const isSearching = searchQuery.trim().length > 0;
  const showFileExplorer = Boolean(openCategory || isSearching);

  useEffect(() => {
    if (!openMenuId) return;
    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest('[data-folder-menu]')) return;
      setOpenMenuId(null);
    };
    document.addEventListener('pointerdown', handlePointerDown);
    return () => document.removeEventListener('pointerdown', handlePointerDown);
  }, [openMenuId]);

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

  useEffect(() => {
    if (!modeMenuOpen) return;
    const handlePointerDown = (event: PointerEvent) => {
      if (modeMenuRef.current && !modeMenuRef.current.contains(event.target as Node)) {
        setModeMenuOpen(false);
      }
    };
    document.addEventListener('pointerdown', handlePointerDown);
    return () => document.removeEventListener('pointerdown', handlePointerDown);
  }, [modeMenuOpen]);

  const handleToggleMenu = useCallback((id: string) => {
    setOpenMenuId((current) => (current === id ? null : id));
  }, []);

  const handleToggleCategoryMenu = useCallback((cat: string) => {
    const key = `cat:${cat}`;
    setOpenMenuId((current) => (current === key ? null : key));
  }, []);

  const handleCloseMenu = useCallback(() => {
    setOpenMenuId(null);
  }, []);

  const handleOpenCategory = useCallback((cat: string) => {
    setOpenMenuId(null);
    setSearchQuery('');
    onSelectCategory(cat);
  }, [onSelectCategory]);

  const handleBackToRoot = () => {
    setOpenMenuId(null);
    setSearchQuery('');
    onSelectCategory('All');
  };

  const handleSortChange = (next: SortOption) => {
    setSortBy(next);
    setSortMenuOpen(false);
    try {
      localStorage.setItem(SORT_STORAGE_KEY, next);
    } catch {
      // ignore storage errors
    }
  };

  const handleToggleFileLayout = () => {
    setFileLayout((prev) => {
      const next: FileLayout = prev === 'grid' ? 'list' : 'grid';
      try {
        localStorage.setItem(FILE_LAYOUT_KEY, next);
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const handleChangeCategoryAccent = useCallback((cat: string, accent: Accent) => {
    setCategoryColors((prev) => {
      const next = { ...prev, [cat]: accent };
      try {
        localStorage.setItem(CATEGORY_COLORS_KEY, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, []);

  const toggleSelectMode = () => {
    setSelectMode((prev) => {
      if (prev) setSelectedDeckIds(new Set());
      return !prev;
    });
    setOpenMenuId(null);
  };

  const handleToggleSelectDeck = useCallback((deckId: string) => {
    setSelectedDeckIds((prev) => {
      const next = new Set(prev);
      if (next.has(deckId)) next.delete(deckId);
      else next.add(deckId);
      return next;
    });
  }, []);

  // Build category folder summaries for Root view
  const categoryFolders = useMemo(() => {
    const groups = new Map<
      string,
      {
        category: string;
        decks: Deck[];
        cardCount: number;
        activeSessionCount: number;
        lastOpenedAt: number;
      }
    >();

    for (const deck of decks) {
      const cat = deck.category?.trim() || 'General';
      const existing = groups.get(cat);
      const deckLastOpened = lastOpenedMap[deck.id] ?? deck.lastOpenedAt ?? 0;
      const hasActive = (sessions[deck.id]?.cardOrder.length ?? 0) > 0;
      if (existing) {
        existing.decks.push(deck);
        existing.cardCount += deck.cards.length;
        if (hasActive) existing.activeSessionCount += 1;
        if (deckLastOpened > existing.lastOpenedAt) existing.lastOpenedAt = deckLastOpened;
      } else {
        groups.set(cat, {
          category: cat,
          decks: [deck],
          cardCount: deck.cards.length,
          activeSessionCount: hasActive ? 1 : 0,
          lastOpenedAt: deckLastOpened,
        });
      }
    }

    const sortedAlpha = Array.from(groups.values()).sort((a, b) =>
      compareAlpha(a.category, b.category),
    );

    const withAccents = sortedAlpha.map((group, idx) => ({
      ...group,
      accent:
        categoryColors[group.category] ??
        accentOptions[idx % accentOptions.length],
    }));

    if (sortBy === 'recent') {
      return [...withAccents].sort((a, b) => {
        const diff = b.lastOpenedAt - a.lastOpenedAt;
        return diff !== 0 ? diff : compareAlpha(a.category, b.category);
      });
    }
    return withAccents;
  }, [decks, sessions, lastOpenedMap, categoryColors, sortBy]);

  // If the currently open category no longer has any decks (e.g. after deleting the last deck), return to root
  useEffect(() => {
    if (openCategory && !categoryFolders.some((f) => f.category === openCategory)) {
      onSelectCategory('All');
    }
  }, [openCategory, categoryFolders, onSelectCategory]);

  const activeCategoryMeta = useMemo(
    () => (openCategory ? categoryFolders.find((f) => f.category === openCategory) ?? null : null),
    [openCategory, categoryFolders],
  );

  const activeCategoryHex = useMemo(() => {
    if (!activeCategoryMeta) return '#9EC5E5';
    return (
      CATEGORY_COLOR_SWATCHES.find((s) => s.accent === activeCategoryMeta.accent)?.hex ?? '#9EC5E5'
    );
  }, [activeCategoryMeta]);

  // Decks visible when inside a folder OR during global search
  const visibleDecks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = decks.filter((deck) => {
      const deckCat = deck.category?.trim() || 'General';
      if (openCategory && deckCat !== openCategory) return false;
      if (!q) return true;
      return deck.title.toLowerCase().includes(q) || deckCat.toLowerCase().includes(q);
    });

    return [...filtered].sort((a, b) => {
      if (sortBy === 'recent') {
        const diff =
          (lastOpenedMap[b.id] ?? b.lastOpenedAt ?? 0) -
          (lastOpenedMap[a.id] ?? a.lastOpenedAt ?? 0);
        return diff !== 0 ? diff : compareAlpha(a.title, b.title);
      }
      return compareAlpha(a.title, b.title);
    });
  }, [decks, openCategory, searchQuery, sortBy, lastOpenedMap]);

  const handleStudyAllCategory = useCallback(
    (cat: string) => {
      const targetDecks = decks
        .filter((d) => (d.category?.trim() || 'General') === cat)
        .sort((a, b) => compareAlpha(a.title, b.title));
      if (targetDecks.length > 0) onStudyCombined(targetDecks);
    },
    [decks, onStudyCombined],
  );

  const handleStartRepetitiveCategory = useCallback(
    (cat: string) => {
      const targetDecks = decks
        .filter((d) => (d.category?.trim() || 'General') === cat)
        .sort((a, b) => compareAlpha(a.title, b.title));
      if (targetDecks.length > 0) onStartRepetitiveDecks(targetDecks, cat);
    },
    [decks, onStartRepetitiveDecks],
  );

  const handleStartRepetitiveSingleDeck = useCallback(
    (deck: Deck) => {
      onStartRepetitiveDecks([deck], deck.title);
    },
    [onStartRepetitiveDecks],
  );

  const allVisibleSelected =
    visibleDecks.length > 0 && visibleDecks.every((deck) => selectedDeckIds.has(deck.id));

  const handleToggleSelectAllVisible = () => {
    setSelectedDeckIds((prev) => {
      const next = new Set(prev);
      if (allVisibleSelected) {
        for (const deck of visibleDecks) next.delete(deck.id);
      } else {
        for (const deck of visibleDecks) next.add(deck.id);
      }
      return next;
    });
  };

  const selectedDecksOrdered = useMemo(() => {
    if (selectedDeckIds.size === 0) return [];
    const seen = new Set<string>();
    const ordered: Deck[] = [];
    for (const deck of visibleDecks) {
      if (selectedDeckIds.has(deck.id)) {
        ordered.push(deck);
        seen.add(deck.id);
      }
    }
    for (const deck of decks) {
      if (selectedDeckIds.has(deck.id) && !seen.has(deck.id)) {
        ordered.push(deck);
      }
    }
    return ordered;
  }, [selectedDeckIds, visibleDecks, decks]);

  const selectedCardCount = useMemo(
    () => selectedDecksOrdered.reduce((sum, deck) => sum + deck.cards.length, 0),
    [selectedDecksOrdered],
  );

  const handleStartCombined = () => {
    if (selectedDecksOrdered.length === 0) return;
    const chosen = selectedDecksOrdered;
    setSelectMode(false);
    setSelectedDeckIds(new Set());
    onStudyCombined(chosen);
  };

  const handleStartSelectedRepetitive = () => {
    if (selectedDecksOrdered.length === 0) return;
    const chosen = selectedDecksOrdered;
    setSelectMode(false);
    setSelectedDeckIds(new Set());
    onStartRepetitiveDecks(chosen);
  };

  const activeSortLabel = SORT_OPTIONS.find((opt) => opt.value === sortBy)?.shortLabel ?? 'A–Z';
  const showFloatingSelectBar = selectMode || selectedDeckIds.size > 0;

  return (
    <div className="app-grid min-h-screen text-[#F3F3F3]">
      <DeckFileSvgDefs />
      <main
        className={`mx-auto max-w-5xl px-4 sm:px-6 md:px-8 pt-[calc(env(safe-area-inset-top)+1rem)] md:pt-[calc(env(safe-area-inset-top)+1.5rem)] space-y-3 sm:space-y-4 ${
          showFloatingSelectBar ? 'pb-28' : 'pb-24 sm:pb-12'
        }`}
      >
        {/* 1. Header Row (Root vs Inside Category Folder Breadcrumb) */}
        <header className="space-y-2.5 sm:space-y-2">
          <div className="flex items-center justify-between gap-2 sm:gap-3">
            {openCategory ? (
              <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-3">
                <button
                  type="button"
                  onClick={handleBackToRoot}
                  aria-label="Back to folders"
                  className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-white/[0.11] bg-[#1C1D20] text-[#D5D5D8] shadow-[inset_0_1px_0_rgba(255,255,255,0.1)] transition hover:bg-white/[0.1] hover:text-white active:scale-95"
                >
                  <ArrowLeft size={16} />
                </button>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1 text-[11px] leading-none text-[#8E8E93]">
                    <button
                      type="button"
                      onClick={handleBackToRoot}
                      className="transition hover:text-[#F3F3F3]"
                    >
                      My decks
                    </button>
                    <span className="opacity-45">/</span>
                  </div>
                  <div className="mt-0.5 flex items-center gap-1.5 sm:gap-2">
                    <span
                      className="h-2 w-2 sm:h-2.5 sm:w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: activeCategoryHex }}
                      aria-hidden
                    />
                    <h1 className="truncate text-lg sm:text-2xl font-semibold tracking-[-0.02em] text-[#F3F3F3]">
                      {openCategory}
                    </h1>
                  </div>
                </div>
              </div>
            ) : (
              <h1 className="min-w-0 truncate text-[26px] leading-none font-semibold tracking-[-0.03em] sm:text-4xl text-[#F3F3F3]">
                My decks
              </h1>
            )}

            <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
              {/* Compact grouped utility pill: Cloud Sync + History + Card Mode Dropdown + Sound */}
              <div className="inline-flex h-9 items-center rounded-xl border border-white/[0.11] bg-[#1C1D20] p-0.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.1)]">
                <button
                  type="button"
                  onClick={onOpenSync}
                  aria-label={syncUser ? `Cloud sync (${syncUser.email ?? 'signed in'})` : 'Sign in to sync'}
                  title={
                    !syncUser
                      ? 'Sign in to sync'
                      : !isOnline
                        ? 'Offline (changes saved locally)'
                        : syncStatus === 'syncing'
                          ? 'Syncing…'
                          : 'Cloud Sync'
                  }
                  className="relative grid h-8 w-8 place-items-center rounded-[10px] text-[#A1A1AA] transition hover:bg-white/[0.08] hover:text-white active:scale-95"
                >
                  {syncStatus === 'syncing' ? (
                    <RefreshCw size={14} className="animate-spin text-[#9EC5E5]" />
                  ) : syncUser && !isOnline ? (
                    <CloudOff size={15} className="text-[#E5C687]" />
                  ) : (
                    <Cloud size={15} className={syncUser ? 'text-[#D5D5D8]' : ''} />
                  )}
                  {syncUser && syncStatus !== 'syncing' && (
                    <span
                      aria-hidden
                      className={`absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full ${
                        !isOnline || syncStatus === 'error' ? 'bg-[#E5C687]' : 'bg-[#A3C9A8]'
                      }`}
                    />
                  )}
                </button>

                <span className="mx-0.5 h-4 w-px bg-white/[0.08]" aria-hidden />

                <button
                  type="button"
                  onClick={onOpenHistory}
                  aria-label="Session history"
                  title="Session history"
                  className="relative grid h-8 w-8 place-items-center rounded-[10px] text-[#A1A1AA] transition hover:bg-white/[0.08] hover:text-white active:scale-95"
                >
                  <History size={15} />
                  {hasInProgressHistory && (
                    <span
                      aria-hidden
                      className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-[#DFCFA6]"
                    />
                  )}
                </button>

                <span className="mx-0.5 h-4 w-px bg-white/[0.08]" aria-hidden />

                <div ref={modeMenuRef} className="relative">
                  <button
                    type="button"
                    onClick={() => setModeMenuOpen((open) => !open)}
                    aria-label="Study display mode"
                    aria-expanded={modeMenuOpen}
                    title="Study display mode"
                    className="grid h-8 w-8 place-items-center rounded-[10px] text-[#A1A1AA] transition hover:bg-white/[0.08] hover:text-white active:scale-95"
                  >
                    {cardMode === 'reveal' ? (
                      <Eye size={15} />
                    ) : cardMode === 'list' ? (
                      <List size={15} />
                    ) : (
                      <FlipHorizontal2 size={15} />
                    )}
                  </button>

                  {modeMenuOpen && (
                    <div className="absolute right-0 top-11 z-40 w-56 overflow-hidden rounded-2xl border border-white/10 bg-[#242529]/95 p-1.5 shadow-2xl backdrop-blur-xl">
                      {CARD_MODE_OPTIONS.map(({ value, label, desc, icon: ModeIcon }) => {
                        const active = cardMode === value;
                        return (
                          <button
                            key={value}
                            type="button"
                            onClick={() => {
                              onChangeCardMode(value);
                              setModeMenuOpen(false);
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

              {/* Glossy off-white pill + New button (desktop only; mobile uses bottom-right floating +) */}
              <button
                onClick={isRepetitiveTab ? onOpenNewRepetitive : onOpenImport}
                className="hidden sm:flex h-9 items-center gap-1 rounded-xl bg-[#F3F3F3]/95 px-3.5 text-xs font-semibold text-[#121214] shadow-[inset_0_1px_0_rgba(255,255,255,0.6),0_4px_14px_rgba(0,0,0,0.3)] transition hover:bg-[#F3F3F3] active:scale-[0.98]"
              >
                <Plus size={14} strokeWidth={2.5} />
                <span>New</span>
              </button>
            </div>
          </div>

          {/* Dedicated full-width metadata row below header — zero collision on mobile */}
          {openCategory ? (
            activeCategoryMeta && (
              <p className="pl-11 sm:pl-12 text-xs tabular-nums text-[#8E8E93]">
                {activeCategoryMeta.decks.length}{' '}
                {activeCategoryMeta.decks.length === 1 ? 'deck' : 'decks'} ·{' '}
                {activeCategoryMeta.cardCount} cards
              </p>
            )
          ) : (
            <div className="flex items-center gap-2 text-xs text-[#8E8E93]">
              <span className="tabular-nums">
                {categoryFolders.length} {categoryFolders.length === 1 ? 'folder' : 'folders'} ·{' '}
                {totalCards} cards
              </span>
              <span className="h-1 w-1 shrink-0 rounded-full bg-[#59595F]" />
              <div
                className={`inline-flex items-center gap-1 text-xs tabular-nums ${
                  streak.studiedToday ? 'text-[#DFCFA6]' : 'text-[#8E8E93]'
                }`}
              >
                <Flame size={13} fill="currentColor" className="shrink-0" />
                <span>{streak.streak ? `${streak.streak}d` : 'Start'}</span>
              </div>
            </div>
          )}
        </header>

        {/* 1.5 Root Tab Strip: Quiet hairline underline tabs (zero box-in-box clutter) */}
        {!openCategory && (
          <div
            role="tablist"
            aria-label="Home sections"
            className="flex items-center gap-6 border-b border-white/[0.08]"
          >
            <button
              type="button"
              role="tab"
              aria-selected={homeTab === 'decks'}
              onClick={() => {
                setOpenMenuId(null);
                onChangeHomeTab('decks');
              }}
              className={`relative pb-2.5 text-sm font-medium transition-colors ${
                homeTab === 'decks'
                  ? 'text-[#F3F3F3]'
                  : 'text-[#75757C] hover:text-[#B8B8BF]'
              }`}
            >
              <span>My decks</span>
              {homeTab === 'decks' && (
                <span
                  aria-hidden
                  className="absolute inset-x-0 -bottom-px h-[2px] rounded-full bg-[#F3F3F3]"
                />
              )}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={homeTab === 'repetitive'}
              onClick={() => {
                setOpenMenuId(null);
                onChangeHomeTab('repetitive');
              }}
              className={`relative flex items-center gap-1.5 pb-2.5 text-sm font-medium transition-colors ${
                homeTab === 'repetitive'
                  ? 'text-[#F3F3F3]'
                  : 'text-[#75757C] hover:text-[#B8B8BF]'
              }`}
            >
              <span>Repetitive</span>
              {repetitiveSets.length > 0 && (
                <span
                  className={`text-xs tabular-nums ${
                    homeTab === 'repetitive' ? 'text-[#8E8E93]' : 'text-[#5C5C63]'
                  }`}
                >
                  {repetitiveSets.length}
                </span>
              )}
              {homeTab === 'repetitive' && (
                <span
                  aria-hidden
                  className="absolute inset-x-0 -bottom-px h-[2px] rounded-full bg-[#F3F3F3]"
                />
              )}
            </button>
          </div>
        )}

        {/* 2. Responsive Explorer Toolbar: Search + Sort + (Layout & Select when viewing files) */}
        {!isRepetitiveTab && (
        <div className="flex items-center gap-2">
          <div className="relative min-w-0 flex-1">
            <Search
              size={15}
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#6E6E75]"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder={openCategory ? `Search in ${openCategory}…` : 'Search all decks…'}
              aria-label={openCategory ? `Search decks in ${openCategory}` : 'Search all decks'}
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

          <div className="flex shrink-0 items-center gap-1.5">
            <div ref={sortMenuRef} className="relative">
              <button
                type="button"
                onClick={() => setSortMenuOpen((open) => !open)}
                aria-label="Sort items"
                aria-expanded={sortMenuOpen}
                className="flex h-10 items-center gap-1.5 rounded-xl border border-white/[0.1] bg-[#18191C] px-2.5 sm:px-3 text-xs font-medium text-[#D5D5D8] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] transition hover:bg-white/[0.08] hover:text-white active:scale-95"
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

            {showFileExplorer && (
              <>
                <button
                  type="button"
                  onClick={handleToggleFileLayout}
                  aria-label={fileLayout === 'grid' ? 'Switch to list view' : 'Switch to grid view'}
                  title={fileLayout === 'grid' ? 'List view' : 'Grid view'}
                  className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-white/[0.1] bg-[#18191C] text-[#A1A1AA] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] transition hover:bg-white/[0.08] hover:text-white active:scale-95"
                >
                  {fileLayout === 'grid' ? <List size={15} /> : <LayoutGrid size={15} />}
                </button>

                <button
                  type="button"
                  onClick={toggleSelectMode}
                  aria-label={
                    selectMode ? 'Exit multi-deck selection' : 'Select multiple decks to combine'
                  }
                  aria-pressed={selectMode}
                  title={selectMode ? 'Cancel selection' : 'Combine multiple decks'}
                  className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl border shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] transition active:scale-95 ${
                    selectMode
                      ? 'border-white/30 bg-white/[0.14] text-[#F3F3F3]'
                      : 'border-white/[0.1] bg-[#18191C] text-[#A1A1AA] hover:bg-white/[0.08] hover:text-white'
                  }`}
                >
                  <CheckSquare size={15} />
                </button>
              </>
            )}
          </div>
        </div>
        )}

        {/* 3. Main Content: Repetitive Sets OR Root Category Folders OR File Explorer View */}
        <div className="pt-1 sm:pt-1.5">
        {isRepetitiveTab ? (
          repetitiveSets.length > 0 ? (
            <div className="grid grid-cols-1 gap-4 pt-1 sm:grid-cols-2 lg:grid-cols-3 sm:gap-5">
              {repetitiveSets.map((set) => {
                const stats = getRepetitiveSetStats(set, decks);
                const masteryRatio =
                  stats.totalCards > 0 ? stats.masteredCount / stats.totalCards : 0;
                const menuKey = `rep:${set.id}`;
                const isMenuOpen = openMenuId === menuKey;
                const canStart = stats.totalCards > 0;
                return (
                  <div
                    key={set.id}
                    className={`group relative pt-2.5 ${isMenuOpen ? 'z-30' : ''}`}
                  >
                    {/* Physical stacked card layers peeking cleanly above (MekuriDeck stationery language) */}
                    <div
                      aria-hidden
                      className="pointer-events-none absolute inset-x-4 top-0 h-5 rounded-t-2xl border border-white/[0.05] bg-[#141518]"
                    />
                    <div
                      aria-hidden
                      className="pointer-events-none absolute inset-x-2 top-1.5 h-5 rounded-t-2xl border border-white/[0.08] bg-[#18191D] transition-transform duration-200 ease-out group-hover:-translate-y-0.5"
                    />

                    {/* Main clickable tactile deck card */}
                    <div
                      role="button"
                      tabIndex={canStart ? 0 : -1}
                      aria-disabled={!canStart}
                      onClick={() => {
                        if (canStart) onStartRepetitiveSet(set);
                      }}
                      onKeyDown={(e) => {
                        if (canStart && (e.key === 'Enter' || e.key === ' ')) {
                          e.preventDefault();
                          onStartRepetitiveSet(set);
                        }
                      }}
                      className={`relative flex flex-col justify-between rounded-2xl border border-white/[0.1] bg-[#1B1C20] p-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.09),0_10px_24px_rgba(0,0,0,0.42)] transition-transform duration-200 ease-out ${
                        canStart
                          ? 'cursor-pointer group-hover:-translate-y-1 active:scale-[0.99]'
                          : 'opacity-50 cursor-not-allowed'
                      }`}
                    >
                      {/* Top row: Title + quiet round meta + menu button */}
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <h3 className="truncate text-[15px] font-semibold tracking-[-0.015em] text-[#F3F3F3]">
                            {set.title}
                          </h3>
                          <p className="mt-0.5 text-xs tabular-nums text-[#8E8E93]">
                            Round {set.currentRound} · {set.deckIds.length}{' '}
                            {set.deckIds.length === 1 ? 'deck' : 'decks'}
                          </p>
                        </div>

                        <button
                          type="button"
                          data-folder-menu
                          aria-label={`Options for ${set.title}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleToggleMenu(menuKey);
                          }}
                          className="grid h-7 w-7 shrink-0 place-items-center rounded-full border border-white/[0.1] bg-black/25 text-[#A1A1AA] transition-colors hover:bg-black/45 hover:text-white"
                        >
                          <MoreVertical size={14} />
                        </button>
                      </div>

                      {/* Clean typographic counts — zero colored pill soup */}
                      <div className="mt-5 grid grid-cols-3 gap-2">
                        <div>
                          <p
                            className={`text-lg font-semibold leading-none tabular-nums ${
                              stats.dueCount > 0 ? 'text-[#E5C687]' : 'text-[#5C5C63]'
                            }`}
                          >
                            {stats.dueCount}
                          </p>
                          <p className="mt-1 text-[11px] text-[#75757C]">due</p>
                        </div>
                        <div>
                          <p
                            className={`text-lg font-semibold leading-none tabular-nums ${
                              stats.newCount > 0 ? 'text-[#F3F3F3]' : 'text-[#5C5C63]'
                            }`}
                          >
                            {stats.newCount}
                          </p>
                          <p className="mt-1 text-[11px] text-[#75757C]">new</p>
                        </div>
                        <div>
                          <p
                            className={`text-lg font-semibold leading-none tabular-nums ${
                              stats.masteredCount > 0 ? 'text-[#A3C9A8]' : 'text-[#5C5C63]'
                            }`}
                          >
                            {stats.masteredCount}
                          </p>
                          <p className="mt-1 text-[11px] text-[#75757C]">mastered</p>
                        </div>
                      </div>

                      {/* Hairline mastery rail + quiet inline start cue */}
                      <div className="mt-4">
                        <div className="h-[2px] w-full overflow-hidden rounded-full bg-white/[0.08]">
                          <div
                            className="h-full w-full origin-left rounded-full bg-[#A3C9A8] transition-transform duration-300"
                            style={{ transform: `scaleX(${masteryRatio})` }}
                          />
                        </div>
                        <div className="mt-3 flex items-center justify-between text-xs">
                          <span className="tabular-nums text-[#8E8E93]">
                            {stats.nextBatchCount} cards next
                          </span>
                          <span className="inline-flex items-center gap-0.5 font-medium text-[#F3F3F3] transition-transform duration-150 group-hover:translate-x-0.5">
                            <span>Study</span>
                            <ChevronRight size={14} className="text-[#8E8E93]" />
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Set Options Dropdown */}
                    {isMenuOpen && (
                      <div
                        data-folder-menu
                        className="absolute right-3 top-14 z-40 w-48 overflow-hidden rounded-2xl border border-white/10 bg-[#222327]/95 p-2 shadow-2xl backdrop-blur-xl"
                      >
                        <p className="px-1.5 pb-1.5 text-[11px] font-medium text-[#8E8E93]">
                          Cards per round
                        </p>
                        <div className="grid grid-cols-4 gap-1 px-1 pb-2">
                          {BATCH_SIZE_OPTIONS.map((size) => {
                            const active = set.batchSize === size;
                            return (
                              <button
                                key={size}
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onUpdateRepBatchSize(set.id, size);
                                  handleCloseMenu();
                                }}
                                className={`h-7 rounded-lg text-[11px] font-medium tabular-nums transition-colors ${
                                  active
                                    ? 'bg-[#F3F3F3] text-[#121214]'
                                    : 'bg-white/[0.06] text-[#D5D5D8] hover:bg-white/[0.12]'
                                }`}
                              >
                                {size}
                              </button>
                            );
                          })}
                        </div>
                        <div className="my-1 border-t border-white/[0.08]" />
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onResetRepSet(set.id);
                            handleCloseMenu();
                          }}
                          className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-xs text-[#E2E2E6] transition-colors hover:bg-white/[.08]"
                        >
                          <RotateCcw size={13} />
                          <span>Reset progress</span>
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteRepSet(set.id);
                            handleCloseMenu();
                          }}
                          className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-xs text-[#E8A69E] transition-colors hover:bg-white/[.08]"
                        >
                          <Trash2 size={13} />
                          <span>Delete set</span>
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="rounded-2xl border border-white/[0.07] bg-[#16171A] px-6 py-16 text-center">
              <h2 className="text-sm font-medium text-[#F3F3F3]">No repetitive sets yet</h2>
              <p className="mx-auto mt-1.5 max-w-xs text-xs leading-relaxed text-[#75757C]">
                Group several decks into round-based sessions with Again, Hard, Good, and Easy.
              </p>
              <button
                type="button"
                onClick={onOpenNewRepetitive}
                className="mt-5 inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#F3F3F3] px-4 text-xs font-semibold text-[#121214] transition-opacity hover:opacity-90 active:scale-95"
              >
                <Plus size={14} strokeWidth={2.5} />
                <span>Create set</span>
              </button>
            </div>
          )
        ) : !showFileExplorer ? (
          categoryFolders.length > 0 ? (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4 md:gap-5">
              {categoryFolders.map((folder, index) => (
                <CategoryFolder
                  key={folder.category}
                  category={folder.category}
                  deckCount={folder.decks.length}
                  cardCount={folder.cardCount}
                  activeSessionCount={folder.activeSessionCount}
                  accent={folder.accent}
                  index={index}
                  menuOpen={openMenuId === `cat:${folder.category}`}
                  onToggleMenu={handleToggleCategoryMenu}
                  onCloseMenu={handleCloseMenu}
                  onOpen={handleOpenCategory}
                  onChangeAccent={handleChangeCategoryAccent}
                  onStudyAll={handleStudyAllCategory}
                  onStartRepetitive={handleStartRepetitiveCategory}
                />
              ))}
            </div>
          ) : (
            <div className="glass rounded-3xl px-6 py-16 text-center">
              <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-white/[.07] text-[#A3C9A8]">
                <Folder size={22} />
              </div>
              <h2 className="mt-4 text-base font-medium">No folders yet</h2>
              <p className="mt-1 text-xs text-[#8E8E93]">
                Create or import a deck to organize your first category folder.
              </p>
            </div>
          )
        ) : visibleDecks.length > 0 ? (
          fileLayout === 'list' ? (
            <div className="rounded-2xl border border-white/[0.08] bg-[#18191C] divide-y divide-white/[0.06]">
              {visibleDecks.map((deck) => (
                <DeckFileItem
                  key={deck.id}
                  deck={deck}
                  layout="list"
                  showCategory={!openCategory}
                  session={sessions[deck.id]}
                  menuOpen={!selectMode && openMenuId === deck.id}
                  selectMode={selectMode}
                  selected={selectedDeckIds.has(deck.id)}
                  onToggleSelect={handleToggleSelectDeck}
                  onToggleMenu={handleToggleMenu}
                  onCloseMenu={handleCloseMenu}
                  onStudy={onStudyDeck}
                  onStartRepetitive={handleStartRepetitiveSingleDeck}
                  onExport={onExportDeck}
                  onDelete={onDeleteDeck}
                  onEdit={onEditDeck}
                />
              ))}
            </div>
          ) : (
            <div className="mx-auto grid max-w-[312px] grid-cols-2 gap-x-3 gap-y-3 sm:max-w-none sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 sm:gap-4">
              {visibleDecks.map((deck) => (
                <DeckFileItem
                  key={deck.id}
                  deck={deck}
                  layout="grid"
                  showCategory={!openCategory}
                  session={sessions[deck.id]}
                  menuOpen={!selectMode && openMenuId === deck.id}
                  selectMode={selectMode}
                  selected={selectedDeckIds.has(deck.id)}
                  onToggleSelect={handleToggleSelectDeck}
                  onToggleMenu={handleToggleMenu}
                  onCloseMenu={handleCloseMenu}
                  onStudy={onStudyDeck}
                  onStartRepetitive={handleStartRepetitiveSingleDeck}
                  onExport={onExportDeck}
                  onDelete={onDeleteDeck}
                  onEdit={onEditDeck}
                />
              ))}
            </div>
          )
        ) : (
          <div className="glass rounded-3xl px-6 py-16 text-center">
            <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-white/[.07] text-[#A3C9A8]">
              <Search size={20} />
            </div>
            <h2 className="mt-4 text-base font-medium">No matching decks</h2>
            <p className="mt-1 text-xs text-[#8E8E93]">
              Try a different keyword or clear your search.
            </p>
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="mt-4 rounded-xl border border-white/[0.12] bg-white/[0.06] px-3.5 py-2 text-xs font-medium text-[#F3F3F3] transition hover:bg-white/[0.1]"
            >
              Clear search
            </button>
          </div>
        )}
        </div>
      </main>

      {/* Floating Multi-Select Action Bar (persists across folders for cross-category combine) */}
      {showFloatingSelectBar && (
        <div className="fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+1rem)] z-40 flex justify-center px-3 sm:px-4">
          <div className="flex w-full max-w-lg items-center justify-between gap-1.5 sm:gap-2 rounded-2xl border border-white/[0.14] bg-[#1C1D20]/95 px-2.5 py-2 sm:px-3 sm:py-2.5 shadow-2xl backdrop-blur-xl">
            <div className="flex min-w-0 items-center gap-2">
              {showFileExplorer && (
                <button
                  type="button"
                  onClick={handleToggleSelectAllVisible}
                  disabled={visibleDecks.length === 0}
                  className="shrink-0 rounded-xl border border-white/[0.1] bg-white/[0.06] px-2.5 py-1.5 text-xs font-medium text-[#F3F3F3] transition hover:bg-white/[0.12] active:scale-95 disabled:opacity-40"
                >
                  {allVisibleSelected ? 'Deselect all' : 'Select all'}
                </button>
              )}
              <span className="truncate text-xs tabular-nums text-[#8E8E93]">
                {selectedDecksOrdered.length > 0
                  ? `${selectedDecksOrdered.length} deck${selectedDecksOrdered.length === 1 ? '' : 's'} · ${selectedCardCount} cards`
                  : 'Tap files to select'}
              </span>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setSelectMode(false);
                  setSelectedDeckIds(new Set());
                }}
                aria-label="Cancel selection"
                className="grid h-9 w-9 place-items-center rounded-xl border border-white/[0.1] bg-white/[0.05] text-[#A1A1AA] transition hover:bg-white/[0.1] hover:text-white active:scale-95"
              >
                <X size={15} />
              </button>
              <button
                type="button"
                onClick={handleStartSelectedRepetitive}
                disabled={selectedDecksOrdered.length === 0}
                aria-label="Start repetitive set"
                title="Start repetitive set"
                className="flex h-9 items-center gap-1.5 rounded-xl border border-[#9EC5E5]/30 bg-[#9EC5E5]/15 px-2.5 sm:px-3 text-xs font-semibold text-[#DCEBF7] transition hover:bg-[#9EC5E5]/25 active:scale-95 disabled:cursor-not-allowed disabled:opacity-35"
              >
                <Repeat size={13} />
                <span className="sm:hidden">Rep</span>
                <span className="hidden sm:inline">Repetitive</span>
              </button>
              <button
                type="button"
                onClick={handleStartCombined}
                disabled={selectedDecksOrdered.length === 0}
                className="flex h-9 items-center gap-1.5 rounded-xl bg-[#F3F3F3] px-3.5 text-xs font-semibold text-[#121214] shadow-sm transition hover:bg-white active:scale-95 disabled:cursor-not-allowed disabled:opacity-35"
              >
                <Play size={13} fill="currentColor" />
                <span>Start</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Mobile Floating + Button (auto-hides during multi-select bar) */}
      {!showFloatingSelectBar && (
        <button
          type="button"
          onClick={isRepetitiveTab ? onOpenNewRepetitive : onOpenImport}
          aria-label={isRepetitiveTab ? 'New repetitive set' : 'New deck'}
          title={isRepetitiveTab ? 'New repetitive set' : 'New deck'}
          className="fixed right-5 bottom-[calc(env(safe-area-inset-bottom)+1.25rem)] z-40 grid h-14 w-14 place-items-center rounded-full bg-[#F3F3F3] text-[#121214] shadow-[inset_0_1px_0_rgba(255,255,255,0.85),0_10px_28px_rgba(0,0,0,0.55)] transition-transform duration-150 hover:bg-white active:scale-95 sm:hidden"
        >
          <Plus size={22} strokeWidth={2.5} />
        </button>
      )}
    </div>
  );
}
