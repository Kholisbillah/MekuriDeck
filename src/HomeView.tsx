import { Plus, Volume2, VolumeX, Folder, Flame } from 'lucide-react';
import { GlassFolder } from './GlassFolder';
import type { Deck } from './types';
import type { StreakState } from './streak';

interface HomeViewProps {
  decks: Deck[];
  categories: string[];
  selectedCategory: string;
  totalCards: number;
  streak: StreakState;
  soundMuted: boolean;
  onSelectCategory: (category: string) => void;
  onToggleSound: () => void;
  onOpenImport: () => void;
  onStudyDeck: (deck: Deck) => void;
  onExportDeck: (deck: Deck) => void;
  onDeleteDeck: (deck: Deck) => void;
  onEditDeck: (deck: Deck) => void;
}

export function HomeView({
  decks,
  categories,
  selectedCategory,
  totalCards,
  streak,
  soundMuted,
  onSelectCategory,
  onToggleSound,
  onOpenImport,
  onStudyDeck,
  onExportDeck,
  onDeleteDeck,
  onEditDeck,
}: HomeViewProps) {
  const visibleDecks =
    selectedCategory === 'All'
      ? decks
      : decks.filter((deck) => deck.category === selectedCategory);

  return (
    <div className="app-grid min-h-screen text-[#F3F3F3]">
      <main className="mx-auto max-w-5xl px-5 pt-[calc(env(safe-area-inset-top)+1rem)] pb-12 md:px-8 md:pt-[calc(env(safe-area-inset-top)+1.5rem)] space-y-6">
        {/* 1. Header Row */}
        <header className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-3xl font-semibold tracking-[-0.03em] sm:text-4xl text-[#F3F3F3]">
              My decks
            </h1>
            <div className="mt-2 flex items-center gap-2 whitespace-nowrap text-xs text-[#8E8E93]">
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
            {/* Liquid-glass Sound button */}
            <button
              onClick={onToggleSound}
              aria-label={soundMuted ? 'Turn sound on' : 'Mute sounds'}
              className="grid h-10 w-10 min-h-[44px] min-w-[44px] place-items-center rounded-xl border border-white/[0.12] bg-white/[0.06] text-[#A1A1AA] backdrop-blur-md shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] transition hover:bg-white/[0.1] hover:text-white active:scale-95"
            >
              {soundMuted ? <VolumeX size={16} /> : <Volume2 size={16} />}
            </button>

            {/* Glossy off-white pill + Import button */}
            <button
              onClick={onOpenImport}
              className="flex h-10 min-h-[44px] items-center gap-1.5 rounded-xl bg-[#F3F3F3]/90 px-4 text-xs font-semibold text-[#121214] backdrop-blur-md shadow-[inset_0_1px_0_rgba(255,255,255,0.6),0_4px_14px_rgba(0,0,0,0.3)] transition hover:bg-[#F3F3F3] active:scale-[0.98]"
            >
              <Plus size={15} strokeWidth={2.5} />
              <span>New</span>
            </button>
          </div>
        </header>

        {/* 2. Glassmorphism Category Filter Pills */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {categories.map((item) => {
            const isSelected = selectedCategory === item;
            return (
              <button
                key={item}
                onClick={() => onSelectCategory(item)}
                className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs transition min-h-[34px] backdrop-blur-md ${
                  isSelected
                    ? 'bg-[#F3F3F3]/95 font-semibold text-[#121214] shadow-[0_2px_12px_rgba(243,243,243,0.15),inset_0_1px_0_rgba(255,255,255,0.8)]'
                    : 'border border-white/[0.12] bg-white/[0.06] text-[#A1A1AA] shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] hover:bg-white/[0.1] hover:text-white'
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
                onStudy={() => onStudyDeck(deck)}
                onExport={() => onExportDeck(deck)}
                onDelete={() => onDeleteDeck(deck)}
                onEdit={() => onEditDeck(deck)}
              />
            ))}
          </div>
        ) : (
          <div className="glass rounded-3xl px-6 py-16 text-center">
            <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-white/[.07] text-[#A3C9A8]">
              <Folder size={22} />
            </div>
            <h2 className="mt-4 text-base font-medium">No decks here yet</h2>
            <p className="mt-1 text-xs text-[#8E8E93]">
              Import a JSON deck to start building your library.
            </p>
          </div>
        )}
      </main>
    </div>
  );
}
