import { cleanRules, LEVEL, SEATS, shuffled, yesNo, type Play, type Rule, type Rules } from './tricks';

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
  /** The pack a team has taken and not laid a card of yet: until then it does not count as opened */
  shut?: number[][];
  floor: number[];
  melds: Meld[][];
  /** What came into the hand in this turn */
  got: number[];
  /** Turns in a row in which each player threw the very card that was drawn */
  same?: number[];
  /** How many cards were held in this turn after drawing or taking the floor */
  hold?: number;
  /** The only card of the floor was taken: it cannot go straight back */
  ban: number;
  /** For each team: morks, cards on the table, cards still held, no pack taken */
  parts: number[][];
  slam: boolean;
  /** The team that made a slam in the deal before this one: a second in a row wins the game */
  last?: number;
  /** Turns finished in this deal */
  turns?: number;
  /** What the whole table saw: the cards each player took from the floor, and threw on it */
  took?: number[][];
  threw?: number[][];
  scores: number[];
  gain: number[];
  round: number;
  winner: 0 | 1 | null;
}
export const MORK_RULES: Rule[] = [
  LEVEL, SEATS,
  { key: 'pace', ar: 'الحركة', en: 'Pace', pick: [[0, 'سريعة', 'Fast'], [1, 'بطيئة', 'Slow']] },
  yesNo('swap', 'الجوكر أو الـ 2 النازل بيتبدّل وبيتحرك؟', 'A stand-in may be replaced and moved?'),
  { key: 'first', ar: 'الفتوح على', en: 'Open with a mork of', pick: [[10, '10 أو 20', '10 or 20'], [20, '20 بس', 'Only 20']] },
  { key: 'full', ar: 'سيري كامل من القص للقص', en: 'A whole run, ace to ace', pick: [[1, '40', '40'], [0, '20 متل غيره', '20 like any other']] },
  yesNo('three', 'الفتوح الأخير بدو 3 ورقات بالإيد؟', 'Hold 3 cards to go out?'),
  { key: 'slam', ar: 'سكّروا والتاني ما فتح؟', en: 'Out before the others open?', pick: [[2, '80 لصفر، ومرتين ورا بعض ربح', '80 to 0, twice running wins'], [1, '80 لصفر', '80 to 0'], [0, 'عد', 'Count']] },
];
export const MORK_BASE: Rules = { level: 0, seats: 2, pace: 0, swap: 1, first: 10, full: 1, three: 1, slam: 2 };
/** A game saved before these rules were there goes on with the usual ones */
const swaps = (s: Mork) => s.rules.swap !== 0;
export const GOAL = 201;

export const JOKER = 104;
/** Place in a run: 1 the two, 2 the three ... 12 the king, 13 the ace. The ace may also stand at 0, below the two. */
export const spot = (c: number) => (c % 13) + 1;
export const suit = (c: number) => Math.floor((c % 52) / 13);
export const wild = (c: number) => c >= JOKER || c % 13 === 0;
/** Two points are one: halves stay whole numbers until the end. */
export const half = (c: number) => (c >= JOKER || spot(c) === 13 ? 3 : wild(c) || spot(c) > 6 ? 2 : 1);
const halves = (cards: number[]) => cards.reduce((n, c) => n + half(c), 0);

const atHome = (c: number, s: number, place: number) => c < JOKER && suit(c) === s && (spot(c) === place || (spot(c) === 13 && place === 0));
/** Stands this card in for another one? */
export const standsIn = (m: Meld, i: number) => (m.suit < 0 ? wild(m.cards[i]) : !atHome(m.cards[i], m.suit, m.at + i));
export const standIns = (m: Meld) => {
  let n = 0;
  for (let i = m.cards.length; i--; ) if (wild(m.cards[i]) && standsIn(m, i)) n++;
  return n;
};
export const isMork = (m: Meld) => m.cards.length > 6;
/** A clean run from ace to ace is worth two, unless the players agreed otherwise */
const double = (rules?: Rules) => rules?.full !== 0;
export const worth = (m: Meld, rules?: Rules) => (isMork(m) ? [m.suit >= 0 && m.cards.length === 14 && double(rules) ? 40 : 20, 10][standIns(m)] || 0 : 0);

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
/** The two of the run's own suit is the best stand-in, and best in front: when the three comes it goes home and the run is clean. */
const own = (c: number, s: number) => atHome(c, s, 1);
/** Best first: few stand-ins, none on the ace (it would be stuck there), the own two in front, and rather at the high end. */
const aceLost = (m: Meld) => Number(m.suit >= 0 && m.at + m.cards.length === 14 && standsIn(m, m.cards.length - 1));
const ranked = (list: Meld[]) => {
  if (list.length < 2) return list;
  const all = once(list), few = Math.min(...all.map(standIns));
  return all.filter((m) => standIns(m) === few).sort((a, b) => aceLost(a) - aceLost(b) || Number(own(b.cards[0], b.suit)) - Number(own(a.cards[0], a.suit)) || b.at + b.cards.length - a.at - a.cards.length);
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
function join(m: Meld, c: number, swap: boolean): Meld[] {
  if (m.suit < 0) {
    const all = together([...m.cards, c]);
    return all && all.at === m.at ? [all] : [];
  }
  const ends = (x: Meld, card: number): Meld[] => [{ suit: x.suit, at: x.at, cards: [...x.cards, card] }, { suit: x.suit, at: x.at - 1, cards: [card, ...x.cards] }];
  const out = ends(m, c);
  if (swap) m.cards.forEach((old, i) => {
    // A stand-in that reached the ace stays there for good
    if (m.at + i < 13 && standsIn(m, i) && atHome(c, m.suit, m.at + i)) out.push(...ends({ ...m, cards: m.cards.map((x, k) => (k === i ? c : x)) }, old));
  });
  return out.filter(legal);
}
/** The run with the stand-in of one end put at the other. Never onto the ace, where it would be stuck. The two that lies at home in front of a clean run may become a stand-in as well, as long as that spoils no mork. */
export function moved(m: Meld): Meld[] {
  const last = m.cards.length - 1, out: Meld[] = [];
  if (m.suit < 0) return out;
  if (standsIn(m, 0) || (m.at === 1 && !standIns(m) && !isMork(m))) out.push({ ...m, at: m.at + 1, cards: [...m.cards.slice(1), m.cards[0]] });
  if (standsIn(m, last) && m.at + last < 13) out.push({ ...m, at: m.at - 1, cards: [m.cards[last], ...m.cards.slice(0, last)] });
  return out.filter((x) => legal(x) && !aceLost(x));
}
/** Every way to add all these cards to a meld, in whatever order it works. A stand-in moves to the other end when that is needed or better. */
export function adds(m: Meld, cards: number[], swap = true): Meld[] {
  // Most cards are nowhere near a meld: asked thousands of times in a turn, so this comes first
  if (!cards.every((c) => wild(c) || (m.suit < 0 ? spot(c) === m.at : suit(c) === m.suit && (spot(c) === 13 || (spot(c) > m.at - 2 - cards.length && spot(c) < m.at + m.cards.length + 1 + cards.length))))) return [];
  const here = joined(m, cards, swap), there = swap ? moved(m).flatMap((x) => joined(x, cards, swap)) : [];
  return there.length && (!here.length || Math.min(...there.map(standIns)) < standIns(here[0])) ? ranked(there) : here;
}
function joined(m: Meld, cards: number[], swap: boolean): Meld[] {
  if (m.suit < 0) {
    const all = together([...m.cards, ...cards]);
    return cards.length && all && all.at === m.at ? [all] : [];
  }
  if (cards.length === 1) return ranked(join(m, cards[0], swap));
  let now: [Meld, number[]][] = [[m, cards]];
  for (let k = 0; k < cards.length; k++) {
    const next = new Map<string, [Meld, number[]]>();
    for (const [x, rest] of now) for (const c of rest) for (const y of join(x, c, swap)) if (next.size < 400) next.set(`${y.at},${y.cards}`, [y, rest.filter((r) => r !== c)]);
    now = [...next.values()];
  }
  return cards.length && now.length ? ranked(now.map((x) => x[0])) : [];
}

export function newMork(rules: Rules = MORK_BASE, scores = [0, 0], dealer = Math.floor(Math.random() * 4), round = 1, rnd = Math.random): Mork {
  const pack = shuffled(Array.from({ length: 106 }, (_, i) => i), rnd), first = (dealer + 1) % 4, take = (n: number) => pack.splice(0, n);
  return {
    rules: cleanRules(MORK_RULES, MORK_BASE, rules), phase: 'play', dealer, turn: first, hands: [0, 1, 2, 3].map((i) => take(i === first ? 15 : 14)), packs: [take(11), take(11)], stock: pack,
    open: [0, 0], floor: [], melds: [[], []], got: [], ban: -1, parts: [], slam: false, scores, gain: [], round, winner: null, trick: [], lead: first, voids: [], turns: 0,
  };
}
/** The same game with everybody `by` chairs further: who sat at `by` sits at 0 */
export function spin(s: Mork, by: number): Mork {
  const at = (i: number) => (i < 0 ? i : (i - by + 4) % 4), odd = by % 2 > 0;
  const seats = <T,>(l: T[]) => l.map((_, i) => l[(i + by) % 4]), teams = <T,>(l: T[]) => (odd && l.length ? [l[1], l[0]] : l), team = <T extends number | null | undefined>(t: T) => (odd && (t === 0 || t === 1) ? 1 - Number(t) : t) as T;
  return {
    ...s, dealer: at(s.dealer), turn: at(s.turn), lead: at(s.lead), hands: seats(s.hands), took: s.took && seats(s.took), threw: s.threw && seats(s.threw), same: s.same && seats(s.same),
    open: teams(s.open), shut: s.shut && teams(s.shut), melds: teams(s.melds), parts: teams(s.parts), scores: teams(s.scores), gain: teams(s.gain), last: team(s.last), winner: team(s.winner),
  };
}
/** Nobody has thrown yet. The turns tell it: when the first card is taken, the floor is empty and the stock full once more. */
export const isDealt = (s: Mork) => !s.turns && s.stock.length === 27 && !s.floor.length && !s.melds.some((m) => m.length);

/** May this team empty a hand now? First with any mork of ten, or of twenty when that was agreed; the last time with forty, a clean mork among them: a run or seven of a kind. */
export function mayOpen(s: Mork, team: number): boolean {
  const v = s.melds[team].map((m) => worth(m, s.rules));
  return s.open[team] ? v.some((n) => n >= 20) && v.reduce((a, b) => a + b, 0) >= 40 : v.some((n) => n >= (s.rules.first || 10));
}
/** One or two cards left and no morks to open with: stuck until the partner helps. The card just drawn does not count. */
export const limps = (s: Mork, seat: number) => s.phase !== 'sum' && s.hands[seat].length - Number(s.turn === seat && s.phase === 'play') < 3 && !mayOpen(s, seat % 2);
/** Why this player may not empty the hand now: nothing drawn or taken in this turn, morks missing, or too few cards held for the last time. Undefined when it is allowed. */
export function barred(s: Mork, seat: number): 'draw' | 'morks' | 'three' | undefined {
  const t = seat % 2;
  if (s.phase !== 'play' || s.turn !== seat) return 'draw';
  if (!mayOpen(s, t)) return 'morks';
  return s.open[t] && s.rules.three !== 0 && (s.hold ?? 3) < 3 ? 'three' : undefined;
}
/** Laying is allowed in the whole turn, also before a card is drawn, and out of turn once the partner has finished a turn and is not playing now. A game saved without `turns` is past that. */
export const mayLay = (s: Mork, seat: number) => s.phase !== 'sum' && (s.turn === seat || (s.turn !== (seat + 2) % 4 && (s.turns ?? 4) > (seat + 6 - s.lead) % 4));
const held = (s: Mork, seat: number, cards: unknown): cards is number[] => Array.isArray(cards) && cards.length > 0 && new Set(cards).size === cards.length && cards.every((c) => s.hands[seat].includes(c));

/** Whoever draws the last card of the stock plays this turn to its end, and then it is counted */
const turnOver = (s: Mork, got: number[] = []): Mork => {
  return !s.stock.length ? count(s, -1) : { ...s, phase: 'draw', turn: (s.turn + 1) % 4, ban: -1, got, turns: (s.turns ?? 4) + 1 };
};
const noted = (list: number[][] | undefined, seat: number, cards: number[]) => [0, 1, 2, 3].map((i) => (i === seat ? [...(list?.[i] ?? []), ...cards] : list?.[i] ?? []));
export function draw(s: Mork, seat: number): Mork {
  if (s.phase !== 'draw' || s.turn !== seat) return s;
  // Only a game saved under the older rules comes here without a stock
  if (!s.stock.length) return count(s, -1);
  const c = s.stock[0];
  return { ...s, phase: 'play', stock: s.stock.slice(1), hands: s.hands.map((h, i) => (i === seat ? [...h, c] : h)), got: [c], ban: -1, hold: s.hands[seat].length + 1 };
}
/** The one card just taken from the floor does not go back in this turn, and neither does its twin of the other pack */
export const back = (s: Mork, c: number) => c === s.ban || (s.ban >= 0 && c < JOKER && s.ban < JOKER && c % 52 === s.ban % 52);
/** Unchanged when nothing would be left to throw: its twin is the whole hand */
export function take(s: Mork, seat: number): Mork {
  if (s.phase !== 'draw' || s.turn !== seat || !s.floor.length) return s;
  const next: Mork = { ...s, phase: 'play', floor: [], hands: s.hands.map((h, i) => (i === seat ? [...h, ...s.floor] : h)), hold: s.hands[seat].length + s.floor.length, got: s.floor, ban: s.floor.length === 1 ? s.floor[0] : -1, took: noted(s.took, seat, s.floor) };
  return s.hands[seat].every((c) => back(next, c)) ? s : next;
}
/** An empty hand: the pack, or the end of this deal. Unchanged when the team may not do that yet. */
function emptied(s: Mork, seat: number): Mork | null {
  const t = seat % 2;
  if (barred(s, seat)) return null;
  if (s.open[t]) return count(s, t);
  const pack = s.packs[0];
  return { ...s, packs: s.packs.slice(1), shut: [0, 1].map((i) => (i === t ? pack : s.shut?.[i] ?? [])), open: s.open.map((o, i) => (i === t ? 1 : o)), hands: s.hands.map((h, i) => (i === seat ? pack : h)), got: pack, ban: -1, hold: pack.length };
}
/** Puts the cards of a meld down. At the end of a turn one card must go to the floor, so there has to be one that may, unless one is still to be drawn. The last card stays in the hand until then. */
function place(s: Mork, seat: number, cards: number[], melds: Meld[]): Mork {
  const t = seat % 2, hand = s.hands[seat].filter((c) => !cards.includes(c));
  const next = { ...s, hands: s.hands.map((h, i) => (i === seat ? hand : h)), melds: s.melds.map((m, i) => (i === t ? melds : m)), shut: s.shut?.map((p, i) => (i === t && cards.some((c) => p.includes(c)) ? [] : p)) };
  if (!hand.length) return emptied(next, seat) || s;
  return s.phase === 'play' && s.turn === seat && (hand.every((c) => back(s, c)) || (hand.length === 1 && barred(next, seat))) ? s : next;
}
export function lay(s: Mork, seat: number, cards: unknown, pick = 0): Mork {
  if (!mayLay(s, seat) || !held(s, seat, cards)) return s;
  const m = layouts(cards)[pick];
  return m ? place(s, seat, cards, [...s.melds[seat % 2], m]) : s;
}
export function add(s: Mork, seat: number, i: number, cards: unknown, pick = 0): Mork {
  const old = s.melds[seat % 2][i];
  if (!mayLay(s, seat) || !old || !held(s, seat, cards)) return s;
  const m = adds(old, cards, swaps(s))[pick];
  return m ? place(s, seat, cards, s.melds[seat % 2].map((x, k) => (k === i ? m : x))) : s;
}
/** The stand-in at one end of a run goes to the other end */
export function shift(s: Mork, seat: number, i: number): Mork {
  const t = seat % 2, to = mayLay(s, seat) && swaps(s) && s.melds[t][i] && moved(s.melds[t][i])[0];
  return to ? { ...s, melds: s.melds.map((m, k) => (k === t ? m.map((x, n) => (n === i ? to : x)) : m)) } : s;
}
/** A joker or a two is not thrown while there is another card to throw */
export const kept = (s: Mork, seat: number, c: number) => wild(c) && s.hands[seat].some((o) => !wild(o) && !back(s, o));
export function toss(s: Mork, seat: number, c: number): Mork {
  if (s.phase !== 'play' || s.turn !== seat || !s.hands[seat].includes(c) || back(s, c) || kept(s, seat, c)) return s;
  let next: Mork | null = { ...s, hands: s.hands.map((h, i) => (i === seat ? h.filter((x) => x !== c) : h)), floor: [...s.floor, c], threw: noted(s.threw, seat, [c]), same: [0, 1, 2, 3].map((i) => (i !== seat ? s.same?.[i] ?? 0 : s.got.length === 1 && s.got[0] === c ? (s.same?.[i] ?? 0) + 1 : 0)) };
  if (!next.hands[seat].length) next = emptied(next, seat);
  if (!next) return s;
  if (next.phase === 'sum') return next;
  return turnOver(next, next.hands[seat] === s.packs[0] ? next.got : []);
}
/** Nobody opened: the deal does not count and the cards are dealt again */
export const redeal = (s: Mork) => !s.open[0] && !s.open[1];
/** A half counts as a whole point, for and against: 1.5 is 2, and -1.5 is -2 */
const points = (cards: number[]) => Math.ceil(halves(cards) / 2);
/** The deal is over: `out` is the team that emptied its last hand, or -1 when nobody can go on. Whoever could not play from the pack yet has not opened. */
export function count(s: Mork, out: number): Mork {
  s = { ...s, open: s.open.map((o, t) => (t !== out && s.shut?.[t]?.length ? 0 : o)) };
  const rule = s.rules.slam ?? MORK_BASE.slam, slam = rule > 0 && out >= 0 && !s.open[1 - out];
  const parts = [0, 1].map((t) => [s.melds[t].reduce((n, m) => n + worth(m, s.rules), 0), points(s.melds[t].flatMap((m) => m.cards)), 0 - points([...s.hands[t], ...s.hands[t + 2]]), s.open[t] ? 0 : -10, t === out ? 10 : 0]);
  const gain = parts.map((p, t) => (redeal(s) ? 0 : slam ? (t === out ? 80 : 0) : p.reduce((a, b) => a + b, 0))), scores = s.scores.map((n, i) => n + gain[i]);
  const winner = slam && rule === 2 && s.last === out ? (out as 0 | 1) : Math.max(...scores) < GOAL || scores[0] === scores[1] ? null : scores[0] > scores[1] ? 0 : 1;
  return { ...s, phase: 'sum', turn: -1, parts, slam, gain, scores, winner, got: [], ban: -1 };
}
/** Who won this deal: a team, or -1 */
export const ahead = (s: Mork) => (s.gain[0] === s.gain[1] ? -1 : Number(s.gain[1] > s.gain[0]));
/** The losers deal, and one of the winners gets the card more and begins. It is whoever went out, or else the turn goes around. */
export function nextDealer(s: Mork): number {
  const won = ahead(s), out = s.hands.findIndex((h, i) => !h.length && i % 2 === won);
  return out >= 0 ? (out + 3) % 4 : (s.dealer + (won === (s.dealer + 1) % 2 ? 2 : 1)) % 4;
}
export function nextMork(s: Mork): Mork {
  if (s.phase !== 'sum' || s.winner !== null) return s;
  if (redeal(s)) return { ...newMork(s.rules, s.scores, s.dealer, s.round), last: s.last };
  const won = ahead(s);
  return { ...newMork(s.rules, s.scores, nextDealer(s), s.round + 1), last: s.slam ? won : undefined };
}

/** A meld with all of these cards that fit, also those that fit once another one lies there. A stand-in fits nearly everywhere, so it does not count. */
function grown(s: Mork, m: Meld, cards: number[]): Meld {
  for (;;) {
    const next = cards.map((o) => [o, adds(m, [o], swaps(s))[0]] as const).find(([, to]) => to && standIns(to) <= standIns(m));
    if (!next) return m;
    [m, cards] = [next[1], cards.filter((o) => o !== next[0])];
  }
}
/** The cards of a hand that go on with a meld of the team: with its runs, or with the equal cards too */
export const joins = (s: Mork, seat: number, sets: boolean) => s.hands[seat].filter((c) => s.melds[seat % 2].some((m) => (sets || m.suit >= 0) && grown(s, m, s.hands[seat]).cards.includes(c)));
/** What these cards add to the morks of a team */
const brings = (s: Mork, t: number, cards: number[]) => s.melds[t].reduce((n, m) => n + worth(grown(s, m, cards), s.rules) - worth(m, s.rules), 0);

/** The cards of the new runs a hand could lay, or of the new sets of equal cards. Equal cards are the last resort, so they are only shown to who asks for them. */
export const fresh = (hand: number[], sets: boolean) => finds([...hand].sort((a, b) => a - b)).filter((m) => (spot(m[0]) === spot(m[1])) === sets).reduce<number[]>((all, m) => (m.some((c) => all.includes(c)) ? all : [...all, ...m]), []);
/** The new melds a hand holds without help from a wild card (a two in its own run is none) */
function finds(hand: number[]): number[][] {
  const out: number[][] = [], ranks: number[][] = [], first: number[] = Array(52).fill(-1);
  for (const c of hand) {
    if (c >= JOKER) continue;
    if (!wild(c)) (ranks[spot(c)] ??= []).push(c);
    if (first[c % 52] < 0) first[c % 52] = c;
  }
  for (const all of ranks) if (all && all.length > 2) out.push(all);
  for (let s = 0; s < 4; s++) {
    for (let p = 0, line: number[] = []; p < 15; p++) {
      const c = p > 13 ? -1 : first[s * 13 + ((p + 12) % 13)];
      if (c >= 0 && !line.includes(c)) line.push(c);
      else {
        if (line.length > 2) out.push(line);
        line = [];
      }
    }
  }
  return out.sort((a, b) => b.length - a.length);
}
/** Threes, fours, pictures and aces may lie as equal cards from the start. Five to ten are what every run needs. */
const edge = (c: number) => spot(c) < 4 || spot(c) > 9;
/** How much a card helps to build: runs first, since only they grow long. Equal cards are for getting rid of the rest. */
function ties(c: number, hand: number[], melds: Meld[], dump: boolean) {
  let n = 0;
  for (const o of hand) {
    if (o === c || wild(o)) continue;
    const d = Math.abs(spot(o) - spot(c));
    if (suit(o) === suit(c)) n += [1, 5, 3][d] || 0;
    else if (!d) n += dump ? 6 : edge(c) ? 5 : 3;
  }
  // A card or two away from a clean run of the team
  for (const m of melds) if (m.suit === suit(c) && !standIns(m)) n += [0, 0, 5, 3][Math.max(m.at - spot(c), spot(c) - m.at - m.cards.length + 1)] || 0;
  return n;
}
/** The head of a 20 or a 10: a card that a run of this team still needs to reach seven. With 9 to king on the table that is the eight and the ace. So are the last cards from ace to ace. */
export const head = (c: number, melds: Meld[], rules?: Rules) => Math.max(0, ...melds.map((m) => {
  const n = m.cards.length;
  if (wild(c) || m.suit !== suit(c) || standIns(m) > 1) return 0;
  const far = Math.min(...(spot(c) === 13 ? [13, 0] : [spot(c)]).map((p) => Math.max(m.at - p, p - m.at - n + 1)).filter((d) => d > 0));
  if (n > 6) return n > 9 && far < 14 && !standIns(m) && double(rules) ? n : 0;
  return far + n > 7 ? 0 : 6 + n * 2 - far;
}));
/** What everybody knows of a hand: taken from the floor, and neither laid nor thrown since */
const known = (s: Mork, i: number) => (s.took?.[i] ?? []).filter((c) => s.hands[i].includes(c));
/** How many of these cards go together with this one */
const near = (c: number, cards: number[]) => cards.filter((o) => o !== c && !wild(o) && (suit(o) === suit(c) ? Math.abs(spot(o) - spot(c)) < 3 : spot(o) === spot(c))).length;
const fits = (s: Mork, t: number, c: number) => s.melds[t].some((m) => adds(m, [c], swaps(s)).length > 0);
/** Both cards of this place lie in other melds */
const gone = (s: Mork, m: Meld, place: number) => s.melds.flat().filter((x) => x !== m).flatMap((x) => x.cards).filter((c) => atHome(c, m.suit, place)).length > 1;
/** Would these cards go on with a clean run of the team, either now or once the one or two between them come? Then they are added or wait in the hand: two short runs never become one. */
export function awaits(s: Mork, t: number, cards: number[]): boolean {
  const at = Math.min(...cards.map(spot)), end = Math.max(...cards.map(spot));
  return s.melds[t].some((m) => {
    if (m.suit !== suit(cards[0]) || standIns(m) || m.cards.length > 6) return false;
    const last = m.at + m.cards.length - 1, [from, to] = at > last ? [last + 1, at - 1] : [end + 1, m.at - 1];
    if (to - from > 1 || (at <= last && end >= m.at)) return false;
    for (let p = from; p <= to; p++) if (gone(s, m, p)) return false;
    return true;
  });
}
/** Does this step close in a stand-in that could still move from its end? Then it cannot go home, and a 20 stays a 10. */
export const closes = (m: Meld, to: Meld) => m.suit >= 0 && standIns(to) > 0 && [m, to].map((x) => standsIn(x, 0) || standsIn(x, x.cards.length - 1)).join() === 'true,false';
/** Does this step fill the home of a two that stands in further up in its own run? When the missing card comes that two has nowhere to go, and a 20 stays a 10. */
export const locks = (s: Mork, m: Meld, to: Meld) => m.at > 1 && to.suit >= 0 && to.at < 2 && standIns(to) > 0 && m.cards.some((c, i) => own(c, m.suit) && standsIn(m, i) && m.at + i < 13 && !gone(s, m, m.at + i));
/** Can this clean run still become a clean mork? Not when both cards of a place it needs lie on the table already, or time is short. With `jokers` 1: can it still become a mork of ten? */
export function hopeful(s: Mork, m: Meld, jokers = 0): boolean {
  const n = m.cards.length;
  // Five or six clean cards are worth waiting for as long as the partner has another turn
  if (standIns(m) > jokers || (n > 4 ? s.stock.length < 2 : (7 - n) * 5 > s.stock.length)) return false;
  // Equal cards: there are eight of a kind, and seven of them have to come here
  if (m.suit < 0) return 8 - s.melds.flat().filter((x) => x !== m).flatMap((x) => x.cards).filter((c) => !wild(c) && spot(c) === m.at).length > 6 - jokers;
  const lost = (p: number) => (p < m.at || p >= m.at + n) && gone(s, m, p);
  for (let at = Math.max(0, m.at + n - 7); at <= Math.min(7, m.at); at++) if (![0, 1, 2, 3, 4, 5, 6].some((k) => lost(at + k))) return true;
  return n > 6;
}

/** Ways to get rid of stand-ins in a meld that is worth nothing: two cards and one, or one card between two */
function burnt(hand: number[]): number[][] {
  const real = hand.filter((c) => !wild(c)), wilds = hand.filter(wild), out: number[][] = [];
  if (!wilds.length) return out;
  real.forEach((a, i) => real.slice(i + 1).forEach((b) => (spot(a) === spot(b) || suit(a) === suit(b)) && Math.abs(spot(a) - spot(b)) < 3 && out.push([a, b, wilds.find((c) => suit(a) === suit(b) && own(c, suit(a))) ?? wilds[0]])));
  if (wilds.length > 1) for (const a of real) out.push([a, wilds[0], wilds[1]]);
  return out;
}
/** Could these cards bring the morks a team still needs to open? Only counted, not tried: it saves most of the long searches below. */
function within(s: Mork, t: number, hand: number[]): boolean {
  if (mayOpen(s, t)) return true;
  const real = hand.filter((c) => !wild(c)), kin = (m: Meld) => real.filter((c) => (m.suit < 0 ? spot(c) === m.at : suit(c) === m.suit)).length, open = s.open[t], jokers = open ? 0 : 1;
  // The last time a clean mork is the least of it, and a two at home belongs to a run
  const own2 = (x: number) => Number(hand.some((c) => own(c, x))), runs = (x: number) => real.filter((c) => suit(c) === x).length + own2(x);
  if (open && s.melds[t].some((m) => worth(m, s.rules) >= 20)) return true;
  return s.melds[t].some((m) => m.cards.length + kin(m) + (m.suit < 0 ? 0 : own2(m.suit)) + (jokers && hand.length - real.length ? 1 : 0) > 6) || [0, 1, 2, 3].some((x) => runs(x) + jokers > 6) || real.some((c) => real.filter((o) => spot(o) === spot(c)).length + jokers > 6);
}
/** Cards that go nowhere in this turn: no meld of their kind is near, and nothing in the hand goes with them */
const stray = (hand: number[], melds: Meld[]) => hand.filter((c) => !wild(c) && !hand.some((o) => o !== c && !wild(o) && (spot(o) === spot(c) || (suit(o) === suit(c) && (Math.abs(spot(o) - spot(c)) < 3 || spot(o) + spot(c) < 17 && (spot(o) === 13 || spot(c) === 13)))))
  && !melds.some((m) => (m.suit < 0 ? m.at === spot(c) : m.suit === suit(c) && (spot(c) === 13 || Math.max(m.at - spot(c), spot(c) - m.at - m.cards.length + 1) <= 1 + hand.length)))).length;
/** The first step of a way to empty the hand in this turn, the least harmful tried first. Only here a clean mork may be spoiled. `quick`: without a throw, so that the turn goes on with the pack, and at no cost. */
function finish(s: Mork, seat: number, quick: boolean): Mork | null {
  const t = seat % 2, seen = new Set<string>(), all = s.hands[seat];
  if (stray(all, s.melds[t]) > (quick ? 0 : 1) + (all.filter(wild).length >> 1) || !within(s, t, all)) return null;
  let left = 30;
  const good = (x: Mork) => (x.phase === 'sum' ? x.gain[t] > x.gain[1 - t] : x.open[t] > s.open[t]);
  const go = (x: Mork): Mork | null => {
    const hand = x.hands[seat], key = `${[...hand].sort()}|${x.melds[t].map((m) => m.cards.length)}`;
    if (seen.has(key) || --left < 0) return null;
    seen.add(key);
    // A pack that comes with a throw is only played in the next turn. Does the stock last until then?
    if (!quick && hand.length === 1 && (s.open[t] || s.stock.length > 3)) {
      const y = toss(x, seat, hand[0]);
      if (y !== x && good(y)) return y;
    }
    const steps: [harm: number, next: Mork][] = [];
    for (const cards of finds(hand)) steps.push([spot(cards[0]) !== spot(cards[1]) && awaits(x, t, cards) ? 2.5 : 0, lay(x, seat, cards)]);
    for (const cards of burnt(hand)) steps.push([9, lay(x, seat, cards)]);
    x.melds[t].forEach((m, i) => {
      for (const c of hand) {
        const to = adds(m, [c], swaps(s))[0];
        if (to) steps.push([(standIns(to) > standIns(m) ? 2 : 1) + Math.max(0, worth(m, s.rules) - worth(to, s.rules)) + (standIns(to) && hopeful(s, m) ? m.cards.length : 0) + (swaps(s) && locks(s, m, to) ? 9 : 0) - (worth(to, s.rules) > worth(m, s.rules) ? 1 : 0) - (own(c, m.suit) ? 0.5 : 0), add(x, seat, i, [c])]);
      }
    });
    for (const [, y] of steps.filter((m) => m[1] !== x && (!quick || m[0] < 3)).sort((a, b) => a[0] - b[0])) if (y.open[t] > s.open[t] || y.phase === 'sum' ? good(y) : go(y)) return y;
    return null;
  };
  return go(s);
}

/** The first step of a way to the morks the team still needs to open, with wild cards too: the longest meld first. Nothing the team has gets worth less. */
function rescue(s: Mork, seat: number): Mork | null {
  const t = seat % 2, seen = new Set<string>();
  if (!within(s, t, s.hands[seat])) return null;
  let left = 30;
  const go = (x: Mork): Mork | null => {
    const hand = x.hands[seat], key = `${[...hand].sort()}|${x.melds[t].map((m) => m.cards.length)}`;
    if (seen.has(key) || --left < 0) return null;
    seen.add(key);
    const steps = [...finds(hand), ...burnt(hand)].map((cards): [number, Mork] => [cards.length - cards.filter(wild).length, lay(x, seat, cards)]);
    x.melds[t].forEach((m, i) => hand.forEach((c) => {
      const to = adds(m, [c], swaps(s))[0];
      if (to && worth(to, s.rules) >= worth(m, s.rules)) steps.push([to.cards.length + (isMork(m) ? -9 : 0) + (wild(c) ? 0 : 0.5), add(x, seat, i, [c])]);
    }));
    for (const [, y] of steps.filter((m) => m[1] !== x).sort((a, b) => b[0] - a[0])) if (mayOpen(y, t) || go(y)) return y;
    return null;
  };
  return go(s);
}

/** The last card or two of this hand, all of them taken from the floor in front of everybody */
const shown = (s: Mork, seat: number) => s.hands[seat].length > 0 && s.hands[seat].length < 3 && known(s, seat).length === s.hands[seat].length;
/** Can this hand go down as it is? Then whatever is drawn next is the card to throw. */
const ready = (s: Mork, seat: number) => finish({ ...s, phase: 'play', turn: seat, hold: s.hands[seat].length + 1, got: [], ban: -1 }, seat, true) !== null;
/** Who limps swaps the last card for one from the floor, so that the partner knows it. The partner then makes a place for it, with jokers too: the first step of the least harmful way. */
function pave(s: Mork, seat: number): Mork | null {
  const t = seat % 2, mate = (seat + 2) % 4, want = s.hands[mate], seen = new Set<string>();
  if (!shown(s, mate) || ready(s, mate)) return null;
  const useful = (m: Meld, x: Mork) => want.some((c) => wild(c) || (m.suit < 0 ? m.at === spot(c) : m.suit === suit(c))) || (!mayOpen(x, t) && m.cards.length > 3);
  const ways: [harm: number, now: Mork, first?: Mork][] = [[0, s]];
  for (let left = 60; ways.length && left; left--) {
    const [harm, x, first] = ways.sort((a, b) => b[0] - a[0]).pop()!, hand = x.hands[seat], key = x.melds[t].map((m) => `${m.at},${m.cards}`).sort().join('|');
    if (seen.has(key)) continue;
    seen.add(key);
    if (first && ready(x, mate)) return first;
    const step = (more: number, y: Mork) => y !== x && y.phase === 'play' && y.open[t] === s.open[t] && ways.push([harm + more, y, first ?? y]);
    for (const cards of [...finds(hand), ...burnt(hand)]) layouts(cards).forEach((m, k) => useful(m, x) && step(1 + cards.filter(wild).length * 3, lay(x, seat, cards, k)));
    x.melds[t].forEach((m, i) => hand.forEach((c) => adds(m, [c], swaps(s)).slice(0, 3).forEach((to, k) => useful(to, x) && step((wild(c) ? 3 : 0.5) + Math.max(0, worth(m, s.rules) - worth(to, s.rules)) + (standIns(to) > standIns(m) && hopeful(s, m) ? m.cards.length : 0) + (swaps(s) && locks(s, m, to) ? 9 : 0), add(x, seat, i, [c], k)))));
  }
  return null;
}

/** One step of the computer: it takes, lays, adds or puts away. It looks only at its own hand and at the table. */
export function think(s: Mork, seat: number, level: number): Mork {
  const t = seat % 2, hand = s.hands[seat], melds = s.melds[t], late = s.stock.length < 9, aid = limps(s, (seat + 2) % 4), choke = level > 0 && !late && limps(s, (seat + 1) % 4), dump = late || aid || (mayOpen(s, t) && hand.length < 9);
  const runs = (cards: number[]) => finds(cards).filter((x) => dump || edge(x[0]) || spot(x[0]) !== spot(x[1]));
  if (s.phase === 'draw') {
    if (take(s, seat) === s) return draw(s, seat);
    // The partner is stuck: is the missing mork on the floor?
    if (aid && s.floor.length && !rescue({ ...s, phase: 'play' }, seat) && rescue(take(s, seat), seat)) return take(s, seat);
    // The partner's last card is known: does the floor bring what makes a place for it?
    if (level > 1 && s.floor.length && !pave({ ...s, phase: 'play' }, seat) && pave(take(s, seat), seat)) return take(s, seat);
    // The floor lets this hand open or go out now. Or else the whole hand can go down as it is: then any drawn card does, because it is the one to throw, while the floor would spoil it.
    if (level > 1 && hand.length < 11) {
      const got = take(s, seat);
      if (finish(got, seat, true) || finish(got, seat, false)) return got;
      if (finish({ ...s, phase: 'play' }, seat, true)) return draw(s, seat);
    }
    // The partner is stuck: whoever takes the floor leaves one card there, so the next foe has to draw and cannot collect. Not when every card to throw is one for the foes, and not for ever, or the stock would never end.
    if (level > 1 && aid && s.floor.length && (s.turns ?? 0) < 90 && hand.some((c) => !wild(c) && !fits(s, 1 - t, c) && !fits(s, t, c))) return take(s, seat);
    // The next one is stuck: nothing is left lying there, so that only the stock remains
    if (choke && s.floor.length > 1) return take(s, seat);
    const all = [...hand, ...s.floor], used = new Set([...runs(all).flat(), ...melds.flatMap((m) => grown(s, m, all).cards), ...s.floor.filter((c) => wild(c) || fits(s, t, c))]);
    // The head of a 20 this team is building is never left there
    const clean = level ? melds.filter((m) => m.cards.length > 3 && hopeful(s, m)) : [], heads = s.floor.filter((c) => head(c, clean, s.rules) && used.add(c)).length;
    // Many cards make long runs, and what stays there is for the next one: one useful card is enough, until what is held may soon be counted
    const good = s.floor.filter((c) => used.has(c)).length, bad = s.floor.length - good, ending = s.open[1 - t] > 0 && (s.hands[(seat + 1) % 4].length < 4 || s.hands[(seat + 3) % 4].length < 4), slow = late || ending ? 1.6 : s.open[t] && dump ? 2 : level > 1 ? -0.4 : -0.1;
    // Who knows the game hardly draws: the floor is known, and what stays there is for the next one. Who does not know it draws and draws.
    const more = level > 1 && !late && !ending ? s.floor.filter((c) => !used.has(c)).reduce((n, c) => n + Math.min(1, ties(c, all, melds, dump) / 8 + head(c, melds, s.rules) / 16 + head(c, s.melds[1 - t], s.rules) / 16 + near(c, known(s, (seat + 1) % 4)) / 4), 0) * 1.5 : 0;
    // A mork lies there for this hand, or for the next one with the cards everybody has seen
    const mork = brings(s, t, all) - brings(s, t, hand) + (level ? brings(s, 1 - t, [...s.floor, ...known(s, (seat + 1) % 4)]) : 0);
    // With the forty on the table only an empty hand counts: what makes the hand fuller stays there, unless it is a new mork
    if (level > 1 && s.open[t] && !mork && !heads && mayOpen(s, t)) {
      const down = (cards: number[]) => new Set([...finds(cards).flat(), ...melds.flatMap((m) => grown(s, m, cards).cards)]).size;
      return s.floor.length > down(all) - down(hand) ? draw(s, seat) : take(s, seat);
    }
    // One that is of no use may be taken to leave nothing to the next one, but not again and again: the same cards would go around the table and the stock would never end
    if (level > 1 && !mork && !heads && (s.turns ?? 99) > 12 + 1.5 * (27 - s.stock.length) && !s.floor.some((c) => used.has(c) || ties(c, hand, melds, dump) > 2)) return draw(s, seat);
    // A deal that drags on is brought to its end: the longer it lasts, the more a card has to be worth
    if (mork + heads * 2 + good + more - bad * slow > [1.4, 0.4, -2.5][level] + Math.max(0, (s.turns ?? 0) - (level > 1 ? 60 : 40)) / 15) return take(s, seat);
    return draw(s, seat);
  }
  if (s.phase === 'sum') return s;
  const out = hand.length < (level > 1 ? 11 : 9) && (finish(s, seat, true) || finish(s, seat, false));
  if (out) return out;
  // His last card has its place already: leave it as it is
  const placed = level > 1 && shown(s, (seat + 2) % 4) && ready(s, (seat + 2) % 4), way = !placed && ((level > 1 && pave(s, seat)) || (aid && rescue(s, seat)));
  if (way) return way;
  // Nobody who knows the game shows what is held in the first two rounds: the others throw what they think is of no use. Only a mork that can be finished is finished at once.
  const hide = !aid && level > 1 && (s.turns ?? 99) < 8;
  // With three cards or fewer and no mork a player only limps along, so the last ones stay in the hand until there is something to open with. With a partner who limps already every card that fits is laid, and never thrown
  const moves: [good: number, next: Mork][] = [], tryIt = (good: number, next: Mork, sure = false) => next !== s && (!placed || ready(next, (seat + 2) % 4)) && (sure || !hide) && (sure || level < 2 || late || s.open[t] || mayOpen(next, t) || next.hands[seat].length > (aid ? 1 : 3)) && (s.open[t] || s.stock.length > 3 || next.hands[seat].length > 1) && moves.push([good, next]);
  // The easier ones do not see everything
  const blind = () => Math.random() < [0.15, 0.05, 0][level];
  melds.forEach((m, i) => {
    // Nobody overlooks a mork that is in the hand
    const had = worth(m, s.rules), sure = worth(grown(s, m, hand), s.rules) > had;
    for (const c of hand) {
      const [to] = adds(m, [c], swaps(s));
      const has = to ? worth(to, s.rules) : 0;
      if (!to || (!sure && blind()) || has < had) continue;
      if (swaps(s) && ((!late && closes(m, to)) || (s.stock.length > 3 && locks(s, m, to))) && (mayOpen(s, t) || has <= had)) continue;
      // An ace in front locks the two up for nothing, and breaks aces that lie as equal cards
      if (!late && to.suit >= 0 && !to.at && m.at && has <= had) continue;
      const n = to.cards.length, gain = has > had, next = add(s, seat, i, [c]);
      if (standIns(to) <= standIns(m)) {
        tryIt(20 + n * 2 - standIns(to) * 6 - (m.suit < 0 ? 15 : 0) + (gain ? 40 : 0), next, sure);
      } else if (!hopeful(s, m) && (gain || (late && !(standIns(m) === 1 && hopeful(s, m, 1))))) tryIt((gain ? 45 : 4) + (own(c, m.suit) ? 1 : 0), next, gain);
    }
  });
  for (let cards of finds(hand)) {
    const set = spot(cards[0]) === spot(cards[1]);
    // Two, three and four lie free; ace, two and three are laid only when there is no hope for the two any more
    if (!set && !late && spot(cards[0]) === 13 && cards.length < 7) cards = cards.slice(1);
    // Three equal cards may still serve the partner's runs: four wait until the team has laid something, only five go down at once
    if (!blind() && (set ? dump || (edge(cards[0]) && (level < 2 || cards.length > (melds.length ? 3 : 4))) : s.stock.length < 4 || !awaits(s, t, cards))) tryIt(18 + cards.length * 3 - (set ? 10 : 0), lay(s, seat, cards));
  }
  if (late) for (const cards of burnt(hand)) tryIt(cards.filter(wild).length > 1 ? 5 : 6, lay(s, seat, cards));
  const best = moves.sort((a, b) => b[0] - a[0])[0];
  if (best) return best[1];
  // Nobody hands the others a 20, or the next card of one: only when there is nothing else to throw
  const grows = (c: number) => Math.max(0, ...s.melds[1 - t].map((m) => (m.cards.length < 7 && hopeful(s, m) && adds(m, [c], swaps(s)).some((x) => !standIns(x)) ? m.cards.length ** 2 * 3 : 0)));
  const cost = (c: number) => {
    const theirs = level > 0 && fits(s, 1 - t, c) ? (level > 1 ? 20 : choke ? 15 : 3) + Math.min(8, s.floor.length) + (level > 1 ? grows(c) : 0) : 0, gift = level ? brings(s, 1 - t, [...s.floor, c, ...known(s, (seat + 1) % 4)]) * (level > 1 ? 9 : 2) : 0;
    // The middle of a suit is what every run goes through, and the head of a mork is never thrown
    const twin = hand.some((o) => o !== c && o % 52 === c % 52 && !wild(c)), keep = level && !wild(c) ? (twin ? 0 : head(c, melds, s.rules) * 3) + (late || edge(c) ? 0 : 6) : 0;
    // The best ones remember what the next one collects and had no use for, and throw the partner what goes with his cards when it is of no use to the others
    const foes = near(c, known(s, (seat + 1) % 4)) * 1.5 + near(c, known(s, (seat + 3) % 4)) * 0.5, help = near(c, known(s, (seat + 2) % 4));
    const mind = level > 1 && !wild(c) ? foes + help * (foes || theirs || head(c, s.melds[1 - t], s.rules) ? 1 : -2) - Math.min(2, near(c, s.threw?.[(seat + 1) % 4] ?? [])) + head(c, s.melds[1 - t], s.rules) * 0.4 : 0;
    // The same card lies in a run of theirs already: they have no use for a second one, and of any other card nobody can be sure
    const safe = level && !wild(c) && !theirs && s.melds[1 - t].some((m) => m.suit >= 0 && m.cards.some((o) => o % 52 === c % 52 && o < JOKER)) ? -5 : 0;
    return gift + safe + keep + mind + (wild(c) ? 90 : 0) + ties(c, hand, melds, dump) + (fits(s, t, c) ? 9 : 0) + theirs - (late ? half(c) * 3 : half(c)) + Math.random() * [4, 2, 0][level];
  };
  const away = hand.filter((c) => !back(s, c)).map((c) => [cost(c), c]).sort((a, b) => a[0] - b[0]);
  for (const [, c] of away) {
    const next = toss(s, seat, c);
    if (next !== s) return next;
  }
  return s;
}
