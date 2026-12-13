import type { StoredStreak } from './streak';
import type {
  Deck,
  RepetitiveCardState,
  RepetitiveSet,
  SavedSession,
  SessionHistoryItem,
} from './types';

export const SYNC_TOMBSTONES_KEY = 'kado-sync-tombstones';
export const AUTH_HINT_KEY = 'kado-auth-hint';
export const LAST_SYNCED_KEY = 'kado-last-synced';
const MAX_HISTORY_ITEMS = 8;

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

export function loadSyncTombstones(): SyncTombstones {
  try {
    const saved = localStorage.getItem(SYNC_TOMBSTONES_KEY);
    if (!saved) return { repSets: {}, decks: {} };
    const parsed = JSON.parse(saved) as Partial<SyncTombstones>;
    return {
      repSets: parsed.repSets && typeof parsed.repSets === 'object' ? parsed.repSets : {},
      decks: parsed.decks && typeof parsed.decks === 'object' ? parsed.decks : {},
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

function mergeTombstoneMaps(
  a: Record<string, number>,
  b: Record<string, number>,
): Record<string, number> {
  const merged: Record<string, number> = { ...a };
  for (const [id, ts] of Object.entries(b)) {
    if (typeof ts === 'number' && (!merged[id] || ts > merged[id])) {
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
    const delAt = deletedIds[set.id];
    if (delAt && delAt >= set.updatedAt) continue;
    byId.set(set.id, set);
  }

  for (const remote of remoteSets) {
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
    if (deletedIds[deck.id]) continue;
    byId.set(deck.id, deck);
  }
  for (const deck of primary) {
    if (deletedIds[deck.id]) continue;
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
    if (deletedDeckIds[deckId]) continue;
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
