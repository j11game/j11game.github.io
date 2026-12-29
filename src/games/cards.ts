import type { CardSuit, SolitaireCard } from '../components/CardRenderer';

export type Card = SolitaireCard;
export const SUITS: CardSuit[] = ['S', 'H', 'D', 'C'];
export const isRed = (c: Card) => c.suit === 'H' || c.suit === 'D';

/** A shuffled pack. The names of the cards never change, so on the table they travel instead of blinking. */
export function newPack(rnd: () => number = Math.random, faceUp = false): Card[] {
  const pack = SUITS.flatMap((suit) => Array.from({ length: 13 }, (_, i): Card => ({ id: `${suit}${i + 1}`, suit, value: i + 1, faceUp })));
  for (let i = 51; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [pack[i], pack[j]] = [pack[j], pack[i]];
  }
  return pack;
}
