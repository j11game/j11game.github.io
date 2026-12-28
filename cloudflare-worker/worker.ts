/**
 * PocketPlay Micro-Binary Global Leaderboard Worker (Cloudflare Workers + D1 + Edge Cache)
 *
 * Endpoints:
 *   GET  /health  -> service status
 *   GET  /lb.bin  -> ~3-6 KB PPLB v1 micro-binary global snapshot (ETag + 304 + Edge Cache)
 *   POST /sync    -> offline-first player score upsert + immediate rank snapshot response
 */

import {
  GAME_COUNT,
  GAME_MAX_SCORE,
  OVERALL_TABLE_IDX,
  TOTAL_TABLES,
  computeOverallPlanetScore,
  encodeLeaderboardSnapshot,
  scoreToBucket,
  uint8ToBase64,
  base64ToUint8,
  type DictPlayer,
  type GameRankTable,
  type LeaderboardSnapshot,
} from '../src/utils/leaderboardCodec';

export interface Env {
  DB: D1Database;
}

const SNAPSHOT_KEY = 'global_v1';
const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, If-None-Match',
  'Access-Control-Expose-Headers': 'ETag, X-Snapshot-Bytes, X-Total-Players, X-Generated-At',
};

function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      ...CORS_HEADERS,
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

async function sha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/** Deterministic 32-bit unsigned ID from hex string pid (first 8 hex chars) */
function pidToId32(pid: string): number {
  const clean = pid.replace(/[^0-9a-fA-F]/g, '').slice(0, 8).padEnd(8, '0');
  return (parseInt(clean, 16) >>> 0) || 1;
}

function sanitizeName(raw: unknown): string {
  if (typeof raw !== 'string') return 'Player';
  // Strip control characters and collapse whitespace
  const cleaned = raw
    .replace(/[\u0000-\u001F\u007F-\u009F<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 14);
  return cleaned.length > 0 ? cleaned : 'Player';
}

function sanitizeCountry(raw: unknown, cfCountry: unknown): string {
  if (typeof raw === 'string') {
    const up = raw.trim().toUpperCase();
    if (/^[A-Z]{2}$/.test(up) && up !== 'UN' && up !== 'XX') return up;
  }
  if (typeof cfCountry === 'string') {
    const up = cfCountry.trim().toUpperCase();
    if (/^[A-Z]{2}$/.test(up) && up !== 'XX' && up !== 'T1') return up;
  }
  return 'UN';
}

/**
 * Rebuilds the entire PPLB v1 micro-binary snapshot from D1 in 5 indexed SQL queries
 * and stores it in `snapshot_meta` for instant Edge-cached reads.
 */
async function rebuildSnapshot(db: D1Database): Promise<{
  bytes: Uint8Array;
  b64: string;
  etag: string;
  totalUniquePlayers: number;
  generatedAt: number;
}> {
  const [
    totalRes,
    topGamesRes,
    histGamesRes,
    topOverallRes,
    histOverallRes,
  ] = await db.batch([
    db.prepare('SELECT COUNT(*) AS cnt FROM players WHERE overall_score > 0'),
    db.prepare(`
      SELECT s.game_idx, s.player_id, s.best_score, s.wins, p.name, p.country
      FROM (
        SELECT game_idx, player_id, best_score, wins,
               ROW_NUMBER() OVER (PARTITION BY game_idx ORDER BY best_score DESC, wins DESC, updated_at ASC) AS rn
        FROM scores
        WHERE best_score > 0
      ) s
      JOIN players p ON p.id = s.player_id
      WHERE s.rn <= 50
      ORDER BY s.game_idx ASC, s.rn ASC
    `),
    db.prepare(`
      SELECT game_idx, bucket, COUNT(*) AS cnt
      FROM scores
      WHERE best_score > 0
      GROUP BY game_idx, bucket
    `),
    db.prepare(`
      SELECT id, name, country, overall_score, overall_wins
      FROM players
      WHERE overall_score > 0
      ORDER BY overall_score DESC, overall_wins DESC, updated_at ASC
      LIMIT 50
    `),
    db.prepare(`
      SELECT overall_bucket AS bucket, COUNT(*) AS cnt
      FROM players
      WHERE overall_score > 0
      GROUP BY overall_bucket
    `),
  ]);

  const totalUniquePlayers = Number((totalRes.results[0] as { cnt?: number } | undefined)?.cnt || 0);

  // Shared deduplicated player dictionary (every player stored at most ONCE across all 24 tables!)
  const playerDictIndex = new Map<string, number>();
  const players: DictPlayer[] = [];
  const internPlayer = (id: string, name: string, country: string): number => {
    const existing = playerDictIndex.get(id);
    if (existing !== undefined) return existing;
    const idx = players.length;
    players.push({ id32: pidToId32(id), name, country });
    playerDictIndex.set(id, idx);
    return idx;
  };

  // Initialize 24 empty tables (0..22 = games, 23 = Overall Planet Champion)
  const tables: GameRankTable[] = Array.from({ length: TOTAL_TABLES }, () => ({
    totalPlayers: 0,
    top: [],
    histogram: new Array<number>(32).fill(0),
  }));

  // Populate per-game Top 50
  for (const row of topGamesRes.results as Array<{
    game_idx: number;
    player_id: string;
    best_score: number;
    wins: number;
    name: string;
    country: string;
  }>) {
    if (row.game_idx < 0 || row.game_idx >= GAME_COUNT) continue;
    const pIdx = internPlayer(row.player_id, row.name, row.country);
    tables[row.game_idx].top.push({
      playerIdx: pIdx,
      score: Number(row.best_score) || 0,
      wins: Number(row.wins) || 0,
    });
  }

  // Populate per-game 32-bucket histograms + totalPlayers
  for (const row of histGamesRes.results as Array<{
    game_idx: number;
    bucket: number;
    cnt: number;
  }>) {
    if (row.game_idx < 0 || row.game_idx >= GAME_COUNT) continue;
    const b = Math.max(0, Math.min(31, Number(row.bucket) || 0));
    const cnt = Number(row.cnt) || 0;
    tables[row.game_idx].histogram[b] = cnt;
    tables[row.game_idx].totalPlayers += cnt;
  }

  // Populate Overall Planet Champion Top 50 (table 23)
  for (const row of topOverallRes.results as Array<{
    id: string;
    name: string;
    country: string;
    overall_score: number;
    overall_wins: number;
  }>) {
    const pIdx = internPlayer(row.id, row.name, row.country);
    tables[OVERALL_TABLE_IDX].top.push({
      playerIdx: pIdx,
      score: Number(row.overall_score) || 0,
      wins: Number(row.overall_wins) || 0,
    });
  }

  // Populate Overall histogram + totalPlayers
  for (const row of histOverallRes.results as Array<{ bucket: number; cnt: number }>) {
    const b = Math.max(0, Math.min(31, Number(row.bucket) || 0));
    const cnt = Number(row.cnt) || 0;
    tables[OVERALL_TABLE_IDX].histogram[b] = cnt;
    tables[OVERALL_TABLE_IDX].totalPlayers += cnt;
  }

  const generatedAt = Math.floor(Date.now() / 1000);
  const snapshot: LeaderboardSnapshot = {
    version: 1,
    generatedAt,
    totalUniquePlayers,
    players,
    tables,
  };

  const bytes = encodeLeaderboardSnapshot(snapshot);
  const b64 = uint8ToBase64(bytes);
  const etag = (await sha256Hex(b64)).slice(0, 16);

  await db
    .prepare(
      `INSERT INTO snapshot_meta (key, etag, updated_at, payload_b64)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET etag = excluded.etag, updated_at = excluded.updated_at, payload_b64 = excluded.payload_b64`
    )
    .bind(SNAPSHOT_KEY, etag, generatedAt, b64)
    .run();

  return { bytes, b64, etag, totalUniquePlayers, generatedAt };
}

async function getCachedOrBuildSnapshot(db: D1Database): Promise<{
  bytes: Uint8Array;
  b64: string;
  etag: string;
  generatedAt: number;
}> {
  const row = await db
    .prepare('SELECT etag, updated_at, payload_b64 FROM snapshot_meta WHERE key = ?')
    .bind(SNAPSHOT_KEY)
    .first<{ etag: string; updated_at: number; payload_b64: string }>();

  if (row && row.payload_b64) {
    return {
      bytes: base64ToUint8(row.payload_b64),
      b64: row.payload_b64,
      etag: row.etag,
      generatedAt: Number(row.updated_at) || 0,
    };
  }
  const built = await rebuildSnapshot(db);
  return {
    bytes: built.bytes,
    b64: built.b64,
    etag: built.etag,
    generatedAt: built.generatedAt,
  };
}

interface SyncPayload {
  pid?: string;
  secret?: string;
  name?: string;
  country?: string;
  etag?: string;
  // Compact tuple array: [gameIdx, bestScore, wins, plays]
  scores?: Array<[number, number, number?, number?]>;
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    const url = new URL(request.url);
    const path = url.pathname;

    // 1. Health check
    if (request.method === 'GET' && (path === '/' || path === '/health')) {
      return jsonResponse({
        ok: true,
        service: 'pocketplay-rank',
        format: 'PPLB-v1',
        games: GAME_COUNT,
      });
    }

    // 2. Micro-Binary Snapshot Download (Edge-cached + ETag 304!)
    if (request.method === 'GET' && path === '/lb.bin') {
      const cache = caches.default;
      const cacheKey = new Request(new URL('/lb.bin', url.origin).toString(), { method: 'GET' });
      const clientEtag = (request.headers.get('If-None-Match') || '').replace(/^W\/|"/g, '');

      const cached = await cache.match(cacheKey);
      if (cached) {
        const cachedEtag = (cached.headers.get('ETag') || '').replace(/^W\/|"/g, '');
        if (clientEtag && cachedEtag && clientEtag === cachedEtag) {
          return new Response(null, { status: 304, headers: { ...CORS_HEADERS, ETag: `"${cachedEtag}"` } });
        }
        return cached;
      }

      const snap = await getCachedOrBuildSnapshot(env.DB);
      if (clientEtag && clientEtag === snap.etag) {
        return new Response(null, { status: 304, headers: { ...CORS_HEADERS, ETag: `"${snap.etag}"` } });
      }

      const response = new Response(snap.bytes, {
        status: 200,
        headers: {
          ...CORS_HEADERS,
          'Content-Type': 'application/octet-stream',
          'Cache-Control': 'public, max-age=15, stale-while-revalidate=120',
          ETag: `"${snap.etag}"`,
          'X-Snapshot-Bytes': String(snap.bytes.length),
          'X-Generated-At': String(snap.generatedAt),
        },
      });
      ctx.waitUntil(cache.put(cacheKey, response.clone()));
      return response;
    }

    // 3. Offline-First Sync Endpoint (1 round trip: upsert scores + return fresh snapshot)
    if (request.method === 'POST' && path === '/sync') {
      let body: SyncPayload;
      try {
        body = (await request.json()) as SyncPayload;
      } catch {
        return jsonResponse({ ok: false, error: 'invalid_json' }, 400);
      }

      const pid = typeof body.pid === 'string' ? body.pid.trim().toLowerCase() : '';
      const secret = typeof body.secret === 'string' ? body.secret.trim() : '';
      if (!/^[0-9a-f]{8,16}$/.test(pid) || secret.length < 16 || secret.length > 128) {
        return jsonResponse({ ok: false, error: 'invalid_identity' }, 400);
      }

      const name = sanitizeName(body.name);
      const cfCountry = (request as Request & { cf?: { country?: string } }).cf?.country;
      const country = sanitizeCountry(body.country, cfCountry);
      const secretHash = await sha256Hex(`${pid}:${secret}`);
      const now = Math.floor(Date.now() / 1000);

      // Verify or register player identity
      const existing = await env.DB.prepare(
        'SELECT secret_hash, name, country FROM players WHERE id = ?'
      )
        .bind(pid)
        .first<{ secret_hash: string; name: string; country: string }>();

      let profileChanged = false;
      if (existing) {
        if (existing.secret_hash !== secretHash) {
          return jsonResponse({ ok: false, error: 'identity_mismatch' }, 403);
        }
        if (existing.name !== name || existing.country !== country) {
          profileChanged = true;
          await env.DB.prepare('UPDATE players SET name = ?, country = ?, updated_at = ? WHERE id = ?')
            .bind(name, country, now, pid)
            .run();
        }
      } else {
        profileChanged = true;
        await env.DB.prepare(
          'INSERT INTO players (id, secret_hash, name, country, updated_at) VALUES (?, ?, ?, ?, ?)'
        )
          .bind(pid, secretHash, name, country, now)
          .run();
      }

      // Validate & upsert submitted game scores (monotonically preserving MAX scores!)
      const rawScores = Array.isArray(body.scores) ? body.scores.slice(0, GAME_COUNT) : [];
      const upsertStmts: D1PreparedStatement[] = [];

      for (const tuple of rawScores) {
        if (!Array.isArray(tuple) || tuple.length < 2) continue;
        const gameIdx = Math.floor(Number(tuple[0]));
        if (gameIdx < 0 || gameIdx >= GAME_COUNT) continue;

        const maxAllowed = GAME_MAX_SCORE[gameIdx] ?? 100000;
        const bestScore = Math.max(0, Math.min(maxAllowed, Math.floor(Number(tuple[1]) || 0)));
        const wins = Math.max(0, Math.min(50000, Math.floor(Number(tuple[2]) || 0)));
        const plays = Math.max(0, Math.min(200000, Math.floor(Number(tuple[3]) || 0)));
        if (bestScore === 0 && wins === 0) continue;

        const bucket = scoreToBucket(bestScore);
        upsertStmts.push(
          env.DB.prepare(
            `INSERT INTO scores (player_id, game_idx, best_score, wins, plays, bucket, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?)
             ON CONFLICT(player_id, game_idx) DO UPDATE SET
               best_score = MAX(scores.best_score, excluded.best_score),
               wins = MAX(scores.wins, excluded.wins),
               plays = MAX(scores.plays, excluded.plays),
               bucket = CASE WHEN excluded.best_score > scores.best_score THEN excluded.bucket ELSE scores.bucket END,
               updated_at = CASE WHEN excluded.best_score > scores.best_score OR excluded.wins > scores.wins THEN excluded.updated_at ELSE scores.updated_at END`
          ).bind(pid, gameIdx, bestScore, wins, plays, bucket, now)
        );
      }

      if (upsertStmts.length > 0) {
        await env.DB.batch(upsertStmts);

        // Recompute player's Overall Planet Score from all their recorded games
        const allMyScores = await env.DB.prepare(
          'SELECT game_idx, best_score, wins FROM scores WHERE player_id = ?'
        )
          .bind(pid)
          .all<{ game_idx: number; best_score: number; wins: number }>();

        const overall = computeOverallPlanetScore(
          allMyScores.results.map((r) => ({
            gameIdx: Number(r.game_idx),
            bestScore: Number(r.best_score),
            wins: Number(r.wins),
          }))
        );
        const overallBucket = scoreToBucket(overall.score);
        await env.DB.prepare(
          'UPDATE players SET overall_score = ?, overall_wins = ?, overall_bucket = ?, updated_at = ? WHERE id = ?'
        )
          .bind(overall.score, overall.wins, overallBucket, now, pid)
          .run();
      }

      // Rebuild micro-binary snapshot if anything changed, otherwise serve cached snapshot
      let snap: { bytes: Uint8Array; b64: string; etag: string; generatedAt: number };
      if (upsertStmts.length > 0 || profileChanged) {
        const rebuilt = await rebuildSnapshot(env.DB);
        snap = rebuilt;
        // Purge Edge Cache so GET /lb.bin serves the fresh snapshot immediately
        const cache = caches.default;
        const cacheKey = new Request(new URL('/lb.bin', url.origin).toString(), { method: 'GET' });
        ctx.waitUntil(cache.delete(cacheKey));
      } else {
        snap = await getCachedOrBuildSnapshot(env.DB);
      }

      const clientEtag = typeof body.etag === 'string' ? body.etag.replace(/^W\/|"/g, '') : '';
      const changed = clientEtag !== snap.etag;

      return jsonResponse({
        ok: true,
        etag: snap.etag,
        country,
        bytes: snap.bytes.length,
        generatedAt: snap.generatedAt,
        changed,
        snapshotB64: changed ? snap.b64 : undefined,
      });
    }

    return jsonResponse({ ok: false, error: 'not_found' }, 404);
  },
};
