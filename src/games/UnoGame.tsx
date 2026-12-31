import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  RotateCcw,
  Wifi,
  SlidersHorizontal,
  Users,
  X,
  ArrowRight,
  ArrowLeft,
  Eye,
} from 'lucide-react';
import { Language } from '../types/arcade';
import { soundFx } from '../utils/audio';
import { saveGameState, loadGameState, recordGameStats } from '../utils/storage';
import { btManager } from '../utils/bluetooth';
import { useLink } from '../hooks/useLink';
import { useResult } from '../hooks/useResult';
import { VictoryOverlay } from '../components/VictoryOverlay';
import { Defeat } from '../components/Defeat';
import { useWinReveal } from '../hooks/useWinReveal';

type UnoColor = 'red' | 'blue' | 'green' | 'yellow';
type CardColor = UnoColor | 'wild';
type CardValue =
  | '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9'
  | 'skip' | 'reverse' | 'draw2' | 'wild' | 'wild4';

interface UnoCard {
  id: number;
  color: CardColor;
  value: CardValue;
}

interface UnoRules {
  stacking: boolean;
  drawUntilMatch: boolean;
  allowAnyWild4: boolean;
  unoPenalty: boolean;
  swap70: boolean;
  randomPeek: boolean;
  startCards: 5 | 7;
}

interface UnoState {
  playerCount: 2 | 3 | 4;
  hands: UnoCard[][];
  drawPile: UnoCard[];
  discardPile: UnoCard[];
  activeColor: UnoColor;
  currentTurn: number;
  direction: 1 | -1;
  pendingDraw: number;
  pendingKind: 'draw2' | 'wild4' | null;
  unoCalled: boolean[];
  winner: number | null;
  rules: UnoRules;
  lastEvent: string;
  /** Two linked phones share this game. */
  duo?: boolean;
}

const DEFAULT_RULES: UnoRules = {
  stacking: true,
  drawUntilMatch: false,
  allowAnyWild4: true,
  unoPenalty: true,
  swap70: false,
  randomPeek: true,
  startCards: 7,
};

const COLORS: UnoColor[] = ['red', 'blue', 'green', 'yellow'];

const COLOR_HEX: Record<UnoColor, { bg: string; dark: string; light: string; glow: string }> = {
  red: { bg: '#dc2626', dark: '#7f1d1d', light: '#fca5a5', glow: 'rgba(220,38,38,0.55)' },
  blue: { bg: '#2563eb', dark: '#1e3a8a', light: '#93c5fd', glow: 'rgba(37,99,235,0.55)' },
  green: { bg: '#16a34a', dark: '#14532d', light: '#86efac', glow: 'rgba(22,163,74,0.55)' },
  yellow: { bg: '#eab308', dark: '#854d0e', light: '#fef08a', glow: 'rgba(234,179,8,0.55)' },
};

function buildDeck(): UnoCard[] {
  const deck: UnoCard[] = [];
  let id = 1;
  for (const color of COLORS) {
    deck.push({ id: id++, color, value: '0' });
    for (const v of ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'skip', 'reverse', 'draw2'] as CardValue[]) {
      deck.push({ id: id++, color, value: v });
      deck.push({ id: id++, color, value: v });
    }
  }
  for (let i = 0; i < 4; i++) {
    deck.push({ id: id++, color: 'wild', value: 'wild' });
    deck.push({ id: id++, color: 'wild', value: 'wild4' });
  }
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

function createInitialState(playerCount: 2 | 3 | 4, rules: UnoRules): UnoState {
  const deck = buildDeck();
  const hands: UnoCard[][] = Array.from({ length: playerCount }, () => []);
  for (let i = 0; i < rules.startCards; i++) {
    for (let p = 0; p < playerCount; p++) {
      const c = deck.pop();
      if (c) hands[p].push(c);
    }
  }
  // Flip first non-wild card to start discard pile cleanly
  let startCard = deck.pop()!;
  while (startCard.color === 'wild' && deck.length > 0) {
    deck.unshift(startCard);
    startCard = deck.pop()!;
  }
  return {
    playerCount,
    hands,
    drawPile: deck,
    discardPile: [startCard],
    activeColor: (startCard.color === 'wild' ? 'red' : startCard.color),
    currentTurn: 0,
    direction: 1,
    pendingDraw: 0,
    pendingKind: null,
    unoCalled: Array(playerCount).fill(false),
    winner: null,
    rules,
    lastEvent: '',
  };
}

function refillDeck(drawPile: UnoCard[], discardPile: UnoCard[]): { drawPile: UnoCard[]; discardPile: UnoCard[] } {
  if (drawPile.length > 0 || discardPile.length <= 1) return { drawPile, discardPile };
  const top = discardPile[discardPile.length - 1];
  const rest = discardPile.slice(0, -1);
  for (let i = rest.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [rest[i], rest[j]] = [rest[j], rest[i]];
  }
  return { drawPile: rest, discardPile: [top] };
}

function canPlayCard(card: UnoCard, state: UnoState, hand: UnoCard[]): boolean {
  const top = state.discardPile[state.discardPile.length - 1];
  if (!top) return true;

  // Pending +2 / +4 penalty active
  if (state.pendingDraw > 0) {
    if (!state.rules.stacking) return false;
    if (state.pendingKind === 'draw2') return card.value === 'draw2' || card.value === 'wild4';
    if (state.pendingKind === 'wild4') return card.value === 'wild4';
    return false;
  }

  if (card.value === 'wild') return true;
  if (card.value === 'wild4') {
    if (state.rules.allowAnyWild4) return true;
    const hasMatchingColor = hand.some((c) => c.color === state.activeColor);
    return !hasMatchingColor;
  }
  return card.color === state.activeColor || card.value === top.value;
}

function cardLabel(value: CardValue): string {
  switch (value) {
    case 'skip': return '⊘';
    case 'reverse': return '⇄';
    case 'draw2': return '+2';
    case 'wild': return '✦';
    case 'wild4': return '+4';
    default: return value;
  }
}

function pickBestColor(hand: UnoCard[]): UnoColor {
  const counts: Record<UnoColor, number> = { red: 0, blue: 0, green: 0, yellow: 0 };
  hand.forEach((c) => {
    if (c.color !== 'wild') counts[c.color]++;
  });
  let best: UnoColor = 'red';
  let max = -1;
  COLORS.forEach((col) => {
    if (counts[col] > max) {
      max = counts[col];
      best = col;
    }
  });
  return best;
}

function applyPlayLogic(
  prev: UnoState,
  playerIdx: number,
  cardId: number,
  chosenColor?: UnoColor
): UnoState {
  if (prev.winner !== null || prev.currentTurn !== playerIdx) return prev;
  const hand = prev.hands[playerIdx];
  const cardIdx = hand.findIndex((c) => c.id === cardId);
  if (cardIdx < 0) return prev;
  const card = hand[cardIdx];
  if (!canPlayCard(card, prev, hand)) return prev;

  const newHands = prev.hands.map((h) => [...h]);
  newHands[playerIdx].splice(cardIdx, 1);

  let { drawPile, discardPile } = refillDeck([...prev.drawPile], [...prev.discardPile, card]);
  const newUnoCalled = [...prev.unoCalled];
  let lastEvent = '';

  // UNO penalty if dropping to 1 card without calling UNO
  if (newHands[playerIdx].length === 1 && prev.rules.unoPenalty && !newUnoCalled[playerIdx]) {
    const r = refillDeck(drawPile, discardPile);
    drawPile = r.drawPile;
    discardPile = r.discardPile;
    const p1 = drawPile.pop();
    const p2 = drawPile.pop();
    if (p1) newHands[playerIdx].push(p1);
    if (p2) newHands[playerIdx].push(p2);
    lastEvent = 'UNO! +2';
  }
  if (newHands[playerIdx].length > 1) {
    newUnoCalled[playerIdx] = false;
  }

  // Victory check!
  if (newHands[playerIdx].length === 0) {
    return {
      ...prev,
      hands: newHands,
      drawPile,
      discardPile,
      activeColor: card.color === 'wild' ? (chosenColor || prev.activeColor) : card.color,
      pendingDraw: 0,
      pendingKind: null,
      winner: playerIdx,
      lastEvent: '★',
    };
  }

  // Optional 7-0 Swap rule
  if (prev.rules.swap70) {
    if (card.value === '7') {
      const target = (playerIdx + prev.direction + prev.playerCount) % prev.playerCount;
      const tmp = newHands[playerIdx];
      newHands[playerIdx] = newHands[target];
      newHands[target] = tmp;
      lastEvent = '7 ⇄';
    } else if (card.value === '0') {
      const rotated = Array.from({ length: prev.playerCount }, (_, i) => {
        const src = (i - prev.direction + prev.playerCount) % prev.playerCount;
        return newHands[src];
      });
      for (let i = 0; i < prev.playerCount; i++) newHands[i] = rotated[i];
      lastEvent = '0 ↻';
    }
  }

  let direction: 1 | -1 = prev.direction;
  let step = 1;
  let pendingDraw = prev.pendingDraw;
  let pendingKind = prev.pendingKind;
  const activeColor: UnoColor = card.color === 'wild' ? (chosenColor || pickBestColor(newHands[playerIdx])) : card.color;

  if (card.value === 'reverse') {
    direction = (direction * -1) as 1 | -1;
    if (prev.playerCount === 2) step = 2;
    lastEvent = lastEvent || '⇄';
  } else if (card.value === 'skip') {
    step = 2;
    lastEvent = lastEvent || '⊘';
  } else if (card.value === 'draw2') {
    pendingDraw += 2;
    pendingKind = 'draw2';
    lastEvent = `+${pendingDraw}`;
  } else if (card.value === 'wild4') {
    pendingDraw += 4;
    pendingKind = 'wild4';
    lastEvent = `+${pendingDraw}`;
  }

  const nextTurn = (playerIdx + direction * step + prev.playerCount * 4) % prev.playerCount;

  return {
    ...prev,
    hands: newHands,
    drawPile,
    discardPile,
    activeColor,
    direction,
    currentTurn: nextTurn,
    pendingDraw,
    pendingKind,
    unoCalled: newUnoCalled,
    lastEvent,
  };
}

function applyDrawLogic(prev: UnoState, playerIdx: number): UnoState {
  if (prev.winner !== null || prev.currentTurn !== playerIdx) return prev;
  const newHands = prev.hands.map((h) => [...h]);
  let drawPile = [...prev.drawPile];
  let discardPile = [...prev.discardPile];
  const newUnoCalled = [...prev.unoCalled];
  newUnoCalled[playerIdx] = false;

  // Forced penalty draw (+2/+4 stack)
  if (prev.pendingDraw > 0) {
    for (let i = 0; i < prev.pendingDraw; i++) {
      const r = refillDeck(drawPile, discardPile);
      drawPile = r.drawPile;
      discardPile = r.discardPile;
      const c = drawPile.pop();
      if (c) newHands[playerIdx].push(c);
    }
    const nextTurn = (playerIdx + prev.direction + prev.playerCount) % prev.playerCount;
    return {
      ...prev,
      hands: newHands,
      drawPile,
      discardPile,
      pendingDraw: 0,
      pendingKind: null,
      unoCalled: newUnoCalled,
      currentTurn: nextTurn,
      lastEvent: `+${prev.pendingDraw}`,
    };
  }

  // Normal draw (1 card or draw until match)
  let drawn = 0;
  const maxDraw = prev.rules.drawUntilMatch ? 12 : 1;
  while (drawn < maxDraw) {
    const r = refillDeck(drawPile, discardPile);
    drawPile = r.drawPile;
    discardPile = r.discardPile;
    const c = drawPile.pop();
    if (!c) break;
    newHands[playerIdx].push(c);
    drawn++;
    if (prev.rules.drawUntilMatch && canPlayCard(c, prev, newHands[playerIdx])) {
      break;
    }
  }

  const nextTurn = (playerIdx + prev.direction + prev.playerCount) % prev.playerCount;
  return {
    ...prev,
    hands: newHands,
    drawPile,
    discardPile,
    unoCalled: newUnoCalled,
    currentTurn: prev.rules.drawUntilMatch && drawn > 0 && canPlayCard(newHands[playerIdx][newHands[playerIdx].length - 1], prev, newHands[playerIdx])
      ? playerIdx
      : nextTurn,
    lastEvent: drawn > 1 ? `+${drawn}` : '',
  };
}

const UnoCardView: React.FC<{
  card: UnoCard;
  size?: 'sm' | 'md' | 'lg';
  interactive?: boolean;
  shake?: boolean;
  onClick?: () => void;
}> = ({ card, size = 'md', interactive = false, shake = false, onClick }) => {
  const isWild = card.color === 'wild';
  const pal = card.color === 'wild' ? null : COLOR_HEX[card.color];
  const dims =
    size === 'lg'
      ? 'w-20 h-28 sm:w-24 sm:h-34 text-3xl sm:text-4xl'
      : size === 'sm'
        ? 'w-11 h-16 text-base'
        : 'w-14 h-22 sm:w-16 sm:h-24 text-xl sm:text-2xl';

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={!onClick || !interactive}
      className={`relative rounded-xl shrink-0 flex items-center justify-center font-black transition-all duration-150 overflow-hidden ${dims} ${
        interactive && onClick
          ? 'cursor-pointer hover:-translate-y-2 hover:scale-[1.03] active:scale-95'
          : ''
      } ${shake ? 'ring-2 ring-rose-400 scale-95 -translate-x-1' : ''}`}
      style={{
        background: isWild
          ? 'conic-gradient(from 35deg, #dc2626 0deg 90deg, #2563eb 90deg 180deg, #eab308 180deg 270deg, #16a34a 270deg 360deg)'
          : `linear-gradient(155deg, ${pal!.light} 0%, ${pal!.bg} 32%, ${pal!.dark} 100%)`,
        border: shake ? '2.5px solid #fda4af' : '2px solid rgba(255,255,255,0.72)',
        boxShadow: shake
          ? '0 0 18px rgba(244,63,94,0.75), inset 0 1px 1px rgba(255,255,255,0.35)'
          : '0 6px 14px -4px rgba(0,0,0,0.55), inset 0 1px 1px rgba(255,255,255,0.35)',
      }}
    >
      {/* Crisp upright white inner oval */}
      <span
        className="w-[82%] h-[78%] rounded-full flex items-center justify-center rotate-[-16deg]"
        style={{
          background: isWild ? 'rgba(15,23,42,0.88)' : 'rgba(255,255,255,0.94)',
          boxShadow: 'inset 0 2px 4px rgba(0,0,0,0.18)',
        }}
      >
        <span
          className="rotate-[16deg] leading-none font-black tracking-tight"
          style={{ color: isWild ? '#ffffff' : pal!.dark }}
        >
          {cardLabel(card.value)}
        </span>
      </span>
    </button>
  );
};

interface Props {
  lang: Language;
  onOpenP2P?: () => void;
}

export const UnoGame: React.FC<Props> = ({ lang, onOpenP2P }) => {
  const ar = lang === 'ar';
  const [p2pConnected, setP2pConnected] = useState(btManager.status.connected);
  const [p2pRole, setP2pRole] = useState(btManager.status.role);
  const [showRules, setShowRules] = useState(false);
  const [wildPickerCardId, setWildPickerCardId] = useState<number | null>(null);
  const [badCardId, setBadCardId] = useState<number | null>(null);
  const [peekActive, setPeekActive] = useState(false);
  const badCardTimerRef = useRef<number | null>(null);

  const [state, setState] = useState<UnoState>(() => {
    const saved = loadGameState<UnoState>('uno');
    if (saved && Array.isArray(saved.hands) && saved.hands.length >= 2 && saved.discardPile?.length) {
      return { ...saved, rules: { ...DEFAULT_RULES, ...(saved.rules || {}) } };
    }
    return createInitialState(4, DEFAULT_RULES);
  });

  const { seat: mySeat, here, names } = useLink();
  /** Fewer players than this cannot sit down with everybody who is linked */
  const need = Math.max(2, ...here.map((s) => s + 1)) as 2 | 3 | 4;
  const isHost = !p2pConnected || p2pRole !== 'guest';

  useEffect(() => {
    return btManager.onStatus((st) => {
      setP2pConnected(st.connected);
      setP2pRole(st.role);
    });
  }, []);

  useEffect(() => {
    if (isHost) {
      saveGameState('uno', state);
    }
  }, [state, isHost]);

  // Whoever links gets a chair in a fresh game. The guest asks for the cards as soon as the game is open.
  const guest = useRef(false);
  useEffect(() => {
    if (p2pConnected && isHost) setState((s) => (s.duo && s.winner === null && s.playerCount >= need ? s : { ...createInitialState(need, s.rules), duo: true }));
    else if (p2pConnected) btManager.send({ game: 'uno', type: 'JOIN' });
    else if (guest.current) setState((s) => createInitialState(s.playerCount, s.rules));
    guest.current = p2pConnected && !isHost;
  }, [p2pConnected, isHost, need]);

  // The host's phone holds the game and shows it to the other one over the Wi-Fi
  useEffect(() => {
    if (p2pConnected && isHost) {
      btManager.send({ game: 'uno', type: 'STATE', payload: state });
    }
  }, [state, p2pConnected, isHost]);

  useEffect(() => {
    return btManager.listen('uno', (msg) => {
      const from = msg.seat || 1;
      if (msg.type === 'STATE' && !isHost && msg.payload) {
        setState(msg.payload as UnoState);
      } else if (isHost && msg.type === 'PLAY') {
        const d = msg.payload as { cardId: number; color?: UnoColor };
        setState((prev) => applyPlayLogic(prev, from, d.cardId, d.color));
      } else if (isHost && msg.type === 'JOIN') {
        setState((prev) => ({ ...prev }));
      } else if (isHost && msg.type === 'AGAIN') {
        setState((prev) => (prev.winner === null ? prev : { ...createInitialState(prev.playerCount, prev.rules), duo: true }));
      } else if (isHost && msg.type === 'DRAW') {
        setState((prev) => applyDrawLogic(prev, from));
      } else if (isHost && msg.type === 'UNO') {
        setState((prev) => {
          const u = [...prev.unoCalled];
          u[from] = true;
          return { ...prev, unoCalled: u };
        });
      }
    });
  }, [isHost]);

  // Every player gets their own result on their own phone, and more opponents are worth more
  useResult(state.winner !== null, () => {
    const won = state.winner === mySeat;
    recordGameStats('uno', won ? (state.hands.length - 1) * 100 : 0, won);
  });

  const handlePlay = useCallback(
    (cardId: number, chosenColor?: UnoColor) => {
      if (state.winner !== null || state.currentTurn !== mySeat) return;
      const myCards = state.hands[mySeat] || [];
      const card = myCards.find((c) => c.id === cardId);
      if (!card) return;
      if (!canPlayCard(card, state, myCards)) {
        soundFx.playBeep(190, 0.08, 'sawtooth');
        setBadCardId(cardId);
        if (badCardTimerRef.current) window.clearTimeout(badCardTimerRef.current);
        badCardTimerRef.current = window.setTimeout(() => setBadCardId(null), 360);
        return;
      }
      if (card.color === 'wild' && !chosenColor) {
        setWildPickerCardId(cardId);
        return;
      }
      setWildPickerCardId(null);
      setBadCardId(null);
      soundFx.playCardPlace();
      if (!isHost && p2pConnected) {
        btManager.send({ game: 'uno', type: 'PLAY', payload: { cardId, color: chosenColor } });
        return;
      }
      setState((prev) => applyPlayLogic(prev, mySeat, cardId, chosenColor));
    },
    [state, mySeat, isHost, p2pConnected]
  );

  useEffect(() => {
    return () => {
      if (badCardTimerRef.current) window.clearTimeout(badCardTimerRef.current);
    };
  }, []);

  // Random 2-second opponent hand peek twist during active play
  useEffect(() => {
    if (state.winner !== null || !state.rules.randomPeek) {
      setPeekActive(false);
      return;
    }
    let waitTimer: number | null = null;
    let hideTimer: number | null = null;
    let cancelled = false;

    const scheduleNext = () => {
      const delay = 16000 + Math.random() * 16000;
      waitTimer = window.setTimeout(() => {
        if (cancelled) return;
        setPeekActive(true);
        soundFx.playCardFlip();
        hideTimer = window.setTimeout(() => {
          if (cancelled) return;
          setPeekActive(false);
          scheduleNext();
        }, 2000);
      }, delay);
    };

    scheduleNext();
    return () => {
      cancelled = true;
      if (waitTimer) window.clearTimeout(waitTimer);
      if (hideTimer) window.clearTimeout(hideTimer);
    };
  }, [state.winner, state.rules.randomPeek]);

  const handleDraw = useCallback(() => {
    if (state.currentTurn !== mySeat || state.winner !== null) return;
    soundFx.playCardFlip();
    if (!isHost && p2pConnected) {
      btManager.send({ game: 'uno', type: 'DRAW' });
      return;
    }
    setState((prev) => applyDrawLogic(prev, mySeat));
  }, [state.currentTurn, state.winner, mySeat, isHost, p2pConnected]);

  const handleCallUno = useCallback(() => {
    soundFx.playBeep(880, 0.08, 'triangle');
    if (!isHost && p2pConnected) {
      btManager.send({ game: 'uno', type: 'UNO' });
      return;
    }
    setState((prev) => {
      const u = [...prev.unoCalled];
      u[mySeat] = true;
      return { ...prev, unoCalled: u, lastEvent: 'UNO!' };
    });
  }, [isHost, p2pConnected, mySeat]);

  const restart = useCallback(
    (nextCount: 2 | 3 | 4 = state.playerCount, nextRules: UnoRules = state.rules) => {
      soundFx.playBeep(520, 0.06, 'triangle');
      setWildPickerCardId(null);
      if (!isHost) {
        btManager.send({ game: 'uno', type: 'AGAIN' });
        return;
      }
      setState({ ...createInitialState(nextCount, nextRules), duo: p2pConnected });
    },
    [state.playerCount, state.rules, isHost, p2pConnected]
  );

  // Host runs CPU turns for seats that aren't controlled by humans
  useEffect(() => {
    if (!isHost || state.winner !== null) return;
    if (here.includes(state.currentTurn)) return;

    const timer = window.setTimeout(() => {
      setState((prev) => {
        if (prev.winner !== null) return prev;
        const turn = prev.currentTurn;
        if (here.includes(turn)) return prev;
        const hand = prev.hands[turn];
        const playable = hand.filter((c) => canPlayCard(c, prev, hand));

        if (playable.length === 0) {
          soundFx.playCardFlip();
          return applyDrawLogic(prev, turn);
        }

        // Smart CPU: prefer stacking/action/number matching color, save wild4 for later
        playable.sort((a, b) => {
          const score = (c: UnoCard) =>
            c.value === 'draw2' ? 5 : c.value === 'skip' || c.value === 'reverse' ? 4 : c.color !== 'wild' ? 3 : c.value === 'wild' ? 2 : 1;
          return score(b) - score(a);
        });
        const choice = playable[0];
        const pre = { ...prev, unoCalled: [...prev.unoCalled] };
        // CPU remembers UNO 85% of the time for playful fairness
        if (hand.length === 2 && Math.random() < 0.85) {
          pre.unoCalled[turn] = true;
        }
        soundFx.playCardPlace();
        return applyPlayLogic(pre, turn, choice.id, choice.color === 'wild' ? pickBestColor(hand) : undefined);
      });
    }, 780);
    return () => window.clearTimeout(timer);
  }, [state.currentTurn, state.winner, state.hands, isHost, here]);

  const topCard = state.discardPile[state.discardPile.length - 1];
  const myHand = state.hands[mySeat] || [];
  const isMyTurn = state.currentTurn === mySeat && state.winner === null;
  const activeHex = COLOR_HEX[state.activeColor];

  const opponents = Array.from({ length: state.playerCount }, (_, i) => i).filter((i) => i !== mySeat);
  const canCallUno = myHand.length <= 2 && !state.unoCalled[mySeat] && state.winner === null;
  const { showModal } = useWinReveal(state.winner !== null, 0, { holdMs: 1200, silent: true });

  const seatLabel = (seat: number) => {
    if (seat === mySeat) return ar ? 'أنت' : 'You';
    if (here.includes(seat)) return names[seat] || (ar ? 'صاحبك' : 'Friend');
    return ar ? `كمبيوتر ${seat}` : `CPU ${seat}`;
  };

  return (
    <div className="w-full max-w-2xl mx-auto flex flex-col gap-3 select-none" dir={ar ? 'rtl' : 'ltr'}>
      <div className="arcade-panel flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-2xl text-xs">
        <div className="flex items-center gap-1.5">
          <div className="arcade-well flex items-center gap-1 p-1 rounded-xl" dir="ltr">
            <Users className="w-3.5 h-3.5 arcade-muted mx-1" />
            {([2, 3, 4] as const).map((cnt) => (
              <button
                key={cnt}
                type="button"
                disabled={!isHost || cnt < need}
                onClick={() => restart(cnt, state.rules)}
                className={`px-2.5 py-1 rounded-lg font-black font-num text-[11px] cursor-pointer disabled:opacity-25 ${
                  state.playerCount === cnt ? 'arcade-btn-primary' : 'opacity-75 hover:opacity-100'
                }`}
              >
                {cnt}
              </button>
            ))}
          </div>
          {/* Who sits at the table: persons and computers */}
          <span data-who className="text-sm tracking-tighter" dir="ltr">
            {Array.from({ length: state.playerCount }, (_, i) => (here.includes(i) ? '🧑' : '🤖')).join('')}
          </span>

          <button
            type="button"
            onClick={() => setShowRules(true)}
            disabled={!isHost}
            className="arcade-btn px-2.5 py-1.5 rounded-xl font-bold flex items-center gap-1"
            title={ar ? 'شروط اللعب' : 'House Rules'}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{ar ? 'الشروط' : 'Rules'}</span>
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onOpenP2P?.()}
            className={`px-2.5 py-1.5 rounded-xl font-bold flex items-center gap-1 ${
              p2pConnected ? 'arcade-btn-primary' : 'arcade-btn'
            }`}
            title={ar ? 'العبوا عالواي فاي بدون نت' : 'Play over Wi-Fi, no internet'}
          >
            <Wifi className="w-3.5 h-3.5" />
            <span>{p2pConnected ? (ar ? 'متصل' : 'Linked') : ar ? 'واي فاي' : 'Wi-Fi'}</span>
          </button>
          <button
            type="button"
            onClick={() => isHost && restart(state.playerCount, state.rules)}
            disabled={!isHost}
            className="arcade-btn p-1.5 rounded-xl"
            aria-label="New game"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Random 2s Peek Banner */}
      {peekActive && (
        <div
          className="mx-auto px-3.5 py-1 rounded-full text-[11px] font-black flex items-center gap-1.5 shadow-lg animate-pulse"
          style={{ backgroundColor: '#f59e0b', color: '#1c1917' }}
        >
          <Eye className="w-3.5 h-3.5" />
          <span>{ar ? 'كشف الأوراق — ثانيتين!' : 'Cards Revealed — 2s!'}</span>
        </div>
      )}

      {/* Opponents row */}
      <div className="flex items-center justify-center gap-2 sm:gap-4 flex-wrap">
        {opponents.map((seat) => {
          const active = state.currentTurn === seat && state.winner === null;
          const isWinner = state.winner === seat;
          const hand = state.hands[seat] || [];
          const cnt = hand.length;
          return (
            <div
              key={seat}
              className={`arcade-well px-3 py-2 rounded-2xl flex flex-col gap-1.5 transition-all ${
                isWinner ? 'scale-110' : ''
              }`}
              style={{
                borderColor: isWinner ? '#facc15' : peekActive ? '#f59e0b' : active ? activeHex.bg : 'var(--arcade-border)',
                boxShadow: isWinner
                  ? '0 0 0 3px #facc15, 0 0 22px rgba(250,204,21,0.85)'
                  : peekActive
                    ? '0 0 18px rgba(245,158,11,0.55)'
                    : active
                      ? `0 0 18px ${activeHex.glow}`
                      : undefined,
              }}
            >
              <div className="flex items-center justify-between gap-2.5">
                <div className="flex flex-col">
                  <span className="text-[11px] font-extrabold leading-tight">{seatLabel(seat)}</span>
                  <span className="text-[10px] arcade-muted font-num">
                    {state.unoCalled[seat] && cnt === 1 ? 'UNO!' : `${cnt} ${ar ? 'ورقة' : 'cards'}`}
                  </span>
                </div>
                {!peekActive && (
                  <div className="w-7 h-10 rounded-lg card-back-pattern flex items-center justify-center text-xs font-black font-num text-white shadow">
                    {cnt}
                  </div>
                )}
              </div>

              {peekActive && (
                <div className="flex flex-wrap items-center justify-center gap-1 max-w-[180px]" dir="ltr">
                  {hand.map((c) => {
                    const isWild = c.color === 'wild';
                    const pal = c.color === 'wild' ? null : COLOR_HEX[c.color];
                    return (
                      <span
                        key={c.id}
                        className="w-6 h-8 rounded-md flex items-center justify-center text-[10px] font-black shadow border border-white/75"
                        style={{
                          background: isWild
                            ? 'conic-gradient(from 35deg, #dc2626 0deg 90deg, #2563eb 90deg 180deg, #eab308 180deg 270deg, #16a34a 270deg 360deg)'
                            : `linear-gradient(155deg, ${pal!.light} 0%, ${pal!.bg} 40%, ${pal!.dark} 100%)`,
                          color: isWild ? '#ffffff' : c.color === 'yellow' ? '#1c1917' : '#ffffff',
                        }}
                      >
                        {cardLabel(c.value)}
                      </span>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Center Table: Active Color Glow + Draw Pile + Top Discard Card */}
      <div
        className="arcade-well rounded-3xl p-4 sm:p-6 flex flex-col items-center gap-3 relative overflow-hidden"
        style={{
          background: `radial-gradient(circle at 50% 50%, ${activeHex.glow} 0%, transparent 68%)`,
        }}
        dir="ltr"
      >
        {/* Direction & status pills */}
        <div className="flex items-center gap-2 text-xs font-bold">
          <span
            className="px-2.5 py-1 rounded-full text-white flex items-center gap-1 shadow"
            style={{ backgroundColor: activeHex.bg }}
          >
            {state.direction === 1 ? <ArrowRight className="w-3.5 h-3.5" /> : <ArrowLeft className="w-3.5 h-3.5" />}
            <span>{state.direction === 1 ? 'CW' : 'CCW'}</span>
          </span>

          {state.pendingDraw > 0 && (
            <span className="px-2.5 py-1 rounded-full bg-rose-600 text-white font-black font-num animate-pulse shadow">
              +{state.pendingDraw}
            </span>
          )}

          {state.lastEvent && state.pendingDraw === 0 && (
            <span className="px-2.5 py-1 rounded-full arcade-panel font-black font-num">
              {state.lastEvent}
            </span>
          )}
        </div>

        <div className="flex items-center justify-center gap-5 sm:gap-8">
          {/* Draw Deck */}
          <button
            type="button"
            onClick={handleDraw}
            disabled={!isMyTurn}
            className={`relative w-20 h-28 sm:w-24 sm:h-34 rounded-xl card-back-pattern flex flex-col items-center justify-center gap-1 transition-transform ${
              isMyTurn ? 'cursor-pointer hover:scale-105 active:scale-95' : 'opacity-65 cursor-not-allowed'
            }`}
            style={{
              boxShadow: '0 10px 20px -6px rgba(0,0,0,0.65)',
            }}
          >
            <span className="text-sm font-black text-white drop-shadow">
              {state.pendingDraw > 0 ? `+${state.pendingDraw}` : 'DRAW'}
            </span>
            <span className="text-[10px] font-num text-white/80">{state.drawPile.length}</span>
          </button>

          {/* Discard Pile */}
          {topCard && (
            <div
              className={`rounded-2xl transition-all duration-300 ${
                state.winner !== null ? 'scale-110 p-1' : ''
              }`}
              style={
                state.winner !== null
                  ? { boxShadow: '0 0 0 3px #facc15, 0 0 26px rgba(250,204,21,0.9)' }
                  : undefined
              }
            >
              <UnoCardView card={topCard} size="lg" />
            </div>
          )}
        </div>

        {/* Turn cue + UNO shout button */}
        <div className="flex items-center gap-3 mt-1">
          <span className="text-xs font-extrabold">
            {state.winner !== null
              ? state.winner === mySeat
                ? ar ? 'فزت!' : 'You Win!'
                : `${seatLabel(state.winner)} ${ar ? 'فاز!' : 'Wins!'}`
              : isMyTurn
                ? ar ? 'دورك الآن' : 'Your Turn'
                : `${seatLabel(state.currentTurn)}...`}
          </span>

          {canCallUno && (
            <button
              type="button"
              onClick={handleCallUno}
              className="px-4 py-1 rounded-full bg-rose-600 text-white text-xs font-black shadow-lg animate-bounce cursor-pointer hover:brightness-110 active:scale-95"
            >
              UNO!
            </button>
          )}
        </div>
      </div>

      {/* Player Hand (zero play hints — player decides every move!) */}
      <div className="w-full overflow-x-auto pb-2 pt-3 px-1" dir="ltr">
        <div className="flex items-end justify-center gap-1.5 sm:gap-2 min-w-max mx-auto">
          {myHand.map((card) => (
            <UnoCardView
              key={card.id}
              card={card}
              size="md"
              interactive={isMyTurn}
              shake={badCardId === card.id}
              onClick={() => handlePlay(card.id)}
            />
          ))}
        </div>
      </div>

      {/* Wild Color Picker Modal */}
      {wildPickerCardId !== null && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
          onClick={() => setWildPickerCardId(null)}
        >
          <div
            className="arcade-mother-board rounded-3xl p-5 max-w-xs w-full text-center space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-base font-extrabold">{ar ? 'اختر اللون' : 'Choose Color'}</h3>
            <div className="grid grid-cols-2 gap-3">
              {COLORS.map((col) => (
                <button
                  key={col}
                  type="button"
                  onClick={() => handlePlay(wildPickerCardId, col)}
                  className="h-16 rounded-2xl shadow-lg active:scale-95 transition-transform cursor-pointer border-2 border-white/60"
                  style={{
                    background: `linear-gradient(145deg, ${COLOR_HEX[col].light}, ${COLOR_HEX[col].bg})`,
                  }}
                  aria-label={col}
                />
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Disputed House Rules Modal (الشروط المختلف عليها) */}
      {showRules && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
          dir={ar ? 'rtl' : 'ltr'}
          onClick={() => setShowRules(false)}
        >
          <div
            className="arcade-mother-board rounded-3xl p-5 max-w-sm w-full space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold">
                {ar ? 'إعدادات شروط أونو' : 'UNO House Rules'}
              </h3>
              <button type="button" onClick={() => setShowRules(false)} className="arcade-btn w-8 h-8 rounded-xl flex items-center justify-center">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2 text-xs font-bold">
              {(
                [
                  ['stacking', ar ? 'تجميع السحب (+2 على +2 / +4 على +4)' : 'Stack +2 and +4 penalties'],
                  ['drawUntilMatch', ar ? 'اسحب حتى تجد ورقة صالحة' : 'Draw until playable card'],
                  ['allowAnyWild4', ar ? 'السماح بلعب +4 في أي وقت' : 'Allow Wild +4 anytime'],
                  ['unoPenalty', ar ? 'غرامة ورقتين عند نسيان UNO' : 'Penalty +2 if forgetting UNO'],
                  ['swap70', ar ? 'قاعدة 7–0 (تبديل وتدوير الأيادي)' : '7–0 Rule (Swap & Rotate hands)'],
                  ['randomPeek', ar ? 'كشف عشوائي لأوراق اللاعبين (ثانيتين)' : 'Random 2s opponent peek'],
                ] as const
              ).map(([key, label]) => {
                const enabled = state.rules[key];
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() =>
                      setState((prev) => ({
                        ...prev,
                        rules: { ...prev.rules, [key]: !prev.rules[key] },
                      }))
                    }
                    className="w-full arcade-well px-3 py-2.5 rounded-xl flex items-center justify-between gap-3 cursor-pointer"
                  >
                    <span className="text-start">{label}</span>
                    <span
                      className="px-2.5 py-0.5 rounded-full text-[11px] font-black shrink-0"
                      style={{
                        backgroundColor: enabled ? 'var(--arcade-primary)' : 'var(--arcade-surface-alt)',
                        color: enabled ? 'var(--arcade-primary-ink)' : 'var(--arcade-muted)',
                      }}
                    >
                      {enabled ? (ar ? 'نعم' : 'ON') : ar ? 'لا' : 'OFF'}
                    </span>
                  </button>
                );
              })}

              {/* Starting cards toggle (5 or 7) */}
              <div className="arcade-well px-3 py-2.5 rounded-xl flex items-center justify-between">
                <span>{ar ? 'عدد الأوراق بالبداية' : 'Starting Hand'}</span>
                <div className="flex gap-1.5" dir="ltr">
                  {([5, 7] as const).map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() =>
                        setState((prev) => ({
                          ...prev,
                          rules: { ...prev.rules, startCards: n },
                        }))
                      }
                      className={`px-3 py-1 rounded-lg font-num font-black cursor-pointer ${
                        state.rules.startCards === n ? 'arcade-btn-primary' : 'arcade-btn'
                      }`}
                    >
                      {n}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                setShowRules(false);
                if (isHost) restart(state.playerCount, state.rules);
              }}
              className="arcade-btn-primary w-full py-2.5 rounded-2xl text-sm font-black"
            >
              {ar ? 'تطبيق وبدء جولة جديدة' : 'Apply & New Deal'}
            </button>
          </div>
        </div>
      )}

      {/* Victory Finale */}
      {showModal && state.winner === mySeat && (
        <VictoryOverlay
          gameId="uno"
          headline="UNO! ★"
          score={ar ? `${state.playerCount} لاعبين` : `${state.playerCount}P`}
          onReplay={() => restart()}
          replayLabel={ar ? 'جولة جديدة' : 'Play Again'}
        />
      )}

      {showModal && state.winner !== null && state.winner !== mySeat && <Defeat gameId="uno" headline={`${seatLabel(state.winner)} ${ar ? 'فاز!' : 'wins!'}`} onReplay={() => restart()} replayLabel={ar ? 'جولة جديدة' : 'Play again'} />}
    </div>
  );
};
