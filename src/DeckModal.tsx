import {
  useEffect,
  useRef,
  useState,
  useMemo,
  type ChangeEvent,
  type FormEvent,
} from 'react';
import {
  Check,
  Clipboard,
  FileJson,
  Plus,
  Upload,
  X,
} from 'lucide-react';
import { aiPrompt, folderThemes } from './data';
import type { Accent, Deck, Flashcard } from './types';

const ACCENT_SWATCHES: { accent: Accent; hex: string; label: string }[] = [
  { accent: 'sage', hex: '#A3C9A8', label: 'Sage' },
  { accent: 'ice', hex: '#9EC5E5', label: 'Ice' },
  { accent: 'peach', hex: '#E8B49A', label: 'Peach' },
  { accent: 'lavender', hex: '#BEB3E5', label: 'Lavender' },
  { accent: 'sand', hex: '#DFCFA6', label: 'Sand' },
  { accent: 'amber', hex: '#E5C687', label: 'Amber' },
  { accent: 'slate', hex: '#94A3B8', label: 'Slate' },
  { accent: 'rose', hex: '#E29A9A', label: 'Rose' },
];

function parseBulkText(raw: string): Flashcard[] {
  return raw
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const match = line.match(/^(.+?)\s*[-–—:]\s*(.+)$/);
      if (!match) return null;
      const front = match[1].trim();
      const back = match[2].trim();
      return front && back ? { front, back } : null;
    })
    .filter((c): c is Flashcard => c !== null);
}

function cardsToBulkText(cards: Flashcard[]): string {
  return cards
    .filter((c) => c.front.trim() || c.back.trim())
    .map((c) => `${c.front.trim()} - ${c.back.trim()}`)
    .join('\n');
}

function MiniFolder({
  title,
  accent,
  cardCount,
}: {
  title: string;
  accent: Accent;
  cardCount: number;
}) {
  const theme = folderThemes[accent] ?? folderThemes.ice;
  return (
    <div className="relative mx-auto h-[116px] aspect-[1.22/1] select-none" aria-hidden>
      <div
        className="pointer-events-none absolute -inset-2 rounded-2xl opacity-30 blur-lg"
        style={{ backgroundColor: theme.glow }}
      />
      <div className="relative h-full w-full">
        <div className={`absolute left-0 top-0 h-[22%] w-[44%] rounded-t-xl ${theme.tab}`} />
        <div
          className={`absolute inset-x-0 bottom-0 top-[12%] rounded-b-xl rounded-tr-xl rounded-tl-[4px] ${theme.backShell} overflow-hidden`}
        >
          <div className="absolute inset-x-2.5 top-1 h-[72%] rounded-lg bg-[#F3F3F3]/90" />
        </div>
        <div
          className={`absolute inset-x-0 bottom-0 top-[26%] flex flex-col justify-between rounded-xl ${theme.frontFlap} px-3 py-2 backdrop-blur-md border-t border-white/25 border-x border-white/10 border-b border-white/10`}
        >
          <div className="absolute inset-x-2 top-0 h-px bg-gradient-to-r from-transparent via-white/50 to-transparent pointer-events-none" />
          <p className="truncate text-[11px] font-semibold text-[#F3F3F3] drop-shadow-sm leading-tight">
            {title || 'Deck title'}
          </p>
          <p className="text-[10px] tabular-nums text-[#F3F3F3]/70">
            {cardCount} card{cardCount === 1 ? '' : 's'}
          </p>
        </div>
      </div>
    </div>
  );
}

function ModalShell({
  children,
  onClose,
}: {
  children: React.ReactNode | ((handleClose: () => void) => React.ReactNode);
  onClose: () => void;
}) {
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
        className={`glass flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-3xl bg-[#18191C] shadow-2xl transition-[opacity,transform] duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
          visible ? 'opacity-100 scale-100 translate-y-0' : 'opacity-0 scale-95 translate-y-3'
        }`}
      >
        {typeof children === 'function' ? children(handleClose) : children}
      </div>
    </div>
  );
}

export interface DeckModalProps {
  mode: 'new' | 'edit' | 'import';
  deck?: Deck;
  defaultCategory?: string;
  existingCategories: string[];
  importText: string;
  importError: string;
  copiedPrompt: boolean;
  onTextChange: (text: string) => void;
  onSubmitImport: (e: FormEvent<HTMLFormElement>) => void;
  onFile: (e: ChangeEvent<HTMLInputElement>) => void;
  onCopyPrompt: () => void;
  onSaveDeck: (deck: Omit<Deck, 'id'> & { id?: string }) => void;
  onClose: () => void;
}

export function DeckModal({
  mode,
  deck,
  defaultCategory,
  existingCategories,
  importText,
  importError,
  copiedPrompt,
  onTextChange,
  onSubmitImport,
  onFile,
  onCopyPrompt,
  onSaveDeck,
  onClose,
}: DeckModalProps) {
  const defaultTab = mode === 'import' ? 'import' : 'create';
  const [tab, setTab] = useState<'create' | 'import'>(defaultTab);
  const [entryMode, setEntryMode] = useState<'rows' | 'bulk'>('rows');

  const [title, setTitle] = useState(deck?.title ?? '');
  const [category, setCategory] = useState(deck?.category ?? defaultCategory ?? '');
  const [accent, setAccent] = useState<Accent>(deck?.accent ?? 'sage');
  const [cards, setCards] = useState<Flashcard[]>(
    deck?.cards.length ? deck.cards : [{ front: '', back: '' }],
  );
  const [bulkText, setBulkText] = useState(() =>
    deck?.cards.length ? cardsToBulkText(deck.cards) : '',
  );

  const categoryChips = existingCategories.filter((c) => c !== 'All');
  const fileInput = useRef<HTMLInputElement>(null);

  const parsedBulkCards = useMemo(() => parseBulkText(bulkText), [bulkText]);
  const activeCards = useMemo(
    () =>
      entryMode === 'bulk'
        ? parsedBulkCards
        : cards.filter((c) => c.front.trim() && c.back.trim()),
    [entryMode, parsedBulkCards, cards],
  );

  const canSave = title.trim().length > 0 && activeCards.length > 0;

  const switchEntryMode = (next: 'rows' | 'bulk') => {
    if (next === entryMode) return;
    if (next === 'bulk') {
      setBulkText(cardsToBulkText(cards));
    } else {
      const parsed = parseBulkText(bulkText);
      setCards(parsed.length ? parsed : [{ front: '', back: '' }]);
    }
    setEntryMode(next);
  };

  const addRow = () => setCards((prev) => [...prev, { front: '', back: '' }]);

  const updateCard = (index: number, field: 'front' | 'back', value: string) => {
    setCards((prev) => prev.map((c, i) => (i === index ? { ...c, [field]: value } : c)));
  };

  const removeCard = (index: number) => {
    setCards((prev) => (prev.length > 1 ? prev.filter((_, i) => i !== index) : prev));
  };

  const handleSave = () => {
    if (!canSave) return;
    onSaveDeck({
      id: deck?.id,
      title: title.trim(),
      category: category.trim() || 'General',
      accent,
      sticker: deck?.sticker ?? 'folder',
      cards: activeCards,
    });
  };

  const isEdit = mode === 'edit';
  const modalTitle = isEdit ? 'Edit deck' : 'New deck';

  return (
    <ModalShell onClose={onClose}>
      {(handleClose) => (
        <>
          {/* Header */}
          <div className="flex shrink-0 items-center justify-between border-b border-white/[.08] px-5 py-4">
            <h2 className="font-medium text-[#F3F3F3]">{modalTitle}</h2>
            <button
              onClick={handleClose}
          aria-label="Close"
          className="grid h-9 w-9 place-items-center rounded-lg text-[#8E8E93] transition hover:bg-white/[.08] hover:text-white"
        >
          <X size={17} />
        </button>
      </div>

      {/* Top Segmented Control */}
      {!isEdit && (
        <div className="mx-5 mt-4 flex shrink-0 gap-1 rounded-xl border border-white/[0.1] bg-white/[0.05] p-1">
          {(['create', 'import'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={`flex-1 rounded-lg py-2 text-xs font-medium transition ${tab === t
                ? 'bg-white/[0.12] text-[#F3F3F3]'
                : 'text-[#8E8E93] hover:text-[#D0D0D5]'
                }`}
            >
              {t === 'create' ? 'Create Deck' : 'Import JSON'}
            </button>
          ))}
        </div>
      )}

      {/* CREATE / EDIT TAB */}
      {(tab === 'create' || isEdit) && (
        <>
          <div className="flex-1 space-y-5 overflow-y-auto p-5">
            {/* Mini Folder Preview + Inline Colour Dots */}
            <div className="flex flex-col items-center gap-4">
              <MiniFolder title={title} accent={accent} cardCount={activeCards.length} />
              <div className="flex flex-wrap items-center justify-center gap-2.5">
                {ACCENT_SWATCHES.map(({ accent: a, hex, label }) => (
                  <button
                    key={a}
                    type="button"
                    aria-label={label}
                    onClick={() => setAccent(a)}
                    className={`h-5 w-5 rounded-full transition-transform hover:scale-110 active:scale-95 ${accent === a
                      ? 'ring-2 ring-[#F3F3F3] ring-offset-2 ring-offset-[#18191C]'
                      : ''
                      }`}
                    style={{ backgroundColor: hex }}
                  />
                ))}
              </div>
            </div>

            {/* Clean Metadata Inputs (No Stacked Labels) */}
            <div className="space-y-3">
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Deck title"
                className="w-full rounded-xl border border-white/[0.09] bg-white/[0.04] px-3.5 py-2.5 text-sm text-[#F3F3F3] outline-none transition placeholder:text-[#67676D] focus:border-white/25"
              />

              <div>
                <input
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  placeholder="Category"
                  className="w-full rounded-xl border border-white/[0.09] bg-white/[0.04] px-3.5 py-2.5 text-sm text-[#F3F3F3] outline-none transition placeholder:text-[#67676D] focus:border-white/25"
                />
                {categoryChips.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {categoryChips.map((chip) => (
                      <button
                        key={chip}
                        type="button"
                        onClick={() => setCategory(chip)}
                        className={`rounded-lg px-2.5 py-1 text-xs transition ${category === chip
                          ? 'bg-white/[0.15] text-[#F3F3F3]'
                          : 'bg-white/[0.05] text-[#8E8E93] hover:bg-white/[0.09] hover:text-[#D0D0D5]'
                          }`}
                      >
                        {chip}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Cards Section Header + Dual-Mode Toggle */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium tabular-nums text-[#8E8E93]">
                  Cards · {activeCards.length}
                </span>
                <div className="flex gap-1 rounded-lg border border-white/[0.08] bg-white/[0.04] p-0.5">
                  {(['rows', 'bulk'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => switchEntryMode(m)}
                      className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition ${entryMode === m
                        ? 'bg-white/[0.12] text-[#F3F3F3]'
                        : 'text-[#8E8E93] hover:text-[#D0D0D5]'
                        }`}
                    >
                      {m === 'rows' ? 'Rows' : 'Bulk Text'}
                    </button>
                  ))}
                </div>
              </div>

              {entryMode === 'bulk' ? (
                <textarea
                  value={bulkText}
                  onChange={(e) => setBulkText(e.target.value)}
                  placeholder={'間に合う - sempat / tepat waktu\n予約 - reservasi\n変更 - perubahan'}
                  rows={6}
                  className="min-h-[160px] w-full resize-y rounded-xl border border-white/[0.09] bg-white/[0.04] p-3.5 text-sm leading-relaxed text-[#F3F3F3] outline-none transition placeholder:text-[#55555A] focus:border-white/25"
                />
              ) : (
                <div className="space-y-2">
                  {cards.map((card, i) => (
                    <div
                      key={i}
                      className="grid grid-cols-[1fr_1fr_auto] items-center gap-2"
                    >
                      <input
                        value={card.front}
                        onChange={(e) => updateCard(i, 'front', e.target.value)}
                        placeholder="Front"
                        className="min-w-0 rounded-xl border border-white/[0.08] bg-white/[0.04] px-3 py-2 text-sm text-[#F3F3F3] outline-none transition placeholder:text-[#55555A] focus:border-white/25"
                      />
                      <input
                        value={card.back}
                        onChange={(e) => updateCard(i, 'back', e.target.value)}
                        placeholder="Back"
                        className="min-w-0 rounded-xl border border-white/[0.08] bg-white/[0.04] px-3 py-2 text-sm text-[#F3F3F3] outline-none transition placeholder:text-[#55555A] focus:border-white/25"
                      />
                      <button
                        type="button"
                        aria-label="Remove row"
                        onClick={() => removeCard(i)}
                        disabled={cards.length === 1}
                        className="grid h-8 w-8 place-items-center rounded-lg text-[#67676D] transition hover:bg-white/[0.08] hover:text-[#E8A69E] disabled:opacity-25"
                      >
                        <X size={14} />
                      </button>
                    </div>
                  ))}
                  <button
                    type="button"
                    onClick={addRow}
                    className="flex items-center gap-1.5 px-1 py-1.5 text-xs font-medium text-[#8E8E93] transition hover:text-[#F3F3F3]"
                  >
                    <Plus size={13} /> Add row
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Ergonomic Pinned Footer CTA */}
          <div className="shrink-0 border-t border-white/[0.08] px-5 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
            <button
              type="button"
              onClick={handleSave}
              disabled={!canSave}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/[0.16] bg-white/[0.1] py-3 text-sm font-medium text-[#F3F3F3] transition hover:bg-white/[0.15] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-35"
            >
              <Check size={16} />
              {isEdit ? 'Save changes' : 'Save deck'}
            </button>
          </div>
        </>
      )}

      {/* IMPORT JSON TAB */}
      {tab === 'import' && !isEdit && (
        <form onSubmit={onSubmitImport} className="overflow-y-auto p-5">
          <p className="text-sm leading-6 text-[#8E8E93]">
            Paste a JSON deck or load one from your device. Your deck stays on this device.
          </p>
          <div className="mt-5 rounded-2xl border border-dashed border-white/[.14] bg-white/[.025] p-4">
            <button
              type="button"
              onClick={() => fileInput.current?.click()}
              className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-white/[.1] bg-white/[.04] py-3 text-sm font-medium transition hover:bg-white/[.08]"
            >
              <Upload size={16} /> Choose .json file
            </button>
            <input
              ref={fileInput}
              type="file"
              accept="application/json,.json"
              onChange={onFile}
              className="hidden"
            />
            <p className="mt-2 text-center text-xs text-[#67676D]">or paste below</p>
          </div>
          <textarea
            value={importText}
            onChange={(e) => onTextChange(e.target.value)}
            placeholder={'{ "title": "My deck", "cards": [...] }'}
            rows={8}
            className="mt-4 w-full resize-none rounded-2xl border border-white/[.1] bg-[#121214] p-4 font-mono text-xs leading-5 text-[#D8D8DB] outline-none transition placeholder:text-[#55555A] focus:border-[#A3C9A8]/50"
          />
          {importError && <p className="mt-2 text-xs text-[#E8A69E]">{importError}</p>}
          <div className="mt-4 flex flex-col gap-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] sm:flex-row">
            <button
              type="button"
              onClick={onCopyPrompt}
              className="flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl border border-white/[.1] py-3 text-sm text-[#B8B8BD] transition hover:bg-white/[.06]"
            >
              {copiedPrompt ? (
                <Check size={15} className="text-[#A3C9A8]" />
              ) : (
                <Clipboard size={15} />
              )}
              {copiedPrompt ? 'Copied prompt' : 'Copy AI prompt'}
            </button>
            <button
              type="submit"
              className="flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl border border-white/[0.16] bg-white/[0.1] py-3 text-sm font-medium text-[#F3F3F3] transition hover:bg-white/[0.15]"
            >
              <FileJson size={15} /> Import deck
            </button>
          </div>
        </form>
      )}
        </>
      )}
    </ModalShell>
  );
}
