import { BALL, BOX, CONE, TUBE, hex, type Stage, type Vec3 } from './stage';
import { CANDLE, CHERRY, COUPLE, DAISY, FLOWER, HEART, KUNAFA, MAAMOUL, MOON, NUTS, SQUARE, STAR, type Cake } from './bakery';

/** Everything in the cake shop is put together from boxes, balls, cones and tubes. */
const PI = Math.PI, WHITE = hex('#fffaf2'), DARK = hex('#2a2230'), GOLD = hex('#ffc22e'), SPONGE = hex('#d9a05b'), RED = hex('#e3263b'), LEAF = hex('#4f9a3d'), STEEL = hex('#c9d2dc'), WOOD = hex('#a9673c'), PLATE = hex('#f4f1ea');
export const CREAMS = [hex('#ff86b3'), hex('#6b3a22'), hex('#fff3d6'), hex('#9ccc5a'), hex('#7a6cf0')];
const pale = (c: Vec3, k = 0.5) => c.map((v) => v + (1 - v) * k) as Vec3;

interface Place { ar: string; en: string; wall: Vec3; trim: Vec3; floor: [Vec3, Vec3]; glass: Vec3; dark?: true }
const place = (ar: string, en: string, wall: string, trim: string, a: string, b: string, glass: string, dark?: true): Place => ({ ar, en, wall: hex(wall), trim: hex(trim), floor: [hex(a), hex(b)], glass: hex(glass), dark });
export const PLACES: Place[] = [
  place('محل الحارة', 'Our street', '#f3dcb8', '#2f8f83', '#ecd9b8', '#d3a273', '#9fd8f0'),
  place('كورنيش البحر', 'By the sea', '#bfe6f2', '#ff7f6b', '#f1e2bf', '#8fd0d6', '#49b6e6'),
  place('عيد ميلاد بالمدرسة', 'School birthday', '#ffe08a', '#e2574c', '#f4f0e0', '#9fd3a6', '#a8e0ff'),
  place('صالة العرس', 'Wedding hall', '#f7d9e6', '#d9a441', '#efdbe2', '#d9a3bb', '#fff0c8'),
  place('ليالي العيد', 'Eid nights', '#3b2f6b', '#ffc94d', '#7a5fae', '#5a4590', '#1b1c4a', true),
  place('ليلة تلج', 'Snowy night', '#8fa9c8', '#b23a48', '#e9f1f7', '#a9c2d6', '#27406e', true),
  place('مدينة الملاهي', 'Fun park', '#ffc2a1', '#7a4cf0', '#ffe9b0', '#ff9d9d', '#8fd8ff'),
  place('مدينة الليل', 'Night city', '#232c56', '#ff4fb8', '#3b478a', '#283267', '#0d1230', true),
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

export function drawCake(g: Stage, c: Cake, x: number, y: number, z: number, size: number, turn = 0) {
  g.body(x, y, z, 0, turn, 0, size, () => {
    g.add(TUBE, 0, 0.03, 0, 1.24, 0.06, 1.24, PLATE);
    let h = 0.06;
    c.tiers.forEach((t, i) => {
      const w = 1 - i * 0.26;
      if (t.s === KUNAFA) {
        g.add(TUBE, 0, h + 0.1, 0, 1.08, 0.2, 1.08, hex('#f08a24'));
        for (const k of [-1, 0, 1]) for (const r of [0, PI / 2]) g.add(BOX, r ? 0 : k * 0.27, h + 0.2, r ? k * 0.27 : 0, 0.035, 0.03, k ? 0.86 : 1.04, hex('#c65f12'), 0, 0, r);
        h += 0.21;
        return;
      }
      if (t.s === MAAMOUL) {
        for (let k = 0; k < 6; k++) {
          const a = k * 1.2566, r = k < 5 ? 0.34 : 0, up = k < 5 ? 0 : 0.2;
          g.add(BALL, Math.sin(a) * r, h + 0.13 + up, Math.cos(a) * r, 0.42, 0.34, 0.42, hex('#ecc98c'));
          g.add(CONE, Math.sin(a) * r, h + 0.32 + up, Math.cos(a) * r, 0.18, 0.09, 0.18, WHITE);
        }
        h += 0.44;
        return;
      }
      const H = 0.44;
      prism(g, t.s, h, w, H, SPONGE);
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

/** `who` as in PEOPLE, -1 and -2 are the cooks. `step` moves the legs, `up` lifts the arms. */
export function drawPerson(g: Stage, who: number, id: number, x: number, y: number, z: number, turn: number, step: number, up: number, angry = 0) {
  const kid = who === 3, bride = who === 4, cook = who < 0, grandpa = who === 1, hurry = who === 2, critic = who === 5;
  const skin = [hex('#f0c39b'), hex('#dca577'), hex('#c98c5e')][id % 3].map((v, i) => v + ((i ? 0.12 : 0.95) - v) * angry * 0.75) as Vec3;
  const dress = cook ? hex('#ffffff') : bride ? hex('#ffffff') : hurry ? hex('#2d3a5e') : critic ? hex('#5a2438') : grandpa ? hex('#7a6a52') : kid ? [hex('#ff8a1e'), hex('#33b06a'), hex('#3d8bff')][id % 3] : [hex('#8a4fc0'), hex('#1f9a8f'), hex('#d9507a'), hex('#c98a1c')][id % 4];
  const cloth = cook ? (who === -1 ? hex('#ff5f9e') : hex('#2f8cff')) : [hex('#e8b7d4'), hex('#f3e2b3'), hex('#b9d9ff'), hex('#ffd9c2')][id % 4], hair = [hex('#3a2418'), hex('#171219'), hex('#6d4022')][id % 3];
  const hop = Math.abs(Math.sin(step)) * 0.09;
  g.body(x, y + hop, z, 0, turn, Math.sin(step) * 0.05, kid ? 0.76 : 1, () => {
    if (bride) g.add(CONE, 0, 0.72, 0, 1.5, 1.5, 1.4, dress);
    else for (const k of [-1, 1]) {
      const s = Math.sin(step) * k * 0.16;
      g.add(TUBE, k * 0.17, 0.32, s, 0.24, 0.64, 0.24, cook ? hex('#3a4256') : hurry ? hex('#222c49') : hex('#4b4458'));
      g.add(BALL, k * 0.17, 0.06, s + 0.08, 0.28, 0.17, 0.42, DARK);
    }
    g.add(TUBE, 0, 0.98, 0, 0.74, 0.72, 0.54, dress);
    g.add(BALL, 0, 1.32, 0, 0.76, 0.4, 0.56, dress);
    if (cook) {
      g.add(BOX, 0, 0.86, 0.26, 0.56, 0.84, 0.1, cloth);
      g.add(TUBE, 0, 1.44, 0.02, 0.42, 0.12, 0.42, cloth);
    }
    if (hurry) {
      g.add(BOX, 0, 1.12, 0.27, 0.22, 0.5, 0.05, hex('#ffffff'));
      g.add(BOX, 0, 1.08, 0.3, 0.09, 0.46, 0.04, RED);
      g.add(BOX, 0.56, 0.62, 0.1, 0.12, 0.38, 0.54, WOOD);
    }
    for (const k of [-1, 1]) {
      const raise = up * 1.25 + (up ? 0 : Math.sin(step) * k * 0.4);
      g.add(TUBE, k * 0.42, 1.24 - 0.26 * Math.cos(raise), 0.26 * Math.sin(raise), 0.17, 0.56, 0.17, dress, 0, -raise);
      g.add(BALL, k * 0.42, 1.24 - 0.56 * Math.cos(raise), 0.56 * Math.sin(raise), 0.2, 0.2, 0.2, skin);
    }
    g.add(BALL, 0, 1.8, 0, 0.7, 0.74, 0.68, skin);
    for (const k of [-1, 1]) {
      g.add(BALL, k * 0.14, 1.85, 0.31, 0.1, angry > 0.5 ? 0.07 : 0.13, 0.07, DARK);
      if (angry > 0.4) g.add(BOX, k * 0.14, 1.96, 0.32, 0.17, 0.035, 0.05, DARK, 0, 0, 0, k * 0.45);
    }
    g.add(BALL, 0, 1.76, 0.34, 0.1, 0.1, 0.1, pale(skin, 0.12));
    g.add(BOX, 0, 1.65, 0.3, angry > 0.4 ? 0.12 : 0.17, 0.035, 0.05, hex('#8a2f2f'));
    if (cook) {
      g.add(TUBE, 0, 2.18, -0.02, 0.62, 0.26, 0.62, hex('#ffffff'));
      g.add(BALL, 0, 2.44, -0.02, 0.86, 0.5, 0.82, hex('#ffffff'));
      g.add(BALL, 0, 1.92, -0.09, 0.74, 0.62, 0.64, hair);
    } else if (grandpa) {
      g.add(BALL, 0, 1.6, 0.14, 0.56, 0.44, 0.44, hex('#f2f0ec'));
      g.add(TUBE, 0, 2.22, 0, 0.5, 0.36, 0.5, hex('#b3202e'));
      g.add(BOX, 0.2, 2.34, 0, 0.36, 0.03, 0.03, DARK, 0, 0, 0, -0.4);
    } else if (kid) {
      g.add(BALL, 0, 1.96, -0.04, 0.76, 0.56, 0.72, cloth);
      g.add(BOX, 0, 2, 0.38, 0.46, 0.05, 0.36, cloth);
    } else if (bride) {
      g.add(BALL, 0, 1.92, -0.1, 0.76, 0.66, 0.66, hair);
      g.add(CONE, 0, 1.62, -0.32, 0.9, 1.5, 0.4, hex('#ffffff'), 0.08);
      for (let i = -2; i < 3; i++) g.add(BALL, i * 0.13, 2.24 - i * i * 0.02, 0.1, 0.14, 0.14, 0.14, i % 2 ? GOLD : hex('#ff9ac0'));
    } else if (critic) {
      g.add(BALL, 0, 1.95, -0.08, 0.74, 0.56, 0.66, hair);
      g.add(BALL, 0.08, 2.18, 0, 0.92, 0.22, 0.84, dress);
      for (const k of [-1, 1]) g.add(BOX, k * 0.1, 1.7, 0.33, 0.2, 0.06, 0.06, hair, 0, 0, 0, -k * 0.3);
    } else if (hurry) g.add(BALL, 0, 1.97, -0.06, 0.75, 0.56, 0.7, hair);
    else {
      g.add(BALL, 0, 1.86, -0.09, 0.86, 0.86, 0.72, cloth);
      g.add(BALL, 0, 1.44, 0.02, 0.68, 0.36, 0.6, cloth);
    }
  });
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

export function drawOven(g: Stage, shape: number, trays: number[], x: number, z: number) {
  const one: Cake = { tiers: [{ s: shape, c: -1 }], top: -1 }, ready = trays.filter((t) => t >= 1).length, hot = trays.some((t) => t >= 0 && t < 1);
  g.add(BOX, x, 0.6, z, 1.42, 1.2, 1.2, STEEL, -0.25);
  g.add(BOX, x, 0.6, z + 0.6, 1.08, 0.6, 0.08, hot ? hex('#ff7a1e') : DARK, hot ? 0.75 + 0.2 * Math.sin(g.time * 9 + x) : 0);
  g.add(BOX, x, 1.0, z + 0.63, 1.0, 0.07, 0.1, WHITE);
  if (hot) g.glow(x, 0.6, z + 0.8, 1.2, hex('#ff7a1e'), 0.3);
  if (ready) for (let i = 0; i < ready; i++) drawCake(g, one, x + (ready > 1 ? (i - 0.5) * 0.66 : 0), 1.24 + Math.abs(Math.sin(g.time * 5 + i)) * 0.16, z, ready > 1 ? 0.76 : 1.05);
  else drawCake(g, one, x, 1.2, z, 0.72);
  trays.forEach((t, i) => t >= 0 && bar(g, x, 0.17 - i * 0.0 + (trays.length > 1 ? i * 0.17 : 0.04), z + 0.68, 1.1, t, t >= 1 ? hex('#4be07a') : GOLD, 0.1));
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

export function drawShelf(g: Stage, cake: Cake | null, x: number, z: number, trim: Vec3) {
  box(g, x, z, 1.24, 0.9, 1.1, WOOD, trim);
  g.add(TUBE, x, 0.98, z, 1, 0.06, 1, PLATE);
  if (cake) drawCake(g, cake, x, 1, z, cake.tiers.length > 1 ? 0.82 : 0.95);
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

export function drawBin(g: Stage, x: number, z: number) {
  g.add(TUBE, x, 0.48, z, 0.9, 0.96, 0.9, hex('#4d5a6b'));
  g.add(TUBE, x, 1.0, z, 1.04, 0.13, 1.04, hex('#2f3947'));
  g.add(BALL, x, 1.08, z, 0.9, 0.3, 0.9, hex('#3c4757'));
  for (const k of [-1, 0, 1]) g.add(BOX, x + k * 0.22, 0.5, z + 0.43 - k * k * 0.05, 0.06, 0.62, 0.05, hex('#2f3947'));
}

/** Floor, wall, counter and what makes every place its own */
export function drawRoom(g: Stage, n: number, W: number, back: number, front: number, counter: number, wide: number, tv: number) {
  const p = PLACES[n], t = g.time, w = W + 8, wall = back - 0.2, tile = 2.2;
  for (let i = -Math.ceil(w / tile); i <= w / tile; i++) for (let j = 0; back + j * tile < front + 2; j++) if ((i + j) % 2) g.add(BOX, i * tile, -0.05, back + (j + 0.5) * tile, tile, 0.06, tile, p.floor[1]);
  g.add(BOX, 0, 0.7, wall + 0.12, w * 2, 1.4, 0.2, p.trim);
  // Windows and what is behind them
  const every = W > 6 ? 5 : 4.4;
  for (let i = -1; i <= 1; i++) {
    const x = i * every;
    g.add(BOX, x, 3.5, wall + 0.14, 3.3, 3, 0.16, WHITE);
    g.add(BOX, x, 3.5, wall + 0.2, 3, 2.7, 0.14, p.glass, p.dark ? 0.12 : 0.5);
    if (n === 5) for (let k = 0; k < 7; k++) g.add(BALL, x - 1.3 + ((k * 0.618) % 1) * 2.6 + Math.sin(t + k) * 0.1, 4.7 - ((t * 0.35 + k * 0.37) % 1) * 2.4, wall + 0.32, 0.13, 0.13, 0.06, hex('#ffffff'), 0.7);
    if (n === 7) for (let k = 0; k < 4; k++) {
      const h = 0.8 + ((k * 7 + i * 3 + 9) % 5) * 0.32;
      g.add(BOX, x - 1.1 + k * 0.72, 2.2 + h / 2, wall + 0.3, 0.6, h, 0.06, hex('#2b3570'));
      for (let j = 0; j < h * 3; j++) g.add(BOX, x - 1.24 + k * 0.72 + (j % 2) * 0.26, 2.35 + j * 0.3, wall + 0.34, 0.13, 0.13, 0.04, (j + k + Math.floor(t * 0.4)) % 3 ? GOLD : p.trim, 0.9);
    }
    if (n === 1) {
      g.add(BOX, x, 2.6, wall + 0.3, 3, 0.9, 0.06, hex('#1c7fc0'));
      for (let k = 0; k < 4; k++) g.add(BOX, x - 1.1 + k * 0.72 + Math.sin(t + k) * 0.12, 2.9 - (k % 2) * 0.3, wall + 0.34, 0.5, 0.06, 0.05, hex('#ffffff'), 0.4);
      if (!i) g.add(BALL, 0.7, 4.1, wall + 0.3, 0.8, 0.8, 0.12, GOLD, 0.9);
    }
    g.add(BOX, x, 3.5, wall + 0.36, 0.1, 2.7, 0.08, WHITE);
  }
  if (n === 6) for (let i = 0; i < 10; i++) {
    const a = i * 0.628 + t * 0.4;
    g.add(BOX, Math.cos(a) * 0.5, 3.5 + Math.sin(a) * 0.5, wall + 0.4, 1.05, 0.05, 0.05, WHITE, 0, 0, 0, a);
    g.add(BALL, Math.cos(a) * 1.05, 3.5 + Math.sin(a) * 1.05, wall + 0.46, 0.34, 0.34, 0.2, [RED, GOLD, hex('#43d9ff')][i % 3], 0.7);
  }
  // Flags, lanterns, balloons or flowers along the wall
  const many = Math.round(w * 1.1);
  for (let i = 0; i <= many; i++) {
    const x = -w + (i * 2 * w) / many, sag = 5.85 - 0.3 * Math.abs(Math.sin(i * 0.8)), c = [p.trim, GOLD, hex('#ff86b3'), hex('#43b5ff')][i % 4];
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
    const s = 0.8 + tv * 0.12, x = W > 6 ? W - 1.2 : 2.2, k = Math.floor(t * 1.5) % 4;
    g.add(BOX, x, 3.7, wall + 0.55, 2.1 * s, 1.35 * s, 0.2, DARK);
    g.add(BOX, x, 3.7, wall + 0.68, 1.9 * s, 1.15 * s, 0.06, [hex('#43b5ff'), hex('#57d36a'), hex('#ff86b3'), GOLD][k], 0.7);
    g.add(BALL, x + Math.sin(t * 2) * 0.5, 3.55 + Math.abs(Math.sin(t * 4)) * 0.2, wall + 0.75, 0.32, 0.32, 0.1, hex('#ffffff'), 0.8);
  }
  g.add(BOX, 0, 0.5, counter, wide * 2, 1, 0.9, WHITE);
  for (let i = 0; i < wide * 2; i++) if (i % 2) g.add(BOX, -wide + i + 0.5, 0.45, counter + 0.44, 1, 0.8, 0.06, p.trim);
  g.add(BOX, 0, 1.03, counter, wide * 2 + 0.2, 0.12, 1.15, WOOD);
  // The two biggest come at the very end
  g.add(BOX, 0, 3.6, wall, w * 2, 7.6, 0.3, p.wall);
  g.add(BOX, 0, -0.3, (back + front) / 2, w * 2, 0.5, front - back + 5, p.floor[0]);
}
