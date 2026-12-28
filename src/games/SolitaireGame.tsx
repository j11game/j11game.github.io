import React, { useState, useEffect, useCallback } from 'react';
import { soundFx } from '../utils/audio';
import { saveGameState, loadGameState, recordGameStats } from '../utils/storage';
import { RotateCcw, Play, Trophy, Undo2 } from 'lucide-react';
import { Language } from '../types/arcade';
import { CardRenderer, SuitIcon, type CardSuit, type SolitaireCard } from '../components/CardRenderer';

export type { CardSuit, SolitaireCard };

interface SolitaireState {
  stock: SolitaireCard[];
  waste: SolitaireCard[];
  foundations: SolitaireCard[][];
  tableau: SolitaireCard[][];
  score: number;
  moves: number;
  elapsedSeconds: number;
  isWon: boolean;
}

const FOUNDATION_SUITS: CardSuit[] = ['S', 'H', 'D', 'C'];

function isRedSuit(suit: CardSuit): boolean {
  return suit === 'H' || suit === 'D';
}

function createDeck(): SolitaireCard[] {
  const suits: CardSuit[] = ['S', 'H', 'D', 'C'];
  const deck: SolitaireCard[] = [];
  for (const suit of suits) {
    for (let v = 1; v <= 13; v++) {
      deck.push({
        id: `${suit}_${v}_${Math.random().toString(36).slice(2, 6)}`,
        suit,
        value: v,
        faceUp: false,
      });
    }
  }
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

function dealNewGame(): SolitaireState {
  const deck = createDeck();
  const tableau: SolitaireCard[][] = [[], [], [], [], [], [], []];

  for (let col = 0; col < 7; col++) {
    for (let row = 0; row <= col; row++) {
      const card = deck.pop()!;
      if (row === col) card.faceUp = true;
      tableau[col].push(card);
    }
  }

  return {
    stock: deck,
    waste: [],
    foundations: [[], [], [], []],
    tableau,
    score: 0,
    moves: 0,
    elapsedSeconds: 0,
    isWon: false,
  };
}

interface SolitaireProps {
  lang: Language;
}

export const SolitaireGame: React.FC<SolitaireProps> = ({ lang }) => {
  const ar = lang === 'ar';

  const [gameState, setGameState] = useState<SolitaireState>(() => {
    const saved = loadGameState<SolitaireState>('solitaire');
    if (saved && saved.stock && saved.tableau && saved.tableau.length === 7) {
      return saved;
    }
    return dealNewGame();
  });

  const [history, setHistory] = useState<SolitaireState[]>([]);
  const [selectedCard, setSelectedCard] = useState<{
    card: SolitaireCard;
    source: 'waste' | 'tableau' | 'foundation';
    colIndex?: number;
    cardIndex?: number;
  } | null>(null);

  useEffect(() => {
    if (gameState.isWon) return;
    const timer = setInterval(() => {
      setGameState((prev) => ({
        ...prev,
        elapsedSeconds: prev.elapsedSeconds + 1,
      }));
    }, 1000);
    return () => clearInterval(timer);
  }, [gameState.isWon]);

  useEffect(() => {
    saveGameState('solitaire', gameState);
  }, [gameState]);

  useEffect(() => {
    if (!gameState.isWon) {
      const total = gameState.foundations.reduce((sum, pile) => sum + pile.length, 0);
      if (total === 52) {
        soundFx.playVictory();
        recordGameStats('solitaire', gameState.score + 500, true);
        setGameState((prev) => ({ ...prev, isWon: true }));
      }
    }
  }, [gameState.foundations, gameState.isWon, gameState.score]);

  const pushHistory = useCallback(() => {
    setHistory((prev) => [...prev.slice(-19), JSON.parse(JSON.stringify(gameState))]);
  }, [gameState]);

  const handleUndo = () => {
    if (history.length === 0) return;
    soundFx.playCardFlip();
    const prev = history[history.length - 1];
    setHistory((h) => h.slice(0, -1));
    setGameState(prev);
    setSelectedCard(null);
  };

  const handleDrawStock = () => {
    soundFx.playCardFlip();
    pushHistory();
    setSelectedCard(null);

    setGameState((prev) => {
      if (prev.stock.length === 0) {
        if (prev.waste.length === 0) return prev;
        const newStock = prev.waste.map((c) => ({ ...c, faceUp: false })).reverse();
        return { ...prev, stock: newStock, waste: [], moves: prev.moves + 1 };
      }
      const stock = [...prev.stock];
      const drawn = { ...stock.pop()!, faceUp: true };
      return {
        ...prev,
        stock,
        waste: [...prev.waste, drawn],
        moves: prev.moves + 1,
      };
    });
  };

  const canMoveToFoundation = (card: SolitaireCard, fIdx: number, foundations: SolitaireCard[][]): boolean => {
    const pile = foundations[fIdx];
    if (pile.length === 0) return card.value === 1;
    const top = pile[pile.length - 1];
    return top.suit === card.suit && top.value + 1 === card.value;
  };

  const canMoveToTableau = (card: SolitaireCard, targetCol: SolitaireCard[]): boolean => {
    if (targetCol.length === 0) return card.value === 13;
    const top = targetCol[targetCol.length - 1];
    if (!top.faceUp) return false;
    return isRedSuit(top.suit) !== isRedSuit(card.suit) && top.value - 1 === card.value;
  };

  const tryAutoMoveToFoundation = (
    card: SolitaireCard,
    source: 'waste' | 'tableau',
    colIndex?: number
  ): boolean => {
    for (let fIdx = 0; fIdx < 4; fIdx++) {
      if (canMoveToFoundation(card, fIdx, gameState.foundations)) {
        pushHistory();
        soundFx.playCardPlace();
        setGameState((prev) => {
          const foundations = prev.foundations.map((f, i) => (i === fIdx ? [...f, card] : [...f]));
          let waste = [...prev.waste];
          const tableau = prev.tableau.map((col) => [...col]);
          let flipBonus = 0;

          if (source === 'waste') {
            waste = waste.slice(0, -1);
          } else if (source === 'tableau' && colIndex !== undefined) {
            tableau[colIndex].pop();
            if (tableau[colIndex].length > 0 && !tableau[colIndex][tableau[colIndex].length - 1].faceUp) {
              tableau[colIndex][tableau[colIndex].length - 1].faceUp = true;
              flipBonus = 5;
            }
          }

          return {
            ...prev,
            foundations,
            waste,
            tableau,
            score: prev.score + 10 + flipBonus,
            moves: prev.moves + 1,
          };
        });
        setSelectedCard(null);
        return true;
      }
    }
    return false;
  };

  const executeMoveToTableau = (targetColIdx: number) => {
    if (!selectedCard) return;
    pushHistory();
    soundFx.playCardPlace();

    setGameState((prev) => {
      let movingCards: SolitaireCard[] = [];
      let waste = [...prev.waste];
      const tableau = prev.tableau.map((c) => [...c]);
      const foundations = prev.foundations.map((f) => [...f]);
      let flipBonus = 0;

      if (selectedCard.source === 'waste') {
        movingCards = [waste.pop()!];
      } else if (
        selectedCard.source === 'tableau' &&
        selectedCard.colIndex !== undefined &&
        selectedCard.cardIndex !== undefined
      ) {
        const sourceCol = tableau[selectedCard.colIndex];
        movingCards = sourceCol.splice(selectedCard.cardIndex);
        if (sourceCol.length > 0 && !sourceCol[sourceCol.length - 1].faceUp) {
          sourceCol[sourceCol.length - 1].faceUp = true;
          flipBonus = 5;
        }
      } else if (selectedCard.source === 'foundation' && selectedCard.colIndex !== undefined) {
        movingCards = [foundations[selectedCard.colIndex].pop()!];
      }

      tableau[targetColIdx].push(...movingCards);

      return {
        ...prev,
        waste,
        tableau,
        foundations,
        moves: prev.moves + 1,
        score: prev.score + 5 + flipBonus,
      };
    });

    setSelectedCard(null);
  };

  const handleWasteClick = () => {
    if (gameState.waste.length === 0) return;
    const top = gameState.waste[gameState.waste.length - 1];

    if (selectedCard?.source === 'waste') {
      if (!tryAutoMoveToFoundation(top, 'waste')) {
        setSelectedCard(null);
      }
      return;
    }

    if (tryAutoMoveToFoundation(top, 'waste')) return;

    soundFx.playCardFlip();
    setSelectedCard({ card: top, source: 'waste' });
  };

  const handleTableauClick = (colIdx: number, cardIdx?: number) => {
    const col = gameState.tableau[colIdx];

    if (col.length === 0) {
      if (selectedCard && selectedCard.card.value === 13) {
        executeMoveToTableau(colIdx);
      }
      return;
    }

    if (cardIdx === undefined) {
      if (selectedCard && canMoveToTableau(selectedCard.card, col)) {
        executeMoveToTableau(colIdx);
      }
      return;
    }

    const card = col[cardIdx];
    if (!card.faceUp) {
      if (cardIdx === col.length - 1) {
        pushHistory();
        soundFx.playCardFlip();
        setGameState((prev) => {
          const nextTableau = prev.tableau.map((c, i) => (i === colIdx ? [...c] : [...c]));
          nextTableau[colIdx][cardIdx] = { ...nextTableau[colIdx][cardIdx], faceUp: true };
          return { ...prev, tableau: nextTableau, score: prev.score + 5 };
        });
      }
      return;
    }

    if (selectedCard) {
      if (
        selectedCard.source === 'tableau' &&
        selectedCard.colIndex === colIdx &&
        selectedCard.cardIndex === cardIdx
      ) {
        setSelectedCard(null);
        return;
      }
      if (
        !(selectedCard.source === 'tableau' && selectedCard.colIndex === colIdx) &&
        canMoveToTableau(selectedCard.card, col)
      ) {
        executeMoveToTableau(colIdx);
        return;
      }
    }

    if (cardIdx === col.length - 1) {
      if (tryAutoMoveToFoundation(card, 'tableau', colIdx)) return;
    }

    soundFx.playCardFlip();
    setSelectedCard({ card, source: 'tableau', colIndex: colIdx, cardIndex: cardIdx });
  };

  const handleFoundationClick = (fIdx: number) => {
    if (selectedCard && canMoveToFoundation(selectedCard.card, fIdx, gameState.foundations)) {
      if (
        selectedCard.source === 'tableau' &&
        selectedCard.colIndex !== undefined &&
        selectedCard.cardIndex !== undefined &&
        selectedCard.cardIndex !== gameState.tableau[selectedCard.colIndex].length - 1
      ) {
        return;
      }
      pushHistory();
      soundFx.playCardPlace();
      setGameState((prev) => {
        let waste = [...prev.waste];
        const tableau = prev.tableau.map((c) => [...c]);
        const foundations = prev.foundations.map((f, i) =>
          i === fIdx ? [...f, selectedCard.card] : [...f]
        );
        let flipBonus = 0;

        if (selectedCard.source === 'waste') {
          waste = waste.slice(0, -1);
        } else if (selectedCard.source === 'tableau' && selectedCard.colIndex !== undefined) {
          tableau[selectedCard.colIndex].pop();
          if (tableau[selectedCard.colIndex].length > 0 && !tableau[selectedCard.colIndex][tableau[selectedCard.colIndex].length - 1].faceUp) {
            tableau[selectedCard.colIndex][tableau[selectedCard.colIndex].length - 1].faceUp = true;
            flipBonus = 5;
          }
        }

        return {
          ...prev,
          waste,
          tableau,
          foundations,
          score: prev.score + 10 + flipBonus,
          moves: prev.moves + 1,
        };
      });
      setSelectedCard(null);
      return;
    }

    const pile = gameState.foundations[fIdx];
    if (pile.length > 0) {
      const top = pile[pile.length - 1];
      setSelectedCard({ card: top, source: 'foundation', colIndex: fIdx });
    }
  };

  const handleNewGame = () => {
    soundFx.playBeep(440, 0.1);
    setHistory([]);
    setSelectedCard(null);
    setGameState(dealNewGame());
  };

  const formatTime = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  const getCardOffset = (col: SolitaireCard[], cardIdx: number): number => {
    let top = 0;
    for (let i = 0; i < cardIdx; i++) {
      top += col[i].faceUp ? 27 : 10;
    }
    return top;
  };

  return (
    <div className="flex flex-col gap-3 font-mono text-sm max-w-4xl mx-auto w-full select-none" dir={ar ? 'rtl' : 'ltr'}>
      {/* Top Bar */}
      <div className="arcade-panel flex flex-wrap items-center justify-between gap-2 p-2.5 rounded text-xs">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleNewGame}
            className="arcade-btn-primary flex items-center gap-1.5 px-3 py-1.5 rounded text-xs"
          >
            <Play className="w-3.5 h-3.5" />
            <span>{ar ? 'لعبة جديدة' : 'New Game'}</span>
          </button>
          <button
            type="button"
            onClick={handleUndo}
            disabled={history.length === 0}
            className="arcade-btn flex items-center gap-1 px-2.5 py-1.5 rounded text-xs"
          >
            <Undo2 className="w-3.5 h-3.5" />
            <span>{ar ? 'تراجع' : 'Undo'} ({history.length})</span>
          </button>
        </div>

        <div className="flex items-center gap-4 tabular-nums">
          <div>
            <span className="arcade-muted">{ar ? 'النقاط:' : 'Score:'} </span>
            <span className="arcade-accent font-bold">{gameState.score}</span>
          </div>
          <div>
            <span className="arcade-muted">{ar ? 'الحركات:' : 'Moves:'} </span>
            <span className="font-bold">{gameState.moves}</span>
          </div>
          <div>
            <span className="arcade-muted">{ar ? 'الوقت:' : 'Time:'} </span>
            <span className="font-bold">{formatTime(gameState.elapsedSeconds)}</span>
          </div>
        </div>
      </div>

      {/* Top Table Row (always LTR for classic card layout) */}
      <div className="grid grid-cols-7 gap-1.5 sm:gap-2.5" dir="ltr">
        {/* Stock */}
        <div className="flex flex-col items-center">
          <button
            type="button"
            onClick={handleDrawStock}
            aria-label={ar ? 'سحب ورقة' : 'Draw stock card'}
            className={`w-full aspect-[100/134] max-w-[92px] rounded-md flex flex-col items-center justify-center transition active:scale-95 ${
              gameState.stock.length > 0
                ? 'card-back-pattern shadow-md cursor-pointer'
                : 'border-2 border-dashed cursor-pointer'
            }`}
            style={
              gameState.stock.length === 0
                ? { borderColor: 'var(--arcade-border)', color: 'var(--arcade-muted)' }
                : undefined
            }
          >
            {gameState.stock.length > 0 ? (
              <span
                className="px-1.5 py-0.5 rounded text-[11px] font-bold tabular-nums shadow"
                style={{ backgroundColor: 'var(--arcade-surface)', color: 'var(--arcade-primary)' }}
              >
                {gameState.stock.length}
              </span>
            ) : (
              <RotateCcw className="w-5 h-5" />
            )}
          </button>
          <span className="text-[10px] arcade-muted mt-1">{ar ? 'السحب' : 'Stock'}</span>
        </div>

        {/* Waste */}
        <div className="flex flex-col items-center">
          <div className="w-full aspect-[100/134] max-w-[92px]">
            {gameState.waste.length > 0 ? (
              <CardRenderer
                card={gameState.waste[gameState.waste.length - 1]}
                compact
                selected={selectedCard?.source === 'waste'}
                onClick={handleWasteClick}
              />
            ) : (
              <div
                className="w-full h-full rounded-md border-2 border-dashed flex items-center justify-center text-xs arcade-muted"
                style={{ borderColor: 'var(--arcade-border)' }}
              >
                —
              </div>
            )}
          </div>
          <span className="text-[10px] arcade-muted mt-1">{ar ? 'المكشوف' : 'Waste'}</span>
        </div>

        <div />

        {/* 4 Foundations */}
        {gameState.foundations.map((pile, fIdx) => {
          const top = pile.length > 0 ? pile[pile.length - 1] : null;
          const suitHint = FOUNDATION_SUITS[fIdx];
          return (
            <div key={fIdx} className="flex flex-col items-center">
              <div
                onClick={() => handleFoundationClick(fIdx)}
                className="w-full aspect-[100/134] max-w-[92px] cursor-pointer"
              >
                {top ? (
                  <CardRenderer
                    card={top}
                    compact
                    selected={selectedCard?.source === 'foundation' && selectedCard.colIndex === fIdx}
                  />
                ) : (
                  <div
                    className="w-full h-full rounded-md border-2 border-dashed flex flex-col items-center justify-center gap-0.5 transition hover:border-[var(--arcade-primary)]"
                    style={{
                      borderColor: 'var(--arcade-border)',
                      color: 'var(--arcade-muted)',
                    }}
                  >
                    <SuitIcon suit={suitHint} className="w-5 h-5 opacity-45" />
                    <span className="text-[10px] font-bold opacity-60">A</span>
                  </div>
                )}
              </div>
              <span className="text-[10px] arcade-muted mt-1 tabular-nums">{pile.length}/13</span>
            </div>
          );
        })}
      </div>

      {/* Tableau */}
      <div
        className="grid grid-cols-7 gap-1.5 sm:gap-2.5 pt-3 border-t min-h-[380px]"
        style={{ borderColor: 'var(--arcade-border)' }}
        dir="ltr"
      >
        {gameState.tableau.map((col, colIdx) => {
          const colHeight =
            col.length === 0 ? 120 : getCardOffset(col, col.length - 1) + 128;

          return (
            <div
              key={colIdx}
              onClick={() => handleTableauClick(colIdx)}
              className="flex flex-col items-center rounded p-0.5"
              style={{ minHeight: `${colHeight}px` }}
            >
              {col.length === 0 ? (
                <div
                  className="w-full aspect-[100/134] max-w-[92px] rounded-md border-2 border-dashed flex items-center justify-center text-xs font-bold arcade-muted cursor-pointer hover:border-[var(--arcade-primary)]"
                  style={{ borderColor: 'var(--arcade-border)' }}
                >
                  K
                </div>
              ) : (
                <div className="w-full max-w-[92px] relative" style={{ height: `${colHeight}px` }}>
                  {col.map((card, cardIdx) => {
                    const isSelected =
                      selectedCard?.source === 'tableau' &&
                      selectedCard.colIndex === colIdx &&
                      selectedCard.cardIndex !== undefined &&
                      cardIdx >= selectedCard.cardIndex;
                    const topPx = getCardOffset(col, cardIdx);

                    return (
                      <div
                        key={card.id}
                        style={{
                          position: 'absolute',
                          top: `${topPx}px`,
                          left: 0,
                          right: 0,
                          zIndex: cardIdx + 1,
                        }}
                        className="w-full aspect-[100/134]"
                      >
                        <CardRenderer
                          card={card}
                          compact
                          selected={isSelected}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleTableauClick(colIdx, cardIdx);
                          }}
                        />
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Controls hint */}
      <div className="arcade-panel rounded px-3 py-2 text-[11px] arcade-muted text-center">
        {ar
          ? 'انقر على الورقة للنقل التلقائي إلى خانات الأساس (A→K)، أو حدّدها ثم انقر العمود الهدف (ألوان متعاكسة بترتيب تنازلي).'
          : 'Tap a card to auto-send to a Foundation (A→K), or select it and tap a target column (alternating color, descending rank).'}
      </div>

      {/* Victory Modal */}
      {gameState.isWon && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="arcade-mother-board rounded-lg p-6 max-w-sm w-full text-center shadow-2xl">
            <Trophy className="w-12 h-12 mx-auto mb-3" style={{ color: 'var(--arcade-warn)' }} />
            <h3 className="text-xl font-bold mb-2">{ar ? 'مبروك! فوز مستحق' : 'Victory!'}</h3>
            <div className="arcade-panel rounded p-2.5 text-xs flex justify-around tabular-nums mb-4">
              <span>{ar ? 'النقاط:' : 'Score:'} <strong>{gameState.score}</strong></span>
              <span>{ar ? 'الحركات:' : 'Moves:'} <strong>{gameState.moves}</strong></span>
              <span>{formatTime(gameState.elapsedSeconds)}</span>
            </div>
            <button
              type="button"
              onClick={handleNewGame}
              className="arcade-btn-primary w-full py-2.5 rounded text-sm"
            >
              {ar ? 'لعبة جديدة' : 'New Game'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
