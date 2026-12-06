import { memo } from 'react';
import { Check, Download, MoreVertical, Pencil, Trash2 } from 'lucide-react';
import type { Deck, SavedSession } from './types';

// Refined folder theme tokens:
// backShell: solid structural back shell with top tab
// frontFlap: translucent gradient allowing the extended white paper to glow softly through
// glow: soft ambient backlight
export const folderThemes: Record<
  string,
  {
    backShell: string;
    tab: string;
    frontFlap: string;
    glow: string;
    pillBorder: string;
  }
> = {
  sage: {
    backShell: 'bg-[#213527]',
    tab: 'bg-[#294231]',
    frontFlap: 'bg-gradient-to-b from-[#395B43] via-[#2A4332] to-[#1D3023]',
    glow: 'rgba(163, 201, 168, 0.22)',
    pillBorder: 'border-[#A3C9A8]/30',
  },
  ice: {
    backShell: 'bg-[#1E2E42]',
    tab: 'bg-[#263A53]',
    frontFlap: 'bg-gradient-to-b from-[#35547B] via-[#243C5A] to-[#18283D]',
    glow: 'rgba(158, 197, 229, 0.22)',
    pillBorder: 'border-[#9EC5E5]/30',
  },
  peach: {
    backShell: 'bg-[#3A261F]',
    tab: 'bg-[#483027]',
    frontFlap: 'bg-gradient-to-b from-[#664337] via-[#4B3027] to-[#321F19]',
    glow: 'rgba(232, 180, 154, 0.22)',
    pillBorder: 'border-[#E8B49A]/30',
  },
  lavender: {
    backShell: 'bg-[#2E2445]',
    tab: 'bg-[#3A2E57]',
    frontFlap: 'bg-gradient-to-b from-[#53437D] via-[#3C305C] to-[#271E3D]',
    glow: 'rgba(190, 179, 229, 0.22)',
    pillBorder: 'border-[#BEB3E5]/30',
  },
  sand: {
    backShell: 'bg-[#373020]',
    tab: 'bg-[#463D29]',
    frontFlap: 'bg-gradient-to-b from-[#62563A] via-[#483F2B] to-[#302A1C]',
    glow: 'rgba(223, 207, 166, 0.22)',
    pillBorder: 'border-[#DFCFA6]/30',
  },
  amber: {
    backShell: 'bg-[#3D3010]',
    tab: 'bg-[#4E3D14]',
    frontFlap: 'bg-gradient-to-b from-[#6E571E] via-[#514015] to-[#362A0D]',
    glow: 'rgba(229, 198, 135, 0.22)',
    pillBorder: 'border-[#E5C687]/30',
  },
  slate: {
    backShell: 'bg-[#1E2635]',
    tab: 'bg-[#283144]',
    frontFlap: 'bg-gradient-to-b from-[#364762] via-[#263348] to-[#192231]',
    glow: 'rgba(148, 163, 184, 0.22)',
    pillBorder: 'border-[#94A3B8]/30',
  },
  rose: {
    backShell: 'bg-[#3A1F27]',
    tab: 'bg-[#4A2733]',
    frontFlap: 'bg-gradient-to-b from-[#663747] via-[#4B2834] to-[#321C23]',
    glow: 'rgba(226, 154, 154, 0.22)',
    pillBorder: 'border-[#E29A9A]/30',
  },
};

interface GlassFolderProps {
  deck: Deck;
  index: number;
  session?: SavedSession;
  menuOpen: boolean;
  selectMode?: boolean;
  selected?: boolean;
  onToggleSelect?: (deckId: string) => void;
  onToggleMenu: (deckId: string) => void;
  onCloseMenu: () => void;
  onStudy: (deck: Deck) => void;
  onExport: (deck: Deck) => void;
  onDelete: (deck: Deck) => void;
  onEdit: (deck: Deck) => void;
}

export const GlassFolder = memo(function GlassFolder({
  deck,
  index,
  session,
  menuOpen,
  selectMode = false,
  selected = false,
  onToggleSelect,
  onToggleMenu,
  onCloseMenu,
  onStudy,
  onExport,
  onDelete,
  onEdit,
}: GlassFolderProps) {
  const theme = folderThemes[deck.accent] ?? folderThemes.ice;

  const sessionTotal = session?.cardOrder.length ?? 0;
  const hasSession = sessionTotal > 0;
  const sessionCurrent = hasSession ? Math.min((session?.studyIndex ?? 0) + 1, sessionTotal) : 0;
  const isSubsetSession = hasSession && sessionTotal < deck.cards.length;
  const progressPercent = hasSession ? Math.round((sessionCurrent / sessionTotal) * 100) : 0;

  return (
    <div
      className={`${menuOpen ? 'z-30' : 'folder-item'} group relative select-none ${index < 10 ? 'animate-rise' : ''}`}
      style={index < 10 ? { animationDelay: `${index * 25}ms` } : undefined}
    >
      {/* Interactive Folder Shape */}
      <div
        onClick={() => {
          if (selectMode) onToggleSelect?.(deck.id);
          else onStudy(deck);
        }}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            if (selectMode) onToggleSelect?.(deck.id);
            else onStudy(deck);
          }
        }}
        className="relative block w-full aspect-[1.22/1] cursor-pointer outline-none transition-transform duration-200 ease-out group-hover:-translate-y-1 active:scale-[0.98]"
      >
        {/* 1. Back Folder Shell with Top-Left Tab */}
        <div className="relative h-full w-full">
          {/* Top-Left Tab contour */}
          <div
            className={`absolute left-0 top-0 h-[22%] w-[44%] rounded-t-2xl ${theme.tab} transition-colors`}
          />

          {/* Back Body Shell */}
          <div
            className={`absolute inset-x-0 bottom-0 top-[12%] rounded-b-2xl rounded-tr-2xl rounded-tl-[6px] ${theme.backShell} shadow-md overflow-hidden`}
          >
            {/* 2. Crisp Off-White Card peeking out behind the front flap */}
            <div className="absolute inset-x-3.5 top-1.5 h-[40%] rounded-xl bg-[#F3F3F3]/90 transition-transform duration-200 group-hover:-translate-y-1" />
          </div>

          {/* 3. Frosted-look Front Flap (pure CSS gradients + soft diffused sheen — zero backdrop-filter GPU cost) */}
          <div
            className={`absolute inset-x-0 bottom-0 top-[26%] flex flex-col justify-between overflow-hidden rounded-2xl ${theme.frontFlap} p-4 sm:p-5 border-t border-white/25 border-x border-white/10 border-b border-white/10 shadow-[inset_0_1px_1px_rgba(255,255,255,0.28),0_8px_20px_rgba(0,0,0,0.42)] transition ${
              selectMode && selected ? 'ring-2 ring-[#F3F3F3]/85 ring-offset-2 ring-offset-[#121214]' : ''
            }`}
          >
            {/* Soft diffused paper-glow sheen mimicking frosted glass without GPU blur */}
            <div
              className="pointer-events-none absolute inset-0"
              style={{
                background:
                  'radial-gradient(ellipse 85% 65% at 50% -10%, rgba(255,255,255,0.24), rgba(255,255,255,0.06) 45%, transparent 72%)',
              }}
            />
            {/* Crisp top specular highlight rim */}
            <div className="absolute inset-x-3 top-0 h-[1px] bg-gradient-to-r from-transparent via-white/55 to-transparent pointer-events-none" />

            {/* Top Row: Title + Card count & Minimalist Menu Button */}
            <div className="relative z-10 flex items-start justify-between gap-2">
              <div className="min-w-0 flex-1 pr-1">
                <h3 className="truncate text-base font-semibold tracking-tight text-[#F3F3F3] sm:text-lg">
                  {deck.title}
                </h3>
                <p className="mt-0.5 text-xs tabular-nums text-[#F3F3F3]/75">
                  {hasSession
                    ? `${sessionCurrent} / ${sessionTotal}${isSubsetSession ? ' · review' : ''}`
                    : `${deck.cards.length} cards`}
                </p>
              </div>

              {/* Minimalist circular three-dot menu button OR selection checkbox in select mode */}
              {selectMode ? (
                <span
                  aria-hidden
                  className={`grid h-6 w-6 shrink-0 place-items-center rounded-full border transition ${
                    selected
                      ? 'border-[#F3F3F3] bg-[#F3F3F3] text-[#121214]'
                      : 'border-white/30 bg-black/25 text-transparent'
                  }`}
                >
                  <Check size={13} strokeWidth={3} />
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
                  className="grid h-7 w-7 shrink-0 place-items-center rounded-full border border-white/15 bg-black/25 text-[#F3F3F3]/85 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] transition hover:bg-black/40 hover:text-white"
                >
                  <MoreVertical size={14} />
                </button>
              )}
            </div>

            {/* Bottom Row: Micro-caption + minimalist 2px session progress bar */}
            <div className="relative z-10 pt-2">
              <span className="text-[11px] font-medium text-[#F3F3F3]/60 truncate block">
                {deck.category || 'General'}
              </span>
              {hasSession && (
                <div className="mt-1.5 h-[2px] w-full overflow-hidden rounded-full bg-white/15">
                  <div
                    className="h-full rounded-full bg-[#F3F3F3]/80"
                    style={{ width: `${progressPercent}%` }}
                  />
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Floating Options Dropdown Menu */}
      {menuOpen && (
        <div
          data-folder-menu
          className="absolute right-2 top-14 z-40 w-38 overflow-hidden rounded-xl border border-white/10 bg-[#222327]/95 p-1 shadow-2xl backdrop-blur-xl"
        >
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
      )}
    </div>
  );
});
