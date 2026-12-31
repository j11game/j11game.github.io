import { BALL, BOX, CONE, TUBE, hex, type Stage, type Vec3 } from './stage';
import { DRESS, PALE as CLOTH, drawPerson } from './people';
import { CANDLE, CHERRY, COUPLE, DAISY, FLOWER, HEART, KUNAFA, MAAMOUL, MOON, NUTS, PEOPLE, SQUARE, STAR, placeOf, type Cake } from './bakery';

/** Everything in the cake shop is put together from boxes, balls, cones and tubes. */
const PI = Math.PI, WHITE = hex('#fffaf2'), DARK = hex('#2a2230'), GOLD = hex('#ffc22e'), SPONGE = hex('#d9a05b'), RED = hex('#e3263b'), LEAF = hex('#4f9a3d'), STEEL = hex('#c9d2dc'), WOOD = hex('#a9673c'), PLATE = hex('#f4f1ea');
export const CREAMS = [hex('#ff86b3'), hex('#6b3a22'), hex('#fff3d6'), hex('#9ccc5a'), hex('#7a6cf0')];
const pale = (c: Vec3, k = 0.5) => c.map((v) => v + (1 - v) * k) as Vec3;
const DOUGH = hex('#f7ead0'), mix = (a: Vec3, b: Vec3, k: number) => a.map((v, i) => v + (b[i] - v) * k) as Vec3;

interface Place { ar: string; en: string; wall: Vec3; trim: Vec3; floor: [Vec3, Vec3]; dark?: true }
const place = (ar: string, en: string, wall: string, trim: string, a: string, b: string, dark?: true): Place => ({ ar, en, wall: hex(wall), trim: hex(trim), floor: [hex(a), hex(b)], dark });
export const PLACES: Place[] = [
  place('محل الحارة', 'Our street', '#f3dcb8', '#2f8f83', '#ecd9b8', '#d3a273'),
  place('كورنيش البحر', 'By the sea', '#bfe6f2', '#ff7f6b', '#f1e2bf', '#8fd0d6'),
  place('عيد ميلاد بالمدرسة', 'School birthday', '#ffe08a', '#e2574c', '#f4f0e0', '#9fd3a6'),
  place('صالة العرس', 'Wedding hall', '#f7d9e6', '#d9a441', '#efdbe2', '#d9a3bb'),
  place('ليالي العيد', 'Eid nights', '#3b2f6b', '#ffc94d', '#7a5fae', '#5a4590', true),
  place('ليلة تلج', 'Snowy night', '#8fa9c8', '#b23a48', '#e9f1f7', '#a9c2d6', true),
  place('مدينة الملاهي', 'Fun park', '#ffc2a1', '#7a4cf0', '#ffe9b0', '#ff9d9d'),
  place('مدينة الليل', 'Night city', '#232c56', '#ff4fb8', '#3b478a', '#283267', true),
];

function prism(g: Stage, s: number, y: number, w: number, h: number, c: Vec3) {
  y += h / 2;
  if (s === SQUARE) g.add(BOX, 0, y, 0, w * 0.9, h, w * 0.9, c);
  else if (s === HEART) {
    const a = w * 0.62, d = a * 0.354;
    g.add(BOX, 0, y, 0.06, a, h, a, c, 0, 0, PI / 4);
    for (const k of [-1, 1]) g.add(TUBE, k * d, y, 0.06 - d, a, h, a, c);
  } else if (s === FLOWER) {
    for (let i = 0; i < 6; i++) g.add(TUBE, Math.sin(i * 1.047) * w * 0.31, y, Math.cos(i * 1.047) * w * 0.31, w * 0.42, h, w * 0.42, c);
    g.add(TUBE, 0, y, 0, w * 0.62, h, w * 0.62, c);
  } else g.add(TUBE, 0, y, 0, w, h, w, c);
}

/** What stands on top of a cake, `y` above its middle */
function topping(g: Stage, t: number, y: number) {
  if (t === CHERRY) {
    g.add(BALL, 0, y + 0.13, 0, 0.32, 0.32, 0.32, RED);
    g.add(TUBE, 0.05, y + 0.37, 0, 0.035, 0.26, 0.035, LEAF, 0, 0, 0, -0.3);
    g.add(BALL, 0.17, y + 0.47, 0, 0.18, 0.05, 0.1, LEAF);
  } else if (t === CANDLE) for (const k of [-1, 0, 1]) {
    g.add(TUBE, k * 0.17, y + 0.17, k ? 0.05 : -0.06, 0.075, 0.36, 0.075, [hex('#43b5ff'), hex('#ff5f9e'), hex('#57d36a')][k + 1]);
    g.add(CONE, k * 0.17, y + 0.44, k ? 0.05 : -0.06, 0.1, 0.18 + 0.03 * Math.sin(g.time * 17 + k * 2), 0.1, GOLD, 1);
  } else if (t === DAISY) {
    for (let i = 0; i < 6; i++) g.add(BALL, Math.sin(i * 1.047) * 0.17, y + 0.07, Math.cos(i * 1.047) * 0.17, 0.2, 0.11, 0.2, hex('#ffffff'), 0.1);
    g.add(BALL, 0, y + 0.12, 0, 0.17, 0.13, 0.17, GOLD, 0.2);
  } else if (t === STAR) {
    for (let i = 0; i < 5; i++) g.add(CONE, -Math.sin(i * 1.2566) * 0.16, y + 0.3 + Math.cos(i * 1.2566) * 0.16, 0, 0.2, 0.24, 0.11, GOLD, 0.12, 0, 0, i * 1.2566);
    g.add(TUBE, 0, y + 0.3, 0, 0.25, 0.1, 0.25, GOLD, 0.12, PI / 2);
  } else if (t === MOON) {
    for (let i = 0; i < 8; i++) {
      const a = 0.75 + i * 0.68, r = 0.2 - 0.024 * Math.abs(i - 3.5);
      g.add(BALL, Math.cos(a) * 0.21, y + 0.28 + Math.sin(a) * 0.21, 0, r, r, 0.12, GOLD, 0.15);
    }
  } else if (t === COUPLE) {
    g.add(CONE, -0.13, y + 0.17, 0, 0.27, 0.36, 0.27, hex('#ffffff'));
    g.add(TUBE, 0.14, y + 0.14, 0, 0.17, 0.3, 0.17, DARK);
    for (const k of [-1, 1]) {
      g.add(BALL, k * 0.135, y + 0.39, 0, 0.17, 0.17, 0.17, hex('#f0c39b'));
      g.add(BALL, k * 0.135, y + 0.43, -0.03, 0.18, 0.14, 0.16, k < 0 ? hex('#ffffff') : DARK);
    }
  } else if (t === NUTS) for (let i = 0; i < 12; i++) {
    const r = 0.09 + 0.3 * ((i * 0.618) % 1);
    g.add(BOX, Math.sin(i * 2.4) * r, y + 0.03, Math.cos(i * 2.4) * r, 0.1, 0.08, 0.1, i % 3 ? hex('#6fae3a') : hex('#a4d65e'), 0, i, i);
  }
}

/** `raw`: 1 is dough, 0 is baked */
export function drawCake(g: Stage, c: Cake, x: number, y: number, z: number, size: number, turn = 0, raw = 0) {
  const flat = 1 - raw * 0.5;
  g.body(x, y, z, 0, turn, 0, size, () => {
    g.add(TUBE, 0, 0.03, 0, 1.24, 0.06, 1.24, PLATE);
    let h = 0.06;
    c.tiers.forEach((t, i) => {
      const w = 1 - i * 0.26;
      if (t.s === KUNAFA) {
        g.add(TUBE, 0, h + 0.1, 0, 1.08, 0.2, 1.08, mix(hex('#f08a24'), DOUGH, raw * 0.8));
        for (const k of [-1, 0, 1]) for (const r of [0, PI / 2]) g.add(BOX, r ? 0 : k * 0.27, h + 0.2, r ? k * 0.27 : 0, 0.035, 0.03, k ? 0.86 : 1.04, mix(hex('#c65f12'), DOUGH, raw * 0.6), 0, 0, r);
        h += 0.21;
        return;
      }
      if (t.s === MAAMOUL) {
        for (let k = 0; k < 6; k++) {
          const a = k * 1.2566, r = k < 5 ? 0.34 : 0, up = k < 5 ? 0 : 0.2;
          g.add(BALL, Math.sin(a) * r, h + 0.13 + up, Math.cos(a) * r, 0.42, 0.34 * flat, 0.42, mix(hex('#e5b56c'), DOUGH, raw));
          if (!raw) g.add(CONE, Math.sin(a) * r, h + 0.32 + up, Math.cos(a) * r, 0.18, 0.09, 0.18, WHITE);
        }
        h += 0.44;
        return;
      }
      const H = 0.44 * flat;
      prism(g, t.s, h, w, H, mix(SPONGE, DOUGH, raw));
      if (t.c >= 0) {
        prism(g, t.s, h + H * 0.3, w * 1.06, H * 0.76, CREAMS[t.c]);
        const kiss = pale(CREAMS[t.c], t.c === 2 ? 0.8 : 0.45), n = t.s === FLOWER ? 6 : 8;
        for (let k = 0; k < n; k++) {
          const a = (k / n) * 2 * PI, sx = Math.sin(a), cz = Math.cos(a);
          let r = 0.4;
          if (t.s === SQUARE) r = 0.37 / Math.max(Math.abs(sx), Math.abs(cz));
          if (t.s === HEART) r = k % 7 < 2 ? 0.31 : k === 4 ? 0.14 : k === 3 || k === 5 ? 0.42 : 0.39;
          g.add(CONE, sx * r * w, h + H * 1.06 + 0.055, cz * r * w, 0.15, 0.13, 0.15, kiss);
        }
        h += 0.03;
      }
      h += H;
    });
    if (c.top >= 0) topping(g, c.top, h);
  });
}

export function drawCup(g: Stage, x: number, y: number, z: number, s = 1) {
  g.add(TUBE, x, y + 0.03 * s, z, 0.6 * s, 0.05 * s, 0.6 * s, PLATE);
  g.add(TUBE, x, y + 0.24 * s, z, 0.34 * s, 0.38 * s, 0.34 * s, hex('#ffffff'));
  g.add(TUBE, x, y + 0.43 * s, z, 0.28 * s, 0.03 * s, 0.28 * s, hex('#a3461a'));
}


const box = (g: Stage, x: number, z: number, w: number, h: number, d: number, c: Vec3, trim: Vec3) => {
  g.add(BOX, x, h / 2, z, w, h, d, c);
  g.add(BOX, x, h + 0.04, z, w + 0.12, 0.1, d + 0.12, trim);
};
const bar = (g: Stage, x: number, y: number, z: number, w: number, k: number, c: Vec3, h = 0.13) => {
  g.add(BOX, x, y, z, w + 0.08, h + 0.08, 0.06, DARK);
  if (k > 0) g.add(BOX, x - (w * (1 - k)) / 2, y, z + 0.04, w * k, h, 0.06, c, 0.9);
};
export { bar as drawBar };

/** The dial over an oven: it fills up while the cake bakes and turns green when it is done. */
function dial(g: Stage, x: number, y: number, z: number, lean: number, k: number, done: boolean) {
  const c = done ? hex('#3ee07a') : hex(k < 0.5 ? '#ff7a1e' : '#ffc22e'), n = 20, s = done ? 1 + 0.07 * Math.sin(g.time * 8) : 1;
  g.body(x, y, z, -lean, 0, 0, s, () => {
    for (let i = 0; i < n; i++) {
      const a = ((i + 0.5) / n) * 2 * PI, on = done || i < k * n;
      g.add(BOX, Math.sin(a) * 0.68, Math.cos(a) * 0.68, 0, 0.225, on ? 0.19 : 0.12, 0.07, on ? c : hex('#4a4456'), on ? 0.6 : 0, 0, 0, -a);
    }
  });
}

/** `left`: seconds until the next cake is done */
export function drawOven(g: Stage, shape: number, trays: number[], x: number, z: number, lean: number, left: number, level: number) {
  const one: Cake = { tiers: [{ s: shape, c: -1 }], top: -1 }, ready = trays.filter((t) => t >= 1).length, most = Math.max(-1, ...trays.filter((t) => t < 1)), hot = most >= 0;
  g.add(BOX, x, 0.6, z, 1.42, 1.2, 1.2, [STEEL, hex('#e8705f'), hex('#3f93d8'), hex('#4a4f60'), GOLD][level], level > 2 ? -0.45 : -0.2);
  g.add(BOX, x, 0.55, z + 0.6, 1.12, 0.72, 0.08, hot ? hex('#ff7a1e') : ready ? hex('#1f8f4c') : DARK, hot ? 0.45 + 0.12 * Math.sin(g.time * 9 + x) : ready ? 0.3 : 0);
  g.add(BOX, x, 1.02, z + 0.63, 1.0, 0.07, 0.1, WHITE);
  if (hot) g.glow(x, 0.6, z + 0.8, 1.2, hex('#ff7a1e'), 0.25);
  // Raw dough is pale and flat; in the oven it rises and turns golden
  if (ready) for (let i = 0; i < ready; i++) drawCake(g, one, x + (ready > 1 ? (i - 0.5) * 0.6 : 0), 1.24 + Math.abs(Math.sin(g.time * 5 + i)) * 0.16, z, ready > 1 ? 0.72 : 0.96);
  else drawCake(g, one, x, 1.2, z, hot ? 0.8 + most * 0.12 : 0.74, 0, hot ? 1 - most : 1);
  if (hot || ready) dial(g, x, 1.62, z - 0.05, lean, most, !hot);
  if (hot) g.say(String(Math.max(1, Math.ceil(left))), x, 0.55, z + 0.68, 0.7, '#fff');
  else if (ready) g.say('✓', x, 0.55, z + 0.68, 0.7, '#d9ffe6');
  // Steam
  if (hot || ready) for (let i = 0; i < 3; i++) {
    const t = (g.time * 0.6 + i / 3 + x) % 1;
    g.add(BALL, x + Math.sin(t * 6 + i * 2) * 0.14 + (i - 1) * 0.2, 1.9 + t * 0.9, z - 0.3, 0.2 * Math.sin(PI * t), 0.2 * Math.sin(PI * t), 0.1, WHITE, 0.2);
  }
}

export function drawPot(g: Stage, cream: number, x: number, z: number, trim: Vec3) {
  const c = CREAMS[cream];
  box(g, x, z, 1.36, 0.8, 1.16, WHITE, trim);
  g.add(TUBE, x, 1.05, z, 1.06, 0.46, 1.06, STEEL, -0.4);
  g.add(BALL, x, 1.28, z, 0.98, 0.5, 0.98, c);
  g.add(CONE, x + 0.06, 1.62, z, 0.5, 0.44, 0.5, c);
  g.add(TUBE, x + 0.34, 1.62, z - 0.1, 0.09, 0.95, 0.09, WOOD, 0, 0, 0, -0.45);
}

export function drawJar(g: Stage, top: number, x: number, z: number, trim: Vec3) {
  box(g, x, z, 1.36, 0.8, 1.16, WHITE, trim);
  g.add(TUBE, x, 0.98, z, 1.0, 0.2, 1.0, trim);
  g.body(x, 1.06, z, 0, Math.sin(g.time * 0.9 + x) * 0.35, 0, 1.75, () => topping(g, top, 0));
}

/** A silver tray where a cake can wait. `call` is above 0 when the cook should think of it. */
export function drawShelf(g: Stage, cake: Cake | null, x: number, z: number, trim: Vec3, call = 0) {
  const metal = mix(hex('#dfe7ee'), GOLD, call);
  box(g, x, z, 1.24, 0.82, 1.1, WOOD, trim);
  g.add(TUBE, x, 0.92, z, 1.24, 0.05, 1.08, metal, call ? call * 0.6 : -0.45);
  g.add(TUBE, x, 0.955, z, 1.04, 0.03, 0.88, hex('#aebac6'), call ? call * 0.5 : -0.3);
  for (const k of [-1, 1]) for (const j of [-1, 0, 1]) g.add(BALL, x + k * (0.66 - Math.abs(j) * 0.05), 0.95, z + j * 0.15, 0.09, 0.07, 0.17, metal, call ? call * 0.5 : -0.45);
  if (!cake) g.say('⏸', x, 1.08, z + 0.1, 0.42, '#5b6b7c', 0.75);
  if (cake) drawCake(g, cake, x, 0.96, z, cake.tiers.length > 1 ? 0.82 : 0.95);
}

export function drawKettle(g: Stage, full: number, x: number, z: number, trim: Vec3) {
  box(g, x, z, 1.24, 0.9, 1.1, WHITE, trim);
  g.add(BALL, x - 0.12, 1.3, z, 0.72, 0.66, 0.7, hex('#d8893a'), -0.6);
  g.add(CONE, x - 0.12, 1.7, z, 0.36, 0.26, 0.36, hex('#d8893a'), -0.6);
  g.add(TUBE, x + 0.28, 1.4, z, 0.13, 0.52, 0.13, hex('#d8893a'), -0.6, 0, 0, -0.85);
  if (full >= 1) {
    drawCup(g, x + 0.42, 0.96, z + 0.32, 0.8);
    g.glow(x + 0.42, 1.3, z + 0.4, 0.7, GOLD, 0.15);
  } else bar(g, x, 0.6, z + 0.6, 0.9, full, hex('#ff9d4d'), 0.1);
}

/** A bin with a boxing glove on a spring. `k`: seconds since it hit something */
export function drawBin(g: Stage, x: number, z: number, k = 9) {
  const out = k < 0.12 ? k / 0.12 : Math.max(0, 1 - (k - 0.12) * 1.6), up = out * 1.5 * (1 + 0.12 * Math.sin(k * 40));
  g.add(TUBE, x, 0.48, z, 0.9, 0.96, 0.9, hex('#4d5a6b'));
  for (const k of [-1, 0, 1]) g.add(BOX, x + k * 0.22, 0.5, z + 0.43 - k * k * 0.05, 0.06, 0.62, 0.05, hex('#2f3947'));
  g.body(x - 0.5, 1, z, 0, 0, Math.min(1.9, out * 4), 1, () => {
    g.add(TUBE, 0.5, 0, 0, 1.04, 0.13, 1.04, hex('#2f3947'));
    g.add(BALL, 0.5, 0.08, 0, 0.9, 0.3, 0.9, hex('#3c4757'));
  });
  if (out > 0.02) {
    for (let i = 0; i < 6; i++) g.add(TUBE, x, 1 + (up * i) / 6, z, 0.3, 0.06, 0.3, STEEL, -0.4, 0.25);
    g.add(BALL, x, 1.2 + up, z, 0.72, 0.66, 0.66, RED);
    g.add(BALL, x + 0.32, 1.1 + up, z + 0.1, 0.3, 0.4, 0.3, RED);
    g.add(TUBE, x, 0.9 + up, z, 0.5, 0.16, 0.5, WHITE);
  }
}

/** What an angry guest has at hand, by the numbers in PEOPLE: s slipper, c walking stick, b baton, f fish, p pie, g bag, r the ring of a ghutra, t tomato, w flowers, j syringe, n snowball, k sceptre, d record */
export const ARMS = 'gcgtwpjrstbfpwbnkdcgskctsbrcs';
/** These are thrown, the others need somebody to come close */
export const flies = (arm: string) => 'stpnd'.includes(arm);
export function drawArm(g: Stage, arm: string, c: Vec3) {
  if (arm === 's') {
    g.add(BALL, 0, 0.35, 0, 0.42, 1.05, 0.14, c);
    for (const k of [-1, 1]) g.add(BOX, k * 0.1, 0.5, 0.12, 0.09, 0.42, 0.09, GOLD, 0, 0, 0, k * 0.45);
  } else if (arm === 'f') {
    g.add(BALL, 0, 0.75, 0, 0.42, 1.1, 0.26, hex('#6fb7d6'), -0.5);
    g.add(CONE, 0, 0.12, 0, 0.5, 0.4, 0.12, hex('#4a8fb5'), -0.4);
    for (const k of [-1, 1]) g.add(BALL, 0.03, 1.05, k * 0.11, 0.13, 0.13, 0.06, WHITE);
  } else if (arm === 'p' || arm === 'd') {
    g.add(TUBE, 0, 0.2, 0, 0.85, 0.07, 0.85, arm === 'd' ? DARK : PLATE, arm === 'd' ? -0.4 : 0, PI / 2);
    g.add(BALL, 0, 0.2, 0.1, arm === 'd' ? 0.28 : 0.75, arm === 'd' ? 0.28 : 0.75, arm === 'd' ? 0.1 : 0.4, arm === 'd' ? RED : WHITE);
  } else if (arm === 'g') {
    g.add(BOX, 0, 0.75, 0, 0.75, 0.6, 0.3, c);
    g.add(BOX, 0, 0.88, 0.16, 0.2, 0.12, 0.05, GOLD, -0.5);
    for (const k of [-1, 1]) g.add(TUBE, k * 0.16, 0.25, 0, 0.05, 0.55, 0.05, DARK, 0, 0, 0, k * -0.35);
  } else if (arm === 'r') for (let i = 0; i < 12; i++) g.add(BALL, Math.sin(i * 0.5236) * 0.36, 0.45 + Math.cos(i * 0.5236) * 0.42, 0, 0.22, 0.22, 0.13, DARK);
  else if (arm === 't' || arm === 'n') {
    g.add(BALL, 0, 0.2, 0, 0.48, 0.44, 0.48, arm === 'n' ? WHITE : RED);
    if (arm === 't') g.add(CONE, 0, 0.44, 0, 0.3, 0.1, 0.3, LEAF);
  } else if (arm === 'w') {
    g.add(CONE, 0, 0.35, 0, 0.6, 0.8, 0.6, LEAF, 0, PI);
    for (let i = 0; i < 7; i++) g.add(BALL, Math.sin(i * 2.4) * 0.22, 0.8 + (i % 2) * 0.12, Math.cos(i * 2.4) * 0.22, 0.28, 0.28, 0.28, i % 3 ? RED : WHITE);
  } else if (arm === 'j') {
    g.add(TUBE, 0, 0.6, 0, 0.26, 0.85, 0.26, hex('#d8f2ff'), 0.2);
    g.add(TUBE, 0, 0.45, 0, 0.2, 0.5, 0.2, hex('#7dffb0'), 0.3);
    g.add(TUBE, 0, 1.25, 0, 0.04, 0.5, 0.04, STEEL);
  } else {
    const long = arm === 'b' ? 0.95 : 1.35;
    g.add(TUBE, 0, long / 2, 0, arm === 'b' ? 0.17 : 0.11, long, arm === 'b' ? 0.17 : 0.11, arm === 'b' ? DARK : arm === 'k' ? GOLD : WOOD);
    if (arm === 'k') g.add(BALL, 0, long, 0, 0.36, 0.36, 0.36, RED, -0.3);
    if (arm === 'c') for (let i = 0; i < 5; i++) g.add(BALL, 0.13 - Math.cos(i * 0.75) * 0.13, long + Math.sin(i * 0.75) * 0.13, 0, 0.12, 0.12, 0.12, WOOD);
  }
}

/** Where the door is, in the wall of glass */
export const doorAt = (tall: boolean) => (tall ? -3.55 : -7.5);
/** Along a line of points: where it is after the part `k` of the way, and which way it looks */
export function along(p: number[][], k: number): [number, number, number] {
  const long = p.slice(1).map((q, i) => Math.hypot(q[0] - p[i][0], q[1] - p[i][1]));
  let d = Math.max(0, Math.min(0.9999, k)) * long.reduce((a, b) => a + b, 0), i = 0;
  while (d > long[i]) d -= long[i++];
  const [a, b] = [p[i], p[i + 1]], f = d / (long[i] || 1);
  return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, Math.atan2(b[0] - a[0], b[1] - a[1])];
}
/** One of three candles on the counter */
export const flameAt = (i: number, wide: number) => (i - 1) * wide * 0.62;
export function drawFlame(g: Stage, x: number, z: number, lit: boolean) {
  const f = 0.9 + 0.1 * Math.sin(g.time * 17 + x);
  g.add(TUBE, x, 1.13, z, 0.5, 0.07, 0.5, GOLD, -0.4);
  g.add(TUBE, x, 1.45, z, 0.24, 0.62, 0.24, hex('#fff3d6'), 0.12);
  if (lit) {
    g.add(BALL, x, 1.92, z, 0.17, 0.36 * f, 0.17, GOLD, 1);
    g.glow(x, 1.95, z + 0.1, 3 * f, hex('#ff9a3c'), 0.26);
  } else g.glow(x, 1.7, z + 0.1, 1.5 + 0.5 * Math.sin(g.time * 7), hex('#9fd0ff'), 0.3);
}
/** What remains of a cake that fell on something */
export function drawMess(g: Stage, x: number, y: number, z: number, wide: number) {
  for (let i = 0; i < 7; i++) g.add(BALL, x + Math.sin(i * 2.4) * wide * 0.32, y, z + Math.cos(i * 2.4) * wide * 0.22, wide * (0.5 - i * 0.04), 0.16, wide * 0.4, i % 3 ? CREAMS[0] : SPONGE);
  g.add(BALL, x, y + 0.14, z, 0.26, 0.26, 0.26, RED);
}

/** Every day looks different: colours, floor and walls change a little within a place. */
export function styleOf(day: number) {
  const p = PLACES[placeOf(day)], d = (day - 1) % 10, c = DRESS[(day * 3) % 8];
  return { ...p, trim: d ? mix(p.trim, c, 0.7) : p.trim, wall: d ? mix(p.wall, CLOTH[(day * 2) % 7], p.dark ? 0.1 : 0.35) : p.wall, floor: [pale(p.floor[0], p.dark ? 0.12 : 0.3), mix(p.floor[0], d ? c : p.floor[1], 0.09)] as [Vec3, Vec3] };
}

/** Where a cat is on its walk through the shop */
export function catAt(t: number, i: number, tall: boolean, W: number) {
  const p = (t / (23 + i * 5) + i * 0.31) % 1, X = W * 0.78, side = p < 0.5 ? 1 : -1, k = Math.min(1, (p % 0.5) / 0.38);
  return { x: side * X * (2 * k - 1), z: (tall ? -0.75 : 0.35) - i * (tall ? 0.18 : 0.5), sit: k >= 1, turn: k >= 1 ? 0 : (side * PI) / 2 };
}

/** What drives by: 0 car, 1 boat, 2 school bus, 3 little train */
export function ride(g: Stage, kind: number, x: number, z: number, dir: number, c: Vec3, dark?: boolean) {
  if (Math.abs(x) > 14) return;
  const y = kind === 1 ? Math.sin(g.time * 2 + x) * 0.07 : 0;
  g.body(x, y, z, 0, dir > 0 ? 0 : PI, 0, 1, () => {
    if (kind === 1) {
      g.add(BOX, 0, 0.25, 0, 1.7, 0.4, 0.75, c);
      g.add(TUBE, 0, 1, 0, 0.07, 1.4, 0.07, WOOD);
      g.add(CONE, 0.35, 1.1, 0, 0.9, 1.2, 0.08, WHITE);
      return;
    }
    for (let i = 0; i < (kind === 3 ? 3 : 1); i++) {
      const o = -i * 1.75, long = kind === 2 ? 3.4 : kind === 3 ? 1.5 : 2, col = kind === 2 ? GOLD : kind === 3 ? DRESS[(i * 3 + 2) % 8] : c;
      g.add(BOX, o, kind === 2 ? 0.75 : 0.5, 0, long, kind === 2 ? 1 : 0.55, 0.95, col);
      if (kind === 3) g.add(BALL, o, 0.98, 0, 0.42, 0.44, 0.42, hex('#e0a878'));
      else g.add(BOX, o - 0.1, kind === 2 ? 1.05 : 0.95, 0, long * (kind === 2 ? 0.85 : 0.52), kind === 2 ? 0.36 : 0.42, kind === 2 ? 1.02 : 0.82, hex('#bfe6ff'), 0.1);
      for (const k of [-1, 1]) for (const j of [-1, 1]) g.add(TUBE, o + k * long * 0.32, 0.22, j * 0.45, 0.42, 0.12, 0.42, DARK, 0, PI / 2);
      if (!i) for (const j of [-1, 1]) g.add(BALL, long / 2, 0.52, j * 0.3, 0.14, 0.17, 0.17, GOLD, dark ? 1 : 0.3);
    }
  });
  if (dark && kind !== 1) g.glow(x + dir * 1.3, 0.5, z, 1.3, GOLD, 0.4);
}

const GROUND = [['#cbbfa8', '#9aa6b8', 0], ['#f3e0b0', '#2a93cc', 1], ['#d6ccb4', '#9aa6b8', 2], ['#7fc46c', '#c9b48e', 0], ['#6b5a8a', '#2c2a4a', 0], ['#f4f8fc', '#a9b8c8', 0], ['#f0cf9f', '#8f6fd0', 3], ['#3d4676', '#1b2140', 0]] as const;
/** The street behind the windows: who walks and drives by, a lamp, a tree and a bin where somebody lives */
function drawStreet(g: Stage, n: number, w: number, wall: number, p: { dark?: true }) {
  const [walk, road, kind] = GROUND[n], t = g.time, L = w * 2 + 8;
  for (const i of [0, 1]) {
    // Every time round it is somebody else
    const at = (t * (2.6 - i * 0.7)) / L + i * 0.55, dir = i ? -1 : 1, c = DRESS[(Math.floor(at) * 3 + i * 2) % 8];
    ride(g, i && kind === 2 ? 0 : kind, dir * ((at % 1) - 0.5) * L, wall - 2.7 - i * 1.5, dir, c, p.dark);
    const go = (t * (1.25 + i * 0.2)) / L + i * 0.45, id = Math.floor(go) * 5 + i * 3;
    drawPerson(g, (id * 7 + n) % PEOPLE.length, id, -dir * ((go % 1) - 0.5) * L, 0, wall - 0.85 - i * 0.55, (-dir * PI) / 2, t * 9 + i);
  }
  // Houses on the other side
  if (kind !== 1) for (let i = -4; i < 5; i++) {
    const h = 3.6 + ((i * i * 7 + n) % 4), c = CLOTH[(i + 11) % 7];
    g.add(BOX, i * 5.2, h / 2, wall - 9, 4.6, h, 1.5, p.dark ? mix(c, DARK, 0.65) : c);
    for (const k of [-1, 1]) g.add(BOX, i * 5.2 + k, h * 0.62, wall - 8.2, 0.9, 1.1, 0.1, p.dark ? GOLD : hex('#8fc4dc'), p.dark ? 0.6 : 0);
    g.add(BOX, i * 5.2, 1.7, wall - 7.9, 3.6, 0.12, 0.9, DRESS[(i + 12) % 8]);
  }
  if (kind !== 1) for (let i = -6; i < 7; i++) g.add(BOX, i * 1.9, 0.02, wall - 3.45, 0.9, 0.04, 0.12, WHITE);
  else for (let i = 0; i < 14; i++) g.add(BOX, -w + ((i * 0.618) % 1) * w * 2 + Math.sin(t + i) * 0.3, 0.03, wall - 2.2 - (i % 5) * 0.75, 0.9, 0.05, 0.08, WHITE, 0.3);
  const bin = w < 14 ? 2.3 : 7.2, lift = Math.max(0, Math.sin(t * 0.7)) ** 6;
  g.add(TUBE, bin, 0.95, wall - 0.6, 0.72, 1.9, 0.72, hex('#4d5a6b'));
  g.add(TUBE, bin, 1.97 + lift * 0.45, wall - 0.6, 0.82, 0.1, 0.82, hex('#2f3947'), 0, 0, 0, lift * 0.3);
  if (lift > 0.2) for (const k of [-1, 1]) g.add(BALL, bin + k * 0.12, 1.9 + lift * 0.3, wall - 0.3, 0.12, 0.15, 0.06, hex('#b8ff5a'), 0.9);
  g.add(TUBE, -1.2, 1.7, wall - 1.8, 0.12, 3.4, 0.12, DARK);
  g.add(BALL, -1.2, 3.4, wall - 1.8, 0.5, 0.5, 0.5, hex('#fff0b8'), p.dark ? 1 : 0.2);
  if (p.dark) g.glow(-1.2, 3.4, wall - 1.8, 1.8, GOLD, 0.4);
  for (const k of [-1, 1]) {
    g.add(TUBE, k * (w - 4), 1, wall - 1.9, 0.25, 2, 0.25, WOOD);
    for (let i = 0; i < 3; i++) g.add(CONE, k * (w - 4), 1.9 + i * 0.6, wall - 1.9, 1.9 - i * 0.45, 1, 1.9 - i * 0.45, n === 5 ? WHITE : n === 1 ? hex('#3fae7a') : LEAF);
  }
  if (n === 5) for (let k = 0; k < 26; k++) g.add(BOX, -w + ((k * 0.618) % 1) * w * 2 + Math.sin(t + k) * 0.2, 6 - ((t * 0.5 + k * 0.37) % 1) * 6, wall - 0.5 - (k % 4) * 0.5, 0.09, 0.09, 0.09, WHITE, 0.6);
  g.add(BOX, 0, -0.1, wall - 1, w * 2, 0.2, 2, hex(walk));
  g.add(BOX, 0, -0.02, wall - 2.05, w * 2, 0.14, 0.14, WHITE);
  g.add(BOX, 0, -0.15, wall - 4.9, w * 2, 0.2, 6, hex(road));
}

/** The presents the player chose, each in its place; the level makes it finer. `gap`: between two guests */
export function drawDecor(g: Stage, d: number[], tall: boolean, back: number, counter: number, seats: number, gap: number, day: number) {
  const t = g.time, tone = (l: number, a: string, b: string) => (l > 2 ? GOLD : hex(l > 1 ? b : a)), wall = back - 0.05;
  const side = (i: number, draw: () => void) => {
    const k = i % 2 ? 1 : -1, row = i >> 1;
    g.body(k * (tall ? 4.32 : 8.6 - row * 1.6), 0, tall ? 2.05 + row * 2.5 : 0.35, 0, 0, 0, tall ? 0.66 : 1, draw);
  };
  const table = (x: number) => (x - (seats % 2 ? 0.5 : 0)) * gap;
  if (d[0]) side(0, () => {
    g.add(TUBE, 0, 0.3, 0, 0.75, 0.6, 0.75, tone(d[0], '#c9653a', '#3d8bff'));
    for (let i = 0; i < 4 + d[0] * 2; i++) g.add(CONE, Math.sin(i * 2.4) * 0.26, 1.05 + (i % 3) * 0.2, Math.cos(i * 2.4) * 0.26, 0.26, 1.1, 0.12, i % 2 ? LEAF : hex('#6fc04f'), 0, Math.cos(i * 2.4) * 0.5, 0, -Math.sin(i * 2.4) * 0.5 + Math.sin(t + i) * 0.04);
  });
  if (d[4]) side(1, () => {
    g.add(BOX, 0, 0.35, 0, 1.25, 0.7, 0.8, tone(d[4], '#8a5a3c', '#e8e2d6'));
    g.add(BOX, 0, 1.05, 0, 1.2, 0.72, 0.7, hex('#4cc3ee'), 0.3);
    for (let i = 0; i <= d[4]; i++) {
      const a = t * (0.7 + i * 0.2) + i * 2;
      g.add(BALL, Math.sin(a) * 0.4, 0.9 + ((i * 0.37) % 1) * 0.35, 0.37, 0.26, 0.15, 0.06, [hex('#ff7a1e'), GOLD, hex('#ff5f9e'), WHITE][i], 0.3);
      g.add(CONE, Math.sin(a) * 0.4 - Math.sign(Math.cos(a)) * 0.15, 0.9 + ((i * 0.37) % 1) * 0.35, 0.37, 0.13, 0.12, 0.05, [hex('#ff7a1e'), GOLD, hex('#ff5f9e'), WHITE][i], 0.3, 0, 0, Math.cos(a) > 0 ? -PI / 2 : PI / 2);
    }
  });
  if (d[5]) side(2, () => {
    g.add(BOX, 0, 0.55, 0, 0.95, 1.1, 0.8, tone(d[5], '#8a4b22', '#7a2f45'));
    g.add(TUBE, 0, 1.14, 0, 0.72, 0.05, 0.72, DARK, -0.4);
    g.add(BOX, Math.sin(t * 4) * 0.2, 1.17, Math.cos(t * 4) * 0.2, 0.12, 0.02, 0.12, RED);
    g.add(CONE, 0.05, 1.8, -0.1, 0.85, 0.95, 0.85, d[5] > 1 ? GOLD : hex('#c98a3a'), -0.5, 2.5);
  });
  if (d[5]) {
    const k = (t * 0.4) % 1;
    g.say('♪', (tall ? -4.1 : -7) + Math.sin(t * 2) * 0.2, 2 + k * 1.3, tall ? 4.6 : 0.4, 0.5, '#fff3b0', 1 - k);
  }
  if (d[8]) side(3, () => {
    g.add(TUBE, 0, 0.05, 0, 0.7, 0.1, 0.7, DARK);
    g.add(TUBE, 0, 1.1, 0, 0.09, 2.2, 0.09, tone(d[8], '#8a5a3c', '#c9d2dc'));
    g.add(CONE, 0, 2.3, 0, 0.95, 0.7, 0.95, d[8] > 1 ? hex('#ffb3c9') : hex('#ffe9b0'), 0.5);
  });
  if (d[9]) side(4, () => {
    g.add(TUBE, 0, 0.45, 0, 1.1, 0.9, 1.1, tone(d[9], '#e8b7d4', '#b9d9ff'));
    for (let i = 0; i <= d[9]; i++) {
      g.add(TUBE, 0, 1.06 + i * 0.36, 0, 0.95 - i * 0.2, 0.32, 0.95 - i * 0.2, CREAMS[(i * 2 + day) % 5]);
      g.add(TUBE, 0, 1.23 + i * 0.36, 0, 0.99 - i * 0.2, 0.05, 0.99 - i * 0.2, WHITE);
    }
    g.add(BALL, 0, 1.36 + d[9] * 0.36, 0, 0.2, 0.2, 0.2, RED);
  });
  if (d[2]) {
    const wide = tall ? 5.6 : 8, deep = tall ? 1.15 : 2, z = tall ? -0.85 : 0.1;
    g.add(BOX, 0, 0, z, wide, 0.04, deep, tone(d[2], '#b3202e', '#2b4fa8'));
    g.add(BOX, 0, 0.01, z, wide - 0.35, 0.04, deep - 0.3, hex('#f3e2b3'));
    g.add(BOX, 0, 0.02, z, wide - 0.6, 0.04, deep - 0.5, tone(d[2] - 1, '#b3202e', '#2b4fa8'));
    for (let i = -2; i < 3; i++) g.add(BOX, i * (wide / 6), 0.03, z, 0.4, 0.04, 0.4, hex('#f3e2b3'), 0, 0, PI / 4);
  }
  const top = 1.1;
  if (d[1]) {
    const x = table(0);
    g.add(TUBE, x, top + 0.18, counter, 0.26, 0.36, 0.26, tone(d[1], '#8fd8ff', '#d9507a'));
    for (let i = 0; i < 2 + d[1] * 2; i++) g.add(BALL, x + Math.sin(i * 2.4) * 0.17, top + 0.5 + (i % 3) * 0.1, counter + Math.cos(i * 2.4) * 0.15, 0.2, 0.18, 0.2, [hex('#ff5f9e'), GOLD, WHITE, hex('#ff7a1e')][i % 4]);
  }
  if (d[3]) {
    const x = table(1);
    g.add(TUBE, x, top + 0.24, counter, 0.42, 0.46, 0.42, hex('#d8f2ff'), 0.1);
    for (let i = 0; i < 5 + d[3] * 2; i++) g.add(BOX, x + Math.sin(i * 2.4) * 0.17, top + 0.08 + (i % 4) * 0.1, counter + 0.1 + Math.cos(i * 2.4) * 0.1, 0.11, 0.11, 0.11, DRESS[i % 8], 0.15, i, i);
    g.add(TUBE, x, top + 0.5, counter, 0.46, 0.08, 0.46, tone(d[3], '#e23c3c', '#8a4fc0'));
  }
  if (d[11]) {
    const x = table(-1);
    g.add(BOX, x, top + 0.17, counter, 0.62, 0.34, 0.5, tone(d[11], '#4d5a6b', '#b3202e'));
    g.add(BOX, x, top + 0.46, counter - 0.1, 0.44, 0.24, 0.12, DARK);
    g.add(BOX, x, top + 0.46, counter - 0.03, 0.36, 0.15, 0.03, hex('#7dffb0'), 0.7);
    for (let i = 0; i < 6; i++) g.add(BOX, x - 0.16 + (i % 3) * 0.16, top + 0.36, counter + 0.05 + (i >> 1) * 0.06, 0.1, 0.05, 0.05, WHITE);
  }
  if (d[6]) {
    // It really tells the time
    const x = tall ? doorAt(tall) : -9.75, y = tall ? 5.6 : 3.7, now = new Date(), m = (now.getMinutes() / 30) * PI, h = (now.getHours() / 6) * PI + m / 12;
    g.add(TUBE, x, y, wall + 0.12, 1.05, 0.14, 1.05, tone(d[6], '#8a4b22', '#2b4fa8'), 0, PI / 2);
    g.add(TUBE, x, y, wall + 0.2, 0.86, 0.06, 0.86, WHITE, 0.1, PI / 2);
    g.add(BOX, x + Math.sin(h) * 0.11, y + Math.cos(h) * 0.11, wall + 0.26, 0.07, 0.26, 0.03, DARK, 0, 0, 0, -h);
    g.add(BOX, x + Math.sin(m) * 0.16, y + Math.cos(m) * 0.16, wall + 0.28, 0.05, 0.36, 0.03, RED, 0, 0, 0, -m);
  }
  if (d[7]) {
    const x = tall ? 3.85 : 3.35;
    g.add(BOX, x, 3.7, wall + 0.12, 1.15, 1.4, 0.12, tone(d[7], '#8a4b22', '#c9d2dc'));
    g.add(BOX, x, 3.7, wall + 0.19, 0.95, 1.2, 0.05, hex('#8fd8ff'));
    g.add(BOX, x, 3.32, wall + 0.22, 0.95, 0.45, 0.04, LEAF);
    g.add(BALL, x + 0.22, 4.02, wall + 0.24, 0.26, 0.26, 0.05, GOLD, 0.3);
    g.add(CONE, x - 0.14, 3.68, wall + 0.24, 0.6, 0.55, 0.04, hex('#8d7fae'));
  }
}

/** Floor, a front of glass with a door, counter and what makes every place its own. `size`: how big the shop has grown, `door`: how far it is open */
export function drawRoom(g: Stage, day: number, W: number, back: number, front: number, counter: number, wide: number, tv: number, size: number, door: number, picture: boolean) {
  const n = placeOf(day), p = styleOf(day), t = g.time, w = W + 8, wall = back - 0.2, pc = W > 6, tile = 2.6, D = doorAt(!pc), H = pc ? 5.2 : 6.7;
  // Large quiet tiles, and a star of the old town houses in the middle
  for (let i = -5; i <= 5; i++) for (let j = 0; j * tile < front - back + 2; j++) if ((i + j) % 2) g.add(BOX, i * tile, -0.05, back + (j + 0.5) * tile, tile, 0.06, tile, p.floor[1]);
  [p.trim, p.floor[0], mix(p.trim, p.floor[0], 0.5)].forEach((c, i) => {
    for (const r of [0, PI / 4]) g.add(BOX, 0, -0.03 + i * 0.012, pc ? 0.1 : -0.75, (pc ? 2.5 : 1.7) - i * 0.5, 0.04, (pc ? 2.5 : 1.7) - i * 0.5, mix(c, p.floor[0], 0.35), 0, 0, r);
  });
  g.add(BOX, 0, 0, counter + 0.75, w * 2, 0.03, 0.12, p.trim);
  // The front: glass from the knee to the ceiling, so the whole street is part of the shop
  const L = pc ? -8.7 : -4.55, R = pc ? 8.7 : 2.95, rail = (a: number, b: number, y: number, h: number, c: Vec3, d = 0.24) => g.add(BOX, (a + b) / 2, y, wall, b - a, h, d, c);
  for (const [a, b] of [[-w, L], [R, w], ...(picture && pc ? [[2.55, 4.15]] : [])]) {
    rail(a, b, H / 2, H, p.wall, 0.3);
    rail(a, b, 0.4, 0.8, p.trim, 0.36);
  }
  rail(L, D - 0.8, 0.3, 0.6, p.trim);
  rail(D + 0.8, R, 0.3, 0.6, p.trim);
  rail(L, R, H - 0.1, 0.2, WHITE);
  if (!pc) rail(L, D + 0.8, 5.35, 2.7, p.wall);
  const many1 = pc ? 5 : 2;
  for (let i = 0; i <= many1; i++) {
    const a = D + 0.8 + ((R - D - 0.8) * i) / many1;
    g.add(BOX, a, H / 2, wall, 0.14, H, 0.24, WHITE);
    // Light on the glass
    if (i < many1) for (const k of [0, 1]) g.add(BOX, a + 1.05 + k * 0.3, H - 1.6 - k * 0.2, wall, 0.07 - k * 0.03, 1.5 - k * 0.5, 0.02, hex('#eaf6ff'), 0.35, 0, 0, -0.5);
  }
  g.add(BOX, D - 0.8, H / 2, wall, 0.14, H, 0.24, WHITE);
  rail(D - 0.8, D + 0.8, 3.95, 0.14, WHITE);
  g.body(D - 0.72, 0, wall, 0, -door * 1.35, 0, 1, () => {
    for (const x of [0.07, 1.37]) g.add(BOX, x, 1.95, 0, 0.15, 3.8, 0.12, p.trim);
    for (const y of [0.25, 3.78]) g.add(BOX, 0.72, y, 0, 1.4, y < 1 ? 0.5 : 0.15, 0.12, p.trim);
    g.add(BALL, 1.33, 1.75, 0.13, 0.17, 0.17, 0.17, GOLD, -0.6);
    g.body(0.72, 2.75, 0.08, 0, 0, Math.sin(t * 9) * 0.25 * door, 1, () => {
      g.add(BOX, 0, 0, 0, 0.72, 0.42, 0.05, WHITE, 0.1);
      g.add(BALL, 0, 0, 0.03, 0.26, 0.26, 0.05, hex('#ff5f9e'), 0.2);
    });
  });
  g.add(BALL, D + 0.5, 4.2, wall + 0.25, 0.26, 0.28, 0.26, GOLD, -0.5, 0, 0, Math.sin(t * 24) * 0.7 * door);
  g.add(BOX, D, 0, wall + 1, 1.7, 0.05, 0.95, p.trim);
  g.add(BOX, D, 0.02, wall + 1, 1.4, 0.05, 0.65, GOLD);
  // Flags, lanterns, balloons or flowers along the wall
  const many = Math.round(w * 1.1);
  for (let i = 0; i <= many; i++) {
    const x = -w + (i * 2 * w) / many, sag = H + 0.6 - 0.3 * Math.abs(Math.sin(i * 0.8)), c = [p.trim, GOLD, hex('#ff86b3'), hex('#43b5ff')][i % 4];
    if (n === 4) {
      if (i % 2) continue;
      g.add(TUBE, x, sag - 0.3, wall + 0.7, 0.4, 0.55, 0.4, GOLD, 0.65);
      g.add(CONE, x, sag + 0.12, wall + 0.7, 0.55, 0.34, 0.55, hex('#b0621a'));
      g.glow(x, sag - 0.3, wall + 0.8, 1.1, GOLD, 0.3 + 0.1 * Math.sin(t * 3 + i));
    } else if (n === 2) g.add(BALL, x, sag - 0.1 + Math.sin(t * 1.3 + i) * 0.14, wall + 0.6, 0.56, 0.68, 0.56, c, 0.08);
    else if (n === 3) g.add(BALL, x, sag, wall + 0.5, 0.5, 0.46, 0.4, i % 2 ? hex('#ffffff') : hex('#ff9ac0'));
    else g.add(CONE, x, sag, wall + 0.4, 0.62, 0.6, 0.06, c, p.dark ? 0.5 : 0.05, PI);
  }
  if (tv) {
    const s = 0.8 + tv * 0.12, x = pc ? 9.75 : 3.85, k = Math.floor(t * 1.5) % 4;
    g.add(BOX, x, pc ? 3.7 : 5.5, wall + 0.55, 1.65 * s, 1.35 * s, 0.2, DARK);
    g.add(BOX, x, pc ? 3.7 : 5.5, wall + 0.68, 1.5 * s, 1.15 * s, 0.06, [hex('#43b5ff'), hex('#57d36a'), hex('#ff86b3'), GOLD][k], 0.7);
    g.add(BALL, x + Math.sin(t * 2) * 0.5, (pc ? 3.55 : 5.35) + Math.abs(Math.sin(t * 4)) * 0.2, wall + 0.75, 0.32, 0.32, 0.1, hex('#ffffff'), 0.8);
  }
  g.add(BOX, 0, 0.5, counter, wide * 2, 1, 0.9, WHITE);
  for (let i = 0; i < wide * 2 - 0.5; i++) if (i % 2) g.add(BOX, -wide + i + 0.5, 0.45, counter + 0.44, 1, 0.8, 0.06, p.trim);
  g.add(BOX, 0, 1.03, counter, wide * 2 + 0.2, 0.12, 1.15, size > 1 ? hex('#e8e2d6') : WOOD);
  // The biggest come at the very end
  g.add(BOX, 0, H + 1.3, wall, w * 2, 2.65, 0.3, p.wall);
  g.add(BOX, 0, -0.3, (back + front) / 2 + 1, w * 2, 0.5, front - back + 3, p.floor[0]);
  drawStreet(g, n, w, wall, p);
}
