import { best, cleanRules, deal, DEALS, follow, imagine, LEVEL, put, runOut, SEATS, suitOf, taker, wants, yesNo, type Play, type Rule, type Rules } from './tricks';

/** Tarneeb with the house rules of every family, and the Syrian forty-one. Players 0 and 2 against 1 and 3. */
export interface Tarneeb extends Play {
  rules: Rules;
  phase: 'bid' | 'suit' | 'play' | 'sum';
  dealer: number;
  turn: number;
  /** -1 not spoken yet, 0 pass */
  bids: number[];
  bidder: number;
  /** A suit, -1 for none, null until it is named */
  trump: number | null;
  took: number[];
  /** Two teams, or four people in forty-one */
  scores: number[];
  gain: number[];
  round: number;
  winner: 0 | 1 | null;
}
const pairs = (r: Rules) => r.kind !== 41;
export const TARNEEB_RULES: Rule[] = [
  { key: 'kind', ar: 'نوع اللعب', en: 'Game', pick: [[0, 'طرنيب', 'Tarneeb'], [41, 'سوري 41', 'Syrian 41']] },
  { key: 'goal', ar: 'اللعب لكام؟', en: 'Play to', pick: [[31, '31', '31'], [41, '41', '41'], [61, '61', '61']] },
  { key: 'min', ar: 'أقل طلب', en: 'Lowest bid', pick: [[7, '7', '7'], [8, '8', '8'], [9, '9', '9']], when: pairs },
  { key: 'once', ar: 'المزاودة', en: 'Bidding', pick: [[0, 'لآخر واحد', 'Until one is left'], [1, 'كل واحد مرة', 'One bid each']], when: pairs },
  { key: 'force', ar: 'إذا الكل قال باص', en: 'If everyone passes', pick: [[0, 'منوزّع من جديد', 'Deal again'], [1, 'الموزّع مجبور', 'Dealer must bid']], when: pairs },
  yesNo('open', 'أول ورقة لازم طرنيب؟', 'First card must be a trump?', pairs),
  yesNo('none', 'مسموح بلا طرنيب؟', 'No trumps allowed?', pairs),
  yesNo('kaboot', 'الكبوت (13 أكلة) بـ 16؟', 'All 13 tricks give 16?', pairs),
  LEVEL,
  SEATS,
];
export const TARNEEB_BASE: Rules = { kind: 0, goal: 41, min: 7, once: 0, force: 0, open: 0, none: 0, kaboot: 1, level: 0, seats: 2 };

export function newTarneeb(rules: Rules = TARNEEB_BASE, scores?: number[], dealer = Math.floor(Math.random() * 4), round = 1): Tarneeb {
  const r = cleanRules(TARNEEB_RULES, TARNEEB_BASE, rules), first = (dealer + 1) % 4;
  return { rules: r, phase: 'bid', dealer, turn: first, bids: [-1, -1, -1, -1], bidder: -1, trump: pairs(r) ? null : 1, hands: deal(), trick: [], lead: first, voids: [0, 0, 0, 0], took: [0, 0, 0, 0], scores: scores || (pairs(r) ? [0, 0] : [0, 0, 0, 0]), gain: [], round, winner: null };
}
export const isPairs = (s: Tarneeb) => pairs(s.rules);
const high = (s: Tarneeb) => Math.max(0, ...s.bids);
/** What a bid is worth in forty-one: from seven on it counts twice. */
export const worth = (n: number) => (n > 6 ? n * 2 : n);

/** The bids this player may say now; 0 is a pass. */
export function bidsFor(s: Tarneeb, seat: number): number[] {
  if (s.phase !== 'bid' || s.turn !== seat) return [];
  if (!pairs(s.rules)) return Array.from({ length: 12 }, (_, i) => i + 2);
  const top = high(s), lastWord = s.rules.once && seat === s.dealer && top ? top : top + 1;
  const from = Math.max(s.rules.min, lastWord), up = Array.from({ length: Math.max(0, 14 - from) }, (_, i) => from + i);
  const stuck = s.rules.force && !top && seat === s.dealer;
  return stuck ? up : [0, ...up];
}
export function sayBid(s: Tarneeb, seat: number, n: number): Tarneeb {
  if (!bidsFor(s, seat).includes(n)) return s;
  const bids = s.bids.map((b, i) => (i === seat ? n : b)), next = { ...s, bids };
  if (!pairs(s.rules)) {
    if (bids.includes(-1)) return { ...next, turn: (seat + 1) % 4 };
    if (bids.reduce((a, b) => a + worth(b), 0) < 11) return newTarneeb(s.rules, s.scores, (s.dealer + 1) % 4, s.round);
    return { ...next, phase: 'play', turn: s.lead };
  }
  const bidder = n ? seat : s.bidder;
  let to = (seat + 1) % 4;
  if (s.rules.once) to = bids[to] === -1 ? to : -1;
  else {
    for (let i = 0; i < 3 && (bids[to] === 0 || to === bidder); i++) to = (to + 1) % 4;
    if (bids[to] === 0 || to === bidder) to = -1;
  }
  if (n === 13) to = -1;
  if (to >= 0) return { ...next, bidder, turn: to };
  if (bidder < 0) return newTarneeb(s.rules, s.scores, s.dealer, s.round);
  return { ...next, bidder, phase: 'suit', turn: bidder };
}
export const nameSuit = (s: Tarneeb, seat: number, suit: number): Tarneeb =>
  s.phase === 'suit' && seat === s.bidder && (suit >= 0 ? suit < 4 : s.rules.none) ? { ...s, trump: suit, phase: 'play', lead: seat, turn: seat } : s;

const allowed = (s: Tarneeb) => (hand: number[], trick: number[]) => {
  if (!trick.length && s.rules.open && pairs(s.rules) && hand.length === 13) {
    const t = hand.filter((c) => suitOf(c) === s.trump);
    if (t.length) return t;
  }
  return follow(hand, trick);
};
export const cardsFor = (s: Tarneeb, seat: number) => (s.phase === 'play' && s.turn === seat && s.trick.length < 4 ? allowed(s)(s.hands[seat], s.trick) : []);
export function play(s: Tarneeb, seat: number, card: number): Tarneeb {
  if (!cardsFor(s, seat).includes(card)) return s;
  const next = put(s, seat, card);
  return { ...next, turn: next.trick.length === 4 ? -1 : (seat + 1) % 4 };
}
export const trickTo = (s: Tarneeb) => (s.trick.length === 4 ? (s.lead + taker(s.trick, s.trump ?? -1)) % 4 : -1);

function count(s: Tarneeb, took: number[]): number[] {
  if (!pairs(s.rules)) return s.bids.map((b, i) => (took[i] >= b ? worth(b) : -worth(b)));
  const team = s.bidder % 2, bid = s.bids[s.bidder], got = took[team] + took[team + 2], out = [0, 0];
  if (got >= bid) out[team] = got === 13 ? (bid === 13 ? 26 : s.rules.kaboot ? 16 : 13) : got;
  else {
    out[team] = bid === 13 ? -16 : -bid;
    out[1 - team] = (13 - got) * (bid === 13 ? 2 : 1);
  }
  return out;
}
/** The trick goes to its winner; after the last one the hand is counted. */
export function settle(s: Tarneeb): Tarneeb {
  const by = trickTo(s);
  if (by < 0) return s;
  const took = s.took.map((n, i) => n + Number(i === by)), next = { ...s, trick: [], lead: by, turn: by, took };
  if (s.hands.some((h) => h.length)) return next;
  const gain = count(s, took), scores = s.scores.map((n, i) => n + gain[i]), goal = s.rules.goal;
  // Forty-one: one of the two reaches the goal while the other is above zero
  const sum = pairs(s.rules) ? scores : [scores[0] + scores[2], scores[1] + scores[3]];
  const done = [0, 1].map((t) => (pairs(s.rules) ? scores[t] >= goal : Math.max(scores[t], scores[t + 2]) >= goal && Math.min(scores[t], scores[t + 2]) > 0));
  const winner = done[0] && done[1] ? (sum[0] === sum[1] ? null : sum[0] > sum[1] ? 0 : 1) : done[0] ? 0 : done[1] ? 1 : null;
  return { ...next, phase: 'sum', turn: -1, gain, scores, winner };
}
export const nextHand = (s: Tarneeb) => (s.phase === 'sum' && s.winner === null ? newTarneeb(s.rules, s.scores, (s.dealer + 1) % 4, s.round + 1) : s);

/** How the hand would end for this player's side if everybody played on from here. */
function ending(s: Tarneeb, seat: number, card: number, hands: number[][]): number {
  const took = [...s.took], trick = [...s.trick, card];
  hands[seat].splice(hands[seat].indexOf(card), 1);
  runOut(hands, trick, s.lead, s.trump ?? -1, wants(s.trump ?? -1), follow, (_t, _l, by) => void took[by]++);
  const g = count(s, took), mine = (i: number) => (i % 2 === seat % 2 ? 1 : -1);
  return g.reduce((a, n, i) => a + n * mine(i), 0) + took.reduce((a, n, i) => a + n * mine(i) * 0.1, 0);
}
/** Tricks to expect with this trump: for both partners, or for this player alone. */
function hope(s: Tarneeb, seat: number, trump: number, deals: number) {
  let sum = 0;
  for (let i = 0; i < deals; i++) {
    const lead = pairs(s.rules) ? seat : s.lead;
    runOut(imagine(s, seat), [], lead, trump, wants(trump), follow, (_t, _l, by) => void (sum += Number(pairs(s.rules) ? by % 2 === seat % 2 : by === seat)));
  }
  return sum / deals;
}
export function think(s: Tarneeb, seat: number, level: number): Tarneeb {
  if (s.phase === 'play') {
    const can = cardsFor(s, seat);
    if (!level) return play(s, seat, Math.random() < 0.2 ? can[Math.floor(Math.random() * can.length)] : wants(s.trump ?? -1)(seat, can, s.trick, s.lead, s.hands[seat]));
    return play(s, seat, best(can, DEALS[level], (c, d) => ending(s, seat, c, d), () => imagine(s, seat)));
  }
  const suits = s.rules.none ? [0, 1, 2, 3, -1] : [0, 1, 2, 3], deals = [10, 16, 30][level];
  if (!pairs(s.rules)) {
    const n = Math.max(2, Math.min(13, Math.floor(hope(s, seat, 1, deals * 2) + 0.15)));
    return sayBid(s, seat, n);
  }
  const all = suits.map((t) => hope(s, seat, t, deals)), top = Math.max(...all);
  if (s.phase === 'suit') return nameSuit(s, seat, suits[all.indexOf(top)]);
  const can = bidsFor(s, seat), up = can.filter(Boolean), mate = s.bidder === (seat + 2) % 4;
  // The careful one leaves a partner's bid alone unless the hand is clearly better
  const dare = Math.floor(top - (mate ? 1 : 0) + [-0.4, 0.1, 0.1][level]);
  if (!can.includes(0)) return sayBid(s, seat, up[0]);
  return sayBid(s, seat, up.length && dare >= up[0] ? (s.rules.once ? Math.min(dare, 13) : up[0]) : 0);
}
