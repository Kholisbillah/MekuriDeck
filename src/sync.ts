import { accentOptions } from './data';
import type { StoredStreak } from './streak';
import type {
  Accent,
  Deck,
  Flashcard,
  RepetitiveCardPhase,
  RepetitiveCardState,
  RepetitiveRating,
  RepetitiveSet,
  SavedSession,
  SessionCardRef,
  SessionHistoryItem,
} from './types';

export const SYNC_TOMBSTONES_KEY = 'kado-sync-tombstones';
export const AUTH_HINT_KEY = 'kado-auth-hint';
export const LAST_SYNCED_KEY = 'kado-last-synced';
export const LAST_SYNC_UID_KEY = 'kado-last-sync-uid';

const MAX_HISTORY_ITEMS = 8;
const MAX_SETS = 100;
const MAX_DECKS = 300;
const MAX_CARDS_PER_DECK = 2000;
const MAX_CARD_TEXT_LEN = 4000;
const MAX_TITLE_LEN = 160;
const MAX_CATEGORY_LEN = 80;

export type SyncStatus = 'idle' | 'syncing' | 'synced' | 'offline' | 'error';

export type SyncUser = {
  uid: string;
  email: string | null;
  displayName: string | null;
  photoURL: string | null;
};

export type SyncTombstones = {
  repSets: Record<string, number>;
  decks: Record<string, number>;
};

export type SyncPayload = {
  v: 1;
  updatedAt: number;
  repetitiveSets: RepetitiveSet[];
  deletedRepSetIds: Record<string, number>;
  deltaDecks: Deck[];
  deletedDeckIds: Record<string, number>;
  sessions: Record<string, SavedSession>;
  history: SessionHistoryItem[];
  streak: StoredStreak;
};

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export function isSafeKey(key: unknown): key is string {
  return (
    typeof key === 'string' &&
    key.length > 0 &&
    key.length <= 160 &&
    !FORBIDDEN_KEYS.has(key)
  );
}

function isFinitePositive(n: unknown): n is number {
  return typeof n === 'number' && Number.isFinite(n) && n >= 0;
}

function sanitizeTombstoneRecord(raw: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  const entries = Object.entries(raw as Record<string, unknown>);
  for (let i = 0; i < Math.min(entries.length, 1000); i += 1) {
    const [key, val] = entries[i];
    if (isSafeKey(key) && isFinitePositive(val) && val > 0) {
      out[key] = val;
    }
  }
  return out;
}

const VALID_RATINGS = new Set<string>(['new', 'again', 'hard', 'good', 'easy']);
const VALID_PHASES = new Set<string>(['new', 'learning', 'review']);

function sanitizeRepetitiveSets(raw: unknown): RepetitiveSet[] {
  if (!Array.isArray(raw)) return [];
  const result: RepetitiveSet[] = [];
  for (const item of raw.slice(0, MAX_SETS)) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const rec = item as Record<string, unknown>;
    if (!isSafeKey(rec.id) || typeof rec.title !== 'string') continue;
    if (!Array.isArray(rec.deckIds)) continue;
    const deckIds = rec.deckIds.filter((id): id is string => isSafeKey(id)).slice(0, MAX_DECKS);
    if (deckIds.length === 0) continue;

    const cardStates: Record<string, RepetitiveCardState> = {};
    if (rec.cardStates && typeof rec.cardStates === 'object' && !Array.isArray(rec.cardStates)) {
      const entries = Object.entries(rec.cardStates as Record<string, unknown>);
      for (let i = 0; i < Math.min(entries.length, 20000); i += 1) {
        const [k, v] = entries[i];
        if (!isSafeKey(k) || !v || typeof v !== 'object' || Array.isArray(v)) continue;
        const cs = v as Record<string, unknown>;
        const status =
          typeof cs.status === 'string' && VALID_RATINGS.has(cs.status)
            ? (cs.status as 'new' | RepetitiveRating)
            : 'new';
        const phase =
          typeof cs.phase === 'string' && VALID_PHASES.has(cs.phase)
            ? (cs.phase as RepetitiveCardPhase)
            : undefined;
        const dueRound = isFinitePositive(cs.dueRound) ? Math.floor(cs.dueRound) : 1;
        const reps = isFinitePositive(cs.reps) ? Math.floor(cs.reps) : 0;
        const streak = isFinitePositive(cs.streak) ? Math.floor(cs.streak) : undefined;
        const interval =
          isFinitePositive(cs.interval) && cs.interval >= 1 ? Math.floor(cs.interval) : undefined;
        cardStates[k] = { status, phase, dueRound, reps, streak, interval };
      }
    }

    const batchSize = isFinitePositive(rec.batchSize)
      ? Math.min(100, Math.max(5, Math.floor(rec.batchSize)))
      : 25;
    const currentRound =
      isFinitePositive(rec.currentRound) && rec.currentRound >= 1
        ? Math.floor(rec.currentRound)
        : 1;
    const createdAt = isFinitePositive(rec.createdAt) ? rec.createdAt : Date.now();
    const updatedAt = isFinitePositive(rec.updatedAt) ? rec.updatedAt : createdAt;

    result.push({
      id: rec.id,
      title: rec.title.trim().slice(0, MAX_TITLE_LEN) || 'Repetitive Set',
      deckIds,
      batchSize,
      currentRound,
      swapped: Boolean(rec.swapped),
      cardStates,
      createdAt,
      updatedAt,
    });
  }
  return result;
}

function sanitizeDeltaDecks(raw: unknown): Deck[] {
  if (!Array.isArray(raw)) return [];
  const result: Deck[] = [];
  for (const item of raw.slice(0, MAX_DECKS)) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const rec = item as Record<string, unknown>;
    if (!isSafeKey(rec.id) || !Array.isArray(rec.cards)) continue;
    const cards: Flashcard[] = [];
    for (const c of rec.cards.slice(0, MAX_CARDS_PER_DECK)) {
      if (!c || typeof c !== 'object') continue;
      const cr = c as Record<string, unknown>;
      if (typeof cr.front === 'string' && typeof cr.back === 'string') {
        const front = cr.front.slice(0, MAX_CARD_TEXT_LEN);
        const back = cr.back.slice(0, MAX_CARD_TEXT_LEN);
        if (front.trim() && back.trim()) cards.push({ front, back });
      }
    }
    if (cards.length === 0) continue;
    const accent: Accent =
      typeof rec.accent === 'string' && accentOptions.includes(rec.accent as Accent)
        ? (rec.accent as Accent)
        : 'ice';
    result.push({
      id: rec.id,
      title:
        typeof rec.title === 'string' && rec.title.trim()
          ? rec.title.trim().slice(0, MAX_TITLE_LEN)
          : 'Imported deck',
      category:
        typeof rec.category === 'string' && rec.category.trim()
          ? rec.category.trim().slice(0, MAX_CATEGORY_LEN)
          : 'General',
      accent,
      sticker: typeof rec.sticker === 'string' ? rec.sticker.slice(0, 32) : 'folder',
      cards,
    });
  }
  return result;
}

function sanitizeSessions(raw: unknown): Record<string, SavedSession> {
  const out: Record<string, SavedSession> = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  const entries = Object.entries(raw as Record<string, unknown>);
  for (let i = 0; i < Math.min(entries.length, MAX_DECKS); i += 1) {
    const [deckId, val] = entries[i];
    if (!isSafeKey(deckId) || !val || typeof val !== 'object' || Array.isArray(val)) continue;
    const rec = val as Record<string, unknown>;
    if (!Array.isArray(rec.cardOrder)) continue;
    const cardOrder = rec.cardOrder
      .filter((n): n is number => isFinitePositive(n) && Number.isInteger(n))
      .slice(0, MAX_CARDS_PER_DECK);
    if (cardOrder.length === 0) continue;
    const answers: Record<number, 'got' | 'missed'> = {};
    if (rec.answers && typeof rec.answers === 'object' && !Array.isArray(rec.answers)) {
      for (const [ak, av] of Object.entries(rec.answers as Record<string, unknown>)) {
        const idx = Number(ak);
        if (Number.isInteger(idx) && idx >= 0 && (av === 'got' || av === 'missed')) {
          answers[idx] = av;
        }
      }
    }
    out[deckId] = {
      cardOrder,
      studyIndex: isFinitePositive(rec.studyIndex) ? Math.floor(rec.studyIndex) : 0,
      answers,
      updatedAt: isFinitePositive(rec.updatedAt) ? rec.updatedAt : 0,
    };
  }
  return out;
}

function sanitizeHistory(raw: unknown): SessionHistoryItem[] {
  if (!Array.isArray(raw)) return [];
  const out: SessionHistoryItem[] = [];
  for (const item of raw.slice(0, MAX_HISTORY_ITEMS * 2)) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const rec = item as Record<string, unknown>;
    if (!isSafeKey(rec.id) || !isSafeKey(rec.deckId) || !Array.isArray(rec.cardRefs)) continue;
    const cardRefs: SessionCardRef[] = [];
    for (const ref of rec.cardRefs.slice(0, MAX_CARDS_PER_DECK)) {
      if (!ref || typeof ref !== 'object') continue;
      const rr = ref as Record<string, unknown>;
      if (isSafeKey(rr.deckId) && isFinitePositive(rr.cardIndex)) {
        cardRefs.push({ deckId: rr.deckId, cardIndex: Math.floor(rr.cardIndex) });
      }
    }
    if (cardRefs.length === 0) continue;
    const answers: Record<number, 'got' | 'missed'> = {};
    if (rec.answers && typeof rec.answers === 'object' && !Array.isArray(rec.answers)) {
      for (const [ak, av] of Object.entries(rec.answers as Record<string, unknown>)) {
        const idx = Number(ak);
        if (Number.isInteger(idx) && idx >= 0 && (av === 'got' || av === 'missed')) {
          answers[idx] = av;
        }
      }
    }
    const accent: Accent =
      typeof rec.accent === 'string' && accentOptions.includes(rec.accent as Accent)
        ? (rec.accent as Accent)
        : 'ice';
    out.push({
      id: rec.id,
      deckId: rec.deckId,
      title:
        typeof rec.title === 'string' ? rec.title.slice(0, MAX_TITLE_LEN) : 'Study session',
      category:
        typeof rec.category === 'string' ? rec.category.slice(0, MAX_CATEGORY_LEN) : 'General',
      accent,
      isCombined: Boolean(rec.isCombined),
      isSubset: Boolean(rec.isSubset),
      status: rec.status === 'completed' ? 'completed' : 'in_progress',
      cardRefs,
      studyIndex: isFinitePositive(rec.studyIndex) ? Math.floor(rec.studyIndex) : 0,
      answers,
      gotCount: isFinitePositive(rec.gotCount) ? Math.floor(rec.gotCount) : 0,
      missedCount: isFinitePositive(rec.missedCount) ? Math.floor(rec.missedCount) : 0,
      updatedAt: isFinitePositive(rec.updatedAt) ? rec.updatedAt : 0,
    });
  }
  return out.slice(0, MAX_HISTORY_ITEMS);
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function sanitizeStreak(raw: unknown): StoredStreak {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { streak: 0, lastActiveDate: null, reviewDate: null, reviews: 0 };
  }
  const rec = raw as Record<string, unknown>;
  return {
    streak: isFinitePositive(rec.streak) ? Math.min(36500, Math.floor(rec.streak)) : 0,
    lastActiveDate:
      typeof rec.lastActiveDate === 'string' && DATE_RE.test(rec.lastActiveDate)
        ? rec.lastActiveDate
        : null,
    reviewDate:
      typeof rec.reviewDate === 'string' && DATE_RE.test(rec.reviewDate) ? rec.reviewDate : null,
    reviews: isFinitePositive(rec.reviews) ? Math.min(100000, Math.floor(rec.reviews)) : 0,
  };
}

export function sanitizeSyncPayload(raw: unknown): SyncPayload | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const rec = raw as Record<string, unknown>;
  return {
    v: 1,
    updatedAt: isFinitePositive(rec.updatedAt) ? rec.updatedAt : 0,
    repetitiveSets: sanitizeRepetitiveSets(rec.repetitiveSets),
    deletedRepSetIds: sanitizeTombstoneRecord(rec.deletedRepSetIds),
    deltaDecks: sanitizeDeltaDecks(rec.deltaDecks),
    deletedDeckIds: sanitizeTombstoneRecord(rec.deletedDeckIds),
    sessions: sanitizeSessions(rec.sessions),
    history: sanitizeHistory(rec.history),
    streak: sanitizeStreak(rec.streak),
  };
}

export function loadSyncTombstones(): SyncTombstones {
  try {
    const saved = localStorage.getItem(SYNC_TOMBSTONES_KEY);
    if (!saved) return { repSets: {}, decks: {} };
    const parsed = JSON.parse(saved) as Partial<SyncTombstones>;
    return {
      repSets: sanitizeTombstoneRecord(parsed.repSets),
      decks: sanitizeTombstoneRecord(parsed.decks),
    };
  } catch {
    return { repSets: {}, decks: {} };
  }
}

export function saveSyncTombstones(tombstones: SyncTombstones): void {
  try {
    localStorage.setItem(SYNC_TOMBSTONES_KEY, JSON.stringify(tombstones));
  } catch {
    // ignore storage errors
  }
}

export function loadLastSyncedAt(): number | null {
  try {
    const raw = localStorage.getItem(LAST_SYNCED_KEY);
    const num = raw ? Number(raw) : NaN;
    return Number.isFinite(num) && num > 0 ? num : null;
  } catch {
    return null;
  }
}

export function saveLastSyncedAt(ts: number | null): void {
  try {
    if (ts) localStorage.setItem(LAST_SYNCED_KEY, String(ts));
    else localStorage.removeItem(LAST_SYNCED_KEY);
  } catch {
    // ignore
  }
}

export function loadLastSyncUid(): string | null {
  try {
    return localStorage.getItem(LAST_SYNC_UID_KEY);
  } catch {
    return null;
  }
}

export function saveLastSyncUid(uid: string | null): void {
  try {
    if (uid) localStorage.setItem(LAST_SYNC_UID_KEY, uid);
    else localStorage.removeItem(LAST_SYNC_UID_KEY);
  } catch {
    // ignore
  }
}

function mergeTombstoneMaps(
  a: Record<string, number>,
  b: Record<string, number>,
): Record<string, number> {
  const merged: Record<string, number> = {};
  for (const [id, ts] of Object.entries(a)) {
    if (isSafeKey(id) && isFinitePositive(ts) && ts > 0) merged[id] = ts;
  }
  for (const [id, ts] of Object.entries(b)) {
    if (isSafeKey(id) && isFinitePositive(ts) && ts > 0 && (!merged[id] || ts > merged[id])) {
      merged[id] = ts;
    }
  }
  return merged;
}

function mergeCardState(
  a: RepetitiveCardState | undefined,
  b: RepetitiveCardState | undefined,
  aUpdatedAt: number,
  bUpdatedAt: number,
): RepetitiveCardState {
  if (!a) return b!;
  if (!b) return a;
  if (a.reps !== b.reps) return a.reps > b.reps ? a : b;
  if (a.dueRound !== b.dueRound) return a.dueRound > b.dueRound ? a : b;
  return aUpdatedAt >= bUpdatedAt ? a : b;
}

function mergeRepetitiveSets(
  localSets: RepetitiveSet[],
  remoteSets: RepetitiveSet[],
  deletedIds: Record<string, number>,
): RepetitiveSet[] {
  const byId = new Map<string, RepetitiveSet>();

  for (const set of localSets) {
    if (!isSafeKey(set.id)) continue;
    const delAt = deletedIds[set.id];
    if (delAt && delAt >= set.updatedAt) continue;
    byId.set(set.id, set);
  }

  for (const remote of remoteSets) {
    if (!isSafeKey(remote.id)) continue;
    const delAt = deletedIds[remote.id];
    if (delAt && delAt >= remote.updatedAt) continue;

    const local = byId.get(remote.id);
    if (!local) {
      byId.set(remote.id, remote);
      continue;
    }

    const newer = local.updatedAt >= remote.updatedAt ? local : remote;
    const mergedCardStates: Record<string, RepetitiveCardState> = {};
    const allKeys = new Set([
      ...Object.keys(local.cardStates ?? {}),
      ...Object.keys(remote.cardStates ?? {}),
    ]);
    for (const key of allKeys) {
      if (!isSafeKey(key)) continue;
      mergedCardStates[key] = mergeCardState(
        local.cardStates?.[key],
        remote.cardStates?.[key],
        local.updatedAt,
        remote.updatedAt,
      );
    }

    byId.set(remote.id, {
      ...newer,
      currentRound: Math.max(local.currentRound, remote.currentRound),
      cardStates: mergedCardStates,
      createdAt: Math.min(local.createdAt, remote.createdAt),
      updatedAt: Math.max(local.updatedAt, remote.updatedAt),
    });
  }

  return Array.from(byId.values()).sort((a, b) => b.updatedAt - a.updatedAt);
}

function mergeDeltaDecks(
  localDecks: Deck[],
  remoteDecks: Deck[],
  deletedIds: Record<string, number>,
  localUpdatedAt: number,
  remoteUpdatedAt: number,
): Deck[] {
  const byId = new Map<string, Deck>();
  const primary = localUpdatedAt >= remoteUpdatedAt ? localDecks : remoteDecks;
  const secondary = localUpdatedAt >= remoteUpdatedAt ? remoteDecks : localDecks;

  for (const deck of secondary) {
    if (!isSafeKey(deck.id) || deletedIds[deck.id]) continue;
    byId.set(deck.id, deck);
  }
  for (const deck of primary) {
    if (!isSafeKey(deck.id) || deletedIds[deck.id]) continue;
    byId.set(deck.id, deck);
  }
  return Array.from(byId.values());
}

function mergeSessions(
  local: Record<string, SavedSession>,
  remote: Record<string, SavedSession>,
  deletedDeckIds: Record<string, number>,
): Record<string, SavedSession> {
  const merged: Record<string, SavedSession> = {};
  const keys = new Set([...Object.keys(local), ...Object.keys(remote)]);
  for (const deckId of keys) {
    if (!isSafeKey(deckId) || deletedDeckIds[deckId]) continue;
    const a = local[deckId];
    const b = remote[deckId];
    if (!a) merged[deckId] = b;
    else if (!b) merged[deckId] = a;
    else merged[deckId] = (a.updatedAt ?? 0) >= (b.updatedAt ?? 0) ? a : b;
  }
  return merged;
}

function mergeHistory(
  local: SessionHistoryItem[],
  remote: SessionHistoryItem[],
): SessionHistoryItem[] {
  const byId = new Map<string, SessionHistoryItem>();
  for (const item of [...remote, ...local]) {
    if (!isSafeKey(item.id)) continue;
    const prev = byId.get(item.id);
    if (!prev || item.updatedAt >= prev.updatedAt) {
      byId.set(item.id, item);
    }
  }
  return Array.from(byId.values())
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, MAX_HISTORY_ITEMS);
}

function mergeStreak(local: StoredStreak, remote: StoredStreak): StoredStreak {
  const aDate = local.lastActiveDate ?? '';
  const bDate = remote.lastActiveDate ?? '';
  let lastActiveDate: string | null = null;
  let streak = 0;

  if (aDate === bDate) {
    lastActiveDate = local.lastActiveDate;
    streak = Math.max(local.streak, remote.streak);
  } else if (aDate > bDate) {
    lastActiveDate = local.lastActiveDate;
    streak = local.streak;
  } else {
    lastActiveDate = remote.lastActiveDate;
    streak = remote.streak;
  }

  const aRevDate = local.reviewDate ?? '';
  const bRevDate = remote.reviewDate ?? '';
  let reviewDate: string | null = null;
  let reviews = 0;

  if (aRevDate === bRevDate) {
    reviewDate = local.reviewDate;
    reviews = Math.max(local.reviews, remote.reviews);
  } else if (aRevDate > bRevDate) {
    reviewDate = local.reviewDate;
    reviews = local.reviews;
  } else {
    reviewDate = remote.reviewDate;
    reviews = remote.reviews;
  }

  return { streak, lastActiveDate, reviewDate, reviews };
}

export function mergeSyncPayloads(local: SyncPayload, remote: SyncPayload): SyncPayload {
  const deletedRepSetIds = mergeTombstoneMaps(
    local.deletedRepSetIds ?? {},
    remote.deletedRepSetIds ?? {},
  );
  const deletedDeckIds = mergeTombstoneMaps(
    local.deletedDeckIds ?? {},
    remote.deletedDeckIds ?? {},
  );

  return {
    v: 1,
    updatedAt: Math.max(local.updatedAt, remote.updatedAt, Date.now()),
    repetitiveSets: mergeRepetitiveSets(
      local.repetitiveSets ?? [],
      remote.repetitiveSets ?? [],
      deletedRepSetIds,
    ),
    deletedRepSetIds,
    deltaDecks: mergeDeltaDecks(
      local.deltaDecks ?? [],
      remote.deltaDecks ?? [],
      deletedDeckIds,
      local.updatedAt,
      remote.updatedAt,
    ),
    deletedDeckIds,
    sessions: mergeSessions(local.sessions ?? {}, remote.sessions ?? {}, deletedDeckIds),
    history: mergeHistory(local.history ?? [], remote.history ?? []),
    streak: mergeStreak(
      local.streak ?? { streak: 0, lastActiveDate: null, reviewDate: null, reviews: 0 },
      remote.streak ?? { streak: 0, lastActiveDate: null, reviewDate: null, reviews: 0 },
    ),
  };
}
