import { isRed, newPack, type Card } from './cards';

/** Rules of solitaire, apart from the drawing. Piles: s stock, w waste, f0-f3 foundations, t0-t6 columns. */
export interface Klondike {
  stock: Card[];
  waste: Card[];
  foundations: Card[][];
  tableau: Card[][];
  score: number;
  moves: number;
  elapsedSeconds: number;
  isWon: boolean;
}

export function deal(): Klondike {
  const stock = newPack();
  const tableau = Array.from({ length: 7 }, (_, col) => stock.splice(-col - 1).map((c, row) => ({ ...c, faceUp: row === col })));
  return { stock, waste: [], foundations: [[], [], [], []], tableau, score: 0, moves: 0, elapsedSeconds: 0, isWon: false };
}

const pileOf = (g: Klondike, p: string): Card[] => (p === 's' ? g.stock : p === 'w' ? g.waste : p[0] === 'f' ? g.foundations[+p[1]] : g.tableau[+p[1]]);
const NAMES = ['s', 'w', 'f0', 'f1', 'f2', 'f3', 't0', 't1', 't2', 't3', 't4', 't5', 't6'];

export function find(g: Klondike, id: string): [pile: string, index: number] {
  for (const p of NAMES) {
    const i = pileOf(g, p).findIndex((c) => c.id === id);
    if (i >= 0) return [p, i];
  }
  return ['', -1];
}

/** The cards that are lifted together with this one, or nothing when it may not be touched. */
export function lifted(g: Klondike, id: string): Card[] | null {
  const [p, i] = find(g, id);
  if (!p || p === 's') return null;
  const pile = pileOf(g, p);
  return p[0] === 't' ? (pile[i].faceUp ? pile.slice(i) : null) : i === pile.length - 1 ? [pile[i]] : null;
}

export function fits(g: Klondike, cards: Card[], to: string): boolean {
  const top = pileOf(g, to).at(-1), c = cards[0];
  if (to[0] === 'f') return cards.length === 1 && (top ? top.suit === c.suit && top.value + 1 === c.value : c.value === 1);
  if (to[0] !== 't') return false;
  return top ? top.faceUp && isRed(top) !== isRed(c) && top.value - 1 === c.value : c.value === 13;
}

export function move(g: Klondike, id: string, to: string): Klondike {
  const [from, i] = find(g, id), cards = pileOf(g, from).slice(i).map((c) => ({ ...c, faceUp: true }));
  let left = pileOf(g, from).slice(0, i), score = g.score;
  if (from[0] === 't' && left.length && !left.at(-1)!.faceUp) {
    left = [...left.slice(0, -1), { ...left.at(-1)!, faceUp: true }];
    score += 5;
  }
  // Moving the same cards back and forth earns nothing
  score += to[0] === 'f' ? (from[0] === 'f' ? 0 : 10) : from === 'w' ? 5 : from[0] === 'f' ? -15 : 0;
  const swap = (all: Card[][], kind: string) => all.map((p, k) => (from === kind + k ? left : to === kind + k ? [...p, ...cards] : p));
  return { ...g, waste: from === 'w' ? left : g.waste, foundations: swap(g.foundations, 'f'), tableau: swap(g.tableau, 't'), score: Math.max(0, score), moves: g.moves + 1 };
}

export function draw(g: Klondike): Klondike {
  if (!g.stock.length && !g.waste.length) return g;
  const moves = g.moves + 1;
  if (!g.stock.length) return { ...g, stock: g.waste.map((c) => ({ ...c, faceUp: false })).reverse(), waste: [], moves };
  return { ...g, stock: g.stock.slice(0, -1), waste: [...g.waste, { ...g.stock.at(-1)!, faceUp: true }], moves };
}

/** Where a tapped card most wants to go. */
export function bestPlace(g: Klondike, id: string): string | null {
  const cards = lifted(g, id), [from, i] = find(g, id);
  if (!cards) return null;
  const ok = NAMES.filter((p) => p !== from && fits(g, cards, p) && !(from[0] === 'f' && p[0] === 'f'));
  // A king at the bottom of a column gains nothing from another empty column
  return ok.find((p) => p[0] === 'f') || ok.find((p) => p[0] === 't' && pileOf(g, p).length) || (from[0] === 't' && i === 0 ? null : ok[0]) || null;
}

/** A move that helps, for the hint: it reveals a card, empties a place or goes up. 'draw' = look in the stock. */
export function hint(g: Klondike): [id: string, to: string] | 'draw' | null {
  const tops = [g.waste.at(-1), ...g.tableau.map((t) => t.at(-1))].filter(Boolean) as Card[];
  const up = (c: Card) => ['f0', 'f1', 'f2', 'f3'].find((f) => fits(g, [c], f));
  for (const c of tops) if (up(c)) return [c.id, up(c)!];
  for (let t = 0; t < 7; t++) {
    const pile = g.tableau[t], i = pile.findIndex((c) => c.faceUp);
    if (i < 0) continue;
    const to = bestPlace(g, pile[i].id);
    if (to && to[0] === 't' && (i > 0 || pile[i].value < 13)) return [pile[i].id, to];
    // Or a part of the column, when the card under it can then go up
    for (let k = i + 1; k < pile.length; k++) {
      const place = bestPlace(g, pile[k].id);
      if (place && place[0] === 't' && up(pile[k - 1])) return [pile[k].id, place];
    }
  }
  const w = g.waste.at(-1), place = w && bestPlace(g, w.id);
  if (w && place) return [w.id, place];
  const rest = [...g.stock, ...g.waste];
  return rest.some((c) => up(c) || [0, 1, 2, 3, 4, 5, 6].some((t) => fits(g, [c], 't' + t))) ? 'draw' : null;
}

/** With every card face up the game is won: the lowest card that fits goes up by itself, from anywhere. */
export const isOpen = (g: Klondike) => !g.isWon && g.tableau.every((t) => t.every((c) => c.faceUp));
export function finishOne(g: Klondike): Klondike {
  for (const p of ['w', 's', 't0', 't1', 't2', 't3', 't4', 't5', 't6'].sort((a, b) => low(g, a) - low(g, b))) {
    const pile = pileOf(g, p);
    for (const c of pile) {
      const to = ['f0', 'f1', 'f2', 'f3'].find((f) => fits(g, [c], f));
      if (!to) continue;
      const rest = pile.filter((x) => x !== c), k = +to[1];
      return {
        ...g,
        stock: p === 's' ? rest : g.stock,
        waste: p === 'w' ? rest : g.waste,
        tableau: g.tableau.map((t, i) => (p === 't' + i ? rest : t)),
        foundations: g.foundations.map((f, i) => (i === k ? [...f, { ...c, faceUp: true }] : f)),
        score: g.score + 10,
        moves: g.moves + 1,
      };
    }
  }
  return g;
}
const low = (g: Klondike, p: string) => Math.min(99, ...pileOf(g, p).map((c) => c.value));
