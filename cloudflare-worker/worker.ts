/**
 * PocketPlay Micro-Binary Global Leaderboard Worker (Cloudflare Workers + D1 + Edge Cache)
 *
 * Endpoints:
 *   GET  /health  -> service status
 *   GET  /lb.bin  -> ~3-6 KB PPLB v1 micro-binary global snapshot (ETag + 304 + Edge Cache)
 *   POST /near    -> devices behind one router, or all who look for a stranger, find each other and pass notes to link up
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
  isGame,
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
/** Set by every accepted change; the snapshot is rebuilt from it at most once per REBUILD_EVERY seconds. */
const DIRTY_KEY = 'dirty_v1';
/** Raise the number when the points formula changes: everyone is then recounted once with the new one. */
const FORMULA_KEY = 'formula';
const FORMULA = '3';
const REBUILD_EVERY = 15;
/** No match in the app ends faster than this many seconds. */
const FASTEST_WIN = 4;

/** Rough brake against scripts, per data centre. A whole plane or school behind one address still fits. */
const hits = new Map<string, number>();
let hitsWindow = 0;
function tooMany(ip: string, most = 90): boolean {
  const minute = Math.floor(Date.now() / 60_000);
  if (minute !== hitsWindow) {
    hitsWindow = minute;
    hits.clear();
  }
  const n = (hits.get(ip) || 0) + 1;
  hits.set(ip, n);
  return n > most;
}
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

function sanitizeName(raw: unknown, most = 14): string {
  if (typeof raw !== 'string') return 'Player';
  // Strip control characters and collapse whitespace
  const cleaned = raw
    .replace(/[\u0000-\u001F\u007F-\u009F<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, most);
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

  // Empty tables, 23 = Overall Planet Champion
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
    if (!isGame(row.game_idx)) continue;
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
    if (!isGame(row.game_idx)) continue;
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

/** Recounts everybody's overall points after a change of formula, so old and new players compare fairly. */
async function recountAll(db: D1Database): Promise<void> {
  const rows = (await db.prepare('SELECT player_id, game_idx, best_score, wins FROM scores').all<{
    player_id: string; game_idx: number; best_score: number; wins: number;
  }>()).results;
  const byPlayer = new Map<string, Array<{ gameIdx: number; bestScore: number; wins: number }>>();
  for (const r of rows) {
    const list = byPlayer.get(r.player_id) || [];
    list.push({ gameIdx: Number(r.game_idx), bestScore: Number(r.best_score), wins: Number(r.wins) });
    byPlayer.set(r.player_id, list);
  }
  const updates = [...byPlayer].map(([id, list]) => {
    const o = computeOverallPlanetScore(list);
    return db.prepare('UPDATE players SET overall_score = ?, overall_wins = ?, overall_bucket = ? WHERE id = ?').bind(o.score, o.wins, scoreToBucket(o.score), id);
  });
  for (let i = 0; i < updates.length; i += 80) await db.batch(updates.slice(i, i + 80));
  await setMeta(db, FORMULA_KEY, FORMULA, Math.floor(Date.now() / 1000)).run();
}

const setMeta = (db: D1Database, key: string, etag: string, at: number) =>
  db.prepare(
    `INSERT INTO snapshot_meta (key, etag, updated_at, payload_b64) VALUES (?, ?, ?, '')
     ON CONFLICT(key) DO UPDATE SET etag = excluded.etag, updated_at = excluded.updated_at`
  ).bind(key, etag, at);

async function getCachedOrBuildSnapshot(db: D1Database): Promise<{
  bytes: Uint8Array;
  b64: string;
  etag: string;
  generatedAt: number;
}> {
  const rows = (
    await db
      .prepare('SELECT key, etag, updated_at, payload_b64 FROM snapshot_meta')
      .all<{ key: string; etag: string; updated_at: number; payload_b64: string }>()
  ).results;
  const meta = (key: string) => rows.find((r) => r.key === key);
  const row = meta(SNAPSHOT_KEY);
  const recount = meta(FORMULA_KEY)?.etag !== FORMULA;
  if (recount) await recountAll(db);
  const age = Math.floor(Date.now() / 1000) - Number(row?.updated_at || 0);
  const stale = Number(meta(DIRTY_KEY)?.updated_at || 0) >= Number(row?.updated_at || 0) && age >= REBUILD_EVERY;

  if (row && row.payload_b64 && !stale && !recount) {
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

/** The first two are made on the spot, so nothing has to be prepared in the database. */
const NEAR_TABLES = [
  'CREATE TABLE IF NOT EXISTS near (id TEXT PRIMARY KEY, net TEXT NOT NULL, code TEXT NOT NULL, name TEXT NOT NULL, seen INTEGER NOT NULL)',
  'CREATE TABLE IF NOT EXISTS mail (n INTEGER PRIMARY KEY AUTOINCREMENT, dst TEXT NOT NULL, src TEXT NOT NULL, body TEXT NOT NULL, at INTEGER NOT NULL)',
  'CREATE INDEX IF NOT EXISTS idx_mail ON mail (dst, n)',
];
let nearReady = false;
/** One home has one IPv4 address, or one /64 of IPv6 */
function homeOf(ip: string): string {
  if (!ip.includes(':')) return ip;
  const g = ip.split('::')[0].split(':');
  return [0, 1, 2, 3].map((i) => parseInt(g[i] || '0', 16).toString(16)).join(':');
}

/** Nothing of this is kept: names and notes are gone after a minute, and the address is stored as a hash only. */
async function near(request: Request, env: Env): Promise<Response> {
  const ip = request.headers.get('CF-Connecting-IP') || '';
  if (tooMany(`near ${ip}`, 900)) return jsonResponse({ ok: false, error: 'slow_down' }, 429);
  let b: { key?: string; to?: string; body?: string; show?: string; code?: string; got?: number; has?: string; off?: boolean; world?: boolean };
  try {
    const text = await request.text();
    if (text.length > 120_000) return jsonResponse({ ok: false, error: 'too_big' }, 413);
    b = JSON.parse(text);
    if (!/^[0-9a-f]{24}$/.test(b.key || '')) throw new Error();
  } catch {
    return jsonResponse({ ok: false, error: 'invalid' }, 400);
  }
  const db = env.DB, now = Math.floor(Date.now() / 1000);
  if (!nearReady) await db.batch(NEAR_TABLES.map((q) => db.prepare(q)));
  nearReady = true;
  // The address of a mailbox is public, the key to it stays with its owner
  const id = (await sha256Hex(b.key!)).slice(0, 12), code = String(1000 + (parseInt(id.slice(0, 8), 16) % 9000));
  if (b.off) {
    await db.prepare('DELETE FROM near WHERE id = ?').bind(id).run();
    return jsonResponse({ ok: true });
  }
  if (typeof b.to === 'string' && typeof b.body === 'string') {
    let to: string | undefined = b.to;
    if (/^\d{4}$/.test(to)) to = (await db.prepare('SELECT id FROM near WHERE code = ? AND seen > ? ORDER BY seen DESC').bind(to, now - 40).first<{ id: string }>())?.id;
    if (!to || !/^[0-9a-f]{12}$/.test(to)) return jsonResponse({ ok: false, missing: true });
    await db.prepare('INSERT INTO mail (dst, src, body, at) VALUES (?, ?, ?, ?)').bind(to, id, b.body, now).run();
    return jsonResponse({ ok: true });
  }
  const got = Math.max(0, Math.floor(Number(b.got) || 0)), world = b.world === true, home = world ? 'world' : (await sha256Hex(`near ${homeOf(ip)}`)).slice(0, 16), first: D1PreparedStatement[] = [];
  if (got) first.push(db.prepare('DELETE FROM mail WHERE dst = ? AND n <= ?').bind(id, got));
  const flag = world ? sanitizeCountry('', request.cf?.country).replace(/./g, (c) => String.fromCodePoint(c.charCodeAt(0) + 127397)) + ' ' : '';
  if (typeof b.show === 'string') first.push(db.prepare('INSERT OR REPLACE INTO near (id, net, code, name, seen) VALUES (?, ?, ?, ?, ?)').bind(id, home, code, flag + sanitizeName(b.show, 18), now));
  if (Math.random() < 0.05) first.push(db.prepare('DELETE FROM near WHERE seen < ?').bind(now - 60), db.prepare('DELETE FROM mail WHERE at < ?').bind(now - 60));
  if (first.length) await db.batch(first);
  // Waits up to 12 seconds for something new, so a device asks five times a minute instead of every second
  for (let i = 0; i < 20; i++) {
    const [mail, list] = await db.batch([
      db.prepare('SELECT n, src, body FROM mail WHERE dst = ? AND n > ? ORDER BY n LIMIT 30').bind(id, got),
      // shortcut: the list of the world is read every 2.4 seconds to spare the free rows of D1; about ten people may wait all day, for more use a Durable Object
      ...(typeof b.show === 'string' && (!world || i % 4 === 0) ? [db.prepare('SELECT id, name FROM near WHERE net = ? AND id <> ? AND seen > ? ORDER BY id LIMIT 12').bind(home, id, now - 40)] : []),
    ]);
    const others = (list?.results || []) as Array<{ id: string; name: string }>;
    const changed = Boolean(list) && others.map((x) => x.id + x.name).join() !== (b.has || '');
    if (mail.results.length || changed || b.code !== code || i === 19) return jsonResponse({ ok: true, code, mail: mail.results, near: changed ? others : undefined });
    await new Promise((r) => setTimeout(r, 600));
  }
  return jsonResponse({ ok: true, code });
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
          'Cache-Control': 'public, max-age=30, stale-while-revalidate=120',
          ETag: `"${snap.etag}"`,
          'X-Snapshot-Bytes': String(snap.bytes.length),
          'X-Generated-At': String(snap.generatedAt),
        },
      });
      ctx.waitUntil(cache.put(cacheKey, response.clone()));
      return response;
    }

    if (request.method === 'POST' && path === '/near') return near(request, env);

    // 3. Offline-First Sync Endpoint (1 round trip: upsert scores + return fresh snapshot)
    if (request.method === 'POST' && path === '/sync') {
      if (tooMany(request.headers.get('CF-Connecting-IP') || '')) return jsonResponse({ ok: false, error: 'slow_down' }, 429);
      let body: SyncPayload;
      try {
        const text = await request.text();
        if (text.length > 4000) return jsonResponse({ ok: false, error: 'too_big' }, 413);
        body = JSON.parse(text) as SyncPayload;
        if (!body || typeof body !== 'object') throw new Error();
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
      const known = new Map(
        existing && rawScores.length
          ? (
              await env.DB.prepare('SELECT game_idx, wins, updated_at FROM scores WHERE player_id = ?')
                .bind(pid)
                .all<{ game_idx: number; wins: number; updated_at: number }>()
            ).results.map((r) => [Number(r.game_idx), r] as const)
          : []
      );

      for (const tuple of rawScores) {
        if (!Array.isArray(tuple) || tuple.length < 2) continue;
        const gameIdx = Math.floor(Number(tuple[0]));
        if (!isGame(gameIdx)) continue;

        const maxAllowed = GAME_MAX_SCORE[gameIdx] ?? 100000;
        const bestScore = Math.max(0, Math.min(maxAllowed, Math.floor(Number(tuple[1]) || 0)));
        const plays = Math.max(0, Math.min(200000, Math.floor(Number(tuple[3]) || 0)));
        // Nobody wins more matches than they played, or faster than a match can be played
        const before = known.get(gameIdx);
        const possible = before ? Number(before.wins) + 3 + Math.floor((now - Number(before.updated_at)) / FASTEST_WIN) : 5000;
        const wins = Math.max(0, Math.min(plays, possible, Math.floor(Number(tuple[2]) || 0)));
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

      // Many phones landing together share one rebuild. Each player already sees their own new rank
      // on their phone, counted from the snapshot they hold.
      if (upsertStmts.length > 0 || profileChanged) await setMeta(env.DB, DIRTY_KEY, '', now).run();
      const snap = await getCachedOrBuildSnapshot(env.DB);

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
