import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Language } from '../types/arcade';
import { soundFx } from '../utils/audio';
import { saveGameState, loadGameState, clearGameState, recordGameStats } from '../utils/storage';
import { useTable } from '../hooks/useTable';
import { VictoryOverlay } from '../components/VictoryOverlay';
import { Defeat } from '../components/Defeat';
import { RotateCcw, Dices, Bot, User, Sparkles } from 'lucide-react';

interface LudoGameProps {
  lang: Language;
}

type PlayerId = 0 | 1 | 2 | 3;

interface LudoState {
  activePlayers: PlayerId[];
  bots: Record<PlayerId, boolean>;
  tokens: Record<PlayerId, [number, number, number, number]>; // -1 = yard, 0..50 = track steps, 51..55 = home lane, 56 = home
  turnIdx: number;
  dice: number | null;
  phase: 'roll' | 'move' | 'over';
  winner: PlayerId | null;
  sixStreak: number;
  captures: Record<PlayerId, number>;
  lastNote: string;
  /** How many throws so far and the last one, for the phone that did not throw */
  thrown?: [number, number];
}

const PLAYER_META: Record<
  PlayerId,
  { nameEn: string; nameAr: string; hex: string; light: string; dark: string; start: number }
> = {
  0: { nameEn: 'Red', nameAr: 'الأحمر', hex: '#ef4444', light: '#fca5a5', dark: '#991b1b', start: 0 },
  1: { nameEn: 'Green', nameAr: 'الأخضر', hex: '#22c55e', light: '#86efac', dark: '#166534', start: 13 },
  2: { nameEn: 'Yellow', nameAr: 'الأصفر', hex: '#eab308', light: '#fef08a', dark: '#854d0e', start: 26 },
  3: { nameEn: 'Blue', nameAr: 'الأزرق', hex: '#3b82f6', light: '#93c5fd', dark: '#1e40af', start: 39 },
};

// Exact 52-cell clockwise outer loop on a 15x15 Ludo board: [row, col]
const TRACK: [number, number][] = [
  [6, 1], [6, 2], [6, 3], [6, 4], [6, 5],
  [5, 6], [4, 6], [3, 6], [2, 6], [1, 6], [0, 6],
  [0, 7], [0, 8],
  [1, 8], [2, 8], [3, 8], [4, 8], [5, 8],
  [6, 9], [6, 10], [6, 11], [6, 12], [6, 13], [6, 14],
  [7, 14], [8, 14],
  [8, 13], [8, 12], [8, 11], [8, 10], [8, 9],
  [9, 8], [10, 8], [11, 8], [12, 8], [13, 8], [14, 8],
  [14, 7], [14, 6],
  [13, 6], [12, 6], [11, 6], [10, 6], [9, 6],
  [8, 5], [8, 4], [8, 3], [8, 2], [8, 1], [8, 0],
  [7, 0], [6, 0],
];

const HOME_LANES: Record<PlayerId, [number, number][]> = {
  0: [[7, 1], [7, 2], [7, 3], [7, 4], [7, 5]],
  1: [[1, 7], [2, 7], [3, 7], [4, 7], [5, 7]],
  2: [[7, 13], [7, 12], [7, 11], [7, 10], [7, 9]],
  3: [[13, 7], [12, 7], [11, 7], [10, 7], [9, 7]],
};

const YARD_SLOTS: Record<PlayerId, [number, number][]> = {
  0: [[1.6, 1.6], [1.6, 3.4], [3.4, 1.6], [3.4, 3.4]],
  1: [[1.6, 10.6], [1.6, 12.4], [3.4, 10.6], [3.4, 12.4]],
  2: [[10.6, 10.6], [10.6, 12.4], [12.4, 10.6], [12.4, 12.4]],
  3: [[10.6, 1.6], [10.6, 3.4], [12.4, 1.6], [12.4, 3.4]],
};

const HOME_SLOTS: Record<PlayerId, [number, number]> = {
  0: [7, 6.25],
  1: [6.25, 7],
  2: [7, 7.75],
  3: [7.75, 7],
};

const SAFE_INDICES = new Set([0, 8, 13, 21, 26, 34, 39, 47]);

function globalTrackIdx(player: PlayerId, step: number): number {
  return (PLAYER_META[player].start + step) % 52;
}

function getTokenCoords(player: PlayerId, slotIdx: number, step: number): [number, number] {
  if (step === -1) return YARD_SLOTS[player][slotIdx];
  if (step >= 0 && step <= 50) return TRACK[globalTrackIdx(player, step)];
  if (step >= 51 && step <= 55) return HOME_LANES[player][step - 51];
  return HOME_SLOTS[player];
}

function canMoveToken(step: number, dice: number): boolean {
  if (step === -1) return dice === 6;
  if (step >= 56) return false;
  return step + dice <= 56;
}

type Preset = '1v3' | '2p' | '3p' | '4p' | 'duo';

function createInitialState(preset: Preset): LudoState {
  const activePlayers: PlayerId[] =
    preset === '2p' ? [0, 2] : preset === '3p' ? [0, 1, 2] : [0, 1, 2, 3];
  const bots: Record<PlayerId, boolean> =
    preset === '1v3'
      ? { 0: false, 1: true, 2: true, 3: true }
      : { 0: false, 1: preset === 'duo', 2: false, 3: preset === 'duo' };
  return {
    activePlayers,
    bots,
    tokens: {
      0: [-1, -1, -1, -1],
      1: [-1, -1, -1, -1],
      2: [-1, -1, -1, -1],
      3: [-1, -1, -1, -1],
    },
    turnIdx: 0,
    dice: null,
    phase: 'roll',
    winner: null,
    sixStreak: 0,
    captures: { 0: 0, 1: 0, 2: 0, 3: 0 },
    lastNote: '',
  };
}

const DICE_PIPS: Record<number, [number, number][]> = {
  1: [[50, 50]],
  2: [[28, 28], [72, 72]],
  3: [[28, 28], [50, 50], [72, 72]],
  4: [[28, 28], [72, 28], [28, 72], [72, 72]],
  5: [[28, 28], [72, 28], [50, 50], [28, 72], [72, 72]],
  6: [[28, 24], [72, 24], [28, 50], [72, 50], [28, 76], [72, 76]],
};

export const LudoGame: React.FC<LudoGameProps> = ({ lang }) => {
  const ar = lang === 'ar';
  const [state, setState] = useState<LudoState>(() => loadGameState<LudoState>('ludo') || createInitialState('1v3'));
  const { linked, host, seat, ask } = useTable<LudoState>('ludo', state, setState, () => createInitialState('2p'), () => loadGameState<LudoState>('ludo') || createInitialState('1v3'), (type, payload, from) => {
    if (type === 'NEW') return setState(createInitialState(payload));
    if (linked && currentPlayer !== from * 2) return;
    if (type === 'ROLL') triggerRoll();
    else if (type === 'MOVE') setState((prev) => (prev.phase === 'move' ? moveToken(payload, prev) : prev));
  });
  const mine = (seat * 2) as PlayerId;
  const [rolling, setRolling] = useState(false);
  const [displayDice, setDisplayDice] = useState<number>(state.dice || 6);
  const rollTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!linked) saveGameState('ludo', state);
  }, [state, linked]);

  // The other phone threw: the dice turns here too
  const throws = state.thrown?.[0];
  useEffect(() => {
    if (host || !throws) return;
    setDisplayDice(state.thrown![1]);
    setRolling(true);
    soundFx.playBeep(520, 0.04, 'triangle');
    const t = window.setTimeout(() => setRolling(false), 320);
    return () => window.clearTimeout(t);
  }, [throws, host]);

  useEffect(() => () => {
    if (rollTimerRef.current !== null) window.clearTimeout(rollTimerRef.current);
  }, []);

  const currentPlayer = state.activePlayers[state.turnIdx % state.activePlayers.length];
  const isBotTurn = state.bots[currentPlayer];

  const movableTokens =
    state.phase === 'move' && state.dice !== null
      ? state.tokens[currentPlayer]
          .map((step, i) => (canMoveToken(step, state.dice!) ? i : -1))
          .filter((i) => i >= 0)
      : [];

  const moveToken = useCallback(
    (tokenIdx: number, st: LudoState): LudoState => {
      const p = st.activePlayers[st.turnIdx % st.activePlayers.length];
      const d = st.dice;
      if (d === null) return st;
      const cur = st.tokens[p][tokenIdx];
      if (!canMoveToken(cur, d)) return st;

      const nextStep = cur === -1 ? 0 : cur + d;
      const nextTokens: Record<PlayerId, [number, number, number, number]> = {
        0: [...st.tokens[0]] as [number, number, number, number],
        1: [...st.tokens[1]] as [number, number, number, number],
        2: [...st.tokens[2]] as [number, number, number, number],
        3: [...st.tokens[3]] as [number, number, number, number],
      };
      nextTokens[p][tokenIdx] = nextStep;

      let captured = false;
      const nextCaptures = { ...st.captures };
      if (nextStep >= 0 && nextStep <= 50) {
        const targetG = globalTrackIdx(p, nextStep);
        if (!SAFE_INDICES.has(targetG)) {
          for (const other of st.activePlayers) {
            if (other === p) continue;
            for (let k = 0; k < 4; k++) {
              const oStep = nextTokens[other][k];
              if (oStep >= 0 && oStep <= 50 && globalTrackIdx(other, oStep) === targetG) {
                nextTokens[other][k] = -1;
                captured = true;
                nextCaptures[p] = (nextCaptures[p] || 0) + 1;
              }
            }
          }
        }
      }

      const reachedHome = nextStep === 56;
      const allHome = nextTokens[p].every((s) => s === 56);

      if (allHome) {
        if (!st.bots[p]) soundFx.playVictory('ludo');
        // Ranked only for one person against computers: on a shared phone nobody knows who won
        if (st.activePlayers.filter((x) => !st.bots[x]).length === 1) {
          recordGameStats('ludo', st.bots[p] ? 0 : (st.activePlayers.length - 1) * 100 + nextCaptures[p] * 25, !st.bots[p]);
        }
        return {
          ...st,
          tokens: nextTokens,
          captures: nextCaptures,
          phase: 'over',
          winner: p,
          lastNote: ar ? `فاز ${PLAYER_META[p].nameAr}!` : `${PLAYER_META[p].nameEn} Wins!`,
        };
      }

      if (captured) soundFx.playCapture();
      else if (reachedHome) soundFx.playMatch();
      else soundFx.playMove();

      const bonusRoll = d === 6 || captured || reachedHome;
      const nextTurnIdx = bonusRoll ? st.turnIdx : (st.turnIdx + 1) % st.activePlayers.length;

      return {
        ...st,
        tokens: nextTokens,
        captures: nextCaptures,
        turnIdx: nextTurnIdx,
        dice: null,
        phase: 'roll',
        sixStreak: d === 6 ? st.sixStreak : 0,
        lastNote: captured
          ? ar
            ? '💥 أكلت حجراً! رمية إضافية'
            : '💥 Capture! Bonus roll!'
          : reachedHome
            ? ar
              ? '⭐ وصل للبيت! رمية إضافية'
              : '⭐ Home! Bonus roll!'
            : d === 6
              ? ar
                ? '🎲 ستة! رمية إضافية'
                : '🎲 Rolled 6! Roll again!'
              : '',
      };
    },
    [ar]
  );

  const chooseBestBotMove = useCallback((st: LudoState): number => {
    const p = st.activePlayers[st.turnIdx % st.activePlayers.length];
    const d = st.dice!;
    const valid = st.tokens[p]
      .map((step, i) => (canMoveToken(step, d) ? i : -1))
      .filter((i) => i >= 0);
    if (valid.length <= 1) return valid[0] ?? 0;

    let bestIdx = valid[0];
    let bestScore = -1e9;
    for (const idx of valid) {
      const cur = st.tokens[p][idx];
      const nxt = cur === -1 ? 0 : cur + d;
      let score = nxt * 1.4;
      if (nxt === 56) score += 240;
      if (cur === -1) score += 95;
      if (nxt >= 51) score += 70;
      if (nxt >= 0 && nxt <= 50) {
        const g = globalTrackIdx(p, nxt);
        if (SAFE_INDICES.has(g)) score += 65;
        else {
          for (const other of st.activePlayers) {
            if (other === p) continue;
            if (st.tokens[other].some((os) => os >= 0 && os <= 50 && globalTrackIdx(other, os) === g)) {
              score += 170;
            }
          }
        }
      }
      if (cur >= 0 && cur <= 50 && !SAFE_INDICES.has(globalTrackIdx(p, cur))) {
        score += 22;
      }
      score += Math.random() * 6;
      if (score > bestScore) {
        bestScore = score;
        bestIdx = idx;
      }
    }
    return bestIdx;
  }, []);

  const triggerRoll = useCallback(() => {
    if (rolling || state.phase !== 'roll' || state.winner !== null) return;
    setRolling(true);
    let ticks = 0;
    const stepAnim = () => {
      ticks++;
      setDisplayDice(1 + Math.floor(Math.random() * 6));
      soundFx.playBeep(320 + ticks * 40, 0.025, 'triangle');
      if (ticks < 7) {
        rollTimerRef.current = window.setTimeout(stepAnim, 45);
      } else {
        const finalVal = 1 + Math.floor(Math.random() * 6);
        setDisplayDice(finalVal);
        setRolling(false);
        setState((was) => {
          const prev: LudoState = { ...was, thrown: [(was.thrown?.[0] || 0) + 1, finalVal] };
          const p = prev.activePlayers[prev.turnIdx % prev.activePlayers.length];
          const nextStreak = finalVal === 6 ? prev.sixStreak + 1 : 0;
          if (nextStreak >= 3) {
            soundFx.playDrop();
            return {
              ...prev,
              dice: null,
              phase: 'roll',
              sixStreak: 0,
              turnIdx: (prev.turnIdx + 1) % prev.activePlayers.length,
              lastNote: ar ? '3 ستات متتالية — ينتقل الدور!' : 'Three 6s in a row — turn skipped!',
            };
          }
          const valid = prev.tokens[p]
            .map((step, i) => (canMoveToken(step, finalVal) ? i : -1))
            .filter((i) => i >= 0);

          if (valid.length === 0) {
            soundFx.playDrop();
            return {
              ...prev,
              dice: null,
              phase: 'roll',
              sixStreak: 0,
              turnIdx: (prev.turnIdx + 1) % prev.activePlayers.length,
              lastNote: ar ? `رمى ${finalVal} — لا حركة متاحة` : `Rolled ${finalVal} — no valid move`,
            };
          }

          const updated: LudoState = {
            ...prev,
            dice: finalVal,
            phase: 'move',
            sixStreak: nextStreak,
            lastNote: ar ? `اختر حجراً للتحرك (${finalVal})` : `Pick a piece to move (${finalVal})`,
          };

          // Auto-move when human only has 1 unique move position
          const uniqueSteps = new Set(valid.map((i) => prev.tokens[p][i]));
          if (!prev.bots[p] && uniqueSteps.size === 1) {
            return moveToken(valid[0], updated);
          }
          return updated;
        });
      }
    };
    stepAnim();
  }, [rolling, state.phase, state.winner, ar, moveToken]);

  // Bot automation
  useEffect(() => {
    if (!host || state.winner !== null || !isBotTurn || rolling) return;
    if (state.phase === 'roll') {
      const t = window.setTimeout(triggerRoll, 460);
      return () => window.clearTimeout(t);
    }
    if (state.phase === 'move' && state.dice !== null) {
      const t = window.setTimeout(() => {
        setState((prev) => moveToken(chooseBestBotMove(prev), prev));
      }, 420);
      return () => window.clearTimeout(t);
    }
  }, [state, isBotTurn, rolling, triggerRoll, moveToken, chooseBestBotMove, host]);

  const startPreset = (preset: Preset) => {
    soundFx.playBeep(560, 0.05, 'triangle');
    if (!linked) clearGameState('ludo');
    ask('NEW', preset);
  };
  const again = () => startPreset(linked ? (state.activePlayers.length === 2 ? '2p' : 'duo') : state.activePlayers.length === 2 ? '2p' : state.activePlayers.length === 3 ? '3p' : '1v3');
  const myTurn = !isBotTurn && (!linked || currentPlayer === mine);
  const nameOf = (p: PlayerId) => (linked && !(p % 2) ? (p === mine ? (ar ? 'إنت' : 'You') : ar ? 'صاحبك' : 'Friend') : ar ? PLAYER_META[p].nameAr : PLAYER_META[p].nameEn);

  const togglePlayerBot = (p: PlayerId) => {
    soundFx.playBeep(480, 0.04, 'triangle');
    setState((prev) => ({
      ...prev,
      bots: { ...prev.bots, [p]: !prev.bots[p] },
    }));
  };

  // Group tokens by visual cell so overlapping tokens offset neatly
  const tokenEntries: Array<{
    player: PlayerId;
    slotIdx: number;
    step: number;
    r: number;
    c: number;
    movable: boolean;
  }> = [];
  for (const p of state.activePlayers) {
    state.tokens[p].forEach((step, slotIdx) => {
      const [r, c] = getTokenCoords(p, slotIdx, step);
      const movable = p === currentPlayer && myTurn && movableTokens.includes(slotIdx);
      tokenEntries.push({ player: p, slotIdx, step, r, c, movable });
    });
  }

  const cellBuckets = new Map<string, typeof tokenEntries>();
  tokenEntries.forEach((e) => {
    const key = `${e.r.toFixed(1)},${e.c.toFixed(1)}`;
    const arr = cellBuckets.get(key) || [];
    arr.push(e);
    cellBuckets.set(key, arr);
  });

  const curMeta = PLAYER_META[currentPlayer];

  return (
    <div className="w-full max-w-2xl mx-auto flex flex-col items-center gap-3 select-none">
      {/* Mode & Player Controls */}
      <div className="w-full flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-1 flex-wrap">
          {(linked ? ([['2p', ar ? 'أنا وياه' : 'Me & you'], ['duo', ar ? 'معنا كمبيوترين' : '+ 2 computers']] as const) : [
            ['1v3', ar ? '1 ضد 3' : '1 vs 3'],
            ['2p', ar ? '2 لاعبين' : '2P'],
            ['3p', ar ? '3 لاعبين' : '3P'],
            ['4p', ar ? '4 عائلة' : '4P Family'],
          ] as const).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => startPreset(key)}
              className="arcade-btn px-2.5 py-1.5 rounded-xl font-extrabold cursor-pointer"
            >
              {label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={again}
          className="arcade-btn px-2.5 py-1.5 rounded-xl font-bold flex items-center gap-1 cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>{ar ? 'إعادة' : 'Reset'}</span>
        </button>
      </div>

      {/* Active Players Strip (Tap any badge to toggle Human / Bot!) */}
      <div className="w-full grid grid-cols-2 sm:grid-cols-4 gap-1.5">
        {state.activePlayers.map((p) => {
          const m = PLAYER_META[p];
          const active = p === currentPlayer && state.winner === null;
          const homeCount = state.tokens[p].filter((s) => s === 56).length;
          return (
            <button
              key={p}
              type="button"
              onClick={() => linked || togglePlayerBot(p)}
              title={ar ? 'اضغط للتبديل بين لاعب وبوت' : 'Tap to toggle Human / Bot'}
              className="px-2.5 py-1.5 rounded-xl border flex items-center justify-between text-xs font-extrabold transition-all cursor-pointer"
              style={{
                backgroundColor: active ? m.hex : 'var(--arcade-surface-alt)',
                borderColor: active ? '#fff' : 'var(--arcade-border)',
                color: active ? (p === 2 ? '#1a1206' : '#fff') : 'var(--arcade-text)',
                boxShadow: active ? `0 0 16px ${m.hex}66` : undefined,
              }}
            >
              <span className="flex items-center gap-1.5">
                {state.bots[p] ? <Bot className="w-3.5 h-3.5" /> : <User className="w-3.5 h-3.5" />}
                <span>{nameOf(p)}</span>
              </span>
              <span className="font-num opacity-90">{homeCount}/4</span>
            </button>
          );
        })}
      </div>

      {/* Procedural 3D-Shaded 15x15 SVG Ludo Board */}
      <div className="relative w-full max-w-[460px] aspect-square rounded-2xl overflow-hidden shadow-2xl border-2" style={{ borderColor: 'var(--arcade-border-strong)' }} dir="ltr">
        <svg viewBox="0 0 150 150" className="w-full h-full block">
          <defs>
            <linearGradient id="ludo-bg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#fdfbf7" />
              <stop offset="100%" stopColor="#e8e3d8" />
            </linearGradient>
          </defs>

          {/* Base porcelain board */}
          <rect x="0" y="0" width="150" height="150" fill="url(#ludo-bg)" />

          {/* 4 Corner Yards */}
          <rect x="0" y="0" width="60" height="60" fill={PLAYER_META[0].hex} />
          <rect x="90" y="0" width="60" height="60" fill={PLAYER_META[1].hex} />
          <rect x="90" y="90" width="60" height="60" fill={PLAYER_META[2].hex} />
          <rect x="0" y="90" width="60" height="60" fill={PLAYER_META[3].hex} />

          {/* Inner white yard frames */}
          {[
            [7, 7],
            [97, 7],
            [97, 97],
            [7, 97],
          ].map(([x, y], idx) => (
            <rect key={idx} x={x} y={y} width="46" height="46" rx="7" fill="#ffffff" fillOpacity="0.93" stroke="rgba(0,0,0,0.16)" strokeWidth="0.8" />
          ))}

          {/* Yard socket rings */}
          {([0, 1, 2, 3] as PlayerId[]).map((p) =>
            YARD_SLOTS[p].map(([r, c], idx) => (
              <circle
                key={`ys-${p}-${idx}`}
                cx={c * 10 + 5}
                cy={r * 10 + 5}
                r="6.2"
                fill={PLAYER_META[p].light}
                fillOpacity="0.45"
                stroke={PLAYER_META[p].hex}
                strokeWidth="1.2"
              />
            ))
          )}

          {/* Home stretch colored lanes */}
          {([0, 1, 2, 3] as PlayerId[]).map((p) =>
            HOME_LANES[p].map(([r, c], i) => (
              <rect
                key={`hl-${p}-${i}`}
                x={c * 10}
                y={r * 10}
                width="10"
                height="10"
                fill={PLAYER_META[p].hex}
                fillOpacity="0.82"
                stroke="rgba(15,23,42,0.22)"
                strokeWidth="0.5"
              />
            ))
          )}

          {/* 52 Outer track squares */}
          {TRACK.map(([r, c], idx) => {
            const startOwner = ([0, 1, 2, 3] as PlayerId[]).find((p) => PLAYER_META[p].start === idx);
            const isSafe = SAFE_INDICES.has(idx);
            return (
              <g key={`tr-${idx}`}>
                <rect
                  x={c * 10}
                  y={r * 10}
                  width="10"
                  height="10"
                  fill={startOwner !== undefined ? PLAYER_META[startOwner].hex : isSafe ? '#f1f5f9' : '#ffffff'}
                  stroke="rgba(15,23,42,0.22)"
                  strokeWidth="0.55"
                />
                {isSafe && (
                  <text
                    x={c * 10 + 5}
                    y={r * 10 + 7.2}
                    textAnchor="middle"
                    fontSize="6.5"
                    fill={startOwner !== undefined ? '#ffffff' : '#64748b'}
                  >
                    ★
                  </text>
                )}
              </g>
            );
          })}

          {/* Center Home Triangles */}
          <polygon points="60,60 75,75 60,90" fill={PLAYER_META[0].hex} stroke="#1e293b" strokeWidth="0.6" />
          <polygon points="60,60 90,60 75,75" fill={PLAYER_META[1].hex} stroke="#1e293b" strokeWidth="0.6" />
          <polygon points="90,60 90,90 75,75" fill={PLAYER_META[2].hex} stroke="#1e293b" strokeWidth="0.6" />
          <polygon points="60,90 90,90 75,75" fill={PLAYER_META[3].hex} stroke="#1e293b" strokeWidth="0.6" />
          <circle cx="75" cy="75" r="5" fill="#fff" stroke="#1e293b" strokeWidth="0.8" />
          <text x="75" y="77.2" textAnchor="middle" fontSize="6" fill="#ca8a04">👑</text>

          {/* Sculpted 3D Pawns */}
          {Array.from(cellBuckets.values()).map((group) =>
            group.map((entry, idxInCell) => {
              const count = group.length;
              const angle = (idxInCell / Math.max(1, count)) * Math.PI * 2;
              const spread = count > 1 ? 2.2 : 0;
              const cx = entry.c * 10 + 5 + Math.cos(angle) * spread;
              const cy = entry.r * 10 + 5 + Math.sin(angle) * spread;
              const m = PLAYER_META[entry.player];
              const radius = count > 1 ? 3.5 : 4.2;
              return (
                <g
                  key={`tk-${entry.player}-${entry.slotIdx}`}
                  onClick={() => {
                    if (entry.movable) ask('MOVE', entry.slotIdx);
                  }}
                  style={{ cursor: entry.movable ? 'pointer' : 'default' }}
                >
                  {entry.movable && (
                    <circle
                      cx={cx}
                      cy={cy}
                      r={radius + 2.2}
                      fill="none"
                      stroke="#0f172a"
                      strokeWidth="1.2"
                      strokeDasharray="2 1.5"
                    >
                      <animateTransform
                        attributeName="transform"
                        type="rotate"
                        from={`0 ${cx} ${cy}`}
                        to={`360 ${cx} ${cy}`}
                        dur="2.2s"
                        repeatCount="indefinite"
                      />
                    </circle>
                  )}
                  <circle cx={cx} cy={cy + 0.9} r={radius} fill="rgba(0,0,0,0.32)" />
                  <circle cx={cx} cy={cy} r={radius} fill={m.hex} stroke="#ffffff" strokeWidth="1.15" />
                  <circle cx={cx - radius * 0.28} cy={cy - radius * 0.28} r={radius * 0.32} fill="#ffffff" fillOpacity="0.65" />
                </g>
              );
            })
          )}
        </svg>

        {state.winner !== null && (state.bots[state.winner] || (linked && state.winner !== mine)) && <Defeat gameId="ludo" headline={ar ? `فاز ${nameOf(state.winner)}!` : `${nameOf(state.winner)} wins!`} onReplay={again} replayLabel={ar ? 'جولة جديدة' : 'Play again'} />}
        {state.winner !== null && !state.bots[state.winner] && (!linked || state.winner === mine) && (
          <VictoryOverlay
            gameId="ludo"
            headline={linked ? (ar ? 'فزت عليه!' : 'You win!') : ar ? `فاز ${PLAYER_META[state.winner].nameAr}!` : `${PLAYER_META[state.winner].nameEn} Wins!`}
            subline={ar ? 'مباراة عائلية رائعة!' : 'Champion of the board!'}
            onReplay={again}
            replayLabel={ar ? 'جولة جديدة' : 'Play Again'}
          />
        )}
      </div>

      {/* Dice & Turn Control Bar */}
      <div className="w-full max-w-[460px] arcade-panel rounded-2xl p-3 flex items-center justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 text-xs font-extrabold">
            <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: curMeta.hex }} />
            <span className="truncate">
              {linked && myTurn ? (ar ? 'دورك!' : 'Your turn!') : ar ? `دور ${nameOf(currentPlayer)}` : `${nameOf(currentPlayer)}'s Turn`}
              {isBotTurn ? (ar ? ' (بوت)' : ' (Bot)') : ''}
            </span>
          </div>
          <p className="text-[11px] arcade-muted mt-0.5 truncate">
            {state.lastNote || (ar ? 'ارمِ النرد لبدء اللعب' : 'Tap dice to roll')}
          </p>
        </div>

        <button
          type="button"
          disabled={rolling || state.phase !== 'roll' || !myTurn || state.winner !== null}
          onClick={() => ask('ROLL')}
          className="arcade-btn-primary px-4 py-2.5 rounded-2xl flex items-center gap-2.5 font-black text-sm active:scale-95 transition-transform disabled:opacity-50 cursor-pointer shrink-0"
        >
          <svg viewBox="0 0 100 100" className={`w-8 h-8 rounded-lg shadow bg-white ${rolling ? 'animate-spin' : ''}`}>
            <rect x="4" y="4" width="92" height="92" rx="18" fill="#fffdf8" stroke="#1e293b" strokeWidth="6" />
            {(DICE_PIPS[displayDice] || DICE_PIPS[6]).map(([x, y], i) => (
              <circle key={i} cx={x} cy={y} r="9.5" fill={displayDice === 6 ? '#dc2626' : '#0f172a'} />
            ))}
          </svg>
          <span className="flex items-center gap-1">
            {state.phase === 'move' && myTurn ? (
              <>
                <Sparkles className="w-4 h-4" />
                <span>{ar ? 'حرّك' : 'Move'}</span>
              </>
            ) : (
              <>
                <Dices className="w-4 h-4" />
                <span>{ar ? 'ارمِ' : 'Roll'}</span>
              </>
            )}
          </span>
        </button>
      </div>
    </div>
  );
};
