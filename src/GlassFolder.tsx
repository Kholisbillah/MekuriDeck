import { useState } from 'react';
import { Download, MoreVertical, Pencil, Trash2 } from 'lucide-react';
import type { Deck } from './types';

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
    frontFlap: 'bg-gradient-to-b from-[#34533D]/65 via-[#2A4332]/75 to-[#1F3325]/85',
    glow: 'rgba(163, 201, 168, 0.22)',
    pillBorder: 'border-[#A3C9A8]/30',
  },
  ice: {
    backShell: 'bg-[#1E2E42]',
    tab: 'bg-[#263A53]',
    frontFlap: 'bg-gradient-to-b from-[#2E4A6E]/65 via-[#233B58]/75 to-[#192A40]/85',
    glow: 'rgba(158, 197, 229, 0.22)',
    pillBorder: 'border-[#9EC5E5]/30',
  },
  peach: {
    backShell: 'bg-[#3A261F]',
    tab: 'bg-[#483027]',
    frontFlap: 'bg-gradient-to-b from-[#5C3B30]/65 via-[#4A2F26]/75 to-[#33201A]/85',
    glow: 'rgba(232, 180, 154, 0.22)',
    pillBorder: 'border-[#E8B49A]/30',
  },
  lavender: {
    backShell: 'bg-[#2E2445]',
    tab: 'bg-[#3A2E57]',
    frontFlap: 'bg-gradient-to-b from-[#4A3B70]/65 via-[#3B2F5A]/75 to-[#281F3E]/85',
    glow: 'rgba(190, 179, 229, 0.22)',
    pillBorder: 'border-[#BEB3E5]/30',
  },
  sand: {
    backShell: 'bg-[#373020]',
    tab: 'bg-[#463D29]',
    frontFlap: 'bg-gradient-to-b from-[#584D34]/65 via-[#473E2A]/75 to-[#322B1D]/85',
    glow: 'rgba(223, 207, 166, 0.22)',
    pillBorder: 'border-[#DFCFA6]/30',
  },
  amber: {
    backShell: 'bg-[#3D3010]',
    tab: 'bg-[#4E3D14]',
    frontFlap: 'bg-gradient-to-b from-[#634E1A]/65 via-[#503F14]/75 to-[#382C0D]/85',
    glow: 'rgba(229, 198, 135, 0.22)',
    pillBorder: 'border-[#E5C687]/30',
  },
  slate: {
    backShell: 'bg-[#1E2635]',
    tab: 'bg-[#283144]',
    frontFlap: 'bg-gradient-to-b from-[#2F3E56]/65 via-[#253246]/75 to-[#1A2333]/85',
    glow: 'rgba(148, 163, 184, 0.22)',
    pillBorder: 'border-[#94A3B8]/30',
  },
  rose: {
    backShell: 'bg-[#3A1F27]',
    tab: 'bg-[#4A2733]',
    frontFlap: 'bg-gradient-to-b from-[#5C3140]/65 via-[#4A2733]/75 to-[#331D24]/85',
    glow: 'rgba(226, 154, 154, 0.22)',
    pillBorder: 'border-[#E29A9A]/30',
  },
};

interface GlassFolderProps {
  deck: Deck;
  index: number;
  onStudy: () => void;
  onExport: () => void;
  onDelete: () => void;
  onEdit: () => void;
}

export function GlassFolder({ deck, index, onStudy, onExport, onDelete, onEdit }: GlassFolderProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const theme = folderThemes[deck.accent] ?? folderThemes.ice;

  return (
    <div
      className="group relative select-none animate-rise"
      style={{ animationDelay: `${index * 40}ms` }}
    >
      {/* Interactive Folder Shape */}
      <div
        onClick={onStudy}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onStudy();
          }
        }}
        className="relative block w-full aspect-[1.22/1] cursor-pointer outline-none transition-transform duration-200 ease-out group-hover:-translate-y-1 active:scale-[0.98]"
      >
        {/* Soft Ambient Backlight Glow behind silhouette */}
        <div
          className="pointer-events-none absolute -inset-2 rounded-3xl opacity-25 blur-xl transition-opacity duration-300 group-hover:opacity-45"
          style={{ backgroundColor: theme.glow }}
        />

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
            {/* 2. Crisp Off-White Card extending ~75% deep into the folder behind the frosted flap */}
            <div className="absolute inset-x-3.5 top-1.5 h-[75%] rounded-xl bg-[#F3F3F3]/90 shadow-sm transition-transform duration-200 group-hover:-translate-y-1" />
          </div>

          {/* 3. Translucent Frosted Front Flap (Card silhouette diffuses softly through) */}
          <div
            className={`absolute inset-x-0 bottom-0 top-[26%] flex flex-col justify-between rounded-2xl ${theme.frontFlap} p-4 sm:p-5 backdrop-blur-md border-t border-white/25 border-x border-white/10 border-b border-white/10 shadow-[inset_0_1px_1px_rgba(255,255,255,0.25),0_8px_24px_rgba(0,0,0,0.45)]`}
          >
            {/* Crisp top specular highlight rim */}
            <div className="absolute inset-x-3 top-0 h-[1px] bg-gradient-to-r from-transparent via-white/50 to-transparent pointer-events-none" />

            {/* Top Row: Title + Card count & Minimalist Menu Button */}
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0 flex-1 pr-1">
                <h3 className="truncate text-base font-semibold tracking-tight text-[#F3F3F3] sm:text-lg drop-shadow-sm">
                  {deck.title}
                </h3>
                <p className="mt-0.5 text-xs tabular-nums text-[#F3F3F3]/75 drop-shadow-sm">
                  {deck.cards.length} cards
                </p>
              </div>

              {/* Minimalist circular three-dot menu button with frosted glass bevel */}
              <button
                type="button"
                aria-label={`Options for ${deck.title}`}
                onClick={(e) => {
                  e.stopPropagation();
                  setMenuOpen((open) => !open);
                }}
                className="grid h-7 w-7 shrink-0 place-items-center rounded-full border border-white/15 bg-black/20 text-[#F3F3F3]/85 backdrop-blur-md shadow-[inset_0_1px_0_rgba(255,255,255,0.15)] transition hover:bg-black/40 hover:text-white"
              >
                <MoreVertical size={14} />
              </button>
            </div>

            {/* Bottom Row: Micro-caption */}
            <div className="pt-2">
              <span className="text-[11px] font-medium text-[#F3F3F3]/60 truncate block drop-shadow-sm">
                {deck.category || 'General'}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Floating Options Dropdown Menu */}
      {menuOpen && (
        <>
          <div
            className="fixed inset-0 z-30"
            onClick={(e) => {
              e.stopPropagation();
              setMenuOpen(false);
            }}
          />
          <div className="absolute right-2 top-14 z-40 w-38 overflow-hidden rounded-xl border border-white/10 bg-[#222327]/95 p-1 shadow-2xl backdrop-blur-xl">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onEdit();
                setMenuOpen(false);
              }}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs text-[#D5D5D8] hover:bg-white/[.08]"
            >
              <Pencil size={13} /> Edit deck
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onExport();
                setMenuOpen(false);
              }}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs text-[#D5D5D8] hover:bg-white/[.08]"
            >
              <Download size={13} /> Export JSON
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onDelete();
                setMenuOpen(false);
              }}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs text-[#E8A69E] hover:bg-white/[.08]"
            >
              <Trash2 size={13} /> Delete deck
            </button>
          </div>
        </>
      )}
    </div>
  );
}
