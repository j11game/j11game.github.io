import React, { useState, useEffect, useCallback, useRef } from 'react';
import { RotateCcw, Undo2, Trophy } from 'lucide-react';
import { Language } from '../types/arcade';
import { soundFx } from '../utils/audio';
import { saveGameState, loadGameState, recordGameStats } from '../utils/storage';

interface Game2048State {
  board: number[][];
  score: number;
  best: number;
  isWon: boolean;
  keepPlaying: boolean;
  isGameOver: boolean;
}

const SIZE = 4;

function emptyBoard(): number[][] {
  return Array.from({ length: SIZE }, () => Array(SIZE).fill(0));
}

function addRandomTile(board: number[][]): number[][] {
  const empty: [number, number][] = [];
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      if (board[r][c] === 0) empty.push([r, c]);
    }
  }
  if (empty.length === 0) return board;
  const [r, c] = empty[Math.floor(Math.random() * empty.length)];
  const next = board.map((row) => [...row]);
  next[r][c] = Math.random() < 0.9 ? 2 : 4;
  return next;
}

function freshState(best = 0): Game2048State {
  let b = emptyBoard();
  b = addRandomTile(b);
  b = addRandomTile(b);
  return { board: b, score: 0, best, isWon: false, keepPlaying: false, isGameOver: false };
}

function slideRowLeft(row: number[]): { row: number[]; gained: number } {
  const filtered = row.filter((v) => v !== 0);
  const out: number[] = [];
  let gained = 0;
  for (let i = 0; i < filtered.length; i++) {
    if (filtered[i] === filtered[i + 1]) {
      const merged = filtered[i] * 2;
      out.push(merged);
      gained += merged;
      i++;
    } else {
      out.push(filtered[i]);
    }
  }
  while (out.length < SIZE) out.push(0);
  return { row: out, gained };
}

function rotateCW(board: number[][]): number[][] {
  const out = emptyBoard();
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      out[c][SIZE - 1 - r] = board[r][c];
    }
  }
  return out;
}

function applyMove(board: number[][], dir: 'LEFT' | 'RIGHT' | 'UP' | 'DOWN') {
  const rotations = dir === 'LEFT' ? 0 : dir === 'DOWN' ? 1 : dir === 'RIGHT' ? 2 : 3;
  let b = board.map((r) => [...r]);
  for (let i = 0; i < rotations; i++) b = rotateCW(b);

  let gained = 0;
  let moved = false;
  const slid = b.map((row, r) => {
    const res = slideRowLeft(row);
    gained += res.gained;
    if (res.row.some((v, c) => v !== b[r][c])) moved = true;
    return res.row;
  });

  b = slid;
  for (let i = 0; i < (4 - rotations) % 4; i++) b = rotateCW(b);
  return { board: b, gained, moved };
}

function hasMoves(board: number[][]): boolean {
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      if (board[r][c] === 0) return true;
      if (c + 1 < SIZE && board[r][c] === board[r][c + 1]) return true;
      if (r + 1 < SIZE && board[r][c] === board[r + 1][c]) return true;
    }
  }
  return false;
}

function getTileStyle(val: number): React.CSSProperties {
  if (val === 0) return {};
  const palettes: Record<number, { bg: string; fg: string; glow?: string }> = {
    2: { bg: 'linear-gradient(155deg, #f5f2ea 0%, #dcd6c8 100%)', fg: '#1d2420' },
    4: { bg: 'linear-gradient(155deg, #f4e6c9 0%, #dfd0a8 100%)', fg: '#2b200f' },
    8: { bg: 'linear-gradient(155deg, #f5ad73 0%, #d97736 100%)', fg: '#fffaf5' },
    16: { bg: 'linear-gradient(155deg, #f28c5c 0%, #c95224 100%)', fg: '#fffaf5' },
    32: { bg: 'linear-gradient(155deg, #ed6f5d 0%, #ba3328 100%)', fg: '#ffffff' },
    64: { bg: 'linear-gradient(155deg, #e84e43 0%, #991b1b 100%)', fg: '#ffffff' },
    128: { bg: 'linear-gradient(155deg, #f5d376 0%, #c89722 100%)', fg: '#221802', glow: '0 0 18px rgba(245,211,118,0.4)' },
    256: { bg: 'linear-gradient(155deg, #f7ca4f 0%, #b57c12 100%)', fg: '#1e1402', glow: '0 0 22px rgba(247,202,79,0.48)' },
    512: { bg: 'linear-gradient(155deg, #48c9b0 0%, #147a6c 100%)', fg: '#ffffff', glow: '0 0 22px rgba(72,201,176,0.45)' },
    1024: { bg: 'linear-gradient(155deg, #5ea8f5 0%, #1d57a8 100%)', fg: '#ffffff', glow: '0 0 24px rgba(94,168,245,0.5)' },
    2048: { bg: 'linear-gradient(155deg, #c084fc 0%, #6d28d9 100%)', fg: '#ffffff', glow: '0 0 28px rgba(192,132,252,0.65)' },
  };
  const p = palettes[val] || { bg: 'linear-gradient(155deg, #1e293b 0%, #090d16 100%)', fg: '#f8fafc', glow: '0 0 28px rgba(255,255,255,0.28)' };
  return {
    background: p.bg,
    color: p.fg,
    boxShadow: `${p.glow ? p.glow + ', ' : ''}0 5px 0 rgba(0,0,0,0.22), 0 8px 16px -4px rgba(0,0,0,0.35), inset 0 1.5px 0 rgba(255,255,255,0.48)`,
  };
}

interface Props {
  lang: Language;
}

export const Game2048: React.FC<Props> = ({ lang }) => {
  const ar = lang === 'ar';
  const [state, setState] = useState<Game2048State>(() => {
    const saved = loadGameState<Game2048State>('game2048');
    if (saved && Array.isArray(saved.board) && saved.board.length === SIZE) return saved;
    return freshState();
  });
  const [history, setHistory] = useState<Game2048State[]>([]);
  const touchStart = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    saveGameState('game2048', state);
  }, [state]);

  const move = useCallback((dir: 'LEFT' | 'RIGHT' | 'UP' | 'DOWN') => {
    setState((prev) => {
      if (prev.isGameOver) return prev;
      const res = applyMove(prev.board, dir);
      if (!res.moved) return prev;
      setHistory((h) => [...h.slice(-14), prev]);
      const nextBoard = addRandomTile(res.board);
      const nextScore = prev.score + res.gained;
      const nextBest = Math.max(prev.best, nextScore);
      const hit2048 = !prev.isWon && nextBoard.some((r) => r.includes(2048));
      const over = !hasMoves(nextBoard);
      if (hit2048) {
        soundFx.playVictory();
        recordGameStats('game2048', nextScore, true);
      } else if (res.gained > 0) {
        soundFx.playMatch();
      } else {
        soundFx.playMove();
      }
      if (over) {
        soundFx.playGameOver();
        recordGameStats('game2048', nextScore, false);
      }
      return {
        board: nextBoard,
        score: nextScore,
        best: nextBest,
        isWon: prev.isWon || hit2048,
        keepPlaying: prev.keepPlaying,
        isGameOver: over,
      };
    });
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) e.preventDefault();
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') move('LEFT');
      if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') move('RIGHT');
      if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') move('UP');
      if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') move('DOWN');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [move]);

  const handleUndo = () => {
    if (history.length === 0) return;
    soundFx.playCardFlip();
    setState(history[history.length - 1]);
    setHistory((h) => h.slice(0, -1));
  };

  const reset = () => {
    soundFx.playBeep(500, 0.08, 'triangle');
    setHistory([]);
    setState((p) => freshState(p.best));
  };

  return (
    <div className="flex flex-col items-center gap-4 w-full max-w-md mx-auto select-none" dir={ar ? 'rtl' : 'ltr'}>
      <div className="arcade-panel w-full flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl text-xs">
        <div className="flex items-center gap-2">
          <button type="button" onClick={reset} className="arcade-btn-primary flex items-center gap-1.5 px-3 py-1.5 rounded-lg">
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{ar ? 'جديد' : 'New'}</span>
          </button>
          <button type="button" onClick={handleUndo} disabled={history.length === 0} className="arcade-btn flex items-center gap-1 px-2.5 py-1.5 rounded-lg">
            <Undo2 className="w-3.5 h-3.5" />
            <span>{ar ? 'تراجع' : 'Undo'}</span>
          </button>
        </div>
        <div className="flex items-center gap-3 font-num">
          <div className="arcade-well px-2.5 py-1 rounded-lg">
            <span className="arcade-muted text-[10px] me-1">{ar ? 'النقاط' : 'SCORE'}</span>
            <strong className="arcade-accent text-sm">{state.score}</strong>
          </div>
          <div className="arcade-well px-2.5 py-1 rounded-lg">
            <span className="arcade-muted text-[10px] me-1">{ar ? 'الأعلى' : 'BEST'}</span>
            <strong className="text-sm">{state.best}</strong>
          </div>
        </div>
      </div>

      {/* Tactile 3D Recessed Tray */}
      <div
        className="arcade-well p-3 sm:p-3.5 rounded-2xl w-full max-w-[360px] aspect-square touch-none"
        style={{ boxShadow: 'var(--shadow-elevated), var(--shadow-inset)' }}
        onPointerDown={(e) => {
          touchStart.current = { x: e.clientX, y: e.clientY };
        }}
        onPointerUp={(e) => {
          if (!touchStart.current) return;
          const dx = e.clientX - touchStart.current.x;
          const dy = e.clientY - touchStart.current.y;
          touchStart.current = null;
          if (Math.abs(dx) < 22 && Math.abs(dy) < 22) return;
          if (Math.abs(dx) > Math.abs(dy)) move(dx > 0 ? 'RIGHT' : 'LEFT');
          else move(dy > 0 ? 'DOWN' : 'UP');
        }}
        dir="ltr"
      >
        <div className="grid grid-cols-4 grid-rows-4 gap-2.5 w-full h-full">
          {state.board.flatMap((row, r) =>
            row.map((val, c) => (
              <div
                key={`${r}-${c}`}
                className="rounded-xl flex items-center justify-center font-extrabold font-num transition-transform duration-100"
                style={
                  val === 0
                    ? {
                        backgroundColor: 'color-mix(in srgb, var(--arcade-surface-alt) 55%, transparent)',
                        boxShadow: 'inset 0 2px 5px rgba(0,0,0,0.22)',
                      }
                    : getTileStyle(val)
                }
              >
                {val > 0 && (
                  <span className={val >= 1024 ? 'text-xl sm:text-2xl' : val >= 128 ? 'text-2xl sm:text-[26px]' : 'text-3xl'}>
                    {val}
                  </span>
                )}
              </div>
            ))
          )}
        </div>
      </div>

      {/* Tap fallback arrows for one-handed play */}
      <div className="flex items-center gap-2 sm:hidden" dir="ltr">
        {(['LEFT', 'UP', 'DOWN', 'RIGHT'] as const).map((d) => (
          <button key={d} type="button" onClick={() => move(d)} className="arcade-btn w-12 h-10 rounded-lg font-bold text-sm">
            {d === 'LEFT' ? '◄' : d === 'RIGHT' ? '►' : d === 'UP' ? '▲' : '▼'}
          </button>
        ))}
      </div>

      <p className="text-xs arcade-muted text-center">
        {ar ? 'اسحب بإصبعك في أي اتجاه على اللوحة أو استخدم أسهم لوحة المفاتيح لدمج الأرقام.' : 'Swipe anywhere on the tray or use Arrow / WASD keys to merge matching tiles.'}
      </p>

      {(state.isGameOver || (state.isWon && !state.keepPlaying)) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <div className="arcade-mother-board rounded-2xl p-6 max-w-sm w-full text-center space-y-4">
            <Trophy className="w-12 h-12 mx-auto" style={{ color: 'var(--arcade-warn)' }} />
            <h3 className="text-xl font-extrabold">
              {state.isWon && !state.keepPlaying ? (ar ? 'وصلت إلى 2048!' : 'You Reached 2048!') : ar ? 'انتهت الحركات' : 'No Moves Left'}
            </h3>
            <div className="arcade-well rounded-xl p-3 font-num text-sm flex justify-around">
              <span>{ar ? 'النقاط:' : 'Score:'} <strong className="arcade-accent">{state.score}</strong></span>
              <span>{ar ? 'الأعلى:' : 'Best:'} <strong>{state.best}</strong></span>
            </div>
            <div className="flex gap-2">
              {state.isWon && !state.isGameOver && (
                <button
                  type="button"
                  onClick={() => setState((p) => ({ ...p, keepPlaying: true }))}
                  className="arcade-btn flex-1 py-2.5 rounded-xl text-sm font-bold"
                >
                  {ar ? 'تابع اللعب' : 'Keep Playing'}
                </button>
              )}
              <button type="button" onClick={reset} className="arcade-btn-primary flex-1 py-2.5 rounded-xl text-sm">
                {ar ? 'لعبة جديدة' : 'Play Again'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
