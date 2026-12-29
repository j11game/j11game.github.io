import { newPack, type Card } from './cards';

/** Rules of basra, the card game of every Levantine evening, and a computer that plays it. */
export type Seat = 0 | 1;
export type Level = 'easy' | 'medium' | 'hard';
export interface Count { cards: number; most: number; two: number; ten: number; aces: number; jacks: number; basras: number; total: number }
export interface Basra {
  hands: [Card[], Card[]];
  table: Card[];
  deck: Card[];
  taken: [Card[], Card[]];
  basras: [number, number];
  turn: Seat;
  starter: Seat;
  last: Seat;
  scores: [number, number];
  round: number;
  /** The card just played, shown for a moment before it takes its catch */
  play: { id: string; took: string[]; by: Seat; basra: boolean } | null;
  /** The count at the end of a round */
  sum: [Count, Count] | null;
  winner: Seat | null;
}
export const GOAL = 50;
const isKomi = (c: Card) => c.suit === 'D' && c.value === 7;
export const sweeps = (c: Card) => c.value === 11 || isKomi(c);

export function newRound(scores: [number, number] = [0, 0], round = 1, starter: Seat = 0, rnd = Math.random): Basra {
  const deck = newPack(rnd), table: Card[] = [];
  // Cards that sweep everything never start on the table
  while (table.length < 4) table.push(...deck.splice(deck.findIndex((c) => !sweeps(c)), 1));
  const s: Basra = { hands: [[], []], table: table.map((c) => ({ ...c, faceUp: true })), deck, taken: [[], []], basras: [0, 0], turn: starter, starter, last: starter, scores, round, play: null, sum: null, winner: null };
  return handOut(s);
}
const handOut = (s: Basra): Basra => {
  const deck = [...s.deck], four = () => deck.splice(-4).map((c) => ({ ...c, faceUp: true }));
  return { ...s, hands: [four(), four()], deck };
};

/** What a card takes: its own kind and every group that adds up to it. J and 7♦ take all. */
export function catches(card: Card, table: Card[]): Card[] {
  if (sweeps(card)) return table;
  const v = card.value, took = table.filter((c) => c.value === v);
  if (v > 10) return took;
  const small = table.filter((c) => c.value < v).slice(0, 12), groups: number[] = [];
  for (let m = 1; m < 1 << small.length; m++) {
    let sum = 0;
    for (let i = 0; i < small.length; i++) if (m & (1 << i)) sum += small[i].value;
    if (sum === v) groups.push(m);
  }
  const size = (m: number) => m.toString(2).replace(/0/g, '').length;
  const best = (from: number, used: number): number => {
    let top = used;
    for (let i = from; i < groups.length; i++)
      if (!(groups[i] & used)) {
        const m = best(i + 1, used | groups[i]);
        if (size(m) > size(top)) top = m;
      }
    return top;
  };
  const mask = best(0, 0);
  return [...took, ...small.filter((_, i) => mask & (1 << i))];
}
export function isBasra(card: Card, table: Card[], took: Card[]): boolean {
  if (!table.length || took.length < table.length || card.value === 11) return false;
  return !isKomi(card) || (table.every((c) => c.value < 11) && table.reduce((n, c) => n + c.value, 0) <= 10);
}

export function playCard(s: Basra, id: string): Basra {
  const by = s.turn, card = s.hands[by].find((c) => c.id === id);
  if (!card || s.play || s.sum) return s;
  const took = catches(card, s.table), basra = isBasra(card, s.table, took);
  const hands = s.hands.map((h, i) => (i === by ? h.filter((c) => c !== card) : h)) as Basra['hands'];
  return { ...s, hands, table: [...s.table, card], play: { id, took: took.map((c) => c.id), by, basra } };
}

const count = (cards: Card[], basras: number): Count => {
  const n = (f: (c: Card) => boolean) => cards.filter(f).length;
  const c = { cards: cards.length, most: cards.length > 26 ? 3 : 0, two: 2 * n((x) => x.suit === 'C' && x.value === 2), ten: 3 * n((x) => x.suit === 'D' && x.value === 10), aces: n((x) => x.value === 1), jacks: n((x) => x.value === 11), basras: basras * 10 };
  return { ...c, total: c.most + c.two + c.ten + c.aces + c.jacks + c.basras };
};

/** After the played card was seen: the catch moves to its owner and the turn goes on. */
export function settle(s: Basra): Basra {
  if (!s.play) return s;
  const { id, took, by, basra } = s.play, gone = new Set([...took, id]);
  const next: Basra = { ...s, play: null, turn: (1 - by) as Seat };
  if (took.length) {
    const add = (p: Card[], i: number) => (i === by ? [...p, ...s.table.filter((c) => gone.has(c.id))] : p);
    next.table = s.table.filter((c) => !gone.has(c.id));
    next.taken = s.taken.map(add) as Basra['taken'];
    next.basras = s.basras.map((n, i) => n + (i === by && basra ? 1 : 0)) as [number, number];
    next.last = by;
  }
  if (next.hands[0].length + next.hands[1].length) return next;
  if (next.deck.length) return handOut(next);
  // The last one who took something gets what is left
  next.taken = next.taken.map((p, i) => (i === next.last ? [...p, ...next.table] : p)) as Basra['taken'];
  next.table = [];
  next.sum = [count(next.taken[0], next.basras[0]), count(next.taken[1], next.basras[1])];
  const a = s.scores[0] + next.sum[0].total, b = s.scores[1] + next.sum[1].total;
  next.scores = [a, b];
  if (Math.max(a, b) >= GOAL && a !== b) next.winner = a > b ? 0 : 1;
  return next;
}

const worth = (c: Card) => 0.35 + (c.value === 1 || c.value === 11 ? 1 : 0) + (c.suit === 'C' && c.value === 2 ? 2 : 0) + (c.suit === 'D' && c.value === 10 ? 3 : 0);

export function think(s: Basra, level: Level, rnd = Math.random): string {
  const hand = s.hands[s.turn];
  if (level === 'easy' && rnd() < 0.5) return hand[Math.floor(rnd() * hand.length)].id;
  // The hard one remembers which cards are gone
  const seen = new Set([...s.table, ...s.taken[0], ...s.taken[1], ...hand].map((c) => c.id));
  const hidden = (v: number) => ['S', 'H', 'D', 'C'].filter((x) => !seen.has(x + v)).length, all = 52 - seen.size || 1;
  let best = hand[0], top = -1e9;
  for (const c of hand) {
    const took = catches(c, s.table), rest = took.length ? s.table.filter((x) => !took.includes(x)) : [...s.table, c];
    let v = took.length ? worth(c) + took.reduce((n, x) => n + worth(x), 0) + (isBasra(c, s.table, took) ? 10 : 0) : -worth(c) * 0.8;
    if (sweeps(c)) v -= s.table.length ? Math.max(0, 1.6 - s.table.length * 0.4) : 3;
    if (level !== 'easy') {
      // Leaving a table that one card can clear is an invitation
      const sum = rest.reduce((n, x) => n + x.value, 0), one = new Set(rest.map((x) => x.value)).size === 1 ? rest[0].value : rest.every((x) => x.value < 11) && sum < 11 ? sum : 0;
      if (rest.length && one && one !== 11) v -= 10 * (level === 'hard' ? 1 - (1 - hidden(one) / all) ** s.hands[1 - s.turn].length : 0.16);
    }
    v += rnd() * 0.05;
    if (v > top) [best, top] = [c, v];
  }
  return best.id;
}
