import { BALL, BOX, CONE, TUBE, hex, seeded, type Land, type Look, type Stage, type Vec3 } from './stage';

export interface World {
  ar: string;
  en: string;
  look: Look;
  land: Land;
  prop: [mesh: number, wide: number, high: number, color: Vec3, glow: number];
}
const sky = (top: string, fog: string, ground: string, sun: Vec3, light: Vec3, stars = 0): Look => ({
  top: hex(top), fog: hex(fog), ground: hex(ground), sun, light, far: 125, stars,
});
const land = (shape: Land['shape'], low: string, high: string, cap: string, sea: string): Land => ({
  shape, low: hex(low), high: hex(high), cap: hex(cap), sea: hex(sea), y: -17, seed: 0,
});

// Eight worlds, each only a few numbers. The mission number moves the land, so none repeats.
export const WORLDS: World[] = [
  { ar: 'جزر البحر', en: 'Islands', look: sky('#2f7fd6', '#bfe3f5', '#2a6f8f', [0.4, 0.5, -0.8], [1.3, 1.2, 1]), land: land([15, 0.05, 0.42, 3], '#e8d59a', '#4f9a4a', '#7d8a72', '#1c7fa8'), prop: [CONE, 4, 5, hex('#8b7a5c'), 0] },
  { ar: 'الصحرا', en: 'Desert', look: sky('#4a86c9', '#f6d9a6', '#a56b35', [-0.6, 0.45, -0.7], [1.5, 1.2, 0.85]), land: land([11, 0.035, -1, 16], '#e2b066', '#c98744', '#f1d29a', '#c98744'), prop: [CONE, 9, 8, hex('#d9a55c'), 0] },
  { ar: 'الغابة', en: 'Forest', look: sky('#3d7fb8', '#cfe6c9', '#2f5a34', [0.5, 0.7, -0.5], [1.2, 1.15, 0.9]), land: land([14, 0.045, -1, 14], '#3f7d3a', '#5b8f45', '#8d9178', '#3f7d3a'), prop: [CONE, 2.6, 7, hex('#24592f'), 0] },
  { ar: 'الثلج', en: 'Snow', look: sky('#5a93c4', '#e9f3fa', '#8fb0c9', [-0.3, 0.35, -0.9], [1.1, 1.1, 1.2]), land: land([22, 0.045, 0.2, 9], '#cfdfe9', '#eef5fa', '#ffffff', '#3d7f9e'), prop: [BOX, 4, 3, hex('#dff1fb'), 0] },
  { ar: 'الوادي الأحمر', en: 'Red canyon', look: sky('#6a4a86', '#f2a477', '#8a3b2b', [0.7, 0.22, -0.7], [1.6, 0.95, 0.65]), land: land([26, 0.05, -1, 11], '#a5492f', '#c96a3f', '#e29a63', '#a5492f'), prop: [TUBE, 3, 9, hex('#b5553a'), 0] },
  { ar: 'مدينة الليل', en: 'Night city', look: sky('#070b22', '#2b2350', '#151232', [-0.5, 0.4, -0.8], [0.5, 0.55, 0.9], 1), land: land([12, 0.06, -1, 44], '#14152c', '#1d1e3c', '#2a2b52', '#14152c'), prop: [BOX, 5, 16, hex('#242a58'), 0.12] },
  { ar: 'البركان', en: 'Volcano', look: sky('#1c0d12', '#7a2a1c', '#5a1710', [0.2, 0.3, -0.9], [1.3, 0.6, 0.4], 0.4), land: land([24, 0.05, 0.36, 8], '#2a1c1c', '#3a2624', '#5d3a30', '#ff5a1a'), prop: [CONE, 7, 9, hex('#33201f'), 0] },
  { ar: 'كوكب غريب', en: 'Strange planet', look: sky('#0b1440', '#3fa79a', '#1d4a55', [0.6, 0.5, -0.6], [0.9, 1.1, 1.2], 1), land: land([20, 0.055, 0.3, 9], '#4a2f7a', '#7a4fb0', '#7af0d0', '#127a86'), prop: [CONE, 2.4, 11, hex('#7df0dc'), 0.35] },
];

const GOLD = hex('#ffd35a'), CYAN = hex('#6fe3ff'), DARK = hex('#26303f');

/** Things standing in the valley, repeated for ever by the same formula. */
export function drawValley(g: Stage, w: World, run: number, seed: number, away = 0) {
  const [mesh, wide, high, color, glow] = w.prop, base = w.land.y + Math.max(0, w.land.shape[2]) * w.land.shape[0], row = Math.floor(run / 9);
  for (let i = 0; i < 15; i++) {
    const r = seeded((row + i) * 13 + seed), z = 13 - i * 9 + (run % 9);
    for (const side of [-1, 1]) {
      if (r() < 0.3) continue;
      const x = side * (away + (high > 12 ? 13 + r() * 26 : 6 + r() * 14)), h = high * (0.45 + r()), b = wide * (0.6 + r() * 0.7);
      g.add(mesh, x, base + h / 2 - 0.4, z, b, h, b, color, 0, 0, r() * 3);
      if (glow) g.add(BOX, x, base + h * (0.35 + r() * 0.5), z, b * 1.03, 0.5, b * 1.03, r() < 0.5 ? GOLD : CYAN, glow + 0.5);
    }
  }
}

/** Aircraft are put together from the engine's boxes and cones. Nose towards -z. */
export function drawJet(g: Stage, main: Vec3, trim: Vec3, flame: number) {
  g.add(BOX, 0, 0, 0.1, 0.62, 0.5, 2.6, main);
  g.add(CONE, 0, 0, -1.85, 0.6, 1.4, 0.5, main, 0, -Math.PI / 2);
  g.add(BALL, 0, 0.3, -0.55, 0.42, 0.42, 1.1, DARK);
  for (const s of [-1, 1]) {
    g.add(BOX, s * 1.05, -0.06, 0.45, 1.7, 0.1, 1.05, trim, 0, 0, s * -0.42);
    g.add(BOX, s * 1.75, -0.02, 0.6, 0.12, 0.2, 1.3, main);
    g.add(BOX, s * 0.45, 0.42, 1.15, 0.09, 0.75, 0.6, trim, 0, 0.35, 0, s * -0.35);
    g.add(TUBE, s * 0.26, -0.04, 1.35, 0.36, 0.5, 0.36, DARK, 0, Math.PI / 2);
    g.add(CONE, s * 0.26, -0.04, 1.75 + flame * 0.3, 0.24, 0.5 + flame * 0.7, 0.24, GOLD, 1, Math.PI / 2);
  }
}

const NEON = [hex('#ff3df0'), hex('#29e6ff'), hex('#8f5bff')];
/** The neon gate between two stages: glowing frames one behind the other, running inwards. `flat` lays it on a table. */
export function drawPortal(g: Stage, y: number, z: number, wide: number, high: number, flat = false) {
  const shine = Math.min(1.8, high * 0.14);
  for (let i = 0; i < 6; i++) {
    const p = (i / 6 + g.time * 0.35) % 1, k = 1 - p * 0.34, c = NEON[(i + Math.floor(i / 6 + g.time * 0.35)) % 3], w = wide * k, h = high * k, b = 0.34 * k, d = z - p * 15;
    const at = (up: number): [number, number] => (flat ? [y + p * 9, z + up] : [y + high / 2 + up, d]);
    for (const s of [-1, 1]) {
      g.add(BOX, (s * w) / 2, ...at(0), b, flat ? b : h, flat ? h : b, c, 1);
      g.add(BOX, 0, ...at((s * h) / 2), w + b, b, b, c, 1);
      for (let j = -2; j <= 2; j++) {
        g.glow((s * w) / 2, ...at((j * h) / 4), shine, c, 0.26 * (1 - p));
        if (j * j < 4) g.glow((j * w) / 4, ...at((s * h) / 2), shine, c, 0.26 * (1 - p));
      }
    }
  }
  if (!flat && z < 0) g.glow(0, y + high / 2, z - 16, high * 0.7, NEON[1], 0.4);
}

/** The air of one world slowly turns into the air of the next. */
export function mixLook(a: Look, b: Look, k: number): Look {
  if (k >= 1) return b;
  const m = (x: Vec3, y: Vec3) => x.map((v, i) => v + (y[i] - v) * k) as Vec3;
  return { ...b, top: m(a.top, b.top), fog: m(a.fog, b.fog), ground: m(a.ground, b.ground), sun: m(a.sun, b.sun), light: m(a.light, b.light), stars: (a.stars || 0) + ((b.stars || 0) - (a.stars || 0)) * k };
}
