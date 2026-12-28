import React, { useState, useEffect, useCallback } from 'react';
import { soundFx } from '../utils/audio';
import { saveGameState, loadGameState, recordGameStats } from '../utils/storage';
import { RotateCcw, Trophy, Flag, Bomb, Smile, Frown } from 'lucide-react';
import { Language } from '../types/arcade';

interface Cell {
  r: number;
  c: number;
  isMine: boolean;
  isRevealed: boolean;
  isFlagged: boolean;
  neighborMines: number;
}

interface MinesweeperState {
  rows: number;
  cols: number;
  mineCount: number;
  grid: Cell[][];
  isFirstClick: boolean;
  isGameOver: boolean;
  isWon: boolean;
  flagMode: boolean;
  elapsedSeconds: number;
}

function createBlankGrid(rows: number, cols: number): Cell[][] {
  return Array.from({ length: rows }, (_, r) =>
    Array.from({ length: cols }, (_, c) => ({
      r,
      c,
      isMine: false,
      isRevealed: false,
      isFlagged: false,
      neighborMines: 0,
    }))
  );
}

function placeMinesAndCalculate(
  grid: Cell[][],
  safeR: number,
  safeC: number,
  mineCount: number
): Cell[][] {
  const rows = grid.length;
  const cols = grid[0].length;
  const nextGrid = grid.map((row) => row.map((cell) => ({ ...cell })));

  let placed = 0;
  while (placed < mineCount) {
    const r = Math.floor(Math.random() * rows);
    const c = Math.floor(Math.random() * cols);
    if (Math.abs(r - safeR) <= 1 && Math.abs(c - safeC) <= 1) continue;
    if (!nextGrid[r][c].isMine) {
      nextGrid[r][c].isMine = true;
      placed++;
    }
  }

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (nextGrid[r][c].isMine) continue;
      let count = 0;
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          const nr = r + dr;
          const nc = c + dc;
          if (nr >= 0 && nr < rows && nc >= 0 && nc < cols && nextGrid[nr][nc].isMine) {
            count++;
          }
        }
      }
      nextGrid[r][c].neighborMines = count;
    }
  }

  return nextGrid;
}

const NUMBER_COLORS: Record<number, string> = {
  1: '#60a5fa',
  2: '#4ade80',
  3: '#f87171',
  4: '#c084fc',
  5: '#fbbf24',
  6: '#2dd4bf',
  7: '#f472b6',
  8: '#e5e7eb',
};

interface MinesweeperProps {
  lang: Language;
}

export const MinesweeperGame: React.FC<MinesweeperProps> = ({ lang }) => {
  const ar = lang === 'ar';

  const [state, setState] = useState<MinesweeperState>(() => {
    const saved = loadGameState<MinesweeperState>('minesweeper');
    if (saved && saved.grid && saved.grid.length > 0) return saved;
    return {
      rows: 9,
      cols: 9,
      mineCount: 10,
      grid: createBlankGrid(9, 9),
      isFirstClick: true,
      isGameOver: false,
      isWon: false,
      flagMode: false,
      elapsedSeconds: 0,
    };
  });

  useEffect(() => {
    if (state.isGameOver || state.isWon || state.isFirstClick) return;
    const timer = window.setInterval(() => {
      setState((p) => ({ ...p, elapsedSeconds: p.elapsedSeconds + 1 }));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [state.isGameOver, state.isWon, state.isFirstClick]);

  useEffect(() => {
    saveGameState('minesweeper', state);
  }, [state]);

  const revealCell = useCallback(
    (r: number, c: number) => {
      if (state.isGameOver || state.isWon) return;

      let currentGrid = state.grid;
      if (state.isFirstClick) {
        currentGrid = placeMinesAndCalculate(currentGrid, r, c, state.mineCount);
      }

      const cell = currentGrid[r][c];
      if (cell.isRevealed || cell.isFlagged) return;

      soundFx.playBeep(520, 0.03);
      const nextGrid = currentGrid.map((row) => row.map((cl) => ({ ...cl })));

      if (nextGrid[r][c].isMine) {
        soundFx.playExplosion();
        for (let row = 0; row < state.rows; row++) {
          for (let col = 0; col < state.cols; col++) {
            if (nextGrid[row][col].isMine) nextGrid[row][col].isRevealed = true;
          }
        }
        recordGameStats('minesweeper', 0, false);
        setState((p) => ({ ...p, grid: nextGrid, isFirstClick: false, isGameOver: true }));
        return;
      }

      const queue: [number, number][] = [[r, c]];
      nextGrid[r][c].isRevealed = true;
      while (queue.length > 0) {
        const [cr, cc] = queue.shift()!;
        if (nextGrid[cr][cc].neighborMines === 0) {
          for (let dr = -1; dr <= 1; dr++) {
            for (let dc = -1; dc <= 1; dc++) {
              const nr = cr + dr;
              const nc = cc + dc;
              if (
                nr >= 0 &&
                nr < state.rows &&
                nc >= 0 &&
                nc < state.cols &&
                !nextGrid[nr][nc].isRevealed &&
                !nextGrid[nr][nc].isFlagged &&
                !nextGrid[nr][nc].isMine
              ) {
                nextGrid[nr][nc].isRevealed = true;
                queue.push([nr, nc]);
              }
            }
          }
        }
      }

      let unrevealedNonMines = 0;
      for (let row = 0; row < state.rows; row++) {
        for (let col = 0; col < state.cols; col++) {
          if (!nextGrid[row][col].isMine && !nextGrid[row][col].isRevealed) unrevealedNonMines++;
        }
      }

      const won = unrevealedNonMines === 0;
      if (won) {
        soundFx.playVictory();
        recordGameStats('minesweeper', Math.max(50, 500 - state.elapsedSeconds), true);
      }

      setState((p) => ({ ...p, grid: nextGrid, isFirstClick: false, isWon: won }));
    },
    [state]
  );

  const toggleFlag = useCallback(
    (r: number, c: number, e?: React.MouseEvent) => {
      if (e) e.preventDefault();
      if (state.isGameOver || state.isWon) return;
      if (state.grid[r][c].isRevealed) return;
      soundFx.playFlag();
      const nextGrid = state.grid.map((row) => row.map((cl) => ({ ...cl })));
      nextGrid[r][c].isFlagged = !nextGrid[r][c].isFlagged;
      setState((p) => ({ ...p, grid: nextGrid }));
    },
    [state.grid, state.isGameOver, state.isWon]
  );

  const resetGame = (rows = state.rows, cols = state.cols, mineCount = state.mineCount) => {
    soundFx.playBeep(440, 0.08);
    setState({
      rows,
      cols,
      mineCount,
      grid: createBlankGrid(rows, cols),
      isFirstClick: true,
      isGameOver: false,
      isWon: false,
      flagMode: false,
      elapsedSeconds: 0,
    });
  };

  const flagsCount = state.grid.reduce(
    (acc, row) => acc + row.filter((c) => c.isFlagged).length,
    0
  );
  const remainingMines = Math.max(0, state.mineCount - flagsCount);

  return (
    <div className="flex flex-col gap-3 font-mono text-sm max-w-xl mx-auto w-full select-none" dir={ar ? 'rtl' : 'ltr'}>
      {/* Top Bar */}
      <div className="arcade-panel flex flex-wrap items-center justify-between gap-2 p-2.5 rounded text-xs">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => resetGame()}
            className="arcade-btn-primary flex items-center gap-1 px-2.5 py-1.5 rounded text-xs"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{ar ? 'جديد' : 'New'}</span>
          </button>

          <button
            type="button"
            onClick={() => setState((p) => ({ ...p, flagMode: !p.flagMode }))}
            className={`flex items-center gap-1 px-2.5 py-1.5 rounded text-xs ${
              state.flagMode ? 'arcade-btn-primary' : 'arcade-btn'
            }`}
          >
            <Flag className="w-3.5 h-3.5" />
            <span>{ar ? (state.flagMode ? 'العلم: مفعل' : 'وضع العلم') : state.flagMode ? 'Flag: ON' : 'Flag Mode'}</span>
          </button>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => resetGame(9, 9, 10)}
              className={`px-2 py-1 rounded text-[11px] font-bold ${
                state.cols === 9 ? 'arcade-btn-primary' : 'arcade-btn'
              }`}
            >
              9×9
            </button>
            <button
              type="button"
              onClick={() => resetGame(12, 12, 20)}
              className={`px-2 py-1 rounded text-[11px] font-bold ${
                state.cols === 12 ? 'arcade-btn-primary' : 'arcade-btn'
              }`}
            >
              12×12
            </button>
          </div>
        </div>

        <div className="flex items-center gap-3 tabular-nums">
          <span className="flex items-center gap-1" style={{ color: 'var(--arcade-danger)' }}>
            <Bomb className="w-3.5 h-3.5" />
            <strong>{remainingMines}</strong>
          </span>
          <span className="font-bold">{state.elapsedSeconds}s</span>
        </div>
      </div>

      {/* Status Face */}
      <div className="flex justify-center">
        <button
          type="button"
          onClick={() => resetGame()}
          className="arcade-btn p-2 rounded-md"
          aria-label={ar ? 'إعادة اللعبة' : 'Restart game'}
        >
          {state.isGameOver ? (
            <Frown className="w-6 h-6" style={{ color: 'var(--arcade-danger)' }} />
          ) : state.isWon ? (
            <Trophy className="w-6 h-6" style={{ color: 'var(--arcade-warn)' }} />
          ) : (
            <Smile className="w-6 h-6 arcade-accent" />
          )}
        </button>
      </div>

      {/* Grid */}
      <div className="flex justify-center overflow-x-auto">
        <div
          className="rounded-lg border-2 p-2 shadow-2xl"
          style={{
            backgroundColor: 'var(--arcade-surface)',
            borderColor: 'var(--arcade-border)',
          }}
        >
          <div
            className="grid gap-[2px]"
            style={{ gridTemplateColumns: `repeat(${state.cols}, minmax(0, 1fr))` }}
          >
            {state.grid.map((row, r) =>
              row.map((cell, c) => (
                <button
                  key={`${r}-${c}`}
                  type="button"
                  onClick={() => (state.flagMode ? toggleFlag(r, c) : revealCell(r, c))}
                  onContextMenu={(e) => toggleFlag(r, c, e)}
                  className={`${
                    state.cols === 12 ? 'w-7 h-7 sm:w-8 sm:h-8 text-xs' : 'w-8 h-8 sm:w-9 sm:h-9 text-sm'
                  } flex items-center justify-center font-bold rounded-[2px] border transition active:scale-95`}
                  style={
                    cell.isRevealed
                      ? cell.isMine
                        ? {
                            backgroundColor: 'var(--arcade-danger)',
                            borderColor: 'var(--arcade-bg)',
                            color: 'var(--arcade-bg)',
                          }
                        : {
                            backgroundColor: 'var(--arcade-bg)',
                            borderColor: 'color-mix(in srgb, var(--arcade-border) 35%, transparent)',
                          }
                      : {
                          backgroundColor: 'var(--arcade-surface-alt)',
                          borderColor: 'var(--arcade-border)',
                        }
                  }
                >
                  {cell.isRevealed ? (
                    cell.isMine ? (
                      <Bomb className="w-4 h-4" />
                    ) : cell.neighborMines > 0 ? (
                      <span style={{ color: NUMBER_COLORS[cell.neighborMines] }}>
                        {cell.neighborMines}
                      </span>
                    ) : null
                  ) : cell.isFlagged ? (
                    <Flag className="w-3.5 h-3.5" style={{ color: 'var(--arcade-warn)' }} />
                  ) : null}
                </button>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Controls hint */}
      <div className="arcade-panel rounded px-3 py-2 text-[11px] arcade-muted text-center">
        {ar
          ? 'انقر لكشف المربع · زر يمين أو فعّل "وضع العلم" لتعليم الألغام على الهاتف.'
          : 'Tap to reveal · Right-click or toggle Flag Mode to mark mines on touch screens.'}
      </div>

      {/* Victory Modal */}
      {state.isWon && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 text-center">
          <div className="arcade-mother-board rounded-lg p-6 max-w-sm w-full shadow-2xl">
            <Trophy className="w-12 h-12 mx-auto mb-3" style={{ color: 'var(--arcade-warn)' }} />
            <h3 className="text-xl font-bold mb-2">
              {ar ? 'تم تطهير الحقل بنجاح!' : 'Minefield Cleared!'}
            </h3>
            <p className="text-xs arcade-muted mb-4 tabular-nums">
              {ar ? `الوقت: ${state.elapsedSeconds} ثانية` : `Time: ${state.elapsedSeconds}s`}
            </p>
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

      {/* Defeat Modal */}
      {state.isGameOver && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 text-center">
          <div className="arcade-mother-board rounded-lg p-6 max-w-sm w-full shadow-2xl">
            <Bomb className="w-12 h-12 mx-auto mb-3" style={{ color: 'var(--arcade-danger)' }} />
            <h3 className="text-xl font-bold mb-2">
              {ar ? 'انفجر لغم!' : 'Hit a Mine!'}
            </h3>
            <p className="text-xs arcade-muted mb-4">
              {ar ? 'حاول مجدداً وتفادَ الألغام بالاستعانة بالأرقام.' : 'Try again and use the numbers to deduce safe tiles.'}
            </p>
            <button
              type="button"
              onClick={() => resetGame()}
              className="arcade-btn-primary w-full py-2.5 rounded text-sm"
            >
              {ar ? 'إعادة المحاولة' : 'Try Again'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
