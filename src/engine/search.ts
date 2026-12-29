/**
 * One computer player for every board game. A game only describes its rules; the thinking
 * (iterative deepening alpha-beta with a time limit) is shared.
 */
export interface Rules<S, M> {
  moves(s: S): M[];
  play(s: S, m: M): S;
  /** Who moves next. The same side may move twice in a row (checkers jumps). */
  side(s: S): number;
  /** How good the position is for the side to move. */
  value(s: S): number;
  /** True when the side to move has already lost. */
  lost?(s: S): boolean;
}

const WIN = 1e6;

export function bestMove<S, M>(root: S, rules: Rules<S, M>, ms: number, maxDepth: number, noise = 0): M | null {
  const end = performance.now() + ms;
  let nodes = 0;
  let stop = false;

  const search = (s: S, depth: number, a: number, b: number, ply: number): number => {
    if ((++nodes & 127) === 0 && performance.now() > end) stop = true;
    if (stop) return 0;
    if (rules.lost?.(s)) return ply - WIN;
    if (depth <= 0) return rules.value(s);
    const list = rules.moves(s);
    if (!list.length) return rules.lost ? 0 : ply - WIN;
    const me = rules.side(s);
    for (const m of list) {
      const n = rules.play(s, m);
      const v = rules.side(n) === me ? search(n, depth - 1, a, b, ply + 1) : -search(n, depth - 1, -b, -a, ply + 1);
      if (v > a) a = v;
      if (a >= b) break;
    }
    return a;
  };

  let order = rules.moves(root).map((m) => ({ m, v: 0, r: Math.random() * noise }));
  if (order.length < 2) return order[0]?.m ?? null;
  order.sort(() => Math.random() - 0.5);
  const me = rules.side(root);
  let best = order[0].m;
  for (let depth = 1; depth <= maxDepth && !stop; depth++) {
    let a = -Infinity;
    for (const o of order) {
      const n = rules.play(root, o.m);
      // With noise every move needs its exact value, so the window stays open.
      const low = noise ? -Infinity : a;
      const v = rules.side(n) === me ? search(n, depth - 1, low, Infinity, 1) : -search(n, depth - 1, -Infinity, -low, 1);
      if (stop) break;
      o.v = v + o.r;
      if (o.v > a) {
        a = o.v;
        best = o.m;
      }
    }
    if (stop) break;
    order = order.sort((x, y) => y.v - x.v);
    best = order[0].m;
    if (a > WIN / 2) break;
  }
  return best;
}
