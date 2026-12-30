import { hex, seeded, type Vec3 } from '../engine/stage';

export const COLS = 12, ROWS = 9, BREAK_LAST = 300;
/** plain, double, triple, gold, dynamite, steel, a ball inside, a present, lightning, one that hides in the table */
export const PLAIN = 0, GOLD_BRICK = 3, TNT = 4, STEEL = 5, NEST = 6, PRESENT = 7, BOLT = 8, GHOST = 9;
/** What each special brick needs: its share of the wall and the first stage that has it */
const SPECIAL = [[NEST, 0.045, 2], [PRESENT, 0.05, 1], [BOLT, 0.035, 4], [GHOST, 0.07, 9]];
export interface Brick { c: number; r: number; k: number; hp: number; color: Vec3; hit: number; x: number; z: number; drift: number }

// Pixel pictures, twelve dots a row
const PICTURES = [
  [0b001100001100, 0b011110011110, 0b111111111111, 0b111111111111, 0b111111111111, 0b011111111110, 0b001111111100, 0b000111111000, 0b000011110000], // heart
  [0b000100001000, 0b000010010000, 0b000111111000, 0b001101101100, 0b011111111110, 0b010111111010, 0b010100001010, 0b000011110000, 0], // invader
  [0b001111111100, 0b011111111110, 0b110001100011, 0b110001100011, 0b111111111111, 0b011110011110, 0b001111111100, 0b001010010100, 0], // skull
  [0b000001100000, 0b000011110000, 0b111111111111, 0b011111111110, 0b001111111100, 0b001111111100, 0b011110011110, 0b011000000110, 0], // star
  [0b100001100001, 0b110011110011, 0b111111111111, 0b111111111111, 0b111111111111, 0b111111111111, 0b111111111111, 0, 0], // crown
  [0b000011110000, 0b001111111100, 0b011011110110, 0b111011110111, 0b111111111111, 0b110111111011, 0b011000000110, 0b001111111100, 0], // smile
];
const PALETTES = [
  ['#ff4d6d', '#ff8f3f', '#ffd23f', '#4ade80', '#38bdf8', '#a78bfa'],
  ['#22d3ee', '#3b82f6', '#8b5cf6', '#ec4899', '#f43f5e', '#fb923c'],
  ['#fde047', '#a3e635', '#22c55e', '#14b8a6', '#0ea5e9', '#6366f1'],
  ['#f9a8d4', '#f472b6', '#e879f9', '#a78bfa', '#60a5fa', '#67e8f9'],
].map((p) => p.map(hex));

/** Every level grows from its number, so 300 of them cost nothing to download. */
export function buildBricks(n: number): Brick[] {
  const r = seeded(n * 53 + 5), out: Brick[] = [], boss = n % 10 === 0;
  const shape = n === 1 ? 0 : n % 5 === 0 && !boss ? 10 + (Math.floor(n / 5) % PICTURES.length) : boss ? 4 : 1 + Math.floor(r() * 9);
  const tall = Math.min(ROWS, 5 + Math.floor(n / 4)), palette = PALETTES[Math.floor(r() * 4)], slant = Math.floor(r() * 3);
  const drift = n > 7 && r() < 0.3 && shape < 10 ? (r() < 0.5 ? 1 : -1) : 0;
  const steel = n > 5 ? Math.min(0.1, n * 0.0012 + 0.03) : 0, tnt = n > 1 ? 0.05 : 0, gold = 0.06, tough = Math.min(0.5, n * 0.012);
  const wave = r() * 6;
  for (let y = 0; y < ROWS; y++) {
    const mirror: number[] = [];
    for (let c = 0; c < COLS; c++) {
      const d = Math.abs(c - 5.5), half = Math.floor(d);
      let on = y < tall;
      if (shape === 1) on = on && (c + y) % 2 === 0;
      if (shape === 2) on = on && d <= y + 0.5;
      if (shape === 3) on = on && d <= tall - y + 0.5;
      if (shape === 4) on = y < Math.min(6, tall) && c % 3 !== 2;
      if (shape === 5) on = d + Math.abs(y - 4) <= 5.2;
      if (shape === 6) on = Math.max(d - 1.5, Math.abs(y - 4)) % 2 < 1;
      if (shape === 7) on = Math.abs(y - 4 - 2.4 * Math.sin(c * 0.8 + wave)) < 1.7;
      if (shape === 8) on = d > 2 && y < 8;
      if (shape === 9) on = on && y % 2 === 0;
      if (shape >= 10) on = ((PICTURES[shape - 10][y] >> (11 - c)) & 1) === 1;
      if (boss) on = on && y >= 3;
      if (drift && (c === 0 || c === 11)) on = false;
      // Left and right are twins, which looks built rather than spilled
      if (mirror[half] === undefined) {
        const p = r();
        mirror[half] = p < steel ? STEEL : p < steel + tnt ? TNT : p < steel + tnt + gold ? GOLD_BRICK : p < steel + tnt + gold + tough ? (n > 25 && r() < 0.35 ? 2 : 1) : PLAIN;
        let q = r();
        if (mirror[half] === PLAIN) for (const [kind, odds, from] of SPECIAL) if (n >= from && (q -= odds) < 0) {
          mirror[half] = kind;
          break;
        }
      }
      if (!on) continue;
      const k = mirror[half];
      out.push({ c, r: y, k, hp: k === GOLD_BRICK ? 2 : k < 3 ? k + 1 : 1, color: palette[(slant === 0 ? y : slant === 1 ? half + y : half) % 6], hit: 0, x: 0, z: 0, drift: drift * (y % 2 ? 1 : -1) });
    }
  }
  return out;
}
