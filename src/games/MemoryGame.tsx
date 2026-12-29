import React, { useState, useEffect, useRef } from 'react';
import { soundFx } from '../utils/audio';
import { saveGameState, loadGameState, recordGameStats } from '../utils/storage';
import { RotateCcw } from 'lucide-react';
import { Language } from '../types/arcade';
import { VictoryOverlay } from '../components/VictoryOverlay';

type MemoryLevel = 'easy' | 'medium' | 'hard';

interface MemoryCard {
  id: number;
  symbol: string;
  color: string;
  isFlipped: boolean;
  isMatched: boolean;
}

interface MemoryState {
  cards: MemoryCard[];
  flippedIndices: number[];
  moves: number;
  matchedPairs: number;
  totalPairs: number;
  elapsedSeconds: number;
  isWon: boolean;
  gridSize: 16 | 24;
  level: MemoryLevel;
}

const EASY_SYMBOLS: { symbol: string; color: string }[] = [
  { symbol: '★', color: '#d97706' }, // Gold
  { symbol: '♥', color: '#dc2626' }, // Ruby
  { symbol: '♣', color: '#059669' }, // Emerald
  { symbol: '◆', color: '#2563eb' }, // Sapphire
  { symbol: '✿', color: '#db2777' }, // Rose
  { symbol: '☾', color: '#7c3aed' }, // Violet
  { symbol: '⚡', color: '#0891b2' }, // Cyan
  { symbol: '☀', color: '#ea580c' }, // Amber
  { symbol: '♫', color: '#0d9488' }, // Teal
  { symbol: '●', color: '#e11d48' }, // Crimson
  { symbol: '▲', color: '#4f46e5' }, // Indigo
  { symbol: '■', color: '#65a30d' }, // Lime
];

const MEDIUM_SYMBOLS: string[] = [
  '★', '◆', '♠', '♥', '♣', '♦', '▲', '●',
  '■', '♫', '☀', '☾', '⚡', '✿', '☯', '✦',
];

// Pure monochrome look-alike geometric glyphs for a real visual memory challenge
const HARD_SYMBOLS: string[] = [
  '◇', '◆', '○', '◎', '△', '▲', '□', '■',
  '⊕', '⊗', '⬡', '⬢', '☆', '★', '◩', '◪',
];

function generateMemoryCards(count: number, level: MemoryLevel): MemoryCard[] {
  const numPairs = count / 2;
  const cardList: MemoryCard[] = [];

  for (let idx = 0; idx < numPairs; idx++) {
    let symbol = '★';
    let color = 'var(--card-black)';

    if (level === 'easy') {
      const item = EASY_SYMBOLS[idx % EASY_SYMBOLS.length];
      symbol = item.symbol;
      color = item.color;
    } else if (level === 'medium') {
      symbol = MEDIUM_SYMBOLS[idx % MEDIUM_SYMBOLS.length];
      color = 'var(--card-black)';
    } else {
      symbol = HARD_SYMBOLS[idx % HARD_SYMBOLS.length];
      color = '#111111';
    }

    cardList.push({ id: idx * 2, symbol, color, isFlipped: false, isMatched: false });
    cardList.push({ id: idx * 2 + 1, symbol, color, isFlipped: false, isMatched: false });
  }

  for (let i = cardList.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [cardList[i], cardList[j]] = [cardList[j], cardList[i]];
  }
  return cardList;
}

interface MemoryProps {
  lang: Language;
}

export const MemoryGame: React.FC<MemoryProps> = ({ lang }) => {
  const ar = lang === 'ar';

  const [state, setState] = useState<MemoryState>(() => {
    const saved = loadGameState<MemoryState>('memory');
    if (saved && saved.cards && saved.cards.length > 0) {
      const level: MemoryLevel =
        saved.level === 'easy' || saved.level === 'medium' || saved.level === 'hard'
          ? saved.level
          : 'medium';
      return {
        ...saved,
        level,
        cards: saved.cards.map((c) => ({
          ...c,
          color: c.color || (level === 'hard' ? '#111111' : 'var(--card-black)'),
        })),
      };
    }
    return {
      cards: generateMemoryCards(16, 'medium'),
      flippedIndices: [],
      moves: 0,
      matchedPairs: 0,
      totalPairs: 8,
      elapsedSeconds: 0,
      isWon: false,
      gridSize: 16,
      level: 'medium',
    };
  });

  const flipTimerRef = useRef<number | null>(null);

  const clearFlipTimer = () => {
    if (flipTimerRef.current !== null) {
      window.clearTimeout(flipTimerRef.current);
      flipTimerRef.current = null;
    }
  };

  useEffect(() => () => clearFlipTimer(), []);

  useEffect(() => {
    if (state.isWon) return;
    const timer = window.setInterval(() => {
      setState((prev) => ({ ...prev, elapsedSeconds: prev.elapsedSeconds + 1 }));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [state.isWon]);

  useEffect(() => {
    saveGameState('memory', state);
  }, [state]);

  const handleCardClick = (index: number) => {
    if (state.isWon || state.flippedIndices.length >= 2) return;
    const card = state.cards[index];
    if (card.isFlipped || card.isMatched) return;

    soundFx.playCardFlip();
    const newFlipped = [...state.flippedIndices, index];
    const newCards = state.cards.map((c, i) => (i === index ? { ...c, isFlipped: true } : c));

    if (newFlipped.length === 2) {
      const [idx1, idx2] = newFlipped;
      const isMatch =
        newCards[idx1].symbol === newCards[idx2].symbol &&
        newCards[idx1].color === newCards[idx2].color;
      const nextMoves = state.moves + 1;
      const mismatchDelay = state.level === 'hard' ? 560 : state.level === 'easy' ? 900 : 750;
      const levelBonus = state.level === 'hard' ? 300 : state.level === 'medium' ? 120 : 0;

      clearFlipTimer();
      if (isMatch) {
        soundFx.playMatch();
        flipTimerRef.current = window.setTimeout(() => {
          setState((prev) => {
            const updated = prev.cards.map((c, i) =>
              i === idx1 || i === idx2 ? { ...c, isMatched: true } : c
            );
            const matches = prev.matchedPairs + 1;
            const won = matches === prev.totalPairs;
            if (won) {
              recordGameStats(
                'memory',
                Math.max(10, 1000 + levelBonus - nextMoves * 20 - prev.elapsedSeconds * 5),
                true
              );
            }
            return {
              ...prev,
              cards: updated,
              flippedIndices: [],
              moves: nextMoves,
              matchedPairs: matches,
              isWon: won,
            };
          });
          flipTimerRef.current = null;
        }, 320);
      } else {
        flipTimerRef.current = window.setTimeout(() => {
          setState((prev) => ({
            ...prev,
            cards: prev.cards.map((c, i) =>
              i === idx1 || i === idx2 ? { ...c, isFlipped: false } : c
            ),
            flippedIndices: [],
            moves: nextMoves,
          }));
          flipTimerRef.current = null;
        }, mismatchDelay);
      }
    }

    setState((prev) => ({ ...prev, cards: newCards, flippedIndices: newFlipped }));
  };

  const resetGame = (
    size: 16 | 24 = state.gridSize,
    level: MemoryLevel = state.level
  ) => {
    clearFlipTimer();
    soundFx.playBeep(level === 'hard' ? 620 : level === 'medium' ? 500 : 420, 0.06, 'triangle');
    setState({
      cards: generateMemoryCards(size, level),
      flippedIndices: [],
      moves: 0,
      matchedPairs: 0,
      totalPairs: size / 2,
      elapsedSeconds: 0,
      isWon: false,
      gridSize: size,
      level,
    });
  };

  const formatTime = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  const levelMeta: Record<MemoryLevel, { en: string; ar: string }> = {
    easy: { en: 'Easy', ar: 'سهل' },
    medium: { en: 'Medium', ar: 'متوسط' },
    hard: { en: 'Hard', ar: 'صعب' },
  };

  return (
    <div className="flex flex-col gap-3 text-sm max-w-xl mx-auto w-full select-none" dir={ar ? 'rtl' : 'ltr'}>
      <i hidden data-score>{state.matchedPairs}</i>
      {/* Top Bar */}
      <div className="arcade-panel flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-2xl text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => resetGame(state.gridSize, state.level)}
            className="arcade-btn-primary flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{ar ? 'جديد' : 'New'}</span>
          </button>

          {/* Grid size */}
          <div className="arcade-well flex items-center gap-1 p-1 rounded-xl" dir="ltr">
            {([16, 24] as const).map((sz) => (
              <button
                key={sz}
                type="button"
                onClick={() => resetGame(sz, state.level)}
                className={`px-2 py-1 rounded-lg text-[11px] font-bold font-num cursor-pointer ${
                  state.gridSize === sz ? 'arcade-btn-primary' : 'opacity-75 hover:opacity-100'
                }`}
              >
                {sz === 16 ? '4×4' : '4×6'}
              </button>
            ))}
          </div>

          {/* Difficulty: Easy (colored) · Medium (classic) · Hard (black similar glyphs) */}
          <div className="arcade-well flex items-center gap-1 p-1 rounded-xl">
            {(['easy', 'medium', 'hard'] as MemoryLevel[]).map((lvl) => {
              const active = state.level === lvl;
              return (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => resetGame(state.gridSize, lvl)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer ${
                    active ? 'arcade-btn-primary' : 'opacity-75 hover:opacity-100'
                  }`}
                >
                  <span
                    className="w-2 h-2 rounded-full inline-block"
                    style={{
                      background:
                        lvl === 'easy'
                          ? 'linear-gradient(135deg, #f43f5e, #facc15, #38bdf8)'
                          : lvl === 'medium'
                            ? 'var(--arcade-primary)'
                            : '#111111',
                      boxShadow: lvl === 'hard' ? '0 0 0 1px rgba(255,255,255,0.45)' : undefined,
                    }}
                  />
                  <span>{ar ? levelMeta[lvl].ar : levelMeta[lvl].en}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex items-center gap-3 font-num">
          <span>
            <span className="arcade-muted">{ar ? 'الأزواج:' : 'Pairs:'} </span>
            <strong className="arcade-accent">{state.matchedPairs}/{state.totalPairs}</strong>
          </span>
          <span>
            <span className="arcade-muted">{ar ? 'الحركات:' : 'Moves:'} </span>
            <strong>{state.moves}</strong>
          </span>
          <span><strong>{formatTime(state.elapsedSeconds)}</strong></span>
        </div>
      </div>

      {/* Grid */}
      <div className="flex justify-center">
        <div
          className={`grid gap-2 sm:gap-2.5 p-3 sm:p-4 rounded-2xl border-2 shadow-xl ${
            state.gridSize === 16 ? 'grid-cols-4' : 'grid-cols-4 sm:grid-cols-6'
          }`}
          style={{
            backgroundColor: 'var(--arcade-bg)',
            borderColor: 'var(--arcade-border)',
          }}
          dir="ltr"
        >
          {state.cards.map((card, index) => {
            const isRevealed = card.isFlipped || card.isMatched;

            return (
              <button
                key={card.id}
                type="button"
                onClick={() => handleCardClick(index)}
                disabled={card.isMatched}
                className={`w-14 sm:w-16 h-16 sm:h-20 rounded-xl border-2 flex items-center justify-center transition-all duration-150 active:scale-95 ${
                  !isRevealed ? 'card-back-pattern cursor-pointer hover:scale-[1.03]' : ''
                }`}
                style={
                  card.isMatched
                    ? {
                        backgroundColor: state.level === 'medium' ? 'var(--arcade-surface-alt)' : '#f8fafc',
                        borderColor: state.level === 'easy' ? card.color : state.level === 'hard' ? '#111827' : 'var(--arcade-primary)',
                        color: state.level === 'hard' ? '#111111' : card.color,
                        opacity: state.level === 'hard' ? 0.62 : 0.72,
                      }
                    : isRevealed
                    ? {
                        backgroundColor: state.level === 'hard' ? '#f8fafc' : 'var(--card-face)',
                        borderColor:
                          state.level === 'easy'
                            ? card.color
                            : state.level === 'hard'
                              ? '#111827'
                              : 'var(--arcade-primary)',
                        color: state.level === 'hard' ? '#0f172a' : card.color,
                        boxShadow:
                          state.level === 'easy'
                            ? `0 4px 14px -4px ${card.color}66`
                            : undefined,
                      }
                    : undefined
                }
              >
                {isRevealed ? (
                  <span
                    className={`leading-none font-bold ${
                      state.level === 'hard' ? 'text-2xl sm:text-3xl tracking-tight' : 'text-2xl sm:text-3xl'
                    }`}
                  >
                    {card.symbol}
                  </span>
                ) : (
                  <span
                    className="text-xs font-bold px-1.5 py-0.5 rounded-lg"
                    style={{ backgroundColor: 'var(--arcade-surface)', color: 'var(--arcade-primary)' }}
                  >
                    ?
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Mode description strip */}
      <div className="arcade-panel rounded-xl px-3 py-2 text-[11px] arcade-muted text-center">
        {state.level === 'easy'
          ? ar
            ? 'سهل: أشكال واضحة بألوان زاهية مميزة لكل زوج.'
            : 'Easy: Distinct brightly colored shapes for every pair.'
          : state.level === 'medium'
            ? ar
              ? 'متوسط: الأشكال الكلاسيكية بلون موحّد.'
              : 'Medium: Classic monochrome symbols matching standard difficulty.'
            : ar
              ? 'صعب: أشكال هندسية متقاربة باللون الأسود فقط مع وقت إخفاء أسرع!'
              : 'Hard: Pure black look-alike geometric glyphs with faster flip-back!'}
      </div>

      {state.isWon && (
        <VictoryOverlay
          gameId="memory"
          headline={ar ? 'ذاكرة حديدية! ✦' : 'PERFECT! ✦'}
          score={state.moves}
          subline={`${ar ? levelMeta[state.level].ar : levelMeta[state.level].en} · ${formatTime(state.elapsedSeconds)}`}
          onReplay={() => resetGame(state.gridSize, state.level)}
          replayLabel={ar ? 'جولة جديدة' : 'Play Again'}
        />
      )}
    </div>
  );
};
