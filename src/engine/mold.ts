/**
 * A sculptor in one page: a shape is a formula that tells how far a point is from the skin, or a small table
 * of lumps that melt together. Out comes a smooth mesh for `Stage.load`. No models, only numbers.
 */
export type Form = (x: number, y: number, z: number) => number;

/** Two shapes melt into one over the distance `k` */
export const melt = (a: number, b: number, k: number) => {
  const h = Math.max(k - Math.abs(a - b), 0);
  return Math.min(a, b) - (h * h) / (4 * k);
};
/** What both have in common, with a soft edge */
export const both = (a: number, b: number, k = 0.02) => -melt(-a, -b, k);

/** A row: softness of the seam, middle x y z, half sizes x y z. With x > 0 it is there on both sides; a negative softness digs a hole. */
export const lumps = (rows: number[][]): Form => (x, y, z) => {
  let d = 9;
  for (const [k, cx, cy, cz, a, b, c] of rows) {
    const u = ((cx > 0 ? Math.abs(x) : x) - cx) / a, v = (y - cy) / b, w = (z - cz) / c, l = Math.sqrt(u * u + v * v + w * w), m = Math.sqrt((u * u) / (a * a) + (v * v) / (b * b) + (w * w) / (c * c)), e = m ? (l * (l - 1)) / m : -Math.min(a, b, c);
    d = k < 0 ? both(d, -e, -k) : melt(d, e, k || 0.001);
  }
  return d;
};

export interface Mesh { data: Float32Array; index: Uint16Array }
/** Makes the skin of a form inside a box with steps of `cell`. The mesh is stored four times smaller than life. */
export function mold(f: Form, lo: number[], hi: number[], cell: number): Mesh {
  const n = [0, 1, 2].map((i) => Math.ceil((hi[i] - lo[i]) / cell) + 1), [X, Y] = n, at = (i: number, j: number, k: number) => i + X * (j + Y * k);
  const v = new Float32Array(X * Y * n[2]), who = new Int32Array(v.length), data: number[] = [], index: number[] = [];
  // Blocks far from the skin need one look only
  for (let k = 0; k < n[2]; k += 4) for (let j = 0; j < Y; j += 4) for (let i = 0; i < X; i += 4) {
    const far = f(lo[0] + (i + 1.5) * cell, lo[1] + (j + 1.5) * cell, lo[2] + (k + 1.5) * cell), skip = Math.abs(far) > cell * 4.5;
    for (let c = k; c < Math.min(k + 4, n[2]); c++) for (let b = j; b < Math.min(j + 4, Y); b++) for (let a = i; a < Math.min(i + 4, X); a++) v[at(a, b, c)] = skip ? far : f(lo[0] + a * cell, lo[1] + b * cell, lo[2] + c * cell);
  }
  const step = [1, X, X * Y];
  for (let k = 0; k < n[2] - 1; k++) for (let j = 0; j < Y - 1; j++) for (let i = 0; i < X - 1; i++) {
    const o = at(i, j, k), sum = [0, 0, 0];
    let cuts = 0;
    // The skin goes through the middle of all edges it cuts
    for (let a = 0; a < 3; a++) for (let c = 0; c < 4; c++) {
      const b1 = (a + 1) % 3, b2 = (a + 2) % 3, p = [i, j, k];
      p[b1] += c & 1;
      p[b2] += c >> 1;
      const q = at(p[0], p[1], p[2]), s = v[q], e = v[q + step[a]];
      if (s < 0 === e < 0) continue;
      p[a] += s / (s - e);
      for (let r = 0; r < 3; r++) sum[r] += p[r];
      cuts++;
    }
    if (!cuts) continue;
    const p = sum.map((s, r) => lo[r] + (s / cuts) * cell), h = cell * 0.35, normal = (at: (x: number, y: number, z: number) => number) => {
      // Four looks, at the corners of a tiny pyramid
      const a = at(1, -1, -1), b = at(-1, -1, 1), c = at(-1, 1, -1), d = at(1, 1, 1), g = [a - b - c + d, c + d - a - b, b + d - a - c], l = Math.hypot(...g) || 1;
      return g.map((q) => q / l);
    };
    let m = normal((x, y, z) => v[at(i + (x + 1) / 2, j + (y + 1) / 2, k + (z + 1) / 2)]);
    const off = Math.max(-cell / 2, Math.min(cell / 2, f(p[0], p[1], p[2])));
    p.forEach((_, r) => (p[r] -= m[r] * off));
    m = normal((x, y, z) => f(p[0] + x * h, p[1] + y * h, p[2] + z * h));
    who[o] = data.length / 6;
    data.push(p[0] / 4, p[1] / 4, p[2] / 4, ...m);
    // Every edge that is cut joins the four cells around it
    for (let a = 0; a < 3; a++) {
      const b1 = (a + 1) % 3, b2 = (a + 2) % 3, c = [i, j, k];
      if (!c[b1] || !c[b2]) continue;
      const s = v[o] < 0;
      if (s === v[o + step[a]] < 0) continue;
      const q = [who[o], who[o - step[b1]], who[o - step[b1] - step[b2]], who[o - step[b2]]];
      index.push(...(s ? [q[0], q[1], q[2], q[0], q[2], q[3]] : [q[0], q[2], q[1], q[0], q[3], q[2]]));
    }
  }
  return { data: new Float32Array(data), index: new Uint16Array(index) };
}
