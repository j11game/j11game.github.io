import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { Language } from '../types/arcade';
import { soundFx } from '../utils/audio';
import { saveGameState, loadGameState, recordGameStats } from '../utils/storage';
import {
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  Undo2,
  Lock,
  Lightbulb,
  Square,
  ArrowUpToLine,
  ArrowDownToLine,
  CheckCircle2,
  Timer,
} from 'lucide-react';
import { VictoryOverlay } from '../components/VictoryOverlay';
import {
  ORACLE_LEVELS,
  parseLevel,
  stepSimulation,
  canLiftAt,
  getDropPreviewPos,
  pack,
  unpackX,
  unpackY,
  type MoveAction,
  type SimState,
} from './oracleRunesLevels';

interface ActiveRunTimer {
  levelId: string;
  startedAt: number; // wall-clock epoch ms — keeps running even if browser/tab is closed!
  expiredCounted?: boolean;
}

interface SavedOracleProgress {
  currentIdx: number;
  completed: string[];
  attempts: Record<string, number>;
  activeRun?: ActiveRunTimer | null;
}

const REQUIRED_ATTEMPTS_FOR_SOLUTION = 10;
const CHAMBER_TIME_LIMIT_MS = 5 * 60 * 1000; // 5 minutes per attempt

function formatCountdown(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

interface OracleRunesGameProps {
  lang: Language;
}

interface BurstParticle {
  id: number;
  x: number; // col
  y: number; // row
  color: string;
}

/**
 * Sculpted pure-SVG tile for the Oracle of Runes chamber (zero external images).
 */
const MarbleBlockSVG: React.FC = () => (
  <svg viewBox="0 0 40 40" className="w-full h-full drop-shadow-[0_3px_4px_rgba(0,0,0,0.55)]">
    <defs>
      <linearGradient id="orMarbleBase" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stopColor="#c4b5fd" />
        <stop offset="45%" stopColor="#8b5cf6" />
        <stop offset="100%" stopColor="#4c1d95" />
      </linearGradient>
    </defs>
    <rect x="1.5" y="1.5" width="37" height="37" rx="3" fill="url(#orMarbleBase)" stroke="#ede9fe" strokeWidth="1.5" />
    {/* Organic amethyst veins */}
    <path d="M5,11 Q13,18 19,10 T35,19" fill="none" stroke="rgba(245,243,255,0.48)" strokeWidth="1.8" strokeLinecap="round" />
    <path d="M8,28 Q18,22 25,30 T36,25" fill="none" stroke="rgba(255,255,255,0.34)" strokeWidth="1.4" strokeLinecap="round" />
    <path d="M4,22 Q11,26 16,20" fill="none" stroke="rgba(46,16,101,0.45)" strokeWidth="1.5" />
    {/* Carved specular bevel */}
    <polyline points="3,36 3,3 36,3" fill="none" stroke="rgba(255,255,255,0.55)" strokeWidth="1.8" />
    <polyline points="4,37 37,37 37,4" fill="none" stroke="rgba(30,10,60,0.55)" strokeWidth="2.2" />
  </svg>
);

const BlueGateSVG: React.FC<{ solid: boolean; inverted?: boolean }> = ({ solid, inverted }) => {
  if (!solid) {
    return (
      <svg viewBox="0 0 40 40" className="w-full h-full opacity-45">
        <rect
          x="3"
          y="3"
          width="34"
          height="34"
          rx="3"
          fill="rgba(56,189,248,0.06)"
          stroke={inverted ? '#f59e0b' : '#38bdf8'}
          strokeWidth="1.6"
          strokeDasharray="4 4"
        />
        <line x1="10" y1="10" x2="30" y2="30" stroke={inverted ? '#f59e0b' : '#38bdf8'} strokeWidth="1.2" opacity="0.5" />
        <line x1="30" y1="10" x2="10" y2="30" stroke={inverted ? '#f59e0b' : '#38bdf8'} strokeWidth="1.2" opacity="0.5" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 40 40" className="w-full h-full drop-shadow-[0_0_8px_rgba(37,99,235,0.55)]">
      <defs>
        <linearGradient id={inverted ? 'orBlueInv' : 'orBlueGate'} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={inverted ? '#38bdf8' : '#60a5fa'} />
          <stop offset="50%" stopColor={inverted ? '#0284c7' : '#2563eb'} />
          <stop offset="100%" stopColor={inverted ? '#0c4a6e' : '#1e3a8a'} />
        </linearGradient>
      </defs>
      <rect x="1.5" y="1.5" width="37" height="37" rx="2.5" fill={`url(#${inverted ? 'orBlueInv' : 'orBlueGate'})`} stroke="#93c5fd" strokeWidth="1.6" />
      <rect x="6" y="6" width="28" height="28" rx="1.5" fill="none" stroke="rgba(224,242,254,0.65)" strokeWidth="1.4" />
      <line x1="6" y1="6" x2="34" y2="34" stroke="rgba(224,242,254,0.85)" strokeWidth="2.4" />
      <line x1="34" y1="6" x2="6" y2="34" stroke="rgba(224,242,254,0.85)" strokeWidth="2.4" />
      <circle cx="20" cy="20" r="4.8" fill={inverted ? '#fef08a' : '#dbeafe'} stroke="#1e3a8a" strokeWidth="1.5" />
    </svg>
  );
};

const StoneWallSVG: React.FC = () => (
  <svg viewBox="0 0 40 40" className="w-full h-full">
    <defs>
      <linearGradient id="orStoneGrad" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#efe4b0" />
        <stop offset="50%" stopColor="#c9b468" />
        <stop offset="100%" stopColor="#857138" />
      </linearGradient>
    </defs>
    <rect x="0" y="0" width="40" height="40" fill="#2c2924" />
    <rect x="1.5" y="1.5" width="37" height="37" rx="1.5" fill="url(#orStoneGrad)" stroke="#5c4d24" strokeWidth="1.4" />
    {/* Fluted Roman vertical grooves */}
    <rect x="7" y="4" width="4.5" height="32" rx="1" fill="rgba(50,40,15,0.48)" />
    <rect x="17.75" y="4" width="4.5" height="32" rx="1" fill="rgba(50,40,15,0.48)" />
    <rect x="28.5" y="4" width="4.5" height="32" rx="1" fill="rgba(50,40,15,0.48)" />
    <line x1="2" y1="2.5" x2="38" y2="2.5" stroke="rgba(255,252,230,0.65)" strokeWidth="1.5" />
  </svg>
);

const ExitDoorSVG: React.FC = () => (
  <svg viewBox="0 0 40 40" className="w-full h-full">
    <rect x="9" y="6" width="22" height="32" rx="2" fill="#090806" stroke="#facc15" strokeWidth="2.4" />
    <rect x="12.5" y="9.5" width="15" height="25.5" rx="1" fill="rgba(250,204,21,0.18)" stroke="rgba(253,224,71,0.55)" strokeWidth="1" />
    <circle cx="24.5" cy="23" r="1.8" fill="#fef08a" />
  </svg>
);

const RuneSwitchSVG: React.FC<{ active: boolean }> = ({ active }) => (
  <svg viewBox="0 0 40 40" className="w-full h-full">
    <rect
      x="11"
      y="16"
      width="18"
      height="16"
      rx="2.5"
      fill={active ? '#0ea5e9' : '#1d4ed8'}
      stroke="#facc15"
      strokeWidth="2"
    />
    <rect x="15" y={active ? 24 : 19} width="10" height="5" rx="1" fill={active ? '#fef08a' : '#0f172a'} />
    <circle cx="20" cy="12" r="2.6" fill={active ? '#4ade80' : '#f59e0b'} opacity="0.95" />
  </svg>
);

const GhostDropSVG: React.FC = () => (
  <svg viewBox="0 0 40 40" className="w-full h-full animate-pulse">
    <rect
      x="2.5"
      y="2.5"
      width="35"
      height="35"
      rx="4"
      fill="rgba(167,139,250,0.22)"
      stroke="#e9d5ff"
      strokeWidth="2.2"
      strokeDasharray="5 3"
    />
    <path
      d="M20,10 L20,27 M13,21 L20,28 L27,21"
      fill="none"
      stroke="#fef08a"
      strokeWidth="3"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

const MarcusSVG: React.FC<{ dir: -1 | 1; carrying: boolean; stepFrame: number }> = ({
  dir,
  carrying,
  stepFrame,
}) => (
  <svg
    viewBox="0 0 40 40"
    className="w-full h-full drop-shadow-[0_3px_4px_rgba(0,0,0,0.65)] overflow-visible"
    style={{ transform: `scaleX(${dir})` }}
  >
    {/* Flowing crimson Roman cloak trailing BEHIND Marcus (instant facing silhouette) */}
    <path
      d={stepFrame % 2 === 0 ? 'M14,16 Q6,21 4,31 L14,29 Z' : 'M14,16 Q7,22 6,32 L14,29 Z'}
      fill="#dc2626"
      stroke="#7f1d1d"
      strokeWidth="1"
    />

    {/* Side-profile head facing RIGHT (+X): distinct nose bump & chin */}
    <path
      d="M15,7.5 C15,4.8 24,4.8 24.5,8.8 L27.3,11.6 L24.6,12.5 C24.4,15 22.5,16.5 19.5,16.5 C16.3,16.5 14.5,14.5 14.5,11.5 Z"
      fill="#fde68a"
      stroke="#78350f"
      strokeWidth="1.1"
    />
    {/* Swept-back brown Roman hair covering crown & back of head */}
    <path
      d="M13.2,12.5 C12.4,8.2 15.2,4.2 21,4.6 C24.2,4.8 25.4,6.8 24.4,8.3 C21.8,7.4 18.6,8.2 16.5,10.5 L15.5,13.6 Z"
      fill="#7c2d12"
      stroke="#431407"
      strokeWidth="0.8"
    />
    {/* Golden laurel headband */}
    <path d="M14,8.6 Q19,6.2 24.2,7.8" fill="none" stroke="#facc15" strokeWidth="1.7" strokeLinecap="round" />
    {/* Clear bold eye looking forward (+X) */}
    <circle cx="22.2" cy="10.2" r="1.8" fill="#ffffff" />
    <circle cx="22.8" cy="10.2" r="1.1" fill="#0f172a" />
    {/* Determined eyebrow & slight smile */}
    <line x1="20.6" y1="8.2" x2="23.8" y2="8.6" stroke="#451a03" strokeWidth="1.1" strokeLinecap="round" />
    <path d="M22.8,14.1 Q24.2,14.2 24.8,13.5" fill="none" stroke="#92400e" strokeWidth="0.9" strokeLinecap="round" />

    {/* White Roman toga with diagonal gold sash */}
    <path d="M14.5,17 L24.5,17 L26.8,30.5 L12.5,30.5 Z" fill="#f8fafc" stroke="#64748b" strokeWidth="1.2" />
    <path d="M15.5,17.8 L24,29" stroke="#f59e0b" strokeWidth="2.2" opacity="0.9" />

    {/* Arms: raised overhead gripping marble if carrying, or pointing forward */}
    {carrying ? (
      <>
        <line x1="15.5" y1="18.5" x2="12.5" y2="4.5" stroke="#fde68a" strokeWidth="3.2" strokeLinecap="round" />
        <line x1="23.5" y1="18.5" x2="26.5" y2="4.5" stroke="#fde68a" strokeWidth="3.2" strokeLinecap="round" />
      </>
    ) : (
      <path d="M21.5,19.5 L29.5,22.5" stroke="#fde68a" strokeWidth="3.2" strokeLinecap="round" />
    )}

    {/* Animated walking legs */}
    <line
      x1="17"
      y1="30"
      x2={stepFrame % 2 === 0 ? 14.5 : 19}
      y2="37.8"
      stroke="#fde68a"
      strokeWidth="3.2"
      strokeLinecap="round"
    />
    <line
      x1="22.5"
      y1="30"
      x2={stepFrame % 2 === 0 ? 25.5 : 21}
      y2="37.8"
      stroke="#fde68a"
      strokeWidth="3.2"
      strokeLinecap="round"
    />

    {/* Crisp bright facing chevron pointer right in front of Marcus */}
    <polygon
      points="31.5,12 38.5,16.5 31.5,21"
      fill="#facc15"
      stroke="#451a03"
      strokeWidth="1.3"
      strokeLinejoin="round"
    />
  </svg>
);

export const OracleRunesGame: React.FC<OracleRunesGameProps> = ({ lang }) => {
  const ar = lang === 'ar';

  const [progress, setProgress] = useState<SavedOracleProgress>(() => {
    const saved = loadGameState<SavedOracleProgress>('oracle_runes');
    if (saved && typeof saved.currentIdx === 'number' && saved.attempts) {
      const idx = Math.max(0, Math.min(ORACLE_LEVELS.length - 1, saved.currentIdx));
      const lvId = ORACLE_LEVELS[idx].id;
      const validRun =
        saved.activeRun && saved.activeRun.levelId === lvId && typeof saved.activeRun.startedAt === 'number'
          ? saved.activeRun
          : { levelId: lvId, startedAt: Date.now(), expiredCounted: false };
      return {
        currentIdx: idx,
        completed: Array.isArray(saved.completed) ? saved.completed : [],
        attempts: saved.attempts,
        activeRun: validRun,
      };
    }
    return {
      currentIdx: 0,
      completed: [],
      attempts: {},
      activeRun: { levelId: ORACLE_LEVELS[0].id, startedAt: Date.now(), expiredCounted: false },
    };
  });

  const level = ORACLE_LEVELS[progress.currentIdx];
  const board = useMemo(() => parseLevel(level), [level]);

  const [state, setState] = useState<SimState>(() => board.initial);
  const [history, setHistory] = useState<SimState[]>([]);
  const [moves, setMoves] = useState(0);
  const [hasAttemptedThisRun, setHasAttemptedThisRun] = useState(false);
  const [isWon, setIsWon] = useState(false);
  const [isTimeUp, setIsTimeUp] = useState(false);
  const [remainingMs, setRemainingMs] = useState<number>(() => {
    const run = progress.activeRun;
    if (run && run.levelId === level.id) {
      return Math.max(0, CHAMBER_TIME_LIMIT_MS - (Date.now() - run.startedAt));
    }
    return CHAMBER_TIME_LIMIT_MS;
  });
  const [solvingPlayback, setSolvingPlayback] = useState(false);
  const [solveStepIdx, setSolveStepIdx] = useState(0);
  const [bursts, setBursts] = useState<BurstParticle[]>([]);
  const [lockNotice, setLockNotice] = useState(false);
  const burstIdRef = useRef(0);
  const stepFrameRef = useRef(0);
  const prevLevelIdRef = useRef(level.id);
  const lastDropRef = useRef<{ col: number; ts: number } | null>(null);

  const levelAttempts = progress.attempts[level.id] || 0;
  const solutionUnlocked = levelAttempts >= REQUIRED_ATTEMPTS_FOR_SOLUTION;
  const remainingAttempts = Math.max(0, REQUIRED_ATTEMPTS_FOR_SOLUTION - levelAttempts);

  // Persist progress (including activeRun wall-clock timestamp!) whenever it changes
  useEffect(() => {
    saveGameState('oracle_runes', progress);
  }, [progress]);

  // Reset board cleanly when switching level
  useEffect(() => {
    const isLevelSwitch = prevLevelIdRef.current !== level.id;
    prevLevelIdRef.current = level.id;
    if (!isLevelSwitch) return;

    const fresh = parseLevel(ORACLE_LEVELS[progress.currentIdx]);
    setState(fresh.initial);
    setHistory([]);
    setMoves(0);
    setHasAttemptedThisRun(false);
    setIsWon(false);
    setIsTimeUp(false);
    setSolvingPlayback(false);
    setSolveStepIdx(0);
    setBursts([]);
    setRemainingMs(CHAMBER_TIME_LIMIT_MS);
    setProgress((p) => ({
      ...p,
      activeRun: { levelId: level.id, startedAt: Date.now(), expiredCounted: false },
    }));
  }, [progress.currentIdx, level.id]);

  // Wall-clock 5-minute countdown: keeps running even if user leaves or closes the browser!
  useEffect(() => {
    if (isWon || solvingPlayback) return;

    const checkClock = () => {
      const run = progress.activeRun;
      if (!run || run.levelId !== level.id) return;
      const left = Math.max(0, CHAMBER_TIME_LIMIT_MS - (Date.now() - run.startedAt));
      setRemainingMs(left);
      if (left <= 0) {
        if (!isTimeUp) {
          setIsTimeUp(true);
          soundFx.playGameOver();
        }
        if (!run.expiredCounted) {
          setProgress((p) => {
            if (!p.activeRun || p.activeRun.levelId !== level.id || p.activeRun.expiredCounted) return p;
            return {
              ...p,
              attempts: {
                ...p.attempts,
                [level.id]: (p.attempts[level.id] || 0) + 1,
              },
              activeRun: { ...p.activeRun, expiredCounted: true },
            };
          });
        }
      }
    };

    checkClock();
    const id = window.setInterval(checkClock, 250);
    const onResume = () => checkClock();
    document.addEventListener('visibilitychange', onResume);
    window.addEventListener('focus', onResume);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onResume);
      window.removeEventListener('focus', onResume);
    };
  }, [isWon, isTimeUp, solvingPlayback, progress.activeRun, level.id]);

  const triggerBurst = useCallback((x: number, y: number, color: string) => {
    const id = ++burstIdRef.current;
    setBursts((prev) => [...prev.slice(-10), { id, x, y, color }]);
    window.setTimeout(() => {
      setBursts((prev) => prev.filter((b) => b.id !== id));
    }, 380);
  }, []);

  const performAction = useCallback(
    (action: MoveAction | 'TL' | 'TR', fromSolver = false) => {
      if (isWon) return;
      if (!fromSolver && (solvingPlayback || isTimeUp)) return;

      setState((prev) => {
        // Turn-first directional actions: flip face in place if facing the other way, otherwise walk/climb!
        const resolved: MoveAction =
          action === 'TL'
            ? prev.dir !== -1
              ? 'FL'
              : 'L'
            : action === 'TR'
              ? prev.dir !== 1
                ? 'FR'
                : 'R'
              : action;

        const dropLanding = prev.carrying ? getDropPreviewPos(board, prev) : null;
        const res = stepSimulation(board, prev, resolved);
        if (!res.changed) {
          if (!fromSolver) soundFx.playBeep(170, 0.04, 'triangle');
          return prev;
        }

        if (!fromSolver) {
          setHistory((h) => [...h.slice(-60), prev]);
          setHasAttemptedThisRun(true);
        }

        stepFrameRef.current += 1;
        setMoves((m) => m + 1);

        if (res.toggledSwitch) {
          soundFx.playMatch();
          board.cells.forEach((cell, idx) => {
            if (cell === 'B' || cell === 'b') {
              triggerBurst(unpackX(idx), unpackY(idx), res.state.gateOpen ? '#38bdf8' : '#facc15');
            }
          });
        } else if (res.pickedUp) {
          soundFx.playCardFlip();
        } else if (res.dropped) {
          soundFx.playCardPlace();
          const lx = dropLanding ? dropLanding[0] : res.state.px + res.state.dir;
          const ly = dropLanding ? dropLanding[1] : res.state.py;
          lastDropRef.current = { col: lx, ts: Date.now() };
          triggerBurst(lx, ly, '#c4b5fd');
        } else if (res.climbed) {
          soundFx.playBeep(340, 0.045, 'triangle');
        } else if (res.fell) {
          soundFx.playDrop();
        } else if (res.turned) {
          soundFx.playBeep(460, 0.03, 'triangle');
        } else {
          soundFx.playMove();
        }

        if (res.won) {
          setSolvingPlayback(false);
          setIsWon(true);
          if (!fromSolver) {
            setProgress((p) => ({
              ...p,
              completed: p.completed.includes(level.id) ? p.completed : [...p.completed, level.id],
              activeRun: null,
            }));
            recordGameStats('oracle_runes', Math.max(100, 1000 - moves * 8), true);
          }
        }

        return res.state;
      });
    },
    [board, isWon, isTimeUp, level.id, moves, solvingPlayback, triggerBurst]
  );

  // Smart lift/drop: if empty-handed and the only adjacent liftable stone is behind Marcus, auto-turn and lift it!
  const handleSmartGrab = useCallback(() => {
    if (!state.carrying) {
      const frontLiftable = canLiftAt(board, state, state.px + state.dir);
      const onSwitch = board.switches.has(pack(state.px, state.py));
      if (!frontLiftable && !onSwitch && canLiftAt(board, state, state.px - state.dir)) {
        performAction(state.dir === 1 ? 'GL' : 'GR');
        return;
      }
    }
    performAction('G');
  }, [board, performAction, state]);

  // Keyboard support: ←/→ turn face immediately then walk; ↑/↓/Space/Enter lift or drop the stone
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isWon || isTimeUp) return;
      if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', ' '].includes(e.key)) {
        e.preventDefault();
      }
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') performAction('TL');
      else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') performAction('TR');
      else if (
        e.key === 'ArrowUp' ||
        e.key === 'ArrowDown' ||
        e.key === 'w' ||
        e.key === 'W' ||
        e.key === 's' ||
        e.key === 'S' ||
        e.key === ' ' ||
        e.key === 'Enter'
      ) {
        handleSmartGrab();
      } else if (e.key === 'r' || e.key === 'R') handleReload();
      else if (e.key === 'z' || e.key === 'Z') handleUndo();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  // Animated Solution playback loop (strictly unlocked after 10 attempts!)
  useEffect(() => {
    if (!solvingPlayback || isWon) return;
    const seq = level.solution;
    if (solveStepIdx >= seq.length) {
      setSolvingPlayback(false);
      return;
    }
    const t = window.setTimeout(() => {
      performAction(seq[solveStepIdx] as MoveAction, true);
      setSolveStepIdx((i) => i + 1);
    }, 185);
    return () => window.clearTimeout(t);
  }, [solvingPlayback, solveStepIdx, isWon, level.solution, performAction]);

  const handleReload = () => {
    soundFx.playBeep(310, 0.06, 'triangle');
    setSolvingPlayback(false);
    setSolveStepIdx(0);
    // Count a manual retry as an attempt if player actually moved and timer hadn't already counted it
    const shouldCountManualRetry = hasAttemptedThisRun && !isWon && !isTimeUp;
    setProgress((p) => ({
      ...p,
      attempts: shouldCountManualRetry
        ? {
            ...p.attempts,
            [level.id]: (p.attempts[level.id] || 0) + 1,
          }
        : p.attempts,
      activeRun: { levelId: level.id, startedAt: Date.now(), expiredCounted: false },
    }));
    setState(board.initial);
    setHistory([]);
    setMoves(0);
    setHasAttemptedThisRun(false);
    setIsWon(false);
    setIsTimeUp(false);
    setRemainingMs(CHAMBER_TIME_LIMIT_MS);
    setBursts([]);
  };

  const handleUndo = () => {
    if (solvingPlayback || history.length === 0 || isWon || isTimeUp) return;
    soundFx.playCardFlip();
    const prev = history[history.length - 1];
    setHistory((h) => h.slice(0, -1));
    setState(prev);
    setMoves((m) => Math.max(0, m - 1));
  };

  const handleSolutionClick = () => {
    if (!solutionUnlocked) {
      soundFx.playBeep(140, 0.09, 'sawtooth');
      setLockNotice(true);
      window.setTimeout(() => setLockNotice(false), 1800);
      return;
    }
    if (solvingPlayback) {
      setSolvingPlayback(false);
      return;
    }
    soundFx.playMatch();
    setState(board.initial);
    setHistory([]);
    setMoves(0);
    setIsWon(false);
    setIsTimeUp(false);
    setSolveStepIdx(0);
    setSolvingPlayback(true);
  };

  const handleSelectLevel = (idx: number) => {
    const safeIdx = Math.max(0, Math.min(ORACLE_LEVELS.length - 1, idx));
    soundFx.playBeep(440, 0.05, 'triangle');
    setProgress((p) => ({ ...p, currentIdx: safeIdx }));
  };

  const handleNextLevel = () => {
    if (progress.currentIdx < ORACLE_LEVELS.length - 1) {
      handleSelectLevel(progress.currentIdx + 1);
    } else {
      handleReload();
    }
  };

  const marbleSet = useMemo(() => new Set(state.marbles), [state.marbles]);
  const dropPreview = useMemo(() => getDropPreviewPos(board, state), [board, state]);
  const lowTime = remainingMs <= 60_000 && remainingMs > 30_000;
  const criticalTime = remainingMs <= 30_000;

  return (
    <div className="flex flex-col gap-2.5 w-full max-w-4xl mx-auto select-none" dir={ar ? 'rtl' : 'ltr'}>
      {/* Top Telemetry Bar: Prev/Next Chamber + Live 5:00 Countdown + Moves + Tries */}
      <div className="arcade-panel flex flex-col gap-2 px-3 py-2 rounded-xl text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5" dir="ltr">
            <button
              type="button"
              disabled={progress.currentIdx === 0}
              onClick={() => handleSelectLevel(progress.currentIdx - 1)}
              className="arcade-btn w-7 h-7 rounded-lg flex items-center justify-center disabled:opacity-35 cursor-pointer"
              aria-label="Previous chamber"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span
              className="px-2.5 py-1 rounded-lg font-black text-xs border"
              style={{
                backgroundColor: 'var(--arcade-surface-alt)',
                borderColor: 'var(--arcade-border-strong)',
                color: 'var(--arcade-primary)',
              }}
            >
              {level.id} / Z
            </span>
            <button
              type="button"
              disabled={progress.currentIdx === ORACLE_LEVELS.length - 1}
              onClick={() => handleSelectLevel(progress.currentIdx + 1)}
              className="arcade-btn w-7 h-7 rounded-lg flex items-center justify-center disabled:opacity-35 cursor-pointer"
              aria-label="Next chamber"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            <span className="font-bold text-xs ms-1">
              {ar ? level.titleAr : level.titleEn}
            </span>
          </div>

          <div className="flex items-center gap-2.5 text-[11px] font-bold tabular-nums flex-wrap">
            {/* Persistent 5-Minute Countdown Badge */}
            <span
              className={`px-2.5 py-1 rounded-lg border flex items-center gap-1 font-black ${
                criticalTime && !isWon && !solvingPlayback ? 'animate-pulse' : ''
              }`}
              style={{
                backgroundColor: isTimeUp
                  ? 'rgba(220,38,38,0.22)'
                  : criticalTime
                    ? 'rgba(239,68,68,0.18)'
                    : lowTime
                      ? 'rgba(245,158,11,0.18)'
                      : 'var(--arcade-surface-alt)',
                borderColor: isTimeUp || criticalTime ? '#ef4444' : lowTime ? '#f59e0b' : 'var(--arcade-border)',
                color: isTimeUp || criticalTime ? '#f87171' : lowTime ? '#fbbf24' : 'var(--arcade-cool)',
              }}
              title={ar ? 'عداد 5 دقائق لكل محاولة (يستمر حتى عند مغادرة المتصفح)' : '5-minute attempt timer (keeps running even if you leave)'}
            >
              <Timer className="w-3.5 h-3.5" />
              <span dir="ltr">{isWon ? '✓' : formatCountdown(remainingMs)}</span>
            </span>

            <span>
              {ar ? 'حركات:' : 'Moves:'} <strong className="arcade-accent">{moves}</strong>
            </span>
            <span aria-hidden="true" className="opacity-30">·</span>
            <span style={{ color: solutionUnlocked ? '#facc15' : undefined }}>
              {ar ? 'المحاولات:' : 'Tries:'}{' '}
              <strong>
                {levelAttempts}/{REQUIRED_ATTEMPTS_FOR_SOLUTION}
              </strong>
            </span>
            <span aria-hidden="true" className="opacity-30 hidden sm:inline">·</span>
            <span className="hidden sm:inline arcade-muted">
              {progress.completed.length}/{ORACLE_LEVELS.length}
            </span>
          </div>
        </div>

        {/* Compact Full A–Z 26-Chamber Selector Grid */}
        <div className="grid grid-cols-9 sm:grid-cols-13 gap-1" dir="ltr">
          {ORACLE_LEVELS.map((lv, idx) => {
            const active = idx === progress.currentIdx;
            const done = progress.completed.includes(lv.id);
            return (
              <button
                key={lv.id}
                type="button"
                onClick={() => handleSelectLevel(idx)}
                className={`h-6 sm:h-7 rounded-md font-black text-[10px] sm:text-[11px] transition-all flex items-center justify-center relative cursor-pointer ${
                  active
                    ? 'arcade-btn-primary scale-105 shadow-md'
                    : 'arcade-btn opacity-80 hover:opacity-100'
                }`}
                title={`${lv.id} — ${ar ? lv.titleAr : lv.titleEn}`}
                aria-label={`${ar ? 'مرحلة' : 'Chamber'} ${lv.id}`}
              >
                {lv.id}
                {done && !active && (
                  <CheckCircle2 className="w-2.5 h-2.5 text-emerald-400 absolute -top-1 -right-1 bg-slate-900 rounded-full" />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Sculpted Roman Chamber Board */}
      <div
        className="relative rounded-2xl overflow-hidden border-2 shadow-2xl mx-auto w-full"
        style={{
          borderColor: '#b39546',
          background: 'linear-gradient(180deg, #1b2248 0%, #090d21 100%)',
        }}
        dir="ltr"
      >
        {/* Top Temple Lintel */}
        <div
          className="flex items-center justify-between px-4 py-1.5 border-b-2 text-center"
          style={{
            background: 'linear-gradient(180deg, #e5d28e 0%, #a58b43 100%)',
            borderColor: '#5c4d24',
            color: '#2b2007',
          }}
        >
          <span className="text-[10px] font-black tracking-widest opacity-80 hidden sm:inline">
            CHAMBER {level.id}
          </span>
          <h2 className="text-sm sm:text-base font-black tracking-widest mx-auto">
            {ar ? 'معبد الرموز الغامضة' : 'ORACLE OF RUNES'}
          </h2>
          <span className="text-[10px] font-black opacity-80 hidden sm:inline tabular-nums">
            {state.gateOpen ? (ar ? 'مفتوح' : 'OPEN') : (ar ? 'مغلق' : 'SEALED')}
          </span>
        </div>

        <div className="flex items-stretch">
          {/* Left Fluted Roman Pillar */}
          <div
            className="hidden sm:flex flex-col items-center justify-center w-8 md:w-11 shrink-0 border-r"
            style={{
              background:
                'repeating-linear-gradient(90deg, #917938 0px, #d7c37d 4px, #f4e8b8 6px, #a38840 10px)',
              borderColor: '#4b3f1c',
            }}
          >
            <div
              className="w-7 h-7 md:w-8 md:h-8 rounded border-2 flex items-center justify-center font-black text-base shadow-inner"
              style={{ backgroundColor: '#13110c', borderColor: '#facc15', color: '#facc15' }}
            >
              {level.id}
            </div>
          </div>

          {/* 16×10 Playable Cavern Grid */}
          <div
            className="flex-1 grid relative"
            style={{
              gridTemplateColumns: 'repeat(16, minmax(0, 1fr))',
              aspectRatio: '16 / 10',
              background:
                'radial-gradient(circle at 50% 45%, #373739 0%, #232325 65%, #161618 100%)',
            }}
          >
            {board.cells.map((cell, idx) => {
              const x = unpackX(idx);
              const y = unpackY(idx);
              const hasMarble = marbleSet.has(idx);
              const isPlayer = state.px === x && state.py === y;
              const isCarriedAbove = state.carrying && state.px === x && state.py - 1 === y;
              const isAdjMarble = hasMarble && y === state.py && Math.abs(x - state.px) === 1;
              const canTapLift = !state.carrying && isAdjMarble && canLiftAt(board, state, x);
              const isDropCell = Boolean(dropPreview && dropPreview[0] === x && dropPreview[1] === y);
              const isCellSolid =
                cell === '#' ||
                (cell === 'B' && !state.gateOpen) ||
                (cell === 'b' && state.gateOpen) ||
                hasMarble;
              const isFrontDropAir =
                state.carrying &&
                dropPreview !== null &&
                x === state.px + state.dir &&
                !isCellSolid &&
                (y === state.py || y === state.py - 1);
              const cellBurst = bursts.find((b) => b.x === x && b.y === y);

              const handleCellTap = () => {
                // Absorb trailing 2nd click of a double-click drop on the same column
                if (
                  lastDropRef.current &&
                  lastDropRef.current.col === x &&
                  Date.now() - lastDropRef.current.ts < 420
                ) {
                  return;
                }

                // 1. Carrying a marble: tapping the glowing ghost drop target (or air right in front / carried stone) drops it!
                if (state.carrying) {
                  if (isDropCell || isFrontDropAir || isCarriedAbove) {
                    performAction('G');
                    return;
                  }
                  if (isPlayer) {
                    performAction('F');
                    return;
                  }
                  if (x < state.px) performAction('TL');
                  else if (x > state.px) performAction('TR');
                  else performAction('G');
                  return;
                }

                // 2. Empty-handed: tapping a glowing adjacent liftable marble lifts it immediately (turning if needed)
                if (canTapLift) {
                  performAction(x < state.px ? 'GL' : 'GR');
                  return;
                }

                // 3. Tapping Marcus toggles a switch under his feet or flips his facing direction in place
                if (isPlayer) {
                  if (board.switches.has(pack(state.px, state.py))) {
                    performAction('G');
                  } else {
                    performAction('F');
                  }
                  return;
                }

                // 4. Tapping left/right turns face first if facing away, otherwise walks/climbs
                if (x < state.px) performAction('TL');
                else if (x > state.px) performAction('TR');
                else handleSmartGrab();
              };

              return (
                <div
                  key={idx}
                  onClick={handleCellTap}
                  className="relative w-full h-full cursor-pointer"
                >
                  {cell === '#' && <StoneWallSVG />}
                  {cell === 'B' && <BlueGateSVG solid={!state.gateOpen} />}
                  {cell === 'b' && <BlueGateSVG solid={state.gateOpen} inverted />}
                  {cell === 'S' && <RuneSwitchSVG active={state.gateOpen} />}
                  {cell === 'E' && <ExitDoorSVG />}

                  {hasMarble && (
                    <div
                      className={`absolute inset-0 p-[1px] z-10 rounded-[3px] transition-shadow ${
                        canTapLift ? 'ring-2 ring-amber-300/95 shadow-[0_0_10px_rgba(251,191,36,0.85)]' : ''
                      }`}
                    >
                      <MarbleBlockSVG />
                      {canTapLift && (
                        <span className="pointer-events-none absolute inset-0 flex items-center justify-center text-[11px] sm:text-xs font-black text-amber-200 drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)]">
                          ↑
                        </span>
                      )}
                    </div>
                  )}

                  {isDropCell && !hasMarble && (
                    <div
                      className="absolute inset-0 p-[1px] z-10"
                      title={ar ? 'انقر هنا لوضع الحجرة' : 'Click here to drop stone'}
                    >
                      <GhostDropSVG />
                    </div>
                  )}

                  {isCarriedAbove && (
                    <div className="absolute inset-0 p-[1px] z-20 transition-transform duration-100">
                      <MarbleBlockSVG />
                    </div>
                  )}

                  {isPlayer && (
                    <div className="absolute inset-0 z-20 transition-transform duration-100">
                      <MarcusSVG dir={state.dir} carrying={state.carrying} stepFrame={stepFrameRef.current} />
                    </div>
                  )}

                  {cellBurst && (
                    <div
                      className="absolute inset-0 z-30 pointer-events-none rounded-full animate-ping"
                      style={{
                        backgroundColor: cellBurst.color,
                        opacity: 0.45,
                      }}
                    />
                  )}
                </div>
              );
            })}
          </div>

          {/* Right Fluted Roman Pillar */}
          <div
            className="hidden sm:flex flex-col items-center justify-center w-8 md:w-11 shrink-0 border-l"
            style={{
              background:
                'repeating-linear-gradient(90deg, #917938 0px, #d7c37d 4px, #f4e8b8 6px, #a38840 10px)',
              borderColor: '#4b3f1c',
            }}
          >
            <div
              className="w-7 h-7 md:w-8 md:h-8 rounded border-2 flex items-center justify-center font-black text-base shadow-inner"
              style={{ backgroundColor: '#13110c', borderColor: '#facc15', color: '#facc15' }}
            >
              {level.id}
            </div>
          </div>
        </div>

        {/* Classic Soleau Stone Bottom Action Bar */}
        <div
          className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 border-t-2"
          style={{
            background: 'linear-gradient(180deg, #c2aa61 0%, #8e7939 100%)',
            borderColor: '#5c4d24',
          }}
          dir={ar ? 'rtl' : 'ltr'}
        >
          <div className="flex items-center gap-1.5 flex-wrap">
            <button
              type="button"
              onClick={handleReload}
              className="px-3 py-1.5 rounded text-xs font-black border flex items-center gap-1 shadow active:scale-95 transition-transform"
              style={{ backgroundColor: '#292519', borderColor: '#facc15', color: '#fef08a' }}
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{ar ? 'إعادة' : 'Reload'}</span>
            </button>
            <button
              type="button"
              onClick={handleUndo}
              disabled={history.length === 0 || solvingPlayback}
              className="px-3 py-1.5 rounded text-xs font-black border flex items-center gap-1 shadow disabled:opacity-45 active:scale-95 transition-transform"
              style={{ backgroundColor: '#292519', borderColor: '#d4c17a', color: '#f5f0dc' }}
            >
              <Undo2 className="w-3.5 h-3.5" />
              <span>{ar ? 'تراجع' : 'Undo'}</span>
            </button>
          </div>

          <button
            type="button"
            onClick={handleSolutionClick}
            className={`px-3.5 py-1.5 rounded text-xs font-black border flex items-center gap-1.5 shadow transition-all ${
              solutionUnlocked
                ? 'hover:scale-105 active:scale-95'
                : 'opacity-80 cursor-not-allowed'
            }`}
            style={
              solutionUnlocked
                ? {
                    background: solvingPlayback
                      ? 'linear-gradient(135deg, #ef4444, #b91c1c)'
                      : 'linear-gradient(135deg, #facc15, #ca8a04)',
                    borderColor: '#fef9c3',
                    color: solvingPlayback ? '#fff' : '#1c1504',
                  }
                : {
                    backgroundColor: '#1f1c16',
                    borderColor: '#6b6047',
                    color: '#a89f87',
                  }
            }
          >
            {solvingPlayback ? (
              <>
                <Square className="w-3.5 h-3.5 fill-current" />
                <span>{ar ? 'إيقاف العرض' : 'Stop'}</span>
              </>
            ) : solutionUnlocked ? (
              <>
                <Lightbulb className="w-3.5 h-3.5" />
                <span>{ar ? 'الحل' : 'Solution'}</span>
              </>
            ) : (
              <>
                <Lock className="w-3.5 h-3.5" />
                <span>
                  {ar
                    ? `الحل (${remainingAttempts} متبقية)`
                    : `Solution (${remainingAttempts} left)`}
                </span>
              </>
            )}
          </button>
        </div>

        {/* Locked Solution Notice */}
        {lockNotice && (
          <div className="absolute inset-x-0 bottom-14 flex justify-center pointer-events-none z-40">
            <div
              className="px-4 py-2 rounded-xl text-xs font-black shadow-xl border"
              style={{
                backgroundColor: 'rgba(20, 17, 12, 0.94)',
                borderColor: '#facc15',
                color: '#fef08a',
              }}
            >
              {ar
                ? `يُفتح الحل بعد ${remainingAttempts} محاولات إضافية (${levelAttempts}/10)`
                : `Solution unlocks after ${remainingAttempts} more attempts (${levelAttempts}/10)`}
            </div>
          </div>
        )}

        {/* 5-Minute Time's Up / Attempt Lost Overlay */}
        {isTimeUp && !isWon && !solvingPlayback && (
          <div
            className="absolute inset-0 z-40 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
            dir={ar ? 'rtl' : 'ltr'}
          >
            <div
              className="rounded-2xl border-2 p-5 max-w-xs w-full text-center space-y-3 shadow-2xl"
              style={{
                backgroundColor: '#16130e',
                borderColor: '#ef4444',
                color: '#fef2f2',
              }}
            >
              <div className="w-12 h-12 mx-auto rounded-2xl bg-red-500/20 border border-red-400/50 flex items-center justify-center text-red-400">
                <Timer className="w-6 h-6" />
              </div>
              <h3 className="text-base font-black text-red-400">
                {ar ? 'انتهى الوقت! خسرت المحاولة' : "TIME'S UP — ATTEMPT LOST"}
              </h3>
              <p className="text-xs opacity-85 leading-relaxed">
                {ar
                  ? `انقضت الـ 5 دقائق للمرحلة ${level.id}. تم احتساب محاولة (${levelAttempts}/${REQUIRED_ATTEMPTS_FOR_SOLUTION}).`
                  : `5 minutes elapsed for Chamber ${level.id}. Attempt counted (${levelAttempts}/${REQUIRED_ATTEMPTS_FOR_SOLUTION}).`}
              </p>
              <div className="flex flex-col gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleReload}
                  className="arcade-btn-primary w-full py-2.5 rounded-xl font-black text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>{ar ? 'محاولة جديدة (5:00)' : 'New Attempt (5:00)'}</span>
                </button>
                {solutionUnlocked && (
                  <button
                    type="button"
                    onClick={handleSolutionClick}
                    className="w-full py-2 rounded-xl font-black text-xs flex items-center justify-center gap-1.5 border cursor-pointer"
                    style={{
                      background: 'linear-gradient(135deg, #facc15, #ca8a04)',
                      borderColor: '#fef9c3',
                      color: '#1c1504',
                    }}
                  >
                    <Lightbulb className="w-4 h-4" />
                    <span>{ar ? 'تم فتح الحل — شاهده الآن' : 'Solution Unlocked — Watch Now'}</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Responsive Touch / Keyboard Controls Pad */}
      <div className="flex items-center justify-center gap-2.5 sm:gap-3.5" dir="ltr">
        <button
          type="button"
          onClick={() => performAction('TL')}
          className={`arcade-btn w-16 sm:w-20 h-12 rounded-xl flex items-center justify-center active:scale-95 transition-all cursor-pointer ${
            state.dir === -1 ? 'ring-2 ring-amber-400/80 shadow-[0_0_12px_rgba(250,204,21,0.3)]' : ''
          }`}
          title={ar ? 'توجيه الوجه يساراً / المشي يساراً' : 'Face left / Move left'}
          aria-label="Face or Move Left"
        >
          <ChevronLeft className="w-7 h-7" />
        </button>

        <button
          type="button"
          onClick={handleSmartGrab}
          className="arcade-btn-primary px-6 sm:px-8 h-12 rounded-xl flex items-center justify-center gap-2 font-black text-xs active:scale-95 transition-transform cursor-pointer"
          aria-label="Pick up or drop marble"
        >
          {state.carrying ? (
            <>
              <ArrowDownToLine className="w-5 h-5" />
              <span>{ar ? 'ضع الحجرة' : 'Drop Stone'}</span>
            </>
          ) : (
            <>
              <ArrowUpToLine className="w-5 h-5" />
              <span>{ar ? 'ارفع / مفتاح' : 'Lift / Switch'}</span>
            </>
          )}
        </button>

        <button
          type="button"
          onClick={() => performAction('TR')}
          className={`arcade-btn w-16 sm:w-20 h-12 rounded-xl flex items-center justify-center active:scale-95 transition-all cursor-pointer ${
            state.dir === 1 ? 'ring-2 ring-amber-400/80 shadow-[0_0_12px_rgba(250,204,21,0.3)]' : ''
          }`}
          title={ar ? 'توجيه الوجه يميناً / المشي يميناً' : 'Face right / Move right'}
          aria-label="Face or Move Right"
        >
          <ChevronRight className="w-7 h-7" />
        </button>
      </div>

      {/* Quiet concise control hint */}
      <p className="text-[11px] arcade-muted text-center">
        {ar
          ? 'بالماوس/اللمس: انقر الحجرة المضيئة ↑ لرفعها، وعند حملها انقر المربع المضيء ↓ (أو مرتين أمام اللاعب) لوضعها فوراً. بالكيبورد: ◄ ► لتوجيه الوجه والمشي، ↑ أو ↓ للرفع والوضع.'
          : 'Mouse/Touch: tap a glowing ↑ stone to lift, and tap the glowing ↓ target (or double-tap in front) to drop. Keyboard: ◄ ► to turn & walk, ↑ or ↓ to lift/drop.'}
      </p>

      {/* Victory Overlay */}
      {isWon && (
        <VictoryOverlay
          gameId="oracle_runes"
          headline={
            progress.currentIdx === ORACLE_LEVELS.length - 1
              ? ar
                ? 'أنهيت جميع المراحل!'
                : 'ALL CHAMBERS CLEARED!'
              : ar
                ? `تم اجتياز المرحلة ${level.id}!`
                : `CHAMBER ${level.id} CLEARED!`
          }
          score={Math.max(100, 1000 - moves * 8)}
          subline={`${moves} ${ar ? 'حركة' : 'moves'}`}
          onReplay={handleNextLevel}
          replayLabel={
            progress.currentIdx === ORACLE_LEVELS.length - 1
              ? ar
                ? 'إعادة اللعب'
                : 'Replay'
              : ar
                ? 'المرحلة التالية'
                : 'Next Chamber'
          }
          secondaryAction={{
            label: ar ? 'إعادة نفس المرحلة' : 'Replay Chamber',
            onClick: handleReload,
          }}
        />
      )}
    </div>
  );
};
