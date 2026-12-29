import { avoids, best, cleanRules, deal, DEALS, follow, imagine, LEVEL, put, rankOf, runOut, SEATS, suitOf, taker, yesNo, type Play, type Rule, type Rules } from './tricks';

/** Trix: every player owns a kingdom and names its games. Four of them punish, the last one, trix, pays. */
export const [KING, QUEENS, DIAMONDS, SLAPS, TRIX, COMPLEX] = [0, 1, 2, 3, 4, 5];
/** The king of hearts and the seven that opens the first kingdom */
export const KOH = 13 + 11, SEVEN = 13 + 5;
export const isQueen = (c: number) => rankOf(c) === 10, isDiamond = (c: number) => suitOf(c) === 3;
export interface Trix extends Play {
  rules: Rules;
  phase: 'pick' | 'double' | 'play' | 'sum';
  /** Whose kingdom, how many are over, and the games still to be named in it */
  king: number;
  over: number;
  left: number[];
  game: number;
  turn: number;
  /** Doubled cards lie open; `asked`: who has answered, one bit each */
  open: number[];
  asked: number;
  took: number[];
  /** Cards that cost something, by the one who took them */
  bad: number[][];
  /** Points of this hand and of the whole game */
  pts: number[];
  scores: number[];
  /** Trix: the lowest and highest card lying in each suit, -1 when closed, and who finished in which order */
  rows: [number, number][];
  out: number[];
  passed: number;
  winners: number[] | null;
}
export const TRIX_RULES: Rule[] = [
  { key: 'team', ar: 'مين مع مين؟', en: 'Who plays with whom?', pick: [[0, 'كل واحد لحاله', 'Everyone alone'], [1, 'شراكة', 'Partners']] },
  { key: 'mix', ar: 'نوع التركس', en: 'Kind of trix', pick: [[0, 'عادي', 'Classic'], [1, 'كومبلكس', 'Complex']] },
  { key: 'kings', ar: 'كم مملكة؟', en: 'Kingdoms', pick: [[1, '1', '1'], [2, '2', '2'], [4, '4', '4']] },
  yesNo('dbl', 'في تدبيل للشيخ والبنات؟', 'Doubling the king and queens?'),
  yesNo('lock', 'بالشيخ ممنوع تبلّش كبة؟', 'King game: no leading hearts?'),
  yesNo('must', 'إذا مقطوع لازم ترمي ورقة العقوبة؟', 'Out of suit: must throw a bad card?'),
  LEVEL,
  { ...SEATS, when: (r) => Boolean(r.team) },
];
export const TRIX_BASE: Rules = { team: 0, mix: 0, kings: 4, dbl: 1, lock: 1, must: 0, level: 0, seats: 2 };

const contracts = (r: Rules) => (r.mix ? [COMPLEX, TRIX] : [KING, QUEENS, DIAMONDS, SLAPS, TRIX]);
export function newTrix(rules: Rules = TRIX_BASE, old?: Trix): Trix {
  const r = cleanRules(TRIX_RULES, TRIX_BASE, rules), hands = deal(), four = [0, 0, 0, 0];
  const over = old ? old.over + Number(!old.left.length) : 0, king = old ? (old.left.length ? old.king : (old.king + 1) % 4) : hands.findIndex((h) => h.includes(SEVEN));
  return { rules: r, phase: 'pick', king, over, left: old?.left.length ? old.left : contracts(r), game: -1, turn: king, lead: king, open: [], asked: 0, took: four, bad: [[], [], [], []], pts: four, scores: old?.scores || four, rows: Array.from({ length: 4 }, (): [number, number] => [-1, -1]), out: [], passed: -1, winners: null, hands, trick: [], voids: four };
}
/** The cards a player may double before a hand begins */
export const canDouble = (s: Trix, seat: number) => s.hands[seat].filter((c) => (s.game !== QUEENS && c === KOH) || (s.game !== KING && isQueen(c)));
export function pick(s: Trix, seat: number, game: number): Trix {
  if (s.phase !== 'pick' || seat !== s.king || !s.left.includes(game)) return s;
  const next: Trix = { ...s, game, left: s.left.filter((g) => g !== game) };
  if (!s.rules.dbl || game === TRIX || game === DIAMONDS || game === SLAPS) return { ...next, phase: 'play' };
  return { ...next, phase: 'double', asked: next.hands.reduce((m, _h, i) => m | (canDouble(next, i).length ? 0 : 1 << i), 0) };
}
export function double(s: Trix, seat: number, cards: number[]): Trix {
  if (s.phase !== 'double' || (s.asked >> seat) & 1) return s;
  const asked = s.asked | (1 << seat), open = [...s.open, ...canDouble(s, seat).filter((c) => cards.includes(c))];
  return { ...s, asked, open, phase: asked === 15 ? 'play' : 'double' };
}

/** What a card costs its taker, before doubling */
export const cost = (game: number, c: number) =>
  ((game === KING || game === COMPLEX) && c === KOH ? 75 : 0) + ((game === QUEENS || game === COMPLEX) && isQueen(c) ? 25 : 0) + ((game === DIAMONDS || game === COMPLEX) && isDiamond(c) ? 10 : 0);
const slap = (game: number) => (game === SLAPS || game === COMPLEX ? 15 : 0);
const total = (game: number) => [75, 100, 130, 195, 0, 500][game];

/** Counts one trick into `pts`; gives back the cost before doubling, to know when nothing is left. */
function score(game: number, open: number[], pts: number[], trick: number[], lead: number, by: number) {
  let sum = slap(game);
  pts[by] -= sum;
  trick.forEach((c, i) => {
    const n = cost(game, c), from = (lead + i) % 4;
    if (!n) return;
    sum += n;
    pts[by] -= n;
    if (!open.includes(c)) return;
    // A doubled card costs twice, and the second half goes to the one who showed it,
    // or, if that one had to take it, to the one who led. Leading it yourself costs once.
    const extra = c === KOH ? 75 : 25, to = from === by ? lead : from;
    pts[by] -= extra;
    pts[to] += extra;
  });
  return sum;
}
const allowed = (s: Trix) => (hand: number[], trick: number[]) => {
  if (!trick.length) {
    const rest = s.rules.lock && (s.game === KING || s.game === COMPLEX) ? hand.filter((c) => suitOf(c) !== 1) : hand;
    return rest.length ? rest : hand;
  }
  const can = follow(hand, trick);
  if (!s.rules.must || suitOf(can[0]) === suitOf(trick[0])) return can;
  const bad = can.filter((c) => cost(s.game, c));
  return bad.length ? bad : can;
};
/** Trix: jacks open a suit, then up to the ace and down to the two */
const fits = (rows: [number, number][], c: number) => {
  const [lo, hi] = rows[suitOf(c)], r = rankOf(c);
  return lo < 0 ? r === 9 : r === lo - 1 || r === hi + 1;
};
const grow = (rows: [number, number][], c: number) => rows.map((x, i): [number, number] => (i !== suitOf(c) ? x : x[0] < 0 ? [9, 9] : [Math.min(x[0], rankOf(c)), Math.max(x[1], rankOf(c))]));
export function cardsFor(s: Trix, seat: number): number[] {
  if (s.phase !== 'play' || s.turn !== seat || s.trick.length === 4) return [];
  return s.game === TRIX ? s.hands[seat].filter((c) => fits(s.rows, c)) : allowed(s)(s.hands[seat], s.trick);
}
const PRIZE = [200, 150, 100, 50];
const nextIn = (hands: number[][], seat: number) => [1, 2, 3].map((i) => (seat + i) % 4).find((i) => hands[i].length) ?? seat;

export function play(s: Trix, seat: number, card: number): Trix {
  if (!cardsFor(s, seat).includes(card)) return s;
  if (s.game !== TRIX) {
    const next = put(s, seat, card);
    return { ...next, turn: next.trick.length === 4 ? -1 : (seat + 1) % 4 };
  }
  const hands = s.hands.map((h, i) => (i === seat ? h.filter((c) => c !== card) : h)), out = [...s.out], pts = [...s.pts];
  if (!hands[seat].length) pts[seat] = PRIZE[out.push(seat) - 1];
  // Three are home: the last one gets what is left
  if (out.length === 3) pts[[0, 1, 2, 3].find((i) => !out.includes(i))!] = PRIZE[3];
  const next = { ...s, hands, rows: grow(s.rows, card), out, pts, passed: -1, turn: nextIn(hands, seat) };
  return out.length === 3 ? close(next) : next;
}
export const pass = (s: Trix): Trix => (s.game === TRIX && s.phase === 'play' && s.turn >= 0 && !cardsFor(s, s.turn).length ? { ...s, passed: s.turn, turn: nextIn(s.hands, s.turn) } : s);
export const trickTo = (s: Trix) => (s.trick.length === 4 ? (s.lead + taker(s.trick, -1)) % 4 : -1);

/** Totals as they count: each alone, or partners together */
export const tally = (s: Trix, n: number[]) => (s.rules.team ? n.map((x, i) => x + n[(i + 2) % 4]) : n);
function close(s: Trix): Trix {
  const scores = s.scores.map((n, i) => n + s.pts[i]), end = !s.left.length && s.over + 1 >= s.rules.kings, all = tally(s, scores), top = Math.max(...all);
  return { ...s, phase: 'sum', turn: -1, scores, winners: end ? [0, 1, 2, 3].filter((i) => all[i] === top) : null };
}
const spent = (s: Trix, bad: number[][], tricks: number) => bad.flat().reduce((a, c) => a + cost(s.game, c), 0) + tricks * slap(s.game);
export function settle(s: Trix): Trix {
  const by = trickTo(s);
  if (by < 0) return s;
  const pts = [...s.pts], took = s.took.map((n, i) => n + Number(i === by)), bad = s.bad.map((b, i) => (i === by ? [...b, ...s.trick.filter((c) => cost(s.game, c))] : b));
  score(s.game, s.open, pts, s.trick, s.lead, by);
  const next = { ...s, trick: [], lead: by, turn: by, pts, took, bad };
  // Nothing left to lose: the hand is over
  return spent(s, bad, took.reduce((a, b) => a + b)) >= total(s.game) ? close(next) : next;
}
export const nextHand = (s: Trix) => (s.phase === 'sum' && !s.winners ? newTrix(s.rules, s) : s);

const pain = (s: Trix) => (c: number) => cost(s.game, c) / 25 + (s.game !== QUEENS && (s.game === KING || s.game === COMPLEX) && c === 25 ? 2 : 0) + (isQueen(c - 1) || isQueen(c - 2) ? cost(s.game, c - (rankOf(c) - 10)) / 50 : 0);
/** How good it is for a player that the hand ended so */
const worth = (s: Trix, seat: number, pts: number[]) => pts.reduce((a, n, i) => a + (i === seat ? n : s.rules.team && i === (seat + 2) % 4 ? n : -n / (s.rules.team ? 1 : 3)), 0);
function ending(s: Trix, seat: number, hands: number[][], card?: number) {
  const pts = [...s.pts], trick = card === undefined ? [...s.trick] : [...s.trick, card];
  if (card !== undefined) hands[seat].splice(hands[seat].indexOf(card), 1);
  let gone = spent(s, s.bad, s.took.reduce((a, b) => a + b));
  runOut(hands, trick, s.lead, -1, avoids(pain(s)), allowed(s), (t, l, by) => (gone += score(s.game, s.open, pts, t, l, by)) >= total(s.game));
  return worth(s, seat, pts);
}
/** In trix: open the way for my own cards, and keep others waiting for the rest. */
function stepCard(hand: number[], can: number[]) {
  let top = -99, pickd = can[0];
  for (const c of can) {
    const r = rankOf(c), beyond = hand.filter((x) => suitOf(x) === suitOf(c) && x !== c && (r === 9 || (r < 9 ? x < c : x > c)));
    const v = beyond.reduce((a, x) => a + Math.abs(rankOf(x) - r), 0) + (beyond.length ? 0 : r === 0 || r === 12 ? 1 : -4);
    if (v > top) [top, pickd] = [v, c];
  }
  return pickd;
}
function endingTrix(s: Trix, seat: number, hands: number[][], card?: number) {
  const pts = [...s.pts], low = s.rows.map((r) => r[0]), up = s.rows.map((r) => r[1]);
  let out = s.out.length, turn = seat, still = 0;
  for (let first = card; out < 3 && still < 4; turn = (turn + 1) % 4) {
    const hand = hands[turn], can = first !== undefined ? [first] : hand.filter((c) => { const i = suitOf(c), r = rankOf(c); return low[i] < 0 ? r === 9 : r === low[i] - 1 || r === up[i] + 1; });
    if (!can.length) { still++; continue; }
    still = 0;
    const c = first ?? stepCard(hand, can), i = suitOf(c), r = rankOf(c);
    first = undefined;
    hand.splice(hand.indexOf(c), 1);
    if (low[i] < 0) low[i] = up[i] = 9;
    else if (r < low[i]) low[i] = r;
    else up[i] = r;
    if (!hand.length) pts[turn] = PRIZE[out++];
  }
  hands.forEach((h, i) => h.length && (pts[i] = 50));
  return worth(s, seat, pts);
}
const mean = (deals: number, f: () => number) => Array.from({ length: deals }, f).reduce((a, b) => a + b, 0) / deals;

export function think(s: Trix, seat: number, level: number): Trix {
  const deals = [6, 12, 24][level];
  if (s.phase === 'pick') {
    // The game in which this hand does better than hands usually do
    const usual = (g: number) => (g === TRIX ? worth(s, seat, s.rules.team ? [125, 125, 125, 125] : [125, 125, 125, 125]) : 0);
    const value = s.left.map((game) => mean(deals, () => {
      const t = { ...s, game }, hands = imagine(t, seat);
      return (game === TRIX ? endingTrix(t, seat, hands) : ending(t, seat, hands)) - usual(game);
    }));
    return pick(s, seat, s.left[value.indexOf(Math.max(...value))]);
  }
  if (s.phase === 'double') {
    const yes = canDouble(s, seat).filter((c) => {
      const t = { ...s, open: [...s.open, c] };
      return mean(deals * 2, () => ending(t, seat, imagine(t, seat, s.open))) > mean(deals * 2, () => ending(s, seat, imagine(s, seat, s.open))) + 8;
    });
    return double(s, seat, level ? yes : []);
  }
  const can = cardsFor(s, seat);
  if (!can.length) return pass(s);
  if (!level && Math.random() < 0.2) return play(s, seat, can[Math.floor(Math.random() * can.length)]);
  if (!level) return play(s, seat, s.game === TRIX ? stepCard(s.hands[seat], can) : avoids(pain(s))(seat, can, s.trick, s.lead, s.hands[seat]));
  const run = s.game === TRIX ? endingTrix : ending;
  return play(s, seat, best(can, DEALS[level], (c, d) => run(s, seat, d, c), () => imagine(s, seat, s.open)));
}
