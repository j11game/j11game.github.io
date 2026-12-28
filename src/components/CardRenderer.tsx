import React from 'react';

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
export const SuitIcon: React.FC<{ suit: CardSuit; className?: string }> = ({ suit, className = 'w-3 h-3' }) => {
  switch (suit) {
    case 'H':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" />
        </svg>
      );
    case 'D':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M12 2L4.2 12 12 22l7.8-10L12 2z" />
        </svg>
      );
    case 'S':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M12 2C9.5 6.2 3 9.7 3 14.2 3 16.9 5.1 19 7.8 19c1.6 0 2.9-.7 3.7-1.9l-.6 3.5c-.1.4.2.9.6.9h1c.4 0 .7-.4.6-.9l-.6-3.5c.8 1.2 2.1 1.9 3.7 1.9 2.7 0 4.8-2.1 4.8-4.8C21 9.7 14.5 6.2 12 2z" />
        </svg>
      );
    case 'C':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <circle cx="12" cy="7.2" r="4.3" />
          <circle cx="7.4" cy="13.2" r="4.1" />
          <circle cx="16.6" cy="13.2" r="4.1" />
          <path d="M10.4 13.5h3.2l.8 7.6c0 .5-.4.9-.9.9h-3c-.5 0-.9-.4-.9-.9l.8-7.6z" />
        </svg>
      );
  }
};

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
const SvgPip: React.FC<{ suit: CardSuit; cx: number; cy: number; size: number }> = ({ suit, cx, cy, size }) => {
  const s = size / 24;
  return (
    <g transform={`translate(${cx - 12 * s}, ${cy - 12 * s}) scale(${s})`}>
      {suit === 'H' && (
        <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" />
      )}
      {suit === 'D' && <path d="M12 2L4.2 12 12 22l7.8-10L12 2z" />}
      {suit === 'S' && (
        <path d="M12 2C9.5 6.2 3 9.7 3 14.2 3 16.9 5.1 19 7.8 19c1.6 0 2.9-.7 3.7-1.9l-.6 3.5c-.1.4.2.9.6.9h1c.4 0 .7-.4.6-.9l-.6-3.5c.8 1.2 2.1 1.9 3.7 1.9 2.7 0 4.8-2.1 4.8-4.8C21 9.7 14.5 6.2 12 2z" />
      )}
      {suit === 'C' && (
        <>
          <circle cx="12" cy="7.2" r="4.3" />
          <circle cx="7.4" cy="13.2" r="4.1" />
          <circle cx="16.6" cy="13.2" r="4.1" />
          <path d="M10.4 13.5h3.2l.8 7.6c0 .5-.4.9-.9.9h-3c-.5 0-.9-.4-.9-.9l.8-7.6z" />
        </>
      )}
    </g>
  );
};

// Lightweight crisp inline SVG emblems for Jack, Queen, and King (all upright, zero images)
const CourtArtwork: React.FC<{ value: number; suit: CardSuit }> = ({ value, suit }) => (
  <g transform="translate(0, 7)">
    <rect x="14" y="34" width="72" height="82" rx="6" fill="none" stroke="currentColor" strokeWidth="2" strokeOpacity="0.28" />
    <rect x="18" y="38" width="64" height="74" rx="4" fill="currentColor" fillOpacity="0.06" />

    {value === 11 && (
      <g>
        <path d="M50 48L68 55v16c0 12-8 20-18 24-10-4-18-12-18-24V55l18-7z" fill="currentColor" fillOpacity="0.16" stroke="currentColor" strokeWidth="2.8" strokeLinejoin="round" />
        <path d="M50 53v36M38 66h24" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" />
        <SvgPip suit={suit} cx={50} cy={103} size={18} />
      </g>
    )}

    {value === 12 && (
      <g>
        <path d="M29 84L26 57l14 13 10-20 10 20 14-13-3 27H29z" fill="currentColor" fillOpacity="0.18" stroke="currentColor" strokeWidth="2.8" strokeLinejoin="round" />
        <circle cx="26" cy="54" r="3.4" />
        <circle cx="50" cy="46" r="3.8" />
        <circle cx="74" cy="54" r="3.4" />
        <rect x="29" y="84" width="42" height="5" rx="2" />
        <SvgPip suit={suit} cx={50} cy={102} size={18} />
      </g>
    )}

    {value === 13 && (
      <g>
        <path d="M26 84L24 58l14 12 12-18 12 18 14-12-2 26H26z" fill="currentColor" fillOpacity="0.22" stroke="currentColor" strokeWidth="3" strokeLinejoin="round" />
        <path d="M50 40v12M45 45h10" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
        <rect x="26" y="84" width="48" height="6" rx="2" />
        <SvgPip suit={suit} cx={50} cy={103} size={19} />
      </g>
    )}
  </g>
);

export const CardRenderer: React.FC<CardRendererProps> = ({
  card,
  selected = false,
  disabled = false,
  compact = false,
  className = '',
  onClick,
}) => {
  const isRed = card.suit === 'H' || card.suit === 'D';
  const valLabel = VALUE_LABELS[card.value] || String(card.value);

  // Face-down card back
  if (card.faceUp === false) {
    return (
      <div
        onClick={onClick}
        className={`card-back-pattern relative rounded-md shadow-sm select-none ${
          compact ? 'w-full h-full' : 'w-14 sm:w-16 h-20 sm:h-24'
        } ${className}`}
      />
    );
  }

  return (
    <div
      onClick={onClick}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick && !disabled ? 0 : undefined}
      aria-label={`${valLabel} of ${card.suit}`}
      style={{
        backgroundColor: 'var(--card-face)',
        color: isRed ? 'var(--card-red)' : 'var(--card-black)',
        borderColor: selected ? 'var(--arcade-primary)' : 'color-mix(in srgb, var(--arcade-border) 65%, #999)',
      }}
      className={`relative rounded-md border shadow-md select-none overflow-hidden transition-transform duration-150 ${
        compact ? 'w-full h-full' : 'w-14 sm:w-[68px] h-20 sm:h-[94px]'
      } ${selected ? 'ring-2 ring-[var(--arcade-primary)] -translate-y-1' : ''} ${
        disabled ? 'opacity-40 cursor-not-allowed' : onClick ? 'cursor-pointer' : ''
      } ${className}`}
    >
      {/* Big bold upright rank number only — no cramped corner suit icon */}
      <div className="absolute top-0 inset-x-0 flex items-center justify-center pt-1 leading-none z-10 font-mono font-extrabold tracking-tight">
        <span className={compact ? 'text-[17px] sm:text-[21px]' : 'text-lg sm:text-[23px]'}>{valLabel}</span>
      </div>

      {/* Accurate Upright Vector Card Face (no inverted bottom indices!) */}
      <svg
        viewBox="0 0 100 136"
        fill="currentColor"
        className="w-full h-full block"
        preserveAspectRatio="xMidYMid meet"
        aria-hidden="true"
      >
        {card.value === 1 && (
          <g>
            <SvgPip suit={card.suit} cx={50} cy={83} size={46} />
          </g>
        )}

        {card.value >= 2 && card.value <= 10 && (
          <g>
            {PIP_LAYOUTS[card.value].map(([px, py], i) => (
              <SvgPip
                key={i}
                suit={card.suit}
                cx={px}
                cy={py}
                size={card.value <= 4 ? 24 : card.value <= 6 ? 21 : card.value <= 8 ? 19 : 17}
              />
            ))}
          </g>
        )}

        {card.value >= 11 && <CourtArtwork value={card.value} suit={card.suit} />}
      </svg>
    </div>
  );
};
