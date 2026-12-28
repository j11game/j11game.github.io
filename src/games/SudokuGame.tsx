import React, { useState, useEffect } from 'react';
import { RotateCcw, Pencil, Lightbulb, Eraser, Trophy } from 'lucide-react';
import { Language } from '../types/arcade';
import { soundFx } from '../utils/audio';
import { saveGameState, loadGameState, recordGameStats } from '../utils/storage';

type Difficulty = 'easy' | 'medium' | 'hard';

interface SudokuState {
  puzzle: number[]; // 81 initial clues (0 = empty)
  values: number[]; // 81 current values
  solution: number[]; // 81 solved values
  notes: number[][]; // 81 arrays of candidate digits
  difficulty: Difficulty;
  mistakes: number;
  elapsed: number;
  isWon: boolean;
}

function isValid(grid: number[], idx: number, num: number): boolean {
  const r = Math.floor(idx / 9);
  const c = idx % 9;
  for (let i = 0; i < 9; i++) {
    if (grid[r * 9 + i] === num) return false;
    if (grid[i * 9 + c] === num) return false;
  }
  const br = Math.floor(r / 3) * 3;
  const bc = Math.floor(c / 3) * 3;
  for (let dr = 0; dr < 3; dr++) {
    for (let dc = 0; dc < 3; dc++) {
      if (grid[(br + dr) * 9 + (bc + dc)] === num) return false;
    }
  }
  return true;
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function generateSolved(): number[] {
  const grid = Array(81).fill(0);
  // Fill diagonal 3x3 boxes independently first for instant generation
  for (let b = 0; b < 3; b++) {
    const digits = shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    let k = 0;
    for (let dr = 0; dr < 3; dr++) {
      for (let dc = 0; dc < 3; dc++) {
        grid[(b * 3 + dr) * 9 + (b * 3 + dc)] = digits[k++];
      }
    }
  }
  const solve = (pos: number): boolean => {
    while (pos < 81 && grid[pos] !== 0) pos++;
    if (pos >= 81) return true;
    const nums = shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    for (const n of nums) {
      if (isValid(grid, pos, n)) {
        grid[pos] = n;
        if (solve(pos + 1)) return true;
        grid[pos] = 0;
      }
    }
    return false;
  };
  solve(0);
  return grid;
}

function createSudoku(difficulty: Difficulty): SudokuState {
  const solution = generateSolved();
  const removals = difficulty === 'easy' ? 36 : difficulty === 'medium' ? 46 : 54;
  const puzzle = [...solution];
  const indices = shuffle(Array.from({ length: 81 }, (_, i) => i));
  for (let i = 0; i < removals; i++) puzzle[indices[i]] = 0;
  return {
    puzzle,
    values: [...puzzle],
    solution,
    notes: Array.from({ length: 81 }, () => []),
    difficulty,
    mistakes: 0,
    elapsed: 0,
    isWon: false,
  };
}

interface Props {
  lang: Language;
}

export const SudokuGame: React.FC<Props> = ({ lang }) => {
  const ar = lang === 'ar';
  const [state, setState] = useState<SudokuState>(() => {
    const saved = loadGameState<SudokuState>('sudoku');
    if (saved && Array.isArray(saved.values) && saved.values.length === 81) return saved;
    return createSudoku('easy');
  });
  const [selected, setSelected] = useState<number | null>(null);
  const [noteMode, setNoteMode] = useState(false);

  useEffect(() => {
    saveGameState('sudoku', state);
  }, [state]);

  useEffect(() => {
    if (state.isWon) return;
    const t = window.setInterval(() => setState((p) => ({ ...p, elapsed: p.elapsed + 1 })), 1000);
    return () => window.clearInterval(t);
  }, [state.isWon]);

  const inputDigit = (num: number) => {
    if (selected === null || state.isWon || state.puzzle[selected] !== 0) return;

    if (noteMode && num > 0) {
      soundFx.playCardFlip();
      setState((prev) => {
        const notes = prev.notes.map((n, i) => {
          if (i !== selected) return n;
          return n.includes(num) ? n.filter((d) => d !== num) : [...n, num].sort();
        });
        return { ...prev, notes };
      });
      return;
    }

    setState((prev) => {
      const values = [...prev.values];
      const notes = prev.notes.map((n) => [...n]);
      values[selected] = num;
      notes[selected] = [];

      let mistakes = prev.mistakes;
      if (num > 0 && num !== prev.solution[selected]) {
        mistakes += 1;
        soundFx.playBeep(240, 0.1, 'sawtooth');
      } else if (num > 0) {
        soundFx.playBeep(620, 0.04, 'triangle');
      }

      const won = values.every((v, i) => v === prev.solution[i]);
      if (won) {
        soundFx.playVictory();
        recordGameStats('sudoku', Math.max(100, 1000 - prev.elapsed - mistakes * 50), true);
      }
      return { ...prev, values, notes, mistakes, isWon: won };
    });
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key >= '1' && e.key <= '9') inputDigit(Number(e.key));
      if (e.key === 'Backspace' || e.key === 'Delete' || e.key === '0') inputDigit(0);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const giveHint = () => {
    if (state.isWon) return;
    const empties = state.values.map((v, i) => (v !== state.solution[i] ? i : -1)).filter((i) => i >= 0);
    if (empties.length === 0) return;
    const target = selected !== null && state.values[selected] !== state.solution[selected] ? selected : empties[0];
    setSelected(target);
    soundFx.playMatch();
    setState((prev) => {
      const values = [...prev.values];
      values[target] = prev.solution[target];
      const notes = prev.notes.map((n, i) => (i === target ? [] : n));
      const won = values.every((v, i) => v === prev.solution[i]);
      if (won) {
        soundFx.playVictory();
        recordGameStats('sudoku', Math.max(50, 800 - prev.elapsed), true);
      }
      return { ...prev, values, notes, isWon: won };
    });
  };

  const reset = (diff: Difficulty = state.difficulty) => {
    soundFx.playBeep(480, 0.06, 'triangle');
    setSelected(null);
    setState(createSudoku(diff));
  };

  const selR = selected !== null ? Math.floor(selected / 9) : -1;
  const selC = selected !== null ? selected % 9 : -1;
  const selVal = selected !== null ? state.values[selected] : 0;

  const formatTime = (s: number) => `${Math.floor(s / 60).toString().padStart(2, '0')}:${(s % 60).toString().padStart(2, '0')}`;

  return (
    <div className="flex flex-col items-center gap-3 w-full max-w-md mx-auto select-none" dir={ar ? 'rtl' : 'ltr'}>
      <div className="arcade-panel w-full flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl text-xs">
        <div className="flex items-center gap-1.5">
          {(['easy', 'medium', 'hard'] as Difficulty[]).map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => reset(d)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold ${state.difficulty === d ? 'arcade-btn-primary' : 'arcade-btn'}`}
            >
              {d === 'easy' ? (ar ? 'سهل' : 'Easy') : d === 'medium' ? (ar ? 'متوسط' : 'Med') : ar ? 'صعب' : 'Hard'}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-3 font-num text-[11px]">
          <span style={{ color: 'var(--arcade-danger)' }}>{ar ? 'أخطاء:' : 'Err:'} <strong>{state.mistakes}</strong></span>
          <strong>{formatTime(state.elapsed)}</strong>
        </div>
      </div>

      {/* Sculpted 9x9 Sudoku Plate */}
      <div
        className="arcade-mother-board p-2 rounded-2xl w-full max-w-[390px] aspect-square"
        dir="ltr"
      >
        <div
          className="grid grid-cols-9 grid-rows-9 w-full h-full rounded-xl overflow-hidden border-2"
          style={{ borderColor: 'var(--arcade-border-strong)' }}
        >
          {state.values.map((val, i) => {
            const r = Math.floor(i / 9);
            const c = i % 9;
            const isClue = state.puzzle[i] !== 0;
            const isSelected = selected === i;
            const isPeer = selected !== null && (r === selR || c === selC || (Math.floor(r / 3) === Math.floor(selR / 3) && Math.floor(c / 3) === Math.floor(selC / 3)));
            const sameVal = selVal > 0 && val === selVal;
            const isWrong = val > 0 && !isClue && val !== state.solution[i];

            return (
              <button
                key={i}
                type="button"
                onClick={() => setSelected(i)}
                className="relative flex items-center justify-center font-num transition-colors cursor-pointer"
                style={{
                  borderRight: c % 3 === 2 && c < 8 ? '2px solid var(--arcade-border-strong)' : '1px solid var(--arcade-border)',
                  borderBottom: r % 3 === 2 && r < 8 ? '2px solid var(--arcade-border-strong)' : '1px solid var(--arcade-border)',
                  backgroundColor: isSelected
                    ? 'var(--arcade-primary)'
                    : sameVal
                    ? 'color-mix(in srgb, var(--arcade-primary) 26%, var(--arcade-surface-alt))'
                    : isPeer
                    ? 'color-mix(in srgb, var(--arcade-primary) 11%, var(--arcade-surface))'
                    : 'var(--arcade-surface)',
                  color: isSelected
                    ? 'var(--arcade-primary-ink)'
                    : isWrong
                    ? 'var(--arcade-danger)'
                    : isClue
                    ? 'var(--arcade-text)'
                    : 'var(--arcade-primary)',
                }}
              >
                {val > 0 ? (
                  <span className={`text-base sm:text-lg ${isClue ? 'font-extrabold' : 'font-semibold'}`}>{val}</span>
                ) : state.notes[i].length > 0 ? (
                  <div className="grid grid-cols-3 w-full h-full p-0.5 text-[7px] sm:text-[8px] leading-none items-center justify-items-center opacity-75">
                    {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((d) => (
                      <span key={d}>{state.notes[i].includes(d) ? d : ''}</span>
                    ))}
                  </div>
                ) : null}
              </button>
            );
          })}
        </div>
      </div>

      {/* Action Row */}
      <div className="flex items-center justify-center gap-2 w-full">
        <button
          type="button"
          onClick={() => setNoteMode((v) => !v)}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold ${noteMode ? 'arcade-btn-primary' : 'arcade-btn'}`}
        >
          <Pencil className="w-3.5 h-3.5" />
          <span>{ar ? 'ملاحظات' : 'Notes'}</span>
        </button>
        <button type="button" onClick={() => inputDigit(0)} className="arcade-btn flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold">
          <Eraser className="w-3.5 h-3.5" />
          <span>{ar ? 'مسح' : 'Erase'}</span>
        </button>
        <button type="button" onClick={giveHint} className="arcade-btn flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold">
          <Lightbulb className="w-3.5 h-3.5" style={{ color: 'var(--arcade-warn)' }} />
          <span>{ar ? 'تلميح' : 'Hint'}</span>
        </button>
        <button type="button" onClick={() => reset()} className="arcade-btn flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold">
          <RotateCcw className="w-3.5 h-3.5" />
          <span>{ar ? 'جديد' : 'New'}</span>
        </button>
      </div>

      {/* Tactile Number Pad */}
      <div className="grid grid-cols-9 gap-1.5 w-full max-w-[390px]" dir="ltr">
        {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => (
          <button
            key={n}
            type="button"
            onClick={() => inputDigit(n)}
            className="arcade-btn h-11 rounded-xl font-num font-extrabold text-base"
          >
            {n}
          </button>
        ))}
      </div>

      {state.isWon && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <div className="arcade-mother-board rounded-2xl p-6 max-w-sm w-full text-center space-y-4">
            <Trophy className="w-12 h-12 mx-auto" style={{ color: 'var(--arcade-warn)' }} />
            <h3 className="text-xl font-extrabold">{ar ? 'حل متكامل!' : 'Puzzle Solved!'}</h3>
            <p className="text-xs arcade-muted font-num">
              {formatTime(state.elapsed)} · {ar ? `أخطاء: ${state.mistakes}` : `Mistakes: ${state.mistakes}`}
            </p>
            <button type="button" onClick={() => reset()} className="arcade-btn-primary w-full py-2.5 rounded-xl text-sm">
              {ar ? 'لغز جديد' : 'New Puzzle'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
