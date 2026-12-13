import { useEffect, useState } from 'react';
import { History, Layers, Play, RotateCcw, Trash2, X } from 'lucide-react';
import type { SessionHistoryItem } from './types';

function formatRelativeTime(timestamp: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay === 1) return 'Yesterday';
  return `${diffDay}d ago`;
}

export interface HistoryModalProps {
  items: SessionHistoryItem[];
  onResume: (item: SessionHistoryItem) => void;
  onReviewMissed: (item: SessionHistoryItem) => void;
  onRestart: (item: SessionHistoryItem) => void;
  onDelete: (id: string) => void;
  onClearAll: () => void;
  onClose: () => void;
}

export function HistoryModal({
  items,
  onResume,
  onReviewMissed,
  onRestart,
  onDelete,
  onClearAll,
  onClose,
}: HistoryModalProps) {
  const [entered, setEntered] = useState(false);
  const [isClosing, setIsClosing] = useState(false);

  useEffect(() => {
    const frame = requestAnimationFrame(() => setEntered(true));
    return () => cancelAnimationFrame(frame);
  }, []);

  const handleClose = () => {
    if (isClosing) return;
    setIsClosing(true);
    window.setTimeout(onClose, 240);
  };

  const visible = entered && !isClosing;

  return (
    <div
      className={`fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-3 backdrop-blur-sm transition-opacity duration-[220ms] ease-out sm:items-center sm:p-6 ${
        visible ? 'opacity-100' : 'opacity-0'
      }`}
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) handleClose();
      }}
    >
      <div
        className={`glass flex max-h-[85vh] w-full max-w-lg flex-col overflow-hidden rounded-3xl bg-[#18191C] shadow-2xl transition-[opacity,transform] duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
          visible ? 'opacity-100 scale-100 translate-y-0' : 'opacity-0 scale-95 translate-y-3'
        }`}
      >
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-white/[.08] px-5 py-4">
          <div className="flex items-center gap-2">
            <History size={16} className="text-[#A1A1AA]" />
            <h2 className="font-medium text-[#F3F3F3]">Session history</h2>
            {items.length > 0 && (
              <span className="text-xs tabular-nums text-[#6E6E75]">{items.length}/8</span>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            {items.length > 0 && (
              <button
                type="button"
                onClick={onClearAll}
                className="rounded-lg px-2.5 py-1.5 text-xs text-[#8E8E93] transition hover:bg-white/[.07] hover:text-[#E8A69E]"
              >
                Clear all
              </button>
            )}
            <button
              type="button"
              onClick={handleClose}
              aria-label="Close"
              className="grid h-9 w-9 place-items-center rounded-lg text-[#8E8E93] transition hover:bg-white/[.08] hover:text-white"
            >
              <X size={17} />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
          {items.length === 0 ? (
            <div className="py-12 text-center">
              <div className="mx-auto grid h-11 w-11 place-items-center rounded-2xl bg-white/[.06] text-[#8E8E93]">
                <History size={19} />
              </div>
              <p className="mt-3 text-sm font-medium text-[#F3F3F3]">No recent sessions</p>
              <p className="mt-1 text-xs text-[#8E8E93]">
                Your last 8 sessions — including combined decks and missed reviews — will appear here.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {items.map((item) => {
                const total = item.cardRefs.length;
                const currentPos = Math.min(item.studyIndex + 1, total);
                const progressPct =
                  item.status === 'completed'
                    ? 100
                    : total > 0
                      ? Math.round((currentPos / total) * 100)
                      : 0;
                const accuracy =
                  total > 0 ? Math.round((item.gotCount / total) * 100) : 0;

                return (
                  <div
                    key={item.id}
                    className="rounded-2xl border border-white/[0.08] bg-white/[0.03] p-3.5 transition hover:border-white/[0.14]"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          {item.isCombined && (
                            <Layers size={13} className="shrink-0 text-[#9EC5E5]" />
                          )}
                          <h3 className="truncate text-sm font-medium text-[#F3F3F3]">
                            {item.title}
                          </h3>
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] tabular-nums text-[#8E8E93]">
                          {item.status === 'in_progress' ? (
                            <span className="inline-flex items-center gap-1 text-[#DFCFA6]">
                              <span className="h-1.5 w-1.5 rounded-full bg-[#DFCFA6]" />
                              {currentPos} / {total}
                              {item.isSubset ? ' · review' : ''}
                            </span>
                          ) : (
                            <span className="text-[#A3C9A8]">
                              Done · {accuracy}% ({item.gotCount}/{total})
                            </span>
                          )}
                          <span className="opacity-40">·</span>
                          <span>{formatRelativeTime(item.updatedAt)}</span>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => onDelete(item.id)}
                        aria-label={`Remove ${item.title} from history`}
                        className="grid h-7 w-7 shrink-0 place-items-center rounded-lg text-[#6E6E75] transition hover:bg-white/[0.08] hover:text-[#E8A69E]"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>

                    {/* Progress bar for in-progress sessions */}
                    {item.status === 'in_progress' && (
                      <div className="mt-2.5 h-[2px] w-full overflow-hidden rounded-full bg-white/10">
                        <div
                          className="h-full rounded-full bg-[#F3F3F3]/75"
                          style={{ width: `${progressPct}%` }}
                        />
                      </div>
                    )}

                    {/* Action row */}
                    <div className="mt-3 flex items-center gap-2">
                      {item.status === 'in_progress' ? (
                        <button
                          type="button"
                          onClick={() => onResume(item)}
                          className="flex h-8 flex-1 items-center justify-center gap-1.5 rounded-xl border border-white/[0.14] bg-white/[0.09] px-3 text-xs font-medium text-[#F3F3F3] transition hover:bg-white/[0.15] active:scale-[0.98]"
                        >
                          <Play size={12} fill="currentColor" />
                          <span>Resume</span>
                        </button>
                      ) : item.missedCount > 0 ? (
                        <>
                          <button
                            type="button"
                            onClick={() => onReviewMissed(item)}
                            className="flex h-8 flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#d77f78]/30 bg-[#3a2728]/80 px-3 text-xs font-medium text-[#e6a39d] transition hover:bg-[#4a2d2e] active:scale-[0.98]"
                          >
                            <RotateCcw size={12} />
                            <span>Review {item.missedCount} missed</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onRestart(item)}
                            className="flex h-8 items-center justify-center gap-1.5 rounded-xl border border-white/[0.1] bg-white/[0.05] px-3 text-xs font-medium text-[#D5D5D8] transition hover:bg-white/[0.1] active:scale-[0.98]"
                          >
                            <Play size={11} />
                            <span>Again</span>
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onRestart(item)}
                          className="flex h-8 flex-1 items-center justify-center gap-1.5 rounded-xl border border-white/[0.12] bg-white/[0.06] px-3 text-xs font-medium text-[#D5D5D8] transition hover:bg-white/[0.12] active:scale-[0.98]"
                        >
                          <RotateCcw size={12} />
                          <span>Practice again</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
