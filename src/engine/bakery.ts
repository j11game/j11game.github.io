import { seeded } from './seeded';

/**
 * The rules of the cake shop, without any drawing: guests, ovens, cooks and money. One device runs `step`;
 * a linked friend only gets the state and keeps it moving with `glide` until the next one comes.
 */
export const DAYS = 365, ENTER = 1.5;
/** Cakes by number. The last two are baked treats that take no cream. */
export const ROUND = 0, SQUARE = 1, HEART = 2, FLOWER = 3, KUNAFA = 4, MAAMOUL = 5;
export const CHERRY = 0, CANDLE = 1, DAISY = 2, STAR = 3, MOON = 4, COUPLE = 5, NUTS = 6;
export const bare = (shape: number) => shape >= KUNAFA;

/** Places in the shop: the kind times ten, plus the number */
export const GUEST = 0, OVEN = 1, CREAM = 2, TOP = 3, SHELF = 4, TEA = 5, BIN = 6, CAT = 7, FLAME = 8;
export const kindOf = (spot: number) => Math.floor(spot / 10);

export interface Tier { s: number; c: number }
export interface Cake { tiers: Tier[]; top: number }
/** Who comes in. `calm`: how long they wait, `pay`: how much they give, `voice`: how high they speak. From 10 on: one for every place. */
export const PEOPLE = [
  { calm: 1, pay: 1, voice: 230 }, // neighbour
  { calm: 1.6, pay: 0.9, voice: 95 }, // patient grandpa
  { calm: 0.66, pay: 1.5, voice: 150 }, // in a hurry
  { calm: 1.1, pay: 1, voice: 330 }, // kid who changes his mind
  { calm: 1.5, pay: 1.35, voice: 250 }, // bride
  { calm: 0.95, pay: 1.2, voice: 125 }, // cake critic
  { calm: 0.75, pay: 1.35, voice: 135 }, // doctor
  { calm: 1, pay: 1.35, voice: 120 }, // from the Gulf, white ghutra
  { calm: 1.5, pay: 0.95, voice: 190 }, // grandma
  { calm: 1.25, pay: 1, voice: 360 }, // girl with pigtails
  { calm: 0.9, pay: 1.15, voice: 110 }, // policeman
  { calm: 1.1, pay: 1.2, voice: 85 }, // sea captain
  { calm: 1.2, pay: 1.1, voice: 290 }, // clown
  { calm: 1.1, pay: 1.3, voice: 130 }, // groom
  { calm: 1.3, pay: 1.1, voice: 115 }, // drummer of the Eid nights
  { calm: 1.4, pay: 1.05, voice: 210 }, // man with a woollen hat
  { calm: 1, pay: 1.25, voice: 140 }, // magician
  { calm: 1.1, pay: 1.2, voice: 300 }, // disc jockey
  { calm: 1.15, pay: 1.1, voice: 105 }, // Egyptian with a turban
  { calm: 1.2, pay: 1.3, voice: 270 }, // lady from the Gulf
  { calm: 1.05, pay: 1.1, voice: 145 }, // Moroccan in a jellaba
  { calm: 0.9, pay: 1.4, voice: 90 }, // king
  { calm: 1.3, pay: 1.1, voice: 80 }, // Sudanese with a large turban
  { calm: 1.4, pay: 0.95, voice: 120 }, // Palestinian farmer
  { calm: 1, pay: 1.05, voice: 340 }, // Egyptian lady with a kerchief
  { calm: 0.9, pay: 1.2, voice: 100 }, // strong man of a Damascus quarter
  { calm: 1.1, pay: 1.25, voice: 135 }, // Bedouin, red shmagh
  { calm: 1.35, pay: 1.1, voice: 155 }, // Omani with a kumma
  { calm: 1.15, pay: 1.05, voice: 250 }, // lady in an embroidered dress
];
const ANYONE = [7, 1, 18, 0, 24, 9, 25, 19, 8, 26, 22, 28, 23, 20, 27, 21];
const KID = 3, BRIDE = 4, CRITIC = 5, LOCAL = 10;
/** The small ones stand on a box to see over the counter */
export const small = (who: number) => who === KID || who === 9;

interface Menu { shapes: number[]; creams: number[]; tops: number[] }
/** One place every ten days. What stands first comes first. Creams: strawberry, chocolate, vanilla, pistachio, blueberry. */
const MENUS: Menu[] = [
  { shapes: [ROUND, SQUARE, HEART, FLOWER], creams: [0, 1, 2, 3], tops: [CHERRY, CANDLE, STAR] },
  { shapes: [ROUND, FLOWER, SQUARE, HEART], creams: [4, 2, 0, 3], tops: [STAR, CHERRY, DAISY, CANDLE] },
  { shapes: [SQUARE, ROUND, HEART, FLOWER], creams: [1, 0, 4, 2], tops: [CANDLE, STAR, CHERRY, DAISY] },
  { shapes: [HEART, ROUND, SQUARE, FLOWER], creams: [2, 0, 3, 1], tops: [COUPLE, DAISY, CHERRY, STAR] },
  { shapes: [KUNAFA, ROUND, MAAMOUL, SQUARE], creams: [3, 1, 2, 0], tops: [NUTS, MOON, CANDLE, STAR] },
  { shapes: [ROUND, SQUARE, FLOWER, HEART], creams: [2, 4, 1, 0], tops: [STAR, CANDLE, CHERRY, DAISY] },
  { shapes: [FLOWER, HEART, ROUND, SQUARE], creams: [0, 4, 3, 1], tops: [CANDLE, CHERRY, STAR, DAISY] },
  { shapes: [SQUARE, FLOWER, KUNAFA, ROUND], creams: [1, 4, 3, 2], tops: [STAR, NUTS, MOON, CHERRY] },
];
/** Two special days in every place: a guest of honour, a rush, no electricity, generous guests */
export const HONOUR = 1, RUSH = 2, DARK = 3, KIND = 4;
export const eventOf = (day: number) => (day % 10 === 5 ? 1 + (Math.floor(day / 10) % 4) : day % 10 === 8 ? 1 + ((Math.floor(day / 10) + 2) % 4) : 0);
/** Something extra to try every day: nobody leaves, a long chain, an empty bin, love for the cat. It pays coins, not points, so the ranking stays fair. */
export const taskOf = (day: number) => (day < 3 ? -1 : (day * 3 + Math.floor(day / 4)) % 4);
export const chainFor = (day: number) => Math.min(10, 4 + Math.floor(day / 12));
export const prizeOf = (day: number) => Math.min(150, 20 + day * 2);
export const solved = (s: Shop) => [s.served > 0 && !s.lost, s.most >= chainFor(s.day), s.served > 0 && !s.bins, s.pets >= 3][taskOf(s.day)] || false;
export const placeOf = (day: number) => Math.floor((day - 1) / 10) % MENUS.length;
const count = (day: number, from: number[]) => from.filter((d) => day >= d).length;
export function menuOf(day: number): Menu {
  const m = MENUS[placeOf(day)];
  return {
    shapes: m.shapes.slice(0, count(day, [1, 2, 5, 14])),
    creams: m.creams.slice(0, count(day, [1, 1, 4, 12])),
    tops: m.tops.slice(0, count(day, [3, 3, 9, 18])),
  };
}

export const OVENS = 0, TRAYS = 1, SHOES = 2, TV = 3, SHELVES = 4, KETTLE = 5, SIZE = 6, MIXER = 7, ROBOT = 8;
export const GOODS = [
  { icon: '🔥', ar: 'فرن أسرع', en: 'Faster ovens', most: 4, cost: 80 },
  { icon: '🥧', ar: 'صينيتين بكل فرن', en: 'Two trays per oven', most: 1, cost: 1400 },
  { icon: '👟', ar: 'بوط سريع', en: 'Fast shoes', most: 4, cost: 100 },
  { icon: '📺', ar: 'تلفزيون للزباين', en: 'TV for the guests', most: 4, cost: 150 },
  { icon: '🍽', ar: 'صينية انتظار زيادة', en: 'One more waiting tray', most: 2, cost: 220 },
  { icon: '☕', ar: 'شاي يهدّيهم', en: 'Calming tea', most: 4, cost: 180 },
  { icon: '🏪', ar: 'كبّر المحل', en: 'Bigger shop', most: 2, cost: 350 },
  { icon: '🥣', ar: 'خلاطة كريمة', en: 'Cream mixer', most: 4, cost: 120 },
  { icon: '👦', ar: 'صبي بيخبز معك', en: 'Boy who bakes', most: 3, cost: 2500 },
];
export const priceOf = (i: number, have: number) => Math.round((GOODS[i].cost * 3.2 ** have) / 10) * 10;
/** Seconds in the oven. The first days bake fast, so that nobody waits while learning. */
export const bakeTime = (up: number[], day: number) => [6.5, 5.2, 4.2, 3.4, 2.7][up[OVENS]] * Math.min(1, 0.5 + day * 0.07);
const pace = (up: number[]) => 1 + up[SHOES] * 0.18;

/** Something nice for the shop: one of three to choose after every day won. Even ones calm the guests, odd ones bring tips. */
export const DECOR = [
  { icon: '🪴', ar: 'زريعة', en: 'Plant' },
  { icon: '💐', ar: 'ورد عالطاولة', en: 'Flowers' },
  { icon: '🟥', ar: 'سجادة', en: 'Rug' },
  { icon: '🍬', ar: 'مرطبان سكاكر', en: 'Candy jar' },
  { icon: '🐠', ar: 'حوض سمك', en: 'Fish tank' },
  { icon: '🎶', ar: 'فونوغراف', en: 'Gramophone' },
  { icon: '🕰', ar: 'ساعة حيط', en: 'Wall clock' },
  { icon: '🖼', ar: 'لوحة', en: 'Painting' },
  { icon: '💡', ar: 'لمبة طويلة', en: 'Tall lamp' },
  { icon: '🎂', ar: 'برج كيك', en: 'Cake tower' },
  { icon: '🐈', ar: 'رفيق للقطة', en: 'A friend for the cat' },
  { icon: '💰', ar: 'صندوق محاسبة', en: 'Cash register' },
];
export const RICH = 3;
const sum = (l: number[], odd: number) => l.reduce((a, v, i) => a + (i % 2 === odd ? v : 0), 0);
/** Days won that still wait for their present, and the three to choose from */
export const owed = (p: Prog) => Math.max(0, Math.min(DECOR.length * RICH, p.reached - 1) - sum(p.decor, 0) - sum(p.decor, 1));
export function offers(p: Prog): number[] {
  const r = seeded(p.decor.reduce((a, v, i) => a + v * (i + 7), 3) * 31), left = DECOR.map((_, i) => i).filter((i) => p.decor[i] < RICH);
  while (left.length > 3) left.splice(Math.floor(r() * left.length), 1);
  return left;
}

export const seatsOf = (s: { p: Prog }) => 3 + s.p.up[SIZE];

interface Plan { at: number; who: number; order: Cake; other: number; gold?: boolean }
const plans = new Map<string, Plan[]>();
const crowd = (day: number, duo: boolean, size: number) => Math.round((6 + 14 * (1 - Math.exp(-day / 34)) + (day % 10 ? 0 : 3)) * (duo ? 1.7 : 1) * (1 + size * 0.12) * (eventOf(day) === RUSH ? 1.4 : 1));
/** All guests of a day, the same on every device. A bigger shop gets more of them. */
export function planOf(day: number, duo: boolean, size = 0): Plan[] {
  const key = `${day}${duo}${size}`, old = plans.get(key);
  if (old) return old;
  const r = seeded(day * 77 + (duo ? 5 : 0)), m = menuOf(day), pick = (l: number[]) => l[Math.floor(r() * l.length)];
  const sweet = m.shapes.filter((s) => !bare(s)), list: Plan[] = [], hard = 1 - Math.exp(-day / 34);
  const n = crowd(day, duo, size);
  let at = 0.8;
  for (let i = 0; i < n; i++) {
    const w = r(), v = r(), pool = Math.min(ANYONE.length, 6 + day / 2), late = list.slice(-6).map((x) => x.who);
    let who = day === 1 ? ANYONE[i % 6] : day > 23 && w < 0.07 + (placeOf(day) === 3 ? 0.12 : 0) ? BRIDE : day > 14 && w < 0.17 ? CRITIC : day > 6 && w < 0.32 ? KID : day > 3 && w < 0.48 ? (v < 0.55 ? 2 : 6) : day > 2 && w < 0.64 ? LOCAL + placeOf(day) : ANYONE[Math.floor(v * pool)];
    // Never the same one twice in the shop at the same time
    if (late.includes(who)) who = ANYONE.map((_, k) => ANYONE[(k + i) % ANYONE.length]).find((x) => !late.includes(x) && ANYONE.indexOf(x) < pool) ?? who;
    let s = pick(m.shapes);
    const order: Cake = { tiers: [], top: -1 };
    if (bare(s) && who !== BRIDE) {
      order.tiers.push({ s, c: -1 });
      if (m.tops.includes(NUTS) && r() < 0.6) order.top = NUTS;
    } else {
      const high = who === BRIDE ? 3 : 1 + (day > 7 && r() < 0.12 + 0.24 * hard ? 1 : 0) + (day > 28 && r() < 0.1 ? 1 : 0);
      s = bare(s) ? pick(sweet) : s;
      for (let k = 0; k < high; k++) order.tiers.push({ s: k && r() < 0.35 ? pick(sweet) : s, c: pick(m.creams) });
      if (m.tops.length && r() < 0.8) order.top = pick(m.tops);
    }
    // What a kid wants instead, after thinking again
    const rest = m.tops.filter((x) => x !== order.top);
    list.push({ at, who, order, other: who === KID && rest.length && !bare(order.tiers[0].s) ? pick(rest) : -1 });
    // Now and then two come together
    at += ((10.4 - 6.4 * hard) / (1 + size * 0.1)) * (duo ? 0.62 : 1) * (eventOf(day) === RUSH ? 0.75 : 1) * (day > 5 && r() < 0.18 ? 0.3 : 0.8 + r() * 0.5) * (0.72 + 0.28 * order.tiers.length);
  }
  // The golden one pays three times as much
  if (eventOf(day) === HONOUR) list[n >> 1].gold = list[n - 2].gold = true;
  else if (day > 3 && r() < 0.5) list[2 + Math.floor(r() * (n - 3))].gold = true;
  if (plans.size > 8) plans.clear();
  plans.set(key, list);
  return list;
}
const worth = ({ order: o, who, gold }: { order: Cake; who: number; gold?: boolean }) => Math.round((8 + o.tiers.length * 10 + (o.top < 0 ? 0 : 4)) * PEOPLE[who].pay * (gold ? 3 : 1));
/** Money for one, two and three stars */
export function goalsOf(day: number, duo: boolean): number[] {
  const all = planOf(day, duo).reduce((a, p) => a + worth(p), 0), k = Math.min(1.1, 0.55 + day * 0.03) + Math.max(0, Math.min(0.15, (day - 40) * 0.001));
  return [0.85, 1.2, 1.6].map((x) => Math.round((all * x * k) / 5) * 5);
}

export interface Guest { id: number; who: number; order: Cake; other: number; seat: number; t: number; mood: number; out: number; got: Cake | null; gold?: boolean; /** A cake fell on this one: any cake for free makes it good again */ mad?: boolean; /** Which cook gets the blow when this one leaves angry */ hit?: number }
export interface Cook { at: number; to: number; k: number; busy: number; hand: Cake | null; cup: boolean; todo: number[] }
/** Something to hear and see: `k` what, `at` where, `v` how much */
export interface Note { n: number; k: string; at: number; v: number; who: number }
/** What stays from day to day */
export interface Prog { day: number; reached: number; coins: number; stars: string; up: number[]; best: number; decor: number[] }
export const newProg = (): Prog => ({ day: 1, reached: 1, coins: 0, stars: '', up: GOODS.map(() => 0), best: 0, decor: DECOR.map(() => 0) });
/** What was saved, also by an older version that knew less */
export function oldProg(p?: Partial<Prog>): Prog {
  const n = newProg();
  return { ...n, ...p, up: n.up.map((v, i) => p?.up?.[i] ?? v), decor: n.decor.map((v, i) => p?.decor?.[i] ?? v) };
}
const newCook = (at: number): Cook => ({ at, to: at, k: 0, busy: 0, hand: null, cup: false, todo: [] });

export interface Shop {
  phase: 'ready' | 'play' | 'pause' | 'end';
  p: Prog; day: number; duo: boolean; t: number; money: number; next: number; guests: Guest[]; ovens: number[][]; shelf: (Cake | null)[]; tea: number; cooks: Cook[];
  served: number; lost: number; tips: number; chain: number; most: number; got: number; news: Note[]; count: number;
  /** When the robot last put something in the oven */
  robot: number;
  /** Which cook each player chose */
  looks: number[];
  /** When the cat was petted, how often, and how much went into the bin */
  pet: number; pets: number; bins: number;
  /** No electricity for so many seconds, which candles burn (bits), when it fails next and how often it did */
  dark: number; lit: number; fuse: number; fuses: number;
  /** Somebody in the street got a cake on the head and is on the way in */
  victim: { at: number; who: number } | null;
  /** Until then the street is empty */
  hush: number;
  /** The last trick of the cat */
  paw: number;
}
/** Chance that is the same for everybody who plays this day */
const luck = (s: Shop, k: number) => {
  const v = Math.sin(s.day * 12.9898 + k * 78.233) * 43758.5453;
  return v - Math.floor(v);
};
/** Without electricity the ovens rest until all three candles burn */
export const blind = (s: Shop) => s.dark > 0 && s.lit < 7;
export const newShop = (p: Prog, duo = false, phase: Shop['phase'] = 'ready'): Shop => ({
  phase, p, day: p.day, duo, t: 0, money: 0, next: 0, guests: [], ovens: menuOf(p.day).shapes.map(() => Array(1 + p.up[TRAYS]).fill(-1)), shelf: Array(2 + p.up[SHELVES]).fill(null), tea: 1,
  cooks: duo ? [newCook(1), newCook(2)] : [newCook(1)], served: 0, lost: 0, tips: 0, chain: 0, most: 0, got: 0, news: [], count: 0, looks: [0, 1], pet: -99, pets: 0, bins: 0, robot: 0,
  dark: 0, lit: 0, fuse: p.day < 4 ? 1e9 : eventOf(p.day) === DARK ? 6 : 18 + ((p.day * 7) % 15), fuses: 0, victim: null, hush: 0, paw: -9,
});
export const COOKS = 5;

const note = (s: Shop, k: string, at: number, v = 0, who = 0) => {
  s.news.push({ n: ++s.count, k, at, v, who });
  if (s.news.length > 10) s.news.shift();
};
export const seated = (s: Shop, seat: number) => s.guests.find((g) => g.seat === seat && !g.out && g.t >= ENTER);
const last = (c: Cake) => c.tiers[c.tiers.length - 1];
export const same = (a: Cake, b: Cake) => a.top === b.top && a.tiers.length === b.tiers.length && a.tiers.every((x, i) => x.s === b.tiers[i].s && x.c === b.tiers[i].c);
/** Can one more layer go on top? */
const open = (c: Cake) => c.top < 0 && c.tiers.length < 3 && !bare(c.tiers[0].s) && last(c).c >= 0;

/** Only time passes: nothing is decided here, so a linked friend can run it too. */
export function glide(s: Shop, dt: number) {
  if (s.phase !== 'play') return;
  const { up } = s.p, calm = (43 - 17 * (1 - Math.exp(-s.day / 60))) * (1 + up[TV] * 0.12 + sum(s.p.decor, 0) * 0.01) * (eventOf(s.day) ? 1.15 : 1);
  s.t += dt;
  const off = blind(s);
  if (s.dark > 0 && (s.dark -= dt) <= 0) s.dark = s.lit = 0;
  if (!off) for (const o of s.ovens) for (let i = 0; i < o.length; i++) if (o[i] >= 0) o[i] = Math.min(1, o[i] + dt / bakeTime(up, s.day));
  s.tea = Math.min(1, s.tea + dt / [99, 18, 13, 9, 6][up[KETTLE]]);
  for (const g of s.guests) {
    g.t += dt;
    // After a minute and a half nothing helps any more, or a day could last for ever
    if (!g.out && g.t > ENTER) g.mood = Math.max(0, g.mood - (dt * (off ? 0.3 : g.mad ? 0.6 : 1) * (1 + Math.max(0, g.t - 90) / 10)) / (calm * PEOPLE[g.who].calm * (0.72 + 0.28 * g.order.tiers.length)));
    // Nobody leaves before the very first cake was served
    if (s.day === 1 && !s.served && !g.out) g.mood = Math.max(0.5, g.mood);
  }
  for (const c of s.cooks) {
    if (c.busy > 0) c.busy -= dt;
    else if (c.at !== c.to && (c.k += (dt * pace(up)) / (kindOf(c.at) === kindOf(c.to) ? 0.26 : 0.42)) >= 1) {
      c.at = c.to;
      c.k = 0;
    }
  }
}

/** Can the cook take what comes out of this oven? */
const takes = (c: Cook, shape: number) => !c.cup && (!c.hand || (open(c.hand) && !bare(shape)));
/** Is there nothing to do at this oven but to wait? */
const baking = (s: Shop, c: Cook, spot: number) => kindOf(spot) === OVEN && s.ovens[spot % 10].every((x) => x >= 0 && x < 1) && takes(c, menuOf(s.day).shapes[spot % 10]);

/** Why it did not work: wait for the oven, get a cake, cream first, not finished, hands full, tea not ready */
export const WAIT = 1, NOCAKE = 2, NOCREAM = 3, PART = 4, FULL = 5, BREW = 6;

/** The cook stands at `spot` and does what can be done there. */
function act(s: Shop, c: Cook, me: number, spot: number) {
  const kind = kindOf(spot), i = spot % 10, m = menuOf(s.day), h = c.hand, quick = 1 / pace(s.p.up), stir = quick * [1, 0.7, 0.45, 0.25, 0.1][s.p.up[MIXER]];
  const no = (why = 0) => note(s, 'no', spot, why, me), none = () => no(s.ovens.some((o) => o.some((x) => x >= 0 && x < 1)) && !s.ovens.some((o) => o.some((x) => x >= 1)) ? WAIT : NOCAKE);
  if (kind === GUEST) {
    const g = seated(s, i);
    if (!g) return no();
    if (c.cup) {
      c.cup = false;
      g.mood = Math.min(1, g.mood + 0.4);
      return note(s, 'tea', spot, 0, me);
    }
    if (!h) return none();
    if (g.mad) {
      if (!done(h)) return no(PART);
      Object.assign(g, { out: 1, t: 0, got: h });
      c.hand = null;
      for (const x of s.guests) if (!x.out) x.mood = Math.min(1, x.mood + 0.08);
      return note(s, 'free', spot, 0, me);
    }
    if (!same(h, g.order)) {
      if (fits(h, g.order)) return no(PART);
      g.mood = Math.max(0.02, g.mood - 0.07);
      return note(s, 'wrong', spot, 0, me);
    }
    const base = worth(g), tip = Math.round(base * (eventOf(s.day) > RUSH ? 1.6 : 1) * (0.6 + sum(s.p.decor, 1) * 0.012) * g.mood * (g.who === CRITIC && g.mood > 0.55 ? 2.5 : 1));
    s.chain++;
    s.most = Math.max(s.most, s.chain);
    // Guests who leave happy one after another bring a little more
    const pay = base + tip + Math.min(5, s.chain - 1);
    Object.assign(g, { out: 1, t: 0, got: h });
    c.hand = null;
    s.money += pay;
    s.tips += pay - base;
    s.served++;
    return note(s, 'pay', spot, pay, me);
  }
  if (kind === OVEN) {
    const o = s.ovens[i], shape = m.shapes[i], done = o.findIndex((x) => x >= 1), free = o.findIndex((x) => x < 0);
    if (done >= 0 && takes(c, shape)) {
      o[done] = -1;
      if (h) h.tiers.push({ s: shape, c: -1 });
      else c.hand = { tiers: [{ s: shape, c: -1 }], top: -1 };
      c.busy = 0.12 * quick;
      return note(s, 'take', spot, 0, me);
    }
    if (free < 0) return no(FULL);
    o[free] = 0;
    c.busy = 0.12 * quick;
    return note(s, 'bake', spot, 0, me);
  }
  if (kind === CREAM) {
    if (!h) return none();
    if (h.top >= 0 || last(h).c >= 0 || bare(last(h).s)) return no();
    last(h).c = m.creams[i];
    c.busy = 0.5 * stir;
    return note(s, 'cream', spot, m.creams[i], me);
  }
  if (kind === TOP) {
    if (!h) return none();
    if (h.top >= 0 || (last(h).c < 0 && !bare(last(h).s))) return no(h.top < 0 ? NOCREAM : 0);
    h.top = m.tops[i];
    c.busy = 0.35 * stir;
    return note(s, 'top', spot, 0, me);
  }
  if (kind === SHELF) {
    if (c.cup || (!h && !s.shelf[i])) return no();
    [c.hand, s.shelf[i]] = [s.shelf[i], h];
    return note(s, 'put', spot, 0, me);
  }
  if (kind === TEA) {
    if (h || c.cup || s.tea < 1) return no(h || c.cup ? FULL : BREW);
    s.tea = 0;
    c.cup = true;
    return note(s, 'cup', spot, 0, me);
  }
  if (!h && !c.cup) return no();
  let v = -1;
  if (h) {
    // The bin kicks the cake out into the street. Often somebody is in its way: 100 a walker, 200 a car
    const r = luck(s, ++s.bins + 40), who = ANYONE.map((_, i) => ANYONE[(i + s.bins * 5 + s.day) % ANYONE.length]).find((w) => !s.guests.some((g) => g.who === w))!;
    // Not too many of them, and none after the last guest: the day has to end
    v = s.day < 2 || r < 0.25 || s.victim || s.t < s.hush || !planOf(s.day, s.duo, s.p.up[SIZE])[s.next] || s.guests.some((g) => g.mad) ? 0 : (r < 0.62 ? 100 : 200) + who;
    if (v) {
      s.victim = { at: s.t + 2.8, who };
      s.hush = s.t + 25;
    }
  }
  c.hand = null;
  c.cup = false;
  note(s, 'bin', spot, v, me);
}

/** One moment of the day. */
export function step(s: Shop, dt: number) {
  if (s.phase !== 'play') return;
  const was = s.ovens.map((o) => o.filter((x) => x >= 1).length), night = s.dark > 0, plan = planOf(s.day, s.duo, s.p.up[SIZE]);
  glide(s, dt);
  if (night && !s.dark) note(s, 'on', FLAME * 10);
  if (s.t > s.fuse) {
    s.dark = 15;
    s.lit = 0;
    s.fuse = s.t + (eventOf(s.day) === DARK ? 27 : 50 + luck(s, ++s.fuses) * 25);
    note(s, 'off', FLAME * 10);
  }
  s.ovens.forEach((o, i) => o.filter((x) => x >= 1).length > was[i] && note(s, 'ding', OVEN * 10 + i));
  s.cooks.forEach((c, me) => {
    if (c.busy > 0 || c.at !== c.to || !c.todo.length) return;
    if (c.todo[0] === c.at && baking(s, c, c.at)) {
      // He waits for the cake, but puts others in when asked to
      const i = c.todo.findIndex((x) => kindOf(x) === OVEN && s.ovens[x % 10].some((t) => t < 0));
      if (i > 0) c.todo.unshift(c.todo.splice(i, 1)[0]);
    } else if (c.todo[0] === c.at) act(s, c, me, c.todo.shift()!);
    else {
      c.to = c.todo[0];
      c.k = 0;
    }
  });
  // The robot bakes what is missing
  if (s.p.up[ROBOT] && s.t - s.robot > [0, 4.5, 2.5, 1][s.p.up[ROBOT]]) {
    const spot = missing(s, s.guests.filter((g) => !g.out && g.t > ENTER));
    if (spot >= 0) {
      const o = s.ovens[spot % 10];
      o[o.findIndex((x) => x < 0)] = 0;
      s.robot = s.t;
      note(s, 'bake', spot, 1);
    }
  }
  for (const g of s.guests) {
    if (g.out) continue;
    if (g.other >= 0 && g.mood < 0.62) {
      g.order = { ...g.order, top: g.other };
      g.other = -1;
      note(s, 'flip', g.seat);
    }
    if (g.mood <= 0) {
      // Nobody leaves without a word: a blow with whatever is at hand
      const hit = s.lost % s.cooks.length;
      Object.assign(g, { out: 2, t: 0, hit });
      s.cooks[hit].busy = Math.max(s.cooks[hit].busy, 1.3);
      if (!g.mad) {
        s.lost++;
        s.chain = 0;
      }
      note(s, 'gone', g.seat, g.who);
    }
  }
  s.guests = s.guests.filter((g) => !g.out || g.t < 3.3);
  // The next one comes in when it is time and a place at the counter is free
  const p = plan[s.next], n = seatsOf(s), hurt = s.victim && s.t >= s.victim.at ? s.victim : null;
  if (hurt || (p && s.t >= p.at)) {
    const free = Array.from({ length: n }, (_, i) => i).sort((a, b) => Math.abs(a - (n - 1.1) / 2) - Math.abs(b - (n - 1.1) / 2)).find((x) => !s.guests.some((g) => g.seat === x && (!g.out || g.t < 0.5)));
    if (free !== undefined && hurt) {
      const m = menuOf(s.day);
      s.guests.push({ id: 500 + s.bins, who: hurt.who, order: { tiers: [{ s: m.shapes.find((x) => !bare(x))!, c: m.creams[0] }], top: -1 }, other: -1, seat: free, t: 0, mood: 1, out: 0, got: null, mad: true });
      s.victim = null;
      note(s, 'in', free);
    } else if (free !== undefined) {
      // Every second one takes what waits finished on a tray, so nothing was made for nothing
      const old = s.next % 2 && p.who !== BRIDE ? s.shelf.find((x) => x && done(x) && !s.guests.some((g) => !g.out && fits(x, g.order))) : null;
      s.guests.push({ id: s.next++, who: p.who, gold: p.gold, order: old ? (JSON.parse(JSON.stringify(old)) as Cake) : p.order, other: old ? -1 : p.other, seat: free, t: 0, mood: 1, out: 0, got: null });
      note(s, 'in', free);
    }
  }
  if (!p && !s.guests.length && !s.victim) close(s);
}

/** The shop closes: stars, coins, and the next day opens. */
function close(s: Shop) {
  const { p } = s;
  s.got = goalsOf(s.day, s.duo).filter((x) => s.money >= x).length;
  p.coins += s.got ? s.money : Math.round(s.money / 2);
  if (solved(s)) p.coins += prizeOf(s.day);
  p.best = Math.max(p.best, s.money);
  if (s.got) {
    const stars = p.stars.padEnd(s.day, '0').split('');
    stars[s.day - 1] = String(Math.max(s.got, Number(stars[s.day - 1])));
    p.stars = stars.join('');
    p.reached = Math.max(p.reached, Math.min(DAYS, s.day + 1));
  }
  s.phase = 'end';
  note(s, 'end', 0, s.got);
}

/** What the cat does when touched: love, a jump on somebody's head (tens: the seat), a run round the block, scratching the cook, a dance */
export const LOVE = 0, LEAP = 1, RUN = 2, CLAW = 3, DANCE = 4;
/** Playing with the cat makes everybody a little happier, but not all the time. */
export function pet(s: Shop, me: number) {
  if (s.phase !== 'play' || s.t - s.paw < 2.5) return;
  s.paw = s.t;
  const here = s.guests.filter((g) => !g.out && g.t > ENTER), k = (s.pets++ * 2 + s.day) % 5, trick = k === LEAP && !here.length ? DANCE : k;
  if (s.t - s.pet > 14) {
    s.pet = s.t;
    for (const g of here) g.mood = Math.min(1, g.mood + 0.1);
  }
  if (trick === CLAW) s.cooks[me].busy = Math.max(s.cooks[me].busy, 0.9);
  note(s, 'cat', CAT * 10, trick + (trick === LEAP ? here[s.pets % here.length].seat * 10 : 0), me);
}

/** A touch on something: the cook will go there after what was asked before. */
export function ask(s: Shop, me: number, spot: number) {
  const c = s.cooks[me];
  if (!c || s.phase !== 'play') return;
  if (kindOf(spot) === FLAME) {
    // Candles need no walking: one touch and they burn
    const bit = 1 << spot % 10;
    if (!s.dark || s.lit & bit) return;
    s.lit |= bit;
    note(s, 'light', spot, s.lit, me);
    if (s.lit === 7) for (const g of s.guests) if (!g.out) g.mood = Math.min(1, g.mood + 0.1);
  } else if (spot < 0) c.todo.length = 0;
  else if (c.todo.length < 6) c.todo.push(spot);
}

/** Can it be eaten as it is? */
const done = (c: Cake) => last(c).c >= 0 || bare(last(c).s);
/** Is `c` on its way to become `o`? */
const fits = (c: Cake, o: Cake) => (c.top < 0 || same(c, o)) && c.tiers.length <= o.tiers.length && c.tiers.every((x, i) => x.s === o.tiers[i].s && (x.c < 0 ? i === c.tiers.length - 1 : x.c === o.tiers[i].c));

/** The oven that should bake something for these guests, or -1 */
function missing(s: Shop, list: Guest[]): number {
  const { shapes } = menuOf(s.day), have = s.ovens.map((o) => o.filter((x) => x >= 0).length);
  for (const x of [...s.shelf, ...s.cooks.map((c) => c.hand)]) for (const t of x?.tiers || []) have[shapes.indexOf(t.s)]++;
  for (const g of list) for (const t of g.order.tiers) {
    const i = shapes.indexOf(t.s);
    if (--have[i] < 0 && s.ovens[i].some((x) => x < 0)) return OVEN * 10 + i;
  }
  return -1;
}

/** The cook holds a cake that nobody asked for: who takes it for free, or which tray has room? */
export function stray(s: Shop, me = 0): number {
  const h = s.cooks[me].hand, room = s.shelf.indexOf(null), sad = h && done(h) && s.guests.find((g) => g.mad && !g.out && g.t > ENTER);
  return !h || s.guests.some((g) => !g.out && fits(h, g.order)) ? -1 : sad ? sad.seat : room >= 0 ? SHELF * 10 + room : -1;
}

/** The next sensible thing to do: the hand of the demo, the arrow of the first days, and the player of the tests. */
export function advise(s: Shop, me = 0): number {
  const c = s.cooks[me], m = menuOf(s.day), h = c.hand, up = s.p.up, wait = s.guests.filter((g) => !g.out && g.t > ENTER * 0.5).sort((a, b) => a.mood * PEOPLE[a.who].calm - b.mood * PEOPLE[b.who].calm);
  const busy = s.cooks.filter((x) => x !== c), oven = (shape: number) => OVEN * 10 + m.shapes.indexOf(shape), ready = (shape: number) => s.ovens[m.shapes.indexOf(shape)]?.some((x) => x >= 1);
  if (blind(s)) return FLAME * 10 + [0, 1, 2].find((i) => !((s.lit >> i) & 1))!;
  const free = (shape: number) => s.ovens[m.shapes.indexOf(shape)]?.some((x) => x < 0);
  /** What a cake still needs for this guest; -1: it has to wait for the oven */
  const then = (cake: Cake, g: Guest): number => {
    const l = last(cake), o = g.order;
    if (same(cake, o)) return g.seat;
    if (l.c < 0 && !bare(l.s)) return CREAM * 10 + m.creams.indexOf(o.tiers[cake.tiers.length - 1].c);
    if (cake.tiers.length < o.tiers.length) {
      const shape = o.tiers[cake.tiers.length].s;
      return ready(shape) || free(shape) && !s.ovens[m.shapes.indexOf(shape)].some((x) => x >= 0) ? oven(shape) : -1;
    }
    return TOP * 10 + m.tops.indexOf(o.top);
  };
  if (c.cup) return wait[0]?.seat ?? BIN * 10;
  const mine = wait.filter((g) => !busy.some((x) => x.hand && fits(x.hand, g.order)));
  if (h) {
    const g = mine.find((x) => fits(h, x.order)) || wait.find((x) => fits(h, x.order)), room = s.shelf.indexOf(null);
    if (g) return then(h, g);
    if (stray(s, me) >= 0 && stray(s, me) < 10) return stray(s, me);
    return room >= 0 && (h.top < 0 || s.shelf.filter((x) => !x).length > 1) ? SHELF * 10 + room : BIN * 10;
  }
  if (up[KETTLE] && s.tea >= 1 && wait[0]?.mood < 0.35) return TEA * 10;
  for (const g of mine) {
    const i = s.shelf.findIndex((x) => x && fits(x, g.order));
    if (i >= 0 && then(s.shelf[i]!, g) >= 0) return SHELF * 10 + i;
    if (ready(g.order.tiers[0].s)) return oven(g.order.tiers[0].s);
  }
  // Bake what is still missing, the most impatient first
  const have = s.ovens.map((o) => o.filter((x) => x >= 0).length);
  for (const g of mine) for (const t of g.order.tiers) if (--have[m.shapes.indexOf(t.s)] < 0 && free(t.s)) return oven(t.s);
  return -1;
}
