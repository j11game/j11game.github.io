import { seeded } from '../engine/seeded';

export const FLOW_LAST = 300;

export interface FlowLevel {
  size: number;
  /** The answer itself, one list of cells per colour. The player only sees both ends of each list. */
  answer: number[][];
}

/** Boards grow slowly: 5x5 for the first levels, 10x10 for the masters. */
export const flowSize = (n: number) => (n <= 8 ? 5 : n <= 30 ? 6 : n <= 80 ? 7 : n <= 160 ? 8 : n <= 240 ? 9 : 10);

const near = (a: number, b: number, size: number) =>
  Math.abs((a % size) - (b % size)) + Math.abs(Math.floor(a / size) - Math.floor(b / size)) === 1;

/**
 * A level is made backwards, so an impossible one cannot exist: one line that visits every cell is
 * shuffled, then cut into pieces. Every piece becomes a colour, and the pieces are the answer.
 */
export function flowLevel(n: number): FlowLevel {
  const size = flowSize(n), cells = size * size, r = seeded(n * 97 + 11);
  // Longer lines are harder. Inside each board size they grow from level to level.
  const count = Math.max(4, Math.min(12, Math.round(cells / (5 + size * 0.22 + ((n * 7) % 10) * 0.09))));
  let best: number[][] = [], bestCost = Infinity;
  for (let shape = 0; shape < 10; shape++) {
    let line = Array.from({ length: cells }, (_, i) => {
      const row = Math.floor(i / size), col = i % size;
      return row * size + (row % 2 ? size - 1 - col : col);
    });
    for (let k = cells * 14; k > 0; k--) {
      if (r() < 0.5) line.reverse();
      const end = line[cells - 1], next = line.findIndex((c, i) => i < cells - 2 && near(c, end, size) && r() < 0.5);
      if (next >= 0) line = [...line.slice(0, next + 1), ...line.slice(next + 1).reverse()];
    }
    for (let tries = 0; tries < 26; tries++) {
      const weight = Array.from({ length: count }, () => 0.5 + r()), sum = weight.reduce((a, b) => a + b, 0);
      const parts: number[][] = [];
      let at = 0, run = 0, cost = 0;
      weight.forEach((w, i) => {
        run += w;
        const to = i === count - 1 ? cells : Math.round((run / sum) * cells);
        const part = line.slice(at, to);
        at = to;
        parts.push(part);
        if (part.length < 3) cost += 50;
        // A line that touches itself could be drawn shorter, which makes a dull level.
        for (let a = 0; a < part.length; a++) for (let b = a + 2; b < part.length; b++)
          if (near(part[a], part[b], size)) cost += a === 0 && b === part.length - 1 ? 8 : 1;
      });
      if (cost < bestCost) {
        bestCost = cost;
        best = parts;
      }
    }
  }
  for (let i = best.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [best[i], best[j]] = [best[j], best[i]];
  }
  return { size, answer: best };
}
