import { useEffect, useState } from 'react';

/** The look of the playing cards, shared by all card games and remembered on this device. */
export type Deck = 'family' | 'noir' | 'sham' | 'big';
export const DECKS: { id: Deck; ar: string; en: string }[] = [
  { id: 'family', ar: 'العيلة', en: 'Family' },
  { id: 'noir', ar: 'ليل ودهب', en: 'Night & gold' },
  { id: 'sham', ar: 'شامي', en: 'Damascus' },
  { id: 'big', ar: 'كبير وواضح', en: 'Big & clear' },
];
export const BACKS = 5;

const KEY = 'pocketplay_deck', heard = new Set<(s: Look) => void>();
type Look = { deck: Deck; back: number };
const [deck, back] = (localStorage.getItem(KEY) || 'family,0').split(',');
let now: Look = { deck: DECKS.find((d) => d.id === deck)?.id || 'family', back: Number(back) % BACKS || 0 };
const show = () => {
  document.body.dataset.deck = now.deck;
  document.body.dataset.back = String(now.back);
};
show();

export function chooseDeck(next: Partial<Look>) {
  now = { ...now, ...next };
  localStorage.setItem(KEY, `${now.deck},${now.back}`);
  show();
  heard.forEach((fn) => fn(now));
}
export function useCards(): Look {
  const [s, set] = useState(now);
  useEffect(() => {
    heard.add(set);
    return () => void heard.delete(set);
  }, []);
  return s;
}
export const useDeck = () => useCards().deck;
