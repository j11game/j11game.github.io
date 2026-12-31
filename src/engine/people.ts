import { BALL, BEAD, BOX, CONE, TUBE, hex, type Stage, type Vec3 } from './stage';
import { both, lumps, melt, mold, type Form, type Mesh } from './mold';

/** Funny little people out of formulas: short legs, large heads, larger eyes. Every part is a few lumps that melt together, faces and clothes are painted by the shader. */
const PI = Math.PI, WHITE = hex('#f6f2ea'), DARK = hex('#2a2230'), GOLD = hex('#ffc22e'), RED = hex('#c9202f'), WOOD = hex('#8a5230');
/** What the shader makes of a colour, see PAINT in stage.ts */
const SKIN = -2.1, CLOTH = -3.1, HAIR = -7.1, DOTS = -9.1, NET = -13.1, FACE = 8;

/** Where the hair ends: from the forehead down to the neck */
const line = (y: number, z: number) => 0.75 * z - 0.65 * y - 0.05;
const mop = lumps([[0, 0, 0.1, -0.045, 0.25, 0.245, 0.28], [0.1, 0, -0.08, -0.07, 0.232, 0.18, 0.19]]);
const man = lumps([[0, 0, 0.13, 0, 0.255, 0.25, 0.165], [0.09, 0.22, 0.27, 0, 0.1, 0.085, 0.1], [0.12, 0, -0.13, 0.015, 0.215, 0.2, 0.155], [0.1, 0, -0.31, 0, 0.21, 0.13, 0.155], [0.07, 0, 0.36, -0.015, 0.1, 0.06, 0.09]]);
const woman = lumps([[0, 0, 0.12, 0, 0.205, 0.23, 0.14], [0.06, 0.09, 0.1, 0.08, 0.09, 0.085, 0.08], [0.09, 0.185, 0.27, 0, 0.085, 0.07, 0.08], [0.12, 0, -0.14, 0, 0.165, 0.16, 0.125], [0.12, 0, -0.32, 0, 0.215, 0.13, 0.16], [0.06, 0, 0.35, -0.015, 0.08, 0.06, 0.075]]);
const skirt: Form = (x, y, z) => {
  const t = Math.max(0, (0.5 - y) / 1.02);
  return both(both((Math.hypot(x, z * 1.12) - 0.17 - 0.2 * t ** 0.8 - 0.016 * t * Math.sin(9 * Math.atan2(x, z))) * 0.85, y - 0.55, 0.03), -0.52 - y);
};
/** The opening for the face in whatever covers the head */
const open = lumps([[0, 0, -0.04, 0.3, 0.232, 0.255, 0.23]]);
const ring = (x: number, y: number, z: number, r: number, w: number) => Math.hypot(Math.hypot(x, y) - r, z) - w;

/** Each part: the formula, a box around it and how fine it is cut */
const FORMS: Record<string, [Form, number[], number[], number]> = {
  face: [lumps([[0, 0, 0.07, -0.035, 0.225, 0.24, 0.25], [0.1, 0, -0.12, 0.03, 0.2, 0.17, 0.2], [0.06, 0.11, -0.12, 0.12, 0.09, 0.08, 0.09], [0.06, 0, -0.26, 0.11, 0.075, 0.05, 0.06], [0.02, 0.25, -0.03, -0.03, 0.032, 0.085, 0.058]]), [-0.33, -0.35, -0.32], [0.33, 0.34, 0.3], 0.037],
  eye: [(x, y, z) => Math.hypot(x, y, z) - 0.12, [-0.14, -0.14, -0.14], [0.14, 0.14, 0.14], 0.033],
  man: [man, [-0.36, -0.48, -0.22], [0.36, 0.46, 0.22], 0.05],
  woman: [woman, [-0.32, -0.5, -0.22], [0.32, 0.45, 0.22], 0.048],
  skirt: [skirt, [-0.42, -0.56, -0.4], [0.42, 0.58, 0.4], 0.065],
  limb: [(x, y, z) => { const v = y * 4, t = Math.max(-0.5, Math.min(0.5, v)); return (Math.hypot(x, v - t, z) - (0.064 - 0.012 * t + 0.009 * Math.cos(v * 5))) * 0.5; }, [-0.1, -0.16, -0.1], [0.1, 0.16, 0.1], 0.042],
  hand: [lumps([[0, 0, -0.03, 0, 0.042, 0.055, 0.022], [0.012, 0.024, -0.1, 0.004, 0.012, 0.045, 0.014], [0.012, 0, -0.108, 0.003, 0.012, 0.045, 0.014], [0.02, -0.045, -0.045, 0.02, 0.014, 0.04, 0.015]]), [-0.08, -0.17, -0.05], [0.08, 0.05, 0.06], 0.021],
  shoe: [(x, y, z) => both(lumps([[0, 0, -0.01, 0.06, 0.06, 0.05, 0.13], [0.05, 0, 0.03, -0.03, 0.055, 0.07, 0.065]])(x, y, z), -y - 0.045, 0.01), [-0.09, -0.08, -0.12], [0.09, 0.13, 0.22], 0.03],
  short: [(x, y, z) => both(mop(x, y, z) + 0.006 * Math.sin(x * 40 + z * 22), line(y, z) + 0.1 * x - (Math.abs(x) > 0.19 ? 0.3 * (Math.abs(x) - 0.19) : 0), 0.035), [-0.3, -0.32, -0.36], [0.3, 0.38, 0.28], 0.043],
  long: [(x, y, z) => both(both(melt(mop(x, y, z), lumps([[0, 0, -0.26, -0.1, 0.27, 0.33, 0.16]])(x, y, z), 0.1) + 0.01 * Math.sin(y * 24 + x * 9), -lumps([[0, 0.02, -0.15, 0.22, 0.175, 0.32, 0.24]])(x, y, z), 0.04), 0.9 * z - 0.2 * y - 0.16, 0.05), [-0.33, -0.64, -0.36], [0.33, 0.38, 0.28], 0.052],
  scarf: [(x, y, z) => both(lumps([[0, 0, 0.03, -0.02, 0.29, 0.335, 0.33], [0.1, 0, -0.34, 0.02, 0.23, 0.13, 0.21], [0.1, 0, -0.44, 0, 0.29, 0.1, 0.22]])(x, y, z) + 0.007 * Math.sin(34 * (y + Math.abs(x) * 0.8)) * (y < 0 ? 1 : 0.3), -open(x, y, z), 0.03), [-0.34, -0.58, -0.38], [0.34, 0.4, 0.34], 0.05],
  ghutra: [(x, y, z) => both(lumps([[0, 0, 0.05, -0.04, 0.285, 0.315, 0.31], [0.12, 0.1, -0.26, -0.08, 0.22, 0.27, 0.17]])(x, y, z) + 0.008 * Math.sin(30 * (x + z * 0.6)) * (y < 0.05 ? 1 : 0), -lumps([[0, 0, -0.2, 0.28, 0.215, 0.42, 0.3]])(x, y, z), 0.03), [-0.36, -0.56, -0.38], [0.36, 0.4, 0.3], 0.05],
  hood: [(x, y, z) => both(lumps([[0, 0, 0.05, -0.04, 0.3, 0.33, 0.33], [0.2, 0, 0.36, -0.16, 0.08, 0.2, 0.1], [0.12, 0, -0.38, 0, 0.29, 0.14, 0.22]])(x, y, z), -open(x, y, z), 0.03), [-0.34, -0.54, -0.4], [0.34, 0.6, 0.34], 0.052],
  turban: [(x, y, z) => { const a = Math.atan2(x, z); return Math.min(Math.hypot(Math.hypot(x, z + 0.03) - 0.215, (y - 0.2 - 0.03 * Math.cos(a)) * 0.9) - 0.095, lumps([[0, 0, 0.24, -0.03, 0.2, 0.15, 0.21]])(x, y, z)) + 0.011 * Math.sin(a * 5 + y * 42); }, [-0.36, 0.04, -0.38], [0.36, 0.44, 0.34], 0.043],
  beard: [(x, y, z) => both(both(lumps([[0, 0, -0.13, 0.05, 0.215, 0.2, 0.215], [0.08, 0, -0.3, 0.12, 0.12, 0.11, 0.1]])(x, y, z) + 0.006 * Math.sin(x * 60) * Math.sin(y * 40), y + 0.115 - 1.1 * Math.max(0, Math.abs(x) - 0.1), 0.02), -lumps([[0, 0, -0.17, 0.28, 0.095, 0.045, 0.08]])(x, y, z), 0.015), [-0.26, -0.44, -0.18], [0.26, 0.12, 0.3], 0.036],
  lip: [lumps([[0, 0.04, -0.108, 0.255, 0.052, 0.026, 0.028], [0.03, 0.095, -0.1, 0.235, 0.035, 0.018, 0.022], [0.03, 0.135, -0.075, 0.21, 0.018, 0.026, 0.018]]), [-0.18, -0.16, 0.16], [0.18, -0.02, 0.3], 0.024],
  apron: [(x, y, z) => both(both(Math.min(man(x, y, z), lumps([[0, 0, -0.5, 0, 0.24, 0.95, 0.19]])(x, y, z)) - 0.03, 0.05 - z, 0.02), Math.max(Math.abs(x) - (0.15 + 0.09 / (1 + Math.exp((y + 0.1) * 40))), y - 0.22, -0.7 - y), 0.05), [-0.3, -0.78, 0], [0.3, 0.28, 0.26], 0.05],
  cape: [(x, y, z) => both(Math.abs(Math.hypot(x, z * 1.15) - (0.29 + 0.14 * (0.3 - y)) - 0.012 * Math.sin(12 * Math.atan2(x, -z))) - 0.036, Math.max(z + 0.02, y - 0.33, -0.95 - y), 0.02), [-0.52, -1, -0.5], [0.52, 0.38, 0.06], 0.06],
  cap: [(x, y, z) => melt(both(mop(x, y, z) - 0.012, 0.1 - y - z * 0.15, 0.02), lumps([[0, 0, 0.13, 0.31, 0.17, 0.016, 0.15]])(x, y + (z - 0.2) * 0.25, z), 0.02), [-0.3, 0, -0.36], [0.3, 0.4, 0.5], 0.036],
  veil: [(x, y, z) => both(lumps([[0, 0, 0.09, -0.07, 0.285, 0.27, 0.3], [0.2, 0, -0.28, -0.24, 0.34, 0.42, 0.11]])(x, y, z) + 0.012 * Math.sin(x * 34), 0.8 * z - 0.35 * y - 0.05, 0.03), [-0.4, -0.74, -0.4], [0.4, 0.4, 0.28], 0.062],
  glasses: [(x, y, z) => ring(Math.abs(x) - 0.112, y - 0.035, z - 0.255, 0.117, 0.013), [-0.26, -0.11, 0.21], [0.26, 0.18, 0.3], 0.019],
  cat: [lumps([[0, 0, 0, 0, 0.25, 0.22, 0.22], [0.05, 0.05, -0.085, 0.175, 0.07, 0.055, 0.07], [0.03, 0, -0.14, 0.14, 0.06, 0.05, 0.07], [0.05, 0.17, 0.2, -0.01, 0.07, 0.13, 0.04], [-0.03, 0.17, 0.21, 0.04, 0.035, 0.08, 0.03]]), [-0.3, -0.26, -0.26], [0.3, 0.38, 0.29], 0.042],
  puss: [lumps([[0, 0, 0, 0, 0.13, 0.13, 0.28], [0.1, 0, 0.02, 0.2, 0.11, 0.125, 0.12], [0.08, 0.06, -0.03, -0.2, 0.08, 0.12, 0.12]]), [-0.19, -0.2, -0.36], [0.19, 0.2, 0.36], 0.045],
};
const made: Record<string, Mesh> = {}, known = new WeakMap<Stage, Record<string, number>>();
/** The number of a part on this stage. It is worked out when it is needed for the first time. */
function part(g: Stage, name: string): number {
  let k = known.get(g);
  if (!k) known.set(g, (k = {}));
  return (k[name] ??= g.load((made[name] ??= mold(...FORMS[name]))));
}

export const DRESS = ['#7a3fa8', '#1c8278', '#c23f66', '#b57f22', '#2f6fd0', '#2f8a4e', '#c9562a', '#3f4688'].map(hex), PALE = ['#d9a6c4', '#e6d4a0', '#a3c4ea', '#efc3a8', '#b2dcab', '#f3f0ea', '#c2aee4'].map(hex);
const TONES = ['#e8b48c', '#d09a6c', '#b57a4e', '#f0c4a2', '#7a4c30'].map(hex), LOCKS = ['#2a1a12', '#120e14', '#6b3a18', '#b98a3c', '#3b2c26'].map(hex), JEANS = ['#2d4468', '#3a3632', '#6d5a42', '#24262e', '#4a5a50'].map(hex), GREY = hex('#d6d2d0');
export const FUR = ['#d9812f', '#7e8190', '#2e2a33', '#e2ccaa'].map(hex);
/**
 * What everybody wears, as in PEOPLE, by letters: f woman, k small, O old, g long dress or thobe, u short sleeves, h headscarf, H short hair, l long hair, w grey bun, p pigtails,
 * b beard, m moustache, e glasses, o apron, c case, D drum, X cape, V waistcoat over a white shirt, S sherwal with a sash, G ghutra with agal, U turban, J hood of a jellaba, Y kumma,
 * E kerchief with little balls, t tarbush, C cap, r beret, P Q peaked caps, T top hat, K crown, v veil, q cook's hat, B woollen hat, R headphones, n clown. The number is the pattern of the cloth.
 */
const WEAR = 'fhg3|ObtVS12|Hc6|kCHu4|fgvl3|rmHe6|He6|Ggm3|OfEwge9|fkpgu9|PmH10|Qb10|n9|Hm6|tDmVS12|BH5|TXm6|RHu9|Ugm4|fhg3|Jgb4|KbmX10|Ugb3|GmVS12|fElg9|tmHVS12|Ggb3|Ygb3|fhg12'.split('|');
/** The five cooks, and the boy who helps with the ovens */
const COOK = ['flqo10', 'tmHo10', 'OfEweo10', 'kCHo10', 'Ggmo3', 'kBHo10'];
const ONLY: Record<number, Vec3> = { 2: hex('#2b3350'), 4: WHITE, 5: hex('#5a4636'), 6: WHITE, 7: WHITE, 10: hex('#33568c'), 11: WHITE, 13: hex('#1d1b22'), 14: hex('#5a2436'), 16: hex('#221d2c'), 18: hex('#6f9cc0'), 19: hex('#201c26'), 20: hex('#a8794a'), 21: hex('#8f1f38'), 22: WHITE, 23: hex('#3c3a34'), 25: hex('#26364a'), 26: WHITE, 27: hex('#cfe0d8'), 28: hex('#241d28') };
const APRON = ['#e0578c', '#c9202f', '#7a3fa8', '#2a9455', '#2b74d8', '#d98a1c'].map(hex), CLOTHS: Record<number, [Vec3, number]> = { 7: [WHITE, CLOTH], 23: [hex('#26222b'), NET], 26: [hex('#c01f2c'), NET], [-5]: [hex('#c01f2c'), NET], 19: [hex('#201c26'), CLOTH], 28: [WHITE, CLOTH], 18: [WHITE, CLOTH], 22: [WHITE, CLOTH] };

/** Works out one more part in a quiet moment, so nothing has to wait when somebody new comes in */
export function warm(g: Stage) {
  const next = Object.keys(FORMS).find((n) => !known.get(g)?.[n]);
  if (next) part(g, next);
}

/** What the hands do: 0 hang, 1 carry, 2 wave, 3 work, 4 lie on the counter, 5 on the hips and drumming, 6 up with joy */
export interface Pose { act?: number; /** 0 glad … 1 angry */ mood?: number; /** where the head looks, sideways */ look?: number; big?: number; /** The mouth moves */ talk?: boolean; /** The face turns up to whoever looks from above */ up?: number; /** Cream all over */ mess?: boolean }
/** Hands move softly from one thing to the next */
const hands = new Map<number, { t: number; at: number[] }>();

/** `who` as in PEOPLE, below 0 the cooks. Neighbouring numbers in `id` never look the same. `step` moves the legs. */
export function drawPerson(g: Stage, who: number, id: number, x: number, y: number, z: number, turn: number, step: number, { act = 0, mood = 0.3, look = 0, big = 1, talk = false, up = 0, mess = false }: Pose = {}) {
  if (Math.abs(x) > 14) return;
  const cook = who < 0, wear = cook ? COOK[-1 - who] : WEAR[who] || 'H3', has = (c: string) => wear.includes(c), fem = has('f'), old = has('O'), kid = has('k'), n = cook ? -1 - who : id;
  const tint = cook ? APRON[n] : DRESS[(id * 3) % 8], cloth = cook ? tint : PALE[(id * 2) % 7], hair = old ? GREY : LOCKS[cook ? [2, 1, 0, 0, 1, 2][n] : (id * 2) % 5], dress = cook ? WHITE : ONLY[who] || tint, pattern = -Number(wear.match(/\d+/)![0]) - 0.1 - (cook ? 0.55 : who === 28 ? 0 : ((id * 0.37) % 1) * 0.8), [wrap, weave] = CLOTHS[who] || [cloth, id % 3 ? CLOTH : DOTS];
  const skin = TONES[who === 22 ? 4 : cook ? [3, 1, 0, 0, 1, 2][n] : (id * 3 + 1) % 5].map((v, i) => v + ((i ? 0.16 : 0.85) - v) * Math.max(0, mood - 0.55) * 0.9) as Vec3;
  // Nobody has the same size: wide or thin, tall or flat, with an eye or a nose that is too large
  const wx = [1.22, 1.5, 1.1, 1.34][(n * 3) % 4] * (fem ? 1.08 : 1), wz = wx * (fem ? 1.12 : 1.22), high = [1, 0.93, 1.1, 0.97][n % 4];
  const t = g.time, walk = step !== 0, joy = act === 6 || (mood < 0.02 && !cook), away = act > 3 && act < 6, size = (kid ? 1.02 : fem ? 1.24 : 1.3) * big, rage = Math.max(0, mood - 0.6) * 2.5;
  const hop = walk ? Math.abs(Math.cos(step)) * 0.09 : joy ? Math.abs(Math.sin(t * 8 + id)) * 0.12 : 0, sway = walk ? Math.sin(step) * 0.13 : Math.sin(t * 0.9 + id) * 0.03 + Math.sin(t * 31) * 0.02 * rage, squash = high * (1 + (walk ? 0.07 * Math.cos(step * 2) : joy ? 0.08 * Math.sin(t * 16 + 2 * id) : 0.012 * Math.sin(t * 2.6 + id)));
  const p = (name: string, x: number, y: number, z: number, c: Vec3, m = CLOTH, s = 1, rx = 0, ry = 0, rz = 0) => g.add(part(g, name), x, y, z, 4 * s, 4 * s, 4 * s, c, m, rx, ry, rz);
  /** A part of the clothes, made as wide and as flat as this one is */
  const wide = (name: string, y: number, c: Vec3, m: number, sx = 1, sy = 0.68) => g.add(part(g, name), 0, y, 0, 4 * wx * sx, 4 * sy, 4 * wz * sx, c, m);
  const bone = (a: Vec3, b: Vec3, r: number, c: Vec3, m: number) => g.bone(part(g, 'limb'), a, b, (4 * r) / 0.066, 16, (4 * r) / 0.066, c, m);
  /** An arm or a leg: from its root to where the end wants to be, with the joint bent towards `way` */
  const limb = (a: Vec3, end: Vec3, way: Vec3, long: number, r: number, c1: Vec3, m1: number, c2: Vec3, m2: number): Vec3 => {
    const d = end.map((v, i) => v - a[i]), l = Math.hypot(...d), k = Math.min(1, (long * 1.98) / l), u = d.map((v) => v / l), h = Math.sqrt(Math.max(0, long * long - ((l * k) / 2) ** 2)), dot = way.reduce((s, v, i) => s + v * u[i], 0), w = way.map((v, i) => v - u[i] * dot), q = Math.hypot(...w) || 1;
    const mid = a.map((v, i) => v + (d[i] * k) / 2 + (w[i] / q) * h) as Vec3, tip = a.map((v, i) => v + d[i] * k) as Vec3;
    bone(a, mid, r, c1, m1);
    bone(mid, tip, r * 0.8, c2, m2);
    g.add(BEAD, ...mid, r * 1.72, r * 1.72, r * 1.72, c2, m2);
    return tip;
  };
  // Where both hands want to be
  const want: number[] = [];
  for (const k of [-1, 1]) {
    const s = Math.sin(step + (k > 0 ? 0 : PI)), one = k > 0;
    const to: Vec3 = act === 1 ? [k * 0.2, 0.8, 0.44] : act === 2 && one ? [0.78 + 0.12 * Math.sin(t * 12), 1.42, 0.2] : act === 3 ? [k * 0.14, 0.78 + 0.06 * Math.sin(t * 28) * k, 0.44] : act === 4 ? [k * 0.22, 0.8, 0.44] : act === 5 ? (one ? [0.36 * wx, 0.6, 0.12] : [-0.22, 0.8 + 0.07 * Math.max(0, Math.sin(t * 17)), 0.44]) : act === 6 ? [k * 0.8, 1.45 + 0.15 * Math.sin(t * 15 + k), 0.12] : walk ? [k * 0.36 * wx, 0.62, -s * 0.24] : [k * 0.36 * wx, 0.56, 0.06];
    want.push(...to);
  }
  want.push(turn);
  const key = cook ? who * 10 - id : id + who * 1000, was = hands.get(key), now = was && t - was.t < 0.5 && t >= was.t ? was.at.map((v, i) => v + (i > 5 ? Math.atan2(Math.sin(turn - v), Math.cos(turn - v)) : want[i] - v) * Math.min(1, (t - was.t) * 13)) : want;
  if (hands.size > 90) hands.clear();
  hands.set(key, { t, at: now });

  g.body(x, y + hop * size, z, 0, now[6], sway, size, () => {
    const long = has('g'), baggy = has('S'), bare = kid && fem, leg = bare ? skin : cook ? hex('#3a4256') : who === 6 ? JEANS[0] : ONLY[who] ? (dress.map((v) => v * 0.8) as Vec3) : JEANS[(id * 2) % 5], arm = has('V') ? WHITE : dress, bareArm = has('u');
    if (!away) for (const k of [-1, 1]) {
      const s = step + (k > 0 ? 0 : PI), foot: Vec3 = walk ? [k * 0.13, 0.08 + 0.12 * Math.max(0, Math.cos(s)), 0.2 * Math.sin(s)] : [k * 0.15, 0.08, 0.02];
      if (!long || kid) limb([k * 0.13, 0.42, 0], foot, [0, 0, 1], 0.19, 0.092, leg, bare ? SKIN : CLOTH, leg, bare ? SKIN : CLOTH);
      p('shoe', foot[0], foot[1] - 0.02, foot[2], fem ? tint : hex('#30242a'), CLOTH, 1.45, walk ? 0.6 * Math.max(0, -Math.sin(s)) : 0, k * 0.3);
    }
    wide(fem ? 'woman' : 'man', 0.68, dress, pattern);
    if (long && !away) wide('skirt', 0.36, dress, pattern, has('v') ? 1.3 : fem ? 1.05 : 0.88, 0.58);
    if (baggy) {
      if (!away) g.add(BALL, 0, 0.36, 0, 0.5 * wx, 0.42, 0.42 * wx, dress.map((v) => v * 0.7) as Vec3, CLOTH);
      g.add(TUBE, 0, 0.52, 0, 0.44 * wx, 0.13, 0.34 * wz, RED, -4.9);
    }
    if (has('o')) wide('apron', 0.68, tint, CLOTH, long ? 1.34 : 1);
    if (has('X')) wide('cape', 0.74, has('K') ? RED : hex('#7a1430'), CLOTH, 0.95, 0.66);
    for (const k of [0, 1]) {
      const s = k ? 1 : -1, end = now.slice(k * 3, k * 3 + 3) as Vec3;
      const tip = limb([s * 0.235 * wx, 0.86, 0], end, [s * 0.8, -0.6, -0.35], 0.225, 0.072, arm, CLOTH, bareArm ? skin : arm, bareArm ? SKIN : CLOTH);
      p('hand', tip[0], tip[1], tip[2], has('T') ? WHITE : skin, SKIN, 1.65, act === 1 || act === 4 || (act === 5 && !k) ? -1.3 : (act === 2 && k) || act === 6 ? PI : act === 3 ? -0.9 : 0, act === 1 ? s * 0.5 : 0, act === 0 ? s * 0.12 : 0);
      if (has('c') && k && !act) g.add(BOX, tip[0] + 0.04, tip[1] - 0.2, tip[2], 0.1, 0.26, 0.38, WOOD);
    }
    if (has('D')) {
      g.add(TUBE, 0, 0.6, 0.42, 0.46, 0.3, 0.46, hex('#9a4f1c'), CLOTH);
      g.add(TUBE, 0, 0.76, 0.42, 0.48, 0.03, 0.48, WHITE);
    }
    // The head is as large as the rest
    const nod = (walk ? 0.06 * Math.sin(step * 2) : Math.sin(t * 0.9 + id * 2) * 0.05) + (act === 3 ? 0.2 : 0) - (joy ? 0.12 : 0) + (talk ? 0.05 * Math.sin(t * 19) : 0) - up;
    g.body(0, 1.3, 0.01, nod, look + (walk ? 0 : Math.sin(t * 0.45 + id) * 0.16) + Math.sin(t * 34) * 0.05 * rage, Math.sin(t * 0.6 + id) * 0.05 + (talk ? 0.07 * Math.sin(t * 11) : 0), kid ? 1.75 : 1.58, () => {
      const feel = 0.05 + Math.max(0, Math.min(1, mood)) * 0.9, ink = (v: number, k: number) => Math.min(0.98, Math.max(0.02, v)) + k, seed = (n * 3 + (cook ? 1 : 0)) % 8;
      p('face', 0, 0, 0, [ink(skin[0], 0), ink(skin[1], fem ? 4 : 0), ink(skin[2], old ? seed | 1 : seed & 6)], -(talk ? 14 : 8) - feel);
      // Eyes like balls. One of them is often larger.
      const iris = who === 22 ? 0 : (n * 5 + 1) % 4, odd = [1, 1.13, 1, 0.94][(n + 1) % 4], pop = (kid ? 1.08 : 1) * (joy ? 1.12 : 1 + 0.12 * rage);
      for (const k of [-1, 1]) {
        const s = pop * (k > 0 ? odd : 1), up = 0.165 + 0.045 * (s - 1) + (joy ? 0.035 : 0) + (talk ? 0.02 * Math.sin(t * 13) : 0) - 0.03 * rage;
        p('eye', k * 0.107, 0.035, 0.185, [ink(skin[0], k > 0 ? 1 : 0), ink(skin[1], iris + (fem ? 4 : 0)), ink(skin[2], seed)], -11 - feel, s);
        g.add(BALL, k * 0.115, up, 0.25, 0.15, fem ? 0.028 : 0.048, 0.05, hair, HAIR, -0.3, k * 0.25, k * (0.6 * smooth(mood) - 0.22));
      }
      // Noses: round, long, a button or a potato
      const [nx, ny, nz] = kid ? [0.09, 0.08, 0.08] : [[0.14, 0.13, 0.13], [0.1, 0.2, 0.17], [0.1, 0.09, 0.1], [0.19, 0.15, 0.15]][fem ? 2 : n % 4];
      g.add(BALL, 0, -0.045 - ny * 0.15, 0.27, nx, ny, nz, has('n') ? RED : (skin.map((v, i) => v * (i ? 0.9 : 1.02)) as Vec3), SKIN);
      if (rage > 0.4) for (const k of [-1, 1]) for (const j of [0, 0.5]) {
        const f = (t * 1.5 + j) % 1, r = 0.03 + 0.1 * f * (1 - f) * 4;
        g.add(BALL, k * (0.3 + f * 0.25), 0.05 + f * 0.35, 0, r, r, r, WHITE, CLOTH);
      }
      if (mess) for (let i = 0; i < 8; i++) g.add(BALL, Math.sin(i * 2.4) * 0.24, 0.4 - (i % 4) * 0.11, 0.08 + Math.cos(i * 2.4) * 0.22, 0.24, 0.15 + (i % 3) * 0.06, 0.2, i % 3 ? hex('#ff9cc4') : WHITE, SKIN);
      // Hair and what is worn on it
      if (has('H')) p('short', 0, 0, 0, hair, HAIR);
      if (has('l')) p('long', 0, 0, 0, hair, HAIR);
      if (has('p')) p('short', 0, 0, 0, hair, HAIR);
      if (has('w')) {
        p('short', 0, 0, 0, GREY, HAIR, 1.02);
        if (!has('E')) g.add(BALL, 0, 0.3, -0.19, 0.25, 0.22, 0.24, GREY, HAIR);
      }
      if (has('p')) for (const k of [-1, 1]) {
        g.add(BALL, k * 0.33, -0.06, -0.06, 0.16, 0.32, 0.17, hair, HAIR, 0, 0, k * 0.5);
        g.add(BALL, k * 0.26, 0.09, -0.06, 0.11, 0.09, 0.11, RED, CLOTH);
      }
      if (has('b')) p('beard', 0, 0, 0, hair, HAIR);
      if (has('m')) g.add(part(g, 'lip'), 0, has('t') ? 0.03 : 0, 0.01, has('t') ? 5.6 : 4.4, has('t') ? 5 : 4, 4.1, hair, HAIR);
      if (has('e')) p('glasses', 0, 0, 0.01, old ? GOLD : DARK, -0.3);
      if (has('h')) p('scarf', 0, 0, 0, wrap, weave);
      if (has('J')) p('hood', 0, 0, 0, dress, pattern);
      if (has('U')) p('turban', 0, 0.01, 0, wrap, CLOTH, 1.04);
      if (has('G')) {
        p('ghutra', 0, 0, 0, wrap, weave);
        for (const k of [0, 1]) g.add(TUBE, 0, 0.215 + k * 0.05, -0.045, 0.545 - k * 0.05, 0.04, 0.575 - k * 0.05, DARK, CLOTH, -0.06);
      }
      if (has('Y')) {
        g.add(TUBE, 0, 0.27, -0.045, 0.47, 0.19, 0.52, tint, DOTS);
        g.add(BALL, 0, 0.36, -0.045, 0.47, 0.09, 0.52, tint, CLOTH);
      }
      if (has('E')) {
        p('short', 0, 0.012, 0, cook ? tint : cloth, DOTS, 1.07);
        for (let i = -4; i < 5; i++) g.add(BALL, i * 0.055, 0.245 - i * i * 0.0085, 0.19 - i * i * 0.006, 0.055, 0.055, 0.055, i % 2 ? GOLD : RED, CLOTH);
        for (const k of [-1, 1]) g.add(BALL, k * 0.285, -0.16, 0, 0.07, 0.1, 0.07, GOLD, -0.5);
      }
      if (has('n')) {
        for (const k of [-1, 1]) for (let i = 0; i < 3; i++) g.add(BALL, k * (0.26 + i * 0.02), 0.14 - i * 0.12, -0.05, 0.22, 0.22, 0.24, hex('#e8641a'), HAIR);
        g.add(CONE, 0, 0.47, -0.02, 0.32, 0.48, 0.32, tint, -4.1);
        g.add(BALL, 0, 0.72, -0.02, 0.12, 0.12, 0.12, GOLD, CLOTH);
      }
      if (has('q')) {
        g.add(TUBE, 0, 0.29, -0.03, 0.5, 0.18, 0.52, WHITE, CLOTH);
        for (let i = 0; i < 6; i++) g.add(BALL, Math.sin(i * 1.05) * 0.16, 0.45, Math.cos(i * 1.05) * 0.16 - 0.03, 0.34, 0.28, 0.34, WHITE, CLOTH);
        g.add(BALL, 0, 0.51, -0.03, 0.42, 0.24, 0.42, WHITE, CLOTH);
      }
      if (has('t')) {
        g.add(TUBE, 0, 0.33, -0.04, 0.4, 0.27, 0.42, RED, CLOTH, -0.08);
        // The tassel swings with every step
        g.bone(part(g, 'limb'), [0, 0.47, -0.05], [0.21, 0.45, 0], 0.7, 16, 0.7, DARK, CLOTH);
        g.bone(part(g, 'limb'), [0.21, 0.45, 0], [0.22 + 0.05 * Math.sin(walk ? step : t * 2), 0.27, 0.02], 1, 16, 1, DARK, CLOTH);
      }
      if (has('C')) p('cap', 0, 0.085, 0, cloth, CLOTH, 1.02, -0.22);
      if (has('B')) {
        p('short', 0, 0.012, 0, tint, -4.9, 1.07);
        g.add(BALL, 0, 0.4, -0.05, 0.17, 0.17, 0.17, WHITE, HAIR);
        if (!cook) g.add(TUBE, 0, -0.31, 0, 0.56, 0.13, 0.5, tint, -4.1);
      }
      if (has('R')) {
        for (const k of [-1, 1]) g.add(TUBE, k * 0.29, 0, -0.03, 0.22, 0.1, 0.22, k > 0 ? tint : cloth, 0.25, 0, 0, PI / 2);
        for (let i = 0; i < 6; i++) g.bone(part(g, 'limb'), [Math.cos((i * PI) / 6) * 0.31, Math.sin((i * PI) / 6) * 0.38, -0.03], [Math.cos(((i + 1) * PI) / 6) * 0.31, Math.sin(((i + 1) * PI) / 6) * 0.38, -0.03], 1.6, 16, 1.6, DARK, CLOTH);
      }
      if (has('v')) {
        p('veil', 0, 0, 0, WHITE);
        for (let i = -3; i < 4; i++) g.add(BALL, i * 0.062, 0.29 - i * i * 0.011, 0.14 - i * i * 0.012, 0.08, 0.08, 0.08, i % 2 ? GOLD : tint, i % 2 ? 0.1 : CLOTH);
      }
      if (has('r')) g.add(BALL, 0.03, 0.22, -0.05, 0.6, 0.27, 0.62, dress, CLOTH, -0.12, 0, -0.16);
      if (has('P') || has('Q')) {
        g.add(TUBE, 0, 0.23, -0.03, 0.51, 0.12, 0.55, hex('#1c2f52'), CLOTH);
        g.add(BALL, 0, 0.34, -0.02, 0.66, 0.17, 0.66, has('Q') ? WHITE : hex('#263f6e'), CLOTH, 0.1);
        g.add(BALL, 0, 0.19, 0.24, 0.42, 0.04, 0.28, DARK, 0, 0.2);
        g.add(BALL, 0, 0.29, 0.27, 0.1, 0.1, 0.05, GOLD, -0.6);
      }
      if (has('T')) {
        g.add(TUBE, 0, 0.22, -0.02, 0.76, 0.03, 0.76, DARK, CLOTH);
        g.add(TUBE, 0, 0.42, -0.02, 0.48, 0.42, 0.48, DARK, CLOTH);
        g.add(TUBE, 0, 0.28, -0.02, 0.5, 0.09, 0.5, RED, CLOTH);
      }
      if (has('K')) {
        g.add(TUBE, 0, 0.24, -0.02, 0.5, 0.1, 0.52, GOLD, -0.7);
        for (let i = 0; i < 8; i++) {
          const a = i * 0.785;
          g.add(CONE, Math.sin(a) * 0.22, 0.36, Math.cos(a) * 0.23 - 0.02, 0.12, 0.16, 0.12, GOLD, -0.7);
          g.add(BALL, Math.sin(a) * 0.22, 0.45, Math.cos(a) * 0.23 - 0.02, 0.05, 0.05, 0.05, i % 2 ? RED : tint, 0.2);
        }
      }
    });
  }, squash);
}
const smooth = (v: number) => { const k = Math.max(0, Math.min(1, (v - 0.35) / 0.6)); return k * k * (3 - 2 * k); };

/** A cat on four legs, walking or sitting */
export function drawCat(g: Stage, id: number, x: number, y: number, z: number, turn: number, walk: number, sit: boolean) {
  const fur = FUR[id % 4], t = g.time, limb = part(g, 'limb'), leg = (a: Vec3, b: Vec3, r: number) => g.bone(limb, a, b, (4 * r) / 0.066, 16, (4 * r) / 0.066, fur, HAIR);
  g.body(x, y, z, 0, turn, 0, 1.45, () => {
    g.add(part(g, 'puss'), 0, sit ? 0.27 : 0.36, sit ? -0.04 : 0, 4, 4, 4, fur, HAIR, sit ? -0.95 : 0);
    for (const k of [-1, 1]) for (const j of [-1, 1]) {
      const s = Math.sin(walk + (k * j > 0 ? 0 : PI));
      if (sit) leg([k * 0.07, j > 0 ? 0.36 : 0.16, j > 0 ? 0.1 : -0.12], [k * 0.08, 0.04, j > 0 ? 0.15 : 0.02], 0.045);
      else {
        leg([k * 0.07, 0.32, j * 0.2], [k * 0.07, 0.17, j * 0.2 + s * 0.05 - 0.02 * j], 0.05);
        leg([k * 0.07, 0.17, j * 0.2 + s * 0.05 - 0.02 * j], [k * 0.07, 0.04 + 0.05 * Math.max(0, Math.cos(walk + (k * j > 0 ? 0 : PI))), j * 0.2 + s * 0.11], 0.035);
      }
    }
    // The tail in three pieces
    let a: Vec3 = sit ? [0, 0.08, -0.2] : [0, 0.42, -0.25];
    for (let i = 1; i < 4; i++) {
      const w = Math.sin(t * 2.4 + id - i * 0.7) * 0.07 * i, b: Vec3 = sit ? [0.12 * i, 0.06 + 0.01 * i, -0.2 + 0.05 * i * i + w * 0.4] : [w, 0.42 + 0.11 * i, -0.25 - 0.09 * i + 0.02 * i * i];
      leg(a, b, 0.032);
      a = b;
    }
    g.body(0, sit ? 0.62 : 0.54, sit ? 0.14 : 0.33, 0.08, Math.sin(t * 0.7 + id) * 0.35, 0, 0.74, () => g.add(part(g, 'cat'), 0, 0, 0, 4, 4, 4, [Math.min(0.98, fur[0]), fur[1] + 2, fur[2] + 8 + (id % 4)], -FACE - 0.2));
  });
}
