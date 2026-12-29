import React, { useState, useEffect, useCallback } from 'react';
import { RotateCcw, Monitor, Users, Wifi, Crown } from 'lucide-react';
import { Language } from '../types/arcade';
import { soundFx } from '../utils/audio';
import { saveGameState, loadGameState, recordMatch } from '../utils/storage';
import { btManager } from '../utils/bluetooth';
import { VictoryOverlay } from '../components/VictoryOverlay';
import { Defeat } from '../components/Defeat';
import { useWinReveal } from '../hooks/useWinReveal';
import { COLOURS, Sides, useSides, type Pick } from '../components/Sides';
import { bestMove, type Rules } from '../engine/search';

type CheckerPiece = { player: 1 | 2; king: boolean } | null;
type Mode = 'cpu' | 'local' | 'p2p';
type Level = 'easy' | 'medium' | 'hard';

interface Move {
  fromR: number;
  fromC: number;
  toR: number;
  toC: number;
  capR?: number;
  capC?: number;
}

interface CheckersState {
  board: CheckerPiece[][];
  turn: 1 | 2;
  winner: 1 | 2 | null;
  mode: Mode;
  level: Level;
  first?: 1 | 2;
  cols?: [string, string];
  /** The last step, and how many there were: it is shown on the board. */
  last?: Move & { n: number; slow: boolean; took?: CheckerPiece };
}

const disc = (c: string) => `radial-gradient(circle at 32% 28%, #ffffffb8 0%, #fff0 45%, #0007 100%), ${c}`;

function initialBoard(): CheckerPiece[][] {
  const b: CheckerPiece[][] = Array.from({ length: 8 }, () => Array(8).fill(null));
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      if ((r + c) % 2 === 1) {
        if (r < 3) b[r][c] = { player: 2, king: false };
        if (r > 4) b[r][c] = { player: 1, king: false };
      }
    }
  }
  return b;
}

function getMovesForPiece(board: CheckerPiece[][], r: number, c: number): Move[] {
  const p = board[r][c];
  if (!p) return [];
  const dirs = p.king ? [-1, 1] : p.player === 1 ? [-1] : [1];
  const jumps: Move[] = [];
  const steps: Move[] = [];

  for (const dr of dirs) {
    for (const dc of [-1, 1]) {
      const nr = r + dr;
      const nc = c + dc;
      if (nr < 0 || nr >= 8 || nc < 0 || nc >= 8) continue;
      if (!board[nr][nc]) {
        steps.push({ fromR: r, fromC: c, toR: nr, toC: nc });
      } else if (board[nr][nc]!.player !== p.player) {
        const jr = nr + dr;
        const jc = nc + dc;
        if (jr >= 0 && jr < 8 && jc >= 0 && jc < 8 && !board[jr][jc]) {
          jumps.push({ fromR: r, fromC: c, toR: jr, toC: jc, capR: nr, capC: nc });
        }
      }
    }
  }
  return jumps.length > 0 ? jumps : steps;
}

function getAllLegalMoves(board: CheckerPiece[][], player: 1 | 2): Move[] {
  const all: Move[] = [];
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      if (board[r][c]?.player === player) all.push(...getMovesForPiece(board, r, c));
    }
  }
  const jumps = all.filter((m) => m.capR !== undefined);
  return jumps.length > 0 ? jumps : all;
}

function applyMoveToBoard(board: CheckerPiece[][], m: Move): { next: CheckerPiece[][]; jumpedAgain: boolean } {
  const next = board.map((row) => row.map((cell) => (cell ? { ...cell } : null)));
  const piece = next[m.fromR][m.fromC]!;
  next[m.fromR][m.fromC] = null;
  if (m.capR !== undefined && m.capC !== undefined) next[m.capR][m.capC] = null;
  const promoted = !piece.king && ((piece.player === 1 && m.toR === 0) || (piece.player === 2 && m.toR === 7));
  next[m.toR][m.toC] = { player: piece.player, king: piece.king || promoted };
  const jumpedAgain =
    m.capR !== undefined &&
    !promoted &&
    getMovesForPiece(next, m.toR, m.toC).some((nm) => nm.capR !== undefined);
  return { next, jumpedAgain };
}

function evaluateBoard(board: CheckerPiece[][]): number {
  let score = 0;
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (!p) continue;
      const val = p.king ? 18 : 10 + (p.player === 2 ? r * 0.5 : (7 - r) * 0.5);
      score += p.player === 2 ? val : -val;
    }
  }
  return score;
}

interface Pos {
  board: CheckerPiece[][];
  turn: 1 | 2;
  jump: { r: number; c: number } | null;
}

const RULES: Rules<Pos, Move> = {
  moves: (s) => (s.jump ? getMovesForPiece(s.board, s.jump.r, s.jump.c).filter((m) => m.capR !== undefined) : getAllLegalMoves(s.board, s.turn)),
  play: (s, m) => {
    const { next, jumpedAgain } = applyMoveToBoard(s.board, m);
    return jumpedAgain
      ? { board: next, turn: s.turn, jump: { r: m.toR, c: m.toC } }
      : { board: next, turn: s.turn === 1 ? 2 : 1, jump: null };
  },
  side: (s) => s.turn,
  value: (s) => (s.turn === 2 ? 1 : -1) * evaluateBoard(s.board),
};

interface Props {
  lang: Language;
  onOpenP2P?: () => void;
}

export const CheckersGame: React.FC<Props> = ({ lang, onOpenP2P }) => {
  const ar = lang === 'ar';
  const [state, setState] = useState<CheckersState>(() => {
    const saved = loadGameState<CheckersState>('checkers');
    if (saved && Array.isArray(saved.board) && saved.board.length === 8) return saved;
    return { board: initialBoard(), turn: 1, winner: null, mode: 'cpu', level: 'medium' };
  });
  const now: Pick = { first: state.first || 1, cols: state.cols || ['#f1f5f9', '#27272a'] };
  const sides = useSides('checkers', now, (p) => {
    if (p.first !== now.first) {
      setMustContinueFrom(null);
      setSelected(null);
    }
    setState((s) => ({ ...s, ...p, ...(p.first === (s.first || 1) ? null : { board: initialBoard(), turn: p.first, winner: null, last: undefined }) }));
  });
  const { link } = sides, names = now.cols.map((c) => COLOURS[c]?.[ar ? 0 : 1] || c);
  const [selected, setSelected] = useState<{ r: number; c: number } | null>(null);
  const [mustContinueFrom, setMustContinueFrom] = useState<{ r: number; c: number } | null>(null);

  useEffect(() => {
    saveGameState('checkers', state);
  }, [state]);

  const executeMove = useCallback((m: Move, fromRemote = false) => {
    setState((prev) => {
      if (prev.winner) return prev;
      const { next, jumpedAgain } = applyMoveToBoard(prev.board, m);
      if (m.capR !== undefined) soundFx.playCapture();
      else soundFx.playCardPlace();

      const nextTurn: 1 | 2 = jumpedAgain ? prev.turn : prev.turn === 1 ? 2 : 1;
      const nextLegal = getAllLegalMoves(next, nextTurn);
      const winner: 1 | 2 | null = nextLegal.length === 0 ? prev.turn : null;
      if (winner) {
        // VictoryOverlay plays marching brass fanfare on mount
        recordMatch('checkers', prev.mode, prev.level, winner === (prev.mode === 'p2p' && btManager.status.role === 'guest' ? 2 : 1));
      }

      if (jumpedAgain) setMustContinueFrom({ r: m.toR, c: m.toC });
      else setMustContinueFrom(null);

      if (prev.mode === 'p2p' && !fromRemote) {
        btManager.send({ game: 'checkers', type: 'MOVE', payload: m });
      }
      const slow = fromRemote || (prev.mode === 'cpu' && prev.turn === 2);
      return { ...prev, board: next, turn: nextTurn, winner, last: { ...m, n: (prev.last?.n || 0) + 1, slow, took: m.capR !== undefined ? prev.board[m.capR][m.capC!] : null } };
    });
    setSelected(null);
  }, []);

  // The piece that has to jump again is already in the hand
  useEffect(() => {
    if (mustContinueFrom && !(state.mode === 'cpu' && state.turn === 2)) setSelected(mustContinueFrom);
  }, [mustContinueFrom]);

  // Offline P2P sync
  useEffect(() => {
    return btManager.listen('checkers', (msg) => {
      sides.hear(msg);
      if (msg.type === 'MOVE' && msg.payload) executeMove(msg.payload as Move, true);
      if (msg.type === 'RESET') {
        setMustContinueFrom(null);
        setSelected(null);
        setState((p) => ({ ...p, mode: 'p2p', board: initialBoard(), turn: p.first || 1, winner: null, last: undefined }));
      }
    });
  }, [executeMove]);

  useEffect(() => {
    if (link.connected) setState((p) => (p.mode === 'p2p' ? p : { ...p, mode: 'p2p', board: initialBoard(), turn: p.first || 1, winner: null, last: undefined }));
  }, [link.connected]);

  // Computer move (3 genuine levels)
  useEffect(() => {
    if (state.mode !== 'cpu' || state.turn !== 2 || state.winner || sides.open) return;
    const from = performance.now();
    let t = window.setTimeout(() => {
      const pos: Pos = { board: state.board, turn: 2, jump: mustContinueFrom };
      const chosen =
        state.level === 'easy'
          ? bestMove(pos, RULES, 200, 1, 14)
          : state.level === 'medium'
            ? bestMove(pos, RULES, 300, 3, 2)
            : bestMove(pos, RULES, 500, 40);
      // Always the same calm rhythm, however fast it thought
      if (chosen) t = window.setTimeout(() => executeMove(chosen), Math.max(0, 1050 - (performance.now() - from)));
    }, 350);
    return () => window.clearTimeout(t);
  }, [state, mustContinueFrom, executeMove, sides.open]);

  const legalMoves = mustContinueFrom
    ? getMovesForPiece(state.board, mustContinueFrom.r, mustContinueFrom.c).filter((m) => m.capR !== undefined)
    : getAllLegalMoves(state.board, state.turn);

  const selectedMoves = selected ? legalMoves.filter((m) => m.fromR === selected.r && m.fromC === selected.c) : [];

  const handleSquare = (r: number, c: number) => {
    if (state.winner) return;
    if (state.mode === 'cpu' && state.turn === 2) return;
    if (state.mode === 'p2p' && !(link.connected && state.turn === link.me)) return;

    const matching = selectedMoves.find((m) => m.toR === r && m.toC === c);
    if (matching) {
      executeMove(matching);
      return;
    }

    const piece = state.board[r][c];
    if (piece && piece.player === state.turn) {
      if (mustContinueFrom && (mustContinueFrom.r !== r || mustContinueFrom.c !== c)) return;
      if (legalMoves.some((m) => m.fromR === r && m.fromC === c)) {
        setSelected({ r, c });
        soundFx.playBeep(460, 0.03, 'triangle');
      }
    } else {
      setSelected(null);
    }
  };

  const reset = (nextMode: Mode = state.mode) => {
    setMustContinueFrom(null);
    setSelected(null);
    soundFx.playBeep(500, 0.06, 'triangle');
    setState((p) => ({ ...p, mode: nextMode, board: initialBoard(), turn: p.first || 1, winner: null, last: undefined }));
    if (nextMode === 'p2p') btManager.send({ game: 'checkers', type: 'RESET' });
  };

  const winnerPieces: Array<[number, number]> = [];
  if (state.winner) {
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        if (state.board[r][c]?.player === state.winner) {
          winnerPieces.push([r, c]);
        }
      }
    }
  }
  const winStepMs = winnerPieces.length > 6 ? 180 : 300;
  const iLost = !!state.winner && (state.winner as unknown) !== 'draw' && state.mode !== 'local' && state.winner !== (state.mode === 'p2p' ? link.me : 1);
  const { revealedCount, showModal } = useWinReveal(Boolean(state.winner), winnerPieces.length, {
    stepMs: winStepMs,
    holdMs: 850, sad: iLost,
  });

  return (
    <div className="flex flex-col items-center gap-3 w-full max-w-md mx-auto select-none" dir={ar ? 'rtl' : 'ltr'}>
      <div className="arcade-panel w-full flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl text-xs">
        <div className="flex items-center gap-1.5">
          <button type="button" onClick={() => { reset('cpu'); sides.setOpen(true); }} className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg font-bold ${state.mode === 'cpu' ? 'arcade-btn-primary' : 'arcade-btn'}`}>
            <Monitor className="w-3.5 h-3.5" />
            <span>{ar ? 'كمبيوتر' : 'CPU'}</span>
          </button>
          <button type="button" onClick={() => { reset('local'); sides.setOpen(true); }} className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg font-bold ${state.mode === 'local' ? 'arcade-btn-primary' : 'arcade-btn'}`}>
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
          <Sides ar={ar} sides={sides} now={now} mode={state.mode} button="arcade-btn px-2 py-1.5 rounded-lg text-[11px] font-bold" />
          <button type="button" onClick={() => reset()} className="arcade-btn p-1.5 rounded-lg">
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {state.winner ? (
        <div
          className="px-3.5 py-1 rounded-full text-xs font-black font-num shadow-lg animate-pulse"
          style={{
            backgroundColor: 'var(--arcade-primary)',
            color: 'var(--arcade-primary-ink)',
          }}
        >
          {ar
            ? `الفائز: ${names[state.winner - 1]} · ${Math.min(revealedCount, winnerPieces.length)} / ${winnerPieces.length}`
            : `Winner: ${names[state.winner - 1]} · ${Math.min(revealedCount, winnerPieces.length)} / ${winnerPieces.length}`}
        </div>
      ) : (
        <div className="text-xs font-bold arcade-accent">
          {state.mode === 'p2p'
            ? !link.connected
              ? ar ? 'اربط الجهازين أول' : 'Link the two phones first'
              : state.turn === link.me
                ? ar ? 'دورك' : 'Your turn'
                : ar ? 'دور صاحبك...' : 'Friend is playing...'
            : state.turn === 1
            ? state.mode === 'cpu' ? (ar ? 'دورك' : 'Your turn') : ar ? `دور ${names[0]}` : `${names[0]} plays`
            : state.mode === 'cpu' ? (ar ? 'الكمبيوتر يفكّر...' : 'Computer Turn...') : ar ? `دور ${names[1]}` : `${names[1]} plays`}
        </div>
      )}

      {/* Sculpted 3D Checkers Board synced to theme chess variables */}
      <div
        className="arcade-mother-board p-2 rounded-2xl w-full max-w-[380px] aspect-square"
        dir="ltr"
      >
        <div
          className="grid grid-cols-8 grid-rows-8 w-full h-full rounded-xl overflow-hidden shadow-inner"
          style={state.mode === 'p2p' && link.connected && link.me === 2 ? { transform: 'rotate(180deg)' } : undefined}
        >
          {state.board.flatMap((row, r) =>
            row.map((piece, c) => {
              const isDark = (r + c) % 2 === 1;
              const isSel = selected?.r === r && selected?.c === c;
              const isTarget = selectedMoves.some((m) => m.toR === r && m.toC === c);
              const winIdx = state.winner
                ? winnerPieces.findIndex(([wr, wc]) => wr === r && wc === c)
                : -1;
              const isWinRevealed = winIdx >= 0 && winIdx < revealedCount;
              const isDimmed = Boolean(state.winner && piece && !isWinRevealed);
              const l = state.last, came = !!l && l.toR === r && l.toC === c, left = !!l && l.fromR === r && l.fromC === c, ate = !!l?.took && l.capR === r && l.capC === c && !piece;
              const ms = { '--ms': l?.slow ? '.75s' : '.22s' } as React.CSSProperties;
              return (
                <button
                  key={`${r}-${c}`}
                  type="button"
                  onClick={() => handleSquare(r, c)}
                  className={`relative flex items-center justify-center cursor-pointer ${came ? 'z-10' : ''}`}
                  data-last={came || left || undefined}
                  style={{
                    backgroundColor: isDark ? 'var(--chess-dark)' : 'var(--chess-light)',
                    boxShadow: isSel
                      ? 'inset 0 0 0 3px var(--arcade-primary)'
                      : isWinRevealed
                        ? 'inset 0 0 0 3px #facc15'
                        : came || left
                          ? 'inset 0 0 0 3px #facc15cc, inset 0 0 0 40px #facc1540'
                          : undefined,
                  }}
                >
                  {isTarget && (
                    <span
                      className="w-3.5 h-3.5 rounded-full"
                      style={{ backgroundColor: 'var(--arcade-primary)', boxShadow: '0 0 8px var(--arcade-primary)' }}
                    />
                  )}
                  {ate && <span key={`x${l.n}`} className="pp-gone absolute w-[78%] h-[78%] rounded-full" style={{ ...ms, background: disc(now.cols[l.took!.player - 1]) }} />}
                  {piece && (
                    <span
                      key={came ? l.n : 0}
                      className={`relative w-[78%] h-[78%] rounded-full flex items-center justify-center transition-all duration-200 ${came ? 'pp-slide' : ''}`}
                      style={{
                        ...(came ? { ...ms, '--dx': `${((l.fromC - c) / 0.78) * 100}%`, '--dy': `${((l.fromR - r) / 0.78) * 100}%` } as React.CSSProperties : null),
                        transform: isWinRevealed
                          ? 'scale(1.12) translateY(-2px)'
                          : isSel
                            ? 'scale(1.08) translateY(-2px)'
                            : undefined,
                        opacity: isDimmed ? 0.38 : 1,
                        background: disc(now.cols[piece.player - 1]),
                        boxShadow: isWinRevealed
                          ? '0 0 0 3px #ffffff, 0 0 14px 3px rgba(250,204,21,0.95), 0 5px 8px rgba(0,0,0,0.45)'
                          : '0 4px 6px rgba(0,0,0,0.45), inset 0 1px 1px rgba(255,255,255,0.4)',
                        border: `2px solid ${
                          isWinRevealed
                            ? '#facc15'
                            : '#0007'
                        }`,
                      }}
                    >
                      {piece.king && <Crown className="w-4 h-4 text-amber-400 drop-shadow" />}
                      {isWinRevealed && (
                        <span
                          className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-white text-slate-950 text-[10px] font-black font-num flex items-center justify-center shadow"
                          style={{ border: '1.5px solid #ca8a04' }}
                        >
                          {winIdx + 1}
                        </span>
                      )}
                    </span>
                  )}
                </button>
              );
            })
          )}
        </div>
      </div>

      {showModal && state.winner && (state.mode === 'local' || state.winner === (state.mode === 'p2p' ? link.me : 1)) && (
        <VictoryOverlay
          gameId="checkers"
          headline={state.mode !== 'local' ? (ar ? 'فزت! ★' : 'YOU WIN! ★') : ar ? `فاز ${names[state.winner - 1]}! ★` : `${names[state.winner - 1]} WINS! ★`}
          onReplay={() => reset()}
          replayLabel={ar ? 'مباراة جديدة' : 'Play Again'}
        />
      )}
      {showModal && iLost && <Defeat gameId="checkers" headline={state.mode === 'p2p' ? (ar ? 'فاز صاحبك' : 'Your friend wins') : ar ? 'فاز الكمبيوتر' : 'Computer wins'} onReplay={() => reset()} replayLabel={ar ? 'مباراة جديدة' : 'Play again'} />}
    </div>
  );
};
