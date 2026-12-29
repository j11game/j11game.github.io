/**
 * Small chess brain: 0x88 board, make/unmake, alpha-beta with quiet search and a time limit.
 * Pieces: 1 pawn, 2 knight, 3 bishop, 4 rook, 5 queen, 6 king. White is positive.
 */
interface Sq {
  type: string;
  color: 'w' | 'b';
  hasMoved?: boolean;
  ep?: boolean;
}
export type AiMove = { from: [number, number]; to: [number, number] };

const N = [-33, -31, -18, -14, 14, 18, 31, 33];
const D = [-17, -15, 15, 17];
const S = [-16, 16, -1, 1];
const K = [...D, ...S];
const VAL = [0, 100, 320, 332, 500, 900, 20000];
const B = new Int8Array(128);
let ep = -1;
let rights = 0; // 1 white king side, 2 white queen side, 4 black king side, 8 black queen side
let mat = 0;
let heavy = 0;

// Which castling rights survive when a square is left or captured on.
const KEEP = new Uint8Array(128).fill(15);
KEEP[116] = 12; KEEP[119] = 14; KEEP[112] = 13; KEEP[4] = 3; KEEP[7] = 11; KEEP[0] = 7;

const mid = (sq: number) => 7 - Math.abs((sq >> 4) * 2 - 7) / 2 - Math.abs((sq & 7) * 2 - 7) / 2;

/** Value of a piece on a square, seen from its owner. */
function place(p: number, sq: number, white: boolean): number {
  const row = white ? 7 - (sq >> 4) : sq >> 4; // 0 = own back row
  const col = sq & 7;
  if (p === 1) return VAL[1] + (row - 1) * (row > 3 ? 11 : 4) + (col > 1 && col < 6 ? row * 4 : 0) + (row === 1 && (col === 3 || col === 4) ? -14 : 0);
  if (p === 2) return VAL[2] + mid(sq) * 9 - 30;
  if (p === 3) return VAL[3] + mid(sq) * 5 - 12 - (row === 0 ? 12 : 0);
  if (p === 4) return VAL[4] + (row === 6 ? 20 : 0) + (col === 3 || col === 4 ? 6 : 0);
  if (p === 5) return VAL[5] + mid(sq) * 2;
  return VAL[6] + (heavy > 2600 ? (row === 0 ? (col > 5 || col < 3 ? 32 : 0) : -row * 24) : mid(sq) * 9);
}

const score = (p: number, sq: number) => (p > 0 ? place(p, sq, true) : -place(-p, sq, false));

function attacked(sq: number, by: number): boolean {
  for (const d of N) if (!((sq + d) & 136) && B[sq + d] === 2 * by) return true;
  for (const d of K) if (!((sq + d) & 136) && B[sq + d] === 6 * by) return true;
  if (!((sq + by * 15) & 136) && B[sq + by * 15] === by) return true;
  if (!((sq + by * 17) & 136) && B[sq + by * 17] === by) return true;
  for (const [dirs, p] of [[D, 3], [S, 4]] as const) {
    for (const d of dirs) {
      let t = sq + d;
      while (!(t & 136) && !B[t]) t += d;
      if (!(t & 136) && (B[t] === p * by || B[t] === 5 * by)) return true;
    }
  }
  return false;
}

/** Move = from | to << 7 | kind << 14. Kinds: 1 two steps, 2 en passant, 3 castle, 4 promotion. */
function gen(side: number, capturesOnly: boolean): number[] {
  const out: number[] = [];
  for (let f = 0; f < 120; f++) {
    if (f & 136) { f += 7; continue; }
    const p = B[f] * side;
    if (p <= 0) continue;
    if (p === 1) {
      const up = -16 * side;
      const promo = ((f + up) >> 4) % 7 === 0 ? 4 : 0;
      if (!B[f + up] && (!capturesOnly || promo)) {
        out.push(f | ((f + up) << 7) | (promo << 14));
        if (f >> 4 === (side > 0 ? 6 : 1) && !B[f + 2 * up]) out.push(f | ((f + 2 * up) << 7) | (1 << 14));
      }
      for (const d of [up - 1, up + 1]) {
        const t = f + d;
        if (t & 136) continue;
        if (B[t] * side < 0) out.push(f | (t << 7) | (promo << 14));
        else if (t === ep) out.push(f | (t << 7) | (2 << 14));
      }
      continue;
    }
    const slide = p > 2 && p < 6;
    for (const d of p === 2 ? N : p === 3 ? D : p === 4 ? S : K) {
      for (let t = f + d; !(t & 136); t += d) {
        const q = B[t] * side;
        if (q > 0) break;
        if (q < 0 || !capturesOnly) out.push(f | (t << 7));
        if (q || !slide) break;
      }
    }
    if (p === 6 && !capturesOnly) {
      const r = side > 0 ? rights : rights >> 2;
      if (r & 1 && !B[f + 1] && !B[f + 2] && !attacked(f, -side) && !attacked(f + 1, -side)) out.push(f | ((f + 2) << 7) | (3 << 14));
      if (r & 2 && !B[f - 1] && !B[f - 2] && !B[f - 3] && !attacked(f, -side) && !attacked(f - 1, -side)) out.push(f | ((f - 2) << 7) | (3 << 14));
    }
  }
  return out;
}

function put(sq: number, p: number) {
  if (B[sq]) mat -= score(B[sq], sq);
  B[sq] = p;
  if (p) mat += score(p, sq);
}

function make(m: number): () => void {
  const f = m & 127, t = (m >> 7) & 127, kind = m >> 14;
  const p = B[f], c = B[t], oldEp = ep, oldR = rights, oldMat = mat;
  const side = p > 0 ? 1 : -1;
  put(t, kind === 4 ? 5 * side : p);
  put(f, 0);
  if (kind === 2) put(t + 16 * side, 0);
  if (kind === 3) {
    const [rf, rt] = t > f ? [t + 1, t - 1] : [t - 2, t + 1];
    put(rt, B[rf]);
    put(rf, 0);
  }
  ep = kind === 1 ? (f + t) >> 1 : -1;
  rights &= KEEP[f] & KEEP[t];
  return () => {
    B[f] = p;
    B[t] = c;
    if (kind === 2) B[t + 16 * side] = -side;
    if (kind === 3) {
      const [rf, rt] = t > f ? [t + 1, t - 1] : [t - 2, t + 1];
      B[rf] = B[rt];
      B[rt] = 0;
    }
    ep = oldEp;
    rights = oldR;
    mat = oldMat;
  };
}

const kingOf = (side: number) => B.indexOf(6 * side);
const gain = (m: number) => {
  const c = Math.abs(B[(m >> 7) & 127]);
  return (c ? VAL[c] * 10 - VAL[Math.abs(B[m & 127])] / 10 : 0) + (m >> 14 === 4 ? 9000 : 0);
};

let end = 0;
let nodes = 0;
let stop = false;
let killers: number[] = [];

function search(side: number, depth: number, a: number, b: number, ply: number): number {
  if ((++nodes & 1023) === 0 && performance.now() > end) stop = true;
  if (stop) return 0;
  const check = attacked(kingOf(side), -side);
  if (check && ply < 24) depth++;
  const quiet = depth <= 0;
  if (quiet) {
    const v = mat * side;
    if (v >= b) return v;
    if (v > a) a = v;
  }
  const list = gen(side, quiet);
  const killer = killers[ply];
  const key = new Map(list.map((m) => [m, m === killer ? 500 : gain(m)]));
  list.sort((x, y) => key.get(y)! - key.get(x)!);
  let any = false;
  for (const m of list) {
    const undo = make(m);
    if (attacked(kingOf(side), -side)) { undo(); continue; }
    any = true;
    const v = -search(-side, depth - 1, -b, -a, ply + 1);
    undo();
    if (stop) return 0;
    if (v > a) {
      a = v;
      if (a >= b) {
        killers[ply] = m;
        break;
      }
    }
  }
  if (!any && !quiet) return check ? ply - 30000 : 0;
  return a;
}

/** Best move for `color`. Level sets how far it looks and how often it slips. */
export function chessMove(board: (Sq | null)[][], color: 'w' | 'b', level: 'easy' | 'medium' | 'hard' | 'best', ms = 700): AiMove | null {
  B.fill(0);
  ep = -1;
  rights = 0;
  heavy = 0;
  const at = (r: number, c: number, t: string) => {
    const s = board[r][c];
    return !!s && s.type === t && s.color === (r ? 'w' : 'b') && !s.hasMoved;
  };
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
    const s = board[r][c];
    if (!s) continue;
    const p = ' pnbrqk'.indexOf(s.type);
    B[r * 16 + c] = s.color === 'w' ? p : -p;
    if (p > 1 && p < 6) heavy += VAL[p];
    if (s.ep) ep = (r + (s.color === 'w' ? 1 : -1)) * 16 + c;
  }
  if (at(7, 4, 'k')) rights |= (at(7, 7, 'r') ? 1 : 0) | (at(7, 0, 'r') ? 2 : 0);
  if (at(0, 4, 'k')) rights |= (at(0, 7, 'r') ? 4 : 0) | (at(0, 0, 'r') ? 8 : 0);
  mat = 0;
  for (let i = 0; i < 120; i++) if (!(i & 136) && B[i]) mat += score(B[i], i);

  const side = color === 'w' ? 1 : -1;
  // Easy is there to be beaten: it leaves pieces hanging and hardly ever sees a mate.
  const slip = { easy: 850, medium: 300, hard: 45, best: 6 }[level];
  const deepest = { easy: 1, medium: 1, hard: 2, best: 30 }[level];
  end = performance.now() + ms;
  nodes = 0;
  stop = false;
  killers = [];

  let order = gen(side, false)
    .filter((m) => {
      const undo = make(m);
      const ok = !attacked(kingOf(side), -side);
      undo();
      return ok;
    })
    .map((m) => ({ m, v: gain(m), r: Math.random() * slip }));
  if (!order.length) return null;
  order.sort((x, y) => y.v - x.v);
  for (let d = 1; d <= deepest; d++) {
    let a = -Infinity;
    for (const o of order) {
      const undo = make(o.m);
      const low = level === 'best' ? a - slip : -Infinity;
      let v = -search(-side, d - 1, -Infinity, -low, 1);
      if (level === 'easy') v = Math.min(v, 300);
      undo();
      if (stop) break;
      o.v = v + o.r;
      if (o.v > a) a = o.v;
    }
    if (stop) break;
    order = order.sort((x, y) => y.v - x.v);
    if (a > 29000) break;
  }
  const m = order[level === 'easy' && Math.random() < 0.25 ? Math.floor(Math.random() * order.length) : 0].m;
  const f = m & 127, t = (m >> 7) & 127;
  return { from: [f >> 4, f & 7], to: [t >> 4, t & 7] };
}
