import { BALL, BEAD, BOX, CONE, TUBE, hex, type Stage, type Vec3 } from './stage';
import { both, lumps, melt, mold, type Form, type Mesh } from './mold';

/** People and cats out of formulas: every part is a few lumps that melt together, faces and clothes are painted by the shader. */
const PI = Math.PI, WHITE = hex('#f6f2ea'), DARK = hex('#2a2230'), GOLD = hex('#ffc22e'), RED = hex('#c9202f'), STEEL = hex('#c9d2dc'), WOOD = hex('#8a5230');
/** What the shader makes of a colour, see PAINT in stage.ts */
const SKIN = -2.1, CLOTH = -3.1, HAIR = -7.1, FACE = 8;

const skull = lumps([[0, 0, 0.07, -0.035, 0.222, 0.235, 0.25], [0.1, 0, -0.1, 0.045, 0.17, 0.19, 0.185]]);
const face = lumps([
  [0, 0, 0.07, -0.035, 0.222, 0.235, 0.25], [0.1, 0, -0.1, 0.045, 0.165, 0.19, 0.18], [0.06, 0, -0.25, 0.135, 0.065, 0.045, 0.055], [0.07, 0.095, -0.08, 0.15, 0.07, 0.06, 0.06], [0.05, 0.08, 0.09, 0.185, 0.08, 0.024, 0.035],
  [0.035, 0, 0, 0.212, 0.022, 0.07, 0.03], [0.03, 0, -0.058, 0.248, 0.034, 0.03, 0.037], [0.02, 0.028, -0.068, 0.23, 0.021, 0.018, 0.022], [0.025, 0, -0.157, 0.203, 0.06, 0.03, 0.03], [0.02, 0.232, -0.02, -0.02, 0.032, 0.066, 0.042], [-0.05, 0.09, 0.022, 0.25, 0.05, 0.032, 0.035],
]);
/** Where the hair ends: from the forehead down to the neck */
const line = (y: number, z: number) => 0.75 * z - 0.65 * y - 0.05;
const mop = lumps([[0, 0, 0.1, -0.045, 0.25, 0.245, 0.28], [0.1, 0, -0.08, -0.07, 0.232, 0.18, 0.19]]);
const man = lumps([[0, 0, 0.13, 0, 0.255, 0.25, 0.165], [0.09, 0.22, 0.27, 0, 0.1, 0.085, 0.1], [0.12, 0, -0.13, 0.015, 0.215, 0.2, 0.155], [0.1, 0, -0.31, 0, 0.21, 0.13, 0.155], [0.07, 0, 0.36, -0.015, 0.1, 0.06, 0.09]]);
const woman = lumps([[0, 0, 0.12, 0, 0.205, 0.23, 0.14], [0.06, 0.09, 0.1, 0.08, 0.09, 0.085, 0.08], [0.09, 0.185, 0.27, 0, 0.085, 0.07, 0.08], [0.12, 0, -0.14, 0, 0.165, 0.16, 0.125], [0.12, 0, -0.32, 0, 0.215, 0.13, 0.16], [0.06, 0, 0.35, -0.015, 0.08, 0.06, 0.075]]);
const flare = (y: number, z: number, a: number, b: number) => [y, z, a, b];
const skirt: Form = (x, y, z) => {
  const t = Math.max(0, (0.5 - y) / 1.02), [, , r] = flare(y, z, 0.17 + 0.2 * t ** 0.8 + 0.016 * t * Math.sin(9 * Math.atan2(x, z)), 0);
  return both(both((Math.hypot(x, z * 1.12) - r) * 0.85, y - 0.55, 0.03), -0.52 - y);
};
const ring = (x: number, y: number, z: number, r: number, w: number) => Math.hypot(Math.hypot(x, y) - r, z) - w;

/** Each part: the formula, a box around it and how fine it is cut */
const FORMS: Record<string, [Form, number[], number[], number]> = {
  face: [face, [-0.3, -0.34, -0.32], [0.3, 0.34, 0.32], 0.034],
  man: [man, [-0.36, -0.48, -0.22], [0.36, 0.46, 0.22], 0.05],
  woman: [woman, [-0.32, -0.5, -0.22], [0.32, 0.45, 0.22], 0.048],
  skirt: [skirt, [-0.42, -0.56, -0.4], [0.42, 0.58, 0.4], 0.065],
  limb: [(x, y, z) => { const v = y * 4, t = Math.max(-0.5, Math.min(0.5, v)); return (Math.hypot(x, v - t, z) - (0.064 - 0.012 * t + 0.009 * Math.cos(v * 5))) * 0.5; }, [-0.1, -0.16, -0.1], [0.1, 0.16, 0.1], 0.042],
  hand: [lumps([[0, 0, -0.03, 0, 0.042, 0.055, 0.022], [0.012, 0.024, -0.1, 0.004, 0.012, 0.045, 0.014], [0.012, 0, -0.108, 0.003, 0.012, 0.045, 0.014], [0.02, -0.045, -0.045, 0.02, 0.014, 0.04, 0.015]]), [-0.08, -0.17, -0.05], [0.08, 0.05, 0.06], 0.021],
  shoe: [(x, y, z) => both(lumps([[0, 0, -0.01, 0.06, 0.06, 0.05, 0.13], [0.05, 0, 0.03, -0.03, 0.055, 0.07, 0.065]])(x, y, z), -y - 0.045, 0.01), [-0.09, -0.08, -0.12], [0.09, 0.13, 0.22], 0.03],
  short: [(x, y, z) => both(mop(x, y, z) + 0.006 * Math.sin(x * 40 + z * 22), line(y, z) + 0.1 * x - (Math.abs(x) > 0.19 ? 0.3 * (Math.abs(x) - 0.19) : 0), 0.035), [-0.3, -0.32, -0.36], [0.3, 0.38, 0.28], 0.043],
  long: [(x, y, z) => both(both(melt(mop(x, y, z), lumps([[0, 0, -0.26, -0.1, 0.27, 0.33, 0.16]])(x, y, z), 0.1) + 0.01 * Math.sin(y * 24 + x * 9), -lumps([[0, 0.02, -0.15, 0.22, 0.175, 0.32, 0.24]])(x, y, z), 0.04), 0.9 * z - 0.2 * y - 0.16, 0.05), [-0.33, -0.64, -0.36], [0.33, 0.38, 0.28], 0.052],
  scarf: [(x, y, z) => both(lumps([[0, 0, 0.03, -0.02, 0.29, 0.335, 0.31], [0.1, 0, -0.34, 0.02, 0.21, 0.13, 0.19], [0.1, 0, -0.46, 0, 0.29, 0.12, 0.2]])(x, y, z) + 0.007 * Math.sin(34 * (y + Math.abs(x) * 0.8)) * (y < 0 ? 1 : 0.3), -lumps([[0, 0, -0.03, 0.27, 0.178, 0.235, 0.2]])(x, y, z), 0.03), [-0.34, -0.62, -0.38], [0.34, 0.4, 0.32], 0.05],
  beard: [(x, y, z) => both(both(lumps([[0, 0, -0.12, 0.045, 0.2, 0.2, 0.195], [0.08, 0, -0.29, 0.12, 0.11, 0.1, 0.09]])(x, y, z) + 0.005 * Math.sin(x * 60) * Math.sin(y * 40), y + 0.115 - 1.1 * Math.max(0, Math.abs(x) - 0.09), 0.02), -lumps([[0, 0, -0.158, 0.26, 0.062, 0.022, 0.07]])(x, y, z), 0.015), [-0.24, -0.42, -0.14], [0.24, 0.1, 0.28], 0.032],
  lip: [lumps([[0, 0.034, -0.108, 0.24, 0.042, 0.019, 0.022], [0.02, 0.075, -0.1, 0.215, 0.025, 0.012, 0.018]]), [-0.13, -0.15, 0.18], [0.13, -0.06, 0.29], 0.018],
  apron: [(x, y, z) => both(both(Math.min(man(x, y, z), lumps([[0, 0, -0.5, 0, 0.24, 0.95, 0.19]])(x, y, z)) - 0.03, 0.05 - z, 0.02), Math.max(Math.abs(x) - (0.15 + 0.09 / (1 + Math.exp((y + 0.1) * 40))), y - 0.22, -0.7 - y), 0.05), [-0.3, -0.78, 0], [0.3, 0.28, 0.26], 0.05],
  cape: [(x, y, z) => both(Math.abs(Math.hypot(x, z * 1.15) - (0.29 + 0.14 * (0.3 - y)) - 0.012 * Math.sin(12 * Math.atan2(x, -z))) - 0.036, Math.max(z + 0.02, y - 0.33, -0.95 - y), 0.02), [-0.52, -1, -0.5], [0.52, 0.38, 0.06], 0.06],
  cap: [(x, y, z) => melt(both(mop(x, y, z) - 0.012, 0.1 - y - z * 0.15, 0.02), lumps([[0, 0, 0.13, 0.31, 0.17, 0.016, 0.15]])(x, y + (z - 0.2) * 0.25, z), 0.02), [-0.3, 0, -0.36], [0.3, 0.4, 0.5], 0.036],
  hat: [(x, y, z) => melt(both(Math.abs(y - 0.17 - 0.9 * x * x) * 0.8 - 0.026, (Math.hypot(x / 0.44, z / 0.42) - 1) * 0.42, 0.02), lumps([[0, 0, 0.27, -0.02, 0.235, 0.21, 0.255], [-0.05, 0, 0.52, -0.02, 0.05, 0.07, 0.2]])(x, y, z), 0.04), [-0.5, 0.05, -0.5], [0.5, 0.52, 0.48], 0.042],
  helmet: [lumps([[0, 0, 0.02, -0.02, 0.38, 0.39, 0.38], [-0.03, 0, 0, 0.35, 0.25, 0.23, 0.3]]), [-0.42, -0.4, -0.44], [0.42, 0.44, 0.4], 0.06],
  veil: [(x, y, z) => both(lumps([[0, 0, 0.09, -0.07, 0.285, 0.27, 0.3], [0.2, 0, -0.45, -0.24, 0.34, 0.6, 0.11]])(x, y, z) + 0.012 * Math.sin(x * 34), 0.8 * z - 0.35 * y - 0.05, 0.03), [-0.4, -1.08, -0.4], [0.4, 0.4, 0.28], 0.062],
  glasses: [(x, y, z) => Math.min(ring(Math.abs(x) - 0.09, y - 0.02, z - 0.235, 0.062, 0.009), Math.max(Math.hypot(y - 0.03, z - 0.25) - 0.009, Math.abs(x) - 0.03)), [-0.18, -0.07, 0.2], [0.18, 0.11, 0.27], 0.017],
  mask: [(x, y, z) => both(both(face(x, y, z) - 0.012, Math.max(Math.abs(y - 0.025) - 0.06 - 0.15 * Math.abs(x), -z), 0.02), -lumps([[0, 0.09, 0.02, 0.25, 0.058, 0.036, 0.2]])(x, y, z), 0.01), [-0.27, -0.09, -0.03], [0.27, 0.15, 0.28], 0.024],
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
const TONES = ['#e8b48c', '#d09a6c', '#b57a4e', '#f0c4a2', '#7a4c30'].map(hex), LOCKS = ['#2a1a12', '#120e14', '#6b3a18', '#b98a3c', '#3b2c26'].map(hex), BROW = [0, 0, 1, 2, 1], JEANS = ['#2d4468', '#3a3632', '#6d5a42', '#24262e', '#4a5a50'].map(hex), GREY = hex('#d6d2d0');
export const FUR = ['#d9812f', '#7e8190', '#2e2a33', '#e2ccaa'].map(hex);
/**
 * What everybody wears, as in PEOPLE, by letters: f woman, k small, O old, g long dress, u short sleeves, h headscarf, H short hair, l long hair, w grey bun, p pigtails, y curls,
 * b beard, m moustache, e glasses, o apron, c case, D drum, X cape, M mask, t tarbush, C cap, r beret, P Q peaked caps, T top hat, W cowboy hat, F straw hat, K crown, v veil, q cook's hat,
 * n clown, d doctor, S snowman, R robot, A astronaut, Z cat. The number is the pattern of the cloth.
 */
const WEAR = 'fhg3|Obtm5|Hc6|kCHu4|fgvl3|rmHe6|dH6|NHu4|Ofwge5|fkpgu9|PmH10|Qb10|n9|Hm6|tDm4|ST3|TXm6|R3|WmHb5|A3|MXH3|KbmX10|Z4|FbO5'.split('|');
const COOK = ['flqo10', 'mHqo10', 'Ofweqo10', 'kCHo10', 'Zqo10'];
const ONLY: Record<number, Vec3> = { 2: hex('#2b3350'), 4: WHITE, 5: hex('#5a4636'), 6: WHITE, 10: hex('#33568c'), 11: WHITE, 13: hex('#1d1b22'), 15: WHITE, 16: hex('#221d2c'), 19: hex('#dfe4ea'), 21: hex('#8f1f38') }, APRON = ['#e0578c', '#c9202f', '#7a3fa8', '#2a9455', '#2b74d8'].map(hex);

/** Works out one more part in a quiet moment, so nothing has to wait when somebody new comes in */
export function warm(g: Stage) {
  const next = Object.keys(FORMS).find((n) => !known.get(g)?.[n]);
  if (next) part(g, next);
}

/** What the hands do: 0 hang, 1 carry, 2 wave, 3 work, 4 lie on the counter, 5 on the hips and drumming, 6 up with joy */
export interface Pose { act?: number; /** 0 glad … 1 angry */ mood?: number; /** where the head looks, sideways */ look?: number; big?: number }
/** Hands move softly from one thing to the next */
const hands = new Map<number, { t: number; at: number[] }>();

/** `who` as in PEOPLE, below 0 the cooks. Neighbouring numbers in `id` never look the same. `step` moves the legs. */
export function drawPerson(g: Stage, who: number, id: number, x: number, y: number, z: number, turn: number, step: number, { act = 0, mood = 0.3, look = 0, big = 1 }: Pose = {}) {
  if (Math.abs(x) > 14) return;
  const cook = who < 0, wear = cook ? COOK[-1 - who] : WEAR[who] || 'H3', has = (c: string) => wear.includes(c), cat = has('Z'), robot = has('R'), snow = has('S'), fem = has('f'), old = has('O'), kid = has('k');
  const tint = cook ? APRON[-1 - who] : DRESS[(id * 3) % 8], cloth = cook ? tint : PALE[(id * 2) % 7], lock = cook ? [2, 1, 0, 0, 0][-1 - who] : (id * 2) % 5, hair = old ? GREY : LOCKS[lock], dress = cook ? WHITE : ONLY[who] || (cat ? cloth : tint), pattern = -Number(wear.match(/\d+/)![0]) - 0.1 - (who === 7 ? 0.6 : has('d') || cook ? 0.55 : ((id * 0.37) % 1) * 0.8);
  const skin = (snow ? WHITE : robot ? STEEL : cat ? FUR[cook ? 0 : id % 4] : cook ? TONES[[3, 1, 0, 0, 0][-1 - who]] : TONES[(id * 3 + 1) % 5]).map((v, i) => v + ((i ? 0.16 : 0.85) - v) * Math.max(0, mood - 0.55) * 0.9) as Vec3;
  const t = g.time, walk = step !== 0, hop = walk ? Math.abs(Math.cos(step)) * 0.035 : Math.sin(t * 1.9 + id) * 0.006, sway = walk ? Math.sin(step) * 0.035 : Math.sin(t * 0.8 + id) * 0.02, away = act > 3 && act < 6, size = (kid ? 0.84 : fem ? 1.09 : 1.15) * big;
  const p = (name: string, x: number, y: number, z: number, c: Vec3, m = CLOTH, s = 1, rx = 0, ry = 0, rz = 0) => g.add(part(g, name), x, y, z, 4 * s, 4 * s, 4 * s, c, m, rx, ry, rz);
  const bone = (a: Vec3, b: Vec3, r: number, c: Vec3, m: number) => g.bone(part(g, 'limb'), a, b, (4 * r) / 0.066, 16, (4 * r) / 0.066, c, m);
  /** An arm or a leg: from its root to where the end wants to be, with the joint bent towards `way` */
  const limb = (a: Vec3, end: Vec3, way: Vec3, long: number, r: number, c1: Vec3, m1: number, c2: Vec3, m2: number): Vec3 => {
    const d = end.map((v, i) => v - a[i]), l = Math.hypot(...d), k = Math.min(1, (long * 1.98) / l), u = d.map((v) => v / l), h = Math.sqrt(Math.max(0, long * long - ((l * k) / 2) ** 2)), dot = way.reduce((s, v, i) => s + v * u[i], 0), w = way.map((v, i) => v - u[i] * dot), n = Math.hypot(...w) || 1;
    const mid = a.map((v, i) => v + (d[i] * k) / 2 + (w[i] / n) * h) as Vec3, tip = a.map((v, i) => v + d[i] * k) as Vec3;
    bone(a, mid, r, c1, m1);
    bone(mid, tip, r * 0.8, c2, m2);
    g.add(BEAD, ...mid, r * 1.72, r * 1.72, r * 1.72, c2, m2);
    return tip;
  };
  // Where both hands want to be
  const want: number[] = [];
  for (const k of [-1, 1]) {
    const s = Math.sin(step + (k > 0 ? 0 : PI)), one = k > 0;
    const to: Vec3 = act === 1 ? [k * 0.16, 1.2, 0.5] : act === 2 && one ? [0.42 + 0.1 * Math.sin(t * 9), 1.98, 0.16] : act === 3 ? [k * 0.13, 1.17 + 0.05 * Math.sin(t * 26) * k, 0.46] : act === 4 ? [k * 0.17, 1.17, 0.5] : act === 5 ? (one ? [0.24, 1.08, 0.08] : [-0.17, 1.17 + 0.05 * Math.max(0, Math.sin(t * 15)), 0.5]) : act === 6 ? [k * 0.36, 2.05 + 0.13 * Math.sin(t * 13 + k), 0.12] : walk ? [k * 0.27, 0.98 + 0.05 * s, -s * 0.27] : [k * 0.28, 0.93, 0.07 + 0.015 * Math.sin(t + id)];
    want.push(...to);
  }
  want.push(turn);
  const key = cook ? who * 10 - id : id + who * 1000, was = hands.get(key), now = was && t - was.t < 0.5 && t >= was.t ? was.at.map((v, i) => v + (i > 5 ? Math.atan2(Math.sin(turn - v), Math.cos(turn - v)) : want[i] - v) * Math.min(1, (t - was.t) * 13)) : want;
  if (hands.size > 90) hands.clear();
  hands.set(key, { t, at: now });

  g.body(x, y + hop * size, z, 0, now[6], sway, size, () => {
    const long = has('g'), body = fem ? 'woman' : 'man', leg = cook ? hex('#3a4256') : has('N') || (kid && fem) || cat ? skin : ONLY[who] ? (who === 6 ? JEANS[0] : dress.map((v) => v * 0.8) as Vec3) : JEANS[(id * 2) % 5], bare = has('N') || (kid && fem) || cat, sleeve = has('u') || cat;
    if (snow) {
      g.add(BALL, 0, 0.55, 0, 1.15, 1.1, 1.1, WHITE, CLOTH);
      g.add(BALL, 0, 1.3, 0, 0.86, 0.82, 0.82, WHITE, CLOTH);
      for (const i of [0, 1, 2]) g.add(BALL, 0, 1.1 + i * 0.18, 0.4, 0.09, 0.09, 0.07, DARK);
    } else {
      if (!away) for (const k of [-1, 1]) {
        const s = step + (k > 0 ? 0 : PI), foot: Vec3 = walk ? [k * 0.1, 0.09 + 0.15 * Math.max(0, Math.cos(s)), 0.27 * Math.sin(s)] : [k * 0.12, 0.09, 0];
        if (!long || kid) limb([k * 0.1, 0.96, 0], foot, [0, 0, 1], 0.455, has('N') ? 0.112 : 0.092, has('N') ? WHITE : leg, bare && !has('N') ? SKIN : CLOTH, leg, bare ? SKIN : CLOTH);
        p('shoe', foot[0], foot[1] - 0.045, foot[2], has('N') ? WHITE : fem ? tint : hex('#30242a'), CLOTH, 1.1, walk ? 0.5 * Math.max(0, -Math.sin(s)) : 0, k * 0.15);
      }
      if (robot) {
        g.add(BOX, 0, 1.25, 0, 0.62, 0.72, 0.42, dress, -0.35);
        g.add(BOX, 0, 1.32, 0.22, 0.38, 0.24, 0.03, cloth, 0.5);
      } else p(body, 0, 1.3 + Math.sin(t * 1.9 + id) * 0.004, 0, dress, pattern, 1);
      if (long && !away) g.add(part(g, 'skirt'), 0, 0.66, 0, has('v') ? 5.4 : 4, kid ? 2.7 : 4, has('v') ? 5 : 4, dress, pattern);
      if (has('o')) p('apron', 0, 1.3, 0, tint);
      if (has('X')) p('cape', 0, 1.33, 0, has('K') ? RED : who === 16 ? hex('#7a1430') : cloth);
      if (has('A')) {
        g.add(BOX, 0, 1.36, -0.27, 0.5, 0.62, 0.22, STEEL, -0.2);
        g.add(BOX, 0, 1.35, 0.16, 0.28, 0.17, 0.05, tint, 0.3);
      }
      bone([0, 1.6, -0.02], [0, 1.84, 0], cat ? 0.12 : fem || kid ? 0.076 : 0.092, robot ? DARK : skin, SKIN);
    }
    for (const k of [0, 1]) {
      const s = k ? 1 : -1, wide = fem ? 0.225 : 0.27, end = now.slice(k * 3, k * 3 + 3) as Vec3, c2 = sleeve ? skin : dress, arm = snow ? WOOD : dress, m = snow ? HAIR : robot ? -0.4 : CLOTH;
      const tip = limb([s * wide, 1.56, 0], end, [s * 0.7, -0.75, -0.45], 0.335, snow ? 0.03 : fem ? 0.058 : 0.07, arm, m, snow ? WOOD : robot ? STEEL : c2, sleeve && !robot ? SKIN : m);
      if (!snow) p('hand', tip[0], tip[1], tip[2], has('A') || robot || has('T') ? WHITE : skin, robot || has('A') ? CLOTH : SKIN, 1.15, act === 1 || act === 4 || (act === 5 && !k) ? -1.3 : act === 2 && k ? PI : act === 6 ? PI : act === 3 ? -0.9 : 0, act === 1 ? s * 0.5 : 0, act === 0 ? s * 0.12 : 0);
      if (has('c') && k && !act) g.add(BOX, tip[0] + 0.02, tip[1] - 0.26, tip[2], 0.1, 0.3, 0.42, WOOD);
    }
    if (has('D')) {
      g.add(TUBE, 0, 1.02, 0.36, 0.46, 0.34, 0.46, hex('#9a4f1c'), CLOTH);
      g.add(TUBE, 0, 1.2, 0.36, 0.48, 0.03, 0.48, WHITE);
    }
    // The head, a little larger than life
    const nod = (walk ? 0 : Math.sin(t * 0.9 + id * 2) * 0.05) + (act === 3 ? 0.28 : act === 5 ? 0.06 : 0);
    g.body(0, snow ? 1.98 : 2.05, 0.01, nod, look + (walk ? 0 : Math.sin(t * 0.45 + id) * 0.16), mood > 0.7 ? Math.sin(t * 7) * 0.03 : Math.sin(t * 0.6 + id) * 0.04, kid ? 1.27 : 1.12, () => {
      const kind = -FACE - 0.05 - Math.max(0, Math.min(1, mood)) * 0.9, ink = (v: number, n: number) => Math.min(0.98, Math.max(0.02, v)) + n;
      const looks: Vec3 = [ink(skin[0], old ? 3 : BROW[lock]), ink(skin[1], (cat ? 2 : skin[0] < 0.75 ? id % 2 : (id * 5 + 1) % 4) + (fem ? 4 : 0)), ink(skin[2], (cat ? 8 : 0) + ((id * 2) % 8) + (old ? 1 : 0))];
      if (robot) {
        g.add(BOX, 0, 0, 0, 0.52, 0.48, 0.44, STEEL, -0.4);
        g.add(BOX, 0, 0.02, 0.21, 0.44, 0.24, 0.04, DARK);
        for (const k of [-1, 1]) g.add(BALL, k * 0.1, 0.03, 0.235, 0.09, 0.1 - 0.05 * mood, 0.03, hex('#43f0ff'), 1);
        for (let i = -2; i < 3; i++) g.add(BOX, i * 0.05, -0.16, 0.225, 0.03, 0.05 + 0.03 * Math.sin(t * 9 + i), 0.02, hex('#43f0ff'), 0.8);
        g.add(TUBE, 0, 0.34, 0, 0.04, 0.24, 0.04, DARK);
        g.add(BALL, 0, 0.48, 0, 0.12, 0.12, 0.12, RED, 0.5 + 0.5 * Math.sin(t * 6 + id));
        return;
      }
      if (snow) {
        g.add(BALL, 0, 0.02, 0, 0.62, 0.6, 0.6, WHITE, CLOTH);
        g.add(CONE, 0, -0.02, 0.42, 0.09, 0.36, 0.09, hex('#ef7d1c'), 0, PI / 2);
        for (const k of [-1, 1]) g.add(BALL, k * 0.1, 0.09, 0.28, 0.07, 0.08, 0.05, DARK);
        for (let i = -2; i < 3; i++) g.add(BALL, i * 0.055, -0.15 + i * i * (0.012 - 0.024 * mood), 0.27, 0.04, 0.04, 0.03, DARK);
        g.add(TUBE, 0, -0.26, 0, 0.6, 0.13, 0.58, tint, CLOTH);
      } else p(cat ? 'cat' : 'face', 0, 0, 0, looks, kind);
      // Hair and what is worn on it
      if (has('H')) p('short', 0, 0, 0, hair, HAIR);
      if (has('l') || has('p')) p(has('p') ? 'short' : 'long', 0, 0, 0, hair, HAIR);
      if (has('w')) {
        p('short', 0, 0, 0, GREY, HAIR, 1.03);
        g.add(BALL, 0, 0.3, -0.19, 0.25, 0.22, 0.24, GREY, HAIR);
      }
      if (has('p')) for (const k of [-1, 1]) {
        g.add(BALL, k * 0.3, -0.08, -0.06, 0.16, 0.34, 0.17, hair, HAIR, 0, 0, k * 0.3);
        g.add(BALL, k * 0.25, 0.08, -0.06, 0.11, 0.09, 0.11, RED, CLOTH);
      }
      if (has('b')) p('beard', 0, 0, 0, hair, HAIR);
      if (has('m')) p('lip', 0, 0, 0, hair, HAIR, 1.04);
      if (has('e')) p('glasses', 0, 0, 0, old ? GOLD : DARK, -0.3);
      if (has('h')) p('scarf', 0, 0, 0, cloth, id % 3 ? CLOTH : -9.1);
      if (has('n')) {
        g.add(BALL, 0, -0.05, 0.28, 0.13, 0.13, 0.12, RED);
        for (const k of [-1, 1]) for (let i = 0; i < 3; i++) g.add(BALL, k * (0.24 + i * 0.02), 0.14 - i * 0.12, -0.05, 0.22, 0.22, 0.24, hex('#e8641a'), HAIR);
        g.add(CONE, 0, 0.47, -0.02, 0.32, 0.48, 0.32, tint, -4.1);
        g.add(BALL, 0, 0.72, -0.02, 0.12, 0.12, 0.12, GOLD, CLOTH);
      }
      if (has('A')) p('helmet', 0, 0, 0, WHITE, -0.12);
      if (has('q')) {
        g.add(TUBE, 0, 0.29, -0.03, 0.5, 0.2, 0.52, WHITE, CLOTH);
        for (let i = 0; i < 6; i++) g.add(BALL, Math.sin(i * 1.05) * 0.16, 0.47, Math.cos(i * 1.05) * 0.16 - 0.03, 0.34, 0.3, 0.34, WHITE, CLOTH);
        g.add(BALL, 0, 0.54, -0.03, 0.42, 0.26, 0.42, WHITE, CLOTH);
      }
      if (has('t')) {
        g.add(TUBE, 0, 0.33, -0.04, 0.4, 0.27, 0.42, RED, CLOTH, -0.08);
        g.add(TUBE, 0.17, 0.38, 0.06, 0.025, 0.2, 0.025, DARK, 0, 0, 0, 0.1);
      }
      if (has('C')) p('cap', 0, 0.01, 0, cloth);
      if (has('v')) {
        p('veil', 0, 0, 0, WHITE);
        for (let i = -3; i < 4; i++) g.add(BALL, i * 0.062, 0.29 - i * i * 0.011, 0.14 - i * i * 0.012, 0.08, 0.08, 0.08, i % 2 ? GOLD : tint, i % 2 ? 0.1 : CLOTH);
      }
      if (has('r')) g.add(BALL, 0.03, 0.2, -0.05, 0.6, 0.27, 0.62, dress, CLOTH, -0.12, 0, -0.16);
      if (has('P') || has('Q')) {
        g.add(TUBE, 0, 0.21, -0.03, 0.51, 0.12, 0.55, hex('#1c2f52'), CLOTH);
        g.add(BALL, 0, 0.32, -0.02, 0.66, 0.17, 0.66, has('Q') ? WHITE : hex('#263f6e'), CLOTH, 0.1);
        g.add(BALL, 0, 0.16, 0.24, 0.42, 0.04, 0.28, DARK, 0, 0.35);
        g.add(BALL, 0, 0.27, 0.27, 0.1, 0.1, 0.05, GOLD, -0.6);
      }
      if (has('T')) {
        g.add(TUBE, 0, 0.2, -0.02, 0.76, 0.03, 0.76, DARK, CLOTH);
        g.add(TUBE, 0, 0.42, -0.02, 0.48, 0.44, 0.48, DARK, CLOTH);
        g.add(TUBE, 0, 0.26, -0.02, 0.5, 0.09, 0.5, snow ? tint : RED, CLOTH);
      }
      if (has('W') || has('F')) p('hat', 0, 0, 0, has('W') ? WOOD : hex('#d8b45a'), has('F') ? HAIR : CLOTH);
      if (has('M')) p('mask', 0, 0, 0, who === 16 ? DARK : dress.map((v) => v * 0.6) as Vec3);
      if (has('K')) {
        g.add(TUBE, 0, 0.24, -0.02, 0.5, 0.1, 0.52, GOLD, -0.7);
        for (let i = 0; i < 8; i++) {
          const a = i * 0.785;
          g.add(CONE, Math.sin(a) * 0.22, 0.36, Math.cos(a) * 0.23 - 0.02, 0.12, 0.16, 0.12, GOLD, -0.7);
          g.add(BALL, Math.sin(a) * 0.22, 0.45, Math.cos(a) * 0.23 - 0.02, 0.05, 0.05, 0.05, i % 2 ? RED : tint, 0.2);
        }
      }
    });
  });
}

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
