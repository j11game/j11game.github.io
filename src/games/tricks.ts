import type { Card } from './cards';

/**
 * What tarneeb and trix share: four people, thirteen cards each, one card a turn.
 * A card is a number, suit * 13 + rank (0 is the two, 12 the ace), so a whole game fits in a short message.
 */
export const NAMES = 'SHCD', SIGN = ['♠', '♥', '♣', '♦'];
export const suitOf = (c: number) => Math.floor(c / 13), rankOf = (c: number) => c % 13;
export const face = (c: number, faceUp = true): Card => ({ id: NAMES[suitOf(c)] + (((rankOf(c) + 1) % 13) + 1), suit: NAMES[suitOf(c)] as Card['suit'], value: ((rankOf(c) + 1) % 13) + 1, faceUp });
export const cardNo = (id: string) => NAMES.indexOf(id[0]) * 13 + ((Number(id.slice(1)) + 11) % 13);

/** House rules: every line of the settings window. The first number of a choice is what is stored. */
export interface Rule { key: string; ar: string; en: string; pick: [value: number, ar: string, en: string][]; when?: (r: Rules) => boolean }
export type Rules = Record<string, number>;
/** Only what the window offers, whoever sent it. `base` holds the usual rules. */
export const cleanRules = (all: Rule[], base: Rules, r?: Partial<Rules> | null): Rules =>
  Object.fromEntries(all.map(({ key, pick }) => [key, pick.some(([v]) => v === r?.[key]) ? r![key]! : base[key]]));
export const LEVEL: Rule = { key: 'level', ar: 'الكمبيوتر', en: 'Computer', pick: [[0, 'سهل', 'Easy'], [1, 'وسط', 'Medium'], [2, 'صعب', 'Hard']] };
export const SEATS: Rule = { key: 'seats', ar: 'إذا لعبتوا على جهازين', en: 'On two devices', pick: [[2, 'سوا بفريق واحد', 'One team'], [1, 'ضد بعض', 'Against each other']] };
export const yesNo = (key: string, ar: string, en: string, when?: Rule['when']): Rule => ({ key, ar, en, pick: [[1, 'إي', 'Yes'], [0, 'لأ', 'No']], when });

export interface Play {
  hands: number[][];
  /** Cards on the table; the first was played by `lead` */
  trick: number[];
  lead: number;
  /** Suits each player is known not to have, one bit each */
  voids: number[];
}

export function shuffled(cards: number[], rnd = Math.random) {
  const a = [...cards];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
export function deal(rnd = Math.random): number[][] {
  const pack = shuffled(Array.from({ length: 52 }, (_, i) => i), rnd);
  return [0, 1, 2, 3].map((p) => pack.slice(p * 13, p * 13 + 13).sort((a, b) => suitOf(a) - suitOf(b) || b - a));
}
export const follow = (hand: number[], trick: number[]) => {
  const same = trick.length ? hand.filter((c) => suitOf(c) === suitOf(trick[0])) : [];
  return same.length ? same : hand;
};
/** Which card of the trick takes it. `trump` is a suit, or -1 for none. */
export function taker(trick: number[], trump: number) {
  let top = 0;
  for (let i = 1; i < trick.length; i++) {
    const a = suitOf(trick[i]), b = suitOf(trick[top]);
    if (a === b ? trick[i] > trick[top] : a === trump) top = i;
  }
  return top;
}
/** Puts a card on the table and remembers who had to show that a suit is finished. */
export function put<T extends Play>(s: T, seat: number, card: number): T {
  const gone = s.trick.length && suitOf(card) !== suitOf(s.trick[0]) ? 1 << suitOf(s.trick[0]) : 0;
  return { ...s, hands: s.hands.map((h, i) => (i === seat ? h.filter((c) => c !== card) : h)), trick: [...s.trick, card], voids: s.voids.map((v, i) => (i === seat ? v | gone : v)) };
}

/** The computer never looks at your cards: it deals the unseen ones again, in a way that fits what everybody saw. */
export function imagine(s: Play, me: number, open: number[] = []): number[][] {
  const out = s.hands.map((h, i) => (i === me ? [...h] : h.filter((c) => open.includes(c))));
  const can = (c: number) => [0, 1, 2, 3].filter((i) => out[i].length < s.hands[i].length && !((s.voids[i] >> suitOf(c)) & 1));
  const rest = shuffled(s.hands.flatMap((h, i) => (i === me ? [] : h.filter((c) => !open.includes(c)))));
  for (const c of rest.map((c) => [can(c).length, c]).sort((a, b) => a[0] - b[0]).map((x) => x[1])) {
    let seats = can(c);
    if (!seats.length) seats = [0, 1, 2, 3].filter((i) => out[i].length < s.hands[i].length);
    // More empty places, more likely
    const places = seats.flatMap((i) => Array(s.hands[i].length - out[i].length).fill(i));
    out[places[Math.floor(Math.random() * places.length)]].push(c);
  }
  return out;
}

export type Choose = (seat: number, can: number[], trick: number[], lead: number, hand: number[]) => number;
/** Plays a hand to its end in the head. `end` hears about every trick and may stop it. */
export function runOut(hands: number[][], trick: number[], lead: number, trump: number, choose: Choose, allowed: (hand: number[], trick: number[]) => number[], end: (trick: number[], lead: number, by: number) => boolean | void) {
  for (;;) {
    if (trick.length === 4) {
      const by = (lead + taker(trick, trump)) % 4;
      if (end(trick, lead, by)) return;
      lead = by;
      trick = [];
    }
    const seat = (lead + trick.length) % 4, hand = hands[seat];
    if (!hand.length) return;
    const card = choose(seat, allowed(hand, trick), trick, lead, hand);
    hand.splice(hand.indexOf(card), 1);
    trick = [...trick, card];
  }
}
/** Tries every card in many imagined deals and takes the one that does best. */
export function best(cards: number[], deals: number, value: (card: number, deal: number[][]) => number, fresh: () => number[][]) {
  if (cards.length < 2) return cards[0];
  const sum = cards.map(() => 0);
  for (let i = 0; i < deals; i++) {
    const d = fresh();
    cards.forEach((c, k) => (sum[k] += value(c, d.map((h) => [...h]))));
  }
  return cards[sum.indexOf(Math.max(...sum))];
}

const least = (cards: number[], cost: (c: number) => number) => cards.reduce((a, b) => (cost(b) < cost(a) ? b : a));
/** A plain player who wants tricks, together with the one sitting opposite. */
export const wants = (trump: number): Choose => (seat, can, trick, lead, hand) => {
  const cheap = least(can, (c) => rankOf(c) + (suitOf(c) === trump ? 20 : 0));
  if (!trick.length) {
    const mine = hand.filter((c) => suitOf(c) === trump);
    if (mine.length > 3) return Math.max(...mine);
    return can.find((c) => rankOf(c) === 12) ?? cheap;
  }
  const top = taker(trick, trump), last = trick.length === 3;
  if ((lead + top - seat) % 2 === 0 && (last || rankOf(trick[top]) > 9 || suitOf(trick[top]) === trump)) return cheap;
  const win = can.filter((c) => taker([...trick, c], trump) === trick.length);
  if (!win.length) return cheap;
  return last || suitOf(win[0]) !== suitOf(trick[0]) ? Math.min(...win) : Math.max(...win);
};
/** A plain player who wants to take nothing. `pain`: how much a card hurts. */
export const avoids = (pain: (c: number) => number): Choose => (_seat, can, trick) => {
  if (!trick.length) return least(can, (c) => rankOf(c) + pain(c));
  if (suitOf(can[0]) !== suitOf(trick[0])) return least(can, (c) => -pain(c) * 20 - rankOf(c));
  const under = can.filter((c) => taker([...trick, c], -1) !== trick.length);
  if (under.length) return least(under, (c) => -pain(c) * 20 - rankOf(c));
  return trick.length === 3 ? least(can, (c) => pain(c) * 20 - rankOf(c)) : least(can, (c) => pain(c) * 20 + rankOf(c));
};
/** Imagined deals by level. Easy plays by feeling, and not always well. */
export const DEALS = [0, 7, 36];
