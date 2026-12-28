import React, { useState, useEffect, useRef } from 'react';
import { soundFx } from '../utils/audio';
import { saveGameState, loadGameState, recordGameStats } from '../utils/storage';
import { RotateCcw, Trophy } from 'lucide-react';
import { Language } from '../types/arcade';

interface MemoryCard {
  id: number;
  symbol: string;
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
}

const RETRO_SYMBOLS = [
  '★', '◆', '♠', '♥', '♣', '♦', '▲', '●',
  '■', '♫', '☀', '☾', '⚡', '✿', '☯', '✦',
];

function generateMemoryCards(count: number): MemoryCard[] {
  const numPairs = count / 2;
  const chosenSymbols = RETRO_SYMBOLS.slice(0, numPairs);
  const cardList: MemoryCard[] = [];

  chosenSymbols.forEach((sym, idx) => {
    cardList.push({ id: idx * 2, symbol: sym, isFlipped: false, isMatched: false });
    cardList.push({ id: idx * 2 + 1, symbol: sym, isFlipped: false, isMatched: false });
  });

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
    if (saved && saved.cards && saved.cards.length > 0) return saved;
    return {
      cards: generateMemoryCards(16),
      flippedIndices: [],
      moves: 0,
      matchedPairs: 0,
      totalPairs: 8,
      elapsedSeconds: 0,
      isWon: false,
      gridSize: 16,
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
      const isMatch = newCards[idx1].symbol === newCards[idx2].symbol;
      const nextMoves = state.moves + 1;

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
              soundFx.playVictory();
              recordGameStats(
                'memory',
                Math.max(10, 1000 - nextMoves * 20 - prev.elapsedSeconds * 5),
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
        }, 350);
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
        }, 800);
      }
    }

    setState((prev) => ({ ...prev, cards: newCards, flippedIndices: newFlipped }));
  };

  const resetGame = (size: 16 | 24 = state.gridSize) => {
    clearFlipTimer();
    soundFx.playBeep(440, 0.08);
    setState({
      cards: generateMemoryCards(size),
      flippedIndices: [],
      moves: 0,
      matchedPairs: 0,
      totalPairs: size / 2,
      elapsedSeconds: 0,
      isWon: false,
      gridSize: size,
    });
  };

  const formatTime = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  return (
    <div className="flex flex-col gap-3 font-mono text-sm max-w-xl mx-auto w-full select-none" dir={ar ? 'rtl' : 'ltr'}>
      {/* Top Bar */}
      <div className="arcade-panel flex flex-wrap items-center justify-between gap-2 p-2.5 rounded text-xs">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => resetGame()}
            className="arcade-btn-primary flex items-center gap-1 px-3 py-1.5 rounded text-xs"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{ar ? 'جديد' : 'New Game'}</span>
          </button>
          <div className="flex items-center gap-1">
            {([16, 24] as const).map((sz) => (
              <button
                key={sz}
                type="button"
                onClick={() => resetGame(sz)}
                className={`px-2 py-1 rounded text-[11px] font-bold ${
                  state.gridSize === sz ? 'arcade-btn-primary' : 'arcade-btn'
                }`}
              >
                {sz === 16 ? '4×4' : '4×6'}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-3 tabular-nums">
          <span><span className="arcade-muted">{ar ? 'الأزواج:' : 'Pairs:'} </span><strong className="arcade-accent">{state.matchedPairs}/{state.totalPairs}</strong></span>
          <span><span className="arcade-muted">{ar ? 'الحركات:' : 'Moves:'} </span><strong>{state.moves}</strong></span>
          <span><strong>{formatTime(state.elapsedSeconds)}</strong></span>
        </div>
      </div>

      {/* Grid */}
      <div className="flex justify-center">
        <div
          className={`grid gap-2 sm:gap-2.5 p-3 sm:p-4 rounded-lg border-2 shadow-xl ${
            state.gridSize === 16 ? 'grid-cols-4' : 'grid-cols-4 sm:grid-cols-6'
          }`}
          style={{
            backgroundColor: 'var(--arcade-bg)',
            borderColor: 'var(--arcade-border)',
          }}
        >
          {state.cards.map((card, index) => {
            const isRevealed = card.isFlipped || card.isMatched;

            return (
              <button
                key={card.id}
                type="button"
                onClick={() => handleCardClick(index)}
                disabled={card.isMatched}
                className={`w-14 sm:w-16 h-16 sm:h-20 rounded-md border-2 flex items-center justify-center transition-transform active:scale-95 ${
                  !isRevealed ? 'card-back-pattern cursor-pointer' : ''
                }`}
                style={
                  card.isMatched
                    ? {
                        backgroundColor: 'var(--arcade-surface-alt)',
                        borderColor: 'var(--arcade-primary)',
                        color: 'var(--arcade-primary)',
                        opacity: 0.72,
                      }
                    : isRevealed
                    ? {
                        backgroundColor: 'var(--card-face)',
                        borderColor: 'var(--arcade-primary)',
                        color: 'var(--card-black)',
                      }
                    : undefined
                }
              >
                {isRevealed ? (
                  <span className="text-2xl sm:text-3xl leading-none font-bold">{card.symbol}</span>
                ) : (
                  <span
                    className="text-xs font-bold px-1.5 py-0.5 rounded"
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

      {/* Controls hint */}
      <div className="arcade-panel rounded px-3 py-2 text-[11px] arcade-muted text-center">
        {ar
          ? 'انقر على بطاقتين متتاليتين لكشف الرموز ومطابقة كل زوج بأقل عدد من الحركات.'
          : 'Tap two cards to reveal their symbols and match every pair in the fewest moves.'}
      </div>

      {state.isWon && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 text-center">
          <div className="arcade-mother-board rounded-lg p-6 max-w-sm w-full shadow-2xl">
            <Trophy className="w-12 h-12 mx-auto mb-3" style={{ color: 'var(--arcade-warn)' }} />
            <h3 className="text-xl font-bold mb-2">
              {ar ? 'مبروك! طابقت جميع البطاقات' : 'All Pairs Matched!'}
            </h3>
            <div className="arcade-panel rounded p-3 text-xs flex justify-around tabular-nums mb-4">
              <span>{ar ? 'الحركات:' : 'Moves:'} <strong className="arcade-accent">{state.moves}</strong></span>
              <span>{ar ? 'الوقت:' : 'Time:'} <strong>{formatTime(state.elapsedSeconds)}</strong></span>
            </div>
            <button
              type="button"
              onClick={() => resetGame()}
              className="arcade-btn-primary w-full py-2.5 rounded text-sm"
            >
              {ar ? 'جولة جديدة' : 'Play Again'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
