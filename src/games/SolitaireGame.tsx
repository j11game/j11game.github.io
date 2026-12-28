import React, { useState, useEffect, useCallback, useRef } from 'react';
import { soundFx } from '../utils/audio';
import { saveGameState, loadGameState, recordGameStats } from '../utils/storage';
import { RotateCcw, Play, Sparkles, Undo2 } from 'lucide-react';
import { Language } from '../types/arcade';
import { CardRenderer, SuitIcon, type CardSuit, type SolitaireCard } from '../components/CardRenderer';
import { SolitaireCascade } from '../components/SolitaireCascade';
import { useCardFlight } from '../hooks/useCardFlight';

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
  const [dealEpoch, setDealEpoch] = useState(0);
  const [autoFinishing, setAutoFinishing] = useState(false);
  const noProgressRef = useRef(0);
  const chimeStepRef = useRef(0);
  const autoSuppressedRef = useRef(false);
  const { flyClone, hiddenIds, clearHidden } = useCardFlight();

  const allTableauFaceUp = gameState.tableau.every((col) => col.every((c) => c.faceUp));
  const totalFoundationCards = gameState.foundations.reduce((sum, pile) => sum + pile.length, 0);
  const canOfferAutoFinish =
    !gameState.isWon && !autoFinishing && allTableauFaceUp && totalFoundationCards < 52;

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
      if (totalFoundationCards === 52) {
        setAutoFinishing(false);
        // SolitaireCascade plays victory fanfare on mount
        recordGameStats('solitaire', gameState.score + 500, true);
        setGameState((prev) => ({ ...prev, isWon: true }));
      }
    }
  }, [totalFoundationCards, gameState.isWon, gameState.score]);

  const handleStartAutoFinish = useCallback(() => {
    if (gameState.isWon || !allTableauFaceUp) return;
    autoSuppressedRef.current = false;
    noProgressRef.current = 0;
    chimeStepRef.current = 0;
    setSelectedCard(null);
    setAutoFinishing(true);
  }, [gameState.isWon, allTableauFaceUp]);

  // Automatically trigger auto-finish the instant every face-down card under the tableau
  // columns is revealed — even if cards remain in Stock or Waste.
  useEffect(() => {
    if (
      gameState.isWon ||
      autoFinishing ||
      autoSuppressedRef.current ||
      !allTableauFaceUp ||
      totalFoundationCards >= 52
    ) {
      return;
    }
    const startTimer = setTimeout(() => {
      handleStartAutoFinish();
    }, 320);
    return () => clearTimeout(startTimer);
  }, [
    gameState.isWon,
    autoFinishing,
    allTableauFaceUp,
    totalFoundationCards,
    handleStartAutoFinish,
  ]);

  const pushHistory = useCallback(() => {
    setHistory((prev) => [...prev.slice(-19), JSON.parse(JSON.stringify(gameState))]);
  }, [gameState]);

  const handleUndo = () => {
    if (history.length === 0) return;
    soundFx.playCardFlip();
    clearHidden();
    setAutoFinishing(false);
    autoSuppressedRef.current = true;
    const prev = history[history.length - 1];
    setHistory((h) => h.slice(0, -1));
    setGameState(prev);
    setSelectedCard(null);
  };

  const handleDrawStock = () => {
    if (autoFinishing) return;
    autoSuppressedRef.current = false;
    soundFx.playCardFlip();
    pushHistory();
    setSelectedCard(null);
    if (gameState.stock.length > 0) {
      const topStock = gameState.stock[gameState.stock.length - 1];
      const stockEl = document.querySelector('[data-card-slot="stock"]') as HTMLElement | null;
      flyClone({
        fromEl: stockEl,
        toSelector: '[data-card-slot="waste"]',
        flip: true,
        durationMs: 260,
        cardId: topStock.id,
      });
    }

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
        const cardEl = document.querySelector(`[data-card-id="${card.id}"]`) as HTMLElement | null;
        flyClone({
          fromEl: cardEl,
          toSelector: `[data-card-slot="foundation-${fIdx}"]`,
          durationMs: 280,
          cardId: card.id,
        });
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
    const cardEl = document.querySelector(`[data-card-id="${selectedCard.card.id}"]`) as HTMLElement | null;
    flyClone({
      fromEl: cardEl,
      toSelector: `[data-card-slot="tableau-${targetColIdx}"]`,
      durationMs: 260,
      cardId: selectedCard.card.id,
    });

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
      const cardEl = document.querySelector(`[data-card-id="${selectedCard.card.id}"]`) as HTMLElement | null;
      flyClone({
        fromEl: cardEl,
        toSelector: `[data-card-slot="foundation-${fIdx}"]`,
        durationMs: 280,
        cardId: selectedCard.card.id,
      });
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

  // Smart Auto-Finish cascade loop: flies every remaining card home in ascending A→K order
  // (preferring exposed legal moves first, cycling Stock/Waste, then smoothly sweeping any
  // remaining cards directly onto their matching Foundations so the game always finishes cleanly).
  useEffect(() => {
    if (!autoFinishing || gameState.isWon) return;

    const timer = setTimeout(() => {
      type Candidate = {
        card: SolitaireCard;
        source: 'waste' | 'tableau' | 'stock';
        colIdx?: number;
        cardIdx?: number;
        fIdx: number;
      };

      const targetFoundationIndexFor = (card: SolitaireCard, foundations: SolitaireCard[][]): number => {
        // First match an existing pile of the same suit
        for (let i = 0; i < 4; i++) {
          const pile = foundations[i];
          if (pile.length > 0 && pile[0].suit === card.suit) {
            return pile[pile.length - 1].value + 1 === card.value ? i : -1;
          }
        }
        // Otherwise an Ace may claim the first empty foundation slot
        if (card.value === 1) {
          return foundations.findIndex((p) => p.length === 0);
        }
        return -1;
      };

      let best: Candidate | null = null;

      // 1) Prefer exposed legal moves from Waste or Tableau tops (lowest rank first)
      if (gameState.waste.length > 0) {
        const wCard = gameState.waste[gameState.waste.length - 1];
        const fIdx = targetFoundationIndexFor(wCard, gameState.foundations);
        if (fIdx !== -1) {
          best = { card: wCard, source: 'waste', fIdx };
        }
      }

      for (let colIdx = 0; colIdx < gameState.tableau.length; colIdx++) {
        const col = gameState.tableau[colIdx];
        if (col.length === 0) continue;
        const tCard = col[col.length - 1];
        if (!tCard.faceUp) continue;
        const fIdx = targetFoundationIndexFor(tCard, gameState.foundations);
        if (fIdx !== -1 && (!best || tCard.value < best.card.value)) {
          best = { card: tCard, source: 'tableau', colIdx, cardIdx: col.length - 1, fIdx };
        }
      }

      // 2) If no exposed top card can advance, cycle Stock/Waste once before sweeping buried cards
      const maxStockCycles = gameState.stock.length + gameState.waste.length + 1;
      if (!best && (gameState.stock.length > 0 || gameState.waste.length > 0) && noProgressRef.current < maxStockCycles) {
        noProgressRef.current += 1;
        soundFx.playCardFlip();
        if (gameState.stock.length > 0) {
          const topStock = gameState.stock[gameState.stock.length - 1];
          const stockEl = document.querySelector('[data-card-slot="stock"]') as HTMLElement | null;
          flyClone({
            fromEl: stockEl,
            toSelector: '[data-card-slot="waste"]',
            flip: true,
            durationMs: 140,
            cardId: topStock.id,
          });
        }
        setGameState((prev) => {
          if (prev.stock.length === 0) {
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
        return;
      }

      // 3) Guaranteed ascending A→K sweep across all remaining face-up tableau/waste/stock cards
      if (!best) {
        const searchAll = (cards: SolitaireCard[], source: 'waste' | 'stock') => {
          for (let i = 0; i < cards.length; i++) {
            const c = cards[i];
            const fIdx = targetFoundationIndexFor(c, gameState.foundations);
            if (fIdx !== -1 && (!best || c.value < best.card.value)) {
              best = { card: c, source, cardIdx: i, fIdx };
            }
          }
        };

        searchAll(gameState.waste, 'waste');
        searchAll(gameState.stock, 'stock');

        for (let colIdx = 0; colIdx < gameState.tableau.length; colIdx++) {
          const col = gameState.tableau[colIdx];
          for (let cardIdx = 0; cardIdx < col.length; cardIdx++) {
            const c = col[cardIdx];
            const fIdx = targetFoundationIndexFor(c, gameState.foundations);
            if (fIdx !== -1 && (!best || c.value < best.card.value)) {
              best = { card: c, source: 'tableau', colIdx, cardIdx, fIdx };
            }
          }
        }
      }

      if (best) {
        const move: Candidate = best;
        noProgressRef.current = 0;
        const step = chimeStepRef.current++;
        soundFx.playBeep(440 + Math.min(24, step) * 28, 0.05, 'triangle');

        const fromEl =
          move.source === 'stock'
            ? (document.querySelector('[data-card-slot="stock"]') as HTMLElement | null)
            : (document.querySelector(`[data-card-id="${move.card.id}"]`) as HTMLElement | null) ??
              (move.source === 'waste'
                ? (document.querySelector('[data-card-slot="waste"]') as HTMLElement | null)
                : null);

        flyClone({
          fromEl,
          toSelector: `[data-card-slot="foundation-${move.fIdx}"]`,
          flip: move.source === 'stock',
          durationMs: 210,
          cardId: move.card.id,
        });

        setGameState((prev) => {
          const settledCard = { ...move.card, faceUp: true };
          const foundations = prev.foundations.map((f, i) =>
            i === move.fIdx ? [...f, settledCard] : [...f]
          );
          let waste = [...prev.waste];
          let stock = [...prev.stock];
          const tableau = prev.tableau.map((col) => [...col]);

          if (move.source === 'waste') {
            waste = waste.filter((c) => c.id !== move.card.id);
          } else if (move.source === 'stock') {
            stock = stock.filter((c) => c.id !== move.card.id);
          } else if (move.source === 'tableau' && move.colIdx !== undefined) {
            tableau[move.colIdx] = tableau[move.colIdx].filter((c) => c.id !== move.card.id);
          }

          return {
            ...prev,
            foundations,
            waste,
            stock,
            tableau,
            score: prev.score + 10,
            moves: prev.moves + 1,
          };
        });
        return;
      }

      setAutoFinishing(false);
    }, 95);

    return () => clearTimeout(timer);
  }, [autoFinishing, gameState, flyClone]);

  const handleNewGame = () => {
    soundFx.playBeep(440, 0.1);
    clearHidden();
    setAutoFinishing(false);
    autoSuppressedRef.current = false;
    noProgressRef.current = 0;
    chimeStepRef.current = 0;
    setHistory([]);
    setSelectedCard(null);
    setDealEpoch((n) => n + 1);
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
          {canOfferAutoFinish && (
            <button
              type="button"
              onClick={handleStartAutoFinish}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-black shadow-md transition-transform hover:scale-105 active:scale-95 animate-pulse"
              style={{
                background: 'linear-gradient(135deg, #f59e0b, #eab308)',
                color: '#1e1b18',
                boxShadow: '0 0 14px rgba(245, 158, 11, 0.55)',
              }}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{ar ? 'إكمال تلقائي' : 'Auto-Finish'}</span>
            </button>
          )}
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
        {/* Stock with physical deck thickness */}
        <div className="flex flex-col items-center">
          <button
            type="button"
            data-card-slot="stock"
            onClick={handleDrawStock}
            aria-label={ar ? 'سحب ورقة' : 'Draw stock card'}
            className={`relative w-full aspect-[100/134] max-w-[92px] rounded-md flex flex-col items-center justify-center transition-transform duration-150 hover:-translate-y-0.5 active:scale-95 ${
              gameState.stock.length > 0
                ? 'card-back-pattern cursor-pointer'
                : 'border-2 border-dashed cursor-pointer'
            }`}
            style={
              gameState.stock.length === 0
                ? { borderColor: 'var(--arcade-border)', color: 'var(--arcade-muted)' }
                : {
                    boxShadow:
                      gameState.stock.length > 10
                        ? '0 2px 0 #1e293b, 0 4px 0 #cbd5e1, 0 6px 0 #1e293b, 0 10px 16px -4px rgba(0,0,0,0.45)'
                        : gameState.stock.length > 3
                          ? '0 2px 0 #1e293b, 0 4px 0 #cbd5e1, 0 8px 14px -4px rgba(0,0,0,0.4)'
                          : '0 4px 10px -2px rgba(0,0,0,0.35)',
                  }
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
          <div data-card-slot="waste" className="w-full aspect-[100/134] max-w-[92px]">
            {gameState.waste.length > 0 ? (
              <div
                key={gameState.waste[gameState.waste.length - 1].id}
                data-card-id={gameState.waste[gameState.waste.length - 1].id}
                style={{ visibility: hiddenIds.has(gameState.waste[gameState.waste.length - 1].id) ? 'hidden' : 'visible' }}
                className="w-full h-full"
              >
                <CardRenderer
                  card={gameState.waste[gameState.waste.length - 1]}
                  compact
                  selected={selectedCard?.source === 'waste'}
                  onClick={handleWasteClick}
                />
              </div>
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
          const isTopHidden = top ? hiddenIds.has(top.id) : false;
          const visibleUnderCard = isTopHidden
            ? [...pile.slice(0, -1)].reverse().find((c) => !hiddenIds.has(c.id)) ?? null
            : null;
          return (
            <div key={fIdx} className="flex flex-col items-center">
              <div
                data-card-slot={`foundation-${fIdx}`}
                onClick={() => handleFoundationClick(fIdx)}
                className="relative w-full aspect-[100/134] max-w-[92px] cursor-pointer"
              >
                {/* Keep topmost settled card visible underneath while new cards fly in */}
                {visibleUnderCard && (
                  <div className="absolute inset-0 w-full h-full">
                    <CardRenderer card={visibleUnderCard} compact staticView />
                  </div>
                )}
                {top ? (
                  <div
                    key={top.id}
                    data-card-id={top.id}
                    style={{ visibility: isTopHidden ? 'hidden' : 'visible' }}
                    className="relative w-full h-full"
                  >
                    <CardRenderer
                      card={top}
                      compact
                      selected={selectedCard?.source === 'foundation' && selectedCard.colIndex === fIdx}
                    />
                  </div>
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
              data-card-slot={`tableau-${colIdx}`}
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
                        key={`${card.id}-${dealEpoch}`}
                        data-card-id={card.id}
                        style={{
                          position: 'absolute',
                          top: `${topPx}px`,
                          left: 0,
                          right: 0,
                          zIndex: cardIdx + 1,
                          visibility: hiddenIds.has(card.id) ? 'hidden' : 'visible',
                        }}
                        className="w-full aspect-[100/134]"
                      >
                        <CardRenderer
                          card={card}
                          compact
                          selected={isSelected}
                          dealDelayMs={dealEpoch > 0 ? Math.min(240, colIdx * 28 + cardIdx * 16) : undefined}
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

      {/* Classic Bouncing-Card Waterfall Victory Celebration */}
      {gameState.isWon && (
        <SolitaireCascade
          score={gameState.score}
          moves={gameState.moves}
          timeText={formatTime(gameState.elapsedSeconds)}
          ar={ar}
          onReplay={handleNewGame}
        />
      )}
    </div>
  );
};
