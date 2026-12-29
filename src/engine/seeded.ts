/** Repeatable random numbers: the same seed always builds the same level on every phone. */
export function seeded(seed: number): () => number {
  let a = (seed * 0x9e3779b1) | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Stages grow by the golden ratio: x1.6 at stage 8, x2.6 from stage 24 on. */
export const golden = (stage: number, most: number) => 1.618 ** Math.min(most, Math.log2(1 + stage / 8));
