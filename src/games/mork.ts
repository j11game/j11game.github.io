import { cleanRules, LEVEL, SEATS, shuffled, type Play, type Rule, type Rules } from './tricks';

/**
 * Mork, as it is played in Qarawan: two packs and two jokers, players 0 and 2 against 1 and 3.
 * A card is a number again: 0..51 the first pack, 52..103 the second, 104 and 105 the jokers. Every two is wild as well.
 */

/** Cards laid on the table. `suit` -1: all of one rank, which is `at`. Otherwise a run, and `at` is the place of its first card. */
export interface Meld { suit: number; at: number; cards: number[] }
export interface Mork extends Play {
  rules: Rules;
  phase: 'draw' | 'play' | 'sum';
  dealer: number;
  turn: number;
  stock: number[];
  /** The two packs of eleven that wait for the teams */
  packs: number[][];
  /** Which team has emptied a hand and taken its pack */
  open: number[];
  floor: number[];
  melds: Meld[][];
  /** What came into the hand in this turn */
  got: number[];
  /** The only card of the floor was taken: it cannot go straight back */
  ban: number;
  /** For each team: morks, cards on the table, cards still held, no pack taken */
  parts: number[][];
  slam: boolean;
  scores: number[];
  gain: number[];
  round: number;
  winner: 0 | 1 | null;
}
export const MORK_RULES: Rule[] = [LEVEL, SEATS];
export const MORK_BASE: Rules = { level: 0, seats: 2 };
export const GOAL = 201;

export const JOKER = 104;
/** Place in a run: 1 the two, 2 the three ... 12 the king, 13 the ace. The ace may also stand at 0, below the two. */
export const spot = (c: number) => (c % 13) + 1;
export const suit = (c: number) => Math.floor((c % 52) / 13);
export const wild = (c: number) => c >= JOKER || c % 13 === 0;
/** Two points are one: halves stay whole numbers until the end. */
const half = (c: number) => (c >= JOKER || spot(c) === 13 ? 3 : wild(c) || spot(c) > 6 ? 2 : 1);
const halves = (cards: number[]) => cards.reduce((n, c) => n + half(c), 0);

const atHome = (c: number, s: number, place: number) => c < JOKER && suit(c) === s && (spot(c) === place || (spot(c) === 13 && place === 0));
/** Stands this card in for another one? */
export const standsIn = (m: Meld, i: number) => (m.suit < 0 ? wild(m.cards[i]) : !atHome(m.cards[i], m.suit, m.at + i));
export const standIns = (m: Meld) => m.cards.filter((_, i) => standsIn(m, i)).length;
export const isMork = (m: Meld) => m.cards.length > 6;
export const worth = (m: Meld) => (isMork(m) ? [20, 10][standIns(m)] || 0 : 0);

export function legal(m: Meld): boolean {
  const { cards, at, suit: s } = m, n = cards.length;
  if (n < 3 || cards.every(wild)) return false;
  if (s < 0) return cards.every((c, i) => (wild(c) ? !i || !wild(cards[i - 1]) : spot(c) === at));
  if (at < 0 || at + n > 14) return false;
  return cards.every((c, i) => {
    const place = at + i;
    if (atHome(c, s, place)) return true;
    // No two in a row, never the ace below the two, and never the three when the two is there
    return wild(c) && place > 0 && !(i && standsIn(m, i - 1)) && !(place === 2 && i > 0);
  });
}
/** Cards of one rank, with the wild ones spread between them */
function together(cards: number[]): Meld | null {
  const real = cards.filter((c) => !wild(c)), wilds = cards.filter(wild), out: number[] = [];
  if (!real.length || real.some((c) => spot(c) !== spot(real[0]))) return null;
  for (let i = real.length, j = wilds.length; i || j; ) {
    if (j) out.unshift(wilds[--j]);
    if (i) out.unshift(real[--i]);
  }
  const m = { suit: -1, at: spot(real[0]), cards: out };
  return legal(m) ? m : null;
}
const once = (list: Meld[]) => [...new Map(list.map((m) => [`${m.suit},${m.at},${m.cards}`, m])).values()];
/** Best first: few stand-ins, none on the ace (it would be stuck there), and rather at the high end. */
const aceLost = (m: Meld) => Number(m.suit >= 0 && m.at + m.cards.length === 14 && standsIn(m, m.cards.length - 1));
const ranked = (list: Meld[]) => {
  const all = once(list), few = Math.min(...all.map(standIns));
  return all.filter((m) => standIns(m) === few).sort((a, b) => aceLost(a) - aceLost(b) || b.at + b.cards.length - a.at - a.cards.length);
};
/** Every way to lay these cards as a new meld. More than one: the player chooses. */
export function layouts(cards: number[]): Meld[] {
  const real = cards.filter((c) => !wild(c)), n = cards.length, out: Meld[] = [], set = n > 2 && together(cards);
  if (set) out.push(set);
  const s = real.length ? suit(real[0]) : -1;
  if (n > 2 && s >= 0 && real.every((c) => suit(c) === s)) {
    for (let at = 0; at + n <= 14; at++) {
      const line: number[] = Array(n).fill(-1), rest = cards.filter(wild);
      const put = (c: number, place: number) => place >= at && place < at + n && line[place - at] < 0 && ((line[place - at] = c), true);
      if (!real.every((c) => put(c, spot(c)) || (spot(c) === 13 && put(c, 0)))) continue;
      const two = rest.find((c) => atHome(c, s, 1));
      if (two !== undefined && put(two, 1)) rest.splice(rest.indexOf(two), 1);
      const m = { suit: s, at, cards: line.map((c) => (c < 0 ? rest.shift()! : c)) };
      if (legal(m)) out.push(m);
    }
  }
  return out.length ? ranked(out) : out;
}
/** One more card for a meld: at an end, or in the place of a stand-in, which then moves to an end. */
function join(m: Meld, c: number): Meld[] {
  if (m.suit < 0) {
    const all = together([...m.cards, c]);
    return all && all.at === m.at ? [all] : [];
  }
  const ends = (x: Meld, card: number): Meld[] => [{ ...x, cards: [...x.cards, card] }, { ...x, at: x.at - 1, cards: [card, ...x.cards] }];
  const out = ends(m, c);
  m.cards.forEach((old, i) => {
    // A stand-in that reached the ace stays there for good
    if (m.at + i < 13 && standsIn(m, i) && atHome(c, m.suit, m.at + i)) out.push(...ends({ ...m, cards: m.cards.map((x, k) => (k === i ? c : x)) }, old));
  });
  return out.filter(legal);
}
/** Every way to add all these cards to a meld, in whatever order it works. */
export function adds(m: Meld, cards: number[]): Meld[] {
  if (m.suit < 0) {
    const all = together([...m.cards, ...cards]);
    return cards.length && all && all.at === m.at ? [all] : [];
  }
  let now: [Meld, number[]][] = [[m, cards]];
  for (let k = 0; k < cards.length; k++) {
    const next = new Map<string, [Meld, number[]]>();
    for (const [x, rest] of now) for (const c of rest) for (const y of join(x, c)) if (next.size < 400) next.set(`${y.at},${y.cards}`, [y, rest.filter((r) => r !== c)]);
    now = [...next.values()];
  }
  return cards.length && now.length ? ranked(now.map((x) => x[0])) : [];
}

export function newMork(rules: Rules = MORK_BASE, scores = [0, 0], dealer = Math.floor(Math.random() * 4), round = 1, rnd = Math.random): Mork {
  const pack = shuffled(Array.from({ length: 106 }, (_, i) => i), rnd), first = (dealer + 1) % 4, take = (n: number) => pack.splice(0, n);
  return {
    rules: cleanRules(MORK_RULES, MORK_BASE, rules), phase: 'play', dealer, turn: first, hands: [0, 1, 2, 3].map((i) => take(i === first ? 15 : 14)), packs: [take(11), take(11)], stock: pack,
    open: [0, 0], floor: [], melds: [[], []], got: [], ban: -1, parts: [], slam: false, scores, gain: [], round, winner: null, trick: [], lead: first, voids: [],
  };
}
export const isDealt = (s: Mork) => s.stock.length === 27 && !s.floor.length && !s.melds.some((m) => m.length);

/** May this team empty a hand now? First with any mork of ten or more; the last time with forty, a clean one among them. */
export function mayOpen(s: Mork, team: number): boolean {
  const v = s.melds[team].map(worth);
  return s.open[team] ? v.includes(20) && v.reduce((a, b) => a + b, 0) >= 40 : v.some((n) => n > 0);
}
const mine = (s: Mork, seat: number) => s.phase === 'play' && s.turn === seat;
const held = (s: Mork, seat: number, cards: unknown): cards is number[] => Array.isArray(cards) && cards.length > 0 && new Set(cards).size === cards.length && cards.every((c) => s.hands[seat].includes(c));

export function draw(s: Mork, seat: number): Mork {
  if (s.phase !== 'draw' || s.turn !== seat || !s.stock.length) return s;
  const c = s.stock[0];
  return { ...s, phase: 'play', stock: s.stock.slice(1), hands: s.hands.map((h, i) => (i === seat ? [...h, c] : h)), got: [c], ban: -1 };
}
export function take(s: Mork, seat: number): Mork {
  if (s.phase !== 'draw' || s.turn !== seat || !s.floor.length) return s;
  return { ...s, phase: 'play', floor: [], hands: s.hands.map((h, i) => (i === seat ? [...h, ...s.floor] : h)), got: s.floor, ban: s.floor.length === 1 ? s.floor[0] : -1 };
}
/** An empty hand: the pack, or the end of this deal. Unchanged when the team may not do that yet. */
function emptied(s: Mork, seat: number): Mork | null {
  const t = seat % 2;
  if (!mayOpen(s, t)) return null;
  if (s.open[t]) return count(s, t);
  const pack = s.packs[0];
  return { ...s, packs: s.packs.slice(1), open: s.open.map((o, i) => (i === t ? 1 : o)), hands: s.hands.map((h, i) => (i === seat ? pack : h)), got: pack, ban: -1 };
}
/** Puts the cards of a meld down. At the end of a turn one card must go to the floor, so there has to be one that may. */
function place(s: Mork, seat: number, cards: number[], melds: Meld[]): Mork {
  const t = seat % 2, hand = s.hands[seat].filter((c) => !cards.includes(c));
  const next = { ...s, hands: s.hands.map((h, i) => (i === seat ? hand : h)), melds: s.melds.map((m, i) => (i === t ? melds : m)) };
  if (!hand.length) return emptied(next, seat) || s;
  return hand.length === 1 && (hand[0] === s.ban || !mayOpen(next, t)) ? s : next;
}
export function lay(s: Mork, seat: number, cards: unknown, pick = 0): Mork {
  if (!mine(s, seat) || !held(s, seat, cards)) return s;
  const m = layouts(cards)[pick];
  return m ? place(s, seat, cards, [...s.melds[seat % 2], m]) : s;
}
export function add(s: Mork, seat: number, i: number, cards: unknown, pick = 0): Mork {
  const old = s.melds[seat % 2][i];
  if (!mine(s, seat) || !old || !held(s, seat, cards)) return s;
  const m = adds(old, cards)[pick];
  return m ? place(s, seat, cards, s.melds[seat % 2].map((x, k) => (k === i ? m : x))) : s;
}
export function toss(s: Mork, seat: number, c: number): Mork {
  if (!mine(s, seat) || !s.hands[seat].includes(c) || c === s.ban) return s;
  let next: Mork | null = { ...s, hands: s.hands.map((h, i) => (i === seat ? h.filter((x) => x !== c) : h)), floor: [...s.floor, c] };
  if (!next.hands[seat].length) next = emptied(next, seat);
  if (!next) return s;
  if (next.phase === 'sum') return next;
  return next.stock.length ? { ...next, phase: 'draw', turn: (seat + 1) % 4, ban: -1, got: next.hands[seat] === s.packs[0] ? next.got : [] } : count(next, -1);
}
/** The deal is over: `out` is the team that emptied its last hand, or -1 when the stock ran out. */
export function count(s: Mork, out: number): Mork {
  const slam = out >= 0 && !s.open[1 - out];
  const parts = [0, 1].map((t) => [s.melds[t].reduce((n, m) => n + worth(m), 0), halves(s.melds[t].flatMap((m) => m.cards)) / 2, -halves([...s.hands[t], ...s.hands[t + 2]]) / 2, s.open[t] ? 0 : -10]);
  const gain = parts.map((p, t) => (slam ? (t === out ? 80 : 0) : Math.round(p.reduce((a, b) => a + b, 0)))), scores = s.scores.map((n, i) => n + gain[i]);
  const winner = Math.max(...scores) < GOAL || scores[0] === scores[1] ? null : scores[0] > scores[1] ? 0 : 1;
  return { ...s, phase: 'sum', turn: -1, parts, slam, gain, scores, winner, got: [], ban: -1 };
}
export const nextMork = (s: Mork) => (s.phase === 'sum' && s.winner === null ? newMork(s.rules, s.scores, (s.dealer + 1) % 4, s.round + 1) : s);

/** The new melds a hand holds without help from a wild card (a two in its own run is none) */
function finds(hand: number[]): number[][] {
  const out: number[][] = [];
  for (let r = 2; r < 14; r++) {
    const all = hand.filter((c) => !wild(c) && spot(c) === r);
    if (all.length > 2) out.push(all);
  }
  for (let s = 0; s < 4; s++) {
    const at = Array.from({ length: 14 }, (_, p) => hand.find((c) => atHome(c, s, p)));
    for (let p = 0, line: number[] = []; p < 15; p++) {
      if (at[p] !== undefined && !line.includes(at[p]!)) line.push(at[p]!);
      else {
        if (line.length > 2) out.push(line);
        line = [];
      }
    }
  }
  return out.sort((a, b) => b.length - a.length);
}
/** How much a card belongs to the others in the hand */
function ties(c: number, hand: number[]) {
  let n = 0;
  for (const o of hand) {
    if (o === c || wild(o)) continue;
    const d = Math.abs(spot(o) - spot(c));
    if (!d) n += 6;
    else if (suit(o) === suit(c)) n += d === 1 ? 5 : d === 2 ? 3 : 0;
  }
  return n;
}
const fits = (melds: Meld[], c: number) => melds.some((m) => adds(m, [c]).length > 0);

/** One step of the computer: it takes, lays, adds or puts away. It looks only at its own hand and at the table. */
export function think(s: Mork, seat: number, level: number): Mork {
  const t = seat % 2, hand = s.hands[seat], melds = s.melds[t], late = s.stock.length < 9;
  if (s.phase === 'draw') {
    const all = [...hand, ...s.floor], used = new Set([...finds(all).flat(), ...s.floor.filter((c) => wild(c) || fits(melds, c))]);
    const good = s.floor.filter((c) => used.has(c)).length, bad = s.floor.length - good, slow = late ? 1.6 : s.open[t] && mayOpen(s, t) ? 2 : 0.55;
    return good - bad * slow > [1.5, 0.9, 0.9][level] ? take(s, seat) : draw(s, seat);
  }
  if (s.phase !== 'play') return s;
  const moves: [good: number, next: Mork][] = [], tryIt = (good: number, next: Mork) => next !== s && moves.push([good, next]);
  const clean = melds.filter((m) => !standIns(m)), longest = Math.max(0, ...clean.map((m) => m.cards.length));
  // The easier ones do not see everything
  const blind = () => Math.random() < [0.3, 0.1, 0][level];
  melds.forEach((m, i) => {
    for (const c of hand) {
      const [to] = adds(m, [c]);
      if (!to || blind()) continue;
      const n = to.cards.length, more = standIns(to) - standIns(m), next = add(s, seat, i, [c]);
      if (worth(to) < worth(m) && next.phase !== 'sum' && !(next.open[t] > s.open[t])) continue;
      if (more <= 0) tryIt(20 + n * 2 + (worth(to) > worth(m) ? 40 : 0), next);
      else if (worth(to) > worth(m)) tryIt(s.open[t] && !melds.some((x) => worth(x) === 20) && !standIns(m) && !late ? 0 : 45, next);
      // A stand-in spoils a clean run: only where nothing is lost, or when time runs out
      else if (late || hand.length < 4 || (level > 0 && standIns(m) === 0 && n > 4 && m.cards.length < longest)) tryIt(n < 7 || !worth(m) ? 4 : 1, next);
    }
  });
  for (const cards of finds(hand)) if (!blind()) tryIt(18 + cards.length * 3, lay(s, seat, cards));
  // With a wild card: when time runs out, or to have something to build on
  const wilds = hand.filter(wild);
  if (wilds.length && (late || melds.length < 2 || hand.length < 6)) {
    const real = hand.filter((c) => !wild(c));
    real.forEach((a, i) => real.slice(i + 1).forEach((b) => (spot(a) === spot(b) || suit(a) === suit(b)) && Math.abs(spot(a) - spot(b)) < 3 && tryIt(late ? 6 : 3, lay(s, seat, [a, b, wilds[0]]))));
  }
  const best = moves.filter((m) => m[0] > 0).sort((a, b) => b[0] - a[0])[0];
  if (best) return best[1];
  const cost = (c: number) => {
    const theirs = level > 0 && fits(s.melds[1 - t], c) ? 7 + Math.min(8, s.floor.length) : 0;
    return (wild(c) ? 90 : 0) + ties(c, hand) + (fits(melds, c) ? 9 : 0) + theirs - (late ? half(c) * 3 : half(c)) + Math.random() * [10, 4, 0][level];
  };
  const away = hand.filter((c) => c !== s.ban).map((c) => [cost(c), c]).sort((a, b) => a[0] - b[0]);
  for (const [, c] of away) {
    const next = toss(s, seat, c);
    if (next !== s) return next;
  }
  return s;
}
