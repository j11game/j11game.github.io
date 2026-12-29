import React, { useState, useEffect, useCallback, useRef } from 'react';
import { RotateCcw, Monitor, Users, Wifi, Trophy } from 'lucide-react';
import { Language } from '../types/arcade';
import { soundFx } from '../utils/audio';
import { saveGameState, loadGameState, recordMatch } from '../utils/storage';
import { btManager } from '../utils/bluetooth';
import { VictoryOverlay } from '../components/VictoryOverlay';
import { useWinReveal } from '../hooks/useWinReveal';
import { useLink } from '../hooks/useLink';
import { bestMove, type Rules } from '../engine/search';

const ROWS = 6;
const COLS = 7;
type Cell = 0 | 1 | 2;
type Mode = 'cpu' | 'local' | 'p2p';
type Level = 'easy' | 'medium' | 'hard';

interface C4State {
  board: Cell[][];
  turn: 1 | 2;
  winner: 1 | 2 | 'draw' | null;
  winLine: [number, number][];
  mode: Mode;
  level: Level;
}

interface FallingDisc {
  col: number;
  targetRow: number;
  player: 1 | 2;
  progress: number; // 0 -> 1 with bounce
  id: number;
}

function emptyBoard(): Cell[][] {
  return Array.from({ length: ROWS }, () => Array(COLS).fill(0) as Cell[]);
}

function findDropRow(board: Cell[][], col: number): number {
  for (let r = ROWS - 1; r >= 0; r--) {
    if (board[r][col] === 0) return r;
  }
  return -1;
}

function checkWin(board: Cell[][], player: 1 | 2): [number, number][] | null {
  const dirs = [[0, 1], [1, 0], [1, 1], [1, -1]];
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      if (board[r][c] !== player) continue;
      for (const [dr, dc] of dirs) {
        const line: [number, number][] = [[r, c]];
        for (let k = 1; k < 4; k++) {
          const nr = r + dr * k;
          const nc = c + dc * k;
          if (nr < 0 || nr >= ROWS || nc < 0 || nc >= COLS || board[nr][nc] !== player) break;
          line.push([nr, nc]);
        }
        if (line.length === 4) return line;
      }
    }
  }
  return null;
}

function scoreWindow(win: Cell[], player: 1 | 2): number {
  const opp = player === 1 ? 2 : 1;
  const pCount = win.filter((v) => v === player).length;
  const oCount = win.filter((v) => v === opp).length;
  const eCount = win.filter((v) => v === 0).length;
  if (pCount === 4) return 1000;
  if (pCount === 3 && eCount === 1) return 12;
  if (pCount === 2 && eCount === 2) return 3;
  if (oCount === 3 && eCount === 1) return -18;
  return 0;
}

function evaluateBoard(board: Cell[][]): number {
  let score = 0;
  for (let r = 0; r < ROWS; r++) if (board[r][3] === 2) score += 6;
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c <= COLS - 4; c++) score += scoreWindow([board[r][c], board[r][c + 1], board[r][c + 2], board[r][c + 3]], 2);
  }
  for (let c = 0; c < COLS; c++) {
    for (let r = 0; r <= ROWS - 4; r++) score += scoreWindow([board[r][c], board[r + 1][c], board[r + 2][c], board[r + 3][c]], 2);
  }
  for (let r = 0; r <= ROWS - 4; r++) {
    for (let c = 0; c <= COLS - 4; c++) {
      score += scoreWindow([board[r][c], board[r + 1][c + 1], board[r + 2][c + 2], board[r + 3][c + 3]], 2);
      score += scoreWindow([board[r + 3][c], board[r + 2][c + 1], board[r + 1][c + 2], board[r][c + 3]], 2);
    }
  }
  return score;
}

interface Pos {
  board: Cell[][];
  turn: 1 | 2;
}

const RULES: Rules<Pos, number> = {
  moves: (s) => [3, 2, 4, 1, 5, 0, 6].filter((c) => s.board[0][c] === 0),
  play: (s, c) => {
    const r = findDropRow(s.board, c);
    const board = s.board.slice();
    board[r] = board[r].slice();
    board[r][c] = s.turn;
    return { board, turn: s.turn === 1 ? 2 : 1 };
  },
  side: (s) => s.turn,
  value: (s) => (s.turn === 2 ? 1 : -1) * evaluateBoard(s.board),
  lost: (s) => checkWin(s.board, s.turn === 1 ? 2 : 1) !== null,
};

function pickCpuColumn(board: Cell[][], level: Level): number {
  const pos: Pos = { board, turn: 2 };
  if (level === 'easy') return bestMove(pos, RULES, 200, 1, 40) ?? -1;
  if (level === 'medium') return bestMove(pos, RULES, 300, 3, 5) ?? -1;
  return bestMove(pos, RULES, 450, 42) ?? -1;
}

// Smooth ease-out bounce curve for crisp 3D falling disc physics
function bounceEase(t: number): number {
  const n1 = 7.5625;
  const d1 = 2.75;
  if (t < 1 / d1) return n1 * t * t;
  if (t < 2 / d1) return n1 * (t -= 1.5 / d1) * t + 0.75;
  if (t < 2.5 / d1) return n1 * (t -= 2.25 / d1) * t + 0.9375;
  return n1 * (t -= 2.625 / d1) * t + 0.984375;
}

interface Props {
  lang: Language;
  onOpenP2P?: () => void;
}

export const Connect4Game: React.FC<Props> = ({ lang, onOpenP2P }) => {
  const ar = lang === 'ar';
  const [state, setState] = useState<C4State>(() => {
    const saved = loadGameState<C4State>('connect4');
    if (saved && Array.isArray(saved.board) && saved.board.length === ROWS) return saved;
    return { board: emptyBoard(), turn: 1, winner: null, winLine: [], mode: 'cpu', level: 'medium' };
  });

  const link = useLink();
  const [hoverCol, setHoverCol] = useState<number>(3);
  const [incoming, setIncoming] = useState<number[]>([]);
  const [falling, setFalling] = useState<FallingDisc | null>(null);
  const dropSeq = useRef(0);
  const rafRef = useRef(0);
  const { revealedCount, showModal } = useWinReveal(
    Boolean(state.winner),
    state.winLine.length,
    { stepMs: 380, holdMs: 850 }
  );

  useEffect(() => {
    saveGameState('connect4', state);
  }, [state]);

  useEffect(() => () => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
  }, []);

  const commitDrop = useCallback((col: number, player: 1 | 2, fromRemote = false) => {
    setState((prev) => {
      if (prev.winner) return prev;
      const r = findDropRow(prev.board, col);
      if (r === -1) return prev;
      const next = prev.board.map((row) => [...row]);
      next[r][col] = player;
      soundFx.playDrop();

      const line = checkWin(next, player);
      let winner: C4State['winner'] = null;
      if (line) {
        winner = player;
        recordMatch('connect4', prev.mode, prev.level, winner === (prev.mode === 'p2p' && btManager.status.role === 'guest' ? 2 : 1));
      } else if (next.every((row) => row.every((cell) => cell !== 0))) {
        winner = 'draw';
      }

      if (prev.mode === 'p2p' && !fromRemote) {
        btManager.send({ game: 'connect4', type: 'DROP', payload: col });
      }
      return { ...prev, board: next, turn: player === 1 ? 2 : 1, winner, winLine: line || [] };
    });
  }, []);

  const dropDisc = useCallback(
    (col: number, fromRemote = false) => {
      if (state.winner || falling) return;
      const r = findDropRow(state.board, col);
      if (r === -1) return;
      const player = state.turn;
      setHoverCol(col);

      // Pure-code gravity bounce animation before locking disc into socket
      const startTime = performance.now();
      const duration = 260 + r * 48;
      const id = ++dropSeq.current;
      soundFx.playBeep(player === 1 ? 460 : 380, 0.03, 'triangle');

      const step = (now: number) => {
        const t = Math.min(1, (now - startTime) / duration);
        setFalling({ col, targetRow: r, player, progress: t, id });
        if (t < 1) {
          rafRef.current = requestAnimationFrame(step);
        } else {
          setFalling(null);
          commitDrop(col, player, fromRemote);
        }
      };
      rafRef.current = requestAnimationFrame(step);
    },
    [state.board, state.turn, state.winner, falling, commitDrop]
  );

  useEffect(() => {
    return btManager.onMessage((msg) => {
      if (msg.game !== 'connect4') return;
      if (msg.type === 'DROP' && typeof msg.payload === 'number') {
        const col = msg.payload;
        setIncoming((q) => [...q, col]);
      }
      if (msg.type === 'RESET') {
        if (rafRef.current) cancelAnimationFrame(rafRef.current);
        setFalling(null);
        setIncoming([]);
        setState((p) => ({ ...p, mode: 'p2p', board: emptyBoard(), turn: 1, winner: null, winLine: [] }));
      }
    });
  }, []);

  // A friend's disc waits its turn while another one is still falling.
  useEffect(() => {
    if (!incoming.length || falling || state.turn === link.me) return;
    setIncoming((q) => q.slice(1));
    dropDisc(incoming[0], true);
  }, [incoming, falling, state.turn, link.me, dropDisc]);

  useEffect(() => {
    if (link.connected) setState((p) => (p.mode === 'p2p' ? p : { ...p, mode: 'p2p', board: emptyBoard(), turn: 1, winner: null, winLine: [] }));
  }, [link.connected]);

  useEffect(() => {
    if (state.mode !== 'cpu' || state.turn !== 2 || state.winner || falling) return;
    const t = window.setTimeout(() => {
      const col = pickCpuColumn(state.board, state.level);
      if (col !== -1) dropDisc(col);
    }, 340);
    return () => window.clearTimeout(t);
  }, [state.mode, state.turn, state.winner, state.board, state.level, falling, dropDisc]);

  const reset = (nextMode: Mode = state.mode) => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    setFalling(null);
    setIncoming([]);
    soundFx.playBeep(500, 0.06, 'triangle');
    setState((p) => ({ ...p, mode: nextMode, board: emptyBoard(), turn: 1, winner: null, winLine: [] }));
    if (nextMode === 'p2p') btManager.send({ game: 'connect4', type: 'RESET' });
  };

  const discStyle = (player: 1 | 2, isWin = false): React.CSSProperties => ({
    background:
      player === 1
        ? 'radial-gradient(circle at 30% 24%, #ffe4e6 0%, #fb7185 18%, #e11d48 54%, #881337 100%)'
        : 'radial-gradient(circle at 30% 24%, #fefce8 0%, #fde047 22%, #eab308 58%, #854d0e 100%)',
    boxShadow: isWin
      ? '0 0 0 3px #ffffff, 0 0 24px rgba(254,240,138,0.95), inset 0 -4px 8px rgba(0,0,0,0.35), inset 0 4px 6px rgba(255,255,255,0.65)'
      : 'inset 0 -5px 9px rgba(0,0,0,0.38), inset 0 3px 6px rgba(255,255,255,0.58), 0 4px 8px rgba(0,0,0,0.45)',
    border: player === 1 ? '2px solid rgba(255,205,212,0.5)' : '2px solid rgba(254,249,195,0.55)',
  });

  // Compute progressive SVG winning line coords up to revealedCount
  const winLineCoords = (() => {
    if (state.winLine.length < 2 || revealedCount < 2) return null;
    const endIdx = Math.min(state.winLine.length - 1, revealedCount - 1);
    const [r0, c0] = state.winLine[0];
    const [r1, c1] = state.winLine[endIdx];
    return {
      x1: ((c0 + 0.5) / COLS) * 100,
      y1: ((r0 + 0.5) / ROWS) * 100,
      x2: ((c1 + 0.5) / COLS) * 100,
      y2: ((r1 + 0.5) / ROWS) * 100,
    };
  })();

  const myTurn = state.mode === 'cpu' ? state.turn === 1 : state.mode === 'local' || (link.connected && state.turn === link.me);
  const isPlayerTurn = !state.winner && myTurn && !falling;

  return (
    <div className="flex flex-col items-center gap-3 w-full max-w-lg mx-auto select-none" dir={ar ? 'rtl' : 'ltr'}>
      {/* Top sculpted control bar */}
      <div className="arcade-panel w-full flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-2xl text-xs">
        <div className="flex items-center gap-1.5">
          <button type="button" onClick={() => reset('cpu')} className={`flex items-center gap-1 px-2.5 py-1.5 rounded-xl font-bold ${state.mode === 'cpu' ? 'arcade-btn-primary' : 'arcade-btn'}`}>
            <Monitor className="w-3.5 h-3.5" />
            <span>{ar ? 'كمبيوتر' : 'CPU'}</span>
          </button>
          <button type="button" onClick={() => reset('local')} className={`flex items-center gap-1 px-2.5 py-1.5 rounded-xl font-bold ${state.mode === 'local' ? 'arcade-btn-primary' : 'arcade-btn'}`}>
            <Users className="w-3.5 h-3.5" />
            <span>{ar ? 'لاعبان' : '2P'}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              reset('p2p');
              if (onOpenP2P && !btManager.status.connected) onOpenP2P();
            }}
            className={`flex items-center gap-1 px-2.5 py-1.5 rounded-xl font-bold ${state.mode === 'p2p' ? 'arcade-btn-primary' : 'arcade-btn'}`}
          >
            <Wifi className="w-3.5 h-3.5" />
            <span>P2P</span>
          </button>
        </div>

        <div className="flex items-center gap-1">
          {state.mode === 'cpu' && (['easy', 'medium', 'hard'] as Level[]).map((lv) => (
            <button key={lv} type="button" onClick={() => setState((p) => ({ ...p, level: lv }))} className={`px-2 py-1 rounded-lg text-[10px] font-bold ${state.level === lv ? 'arcade-btn-primary' : 'arcade-btn'}`}>
              {lv === 'easy' ? (ar ? 'سهل' : 'E') : lv === 'medium' ? (ar ? 'وسط' : 'M') : ar ? 'صعب' : 'H'}
            </button>
          ))}
          <button type="button" onClick={() => reset()} className="arcade-btn p-1.5 rounded-lg" aria-label="Reset">
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Active turn / live win-counting badge */}
      <div className="text-xs font-extrabold flex items-center gap-2 min-h-[24px]">
        {state.winner && state.winLine.length > 0 ? (
          <span
            className="px-3 py-1 rounded-full font-num flex items-center gap-2 shadow-lg"
            style={{
              backgroundColor: 'var(--arcade-surface-alt)',
              border: '1.5px solid var(--arcade-primary)',
              color: 'var(--arcade-primary)',
            }}
          >
            <span className="w-3.5 h-3.5 rounded-full inline-block" style={discStyle(state.winner === 'draw' ? 1 : state.winner)} />
            <span>
              {state.winner === 1
                ? ar ? 'تأكيد فوز اللاعب 1:' : 'P1 Win:'
                : state.mode === 'cpu'
                  ? ar ? 'تأكيد فوز الكمبيوتر:' : 'CPU Win:'
                  : ar ? 'تأكيد فوز اللاعب 2:' : 'P2 Win:'}{' '}
              {Math.min(revealedCount, state.winLine.length)} / {state.winLine.length}
            </span>
          </span>
        ) : (
          <>
            <span className="w-4 h-4 rounded-full inline-block" style={discStyle(state.turn)} />
            <span>
              {state.winner === 'draw'
                ? ar ? 'تعادل!' : 'Draw!'
                : state.mode === 'p2p'
                  ? !link.connected
                    ? ar ? 'اربط الجهازين أول' : 'Link the two phones first'
                    : myTurn ? (ar ? 'دورك' : 'Your turn') : ar ? 'دور صاحبك...' : 'Friend is playing...'
                  : state.turn === 1
                  ? ar ? 'دورك (الأحمر)' : 'Player 1 (Ruby)'
                  : state.mode === 'cpu'
                    ? ar ? 'دور الكمبيوتر...' : 'Computer...'
                    : ar ? 'دور اللاعب 2 (الذهبي)' : 'Player 2 (Gold)'}
            </span>
          </>
        )}
      </div>

      {/* Sculpted 3D Static Cabinet Stage (zero wobble, pure 3D depth & lighting) */}
      <div
        className="w-full flex flex-col items-center pt-1 pb-4"
        style={{ perspective: '980px' }}
        dir="ltr"
      >
        <div
          className="relative w-full max-w-[392px]"
          style={{
            transform: 'rotateX(6deg)',
            transformStyle: 'preserve-3d',
          }}
        >
          {/* Floating 3D Preview Disc Row directly above the slots */}
          <div className="grid grid-cols-7 gap-1.5 px-3.5 mb-2 h-10 sm:h-11 items-end pointer-events-none">
            {Array.from({ length: COLS }).map((_, c) => {
              const show = isPlayerTurn && hoverCol === c && findDropRow(state.board, c) !== -1;
              return (
                <div key={c} className="flex items-center justify-center h-full">
                  <div
                    className={`w-[82%] aspect-square rounded-full transition-all duration-150 ${
                      show ? 'opacity-100 translate-y-0 scale-100' : 'opacity-0 -translate-y-2 scale-75'
                    }`}
                    style={{
                      ...discStyle(state.turn),
                      filter: 'drop-shadow(0 8px 10px rgba(0,0,0,0.45))',
                    }}
                  />
                </div>
              );
            })}
          </div>

          {/* 3D Extruded Cabinet Frame */}
          <div className="relative" style={{ transformStyle: 'preserve-3d' }}>
            {/* Back extrusion shadow wall */}
            <div
              className="absolute inset-0 rounded-3xl pointer-events-none"
              style={{
                background: 'linear-gradient(180deg, #0b1c4d 0%, #071233 100%)',
                transform: 'translate3d(0px, 12px, -18px)',
                boxShadow: '0 28px 46px -14px rgba(0,0,0,0.8)',
              }}
            />

            {/* Side beveled rim thickness */}
            <div
              className="absolute -inset-x-[3px] top-1 -bottom-2.5 rounded-3xl pointer-events-none"
              style={{
                background: 'linear-gradient(180deg, #1e3a8a 0%, #0f2159 100%)',
                border: '1px solid rgba(147,197,253,0.22)',
              }}
            />

            {/* Front glossy sculpted cabinet face */}
            <div
              className="relative rounded-3xl p-3 sm:p-3.5 overflow-hidden border"
              style={{
                background:
                  'linear-gradient(162deg, #3b82f6 0%, #2563eb 28%, #1d4ed8 65%, #172554 100%)',
                borderColor: 'rgba(219,234,254,0.38)',
                boxShadow:
                  'inset 0 3px 1px rgba(255,255,255,0.42), inset 0 -6px 14px rgba(7,18,51,0.7), 0 12px 24px -8px rgba(0,0,0,0.55)',
              }}
            >
              {/* Diagonal glossy lacquer sheen across the cabinet */}
              <div
                className="absolute inset-0 pointer-events-none"
                style={{
                  background:
                    'linear-gradient(118deg, rgba(255,255,255,0.18) 0%, rgba(255,255,255,0.03) 34%, transparent 35%, transparent 66%, rgba(255,255,255,0.06) 100%)',
                }}
              />

              {/* Inner grid with live falling 3D disc + recessed sockets */}
              <div className="relative">
                {/* Animated falling disc layer */}
                {falling && (() => {
                  const eased = bounceEase(falling.progress);
                  const topPct = -16 + eased * (falling.targetRow * (100 / ROWS) + 16);
                  const leftPct = (falling.col / COLS) * 100;
                  return (
                    <div
                      className="absolute z-10 pointer-events-none flex items-center justify-center"
                      style={{
                        width: `${100 / COLS}%`,
                        height: `${100 / ROWS}%`,
                        left: `${leftPct}%`,
                        top: `${topPct}%`,
                      }}
                    >
                      <div
                        className="w-[84%] aspect-square rounded-full"
                        style={discStyle(falling.player)}
                      />
                    </div>
                  );
                })()}

                {/* 7×6 Socket Matrix */}
                <div className="relative z-20 grid grid-cols-7 gap-1.5 sm:gap-2">
                  {Array.from({ length: ROWS }).map((_, r) =>
                    Array.from({ length: COLS }).map((__, c) => {
                      const cell = state.board[r][c];
                      const winOrder = state.winLine.findIndex(([wr, wc]) => wr === r && wc === c);
                      const isRevealedWin = winOrder >= 0 && winOrder < revealedCount;
                      const dimNonWin = Boolean(state.winner && state.winLine.length > 0 && !isRevealedWin && cell !== 0);
                      const colFull = findDropRow(state.board, c) === -1;
                      const isHovered = isPlayerTurn && hoverCol === c && !colFull;
                      return (
                        <div
                          key={`${r}-${c}`}
                          className="relative aspect-square rounded-full transition-all duration-200"
                          style={{
                            padding: '2px',
                            background: isHovered
                              ? 'radial-gradient(circle at 50% 0%, rgba(191,219,254,0.45), rgba(15,23,42,0.55))'
                              : 'linear-gradient(180deg, rgba(15,23,42,0.65) 0%, rgba(191,219,254,0.22) 100%)',
                          }}
                        >
                          <div
                            className="w-full h-full rounded-full relative overflow-hidden flex items-center justify-center transition-all duration-200"
                            style={
                              cell === 0
                                ? {
                                    background:
                                      'radial-gradient(circle at 50% 62%, rgba(255,255,255,0.06) 0%, var(--arcade-bg) 68%, #020617 100%)',
                                    boxShadow:
                                      'inset 0 6px 12px rgba(0,0,0,0.85), inset 0 -2px 3px rgba(255,255,255,0.1)',
                                  }
                                : {
                                    ...discStyle(cell, isRevealedWin),
                                    transform: isRevealedWin ? 'scale(1.12)' : undefined,
                                    opacity: dimNonWin ? 0.36 : 1,
                                    zIndex: isRevealedWin ? 25 : 1,
                                  }
                            }
                          >
                            {/* Glossy inner dome rim highlight on filled discs */}
                            {cell !== 0 && (
                              <span
                                className="absolute inset-[16%] rounded-full pointer-events-none"
                                style={{
                                  border: '2px solid rgba(255,255,255,0.25)',
                                  boxShadow: 'inset 0 3px 6px rgba(0,0,0,0.22)',
                                }}
                              />
                            )}
                            {/* Counted step badge (1, 2, 3, 4!) */}
                            {isRevealedWin && (
                              <span
                                className="relative z-10 w-6 h-6 sm:w-7 sm:h-7 rounded-full flex items-center justify-center text-xs sm:text-sm font-black font-num shadow-xl"
                                style={{
                                  backgroundColor: '#ffffff',
                                  color: '#0f172a',
                                  boxShadow: '0 0 14px rgba(255,255,255,0.95)',
                                  animation: 'victory-pop 0.28s cubic-bezier(0.34, 1.56, 0.64, 1)',
                                }}
                              >
                                {winOrder + 1}
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                {/* Winning 4-in-a-row laser glow connector */}
                {winLineCoords && (
                  <svg
                    viewBox="0 0 100 100"
                    preserveAspectRatio="none"
                    className="absolute inset-0 w-full h-full z-30 pointer-events-none"
                  >
                    <line
                      x1={winLineCoords.x1}
                      y1={winLineCoords.y1}
                      x2={winLineCoords.x2}
                      y2={winLineCoords.y2}
                      stroke="#ffffff"
                      strokeWidth="3.5"
                      strokeLinecap="round"
                      opacity="0.88"
                    />
                  </svg>
                )}
              </div>
            </div>

            {/* Twin sculpted 3D stand feet beneath the frame */}
            <div className="flex items-start justify-between px-4 -mt-1 pointer-events-none">
              <div
                className="w-10 h-5 rounded-b-xl"
                style={{
                  background: 'linear-gradient(180deg, #1e3a8a 0%, #0a173d 100%)',
                  boxShadow: '0 8px 16px rgba(0,0,0,0.7), inset 0 1px 0 rgba(255,255,255,0.25)',
                  transform: 'skewX(-12deg)',
                }}
              />
              <div
                className="w-10 h-5 rounded-b-xl"
                style={{
                  background: 'linear-gradient(180deg, #1e3a8a 0%, #0a173d 100%)',
                  boxShadow: '0 8px 16px rgba(0,0,0,0.7), inset 0 1px 0 rgba(255,255,255,0.25)',
                  transform: 'skewX(12deg)',
                }}
              />
            </div>

            {/* Grounded ambient table shadow */}
            <div
              className="mx-auto mt-1 h-3.5 w-[86%] rounded-full pointer-events-none"
              style={{
                background: 'radial-gradient(ellipse at center, rgba(0,0,0,0.6) 0%, transparent 72%)',
              }}
            />
          </div>

          {/* The whole column is the button: press anywhere from the top of the frame to its feet */}
          <div className="absolute inset-0 px-3 sm:px-3.5 grid grid-cols-7" style={{ transform: 'translateZ(2px)' }}>
            {Array.from({ length: COLS }).map((_, c) => (
              <button
                key={c}
                type="button"
                data-col={c}
                onPointerEnter={() => setHoverCol(c)}
                onClick={() => dropDisc(c)}
                disabled={!isPlayerTurn || findDropRow(state.board, c) === -1}
                aria-label={`${ar ? 'عامود' : 'Column'} ${c + 1}`}
                className={`rounded-xl cursor-pointer disabled:cursor-default active:bg-white/15 ${c === 0 ? '-ml-3' : ''} ${c === COLS - 1 ? '-mr-3' : ''}`}
                style={{ touchAction: 'manipulation' }}
              />
            ))}
          </div>
        </div>
      </div>

      {showModal && state.winner && state.winner !== 'draw' && (state.mode === 'local' || state.winner === (state.mode === 'p2p' ? link.me : 1)) && (
        <VictoryOverlay
          gameId="connect4"
          headline={
            state.mode !== 'local'
              ? ar ? 'فزت! ●●●●' : 'YOU WIN! ●●●●'
              : state.winner === 1
              ? ar ? 'فاز اللاعب 1! ●●●●' : 'PLAYER 1 WINS! ●●●●'
              : ar ? 'فاز اللاعب 2! ●●●●' : 'PLAYER 2 WINS! ●●●●'
          }
          onReplay={() => reset()}
          replayLabel={ar ? 'مباراة جديدة' : 'Play Again'}
        />
      )}
      {showModal && (state.winner === 'draw' || (state.winner && state.mode !== 'local' && state.winner !== (state.mode === 'p2p' ? link.me : 1))) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <div className="arcade-mother-board rounded-2xl p-6 max-w-sm w-full text-center space-y-4">
            <Trophy className="w-12 h-12 mx-auto" style={{ color: 'var(--arcade-warn)' }} />
            <h3 className="text-xl font-extrabold">
              {state.winner === 'draw' ? (ar ? 'تعادل!' : 'Draw!') : state.mode === 'p2p' ? (ar ? 'فاز صاحبك' : 'Your friend wins') : (ar ? 'فاز الكمبيوتر' : 'Computer Wins')}
            </h3>
            <button type="button" onClick={() => reset()} className="arcade-btn-primary w-full py-2.5 rounded-xl text-sm">
              {ar ? 'مباراة جديدة' : 'Play Again'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
