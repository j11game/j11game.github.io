import React, { useState, useEffect, useCallback, useRef } from 'react';
import { soundFx } from '../utils/audio';
import { saveGameState, loadGameState, recordGameStats } from '../utils/storage';
import { Play, User, Monitor } from 'lucide-react';
import { CardRenderer, VALUE_LABELS, SUIT_NAMES, type CardSuit, type SolitaireCard } from '../components/CardRenderer';
import type { Language } from '../types/arcade';
import { DeckPicker } from '../components/DeckPicker';
import { chair, useTable } from '../hooks/useTable';
import { VictoryOverlay } from '../components/VictoryOverlay';
import { Defeat } from '../components/Defeat';

interface HeartsTrickCard {
  playerIndex: number;
  card: SolitaireCard;
}

interface HeartsState {
  hands: SolitaireCard[][];
  currentTrick: HeartsTrickCard[];
  trickLeader: number;
  currentTurn: number;
  heartsBroken: boolean;
  roundScores: number[];
  totalScores: number[];
  roundNumber: number;
  trickNumber: number;
  gameLog: string[];
  isGameOver: boolean;
  winnerIndex: number | null;
}

const NAMES_EN = ['You', 'West', 'North', 'East'];
const NAMES_AR = ['أنت', 'غرب', 'شمال', 'شرق'];

function createShuffled52(): SolitaireCard[] {
  const suits: CardSuit[] = ['C', 'D', 'S', 'H'];
  const deck: SolitaireCard[] = [];
  for (const suit of suits) {
    for (let v = 1; v <= 13; v++) {
      deck.push({
        id: `${suit}_${v}_${Math.random().toString(36).slice(2, 6)}`,
        suit,
        value: v,
        faceUp: true,
      });
    }
  }
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

function getHeartsRank(card: SolitaireCard): number {
  return card.value === 1 ? 14 : card.value;
}

function dealHeartsHands(): { hands: SolitaireCard[][]; firstLeader: number } {
  const deck = createShuffled52();
  const hands: SolitaireCard[][] = [[], [], [], []];
  let firstLeader = 0;

  for (let i = 0; i < 52; i++) {
    const pIdx = i % 4;
    const card = deck[i];
    hands[pIdx].push(card);
    if (card.suit === 'C' && card.value === 2) {
      firstLeader = pIdx;
    }
  }

  const suitOrder: Record<CardSuit, number> = { C: 0, D: 1, S: 2, H: 3 };
  hands.forEach((hand) => {
    hand.sort((a, b) => {
      if (suitOrder[a.suit] !== suitOrder[b.suit]) {
        return suitOrder[a.suit] - suitOrder[b.suit];
      }
      return getHeartsRank(a) - getHeartsRank(b);
    });
  });

  return { hands, firstLeader };
}

function startNewHeartsRound(totalScores = [0, 0, 0, 0], roundNum = 1): HeartsState {
  const { hands, firstLeader } = dealHeartsHands();
  return {
    hands,
    currentTrick: [],
    trickLeader: firstLeader,
    currentTurn: firstLeader,
    heartsBroken: false,
    roundScores: [0, 0, 0, 0],
    totalScores,
    roundNumber: roundNum,
    trickNumber: 1,
    gameLog: [`R${roundNum}: 2♣ (${NAMES_EN[firstLeader]})`],
    isGameOver: false,
    winnerIndex: null,
  };
}

interface HeartsProps {
  lang: Language;
}

export const HeartsGame: React.FC<HeartsProps> = ({ lang }) => {
  const ar = lang === 'ar';

  const [state, setState] = useState<HeartsState>(() => {
    const saved = loadGameState<HeartsState>('hearts');
    if (saved && Array.isArray(saved.hands) && saved.hands.length === 4) return saved;
    return startNewHeartsRound();
  });

  const { linked, host, seat, here, names: called, ask } = useTable<HeartsState>('hearts', state, setState, startNewHeartsRound, () => loadGameState<HeartsState>('hearts') || startNewHeartsRound(), (type, payload, from) => {
    if (type === 'PLAY') {
      const at = chair(from, 2), card = state.hands[at].find((c) => c.id === payload);
      if (card && state.currentTurn === at && !state.isGameOver && isCardPlayable(card, at)) playCard(at, card);
    } else if (type === 'NEXT') handleNextRound();
    else if (type === 'NEW') handleRestartFullGame();
  });
  // Two phones sit facing each other with a computer on each side; everyone sees themselves at the bottom
  const mine = chair(seat, 2), person = (i: number) => here.find((p) => chair(p, 2) === i) ?? -1, human = (i: number) => person(i) >= 0;
  const names = [0, 1, 2, 3].map((i) => (linked && human(i) && i !== mine ? called[person(i)] || (ar ? 'صاحبك' : 'Friend') : (ar ? NAMES_AR : NAMES_EN)[(i - mine + 4) % 4]));

  const trickTimerRef = useRef<number | null>(null);
  const sweepTimerRef = useRef<number | null>(null);
  const [sweepingWinner, setSweepingWinner] = useState<number | null>(null);
  const [trickWinnerCard, setTrickWinnerCard] = useState<number | null>(null);
  const [dealEpoch, setDealEpoch] = useState(0);

  const clearTrickTimer = () => {
    if (trickTimerRef.current !== null) {
      window.clearTimeout(trickTimerRef.current);
      trickTimerRef.current = null;
    }
    if (sweepTimerRef.current !== null) {
      window.clearTimeout(sweepTimerRef.current);
      sweepTimerRef.current = null;
    }
    setSweepingWinner(null);
    setTrickWinnerCard(null);
  };

  useEffect(() => {
    return () => clearTrickTimer();
  }, []);

  useEffect(() => {
    if (!linked) saveGameState('hearts', state);
  }, [state, linked]);

  const isCardPlayable = useCallback(
    (card: SolitaireCard, playerIdx: number): boolean => {
      const hand = state.hands[playerIdx];
      if (!hand) return false;

      if (state.trickNumber === 1 && state.currentTrick.length === 0) {
        return card.suit === 'C' && card.value === 2;
      }

      if (state.currentTrick.length === 0) {
        if (card.suit === 'H') {
          const hasOnlyHearts = hand.every((c) => c.suit === 'H');
          return state.heartsBroken || hasOnlyHearts;
        }
        return true;
      }

      const leadSuit = state.currentTrick[0].card.suit;
      if (hand.some((c) => c.suit === leadSuit)) {
        return card.suit === leadSuit;
      }

      if (state.trickNumber === 1) {
        const isPenalty = card.suit === 'H' || (card.suit === 'S' && card.value === 12);
        const hasOnlyPenalties = hand.every(
          (c) => c.suit === 'H' || (c.suit === 'S' && c.value === 12)
        );
        if (isPenalty && !hasOnlyPenalties) return false;
      }

      return true;
    },
    [state.currentTrick, state.heartsBroken, state.hands, state.trickNumber]
  );

  const playCard = useCallback((playerIdx: number, card: SolitaireCard) => {
    soundFx.playCardPlace();

    setState((prev) => {
      const nextHands = prev.hands.map((h, i) =>
        i === playerIdx ? h.filter((c) => c.id !== card.id) : [...h]
      );

      const heartsBroken = prev.heartsBroken || card.suit === 'H';
      const nextTrick: HeartsTrickCard[] = [...prev.currentTrick, { playerIndex: playerIdx, card }];
      const cardTag = `${VALUE_LABELS[card.value]}${SUIT_NAMES[card.suit]}`;
      const nextLog = [`${NAMES_EN[playerIdx]}: ${cardTag}`, ...prev.gameLog.slice(0, 12)];

      if (nextTrick.length === 4) {
        const leadSuit = nextTrick[0].card.suit;
        let highestRank = -1;
        let trickWinner = nextTrick[0].playerIndex;

        nextTrick.forEach((tc) => {
          if (tc.card.suit === leadSuit) {
            const rank = getHeartsRank(tc.card);
            if (rank > highestRank) {
              highestRank = rank;
              trickWinner = tc.playerIndex;
            }
          }
        });

        let points = 0;
        nextTrick.forEach((tc) => {
          if (tc.card.suit === 'H') points += 1;
          if (tc.card.suit === 'S' && tc.card.value === 12) points += 13;
        });

        const nextRoundScores = [...prev.roundScores];
        nextRoundScores[trickWinner] += points;

        if (prev.trickNumber === 13) {
          const nextTotalScores = [...prev.totalScores];
          const shooterIdx = nextRoundScores.findIndex((s) => s === 26);
          if (shooterIdx !== -1) {
            for (let i = 0; i < 4; i++) {
              if (i !== shooterIdx) nextTotalScores[i] += 26;
            }
          } else {
            for (let i = 0; i < 4; i++) {
              nextTotalScores[i] += nextRoundScores[i];
            }
          }

          const maxScore = Math.max(...nextTotalScores);
          const isGameOver = maxScore >= 50;
          let winnerIdx: number | null = null;
          if (isGameOver) {
            const minScore = Math.min(...nextTotalScores);
            winnerIdx = nextTotalScores.indexOf(minScore);
            // VictoryOverlay plays warm waltz fanfare when player wins
            if (!linked) recordGameStats('hearts', Math.max(0, 50 - nextTotalScores[0]), winnerIdx === 0);
          }

          return {
            ...prev,
            hands: nextHands,
            currentTrick: nextTrick,
            currentTurn: -1,
            heartsBroken,
            roundScores: nextRoundScores,
            totalScores: nextTotalScores,
            gameLog: nextLog,
            isGameOver,
            winnerIndex: winnerIdx,
          };
        }

        return {
          ...prev,
          hands: nextHands,
          currentTrick: nextTrick,
          currentTurn: -1,
          heartsBroken,
          roundScores: nextRoundScores,
          gameLog: nextLog,
        };
      }

      return {
        ...prev,
        hands: nextHands,
        currentTrick: nextTrick,
        currentTurn: (playerIdx + 1) % 4,
        heartsBroken,
        gameLog: nextLog,
      };
    });
  }, [linked]);

  // Cleanly trigger winning highlight & smooth sweep AFTER React commits the 4th card
  useEffect(() => {
    if (state.currentTrick.length < 4 || state.isGameOver) {
      setTrickWinnerCard(null);
      setSweepingWinner(null);
      return;
    }
    const leadSuit = state.currentTrick[0].card.suit;
    let highestRank = -1;
    let winner = state.currentTrick[0].playerIndex;
    state.currentTrick.forEach((tc) => {
      if (tc.card.suit === leadSuit) {
        const rank = getHeartsRank(tc.card);
        if (rank > highestRank) {
          highestRank = rank;
          winner = tc.playerIndex;
        }
      }
    });
    setTrickWinnerCard(winner);
    const t = window.setTimeout(() => {
      setSweepingWinner(winner);
      soundFx.playCardFlip();
    }, 740);
    const next = window.setTimeout(() => {
      if (!host || !state.hands[0].length) return;
      setState((p) => ({ ...p, currentTrick: [], trickLeader: winner, currentTurn: winner, trickNumber: p.trickNumber + 1 }));
    }, 1220);
    return () => {
      window.clearTimeout(t);
      window.clearTimeout(next);
    };
  }, [state.currentTrick, state.isGameOver, host]);

  useEffect(() => {
    if (host && state.currentTurn > 0 && !human(state.currentTurn) && !state.isGameOver) {
      const timer = window.setTimeout(() => {
        const botIdx = state.currentTurn;
        const hand = state.hands[botIdx];
        const validCards = hand.filter((c) => isCardPlayable(c, botIdx));

        if (validCards.length > 0) {
          let chosen = validCards[0];
          if (state.currentTrick.length > 0) {
            const leadSuit = state.currentTrick[0].card.suit;
            const followCards = validCards.filter((c) => c.suit === leadSuit);
            if (followCards.length > 0) {
              followCards.sort((a, b) => getHeartsRank(a) - getHeartsRank(b));
              chosen = followCards[0];
            } else {
              const queenOfSpades = validCards.find((c) => c.suit === 'S' && c.value === 12);
              if (queenOfSpades) {
                chosen = queenOfSpades;
              } else {
                validCards.sort((a, b) => getHeartsRank(b) - getHeartsRank(a));
                chosen = validCards[0];
              }
            }
          } else {
            const sorted = [...validCards].sort((a, b) => getHeartsRank(a) - getHeartsRank(b));
            chosen = sorted[0];
          }
          playCard(botIdx, chosen);
        }
      }, 600);
      return () => window.clearTimeout(timer);
    }
  }, [state.currentTurn, state.hands, state.isGameOver, state.currentTrick, isCardPlayable, playCard, host, linked, here]);

  const handleHumanPlay = (card: SolitaireCard) => {
    if (state.currentTurn !== mine || state.isGameOver) return;
    if (!isCardPlayable(card, mine)) {
      soundFx.playBeep(250, 0.08);
      return;
    }
    ask('PLAY', card.id);
  };

  const handleNextRound = () => {
    clearTrickTimer();
    soundFx.playBeep(520, 0.08);
    setDealEpoch((n) => n + 1);
    setState(startNewHeartsRound(state.totalScores, state.roundNumber + 1));
  };

  const handleRestartFullGame = () => {
    clearTrickTimer();
    soundFx.playBeep(440, 0.1);
    setDealEpoch((n) => n + 1);
    setState(startNewHeartsRound([0, 0, 0, 0], 1));
  };

  const isRoundEnd = state.currentTurn === -1 && state.hands[0]?.length === 0 && !state.isGameOver;

  return (
    <div className="flex flex-col gap-3 font-mono text-sm max-w-4xl mx-auto w-full select-none" dir={ar ? 'rtl' : 'ltr'}>
      {/* Top Bar */}
      <div className="arcade-panel flex flex-wrap items-center justify-between gap-2 p-2.5 rounded text-xs">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => ask('NEW')}
            className="arcade-btn-primary flex items-center gap-1.5 px-3 py-1.5 rounded text-xs"
          >
            <Play className="w-3.5 h-3.5" />
            <span>{ar ? 'لعبة جديدة' : 'New Game'}</span>
          </button>
          <DeckPicker ar={ar} />
          <span className="arcade-muted tabular-nums">
            {ar
              ? `الجولة ${state.roundNumber} · اللمة ${state.trickNumber}/13`
              : `Round ${state.roundNumber} · Trick ${state.trickNumber}/13`}
          </span>
        </div>

        <span
          className="text-xs font-bold px-2.5 py-1 rounded border"
          style={
            state.heartsBroken
              ? { borderColor: 'var(--arcade-danger)', color: 'var(--arcade-danger)' }
              : { borderColor: 'var(--arcade-border)', color: 'var(--arcade-muted)' }
          }
        >
          {state.heartsBroken
            ? ar ? '♥ الكوبة مكسورة' : '♥ Hearts Broken'
            : ar ? 'الكوبة مغلقة' : 'Hearts Safe'}
        </span>
      </div>

      {/* 4 Player Scoreboard */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center text-xs">
        {names.map((name, idx) => {
          const isTurn = state.currentTurn === idx;
          return (
            <div
              key={idx}
              className="arcade-panel p-2 rounded transition-all"
              style={
                isTurn
                  ? { borderColor: 'var(--arcade-primary)', boxShadow: '0 0 0 1px var(--arcade-primary)' }
                  : undefined
              }
            >
              <div className="font-bold flex items-center justify-center gap-1.5">
                {human(idx) ? (
                  <User className="w-3.5 h-3.5 arcade-accent" />
                ) : (
                  <Monitor className="w-3.5 h-3.5 arcade-muted" />
                )}
                <span className="truncate">{name}</span>
              </div>
              <div className="text-[11px] arcade-muted mt-1 tabular-nums">
                {ar ? 'الجولة:' : 'Round:'}{' '}
                <span className="font-bold" style={{ color: 'var(--arcade-warn)' }}>
                  {state.roundScores[idx]}
                </span>
                {' · '}
                {ar ? 'المجموع:' : 'Total:'}{' '}
                <span className="font-bold" style={{ color: 'var(--arcade-danger)' }}>
                  {state.totalScores[idx]}
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Center Compass Felt Table (N / W / E / S with real toss & sweep physics) */}
      <div
        className="relative min-h-[250px] sm:min-h-[280px] rounded-2xl border overflow-hidden flex items-center justify-center p-4 shadow-inner"
        style={{
          background: 'radial-gradient(ellipse at 50% 45%, color-mix(in srgb, var(--arcade-surface-alt) 82%, var(--arcade-cool) 18%), var(--arcade-bg))',
          borderColor: 'var(--arcade-border)',
        }}
        dir="ltr"
      >
        <div className="absolute top-2 left-1/2 -translate-x-1/2 text-[11px] font-bold arcade-muted tabular-nums">
          {names[(mine + 2) % 4]} ({state.hands[(mine + 2) % 4]?.length})
        </div>
        <div className="absolute left-3 top-1/2 -translate-y-1/2 text-[11px] font-bold arcade-muted tabular-nums">
          {names[(mine + 1) % 4]} ({state.hands[(mine + 1) % 4]?.length})
        </div>
        <div className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] font-bold arcade-muted tabular-nums">
          {names[(mine + 3) % 4]} ({state.hands[(mine + 3) % 4]?.length})
        </div>
        <div className="absolute bottom-2 left-1/2 -translate-x-1/2 text-[11px] font-bold arcade-muted tabular-nums">
          {names[mine]} ({state.hands[mine]?.length})
        </div>

        {state.currentTrick.length === 0 ? (
          <div className="text-xs arcade-muted font-bold">
            {ar ? 'الدور:' : 'Turn:'}{' '}
            <span className="arcade-accent font-extrabold">
              {state.currentTurn >= 0 ? names[state.currentTurn] : '...'}
            </span>
          </div>
        ) : (
          <div className="relative w-56 h-48 sm:w-64 sm:h-52">
            {state.currentTrick.map((tc) => {
              const at = (tc.playerIndex - mine + 4) % 4, to = sweepingWinner === null ? null : (sweepingWinner - mine + 4) % 4;
              const posClass =
                at === 0
                  ? 'bottom-0 left-1/2 -translate-x-1/2'
                  : at === 1
                    ? 'left-0 top-1/2 -translate-y-1/2'
                    : at === 2
                      ? 'top-0 left-1/2 -translate-x-1/2'
                      : 'right-0 top-1/2 -translate-y-1/2';
              const isTrickWin = trickWinnerCard === tc.playerIndex && state.currentTrick.length === 4;
              const sweepTransform =
                to === 0
                  ? 'translate3d(0, 105px, 0) scale(0.72)'
                  : to === 1
                    ? 'translate3d(-125px, 0, 0) scale(0.72)'
                    : to === 2
                      ? 'translate3d(0, -100px, 0) scale(0.72)'
                      : to === 3
                        ? 'translate3d(125px, 0, 0) scale(0.72)'
                        : undefined;
              return (
                <div key={tc.card.id} className={`absolute ${posClass} ${isTrickWin ? 'z-20' : 'z-10'}`}>
                  <div
                    className="hearts-card-slot"
                    style={
                      sweepTransform
                        ? { transform: sweepTransform, opacity: 0 }
                        : { transform: 'translate3d(0, 0, 0)', opacity: 1 }
                    }
                  >
                    <div className={`card-toss-${at}`}>
                      <CardRenderer
                        card={tc.card}
                        staticView
                        className={`w-[58px] h-[80px] sm:w-[66px] sm:h-[92px] ${
                          isTrickWin ? 'ring-2 ring-amber-400 rounded-md shadow-xl' : ''
                        }`}
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Human Player Hand */}
      <div className="arcade-panel flex flex-col gap-2 p-2.5 rounded">
        <div className="flex items-center justify-between text-xs">
          <span className="font-bold arcade-accent">
            {state.currentTurn === mine
              ? ar ? 'دورك — انقر على ورقة للعب:' : 'Your Turn — Tap a card to play:'
              : ar ? 'أوراقك:' : 'Your Hand:'}
          </span>
          <span className="arcade-muted tabular-nums">
            {state.hands[mine]?.length} {ar ? 'أوراق متبقية' : 'cards left'}
          </span>
        </div>

        <div className="flex items-center justify-center gap-1.5 flex-wrap py-2" dir="ltr">
          {state.hands[mine]?.map((card, idx) => {
            const playable = state.currentTurn === mine && isCardPlayable(card, mine);
            return (
              <div
                key={`${card.id}-${dealEpoch}`}
                className={`transition-transform duration-200 ease-out ${
                  playable ? 'hover:-translate-y-3 hover:rotate-1' : ''
                }`}
              >
                <CardRenderer
                  card={card}
                  disabled={!playable}
                  dealDelayMs={dealEpoch > 0 ? Math.min(420, idx * 30) : undefined}
                  onClick={() => playable && handleHumanPlay(card)}
                />
              </div>
            );
          })}
        </div>
      </div>

      {/* Controls hint */}
      <div className="arcade-panel rounded px-3 py-2 text-[11px] arcade-muted text-center">
        {ar
          ? 'تجنّب أخذ أوراق الكوبة (♥ = 1 نقطة) وملكة البستوني (Q♠ = 13 نقطة). أقل مجموع عند وصول أحدهم لـ 50 يفوز.'
          : 'Avoid Hearts (♥ = 1 pt) and Queen of Spades (Q♠ = 13 pts). First to 50 ends the match; lowest score wins.'}
      </div>

      {/* Round End Modal */}
      {isRoundEnd && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="arcade-mother-board rounded-lg p-5 max-w-sm w-full text-center shadow-2xl">
            <h3 className="text-lg font-bold mb-3">
              {ar ? `نهاية الجولة ${state.roundNumber}` : `Round ${state.roundNumber} Complete`}
            </h3>
            <div className="arcade-panel rounded p-2.5 text-xs space-y-1.5 mb-4 tabular-nums">
              {names.map((name, i) => (
                <div key={i} className="flex items-center justify-between">
                  <span className="font-bold">{name}</span>
                  <span>
                    +{state.roundScores[i]} · {ar ? 'الإجمالي:' : 'Total:'} <strong>{state.totalScores[i]}</strong>
                  </span>
                </div>
              ))}
            </div>
            <button
              type="button"
              onClick={() => ask('NEXT')}
              className="arcade-btn-primary w-full py-2.5 rounded text-sm"
            >
              {ar ? 'الجولة التالية' : 'Next Round'}
            </button>
          </div>
        </div>
      )}

      {/* Game Over / Victory Celebration */}
      {state.isGameOver && state.winnerIndex === mine && (
        <VictoryOverlay
          gameId="hearts"
          headline={ar ? 'مبروك! ♥' : 'YOU WIN! ♥'}
          score={state.totalScores[mine]}
          subline={names.map((n, i) => `${n}: ${state.totalScores[i]}`).join(' · ')}
          onReplay={() => ask('NEW')}
          replayLabel={ar ? 'لعبة جديدة' : 'Play Again'}
        />
      )}
      {state.isGameOver && state.winnerIndex !== mine && <Defeat gameId="hearts" headline={ar ? `فاز ${names[state.winnerIndex ?? 0]}` : `${names[state.winnerIndex ?? 0]} wins`} subline={names.map((n, i) => `${n}: ${state.totalScores[i]}`).join(' · ')} onReplay={() => ask('NEW')} />}
    </div>
  );
};
