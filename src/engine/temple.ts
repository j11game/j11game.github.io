/**
 * Rules of the temple: walk, climb one step, lift a stone, put it down, step on the switch.
 * The same rules drive the game, the solver and the check that tells a stuck player so.
 * A place is one number: row * 16 + column.
 */
export type Act = 'L' | 'R' | 'GL' | 'GR' | 'T';
export interface Sim { p: number; dir: -1 | 1; carry: boolean; open: boolean; stones: number[] }
export interface Board { cells: string; exit: number; start: Sim }
export interface Step { s: Sim; moved: boolean; won: boolean; toggled?: boolean; jammed?: boolean; lifted?: number; dropped?: number; climbed?: boolean; fell?: number; falls: [from: number, to: number][] }

/** `#` wall, `M` stone, `B` gate shut until the switch, `b` gate open until the switch, `S` switch, `E` door, `P` player. */
export function readBoard(rows: string[]): Board {
  const all = rows.join(''), stones: number[] = [];
  [...all].forEach((c, i) => c === 'M' && stones.push(i));
  return { cells: all.replace(/[MP]/g, '.'), exit: all.indexOf('E'), start: { p: all.indexOf('P'), dir: 1, carry: false, open: false, stones } };
}

const occ = new Uint8Array(256);
let cells = '', open = false;
const solid = (i: number) => {
  if (i < 0) return true;
  const c = cells[i];
  return c === '#' || (c === 'B' && !open) || (c === 'b' && open) || occ[i] === 1;
};

export function canLift(b: Board, s: Sim, d: number): boolean {
  if (s.carry) return false;
  cells = b.cells;
  open = s.open;
  for (const i of s.stones) occ[i] = 1;
  const ok = occ[s.p + d] === 1 && !solid(s.p + d - 16) && !solid(s.p - 16);
  for (const i of s.stones) occ[i] = 0;
  return ok;
}

export function step(b: Board, s: Sim, a: Act): Step {
  cells = b.cells;
  open = s.open;
  let { p, dir, carry } = s;
  const from = p, r: Step = { s, moved: false, won: false, falls: [] };
  let stones = s.stones;
  for (const i of stones) occ[i] = 1;
  const sink = () => {
    const y = p;
    while (!solid(p + 16)) p += 16;
    if (p > y) r.fell = (r.fell || 0) + (p - y) / 16;
  };
  const settle = () => {
    // From the bottom up, so a whole pile comes down together
    const next = [...stones].sort((x, y) => y - x).map((i) => {
      let t = i;
      occ[i] = 0;
      while (!solid(t + 16)) t += 16;
      occ[t] = 1;
      if (t !== i) r.falls.push([i, t]);
      return t;
    });
    stones = next.sort((x, y) => x - y);
  };
  const flip = () => {
    // A gate never shuts on a stone or on the player
    const shut = open ? 'B' : 'b';
    if ([p, carry ? p - 16 : p, ...stones].some((i) => cells[i] === shut)) {
      r.jammed = true;
      return;
    }
    open = !open;
    r.toggled = true;
    settle();
    sink();
  };

  if (a === 'T') {
    if (cells[p] === 'S' && !carry) flip();
  } else {
    dir = a.endsWith('L') ? -1 : 1;
    const f = p + dir;
    if (a.length === 1) {
      if (!solid(f)) {
        if (!carry || !solid(f - 16)) {
          p = f;
          sink();
        }
      } else if (!solid(f - 16) && !solid(p - 16) && (!carry || (!solid(f - 32) && !solid(p - 32)))) {
        p = f - 16;
        r.climbed = true;
      }
      if (p !== from && cells[p] === 'S') flip();
    } else if (carry) {
      if (!solid(f - 16)) {
        let t = f - 16;
        while (!solid(t + 16)) t += 16;
        carry = false;
        r.dropped = t;
        occ[t] = 1;
        stones = [...stones, t].sort((x, y) => x - y);
      }
    } else if (occ[f] && !solid(f - 16) && !solid(p - 16)) {
      occ[f] = 0;
      stones = stones.filter((i) => i !== f);
      carry = true;
      r.lifted = f;
    }
  }
  for (const i of stones) occ[i] = 0;
  r.moved = p !== from || carry !== s.carry || open !== s.open;
  r.s = { p, dir, carry, open, stones };
  r.won = p === b.exit;
  return r;
}

const ACTS: Act[] = ['L', 'R', 'GL', 'GR', 'T'];
const keyOf = (s: Sim) => String.fromCharCode(s.p + (s.open ? 256 : 0) + (s.carry ? 512 : 0), ...s.stones);

/**
 * Shortest way to the door, in small bites so the picture never stops.
 * Ends with the moves, with null when there is no way out any more, or with undefined when it gave up.
 */
export function* solve(b: Board, from: Sim, most = 250000): Generator<number, Act[] | null | undefined> {
  const seen = new Set([keyOf(from)]), list = [from], back = [-1], by: Act[] = ['T'];
  for (let i = 0; i < list.length; i++) {
    if (i % 400 === 399) yield i;
    if (list.length > most) return undefined;
    for (const a of ACTS) {
      if (a === 'T' && b.cells[list[i].p] !== 'S') continue;
      const r = step(b, list[i], a);
      if (!r.moved) continue;
      if (r.won) {
        const way = [a];
        for (let k = i; k > 0; k = back[k]) way.push(by[k]);
        return way.reverse();
      }
      const k = keyOf(r.s);
      if (seen.has(k)) continue;
      seen.add(k);
      list.push(r.s);
      back.push(i);
      by.push(a);
    }
  }
  return null;
}
