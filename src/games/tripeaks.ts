import { seeded } from '../engine/seeded';
import { newPack, type Card } from './cards';

/** Up & Down: take every open card that is one higher or one lower than the last. Always solvable. */
export interface Peak { card: Card; x: number; y: number; row: number }
export interface Climb { n: number; cards: Peak[]; stock: Card[]; waste: Card[]; run: number; score: number; best: number }
export const LAST = 300;

const row = (from: number, count: number, step = 1) => Array.from({ length: count }, (_, i) => from + i * step);
/** Shapes: every line lies over the one before it. All are at most seven cards wide, to stay big on a phone. */
const SHAPES: number[][][] = [
  [[2, 4], [1.5, 2.5, 3.5, 4.5], row(1, 5), row(0.5, 6)],
  [[1, 5], [0.5, 1.5, 4.5, 5.5], row(0, 7), row(0.5, 6)],
  [[3], [2.5, 3.5], row(2, 3), row(1.5, 4), row(1, 5), row(0.5, 6)],
  [[0, 3, 6], [0.5, 2.5, 3.5, 5.5], row(0, 7), row(0.5, 6), [1, 3, 5]],
  [row(0, 7), row(0, 7), row(0, 7)],
  [[1.5, 4.5], [1, 2, 4, 5], row(0.5, 6), row(0, 7), row(0.5, 6)],
  [row(0.5, 6), row(1, 5), row(1.5, 4), row(1, 5), row(0.5, 6)],
  [row(0, 7), row(0, 7), row(0, 7), row(0, 7)],
  [[3], [2, 3, 4], row(1, 5), row(0, 7), row(1, 5), [2, 3, 4], [3]],
  [[0, 2, 4, 6], [0.5, 2.5, 3.5, 5.5], [0, 1, 2, 4, 5, 6], [0.5, 1.5, 3, 4.5, 5.5], row(0, 7)],
];
/** Cards that lie on this one and must go first */
const over = (a: Peak, b: Peak) => b.row > a.row && Math.abs(a.x - b.x) < 0.98 && b.y - a.y < 1.3;
export const isFree = (p: Peak, all: Peak[]) => !all.some((o) => over(p, o));
export const near = (a: Card, b: Card) => [1, 12].includes(Math.abs(a.value - b.value));

/** How often a careless player clears this deal. Above zero means there surely is a way. Fewer than 32 cards, so one number says which are gone. */
function luck(cards: Peak[], stock: Card[], rnd: () => number, tries: number): number {
  const count = cards.length, value = cards.map((p) => p.card.value), all = 2 ** count - 1, can = new Uint8Array(count);
  const on = cards.map((p) => cards.reduce((m, o, i) => (over(p, o) ? m | (1 << i) : m), 0));
  let won = 0;
  for (let t = 0; t < tries; t++) {
    let gone = 0, k = stock.length - 1, top = stock[k--].value;
    while (gone !== all) {
      let n = 0;
      for (let i = 0; i < count; i++) {
        const d = Math.abs(value[i] - top);
        if ((d === 1 || d === 12) && !(gone & (1 << i)) && (gone & on[i]) === on[i]) can[n++] = i;
      }
      if (n) {
        const i = can[Math.floor(rnd() * n)];
        gone |= 1 << i;
        top = value[i];
      } else if (k < 0) break;
      else top = stock[k--].value;
    }
    if (gone === all) won++;
  }
  return won / tries;
}

export function buildLevel(n: number): Climb {
  const shape = SHAPES[(n - 1) % SHAPES.length], rnd = seeded(n * 7 + 3), hard = Math.min(1, (n - 1) / 120);
  const size = shape.flat().length, lap = shape.length > 5 ? 0.42 : 0.52;
  // Easy at first; later there are fewer ways through, but always one
  const want = 0.55 - 0.48 * hard;
  let spare = Math.round(size * (0.8 - 0.25 * hard)), best: Climb | null = null, gap = 9;
  for (let t = 0; !best || (t < 24 && gap > 0.06); t++) {
    const pack = newPack(rnd, true);
    const cards = shape.flatMap((xs, r) => xs.map((x): Peak => ({ card: pack.pop()!, x, y: r * lap, row: r }))), stock = pack.slice(0, spare).map((c) => ({ ...c, faceUp: false }));
    const ease = luck(cards, stock, rnd, 48);
    if (ease < want) spare = Math.min(52 - size, spare + 1);
    else if (ease > want + 0.2) spare--;
    if (ease > 0 && Math.abs(ease - want) < gap) {
      gap = Math.abs(ease - want);
      best = { n, cards, stock: stock.slice(0, -1), waste: [{ ...stock.at(-1)!, faceUp: true }], run: 0, score: 0, best: 0 };
    }
  }
  return best!;
}

/** Longer runs are worth more and more */
export function take(s: Climb, id: string): Climb | null {
  const p = s.cards.find((c) => c.card.id === id);
  if (!p || !isFree(p, s.cards) || !near(p.card, s.waste.at(-1)!)) return null;
  const run = s.run + 1;
  return { ...s, cards: s.cards.filter((c) => c !== p), waste: [...s.waste, p.card], run, best: Math.max(s.best, run), score: s.score + 6 + Math.min(12, run) * 2 };
}
export const next = (s: Climb): Climb => (s.stock.length ? { ...s, stock: s.stock.slice(0, -1), waste: [...s.waste, { ...s.stock.at(-1)!, faceUp: true }], run: 0 } : s);
export const canGo = (s: Climb) => s.stock.length > 0 || s.cards.some((p) => isFree(p, s.cards) && near(p.card, s.waste.at(-1)!));
export const total = (s: Climb) => Math.min(1000, s.score + (s.cards.length ? 0 : 100 + s.stock.length * 12 + Math.min(s.n, 150)));
