import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { RotateCcw, Monitor, Users, Wifi, Trophy, Grid3X3 } from 'lucide-react';
import { Language } from '../types/arcade';
import { soundFx } from '../utils/audio';
import { saveGameState, loadGameState, recordMatch } from '../utils/storage';
import { btManager } from '../utils/bluetooth';
import { useResult } from '../hooks/useResult';
import { VictoryOverlay } from '../components/VictoryOverlay';
import { Defeat } from '../components/Defeat';
import { useWinReveal } from '../hooks/useWinReveal';
import { Sides, useSides, type Pick } from '../components/Sides';

type Mark = '' | 'X' | 'O';
type Mode = 'cpu' | 'local' | 'p2p';
type Level = 'easy' | 'medium' | 'hard';
type BoardSize = 3 | 4 | 5 | 6;

const SIZE_OPTIONS: { size: BoardSize; need: number }[] = [
  { size: 3, need: 3 },
  { size: 4, need: 4 },
  { size: 5, need: 4 },
  { size: 6, need: 4 },
];

function getWinNeed(size: BoardSize): number {
  return size === 3 ? 3 : 4;
}

interface XOState {
  size: BoardSize;
  board: Mark[];
  turn: 'X' | 'O';
  winner: 'X' | 'O' | 'draw' | null;
  winLine: number[];
  mode: Mode;
  level: Level;
  scores: { X: number; O: number; draw: number };
  /** Two players: nobody plays until they say who starts this round. */
  ask?: boolean;
  first?: 1 | 2;
  cols?: [string, string];
}
/** X or O, whoever the player chose to begin against the computer. */
const opener = (s: XOState): 'X' | 'O' => (s.mode === 'cpu' && s.first === 2 ? 'O' : 'X');

function makeEmpty(size: BoardSize): Mark[] {
  return Array(size * size).fill('') as Mark[];
}

function checkWinner(board: Mark[], size: BoardSize, need: number): { winner: 'X' | 'O'; line: number[] } | null {
  const dirs = [
    [0, 1],
    [1, 0],
    [1, 1],
    [1, -1],
  ];
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const m = board[r * size + c];
      if (!m) continue;
      for (const [dr, dc] of dirs) {
        const line: number[] = [r * size + c];
        let ok = true;
        for (let k = 1; k < need; k++) {
          const nr = r + dr * k;
          const nc = c + dc * k;
          if (nr < 0 || nr >= size || nc < 0 || nc >= size || board[nr * size + nc] !== m) {
            ok = false;
            break;
          }
          line.push(nr * size + nc);
        }
        if (ok) return { winner: m, line };
      }
    }
  }
  return null;
}

function minimax3(
  board: Mark[],
  isMax: boolean,
  depth: number,
  alpha: number,
  beta: number
): number {
  const w = checkWinner(board, 3, 3);
  if (w) return w.winner === 'O' ? 100 - depth : depth - 100;
  if (board.every(Boolean)) return 0;

  if (isMax) {
    let best = -Infinity;
    for (let i = 0; i < 9; i++) {
      if (board[i]) continue;
      board[i] = 'O';
      const val = minimax3(board, false, depth + 1, alpha, beta);
      board[i] = '';
      if (val > best) best = val;
      if (val > alpha) alpha = val;
      if (beta <= alpha) break;
    }
    return best;
  } else {
    let best = Infinity;
    for (let i = 0; i < 9; i++) {
      if (board[i]) continue;
      board[i] = 'X';
      const val = minimax3(board, true, depth + 1, alpha, beta);
      board[i] = '';
      if (val < best) best = val;
      if (val < beta) beta = val;
      if (beta <= alpha) break;
    }
    return best;
  }
}

function scoreLineWindow(cells: Mark[], me: 'X' | 'O'): number {
  const opp: Mark = me === 'X' ? 'O' : 'X';
  let myCount = 0;
  let oppCount = 0;
  for (let i = 0; i < cells.length; i++) {
    if (cells[i] === me) myCount++;
    else if (cells[i] === opp) oppCount++;
  }
  if (myCount > 0 && oppCount > 0) return 0;
  if (myCount === cells.length) return 100000;
  if (oppCount === cells.length) return -100000;
  if (myCount > 0) {
    if (myCount === cells.length - 1) return 1200;
    if (myCount === cells.length - 2) return 140;
    return 15;
  }
  if (oppCount > 0) {
    if (oppCount === cells.length - 1) return -1800;
    if (oppCount === cells.length - 2) return -180;
    return -16;
  }
  return 0;
}

function evaluateBoard(board: Mark[], size: BoardSize, need: number, me: 'X' | 'O'): number {
  let score = 0;
  const center = (size - 1) / 2;
  const dirs = [
    [0, 1],
    [1, 0],
    [1, 1],
    [1, -1],
  ];

  // Center proximity bonus
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const m = board[r * size + c];
      if (!m) continue;
      const dist = Math.abs(r - center) + Math.abs(c - center);
      const bonus = Math.max(0, size - dist) * 2;
      score += m === me ? bonus : -bonus;
    }
  }

  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      for (const [dr, dc] of dirs) {
        const er = r + dr * (need - 1);
        const ec = c + dc * (need - 1);
        if (er < 0 || er >= size || ec < 0 || ec >= size) continue;
        const win: Mark[] = [];
        for (let k = 0; k < need; k++) {
          win.push(board[(r + dr * k) * size + (c + dc * k)]);
        }
        score += scoreLineWindow(win, me);
      }
    }
  }
  return score;
}

function getCandidateMoves(board: Mark[], size: BoardSize): number[] {
  const empty: number[] = [];
  let hasAny = false;
  for (let i = 0; i < board.length; i++) {
    if (board[i]) hasAny = true;
    else empty.push(i);
  }
  if (!hasAny || size <= 4) return empty;

  // On 5×5 / 6×6, prioritize cells within radius 2 of existing marks for speed & smart play
  const nearby: number[] = [];
  for (const idx of empty) {
    const r = Math.floor(idx / size);
    const c = idx % size;
    let close = false;
    for (let dr = -2; dr <= 2 && !close; dr++) {
      for (let dc = -2; dc <= 2 && !close; dc++) {
        const nr = r + dr;
        const nc = c + dc;
        if (nr >= 0 && nr < size && nc >= 0 && nc < size && board[nr * size + nc]) {
          close = true;
        }
      }
    }
    if (close) nearby.push(idx);
  }
  return nearby.length > 0 ? nearby : empty;
}

function countImmediateWins(board: Mark[], size: BoardSize, need: number, player: 'X' | 'O', candidates: number[]): number {
  let wins = 0;
  for (const idx of candidates) {
    board[idx] = player;
    if (checkWinner(board, size, need)) wins++;
    board[idx] = '';
    if (wins >= 2) return wins;
  }
  return wins;
}

function pickCpuMove(board: Mark[], size: BoardSize, level: Level): number {
  const need = getWinNeed(size);
  const empty: number[] = [];
  for (let i = 0; i < board.length; i++) if (!board[i]) empty.push(i);
  if (empty.length === 0) return -1;

  // Easy: mostly playful random, occasionally notices winning move
  if (level === 'easy') {
    if (Math.random() < 0.25) {
      for (const idx of empty) {
        board[idx] = 'O';
        const win = checkWinner(board, size, need);
        board[idx] = '';
        if (win) return idx;
      }
    }
    return empty[Math.floor(Math.random() * empty.length)];
  }

  // Always check immediate win first
  for (const idx of empty) {
    board[idx] = 'O';
    const win = checkWinner(board, size, need);
    board[idx] = '';
    if (win) return idx;
  }

  // Block player's immediate win (Medium sometimes misses 15% of blocks so it feels fair)
  if (level === 'hard' || Math.random() < 0.85) {
    for (const idx of empty) {
      board[idx] = 'X';
      const threat = checkWinner(board, size, need);
      board[idx] = '';
      if (threat) return idx;
    }
  }

  // Unbeatable Minimax on 3x3 Hard
  if (size === 3 && level === 'hard') {
    let bestScore = -Infinity;
    let bestMoves: number[] = [];
    for (const idx of empty) {
      board[idx] = 'O';
      const sc = minimax3(board, false, 0, -Infinity, Infinity);
      board[idx] = '';
      if (sc > bestScore) {
        bestScore = sc;
        bestMoves = [idx];
      } else if (sc === bestScore) {
        bestMoves.push(idx);
      }
    }
    return bestMoves[Math.floor(Math.random() * bestMoves.length)];
  }

  const candidates = getCandidateMoves(board, size);

  // Hard on larger boards: look for double-threat forks & block opponent forks, plus 1-ply lookahead
  if (level === 'hard') {
    for (const idx of candidates) {
      board[idx] = 'O';
      const forks = countImmediateWins(board, size, need, 'O', candidates.filter((c) => c !== idx));
      board[idx] = '';
      if (forks >= 2) return idx;
    }
    for (const idx of candidates) {
      board[idx] = 'X';
      const oppForks = countImmediateWins(board, size, need, 'X', candidates.filter((c) => c !== idx));
      board[idx] = '';
      if (oppForks >= 2) return idx;
    }

    // Rank top candidates heuristically then do 1-ply opponent reply minimization (effective depth-2)
    const ranked = candidates
      .map((idx) => {
        board[idx] = 'O';
        const s = evaluateBoard(board, size, need, 'O');
        board[idx] = '';
        return { idx, s };
      })
      .sort((a, b) => b.s - a.s)
      .slice(0, 12);

    let bestMove = ranked[0].idx;
    let bestVal = -Infinity;
    for (const { idx } of ranked) {
      board[idx] = 'O';
      const replies = getCandidateMoves(board, size)
        .map((ri) => {
          board[ri] = 'X';
          const rs = evaluateBoard(board, size, need, 'O');
          board[ri] = '';
          return rs;
        });
      const worstReply = replies.length ? Math.min(...replies) : evaluateBoard(board, size, need, 'O');
      board[idx] = '';
      const jitter = (Math.random() - 0.5) * 4;
      if (worstReply + jitter > bestVal) {
        bestVal = worstReply + jitter;
        bestMove = idx;
      }
    }
    return bestMove;
  }

  // Medium: heuristic single-ply evaluation with human-like slight variance
  let bestMove = candidates[0];
  let bestVal = -Infinity;
  for (const idx of candidates) {
    board[idx] = 'O';
    const val = evaluateBoard(board, size, need, 'O') + (Math.random() - 0.5) * 35;
    board[idx] = '';
    if (val > bestVal) {
      bestVal = val;
      bestMove = idx;
    }
  }
  return bestMove;
}

interface TicTacToeGameProps {
  lang: Language;
  onOpenP2P?: () => void;
}

export const TicTacToeGame: React.FC<TicTacToeGameProps> = ({ lang, onOpenP2P }) => {
  const ar = lang === 'ar';

  const [state, setState] = useState<XOState>(() => {
    const saved = loadGameState<XOState>('xo');
    if (
      saved &&
      [3, 4, 5, 6].includes(saved.size) &&
      Array.isArray(saved.board) &&
      saved.board.length === saved.size * saved.size
    ) {
      return saved;
    }
    return {
      size: 3,
      board: makeEmpty(3),
      turn: 'X',
      winner: null,
      winLine: [],
      mode: 'cpu',
      level: 'medium',
      scores: { X: 0, O: 0, draw: 0 },
    };
  });

  const need = useMemo(() => getWinNeed(state.size), [state.size]);
  const now: Pick = { first: state.first || 1, cols: state.cols || ['var(--arcade-primary)', 'var(--arcade-cool)'] }, [inkX, inkO] = now.cols;
  const sides = useSides('xo', now, (p) =>
    setState((s) => ({
      ...s, cols: p.cols,
      ...(s.mode !== 'cpu' || p.first === (s.first || 1) ? null : { first: p.first, board: makeEmpty(s.size), turn: p.first === 2 ? 'O' : 'X', winner: null, winLine: [] }),
    })));
  const { link } = sides;
  const askRef = useRef(false);
  askRef.current = Boolean(state.ask);
  const myP2PMark: 'X' | 'O' = btManager.status.role === 'guest' ? 'O' : 'X';
  const iLost = !!state.winner && state.winner !== 'draw' && (state.mode === 'cpu' ? state.winner === 'O' : state.mode === 'p2p' && link.connected && state.winner !== myP2PMark);
  const { revealedCount, showModal } = useWinReveal(
    Boolean(state.winner),
    state.winLine.length,
    { stepMs: 360, holdMs: 800, sad: iLost }
  );

  useEffect(() => {
    saveGameState('xo', state);
  }, [state]);

  useResult(state.winner === 'draw' ? null : state.winner, () =>
    recordMatch('xo', state.mode === 'p2p' && !btManager.status.connected ? 'local' : state.mode, state.level, state.winner === (state.mode === 'p2p' ? myP2PMark : 'X'))
  );

  const applyMove = useCallback((idx: number, expectedTurn?: 'X' | 'O', isRemote = false) => {
    setState((prev) => {
      if (prev.winner || prev.board[idx]) return prev;
      if (expectedTurn && prev.turn !== expectedTurn) return prev;
      const nb = [...prev.board];
      nb[idx] = prev.turn;
      const nNeed = getWinNeed(prev.size);
      const res = checkWinner(nb, prev.size, nNeed);

      if (!isRemote && prev.mode === 'p2p' && btManager.status.connected) {
        btManager.send({ game: 'xo', type: 'move', payload: { idx, m: prev.turn } });
      }

      if (res) {
        const nextScores = { ...prev.scores, [res.winner]: prev.scores[res.winner] + 1 };
        return {
          ...prev,
          board: nb,
          winner: res.winner,
          winLine: res.line,
          scores: nextScores,
        };
      }

      if (nb.every(Boolean)) {
        soundFx.playDrop();
        return {
          ...prev,
          board: nb,
          winner: 'draw',
          winLine: [],
          scores: { ...prev.scores, draw: prev.scores.draw + 1 },
        };
      }

      soundFx.playBeep(prev.turn === 'X' ? 540 : 390, 0.045, 'triangle');
      return {
        ...prev,
        board: nb,
        turn: prev.turn === 'X' ? 'O' : 'X',
      };
    });
  }, []);

  const resetRound = useCallback((newSize?: BoardSize, keepScores = true, isRemote = false) => {
    soundFx.playBeep(480, 0.05, 'triangle');
    setState((prev) => {
      const targetSize = newSize ?? prev.size;
      if (!isRemote && prev.mode === 'p2p' && btManager.status.connected) {
        btManager.send({ game: 'xo', type: 'reset', payload: { size: targetSize } });
      }
      return {
        ...prev,
        size: targetSize,
        board: makeEmpty(targetSize),
        turn: opener(prev),
        ask: prev.mode !== 'cpu',
        winner: null,
        winLine: [],
        scores: keepScores ? prev.scores : { X: 0, O: 0, draw: 0 },
      };
    });
  }, []);

  const startWith = useCallback((m: 'X' | 'O', isRemote = false) => {
    soundFx.playMatch();
    setState((prev) => {
      if (!isRemote && prev.mode === 'p2p' && btManager.status.connected) btManager.send({ game: 'xo', type: 'first', payload: { m } });
      return { ...prev, turn: m, ask: false, board: makeEmpty(prev.size), winner: null, winLine: [] };
    });
  }, []);

  // Two linked phones always play each other, whichever of them opened the game
  useEffect(() => {
    if (link.connected) setState((s) => (s.mode === 'p2p' ? s : { ...s, mode: 'p2p', board: makeEmpty(s.size), turn: 'X', ask: true, winner: null, winLine: [] }));
  }, [link.connected]);

  // CPU turn
  useEffect(() => {
    if (state.mode !== 'cpu' || state.winner || state.turn !== 'O' || sides.open) return;
    const t = window.setTimeout(() => {
      const move = pickCpuMove([...state.board], state.size, state.level);
      if (move >= 0) applyMove(move, 'O');
    }, state.size >= 5 ? 240 : 320);
    return () => window.clearTimeout(t);
  }, [state.mode, state.winner, state.turn, state.board, state.size, state.level, applyMove, sides.open]);

  // P2P offline link listener
  useEffect(() => {
    return btManager.listen('xo', (msg) => {
      sides.hear(msg);
      const data = (msg.payload || {}) as { idx?: number; size?: BoardSize; m?: 'X' | 'O' };
      if (msg.type === 'move' && typeof data.idx === 'number') {
        applyMove(data.idx, data.m, true);
      } else if (msg.type === 'first' && data.m) {
        // Both pressed at once: the phone that made the link has the last word
        if (askRef.current || btManager.status.role === 'guest') startWith(data.m, true);
      } else if (msg.type === 'reset') {
        resetRound(data.size, true, true);
      }
    });
  }, [applyMove, resetRound, startWith]);

  const handleCellClick = (idx: number) => {
    if (state.winner || state.board[idx] || state.ask) return;
    if (state.mode === 'cpu' && state.turn !== 'X') return;
    if (state.mode === 'p2p' && btManager.status.connected && state.turn !== myP2PMark) return;
    applyMove(idx, state.turn);
  };

  const levelLabels: Record<Level, { en: string; ar: string }> = {
    easy: { en: 'Easy', ar: 'سهل' },
    medium: { en: 'Medium', ar: 'متوسط' },
    hard: { en: 'Hard', ar: 'صعب' },
  };

  const showCelebration = state.winner !== 'draw' && !iLost;

  return (
    <div className="w-full max-w-lg mx-auto flex flex-col items-center gap-3 sm:gap-4 select-none" dir={ar ? 'rtl' : 'ltr'}>
      {/* Mode selector */}
      <div className="flex flex-wrap items-center justify-center gap-1.5 w-full">
        <button
          type="button"
          onClick={() => { setState((s) => ({ ...s, mode: 'cpu', board: makeEmpty(s.size), turn: s.first === 2 ? 'O' : 'X', ask: false, winner: null, winLine: [] })); sides.setOpen(true); }}
          className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 ${state.mode === 'cpu' ? 'arcade-btn-primary' : 'arcade-btn'}`}
        >
          <Monitor className="w-3.5 h-3.5" />
          <span>{ar ? 'ضد الكمبيوتر' : 'vs Computer'}</span>
        </button>
        <button
          type="button"
          onClick={() => setState((s) => ({ ...s, mode: 'local', board: makeEmpty(s.size), turn: 'X', ask: true, winner: null, winLine: [] }))}
          className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 ${state.mode === 'local' ? 'arcade-btn-primary' : 'arcade-btn'}`}
        >
          <Users className="w-3.5 h-3.5" />
          <span>{ar ? 'لاعبان' : '2P Local'}</span>
        </button>
        <button
          type="button"
          onClick={() => {
            setState((s) => ({ ...s, mode: 'p2p', board: makeEmpty(s.size), turn: 'X', ask: true, winner: null, winLine: [] }));
            if (!btManager.status.connected) onOpenP2P?.();
          }}
          className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 ${state.mode === 'p2p' ? 'arcade-btn-primary' : 'arcade-btn'}`}
        >
          <Wifi className="w-3.5 h-3.5" />
          <span>{ar ? 'واي فاي' : '2P Link'}</span>
        </button>
      </div>

      {/* Board size selector + Difficulty selector */}
      <div className="flex flex-wrap items-center justify-center gap-2 w-full">
        <div className="arcade-well flex items-center gap-1 p-1 rounded-xl" dir="ltr">
          <Grid3X3 className="w-3.5 h-3.5 arcade-muted mx-1.5" />
          {SIZE_OPTIONS.map((opt) => {
            const active = state.size === opt.size;
            return (
              <button
                key={opt.size}
                type="button"
                onClick={() => resetRound(opt.size, true)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-black font-num transition-all cursor-pointer ${
                  active ? 'arcade-btn-primary' : 'opacity-75 hover:opacity-100'
                }`}
                title={`${opt.size}×${opt.size} (${opt.need} in a row)`}
              >
                {opt.size}×{opt.size}
              </button>
            );
          })}
        </div>

        {state.mode === 'cpu' && (
          <div className="arcade-well flex items-center gap-1 p-1 rounded-xl">
            {(['easy', 'medium', 'hard'] as Level[]).map((lvl) => {
              const active = state.level === lvl;
              return (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => {
                    soundFx.playBeep(lvl === 'hard' ? 660 : lvl === 'medium' ? 540 : 440, 0.04, 'triangle');
                    setState((s) => ({ ...s, level: lvl }));
                  }}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                    active ? 'arcade-btn-primary' : 'opacity-75 hover:opacity-100'
                  }`}
                >
                  {ar ? levelLabels[lvl].ar : levelLabels[lvl].en}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Compact telemetry & scoreboard */}
      <div className="w-full flex items-center justify-between gap-2 px-1">
        <div className="flex items-center gap-2 text-xs font-num">
          <span
            className="arcade-well px-2.5 py-1 rounded-xl font-black flex items-center gap-1.5"
            style={{
              color: inkX,
              borderColor: !state.winner && state.turn === 'X' ? inkX : undefined,
            }}
          >
            <span>✕</span>
            <span>{state.scores.X}</span>
          </span>
          <span className="arcade-well px-2 py-1 rounded-xl arcade-muted font-bold">
            = {state.scores.draw}
          </span>
          <span
            className="arcade-well px-2.5 py-1 rounded-xl font-black flex items-center gap-1.5"
            style={{
              color: inkO,
              borderColor: !state.winner && state.turn === 'O' ? inkO : undefined,
            }}
          >
            <span>◯</span>
            <span>{state.scores.O}</span>
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <span
            className="arcade-well px-2.5 py-1 rounded-xl text-[11px] font-black font-num flex items-center gap-1"
            style={{ color: 'var(--arcade-warn)' }}
            title={ar ? `وصل ${need} متتالية للفوز` : `Connect ${need} in a row to win`}
          >
            <Trophy className="w-3 h-3" />
            <span>{need}</span>
          </span>
          <Sides ar={ar} sides={sides} now={now} mode={state.mode} button="arcade-btn px-2.5 py-1.5 rounded-xl text-[11px] font-bold" plain={state.mode !== 'cpu'} />
          <button
            type="button"
            onClick={() => resetRound(state.size, true)}
            className="arcade-btn p-1.5 rounded-xl"
            aria-label={ar ? 'جولة جديدة' : 'New round'}
            title={ar ? 'جولة جديدة' : 'New round'}
          >
            <RotateCcw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Turn / Live win-counting / Outcome badge */}
      <div className="text-sm font-extrabold tracking-wide min-h-[28px] flex items-center gap-2">
        {state.winner && state.winLine.length > 0 && !showModal ? (
          <span
            className="px-3 py-1 rounded-full font-num text-xs flex items-center gap-2 shadow-lg"
            style={{
              backgroundColor: 'var(--arcade-surface-alt)',
              border: '1.5px solid var(--arcade-primary)',
              color: 'var(--arcade-primary)',
            }}
          >
            <span>{state.winner === 'X' ? '✕' : '◯'}</span>
            <span>
              {Math.min(revealedCount, state.winLine.length)} / {state.winLine.length}
            </span>
          </span>
        ) : state.winner === 'draw' ? (
          <span style={{ color: 'var(--arcade-warn)' }}>{ar ? 'تعادل!' : 'Draw!'}</span>
        ) : state.winner === 'O' && state.mode === 'cpu' ? (
          <span style={{ color: 'var(--arcade-danger)' }}>
            {ar ? 'فاز الكمبيوتر — جرب مرة أخرى!' : 'Computer wins — try again!'}
          </span>
        ) : state.winner ? (
          <span style={{ color: 'var(--arcade-primary)' }}>
            {ar ? `فاز ${state.winner}!` : `${state.winner} wins!`}
          </span>
        ) : (
          <span className="flex items-center gap-1.5">
            <span className="arcade-muted">{ar ? 'الدور:' : 'Turn:'}</span>
            <span
              className="font-black text-base"
              style={{ color: state.turn === 'X' ? inkX : inkO }}
            >
              {state.turn === 'X' ? '✕' : '◯'}
            </span>
            {state.mode === 'cpu' && state.turn === 'O' && (
              <span className="text-xs arcade-muted">{ar ? '(الكمبيوتر...)' : '(CPU...)'}</span>
            )}
          </span>
        )}
      </div>

      {/* Sculpted 3D XO Grid — strictly locked equal squares on all sizes */}
      <div className="relative w-full max-w-[380px]">
      {state.ask && !state.winner && (
        <div className="absolute inset-0 z-10 rounded-3xl flex flex-col items-center justify-center gap-5 bg-black/70 text-white" dir={ar ? 'rtl' : 'ltr'}>
          <h3 className="text-2xl font-extrabold">{ar ? 'مين بيبلّش؟' : 'Who starts?'}</h3>
          <div className="flex gap-4" dir="ltr">
            {(['X', 'O'] as const).map((m) => (
              <button
                key={m}
                type="button"
                data-first={m}
                onClick={() => startWith(m)}
                className="arcade-btn w-28 h-28 rounded-3xl flex flex-col items-center justify-center font-extrabold"
                style={{ color: m === 'X' ? inkX : inkO }}
              >
                <span className="text-5xl leading-none">{m === 'X' ? '✕' : '◯'}</span>
                {state.mode === 'p2p' && link.connected && <span className="text-xs mt-2">{m === myP2PMark ? (ar ? 'أنا' : 'Me') : ar ? 'صاحبي' : 'My friend'}</span>}
              </button>
            ))}
          </div>
        </div>
      )}
      <div
        className="w-full aspect-square arcade-well rounded-3xl p-2.5 sm:p-3 grid"
        dir="ltr"
        style={{
          gridTemplateColumns: `repeat(${state.size}, minmax(0, 1fr))`,
          gridTemplateRows: `repeat(${state.size}, minmax(0, 1fr))`,
          gap: state.size >= 5 ? '6px' : '9px',
        }}
      >
        {state.board.map((val, idx) => {
          const winOrder = state.winLine.indexOf(idx);
          const isWin = winOrder >= 0 && winOrder < revealedCount;
          const dimNonWin = Boolean(state.winner && state.winLine.length > 0 && !isWin && val);
          const isX = val === 'X';
          return (
            <button
              key={idx}
              type="button"
              onClick={() => handleCellClick(idx)}
              disabled={Boolean(state.winner || val)}
              aria-label={`Cell ${idx + 1} ${val || 'empty'}`}
              className={`relative w-full h-full min-w-0 min-h-0 aspect-square overflow-hidden leading-none p-0 flex items-center justify-center transition-all duration-200 ${
                state.size >= 5 ? 'rounded-xl' : 'rounded-2xl'
              } ${
                !val && !state.winner ? 'cursor-pointer hover:scale-[1.03] active:scale-95' : 'cursor-default'
              }`}
              style={{
                background: isWin
                  ? `linear-gradient(145deg, color-mix(in srgb, ${isX ? inkX : inkO} 38%, var(--arcade-surface-alt)), var(--arcade-surface))`
                  : 'linear-gradient(160deg, var(--arcade-surface-alt) 0%, var(--arcade-surface) 100%)',
                border: isWin
                  ? `2.5px solid ${isX ? inkX : inkO}`
                  : '1px solid var(--arcade-border)',
                boxShadow: isWin
                  ? `0 0 24px ${isX ? inkX : inkO}, inset 0 1px 0 rgba(255,255,255,0.28)`
                  : 'var(--shadow-soft)',
                color: isX ? inkX : inkO,
                transform: isWin ? 'scale(1.06)' : undefined,
                opacity: dimNonWin ? 0.35 : 1,
              }}
            >
              {val === 'X' && (
                <svg viewBox="0 0 24 24" className="w-[56%] h-[56%] pointer-events-none" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round">
                  <line x1="5.5" y1="5.5" x2="18.5" y2="18.5" />
                  <line x1="18.5" y1="5.5" x2="5.5" y2="18.5" />
                </svg>
              )}
              {val === 'O' && (
                <svg viewBox="0 0 24 24" className="w-[56%] h-[56%] pointer-events-none" fill="none" stroke="currentColor" strokeWidth="3">
                  <circle cx="12" cy="12" r="7" />
                </svg>
              )}
              {isWin && (
                <span
                  className="absolute top-1 end-1 w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-black font-num shadow-lg"
                  style={{
                    backgroundColor: '#ffffff',
                    color: '#0f172a',
                    animation: 'victory-pop 0.28s cubic-bezier(0.34, 1.56, 0.64, 1)',
                  }}
                >
                  {winOrder + 1}
                </span>
              )}
            </button>
          );
        })}
      </div>
      </div>

      {/* Quick replay button after CPU win or draw */}
      {showModal && iLost && <Defeat gameId="xo" headline={state.mode === 'cpu' ? (ar ? 'فاز الكمبيوتر' : 'Computer wins') : ar ? 'فاز صاحبك' : 'Your friend wins'} score={`${state.scores.X} – ${state.scores.O}`} onReplay={() => resetRound(state.size, true)} replayLabel={ar ? 'جولة جديدة' : 'Play again'} />}
      {showModal && state.winner === 'draw' && (
        <button
          type="button"
          onClick={() => resetRound(state.size, true)}
          className="arcade-btn-primary px-6 py-2.5 rounded-2xl flex items-center gap-2 text-sm font-black active:scale-95 transition-transform"
        >
          <RotateCcw className="w-4 h-4" />
          <span>{ar ? 'العب مرة أخرى' : 'Play Again'}</span>
        </button>
      )}

      {/* Joyful Victory Finale */}
      {showModal && showCelebration && state.winner && (
        <VictoryOverlay
          gameId="xo"
          headline={state.winner === 'X' ? '✕ ★' : '◯ ★'}
          score={`${state.scores.X} – ${state.scores.O}`}
          subline={`${state.size}×${state.size} · ${ar ? `${need} متتالية` : `${need} in a row`}`}
          replayLabel={ar ? 'جولة جديدة' : 'Play Again'}
          onReplay={() => resetRound(state.size, true)}
        />
      )}
    </div>
  );
};
