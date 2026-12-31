/**
 * PocketPlay Micro-Binary Global Leaderboard Codec ("PPLB" v1)
 *
 * Packs all games + Overall Planet Champion leaderboard + 32-bucket logarithmic
 * score histograms for millions-scale offline rank estimation into a single ~3-6 KB
 * binary file (lb.bin), with:
 *   - Shared deduplicated UTF-8 player dictionary (name + 2-letter country + 32-bit ID)
 *   - Descending delta-varint score encoding (1-2 bytes per leaderboard entry)
 *   - 32-bit bitmask sparse logarithmic histograms (~14 bytes per game for millions of players)
 *   - Zero external dependencies (runs identically on Cloudflare Workers & browsers)
 */

/** The place in this list is the number of the game on the server and never changes. '' = not a game. */
export const CANONICAL_GAME_IDS = [
  'stack',
  'game2048',
  'connect4',
  'checkers',
  '', // air hockey, taken out
  'breakout',
  'sudoku',
  'flow',
  'chess',
  'solitaire',
  'hearts',
  'tetris',
  'plane_shooter',
  'memory',
  'snake',
  'minesweeper',
  'xo',
  'uno',
  'crowd_rush',
  'oracle_runes',
  '', // ludo, taken out
  'battleship',
  '', // the tank game, taken out
  '', // 23 is the overall table
  'basra',
  'tripeaks',
  'tarneeb',
  'trix',
  'cake_shop',
  'mork',
] as const;

export type CanonicalGameId = (typeof CANONICAL_GAME_IDS)[number];

export const GAME_COUNT = CANONICAL_GAME_IDS.length;
export const OVERALL_TABLE_IDX = 23;
export const TOTAL_TABLES = GAME_COUNT;
export const RANKED_GAME_IDS = CANONICAL_GAME_IDS.filter(Boolean);
export const isGame = (idx: number): boolean => Boolean(CANONICAL_GAME_IDS[idx]);

/** Reference mastery score per game for fair cross-game Overall Planet Points (0..1000/game) */
export const GAME_MASTER_SCALE: readonly number[] = [
  50,     // stack
  20000,  // game2048 (about what reaching 2048 gives)
  300,    // connect4 (hard computer)
  300,    // checkers
  0,
  3000,   // breakout
  900,    // sudoku
  1000,   // flow
  300,    // chess
  1500,   // solitaire
  45,     // hearts
  10000,  // tetris
  12000,  // plane_shooter
  1000,   // memory
  600,    // snake
  450,    // minesweeper
  300,    // xo
  300,    // uno
  15000,  // crowd_rush
  800,    // oracle_runes
  0,
  450,    // battleship
  0,
  0,
  300,    // basra
  800,    // tripeaks
  300,    // tarneeb
  300,    // trix
  900,    // cake_shop
  300,    // mork
];

/** Realistic anti-cheat upper bounds per game */
/** The most a game can really give. Anything above is not a real score. */
export const GAME_MAX_SCORE: readonly number[] = [
  2000,    // stack
  500000,  // game2048
  300,     // connect4
  300,     // checkers
  0,
  200000,  // breakout
  1000,    // sudoku
  5000,    // flow
  300,     // chess
  5000,    // solitaire
  50,      // hearts
  1000000, // tetris
  1000000, // plane_shooter
  1300,    // memory
  12000,   // snake
  500,     // minesweeper
  300,     // xo
  300,     // uno
  1000000, // crowd_rush
  1000,    // oracle_runes
  0,
  1500,    // battleship
  0,
  0,
  300,     // basra
  1000,    // tripeaks
  300,     // tarneeb
  300,     // trix
  3000,    // cake_shop
  300,     // mork
];

export function gameIdToIndex(gameId: string): number {
  return gameId ? (CANONICAL_GAME_IDS as readonly string[]).indexOf(gameId) : -1;
}

/**
 * Computes a fair normalized score (0..1000 per game)
 * so every game contributes meaningfully to the Overall Planet Leaderboard.
 */
export function computeGameMasteryPoints(gameIdx: number, bestScore: number, wins: number): number {
  if (!isGame(gameIdx)) return 0;
  const s = Math.max(0, Math.floor(bestScore));
  const w = Math.max(0, Math.floor(wins));
  if (s === 0 && w === 0) return 0;
  const scale = GAME_MASTER_SCALE[gameIdx] || 1000;
  // Square root: an easy win is worth clearly less than a hard one, and the first steps still count
  const scorePart = Math.min(750, Math.round(Math.sqrt(s / scale) * 750));
  const winPart = Math.min(250, w * 25);
  return Math.min(1000, scorePart + winPart);
}

export function computeOverallPlanetScore(
  entries: Iterable<{ gameIdx: number; bestScore: number; wins: number }>
): { score: number; wins: number } {
  let totalScore = 0;
  let totalWins = 0;
  for (const e of entries) {
    if (!isGame(e.gameIdx)) continue;
    totalScore += computeGameMasteryPoints(e.gameIdx, e.bestScore, e.wins);
    totalWins += Math.max(0, Math.floor(e.wins));
  }
  return { score: totalScore, wins: totalWins };
}

/** Maps any non-negative integer score to a 0..31 logarithmic bucket */
export function scoreToBucket(score: number): number {
  const s = Math.max(0, Math.floor(score));
  if (s === 0) return 0;
  return Math.min(31, Math.floor(Math.log2(s + 1)));
}

export interface DictPlayer {
  id32: number; // unsigned 32-bit public ID
  country: string; // 2-letter uppercase ISO code (e.g. "KW", "SA", "UN")
  name: string;
}

export interface RankedEntry {
  playerIdx: number; // index into snapshot.players
  score: number;
  wins: number;
}

export interface GameRankTable {
  totalPlayers: number;
  top: RankedEntry[]; // sorted descending by score
  histogram: number[]; // length 32, counts per log2 bucket
}

export interface LeaderboardSnapshot {
  version: number;
  generatedAt: number; // Unix seconds
  totalUniquePlayers: number;
  players: DictPlayer[];
  tables: GameRankTable[]; // same numbers as CANONICAL_GAME_IDS, 23 = overall
}

const MAGIC_0 = 0x50; // 'P'
const MAGIC_1 = 0x50; // 'P'
const MAGIC_2 = 0x4c; // 'L'
const MAGIC_3 = 0x42; // 'B'
const FORMAT_VERSION = 1;

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

class ByteWriter {
  private buf: Uint8Array;
  private len = 0;

  constructor(initialCapacity = 2048) {
    this.buf = new Uint8Array(initialCapacity);
  }

  private ensure(extra: number) {
    if (this.len + extra <= this.buf.length) return;
    let nextCap = this.buf.length * 2;
    while (nextCap < this.len + extra) nextCap *= 2;
    const next = new Uint8Array(nextCap);
    next.set(this.buf.subarray(0, this.len));
    this.buf = next;
  }

  writeU8(v: number) {
    this.ensure(1);
    this.buf[this.len++] = v & 0xff;
  }

  writeU32(v: number) {
    this.ensure(4);
    const u = v >>> 0;
    this.buf[this.len++] = (u >>> 24) & 0xff;
    this.buf[this.len++] = (u >>> 16) & 0xff;
    this.buf[this.len++] = (u >>> 8) & 0xff;
    this.buf[this.len++] = u & 0xff;
  }

  writeVarint(v: number) {
    let n = Math.max(0, Math.floor(v));
    this.ensure(8);
    while (n >= 0x80) {
      this.buf[this.len++] = (n & 0x7f) | 0x80;
      n = Math.floor(n / 128);
    }
    this.buf[this.len++] = n & 0x7f;
  }

  writeBytes(bytes: Uint8Array) {
    this.ensure(bytes.length);
    this.buf.set(bytes, this.len);
    this.len += bytes.length;
  }

  toUint8Array(): Uint8Array {
    return this.buf.slice(0, this.len);
  }
}

class ByteReader {
  private pos = 0;
  private readonly view: Uint8Array;

  constructor(view: Uint8Array) {
    this.view = view;
  }

  readU8(): number {
    if (this.pos >= this.view.length) throw new Error('Unexpected EOF (u8)');
    return this.view[this.pos++];
  }

  readU32(): number {
    if (this.pos + 4 > this.view.length) throw new Error('Unexpected EOF (u32)');
    const b0 = this.view[this.pos++];
    const b1 = this.view[this.pos++];
    const b2 = this.view[this.pos++];
    const b3 = this.view[this.pos++];
    return (((b0 << 24) | (b1 << 16) | (b2 << 8) | b3) >>> 0);
  }

  readVarint(): number {
    let result = 0;
    let multiplier = 1;
    for (let i = 0; i < 8; i++) {
      const b = this.readU8();
      result += (b & 0x7f) * multiplier;
      if ((b & 0x80) === 0) return result;
      multiplier *= 128;
    }
    throw new Error('Malformed varint');
  }

  readBytes(len: number): Uint8Array {
    if (this.pos + len > this.view.length) throw new Error('Unexpected EOF (bytes)');
    const slice = this.view.subarray(this.pos, this.pos + len);
    this.pos += len;
    return slice;
  }
}

/** Encodes a LeaderboardSnapshot into the ultra-compact PPLB v1 binary buffer */
export function encodeLeaderboardSnapshot(snap: LeaderboardSnapshot): Uint8Array {
  const w = new ByteWriter(Math.max(512, snap.players.length * 16 + snap.tables.length * 120));

  // Header
  w.writeU8(MAGIC_0);
  w.writeU8(MAGIC_1);
  w.writeU8(MAGIC_2);
  w.writeU8(MAGIC_3);
  w.writeU8(FORMAT_VERSION);
  w.writeU32(snap.generatedAt >>> 0);
  w.writeVarint(snap.totalUniquePlayers);
  w.writeU8(snap.tables.length);

  // Deduplicated Player Dictionary
  w.writeVarint(snap.players.length);
  for (const p of snap.players) {
    w.writeU32(p.id32 >>> 0);
    const cc = (p.country || 'UN').toUpperCase().replace(/[^A-Z]/g, '').padEnd(2, 'U').slice(0, 2);
    w.writeU8(cc.charCodeAt(0));
    w.writeU8(cc.charCodeAt(1));
    const nameBytes = textEncoder.encode(p.name.slice(0, 16));
    const clampedLen = Math.min(64, nameBytes.length);
    w.writeU8(clampedLen);
    w.writeBytes(nameBytes.subarray(0, clampedLen));
  }

  // Per-game compact tables
  for (const t of snap.tables) {
    w.writeVarint(t.totalPlayers);
    const topCount = Math.min(255, t.top.length);
    w.writeU8(topCount);

    let prevScore = 0;
    for (let i = 0; i < topCount; i++) {
      const e = t.top[i];
      w.writeVarint(e.playerIdx);
      const score = Math.max(0, Math.floor(e.score));
      if (i === 0) {
        w.writeVarint(score);
        prevScore = score;
      } else {
        const delta = Math.max(0, prevScore - score);
        w.writeVarint(delta);
        prevScore = prevScore - delta;
      }
      w.writeVarint(Math.max(0, Math.floor(e.wins)));
    }

    // Sparse 32-bucket bitmask histogram
    let mask = 0;
    for (let b = 0; b < 32; b++) {
      if ((t.histogram[b] || 0) > 0) {
        mask = (mask | (1 << b)) >>> 0;
      }
    }
    w.writeU32(mask);
    for (let b = 0; b < 32; b++) {
      if (((mask >>> b) & 1) === 1) {
        w.writeVarint(t.histogram[b]);
      }
    }
  }

  return w.toUint8Array();
}

/** Decodes a PPLB v1 binary buffer back into a LeaderboardSnapshot */
export function decodeLeaderboardSnapshot(bytes: Uint8Array): LeaderboardSnapshot {
  const r = new ByteReader(bytes);
  if (
    r.readU8() !== MAGIC_0 ||
    r.readU8() !== MAGIC_1 ||
    r.readU8() !== MAGIC_2 ||
    r.readU8() !== MAGIC_3
  ) {
    throw new Error('Invalid PPLB magic header');
  }
  const version = r.readU8();
  if (version !== FORMAT_VERSION) {
    throw new Error(`Unsupported PPLB version: ${version}`);
  }
  const generatedAt = r.readU32();
  const totalUniquePlayers = r.readVarint();
  const tableCount = r.readU8();

  const playerCount = r.readVarint();
  const players: DictPlayer[] = new Array(playerCount);
  for (let i = 0; i < playerCount; i++) {
    const id32 = r.readU32();
    const c0 = r.readU8();
    const c1 = r.readU8();
    const country = String.fromCharCode(c0, c1);
    const nameLen = r.readU8();
    const name = textDecoder.decode(r.readBytes(nameLen));
    players[i] = { id32, country, name };
  }

  const tables: GameRankTable[] = new Array(tableCount);
  for (let g = 0; g < tableCount; g++) {
    const totalPlayers = r.readVarint();
    const topCount = r.readU8();
    const top: RankedEntry[] = new Array(topCount);
    let prevScore = 0;
    for (let i = 0; i < topCount; i++) {
      const playerIdx = r.readVarint();
      const rawScore = r.readVarint();
      const score = i === 0 ? rawScore : Math.max(0, prevScore - rawScore);
      prevScore = score;
      const wins = r.readVarint();
      top[i] = { playerIdx, score, wins };
    }
    const mask = r.readU32();
    const histogram = new Array<number>(32).fill(0);
    for (let b = 0; b < 32; b++) {
      if (((mask >>> b) & 1) === 1) {
        histogram[b] = r.readVarint();
      }
    }
    tables[g] = { totalPlayers, top, histogram };
  }

  return {
    version,
    generatedAt,
    totalUniquePlayers,
    players,
    tables,
  };
}

export interface EstimatedRankInfo {
  rank: number;
  totalPlayers: number;
  topPercent: number; // e.g., 5 means "Top 5%"
  inTopList: boolean;
  exact: boolean;
  nextRival?: {
    rank: number;
    name: string;
    country: string;
    scoreNeeded: number;
    /** Same score: this many more wins decide it. */
    winsNeeded?: number;
  };
  justPassed?: {
    name: string;
    country: string;
  };
}

/**
 * Instantly estimates or computes the player's global rank & percentile OFFLINE
 * using the exact Top-50 table + 32-bucket logarithmic histogram.
 */
export function estimateGlobalRank(
  snap: LeaderboardSnapshot | null,
  tableIdx: number,
  myScore: number,
  myId32: number,
  myWins = 0
): EstimatedRankInfo | null {
  if (!snap || tableIdx < 0 || tableIdx >= snap.tables.length) return null;
  const table = snap.tables[tableIdx];
  const score = Math.max(0, Math.floor(myScore));
  if (score <= 0 && table.totalPlayers === 0) return null;

  // Check if player is already present in the Top-50 list
  const existingIdx = table.top.findIndex((e) => snap.players[e.playerIdx]?.id32 === myId32);
  const alreadyIncluded = existingIdx >= 0;

  // Effective list without old self entry (in case we beat our own record offline!)
  const others = alreadyIncluded
    ? table.top.filter((_, idx) => idx !== existingIdx)
    : table.top;

  const effectiveTotal = Math.max(1, alreadyIncluded ? table.totalPlayers : table.totalPlayers + (score > 0 ? 1 : 0));

  // If no one else is on the board yet and we have a score > 0, we're #1!
  if (others.length === 0) {
    if (score <= 0) return null;
    return {
      rank: 1,
      totalPlayers: effectiveTotal,
      topPercent: 1,
      inTopList: true,
      exact: true,
    };
  }

  // Check if myScore lands inside the Top-N exact zone
  // Same order as the server: score, then wins, then who got there first.
  const insertPos = others.findIndex((e, i) =>
    score !== e.score ? score > e.score : myWins !== e.wins ? myWins > e.wins : alreadyIncluded && i >= existingIdx
  );
  const fitsTop =
    insertPos !== -1 ||
    others.length < 50 ||
    (alreadyIncluded && score >= table.top[existingIdx].score);

  if (fitsTop && score > 0) {
    const rankIdx = insertPos === -1 ? others.length : insertPos;
    const rank = rankIdx + 1;
    const prevRival = rankIdx > 0 ? others[rankIdx - 1] : null;
    const passedRival = rankIdx < others.length ? others[rankIdx] : null;

    return {
      rank,
      totalPlayers: Math.max(effectiveTotal, rank),
      topPercent: Math.max(1, Math.min(100, Math.ceil((rank / Math.max(effectiveTotal, rank)) * 100))),
      inTopList: true,
      exact: true,
      nextRival:
        prevRival && snap.players[prevRival.playerIdx]
          ? {
              rank: rankIdx,
              name: snap.players[prevRival.playerIdx].name,
              country: snap.players[prevRival.playerIdx].country,
              scoreNeeded: Math.max(1, prevRival.score - score + 1),
              winsNeeded: prevRival.score === score ? Math.max(1, prevRival.wins - myWins + 1) : undefined,
            }
          : undefined,
      justPassed:
        passedRival && snap.players[passedRival.playerIdx] && score > passedRival.score
          ? {
              name: snap.players[passedRival.playerIdx].name,
              country: snap.players[passedRival.playerIdx].country,
            }
          : undefined,
    };
  }

  if (score <= 0) {
    return null;
  }

  // Below Top-50: use the 32-bucket logarithmic histogram for millions-scale exact estimation!
  const myBucket = scoreToBucket(score);
  let strictlyHigher = 0;
  for (let b = myBucket + 1; b < 32; b++) {
    strictlyHigher += table.histogram[b] || 0;
  }
  const sameBucketCount = table.histogram[myBucket] || 0;
  if (sameBucketCount > 0) {
    const lo = myBucket === 0 ? 0 : Math.pow(2, myBucket) - 1;
    const hi = Math.pow(2, myBucket + 1) - 2;
    const fracAbove = hi > lo ? Math.max(0, Math.min(1, (hi - score) / (hi - lo))) : 0.5;
    strictlyHigher += Math.round(sameBucketCount * fracAbove);
  }

  const floorRank = others.length + 1;
  const estRank = Math.max(floorRank, Math.min(effectiveTotal, strictlyHigher + 1));
  const lastTop = others[others.length - 1];

  return {
    rank: estRank,
    totalPlayers: Math.max(effectiveTotal, estRank),
    topPercent: Math.max(1, Math.min(100, Math.ceil((estRank / Math.max(effectiveTotal, estRank)) * 100))),
    inTopList: false,
    exact: false,
    nextRival:
      lastTop && snap.players[lastTop.playerIdx]
        ? {
            rank: others.length,
            name: snap.players[lastTop.playerIdx].name,
            country: snap.players[lastTop.playerIdx].country,
            scoreNeeded: Math.max(1, lastTop.score - score + 1),
          }
        : undefined,
  };
}

/** "12 points to pass Sami (#3)" */
export function rivalText(r: NonNullable<EstimatedRankInfo['nextRival']>, ar: boolean): string {
  const n = (r.winsNeeded || r.scoreNeeded).toLocaleString();
  if (ar) return `باقي ${n} ${r.winsNeeded ? 'فوز' : 'نقطة'} لتجاوز ${r.name} (#${r.rank})`;
  return `${n} ${r.winsNeeded ? 'wins' : 'pts'} to pass ${r.name} (#${r.rank})`;
}

/** Converts a 2-letter ISO country code ("KW", "SA") into its flag emoji (🇰🇼, 🇸🇦) */
export function countryToFlag(code: string): string {
  const cc = (code || '').toUpperCase();
  if (!/^[A-Z]{2}$/.test(cc) || cc === 'UN') return '🌍';
  const A = 0x1f1e6;
  return String.fromCodePoint(A + cc.charCodeAt(0) - 65, A + cc.charCodeAt(1) - 65);
}

/** Safe Base64 helpers that work in both Workers and browsers */
export function uint8ToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

export function base64ToUint8(b64: string): Uint8Array {
  const binary = atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}
