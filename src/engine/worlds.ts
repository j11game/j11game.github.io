import { BOX, CONE, TUBE, hex, type Land, type Look, type Vec3 } from './stage';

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
