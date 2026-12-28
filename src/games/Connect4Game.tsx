import React, { useState, useEffect, useCallback } from 'react';
import { RotateCcw, Monitor, Users, Bluetooth, Trophy } from 'lucide-react';
import { Language } from '../types/arcade';
import { soundFx } from '../utils/audio';
import { saveGameState, loadGameState, recordGameStats } from '../utils/storage';
import { btManager } from '../utils/bluetooth';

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

function pickCpuColumn(board: Cell[][], level: Level): number {
  const valid = Array.from({ length: COLS }, (_, c) => c).filter((c) => findDropRow(board, c) !== -1);
  if (valid.length === 0) return -1;
  if (level === 'easy') return valid[Math.floor(Math.random() * valid.length)];

  // Immediate win or block check
  for (const c of valid) {
    const r = findDropRow(board, c);
    const nb = board.map((row) => [...row]);
    nb[r][c] = 2;
    if (checkWin(nb, 2)) return c;
  }
  for (const c of valid) {
    const r = findDropRow(board, c);
    const nb = board.map((row) => [...row]);
    nb[r][c] = 1;
    if (checkWin(nb, 1)) return c;
  }

  let bestCol = valid[0];
  let bestScore = -Infinity;
  for (const c of valid) {
    const r = findDropRow(board, c);
    const nb = board.map((row) => [...row]);
    nb[r][c] = 2;
    let val = evaluateBoard(nb);
    if (level === 'hard') {
      let worst = Infinity;
      for (const rc of valid) {
        const rr = findDropRow(nb, rc);
        if (rr === -1) continue;
        const nb2 = nb.map((row) => [...row]);
        nb2[rr][rc] = 1;
        worst = Math.min(worst, checkWin(nb2, 1) ? -5000 : evaluateBoard(nb2));
      }
      if (worst !== Infinity) val = worst;
    } else {
      val += Math.random() * 5;
    }
    if (val > bestScore) {
      bestScore = val;
      bestCol = c;
    }
  }
  return bestCol;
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

  useEffect(() => {
    saveGameState('connect4', state);
  }, [state]);

  const dropDisc = useCallback((col: number, fromRemote = false) => {
    setState((prev) => {
      if (prev.winner) return prev;
      const r = findDropRow(prev.board, col);
      if (r === -1) return prev;
      const next = prev.board.map((row) => [...row]);
      next[r][col] = prev.turn;
      soundFx.playDrop();

      const line = checkWin(next, prev.turn);
      let winner: C4State['winner'] = null;
      if (line) {
        winner = prev.turn;
        soundFx.playVictory();
        recordGameStats('connect4', winner === 1 ? 150 : 40, winner === 1);
      } else if (next.every((row) => row.every((cell) => cell !== 0))) {
        winner = 'draw';
      }

      if (prev.mode === 'p2p' && !fromRemote) {
        btManager.send({ game: 'connect4', type: 'DROP', payload: col });
      }
      return { ...prev, board: next, turn: prev.turn === 1 ? 2 : 1, winner, winLine: line || [] };
    });
  }, []);

  useEffect(() => {
    return btManager.onMessage((msg) => {
      if (msg.game !== 'connect4') return;
      if (msg.type === 'DROP' && typeof msg.payload === 'number') dropDisc(msg.payload, true);
      if (msg.type === 'RESET') setState((p) => ({ ...p, board: emptyBoard(), turn: 1, winner: null, winLine: [] }));
    });
  }, [dropDisc]);

  useEffect(() => {
    if (state.mode !== 'cpu' || state.turn !== 2 || state.winner) return;
    const t = window.setTimeout(() => {
      const col = pickCpuColumn(state.board, state.level);
      if (col !== -1) dropDisc(col);
    }, 420);
    return () => window.clearTimeout(t);
  }, [state.mode, state.turn, state.winner, state.board, state.level, dropDisc]);

  const reset = (nextMode: Mode = state.mode) => {
    soundFx.playBeep(500, 0.06, 'triangle');
    setState((p) => ({ ...p, mode: nextMode, board: emptyBoard(), turn: 1, winner: null, winLine: [] }));
    if (nextMode === 'p2p') btManager.send({ game: 'connect4', type: 'RESET' });
  };

  return (
    <div className="flex flex-col items-center gap-3 w-full max-w-md mx-auto select-none" dir={ar ? 'rtl' : 'ltr'}>
      <div className="arcade-panel w-full flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl text-xs">
        <div className="flex items-center gap-1.5">
          <button type="button" onClick={() => reset('cpu')} className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg font-bold ${state.mode === 'cpu' ? 'arcade-btn-primary' : 'arcade-btn'}`}>
            <Monitor className="w-3.5 h-3.5" />
            <span>{ar ? 'كمبيوتر' : 'CPU'}</span>
          </button>
          <button type="button" onClick={() => reset('local')} className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg font-bold ${state.mode === 'local' ? 'arcade-btn-primary' : 'arcade-btn'}`}>
            <Users className="w-3.5 h-3.5" />
            <span>{ar ? 'لاعبان' : '2P'}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              reset('p2p');
              if (onOpenP2P && !btManager.status.connected) onOpenP2P();
            }}
            className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg font-bold ${state.mode === 'p2p' ? 'arcade-btn-primary' : 'arcade-btn'}`}
          >
            <Bluetooth className="w-3.5 h-3.5" />
            <span>P2P</span>
          </button>
        </div>

        <div className="flex items-center gap-1">
          {state.mode === 'cpu' && (['easy', 'medium', 'hard'] as Level[]).map((lv) => (
            <button key={lv} type="button" onClick={() => setState((p) => ({ ...p, level: lv }))} className={`px-2 py-1 rounded-lg text-[10px] font-bold ${state.level === lv ? 'arcade-btn-primary' : 'arcade-btn'}`}>
              {lv === 'easy' ? (ar ? 'سهل' : 'E') : lv === 'medium' ? (ar ? 'وسط' : 'M') : ar ? 'صعب' : 'H'}
            </button>
          ))}
          <button type="button" onClick={() => reset()} className="arcade-btn p-1.5 rounded-lg">
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div className="text-xs font-bold flex items-center gap-2">
        <span
          className="w-3.5 h-3.5 rounded-full inline-block"
          style={{
            background: state.turn === 1
              ? 'radial-gradient(circle at 30% 30%, #fda4af, #e11d48)'
              : 'radial-gradient(circle at 30% 30%, #fef08a, #d97706)',
          }}
        />
        <span>
          {state.turn === 1 ? (ar ? 'دورك' : 'Player 1 Turn') : state.mode === 'cpu' ? (ar ? 'دور الكمبيوتر...' : 'Computer Turn...') : ar ? 'دور اللاعب 2' : 'Player 2 Turn'}
        </span>
      </div>

      {/* Sculpted 3D Slotted Frame */}
      <div
        className="p-3 rounded-2xl w-full max-w-[380px] border"
        style={{
          background: 'linear-gradient(165deg, #2563eb 0%, #1d4ed8 55%, #1e3a8a 100%)',
          borderColor: 'rgba(255,255,255,0.22)',
          boxShadow: '0 20px 36px -14px rgba(0,0,0,0.65), inset 0 2px 0 rgba(255,255,255,0.28)',
        }}
        dir="ltr"
      >
        <div className="grid grid-cols-7 gap-2">
          {Array.from({ length: COLS }).map((_, c) => (
            <button
              key={c}
              type="button"
              disabled={Boolean(state.winner) || (state.mode === 'cpu' && state.turn === 2) || findDropRow(state.board, c) === -1}
              onClick={() => dropDisc(c)}
              className="flex flex-col gap-2 cursor-pointer group disabled:cursor-not-allowed"
            >
              {Array.from({ length: ROWS }).map((__, r) => {
                const cell = state.board[r][c];
                const isWin = state.winLine.some(([wr, wc]) => wr === r && wc === c);
                return (
                  <div
                    key={r}
                    className="aspect-square rounded-full transition-transform duration-150 group-hover:brightness-110"
                    style={
                      cell === 0
                        ? {
                            backgroundColor: 'var(--arcade-bg)',
                            boxShadow: 'inset 0 4px 8px rgba(0,0,0,0.58), 0 1px 0 rgba(255,255,255,0.18)',
                          }
                        : {
                            background: cell === 1
                              ? 'radial-gradient(circle at 32% 28%, #fecdd3 0%, #f43f5e 45%, #9f1239 100%)'
                              : 'radial-gradient(circle at 32% 28%, #fef9c3 0%, #facc15 48%, #a16207 100%)',
                            boxShadow: isWin
                              ? '0 0 0 3px #ffffff, 0 0 18px rgba(255,255,255,0.9), inset 0 2px 3px rgba(255,255,255,0.55)'
                              : 'inset 0 3px 4px rgba(255,255,255,0.45), 0 2px 6px rgba(0,0,0,0.45)',
                          }
                    }
                  />
                );
              })}
            </button>
          ))}
        </div>
      </div>

      {state.winner && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <div className="arcade-mother-board rounded-2xl p-6 max-w-sm w-full text-center space-y-4">
            <Trophy className="w-12 h-12 mx-auto" style={{ color: 'var(--arcade-warn)' }} />
            <h3 className="text-xl font-extrabold">
              {state.winner === 'draw'
                ? ar ? 'تعادل!' : 'Draw!'
                : state.winner === 1
                ? ar ? 'فاز اللاعب 1!' : 'Player 1 Wins!'
                : state.mode === 'cpu' ? (ar ? 'فاز الكمبيوتر' : 'Computer Wins') : ar ? 'فاز اللاعب 2!' : 'Player 2 Wins!'}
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
