import React, { memo, useLayoutEffect, useRef, useState } from 'react';
import { useDeck, type Deck } from './decks';

export type CardSuit = 'S' | 'H' | 'D' | 'C';

export interface SolitaireCard {
  id: string;
  suit: CardSuit;
  value: number; // 1 = Ace, 11 = J, 12 = Q, 13 = K
  faceUp: boolean;
}

export interface RenderableCard {
  id: string;
  suit: CardSuit;
  value: number; // 1=A, 2..10, 11=J, 12=Q, 13=K
  faceUp?: boolean;
}

interface CardRendererProps {
  card: RenderableCard;
  selected?: boolean;
  disabled?: boolean;
  compact?: boolean;
  dealDelayMs?: number;
  staticView?: boolean;
  className?: string;
  onClick?: (e: React.MouseEvent) => void;
}

export const SUIT_NAMES: Record<CardSuit, string> = {
  S: '♠',
  H: '♥',
  D: '♦',
  C: '♣',
};

export const VALUE_LABELS: Record<number, string> = {
  1: 'A',
  2: '2',
  3: '3',
  4: '4',
  5: '5',
  6: '6',
  7: '7',
  8: '8',
  9: '9',
  10: '10',
  11: 'J',
  12: 'Q',
  13: 'K',
};

// Crisp vector suit shapes on a 24x24 box (identical on all OS/browsers, zero external assets)
const SHAPES: Record<CardSuit, React.ReactNode> = {
  H: <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" />,
  D: <path d="M12 2L4.2 12 12 22l7.8-10L12 2z" />,
  S: <path d="M12 1C10.6 5.6 2.6 9 2.6 14.4c0 2.8 2.1 4.8 4.7 4.8 1.7 0 3.1-.8 3.9-2.1-.1 2.3-.9 3.9-2.4 5.1h6.4c-1.5-1.2-2.3-2.8-2.4-5.1.8 1.3 2.2 2.1 3.9 2.1 2.6 0 4.7-2 4.7-4.8C21.4 9 13.4 5.6 12 1z" />,
  C: (
    <>
      <circle cx="12" cy="6.1" r="4.7" />
      <circle cx="6.1" cy="14" r="4.7" />
      <circle cx="17.9" cy="14" r="4.7" />
      <path d="M10.9 9h2.2l.4 4h5v2h-4.9q.4 4.6 2.4 7.4H8q2-2.8 2.4-7.4H5.5v-2h5z" />
    </>
  ),
};
export const SuitIcon: React.FC<{ suit: CardSuit; className?: string }> = ({ suit, className = 'w-3 h-3' }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">{SHAPES[suit]}</svg>
);

// Authentic upright standard playing-card pip coordinates (viewBox 0 0 100 136)
// Big bold rank band occupies y=0..34, pips cleanly fill y=40..124
const PIP_LAYOUTS: Record<number, [number, number][]> = {
  2: [[50, 52], [50, 114]],
  3: [[50, 48], [50, 82], [50, 116]],
  4: [[28, 50], [72, 50], [28, 114], [72, 114]],
  5: [[28, 50], [72, 50], [50, 82], [28, 114], [72, 114]],
  6: [[28, 48], [72, 48], [28, 82], [72, 82], [28, 116], [72, 116]],
  7: [[28, 48], [72, 48], [50, 65], [28, 82], [72, 82], [28, 116], [72, 116]],
  8: [[28, 48], [72, 48], [50, 65], [28, 82], [72, 82], [50, 99], [28, 116], [72, 116]],
  9: [
    [26, 46], [74, 46],
    [26, 70], [74, 70],
    [50, 82],
    [26, 94], [74, 94],
    [26, 118], [74, 118],
  ],
  10: [
    [26, 46], [74, 46],
    [50, 58],
    [26, 70], [74, 70],
    [26, 94], [74, 94],
    [50, 106],
    [26, 118], [74, 118],
  ],
};

// Minimalist crisp SVG suit glyph inside a 0..100 card coordinate space
const SvgPip: React.FC<{ suit: CardSuit; cx: number; cy: number; size: number }> = ({ suit, cx, cy, size }) => (
  <svg x={cx - size / 2} y={cy - size / 2} width={size} height={size} viewBox="0 0 24 24">{SHAPES[suit]}</svg>
);

// Charming cross-free illustrated SVG character portraits for Jack (الشب), Queen (البنت), and King (الختيار)
const CourtArtwork: React.FC<{ value: number; suit: CardSuit }> = ({ value, suit }) => (
  <g>
    {/* Portrait frame */}
    <rect x="12" y="33" width="76" height="94" rx="7" fill="currentColor" fillOpacity="0.06" stroke="currentColor" strokeWidth="1.8" strokeOpacity="0.32" />
    <rect x="15.5" y="36.5" width="69" height="87" rx="5" fill="none" stroke="currentColor" strokeWidth="0.9" strokeOpacity="0.18" />

    {/* Subtle upper-right suit pip for quick reading when fanned */}
    <SvgPip suit={suit} cx={75} cy={47} size={12} />

    {/* Jack (الشب) — Young prince/knight with feathered cap & geometric diamond clasp */}
    {value === 11 && (
      <g>
        {/* Tunic shoulders & cape */}
        <path
          d="M21 122 Q24 96 50 94 Q76 96 79 122 Z"
          fill="currentColor"
          stroke="#2b211b"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
        {/* Crisp ivory collar V */}
        <path d="M39 95 L50 110 L61 95 L55 92 L45 92 Z" fill="#fff8eb" stroke="#2b211b" strokeWidth="1.3" strokeLinejoin="round" />
        {/* Golden diagonal sash & star brooch */}
        <path d="M34 99 L58 122" stroke="#d9a426" strokeWidth="3.5" strokeLinecap="round" strokeOpacity="0.9" />
        <path d="M50 100 L53 104 L50 108 L47 104 Z" fill="#eab308" stroke="#2b211b" strokeWidth="0.9" />

        {/* Neck */}
        <rect x="44" y="84" width="12" height="12" rx="3" fill="#efc3a1" stroke="#2b211b" strokeWidth="1.3" />

        {/* Back hair curls */}
        <path d="M31 66 C29 79 33 88 39 87 C36 81 36 74 36 68 Z" fill="#4a3325" stroke="#2b211b" strokeWidth="1.2" />
        <path d="M69 66 C71 79 67 88 61 87 C64 81 64 74 64 68 Z" fill="#4a3325" stroke="#2b211b" strokeWidth="1.2" />

        {/* Face */}
        <ellipse cx="50" cy="70" rx="14.5" ry="16.5" fill="#f6d1b5" stroke="#2b211b" strokeWidth="1.6" />
        {/* Ears */}
        <circle cx="35.5" cy="71" r="2.6" fill="#efc3a1" stroke="#2b211b" strokeWidth="1.1" />
        <circle cx="64.5" cy="71" r="2.6" fill="#efc3a1" stroke="#2b211b" strokeWidth="1.1" />
        {/* Rosy cheeks */}
        <ellipse cx="41.5" cy="74.5" rx="3" ry="1.8" fill="#e5917e" fillOpacity="0.45" />
        <ellipse cx="58.5" cy="74.5" rx="3" ry="1.8" fill="#e5917e" fillOpacity="0.45" />
        {/* Eyes & friendly brows */}
        <path d="M40.5 64.5 Q44 62.5 47 64.5" fill="none" stroke="#3b291f" strokeWidth="1.5" strokeLinecap="round" />
        <path d="M53 64.5 Q56 62.5 59.5 64.5" fill="none" stroke="#3b291f" strokeWidth="1.5" strokeLinecap="round" />
        <circle cx="44" cy="69" r="1.8" fill="#231a15" />
        <circle cx="56" cy="69" r="1.8" fill="#231a15" />
        <circle cx="44.6" cy="68.4" r="0.6" fill="#ffffff" />
        <circle cx="56.6" cy="68.4" r="0.6" fill="#ffffff" />
        {/* Nose & gentle smile */}
        <path d="M50 70.5 L48.8 75 L51.4 75.3" fill="none" stroke="#b98365" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M45 78.5 Q50 82.5 55 78.5" fill="none" stroke="#8f4a3c" strokeWidth="1.5" strokeLinecap="round" />

        {/* Feathered plume (left side of cap) */}
        <path d="M35 55 C23 48 19 37 26 36 C32 36 37 44 39 52 Z" fill="#fff8eb" stroke="#2b211b" strokeWidth="1.3" strokeLinejoin="round" />
        <path d="M35 52 C30 46 27 41 26 38" fill="none" stroke="#d9a426" strokeWidth="1.2" strokeLinecap="round" />
        {/* Stylish cap */}
        <path d="M30 58 C31 44 45 40 60 44 C68 46 72 52 70 59 C58 55 42 55 30 58 Z" fill="currentColor" stroke="#2b211b" strokeWidth="1.6" strokeLinejoin="round" />
        {/* Golden cap band & diamond pin (zero cross) */}
        <path d="M31 59 C43 55 57 55 69 59 L68 63 C57 59 43 59 32 63 Z" fill="#d9a426" stroke="#2b211b" strokeWidth="1.2" />
        <path d="M43 50 L46 53.5 L43 57 L40 53.5 Z" fill="#fde68a" stroke="#2b211b" strokeWidth="1" />

        {/* Lower crisp suit medallion */}
        <circle cx="50" cy="117" r="7.5" fill="#fffbf2" stroke="currentColor" strokeWidth="1.2" strokeOpacity="0.45" />
        <SvgPip suit={suit} cx={50} cy={117} size={11} />
      </g>
    )}

    {/* Queen (البنت) — Graceful queen with flowing hair, gem/leaf tiara & pearl necklace */}
    {value === 12 && (
      <g>
        {/* Flowing outer hair */}
        <path
          d="M27 82 C25 60 33 48 50 48 C67 48 75 60 73 82 C75 94 70 105 64 108 L36 108 C30 105 25 94 27 82 Z"
          fill="#4a2e23"
          stroke="#2b211b"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />

        {/* Royal gown shoulders */}
        <path
          d="M21 122 C24 98 36 94 50 94 C64 94 76 98 79 122 Z"
          fill="currentColor"
          stroke="#2b211b"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
        {/* Ivory scalloped collar */}
        <path
          d="M34 96 Q42 104 50 105 Q58 104 66 96 L62 92 Q50 97 38 92 Z"
          fill="#fff8eb"
          stroke="#2b211b"
          strokeWidth="1.2"
          strokeLinejoin="round"
        />

        {/* Neck */}
        <rect x="44.5" y="84" width="11" height="12" rx="3" fill="#f0c4a3" stroke="#2b211b" strokeWidth="1.2" />
        {/* Pearl necklace */}
        <circle cx="42" cy="94" r="1.8" fill="#fffdf7" stroke="#b59445" strokeWidth="0.7" />
        <circle cx="46" cy="96.2" r="1.9" fill="#fffdf7" stroke="#b59445" strokeWidth="0.7" />
        <circle cx="50" cy="97.2" r="2.2" fill="#eab308" stroke="#2b211b" strokeWidth="0.8" />
        <circle cx="54" cy="96.2" r="1.9" fill="#fffdf7" stroke="#b59445" strokeWidth="0.7" />
        <circle cx="58" cy="94" r="1.8" fill="#fffdf7" stroke="#b59445" strokeWidth="0.7" />

        {/* Pearl earrings */}
        <circle cx="34.5" cy="76.5" r="2.2" fill="#fffdf7" stroke="#b59445" strokeWidth="0.9" />
        <circle cx="65.5" cy="76.5" r="2.2" fill="#fffdf7" stroke="#b59445" strokeWidth="0.9" />

        {/* Face */}
        <ellipse cx="50" cy="70.5" rx="14" ry="16" fill="#f8d6bc" stroke="#2b211b" strokeWidth="1.6" />
        {/* Side hair bangs framing forehead */}
        <path d="M36 67 C37 57 44 54 50 56 C56 54 63 57 64 67 C60 60 55 58 50 61 C45 58 40 60 36 67 Z" fill="#4a2e23" stroke="#2b211b" strokeWidth="1.2" />
        {/* Rosy cheeks */}
        <ellipse cx="41.5" cy="74.5" rx="3.2" ry="1.8" fill="#e6897f" fillOpacity="0.48" />
        <ellipse cx="58.5" cy="74.5" rx="3.2" ry="1.8" fill="#e6897f" fillOpacity="0.48" />
        {/* Eyes & delicate lashes */}
        <path d="M40.5 65 Q44 63 47 65" fill="none" stroke="#3b251c" strokeWidth="1.2" strokeLinecap="round" />
        <path d="M53 65 Q56 63 59.5 65" fill="none" stroke="#3b251c" strokeWidth="1.2" strokeLinecap="round" />
        <circle cx="44" cy="69.5" r="1.85" fill="#231a15" />
        <circle cx="56" cy="69.5" r="1.85" fill="#231a15" />
        <circle cx="44.7" cy="68.8" r="0.65" fill="#ffffff" />
        <circle cx="56.7" cy="68.8" r="0.65" fill="#ffffff" />
        {/* Nose & graceful smile */}
        <path d="M50 71 L48.9 75 L51.1 75.3" fill="none" stroke="#bd8669" strokeWidth="1.1" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M45.5 78.8 Q50 82 54.5 78.8" fill="none" stroke="#b23b46" strokeWidth="1.5" strokeLinecap="round" />

        {/* Leaf & gem golden tiara (zero cross) */}
        <path
          d="M35 57 L33 46 L42 52 L50 39 L58 52 L67 46 L65 57 Z"
          fill="#eab308"
          stroke="#2b211b"
          strokeWidth="1.4"
          strokeLinejoin="round"
        />
        <circle cx="33" cy="44.5" r="2.2" fill="#fffdf7" stroke="#2b211b" strokeWidth="0.9" />
        <circle cx="67" cy="44.5" r="2.2" fill="#fffdf7" stroke="#2b211b" strokeWidth="0.9" />
        <path d="M50 43.5 L53 48 L50 52.5 L47 48 Z" fill="currentColor" stroke="#fffdf7" strokeWidth="0.9" />

        {/* Lower crisp suit medallion */}
        <circle cx="50" cy="117" r="7.5" fill="#fffbf2" stroke="currentColor" strokeWidth="1.2" strokeOpacity="0.45" />
        <SvgPip suit={suit} cx={50} cy={117} size={11} />
      </g>
    )}

    {/* King (الختيار) — Distinguished bearded elder king with star/gem crown & royal cloak */}
    {value === 13 && (
      <g>
        {/* Regal cloak shoulders */}
        <path
          d="M19 122 Q23 95 50 93 Q77 95 81 122 Z"
          fill="currentColor"
          stroke="#2b211b"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
        {/* Ermine/ivory royal collar trim */}
        <path
          d="M27 98 Q36 93 50 94 Q64 93 73 98 L70 107 Q59 102 50 105 Q41 102 30 107 Z"
          fill="#fff8eb"
          stroke="#2b211b"
          strokeWidth="1.3"
          strokeLinejoin="round"
        />
        <circle cx="36" cy="100" r="1.4" fill="#2b211b" />
        <circle cx="64" cy="100" r="1.4" fill="#2b211b" />
        {/* Golden clasp */}
        <circle cx="50" cy="103" r="3.6" fill="#eab308" stroke="#2b211b" strokeWidth="1.1" />

        {/* Silver side hair */}
        <path d="M30 62 C27 72 28 84 34 89 L39 76 Z" fill="#e5e1d8" stroke="#2b211b" strokeWidth="1.4" strokeLinejoin="round" />
        <path d="M70 62 C73 72 72 84 66 89 L61 76 Z" fill="#e5e1d8" stroke="#2b211b" strokeWidth="1.4" strokeLinejoin="round" />

        {/* Face */}
        <ellipse cx="50" cy="69.5" rx="14.5" ry="15.5" fill="#f3cbb0" stroke="#2b211b" strokeWidth="1.6" />
        {/* Warm cheeks */}
        <ellipse cx="40.5" cy="72.5" rx="2.7" ry="1.6" fill="#e08976" fillOpacity="0.4" />
        <ellipse cx="59.5" cy="72.5" rx="2.7" ry="1.6" fill="#e08976" fillOpacity="0.4" />

        {/* Full distinguished silver-white beard (الختيار) */}
        <path
          d="M35 72 C34 84 39 95 50 99 C61 95 66 84 65 72 C61 76 58 77 50 77 C42 77 39 76 35 72 Z"
          fill="#f1ede4"
          stroke="#2b211b"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        {/* Subtle beard texture lines */}
        <path d="M43 85 C44 90 45 92 46 94" fill="none" stroke="#b9b0a1" strokeWidth="1.1" strokeLinecap="round" />
        <path d="M50 86 L50 95" fill="none" stroke="#b9b0a1" strokeWidth="1.1" strokeLinecap="round" />
        <path d="M57 85 C56 90 55 92 54 94" fill="none" stroke="#b9b0a1" strokeWidth="1.1" strokeLinecap="round" />

        {/* Expressive mustache */}
        <path
          d="M39 77.5 C43 74 47.5 74.5 50 76.8 C52.5 74.5 57 74 61 77.5 C57 80.5 52.5 80 50 78.2 C47.5 80 43 80.5 39 77.5 Z"
          fill="#faf7f0"
          stroke="#2b211b"
          strokeWidth="1.2"
          strokeLinejoin="round"
        />

        {/* Wise bushy brows & calm eyes */}
        <path d="M39.5 64 C42.5 61.5 46 62 47.8 64" fill="none" stroke="#f1ede4" strokeWidth="3" strokeLinecap="round" />
        <path d="M39.5 64 C42.5 61.5 46 62 47.8 64" fill="none" stroke="#2b211b" strokeWidth="1.1" strokeLinecap="round" />
        <path d="M52.2 64 C54 62 57.5 61.5 60.5 64" fill="none" stroke="#f1ede4" strokeWidth="3" strokeLinecap="round" />
        <path d="M52.2 64 C54 62 57.5 61.5 60.5 64" fill="none" stroke="#2b211b" strokeWidth="1.1" strokeLinecap="round" />
        <circle cx="44" cy="68.5" r="1.8" fill="#231a15" />
        <circle cx="56" cy="68.5" r="1.8" fill="#231a15" />
        <circle cx="44.6" cy="67.9" r="0.6" fill="#ffffff" />
        <circle cx="56.6" cy="67.9" r="0.6" fill="#ffffff" />
        {/* Nose */}
        <path d="M50 69.5 L48.3 74.2 L51.7 74.2" fill="none" stroke="#b57f61" strokeWidth="1.25" strokeLinecap="round" strokeLinejoin="round" />

        {/* Grand star & gem royal crown (zero cross!) */}
        <path
          d="M32 58 L29 44 L40 51 L50 38 L60 51 L71 44 L68 58 Z"
          fill="#eab308"
          stroke="#2b211b"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
        <rect x="31.5" y="55.5" width="37" height="5" rx="2" fill="#d99f18" stroke="#2b211b" strokeWidth="1.2" />
        {/* Rounded pearl/gem crown tips */}
        <circle cx="29" cy="43" r="2.5" fill="#fffdf7" stroke="#2b211b" strokeWidth="1" />
        <circle cx="50" cy="36.8" r="2.8" fill="currentColor" stroke="#fffdf7" strokeWidth="1" />
        <circle cx="71" cy="43" r="2.5" fill="#fffdf7" stroke="#2b211b" strokeWidth="1" />
        {/* Center band diamond */}
        <path d="M50 47 L53.5 51 L50 55 L46.5 51 Z" fill="currentColor" stroke="#fffdf7" strokeWidth="0.9" />
        <circle cx="41" cy="58" r="1.5" fill="#fffdf7" />
        <circle cx="59" cy="58" r="1.5" fill="#fffdf7" />

        {/* Lower crisp suit medallion */}
        <circle cx="50" cy="117" r="7.5" fill="#fffbf2" stroke="currentColor" strokeWidth="1.2" strokeOpacity="0.45" />
        <SvgPip suit={suit} cx={50} cy={117} size={11} />
      </g>
    )}
  </g>
);

const ARABIC = ['', 'أص', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩', '١٠', 'شب', 'بنت', 'شيخ'];
const pipSize = (v: number) => (v <= 4 ? 24 : v <= 6 ? 21 : v <= 8 ? 19 : 17);

/** The drawing on one card (value 0 is the joker), sharp at any size. The player chooses the style, see decks.ts. */
export const CardFace = memo<{ suit: CardSuit; value: number; deck: Deck }>(({ suit, value, deck }) => {
  const sham = deck === 'sham', big = deck === 'big', label = sham ? ARABIC[value] : VALUE_LABELS[value];
  if (!value) return (
    <svg viewBox="0 0 100 136" fill="currentColor" className="w-full h-full block" style={{ color: suit === 'H' ? '#d6293e' : '#5b3fc4' }} aria-hidden="true">
      <text x="50" y="29" textAnchor="middle" fontSize="30" className="pc-n">★</text>
      <g stroke="#2b211b" strokeWidth="1.8" strokeLinejoin="round">
        <path d="M22 88Q8 76 12 58q14-2 21 12 2-24 17-28 15 4 17 28 7-14 21-12 4 18-10 30z" />
        <path d="M33 70q2-24 17-28v42H34z" fill="#f2b632" />
        <circle cx="12" cy="57" r="5" fill="#f2b632" /><circle cx="50" cy="41" r="5" fill="#f2b632" /><circle cx="88" cy="57" r="5" fill="#f2b632" />
        <path d="M27 86h46q3 38-23 38T27 86z" fill="#f6d1b5" />
        <path d="M37 107q13 12 26 0-3 11-13 11t-13-11z" fill="#fff" />
        <path d="M22 122l11-7 7 11 10-6 10 6 7-11 11 7-6 9H28z" />
      </g>
      <g fill="#231a15"><circle cx="41" cy="97" r="3" /><circle cx="59" cy="97" r="3" /></g>
      <circle cx="50" cy="104" r="4.5" fill="#e5484d" />
    </svg>
  );
  return (
    <svg viewBox="0 0 100 136" fill="currentColor" className="w-full h-full block" style={{ color: `var(--card-${suit}, var(--card-${suit === 'H' || suit === 'D' ? 'red' : 'black'}))` }} aria-hidden="true">
      {deck === 'noir' && <path d="M6 13q7 0 7-7h74q0 7 7 7v110q-7 0-7 7H13q0-7-7-7z" fill="none" stroke="var(--card-line)" strokeWidth="1.4" />}
      {sham && (
        <g fill="none" stroke="var(--card-line)" strokeWidth="1.1">
          <rect x="4" y="4" width="92" height="128" rx="5" />
          <path d="M4 40Q19 40 19 26T4 12M96 40Q81 40 81 26T96 12M4 96q15 0 15 14t-15 14M96 96q-15 0-15 14t15 14" opacity=".55" />
        </g>
      )}
      <text x={big ? 40 : 50} y={big ? 50 : 29} textAnchor="middle" fontSize={big ? (value === 10 ? 50 : 58) : sham && value > 10 ? 24 : 29} letterSpacing={value === 10 && !sham ? -3 : 0} className={`font-num pc-n ${label.length > 1 && isNaN(+VALUE_LABELS[value]) ? 'word' : ''}`} fontWeight="800">{label}</text>
      {big ? (
        <>
          <g className="pc-s"><SvgPip suit={suit} cx={83} cy={19} size={22} /></g>
          <g className="pc-d"><SvgPip suit={suit} cx={50} cy={96} size={60} /></g>
        </>
      ) : (
        <>
          <g className={value < 11 ? 'pc-s' : 'pc-s court'}><SvgPip suit={suit} cx={sham ? 74 : 86} cy={sham ? 21 : 17} size={14} /></g>
          <g className="pc-d">
          {value === 1 && (
            <>
              {sham && <path d="M50 44l11 12h16v16l12 11-12 11v16H61l-11 12-11-12H23V94L11 83l12-11V56h16z" fill="var(--card-line)" fillOpacity=".16" stroke="var(--card-line)" strokeWidth="1.6" />}
              {deck === 'noir' && <circle cx="50" cy="83" r="34" fill="none" stroke="var(--card-line)" strokeWidth="1.2" strokeDasharray="1 4" strokeLinecap="round" />}
              <SvgPip suit={suit} cx={50} cy={83} size={46} />
            </>
          )}
          {PIP_LAYOUTS[value]?.map(([x, y], i) => <SvgPip key={i} suit={suit} cx={x} cy={y} size={pipSize(value)} />)}
          {value > 10 && <CourtArtwork value={value} suit={suit} />}
          </g>
        </>
      )}
    </svg>
  );
});

export const CardRenderer: React.FC<CardRendererProps> = ({
  card, selected = false, disabled = false, compact = false, dealDelayMs, staticView = false, className = '', onClick,
}) => {
  const isFaceUp = card.faceUp !== false, deck = useDeck();
  const prevFaceUpRef = useRef<boolean>(isFaceUp);
  const [flipping, setFlipping] = useState(false);

  useLayoutEffect(() => {
    if (!prevFaceUpRef.current && isFaceUp && !staticView) {
      setFlipping(true);
      const t = window.setTimeout(() => setFlipping(false), 420);
      prevFaceUpRef.current = isFaceUp;
      return () => window.clearTimeout(t);
    }
    prevFaceUpRef.current = isFaceUp;
  }, [isFaceUp, staticView]);

  const sizeClass = compact ? 'w-full h-full' : 'w-14 sm:w-[68px] aspect-[100/136]', dealt = dealDelayMs !== undefined;
  const style = dealt ? { animationDelay: `${dealDelayMs}ms` } : undefined;
  if (!isFaceUp) return <div onClick={onClick} style={style} className={`card-back-pattern relative rounded-md select-none ${sizeClass} ${dealt ? 'card-deal-in' : ''} ${className}`} />;
  return (
    <div className={`card-3d-stage relative ${sizeClass} ${dealt ? 'card-deal-in' : ''} ${className}`} style={style}>
      <div onClick={onClick} role={onClick ? 'button' : undefined} tabIndex={onClick && !disabled ? 0 : undefined} aria-label={`${VALUE_LABELS[card.value]} ${SUIT_NAMES[card.suit]}`} className={`relative w-full h-full ${flipping ? 'card-3d-flip' : ''}`} style={{ transformStyle: 'preserve-3d' }}>
        <div className={`card-3d-face card-front relative w-full h-full rounded-md select-none overflow-hidden ${selected ? 'ring-2 ring-[var(--arcade-primary)] card-paper-lifted' : ''} ${disabled ? 'opacity-45 cursor-not-allowed' : onClick ? 'cursor-pointer' : ''}`}>
          <CardFace suit={card.suit} value={card.value} deck={deck} />
        </div>
        {flipping && <div className="card-3d-face card-3d-back card-back-pattern absolute inset-0 rounded-md" />}
      </div>
    </div>
  );
};
