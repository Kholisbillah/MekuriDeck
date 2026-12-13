import { memo, useCallback, useEffect, useMemo, useState } from 'react';
import { Check, ChevronRight, Play, Repeat, Search, X } from 'lucide-react';
import { BATCH_SIZE_OPTIONS, DEFAULT_BATCH_SIZE } from './repetitive';
import type { Deck } from './types';

export interface RepetitiveModalProps {
  decks: Deck[];
  onCreate: (title: string, deckIds: string[], batchSize: number) => void;
  onClose: () => void;
}

interface DeckRowProps {
  id: string;
  title: string;
  cardCount: number;
  active: boolean;
  onToggle: (id: string) => void;
}

const DeckChecklistRow = memo(function DeckChecklistRow({
  id,
  title,
  cardCount,
  active,
  onToggle,
}: DeckRowProps) {
  return (
    <button
      type="button"
      onClick={() => onToggle(id)}
      className={`flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left ${
        active ? 'bg-white/[0.07]' : 'active:bg-white/[0.04]'
      }`}
    >
      <div className="flex min-w-0 items-center gap-2.5">
        <span
          className={`grid h-4 w-4 shrink-0 place-items-center rounded border ${
            active
              ? 'border-[#A3C9A8] bg-[#A3C9A8] text-[#121214]'
              : 'border-white/25 bg-transparent'
          }`}
        >
          {active && <Check size={11} strokeWidth={3} />}
        </span>
        <span className="truncate text-xs sm:text-sm text-[#F3F3F3]">{title}</span>
      </div>
      <span className="shrink-0 text-[11px] tabular-nums text-[#8E8E93]">
        {cardCount} cards
      </span>
    </button>
  );
});

export function RepetitiveModal({ decks, onCreate, onClose }: RepetitiveModalProps) {
  const [entered, setEntered] = useState(false);
  const [isClosing, setIsClosing] = useState(false);
  const [title, setTitle] = useState('');
  const [batchSize, setBatchSize] = useState<number>(DEFAULT_BATCH_SIZE);
  const [search, setSearch] = useState('');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [expandedCats, setExpandedCats] = useState<Set<string>>(() => new Set());

  useEffect(() => {
    const frame = requestAnimationFrame(() => setEntered(true));
    return () => cancelAnimationFrame(frame);
  }, []);

  const handleClose = () => {
    if (isClosing) return;
    setIsClosing(true);
    window.setTimeout(onClose, 200);
  };

  // Pre-sort once per decks list so typing or toggling never re-runs localeCompare
  const baseGroups = useMemo(() => {
    const groups = new Map<string, Deck[]>();
    for (const deck of decks) {
      const cat = deck.category?.trim() || 'General';
      const list = groups.get(cat);
      if (list) list.push(deck);
      else groups.set(cat, [deck]);
    }
    return Array.from(groups.entries())
      .sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }))
      .map(([category, list]) => ({
        category,
        categoryLower: category.toLowerCase(),
        decks: [...list]
          .sort((a, b) =>
            a.title.localeCompare(b.title, undefined, { numeric: true, sensitivity: 'base' }),
          )
          .map((deck) => ({ deck, titleLower: deck.title.toLowerCase() })),
      }));
  }, [decks]);

  const query = search.trim().toLowerCase();

  const visibleGroups = useMemo(() => {
    if (!query) {
      return baseGroups.map((g) => ({
        category: g.category,
        decks: g.decks.map((item) => item.deck),
      }));
    }
    const result: { category: string; decks: Deck[] }[] = [];
    for (const g of baseGroups) {
      if (g.categoryLower.includes(query)) {
        result.push({ category: g.category, decks: g.decks.map((item) => item.deck) });
      } else {
        const matched = g.decks
          .filter((item) => item.titleLower.includes(query))
          .map((item) => item.deck);
        if (matched.length > 0) result.push({ category: g.category, decks: matched });
      }
    }
    return result;
  }, [baseGroups, query]);

  const { selectedDecks, totalSelectedCards } = useMemo(() => {
    if (selectedIds.size === 0) return { selectedDecks: [] as Deck[], totalSelectedCards: 0 };
    const ordered: Deck[] = [];
    let totalCards = 0;
    for (const g of baseGroups) {
      for (const { deck } of g.decks) {
        if (selectedIds.has(deck.id)) {
          ordered.push(deck);
          totalCards += deck.cards.length;
        }
      }
    }
    return { selectedDecks: ordered, totalSelectedCards: totalCards };
  }, [baseGroups, selectedIds]);

  const toggleDeck = useCallback((id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const toggleCategoryExpand = useCallback((category: string) => {
    setExpandedCats((prev) => {
      const next = new Set(prev);
      if (next.has(category)) next.delete(category);
      else next.add(category);
      return next;
    });
  }, []);

  const toggleCategorySelectAll = useCallback((catDecks: Deck[]) => {
    setSelectedIds((prev) => {
      const allSelected = catDecks.every((d) => prev.has(d.id));
      const next = new Set(prev);
      for (const d of catDecks) {
        if (allSelected) next.delete(d.id);
        else next.add(d.id);
      }
      return next;
    });
  }, []);

  const handleSubmit = () => {
    if (selectedDecks.length === 0) return;
    const autoTitle =
      selectedDecks.length === 1
        ? selectedDecks[0].title
        : selectedDecks.length === 2
          ? `${selectedDecks[0].title} & ${selectedDecks[1].title}`
          : `${selectedDecks[0].title} + ${selectedDecks.length - 1} more`;
    onCreate(title.trim() || autoTitle, selectedDecks.map((d) => d.id), batchSize);
  };

  const visible = entered && !isClosing;
  const autoExpandSingle = visibleGroups.length === 1 || query.length > 0;

  return (
    <div
      className={`fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-3 transition-opacity duration-200 ease-out sm:items-center sm:p-6 ${
        visible ? 'opacity-100' : 'opacity-0'
      }`}
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) handleClose();
      }}
    >
      <div
        className={`flex max-h-[85dvh] w-full max-w-lg flex-col overflow-hidden rounded-3xl border border-white/[0.1] bg-[#18191C] shadow-2xl transition-[opacity,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          visible ? 'opacity-100 translate-y-0 scale-100' : 'opacity-0 translate-y-3 scale-[0.97]'
        }`}
      >
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-white/[.08] px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Repeat size={16} className="text-[#9EC5E5]" />
            <h2 className="font-medium text-[#F3F3F3]">New repetitive set</h2>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close"
            className="grid h-9 w-9 place-items-center rounded-lg text-[#8E8E93] transition-colors hover:bg-white/[.08] hover:text-white"
          >
            <X size={17} />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-3.5 overflow-y-auto overscroll-contain p-4 sm:p-5">
          {/* Set Title */}
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Set name (e.g. Kanji Day 1–5)"
            className="w-full rounded-xl border border-white/[0.09] bg-[#121214]/70 px-3.5 py-2.5 text-sm text-[#F3F3F3] outline-none placeholder:text-[#67676D] focus:border-white/25"
          />

          {/* Batch Size Picker */}
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs font-medium text-[#8E8E93]">Cards per round</span>
            <div className="inline-flex items-center gap-1 rounded-xl border border-white/[0.08] bg-[#121214]/60 p-1">
              {BATCH_SIZE_OPTIONS.map((size) => {
                const active = batchSize === size;
                return (
                  <button
                    key={size}
                    type="button"
                    onClick={() => setBatchSize(size)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-medium tabular-nums ${
                      active
                        ? 'bg-white/[0.14] text-[#F3F3F3]'
                        : 'text-[#8E8E93] hover:text-[#F3F3F3]'
                    }`}
                  >
                    {size}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Deck Search */}
          <div className="relative">
            <Search
              size={14}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#6E6E75]"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter decks…"
              className="h-9 w-full rounded-xl border border-white/[0.08] bg-[#121214]/60 pl-8 pr-8 text-xs text-[#F3F3F3] placeholder-[#6E6E75] outline-none focus:border-white/20"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="Clear filter"
                className="absolute right-2 top-1/2 grid h-5 w-5 -translate-y-1/2 place-items-center rounded text-[#8E8E93] hover:text-white"
              >
                <X size={12} />
              </button>
            )}
          </div>

          {/* Collapsible Category Accordions (mounts only 4 headers initially for instant 60fps mobile) */}
          <div className="space-y-2">
            {visibleGroups.length === 0 ? (
              <p className="py-8 text-center text-xs text-[#8E8E93]">No matching decks</p>
            ) : (
              visibleGroups.map(({ category, decks: catDecks }) => {
                const isExpanded = autoExpandSingle || expandedCats.has(category);
                let selectedInCat = 0;
                for (const d of catDecks) {
                  if (selectedIds.has(d.id)) selectedInCat += 1;
                }
                const allCatSelected = selectedInCat === catDecks.length && catDecks.length > 0;

                return (
                  <div
                    key={category}
                    className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#1D1E22]"
                  >
                    <div className="flex items-center justify-between gap-2 px-3 py-2.5">
                      <button
                        type="button"
                        onClick={() => toggleCategoryExpand(category)}
                        aria-expanded={isExpanded}
                        className="flex min-w-0 flex-1 items-center gap-2 text-left"
                      >
                        <ChevronRight
                          size={14}
                          className={`shrink-0 text-[#8E8E93] transition-transform duration-150 ${
                            isExpanded ? 'rotate-90 text-[#F3F3F3]' : ''
                          }`}
                        />
                        <span className="truncate text-xs sm:text-sm font-medium text-[#F3F3F3]">
                          {category}
                        </span>
                        <span className="shrink-0 text-[11px] tabular-nums text-[#8E8E93]">
                          {catDecks.length}
                        </span>
                        {selectedInCat > 0 && (
                          <span className="shrink-0 rounded-md bg-[#A3C9A8]/15 px-1.5 py-0.5 text-[10px] font-medium tabular-nums text-[#A3C9A8]">
                            {selectedInCat}
                          </span>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => toggleCategorySelectAll(catDecks)}
                        className="shrink-0 rounded-lg px-2 py-1 text-[11px] font-medium text-[#A3C9A8] active:bg-white/[0.06]"
                      >
                        {allCatSelected ? 'Clear' : 'Select all'}
                      </button>
                    </div>

                    {isExpanded && (
                      <div className="divide-y divide-white/[0.05] border-t border-white/[0.06] bg-[#151619]">
                        {catDecks.map((deck) => (
                          <DeckChecklistRow
                            key={deck.id}
                            id={deck.id}
                            title={deck.title}
                            cardCount={deck.cards.length}
                            active={selectedIds.has(deck.id)}
                            onToggle={toggleDeck}
                          />
                        ))}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="shrink-0 border-t border-white/[0.08] px-4 sm:px-5 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <button
            type="button"
            onClick={handleSubmit}
            disabled={selectedDecks.length === 0}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#F3F3F3] py-3 text-sm font-semibold text-[#121214] transition-opacity hover:bg-white active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-35"
          >
            <Play size={14} fill="currentColor" />
            <span>
              {selectedDecks.length > 0
                ? `Start set · ${selectedDecks.length} deck${selectedDecks.length === 1 ? '' : 's'} (${totalSelectedCards} cards)`
                : 'Select at least 1 deck'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
