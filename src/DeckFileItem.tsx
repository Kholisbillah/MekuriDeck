import { memo } from 'react';
import { Check, Download, MoreVertical, Pencil, Repeat, Trash2 } from 'lucide-react';
import type { Deck, SavedSession } from './types';

export function DeckFileSvgDefs() {
  return (
    <svg width="0" height="0" aria-hidden="true" className="pointer-events-none absolute">
      <defs>
        <linearGradient id="mekuri-doc-body" x1="50" y1="6" x2="50" y2="118" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#F5F5F7" />
          <stop offset="65%" stopColor="#ECECF0" />
          <stop offset="100%" stopColor="#E1E1E7" />
        </linearGradient>
        <linearGradient id="mekuri-doc-fold" x1="66" y1="6" x2="90" y2="30" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="100%" stopColor="#DCDCE4" />
        </linearGradient>
      </defs>
    </svg>
  );
}

function DeckFileIcon({
  size = 'lg',
  progressPercent = 0,
  hasSession = false,
  selected = false,
}: {
  size?: 'sm' | 'lg';
  progressPercent?: number;
  hasSession?: boolean;
  selected?: boolean;
}) {
  const isSmall = size === 'sm';

  return (
    <svg
      viewBox="0 0 100 124"
      fill="none"
      aria-hidden="true"
      className={
        isSmall
          ? 'h-9 w-7 shrink-0'
          : 'h-[146px] w-[118px] sm:h-[144px] sm:w-[116px] block'
      }
    >
      {/* Matched silhouette shadow (crisp r=5 corners, shifted cleanly downward) */}
      {!isSmall && (
        <path
          d="M13 10 H66 L90 34 V116 C90 118.761 87.761 121 85 121 H13 C10.239 121 8 118.761 8 116 V15 C8 12.239 10.239 10 13 10 Z"
          fill="rgba(0,0,0,0.34)"
        />
      )}

      {/* Main white Windows-style paper sheet (balanced r=5 corner radius) */}
      <path
        d="M13 6 H66 L90 30 V113 C90 115.761 87.761 118 85 118 H13 C10.239 118 8 115.761 8 113 V11 C8 8.239 10.239 6 13 6 Z"
        fill="url(#mekuri-doc-body)"
      />

      {/* Crisp paper edge border (highlighted when selected) */}
      <path
        d="M13 6.75 H65.65 L89.25 30.35 V113 C89.25 115.347 87.347 117.25 85 117.25 H13 C10.653 117.25 8.75 115.347 8.75 113 V11 C8.75 8.653 10.653 6.75 13 6.75 Z"
        stroke={selected ? '#A3C9A8' : 'rgba(255,255,255,0.75)'}
        strokeWidth={selected ? '2.5' : '1.2'}
      />

      {/* Distinct darker solid shadow tucked cleanly under the dog-ear fold */}
      <path
        d="M66 26.5 C66 28.433 67.567 30 69.5 30 H90 V34.5 H69.5 C67.3 34.5 66 33 66 30.8 V26.5 Z"
        fill="rgba(18,18,20,0.18)"
      />

      {/* Lighter folded top-right dog-ear corner (r=3.5 inner corner, clear contrast against shadow) */}
      <path
        d="M66 6 V26.5 C66 28.433 67.567 30 69.5 30 H90 L66 6 Z"
        fill="url(#mekuri-doc-fold)"
      />

      {/* Crisp horizontal document lines (subtle corner radius matching sheet) */}
      <rect x="20" y="38" width="34" height="5" rx="1.6" fill="#9A9AA6" />
      <rect x="20" y="51" width="58" height="3.2" rx="1.2" fill="#C6C6D0" />
      <rect x="20" y="60" width="52" height="3.2" rx="1.2" fill="#CFCFD9" />
      <rect x="20" y="69" width="58" height="3.2" rx="1.2" fill="#CFCFD9" />
      <rect x="20" y="78" width="46" height="3.2" rx="1.2" fill="#CFCFD9" />
      <rect x="20" y="87" width="54" height="3.2" rx="1.2" fill="#D6D6DF" />

      {/* Session progress strip tucked cleanly along the bottom of the paper */}
      {hasSession && (
        <>
          <rect x="20" y="102" width="58" height="4" rx="1.5" fill="#D4D4DD" />
          <rect
            x="20"
            y="102"
            width={Math.max(8, Math.round((58 * progressPercent) / 100))}
            height="4"
            rx="1.5"
            fill="#4D8B5B"
          />
        </>
      )}
    </svg>
  );
}

interface DeckFileItemProps {
  deck: Deck;
  layout: 'grid' | 'list';
  showCategory?: boolean;
  session?: SavedSession;
  menuOpen: boolean;
  selectMode: boolean;
  selected: boolean;
  onToggleSelect: (deckId: string) => void;
  onToggleMenu: (deckId: string) => void;
  onCloseMenu: () => void;
  onStudy: (deck: Deck) => void;
  onStartRepetitive: (deck: Deck) => void;
  onExport: (deck: Deck) => void;
  onDelete: (deck: Deck) => void;
  onEdit: (deck: Deck) => void;
}

export const DeckFileItem = memo(function DeckFileItem({
  deck,
  layout,
  showCategory = false,
  session,
  menuOpen,
  selectMode,
  selected,
  onToggleSelect,
  onToggleMenu,
  onCloseMenu,
  onStudy,
  onStartRepetitive,
  onExport,
  onDelete,
  onEdit,
}: DeckFileItemProps) {
  const sessionTotal = session?.cardOrder.length ?? 0;
  const hasSession = sessionTotal > 0;
  const sessionCurrent = hasSession ? Math.min((session?.studyIndex ?? 0) + 1, sessionTotal) : 0;
  const isSubsetSession = hasSession && sessionTotal < deck.cards.length;
  const progressPercent = hasSession ? Math.round((sessionCurrent / sessionTotal) * 100) : 0;

  const handleActivate = () => {
    if (selectMode) onToggleSelect(deck.id);
    else onStudy(deck);
  };

  const renderMenuDropdown = (posClass: string) =>
    menuOpen && (
      <div
        data-folder-menu
        className={`absolute ${posClass} z-40 w-44 overflow-hidden rounded-xl border border-white/10 bg-[#222327]/95 p-1 shadow-2xl backdrop-blur-xl`}
      >
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onStartRepetitive(deck);
            onCloseMenu();
          }}
          className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs text-[#E2E2E6] hover:bg-white/[.08]"
        >
          <Repeat size={13} className="text-[#9EC5E5]" /> Start repetitive
        </button>
        <div className="my-1 border-t border-white/[.07]" />
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onEdit(deck);
            onCloseMenu();
          }}
          className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs text-[#D5D5D8] hover:bg-white/[.08]"
        >
          <Pencil size={13} /> Edit deck
        </button>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onExport(deck);
            onCloseMenu();
          }}
          className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs text-[#D5D5D8] hover:bg-white/[.08]"
        >
          <Download size={13} /> Export JSON
        </button>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onDelete(deck);
            onCloseMenu();
          }}
          className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs text-[#E8A69E] hover:bg-white/[.08]"
        >
          <Trash2 size={13} /> Delete deck
        </button>
      </div>
    );

  if (layout === 'list') {
    return (
      <div className={`${menuOpen ? 'z-30' : 'list-row'} relative select-none`}>
        <div
          onClick={handleActivate}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              handleActivate();
            }
          }}
          className={`flex cursor-pointer items-center gap-3 px-3.5 py-2.5 sm:px-4 transition outline-none ${
            selectMode && selected ? 'bg-white/[0.08]' : 'hover:bg-white/[0.03] active:bg-white/[0.05]'
          }`}
        >
          {selectMode && (
            <span
              aria-hidden
              className={`grid h-5 w-5 shrink-0 place-items-center rounded-full border transition ${
                selected
                  ? 'border-[#F3F3F3] bg-[#F3F3F3] text-[#121214]'
                  : 'border-white/25 bg-black/25 text-transparent'
              }`}
            >
              <Check size={12} strokeWidth={3} />
            </span>
          )}

          <DeckFileIcon size="sm" hasSession={hasSession} progressPercent={progressPercent} />

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <h3 className="truncate text-sm font-medium text-[#F3F3F3]">{deck.title}</h3>
              {showCategory && deck.category && (
                <span className="shrink-0 rounded-md bg-white/[0.06] px-1.5 py-0.5 text-[10px] text-[#8E8E93]">
                  {deck.category}
                </span>
              )}
            </div>
            <div className="mt-0.5 flex items-center gap-2.5">
              <span className="text-xs tabular-nums text-[#8E8E93]">
                {hasSession
                  ? `${sessionCurrent} / ${sessionTotal}${isSubsetSession ? ' · review' : ''}`
                  : `${deck.cards.length} cards`}
              </span>
              {hasSession && (
                <div className="h-[2px] w-16 overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full rounded-full bg-[#A3C9A8]"
                    style={{ width: `${progressPercent}%` }}
                  />
                </div>
              )}
            </div>
          </div>

          {!selectMode && (
            <button
              type="button"
              data-folder-menu
              aria-label={`Options for ${deck.title}`}
              onClick={(e) => {
                e.stopPropagation();
                onToggleMenu(deck.id);
              }}
              className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-[#8E8E93] transition hover:bg-white/[0.08] hover:text-white"
            >
              <MoreVertical size={15} />
            </button>
          )}
        </div>
        {renderMenuDropdown('right-2 top-11')}
      </div>
    );
  }

  /* Grid Explorer Icon Layout — bare floating Windows-style paper icon, zero hover box, menu anchored tightly on paper */
  return (
    <div className={`${menuOpen ? 'z-30' : 'folder-item'} relative select-none`}>
      <div
        onClick={handleActivate}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            handleActivate();
          }
        }}
        className="group flex cursor-pointer flex-col items-center py-2 text-center outline-none active:scale-[0.97] transition-transform duration-150"
      >
        {/* Paper Icon Wrapper — keeps three-dot / check anchored right on the paper edge */}
        <div className="relative inline-block transition-transform duration-200 ease-out group-hover:-translate-y-1">
          <DeckFileIcon
            size="lg"
            hasSession={hasSession}
            progressPercent={progressPercent}
            selected={selectMode && selected}
          />

          {selectMode ? (
            <span
              aria-hidden
              className={`absolute left-3 top-3 grid h-5 w-5 place-items-center rounded-full border transition ${
                selected
                  ? 'border-[#4D8B5B] bg-[#4D8B5B] text-white'
                  : 'border-[#121214]/25 bg-white/80 text-transparent'
              }`}
            >
              <Check size={12} strokeWidth={3} />
            </span>
          ) : (
            <button
              type="button"
              data-folder-menu
              aria-label={`Options for ${deck.title}`}
              onClick={(e) => {
                e.stopPropagation();
                onToggleMenu(deck.id);
              }}
              className="absolute left-2.5 top-2.5 grid h-6 w-6 place-items-center rounded-md text-[#5C5C66] opacity-75 transition hover:bg-black/10 hover:text-[#121214] sm:opacity-0 sm:group-hover:opacity-100 sm:focus:opacity-100"
            >
              <MoreVertical size={13} />
            </button>
          )}

          {renderMenuDropdown('left-2 top-9')}
        </div>

        {/* Centered Filename & Compact Meta Below Paper */}
        <div className="mt-2 w-full max-w-[120px] min-w-0 px-1">
          <h3 className="line-clamp-2 text-xs sm:text-sm font-medium leading-snug text-[#F3F3F3]">
            {deck.title}
          </h3>
          <p className="mt-0.5 truncate text-[11px] sm:text-xs tabular-nums text-[#8E8E93]">
            {hasSession
              ? `${sessionCurrent} / ${sessionTotal}${isSubsetSession ? ' · review' : ''}`
              : `${deck.cards.length} cards`}
          </p>
          {showCategory && deck.category && (
            <p className="mt-0.5 truncate text-[10px] text-[#6E6E75]">{deck.category}</p>
          )}
        </div>
      </div>
    </div>
  );
});
