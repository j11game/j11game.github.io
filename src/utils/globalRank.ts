/**
 * Offline-First Global Leaderboard Sync Engine for PocketPlay
 *
 * - Works 100% offline: caches the micro-binary `lb.bin` (~0.2-5 KB) in localStorage
 *   and estimates exact/percentile global ranks locally after every game.
 * - Zero sign-up friction: generates a cryptographic device identity locally; player
 *   just picks a nickname + optional flag.
 * - Automatic background sync: queues offline improvements and pushes them in one
 *   tiny ~120-byte POST the instant internet returns (or downloads 0 bytes on 304 ETag).
 */

import { useEffect, useState } from 'react';
import { getArcadeStats } from './storage';
import {
  CANONICAL_GAME_IDS,
  GAME_COUNT,
  OVERALL_TABLE_IDX,
  base64ToUint8,
  computeOverallPlanetScore,
  decodeLeaderboardSnapshot,
  estimateGlobalRank,
  gameIdToIndex,
  uint8ToBase64,
  type EstimatedRankInfo,
  type LeaderboardSnapshot,
} from './leaderboardCodec';

export const LEADERBOARD_API_URL = 'https://pocketplay-rank.j11game.workers.dev';

const PROFILE_KEY = 'pocketplay_rank_profile_v1';
const SNAPSHOT_KEY = 'pocketplay_rank_snapshot_v1';
const SYNCED_SCORES_KEY = 'pocketplay_rank_synced_v1';

export interface PlayerRankProfile {
  pid: string;        // 8-hex-char public ID (= uint32)
  secret: string;     // 32-hex-char device secret (never leaves except HTTPS sync)
  name: string;       // Display nickname (1-14 chars)
  country: string;    // 'AUTO' or 2-letter ISO code ('KW', 'SA', etc.)
  namedByUser: boolean;
}

interface StoredSnapshotMeta {
  etag: string;
  b64: string;
  bytes: number;
  syncedAt: number;
}

type SyncedScoreMap = Record<string, { score: number; wins: number; plays: number }>;

export interface GlobalRankState {
  profile: PlayerRankProfile;
  snapshot: LeaderboardSnapshot | null;
  etag: string;
  snapshotBytes: number;
  syncedAt: number;
  syncing: boolean;
  pendingCount: number;
  isOnline: boolean;
  lastError: string | null;
}

function randomHex(byteLen: number): string {
  const arr = new Uint8Array(byteLen);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(arr);
  } else {
    for (let i = 0; i < byteLen; i++) arr[i] = Math.floor(Math.random() * 256);
  }
  return Array.from(arr, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function getPlayerId32(pid: string): number {
  const clean = pid.replace(/[^0-9a-fA-F]/g, '').slice(0, 8).padEnd(8, '0');
  return (parseInt(clean, 16) >>> 0) || 1;
}

function loadOrCreateProfile(): PlayerRankProfile {
  try {
    const raw = localStorage.getItem(PROFILE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PlayerRankProfile>;
      if (
        typeof parsed.pid === 'string' &&
        /^[0-9a-f]{8,16}$/.test(parsed.pid) &&
        typeof parsed.secret === 'string' &&
        parsed.secret.length >= 16
      ) {
        return {
          pid: parsed.pid,
          secret: parsed.secret,
          name: typeof parsed.name === 'string' && parsed.name.trim() ? parsed.name.trim().slice(0, 14) : `P-${parsed.pid.slice(0, 4).toUpperCase()}`,
          country: typeof parsed.country === 'string' ? parsed.country : 'AUTO',
          namedByUser: Boolean(parsed.namedByUser),
        };
      }
    }
  } catch {
    // ignore corrupted storage
  }
  const pid = randomHex(4); // 8 hex chars -> fits cleanly in uint32
  const secret = randomHex(16); // 32 hex chars
  const profile: PlayerRankProfile = {
    pid,
    secret,
    name: `P-${pid.slice(0, 4).toUpperCase()}`,
    country: 'AUTO',
    namedByUser: false,
  };
  try {
    localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
  } catch {
    // ignore quota errors
  }
  return profile;
}

function saveProfile(profile: PlayerRankProfile): void {
  try {
    localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
  } catch {
    // ignore
  }
}

function loadSyncedMap(): SyncedScoreMap {
  try {
    const raw = localStorage.getItem(SYNCED_SCORES_KEY);
    if (raw) return JSON.parse(raw) as SyncedScoreMap;
  } catch {
    // ignore
  }
  return {};
}

function saveSyncedMap(map: SyncedScoreMap): void {
  try {
    localStorage.setItem(SYNCED_SCORES_KEY, JSON.stringify(map));
  } catch {
    // ignore
  }
}

function loadCachedSnapshot(): { snapshot: LeaderboardSnapshot | null; etag: string; bytes: number; syncedAt: number } {
  try {
    const raw = localStorage.getItem(SNAPSHOT_KEY);
    if (raw) {
      const meta = JSON.parse(raw) as StoredSnapshotMeta;
      if (meta && typeof meta.b64 === 'string' && meta.b64.length > 0) {
        const bytesArr = base64ToUint8(meta.b64);
        const snapshot = decodeLeaderboardSnapshot(bytesArr);
        return {
          snapshot,
          etag: meta.etag || '',
          bytes: meta.bytes || bytesArr.length,
          syncedAt: meta.syncedAt || 0,
        };
      }
    }
  } catch {
    // ignore stale/corrupt snapshot
  }
  return { snapshot: null, etag: '', bytes: 0, syncedAt: 0 };
}

function saveCachedSnapshot(etag: string, b64: string, bytes: number, syncedAt: number): void {
  try {
    const meta: StoredSnapshotMeta = { etag, b64, bytes, syncedAt };
    localStorage.setItem(SNAPSHOT_KEY, JSON.stringify(meta));
  } catch {
    // ignore
  }
}

/** Computes tuples of games whose local scores/wins have improved since last server sync */
function getPendingScoreTuples(): Array<[number, number, number, number]> {
  const stats = getArcadeStats();
  const synced = loadSyncedMap();
  const tuples: Array<[number, number, number, number]> = [];

  for (let idx = 0; idx < GAME_COUNT; idx++) {
    const gameId = CANONICAL_GAME_IDS[idx];
    const score = Math.max(0, Math.floor(stats.highScores[gameId] || 0));
    const wins = Math.max(0, Math.floor(stats.wins[gameId] || 0));
    const plays = Math.max(0, Math.floor(stats.gamesPlayed[gameId] || 0));
    if (score === 0 && wins === 0) continue;

    const prev = synced[gameId];
    if (!prev || score > prev.score || wins > prev.wins) {
      tuples.push([idx, score, wins, plays]);
    }
  }
  return tuples;
}

// Singleton in-memory state + subscriber set
const initialCached = loadCachedSnapshot();
let profileDirty = false;
let initialized = false;
let inFlightSync: Promise<boolean> | null = null;
let debounceTimer: number | null = null;
let lastVisibilityFetchAt = 0;

const state: GlobalRankState = {
  profile: loadOrCreateProfile(),
  snapshot: initialCached.snapshot,
  etag: initialCached.etag,
  snapshotBytes: initialCached.bytes,
  syncedAt: initialCached.syncedAt,
  syncing: false,
  pendingCount: getPendingScoreTuples().length,
  isOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
  lastError: null,
};

type Listener = () => void;
const listeners = new Set<Listener>();

function emit(): void {
  state.pendingCount = getPendingScoreTuples().length + (profileDirty ? 1 : 0);
  listeners.forEach((fn) => fn());
}

export function getGlobalRankState(): GlobalRankState {
  return { ...state };
}

export function subscribeGlobalRank(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Updates local player name & country immediately (works offline!) and syncs when online */
export function updatePlayerRankProfile(name: string, country: string): void {
  const cleanName = name.replace(/[\u0000-\u001F\u007F-\u009F<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 14);
  const cleanCountry = country === 'AUTO' ? 'AUTO' : country.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 2) || 'AUTO';
  state.profile = {
    ...state.profile,
    name: cleanName || state.profile.name,
    country: cleanCountry,
    namedByUser: Boolean(cleanName),
  };
  saveProfile(state.profile);
  profileDirty = true;
  emit();
  if (typeof navigator !== 'undefined' && navigator.onLine) {
    void syncGlobalRankNow(true);
  }
}

/**
 * Computes the player's live Overall Planet Score & Global Rank (works 100% offline!).
 */
export function getMyOverallPlanetRank(): {
  score: number;
  wins: number;
  gamesPlayedCount: number;
  rankInfo: EstimatedRankInfo | null;
} {
  const stats = getArcadeStats();
  const entries: Array<{ gameIdx: number; bestScore: number; wins: number }> = [];
  let gamesPlayedCount = 0;
  for (let i = 0; i < GAME_COUNT; i++) {
    const id = CANONICAL_GAME_IDS[i];
    const s = Math.max(0, Math.floor(stats.highScores[id] || 0));
    const w = Math.max(0, Math.floor(stats.wins[id] || 0));
    if (s > 0 || w > 0) {
      gamesPlayedCount++;
      entries.push({ gameIdx: i, bestScore: s, wins: w });
    }
  }
  const overall = computeOverallPlanetScore(entries);
  const rankInfo = estimateGlobalRank(
    state.snapshot,
    OVERALL_TABLE_IDX,
    overall.score,
    getPlayerId32(state.profile.pid),
    overall.wins
  );
  return {
    score: overall.score,
    wins: overall.wins,
    gamesPlayedCount,
    rankInfo,
  };
}

/**
 * Computes the player's live Global Rank for a specific game (works 100% offline!).
 */
export function getMyGameGlobalRank(gameId: string, overrideScore?: number): {
  bestScore: number;
  wins: number;
  rankInfo: EstimatedRankInfo | null;
} {
  const idx = gameIdToIndex(gameId);
  const stats = getArcadeStats();
  const storedBest = Math.max(0, Math.floor(stats.highScores[gameId] || 0));
  const bestScore = overrideScore !== undefined ? Math.max(storedBest, Math.floor(overrideScore)) : storedBest;
  const wins = Math.max(0, Math.floor(stats.wins[gameId] || 0));
  const rankInfo =
    idx >= 0
      ? estimateGlobalRank(state.snapshot, idx, bestScore, getPlayerId32(state.profile.pid), wins)
      : null;
  return { bestScore, wins, rankInfo };
}

/**
 * Performs offline-safe global leaderboard sync:
 * - If local improvements exist -> 1-round-trip POST /sync (pushes deltas + pulls fresh lb.bin)
 * - Otherwise -> lightweight GET /lb.bin with ETag (0 bytes on 304!)
 */
export async function syncGlobalRankNow(forcePushProfile = false): Promise<boolean> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    state.isOnline = false;
    emit();
    return false;
  }
  if (inFlightSync) return inFlightSync;

  const task = (async (): Promise<boolean> => {
    state.syncing = true;
    state.lastError = null;
    emit();

    try {
      const pendingTuples = getPendingScoreTuples();
      const shouldPost = pendingTuples.length > 0 || profileDirty || forcePushProfile;

      if (shouldPost) {
        const res = await fetch(`${LEADERBOARD_API_URL}/sync`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            pid: state.profile.pid,
            secret: state.profile.secret,
            name: state.profile.name,
            country: state.profile.country === 'AUTO' ? undefined : state.profile.country,
            etag: state.etag || undefined,
            scores: pendingTuples,
          }),
        });

        // Two phones drew the same random ID: take a new one and send everything again
        if (res.status === 403) {
          state.profile = { ...state.profile, pid: randomHex(4) };
          saveProfile(state.profile);
          saveSyncedMap({});
          profileDirty = true;
        }
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }

        const data = (await res.json()) as {
          ok?: boolean;
          etag?: string;
          country?: string;
          bytes?: number;
          changed?: boolean;
          snapshotB64?: string;
        };

        if (!data.ok) throw new Error('sync_rejected');

        // Mark synced scores
        if (pendingTuples.length > 0) {
          const syncedMap = loadSyncedMap();
          for (const [gIdx, score, wins, plays] of pendingTuples) {
            const gId = CANONICAL_GAME_IDS[gIdx];
            if (gId) syncedMap[gId] = { score, wins, plays };
          }
          saveSyncedMap(syncedMap);
        }
        profileDirty = false;

        // Auto-save Cloudflare-detected country flag on first sync
        if (
          state.profile.country === 'AUTO' &&
          typeof data.country === 'string' &&
          /^[A-Z]{2}$/.test(data.country) &&
          data.country !== 'UN'
        ) {
          state.profile = { ...state.profile, country: data.country };
          saveProfile(state.profile);
        }

        const now = Date.now();
        if (data.snapshotB64) {
          const rawBytes = base64ToUint8(data.snapshotB64);
          state.snapshot = decodeLeaderboardSnapshot(rawBytes);
          state.etag = data.etag || state.etag;
          state.snapshotBytes = rawBytes.length;
          state.syncedAt = now;
          saveCachedSnapshot(state.etag, data.snapshotB64, rawBytes.length, now);
        } else {
          state.syncedAt = now;
        }
        return true;
      }

      // Read-only micro-binary refresh using ETag (0 bytes when 304!)
      const headers: Record<string, string> = {};
      if (state.etag) headers['If-None-Match'] = `"${state.etag}"`;
      const res = await fetch(`${LEADERBOARD_API_URL}/lb.bin`, {
        method: 'GET',
        headers,
      });

      if (res.status === 304) {
        state.syncedAt = Date.now();
        return true;
      }
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }

      const rawBytes = new Uint8Array(await res.arrayBuffer());
      const decoded = decodeLeaderboardSnapshot(rawBytes);
      const etag = (res.headers.get('ETag') || '').replace(/^W\/|"/g, '');
      const b64 = uint8ToBase64(rawBytes);
      const now = Date.now();

      state.snapshot = decoded;
      state.etag = etag;
      state.snapshotBytes = rawBytes.length;
      state.syncedAt = now;
      saveCachedSnapshot(etag, b64, rawBytes.length, now);
      return true;
    } catch (err) {
      state.lastError = err instanceof Error ? err.message : 'offline';
      return false;
    } finally {
      state.syncing = false;
      inFlightSync = null;
      emit();
    }
  })();

  inFlightSync = task;
  return task;
}

function scheduleDebouncedSync(): void {
  if (debounceTimer !== null) window.clearTimeout(debounceTimer);
  debounceTimer = window.setTimeout(() => {
    debounceTimer = null;
    if (navigator.onLine) {
      void syncGlobalRankNow();
    }
  }, 1200);
}

/** Initializes global rank listeners (online reconnect, score events, visibility refresh) */
export function initGlobalRankSync(): void {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;

  const onScoreRecorded = () => {
    emit();
    scheduleDebouncedSync();
  };

  const onOnline = () => {
    state.isOnline = true;
    emit();
    void syncGlobalRankNow();
  };

  const onOffline = () => {
    state.isOnline = false;
    emit();
  };

  const onVisibility = () => {
    if (document.visibilityState !== 'visible' || !navigator.onLine) return;
    const now = Date.now();
    if (now - lastVisibilityFetchAt < 60_000) return;
    lastVisibilityFetchAt = now;
    void syncGlobalRankNow();
  };

  window.addEventListener('pocketplay:score', onScoreRecorded);
  window.addEventListener('online', onOnline);
  window.addEventListener('offline', onOffline);
  document.addEventListener('visibilitychange', onVisibility);

  // Initial background sync shortly after mount (non-blocking!)
  window.setTimeout(() => {
    if (navigator.onLine) {
      lastVisibilityFetchAt = Date.now();
      void syncGlobalRankNow();
    }
  }, 900);
}

/** Helper to trigger opening the Global Leaderboard Modal from anywhere (e.g. VictoryOverlay) */
export function openGlobalLeaderboard(gameId?: string): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent('pocketplay:open-rank', { detail: { gameId: gameId || null } }));
}

/** React hook subscribing cleanly to the global rank engine */
export function useGlobalRank(): GlobalRankState {
  const [snap, setSnap] = useState<GlobalRankState>(() => getGlobalRankState());
  useEffect(() => subscribeGlobalRank(() => setSnap(getGlobalRankState())), []);
  return snap;
}
