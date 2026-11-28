import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ChevronRight, Flame, Layers3, RotateCcw } from 'lucide-react';
import { folderThemes } from './GlassFolder';
import type { StreakState } from './streak';
import type { Deck, StudyCard } from './types';

export type Summary = {
  deck: Deck;
  got: number;
  missed: number;
  sessionCards: StudyCard[];
  missedCards: StudyCard[];
  sessionSeconds: number;
};

interface SummaryViewProps {
  summary: Summary;
  streak: StreakState;
  onBack: () => void;
  onRestartAll: () => void;
  onRestartSame: () => void;
  onRestartMissed: () => void;
}

function formatDuration(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return mins > 0 ? `${mins}m ${secs}s` : `${secs}s`;
}

export function SummaryView({
  summary,
  streak,
  onBack,
  onRestartAll,
  onRestartSame,
  onRestartMissed,
}: SummaryViewProps) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    const id = requestAnimationFrame(() => setMounted(true));
    return () => cancelAnimationFrame(id);
  }, []);

  const total = summary.got + summary.missed;
  const accuracy = total ? Math.round((summary.got / total) * 100) : 0;
  const gotPct = total ? (summary.got / total) * 100 : 0;
  const missedPct = total ? (summary.missed / total) * 100 : 0;
  const avgPace = total ? (summary.sessionSeconds / total).toFixed(1) : '0.0';
  const theme = folderThemes[summary.deck.accent] ?? folderThemes.ice;

  const previewCards = useMemo(() => {
    const missedIds = new Set(summary.missedCards.map((c) => c.originalIndex));
    const missed = summary.sessionCards.filter((c) => missedIds.has(c.originalIndex));
    const got = summary.sessionCards.filter((c) => !missedIds.has(c.originalIndex));
    return [
      ...missed.map((card) => ({ card, isMissed: true })),
      ...got.map((card) => ({ card, isMissed: false })),
    ].slice(0, 3);
  }, [summary.sessionCards, summary.missedCards]);

  return (
    <div className="app-grid min-h-[100dvh] px-5 pt-[calc(16px+env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))] text-[#F3F3F3]">
      <main className="mx-auto flex min-h-[calc(100dvh-16px-env(safe-area-inset-top)-max(1.5rem,env(safe-area-inset-bottom)))] max-w-md flex-col gap-10">
        {/* Top Navigation Bar */}
        <header className="flex shrink-0 items-center justify-between gap-3">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back to decks"
            className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-white/[0.12] bg-white/[0.06] text-[#D0D0D5] backdrop-blur-md transition hover:bg-white/[0.1] hover:text-white active:scale-95"
          >
            <ArrowLeft size={18} />
          </button>

          <div className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-xl border border-white/[0.12] bg-white/[0.06] px-3 text-xs font-medium tabular-nums text-[#DFCFA6] backdrop-blur-md">
            <Flame size={13} fill="currentColor" className="shrink-0" />
            <span>{streak.streak}</span>
          </div>
        </header>

        {/* Middle Group: Frosted Folder + Pulled-Out Sheet & 3-Row Recap Card */}
        <div className="flex flex-col gap-5 pt-1">
          {/* Frosted Folder + Pulled-Out Sheet */}
          <div className="relative mx-auto w-full max-w-[320px] pt-[98px]">
            <div
              className="pointer-events-none absolute inset-x-2 bottom-0 top-[98px] rounded-3xl opacity-30 blur-2xl"
              style={{ backgroundColor: theme.glow }}
            />

            <div className="relative h-[200px] w-full">
              {/* Back Layer: Top-Left Tab + Back Shell */}
              <div
                className={`absolute left-0 top-0 h-[18%] w-[44%] rounded-t-2xl ${theme.tab}`}
              />
              <div
                className={`absolute inset-x-0 bottom-0 top-[9%] rounded-b-2xl rounded-tr-2xl rounded-tl-[6px] ${theme.backShell} shadow-md`}
              />

              {/* Middle Layer: Pulled-Out Summary Paper Sheet */}
              <div
                className={`absolute inset-x-4 bottom-[24%] -top-[98px] z-10 flex flex-col justify-between rounded-2xl bg-[#F3F3F3] p-4 text-[#121214] shadow-[0_12px_32px_rgba(0,0,0,0.45)] transition-[transform,opacity] duration-700 ease-[cubic-bezier(0.32,0.72,0,1)] ${mounted ? 'translate-y-0 opacity-100' : 'translate-y-8 opacity-0'
                  }`}
              >
                <div className="space-y-2">
                  {/* Top Row: Category + Duration */}
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-[11px] font-medium uppercase tracking-wider text-[#121214]/50">
                      {summary.deck.category || 'General'}
                    </span>
                    <span className="shrink-0 text-xs font-medium tabular-nums text-[#121214]/60">
                      {formatDuration(summary.sessionSeconds)}
                    </span>
                  </div>

                  {/* Hero Score + Segmented Ratio Bar + Compact Stat Line */}
                  <div>
                    <p className="text-5xl font-bold tracking-tight tabular-nums text-[#121214]">
                      {accuracy}%
                    </p>
                    <div className="mt-2.5 flex h-2 gap-0.5 overflow-hidden rounded-full bg-[#121214]/10">
                      {summary.got > 0 && (
                        <div
                          className="h-full rounded-full bg-[#4D8B5B]"
                          style={{ width: `${gotPct}%` }}
                        />
                      )}
                      {summary.missed > 0 && (
                        <div
                          className="h-full rounded-full bg-[#D16363]"
                          style={{ width: `${missedPct}%` }}
                        />
                      )}
                    </div>
                    <p className="mt-2 text-xs font-medium tabular-nums text-[#121214]/65">
                      ✓ {summary.got} Got it · ✕ {summary.missed} Missed · {avgPace}s/card
                    </p>
                  </div>
                </div>
              </div>

              {/* Front Layer: Translucent Frosted-Glass Folder Pocket */}
              <div
                className={`absolute inset-x-0 bottom-0 top-[28%] z-20 flex flex-col justify-end rounded-2xl ${theme.frontFlap} p-4 backdrop-blur-md border-t border-white/30 border-x border-white/10 border-b border-white/10 shadow-[inset_0_1px_1px_rgba(255,255,255,0.25),0_12px_28px_rgba(0,0,0,0.5)]`}
              >
                <div className="pointer-events-none absolute inset-x-3 top-0 h-[1px] bg-gradient-to-r from-transparent via-white/50 to-transparent" />
                <h1 className="truncate text-base font-semibold tracking-tight text-[#F3F3F3] drop-shadow-sm">
                  {summary.deck.title}
                </h1>
                <p className="mt-0.5 text-xs tabular-nums text-[#F3F3F3]/75 drop-shadow-sm">
                  {summary.deck.cards.length} cards
                </p>
              </div>
            </div>
          </div>

          {/* Compact 3-Row Preview Card */}
          {previewCards.length > 0 && (
            <div className="overflow-hidden rounded-2xl border border-white/[0.08] bg-white/[0.04] divide-y divide-white/[0.06] backdrop-blur-md">
              <div className="flex items-center justify-between px-4 py-2.5 text-[11px] uppercase tracking-wider text-[#8E8E93]">
                <span>Reviewed</span>
                <span className="tabular-nums">
                  {previewCards.length} of {total}
                </span>
              </div>
              {previewCards.map(({ card, isMissed }) => (
                <div
                  key={card.originalIndex}
                  className="flex items-center justify-between gap-3 px-4 py-2.5"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span
                      className={`h-1.5 w-1.5 shrink-0 rounded-full ${isMissed ? 'bg-[#E29A9A]' : 'bg-[#A3C9A8]'
                        }`}
                    />
                    <span className="truncate text-sm font-medium text-[#F3F3F3]">
                      {card.front}
                    </span>
                  </div>
                  <span className="max-w-[48%] truncate text-xs text-[#8E8E93]">
                    {card.back}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Bottom Action Buttons */}
        <div className="mt-auto flex shrink-0 flex-col gap-2.5">
          {summary.missed > 0 ? (
            <button
              type="button"
              onClick={onRestartMissed}
              className="flex min-h-[48px] w-full items-center justify-between rounded-2xl border border-white/[0.16] bg-white/[0.09] px-5 py-3.5 text-left font-medium text-[#F3F3F3] backdrop-blur-md shadow-[inset_0_1px_0_rgba(255,255,255,0.16)] transition hover:bg-white/[0.13] active:scale-[0.98]"
            >
              <span className="text-sm tabular-nums">
                Review {summary.missed} missed card{summary.missed === 1 ? '' : 's'}
              </span>
              <ChevronRight size={17} className="text-[#8E8E93]" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onRestartAll}
              className="flex min-h-[48px] w-full items-center justify-between rounded-2xl border border-white/[0.16] bg-white/[0.09] px-5 py-3.5 text-left font-medium text-[#F3F3F3] backdrop-blur-md shadow-[inset_0_1px_0_rgba(255,255,255,0.16)] transition hover:bg-white/[0.13] active:scale-[0.98]"
            >
              <span className="text-sm">Practice again</span>
              <RotateCcw size={16} className="text-[#8E8E93]" />
            </button>
          )}

          {summary.missed > 0 ? (
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={onRestartSame}
                className="flex min-h-[48px] items-center justify-between rounded-2xl border border-white/[0.1] bg-white/[0.05] px-4 py-3.5 text-left text-sm text-[#F3F3F3]/85 backdrop-blur-md transition hover:bg-white/[0.09] active:scale-[0.98]"
              >
                <span>Same cards</span>
                <RotateCcw size={15} className="text-[#8E8E93]" />
              </button>

              <button
                type="button"
                onClick={onRestartAll}
                className="flex min-h-[48px] items-center justify-between rounded-2xl border border-white/[0.1] bg-white/[0.05] px-4 py-3.5 text-left text-sm text-[#F3F3F3]/85 backdrop-blur-md transition hover:bg-white/[0.09] active:scale-[0.98]"
              >
                <span>All cards</span>
                <Layers3 size={15} className="text-[#8E8E93]" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={onRestartSame}
              className="flex min-h-[48px] w-full items-center justify-between rounded-2xl border border-white/[0.1] bg-white/[0.05] px-4 py-3.5 text-left text-sm text-[#F3F3F3]/85 backdrop-blur-md transition hover:bg-white/[0.09] active:scale-[0.98]"
            >
              <span>Same cards</span>
              <RotateCcw size={15} className="text-[#8E8E93]" />
            </button>
          )}
        </div>
      </main>
    </div>
  );
}
