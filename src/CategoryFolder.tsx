import { memo } from 'react';
import { MoreVertical, Play, Repeat } from 'lucide-react';
import { folderThemes } from './data';
import type { Accent } from './types';

export const CATEGORY_COLOR_SWATCHES: { accent: Accent; hex: string; label: string }[] = [
  { accent: 'sage', hex: '#A3C9A8', label: 'Sage' },
  { accent: 'ice', hex: '#9EC5E5', label: 'Ice' },
  { accent: 'peach', hex: '#E8B49A', label: 'Peach' },
  { accent: 'lavender', hex: '#BEB3E5', label: 'Lavender' },
  { accent: 'sand', hex: '#DFCFA6', label: 'Sand' },
  { accent: 'amber', hex: '#E5C687', label: 'Amber' },
  { accent: 'slate', hex: '#94A3B8', label: 'Slate' },
  { accent: 'rose', hex: '#E29A9A', label: 'Rose' },
];

interface CategoryFolderProps {
  category: string;
  deckCount: number;
  cardCount: number;
  activeSessionCount: number;
  accent: Accent;
  index: number;
  menuOpen: boolean;
  onToggleMenu: (category: string) => void;
  onCloseMenu: () => void;
  onOpen: (category: string) => void;
  onChangeAccent: (category: string, accent: Accent) => void;
  onStudyAll: (category: string) => void;
  onStartRepetitive: (category: string) => void;
}

export const CategoryFolder = memo(function CategoryFolder({
  category,
  deckCount,
  cardCount,
  activeSessionCount,
  accent,
  index,
  menuOpen,
  onToggleMenu,
  onCloseMenu,
  onOpen,
  onChangeAccent,
  onStudyAll,
  onStartRepetitive,
}: CategoryFolderProps) {
  const theme = folderThemes[accent] ?? folderThemes.ice;

  return (
    <div
      className={`${menuOpen ? 'z-30' : 'folder-item'} group relative select-none ${index < 8 ? 'animate-rise' : ''}`}
      style={index < 8 ? { animationDelay: `${index * 25}ms` } : undefined}
    >
      <div
        onClick={() => onOpen(category)}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onOpen(category);
          }
        }}
        className="relative block w-full aspect-[1.12/1] sm:aspect-[1.22/1] cursor-pointer outline-none transition-transform duration-200 ease-out group-hover:-translate-y-1 active:scale-[0.98]"
      >
        <div className="relative h-full w-full">
          {/* Top-Left Tab */}
          <div className={`absolute left-0 top-0 h-[21%] sm:h-[22%] w-[44%] rounded-t-2xl ${theme.tab}`} />

          {/* Back Body Shell */}
          <div
            className={`absolute inset-x-0 bottom-0 top-[11%] sm:top-[12%] rounded-b-2xl rounded-tr-2xl rounded-tl-[6px] ${theme.backShell} shadow-md overflow-hidden`}
          >
            {/* Layered paper sheets peeking out */}
            <div className="absolute inset-x-3.5 sm:inset-x-4 top-1 h-[36%] rounded-xl bg-[#F3F3F3]/45" />
            <div className="absolute inset-x-2.5 sm:inset-x-3 top-2 h-[40%] rounded-xl bg-[#F3F3F3]/90 transition-transform duration-200 group-hover:-translate-y-1" />
          </div>

          {/* Front Frosted Flap (pure CSS gradients, zero backdrop-filter cost) */}
          <div
            className={`absolute inset-x-0 bottom-0 top-[24%] sm:top-[26%] flex flex-col justify-between overflow-hidden rounded-2xl ${theme.frontFlap} p-3 sm:p-4 border-t border-white/25 border-x border-white/10 border-b border-white/10 shadow-[inset_0_1px_1px_rgba(255,255,255,0.28),0_8px_20px_rgba(0,0,0,0.42)]`}
          >
            <div
              className="pointer-events-none absolute inset-0"
              style={{
                background:
                  'radial-gradient(ellipse 85% 65% at 50% -10%, rgba(255,255,255,0.24), rgba(255,255,255,0.06) 45%, transparent 72%)',
              }}
            />
            <div className="absolute inset-x-3 top-0 h-[1px] bg-gradient-to-r from-transparent via-white/55 to-transparent pointer-events-none" />

            {/* Top Row: Category Name + Three-Dot Button */}
            <div className="relative z-10 flex items-start justify-between gap-1.5 sm:gap-2">
              <div className="min-w-0 flex-1">
                <h3 className="truncate text-[13.5px] leading-snug font-semibold tracking-tight text-[#F3F3F3] sm:text-base">
                  {category}
                </h3>
                <p className="mt-0.5 truncate text-[11px] sm:text-xs tabular-nums text-[#F3F3F3]/75">
                  {deckCount} {deckCount === 1 ? 'deck' : 'decks'} · {cardCount} cards
                </p>
              </div>

              <button
                type="button"
                data-folder-menu
                aria-label={`Folder options for ${category}`}
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleMenu(category);
                }}
                className="grid h-6 w-6 sm:h-7 sm:w-7 shrink-0 place-items-center rounded-full border border-white/15 bg-black/25 text-[#F3F3F3]/85 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] transition hover:bg-black/40 hover:text-white"
              >
                <MoreVertical size={13} className="sm:h-3.5 sm:w-3.5" />
              </button>
            </div>

            {/* Bottom Row: Active Session Status */}
            <div className="relative z-10 pt-1.5 sm:pt-2">
              {activeSessionCount > 0 ? (
                <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#F3F3F3]/80 tabular-nums">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#A3C9A8]" />
                  {activeSessionCount} in progress
                </span>
              ) : (
                <span className="block truncate text-[11px] font-medium text-[#F3F3F3]/50">
                  Open folder
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Floating Folder Options Menu: Color Picker + Study All */}
      {menuOpen && (
        <div
          data-folder-menu
          className="absolute right-1 top-14 z-40 w-48 overflow-hidden rounded-2xl border border-white/10 bg-[#222327]/95 p-2 shadow-2xl backdrop-blur-xl"
        >
          <p className="px-1.5 pb-2 text-[11px] font-medium text-[#8E8E93]">Folder color</p>
          <div className="grid grid-cols-4 gap-2 px-1.5 pb-2.5">
            {CATEGORY_COLOR_SWATCHES.map(({ accent: swatch, hex, label }) => {
              const active = accent === swatch;
              return (
                <button
                  key={swatch}
                  type="button"
                  aria-label={`Set ${category} color to ${label}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onChangeAccent(category, swatch);
                    onCloseMenu();
                  }}
                  className={`mx-auto h-5 w-5 rounded-full transition-transform hover:scale-110 active:scale-95 ${
                    active ? 'ring-2 ring-[#F3F3F3] ring-offset-2 ring-offset-[#222327]' : ''
                  }`}
                  style={{ backgroundColor: hex }}
                />
              );
            })}
          </div>
          <div className="my-1 border-t border-white/[.08]" />
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onStudyAll(category);
              onCloseMenu();
            }}
            className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-xs text-[#E2E2E6] transition hover:bg-white/[.08]"
          >
            <Play size={13} className="text-[#A3C9A8]" />
            <span>Study all ({cardCount})</span>
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onStartRepetitive(category);
              onCloseMenu();
            }}
            className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-xs text-[#E2E2E6] transition hover:bg-white/[.08]"
          >
            <Repeat size={13} className="text-[#9EC5E5]" />
            <span>Start repetitive</span>
          </button>
        </div>
      )}
    </div>
  );
});
