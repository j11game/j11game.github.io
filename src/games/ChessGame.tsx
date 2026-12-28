import React, { useState, useEffect, useCallback, useRef } from 'react';
import { soundFx } from '../utils/audio';
import { saveGameState, loadGameState, recordGameStats } from '../utils/storage';
import { btManager, P2PStatus } from '../utils/bluetooth';
import { VictoryOverlay } from '../components/VictoryOverlay';
import { useWinReveal } from '../hooks/useWinReveal';
import { Play, Users, Monitor, Trophy, Palette, Link2 } from 'lucide-react';
import { Language } from '../types/arcade';

export type PieceColor = 'w' | 'b';
export type PieceType = 'p' | 'n' | 'b' | 'r' | 'q' | 'k';
export type ChessMode = 'computer' | 'local' | 'p2p';
export type Difficulty = 'easy' | 'medium' | 'hard';

export interface ChessPiece {
  type: PieceType;
  color: PieceColor;
  hasMoved?: boolean;
}

export type BoardSquare = ChessPiece | null;

interface ChessColors {
  mode: 'theme' | 'custom';
  light: string;
  dark: string;
  pieceW: string;
  pieceB: string;
}

interface ChessState {
  board: BoardSquare[][];
  turn: PieceColor;
  history: string[];
  capturedWhite: PieceType[];
  capturedBlack: PieceType[];
  isCheck: boolean;
  isCheckmate: boolean;
  isDraw: boolean;
  gameMode: ChessMode;
  difficulty: Difficulty;
}

const PIECE_GLYPHS: Record<PieceColor, Record<PieceType, string>> = {
  w: { k: '♔', q: '♕', r: '♖', b: '♗', n: '♘', p: '♙' },
  b: { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' },
};

// Always use filled glyphs with SVG/CSS fill + stroke for total custom color freedom on ANY background
const FILLED_GLYPHS: Record<PieceType, string> = {
  k: '♚',
  q: '♛',
  r: '♜',
  b: '♝',
  n: '♞',
  p: '♟',
};

const PIECE_VALUES: Record<PieceType, number> = {
  p: 100,
  n: 320,
  b: 330,
  r: 500,
  q: 900,
  k: 20000,
};

const BOARD_PRESETS: { id: string; labelEn: string; labelAr: string; light: string; dark: string; pieceW: string; pieceB: string }[] = [
  { id: 'wood', labelEn: 'Wood', labelAr: 'خشب', light: '#e6caa1', dark: '#8d5b34', pieceW: '#fff8ec', pieceB: '#1f130a' },
  { id: 'ocean', labelEn: 'Ocean', labelAr: 'أزرق', light: '#d6e6f2', dark: '#305f8a', pieceW: '#ffffff', pieceB: '#0c1f33' },
  { id: 'emerald', labelEn: 'Emerald', labelAr: 'أخضر', light: '#e2ecd8', dark: '#4f7d47', pieceW: '#fafff5', pieceB: '#152911' },
  { id: 'ruby', labelEn: 'Ruby', labelAr: 'ياقوتي', light: '#f4dede', dark: '#8f3038', pieceW: '#fff7f7', pieceB: '#26080b' },
  { id: 'gold', labelEn: 'Gold', labelAr: 'ذهبي', light: '#ede3cb', dark: '#544a38', pieceW: '#ffd86b', pieceB: '#1f2937' },
];

const DEFAULT_COLORS: ChessColors = {
  mode: 'theme',
  light: '#e6caa1',
  dark: '#8d5b34',
  pieceW: '#ffffff',
  pieceB: '#111111',
};

function initialBoard(): BoardSquare[][] {
  const b: BoardSquare[][] = Array(8).fill(null).map(() => Array(8).fill(null));
  const backRow: PieceType[] = ['r', 'n', 'b', 'q', 'k', 'b', 'n', 'r'];
  for (let c = 0; c < 8; c++) {
    b[0][c] = { type: backRow[c], color: 'b' };
    b[1][c] = { type: 'p', color: 'b' };
    b[6][c] = { type: 'p', color: 'w' };
    b[7][c] = { type: backRow[c], color: 'w' };
  }
  return b;
}

function cloneBoard(board: BoardSquare[][]): BoardSquare[][] {
  return board.map((row) => row.map((sq) => (sq ? { ...sq } : null)));
}

function getValidMoves(board: BoardSquare[][], r: number, c: number, checkKingSafety = true): [number, number][] {
  const piece = board[r][c];
  if (!piece) return [];
  const moves: [number, number][] = [];
  const color = piece.color;
  const oppColor = color === 'w' ? 'b' : 'w';
  const inBounds = (row: number, col: number) => row >= 0 && row < 8 && col >= 0 && col < 8;

  const addMove = (tr: number, tc: number) => {
    if (!inBounds(tr, tc)) return false;
    const target = board[tr][tc];
    if (!target) {
      moves.push([tr, tc]);
      return true;
    }
    if (target.color === oppColor) moves.push([tr, tc]);
    return false;
  };

  switch (piece.type) {
    case 'p': {
      const dir = color === 'w' ? -1 : 1;
      const startRow = color === 'w' ? 6 : 1;
      if (inBounds(r + dir, c) && !board[r + dir][c]) {
        moves.push([r + dir, c]);
        if (r === startRow && !board[r + dir * 2][c]) moves.push([r + dir * 2, c]);
      }
      for (const dc of [-1, 1]) {
        const tr = r + dir;
        const tc = c + dc;
        if (inBounds(tr, tc) && board[tr][tc]?.color === oppColor) moves.push([tr, tc]);
      }
      break;
    }
    case 'n':
      for (const [dr, dc] of [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]]) {
        addMove(r + dr, c + dc);
      }
      break;
    case 'b':
      for (const [dr, dc] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) {
        let s = 1;
        while (addMove(r + dr * s, c + dc * s)) s++;
      }
      break;
    case 'r':
      for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
        let s = 1;
        while (addMove(r + dr * s, c + dc * s)) s++;
      }
      break;
    case 'q':
      for (const [dr, dc] of [[-1, -1], [-1, 1], [1, -1], [1, 1], [-1, 0], [1, 0], [0, -1], [0, 1]]) {
        let s = 1;
        while (addMove(r + dr * s, c + dc * s)) s++;
      }
      break;
    case 'k':
      for (const [dr, dc] of [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]]) {
        addMove(r + dr, c + dc);
      }
      break;
  }

  if (!checkKingSafety) return moves;
  return moves.filter(([tr, tc]) => {
    const temp = cloneBoard(board);
    temp[tr][tc] = temp[r][c];
    temp[r][c] = null;
    return !isKingInCheck(temp, color);
  });
}

function findKing(board: BoardSquare[][], color: PieceColor): [number, number] | null {
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (p && p.type === 'k' && p.color === color) return [r, c];
    }
  }
  return null;
}

function isKingInCheck(board: BoardSquare[][], color: PieceColor): boolean {
  const kingPos = findKing(board, color);
  if (!kingPos) return false;
  const opp = color === 'w' ? 'b' : 'w';
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (p && p.color === opp) {
        if (getValidMoves(board, r, c, false).some(([tr, tc]) => tr === kingPos[0] && tc === kingPos[1])) {
          return true;
        }
      }
    }
  }
  return false;
}

function collectAllMoves(board: BoardSquare[][], color: PieceColor): { from: [number, number]; to: [number, number] }[] {
  const list: { from: [number, number]; to: [number, number] }[] = [];
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      if (board[r][c]?.color === color) {
        for (const [tr, tc] of getValidMoves(board, r, c, true)) {
          list.push({ from: [r, c], to: [tr, tc] });
        }
      }
    }
  }
  return list;
}

function applySimpleMove(board: BoardSquare[][], from: [number, number], to: [number, number]): BoardSquare[][] {
  const next = cloneBoard(board);
  const p = next[from[0]][from[1]];
  if (!p) return next;
  next[to[0]][to[1]] = { ...p, hasMoved: true };
  next[from[0]][from[1]] = null;
  if (p.type === 'p' && ((p.color === 'w' && to[0] === 0) || (p.color === 'b' && to[0] === 7))) {
    next[to[0]][to[1]]!.type = 'q';
  }
  return next;
}

function evaluateBoard(board: BoardSquare[][]): number {
  let score = 0;
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (!p) continue;
      let val = PIECE_VALUES[p.type];
      // Positional bonus: central control + pawn advancement
      const centerDist = Math.abs(3.5 - r) + Math.abs(3.5 - c);
      if (p.type !== 'k') val += Math.round((7 - centerDist) * 5);
      if (p.type === 'p') val += p.color === 'b' ? r * 12 : (7 - r) * 12;
      score += p.color === 'b' ? val : -val;
    }
  }
  return score;
}

function minimax(board: BoardSquare[][], depth: number, alpha: number, beta: number, maximizing: boolean): number {
  const color: PieceColor = maximizing ? 'b' : 'w';
  const moves = collectAllMoves(board, color);
  if (moves.length === 0) {
    if (isKingInCheck(board, color)) return maximizing ? -99999 - depth : 99999 + depth;
    return 0;
  }
  if (depth === 0) return evaluateBoard(board);

  // Move ordering: captures first for much sharper pruning
  moves.sort((a, b) => (board[b.to[0]][b.to[1]] ? 1 : 0) - (board[a.to[0]][a.to[1]] ? 1 : 0));

  if (maximizing) {
    let best = -Infinity;
    for (const m of moves) {
      const val = minimax(applySimpleMove(board, m.from, m.to), depth - 1, alpha, beta, false);
      best = Math.max(best, val);
      alpha = Math.max(alpha, val);
      if (beta <= alpha) break;
    }
    return best;
  } else {
    let best = Infinity;
    for (const m of moves) {
      const val = minimax(applySimpleMove(board, m.from, m.to), depth - 1, alpha, beta, true);
      best = Math.min(best, val);
      beta = Math.min(beta, val);
      if (beta <= alpha) break;
    }
    return best;
  }
}

function pickComputerMove(board: BoardSquare[][], difficulty: Difficulty): { from: [number, number]; to: [number, number] } | null {
  const moves = collectAllMoves(board, 'b');
  if (moves.length === 0) return null;

  if (difficulty === 'easy') {
    // Mostly random, slight chance to grab a free piece
    const captures = moves.filter((m) => board[m.to[0]][m.to[1]]);
    if (captures.length > 0 && Math.random() < 0.35) {
      return captures[Math.floor(Math.random() * captures.length)];
    }
    return moves[Math.floor(Math.random() * moves.length)];
  }

  if (difficulty === 'medium') {
    const scored = moves.map((m) => ({
      ...m,
      score: evaluateBoard(applySimpleMove(board, m.from, m.to)) + (Math.random() * 25 - 12),
    }));
    scored.sort((a, b) => b.score - a.score);
    return scored[0];
  }

  // Hard: Alpha-Beta Minimax depth 2 (fast & strong, zero lag offline)
  let bestScore = -Infinity;
  let bestMove = moves[0];
  for (const m of moves) {
    const val = minimax(applySimpleMove(board, m.from, m.to), 1, -Infinity, Infinity, false);
    if (val > bestScore) {
      bestScore = val;
      bestMove = m;
    }
  }
  return bestMove;
}

interface ChessProps {
  lang: Language;
  onOpenP2P?: () => void;
}

export const ChessGame: React.FC<ChessProps> = ({ lang, onOpenP2P }) => {
  const ar = lang === 'ar';

  const [state, setState] = useState<ChessState>(() => {
    const saved = loadGameState<Partial<ChessState>>('chess');
    if (saved && saved.board && saved.board.length === 8) {
      return {
        board: saved.board,
        turn: saved.turn || 'w',
        history: saved.history || [],
        capturedWhite: saved.capturedWhite || [],
        capturedBlack: saved.capturedBlack || [],
        isCheck: !!saved.isCheck,
        isCheckmate: !!saved.isCheckmate,
        isDraw: !!saved.isDraw,
        gameMode: saved.gameMode || 'computer',
        difficulty: saved.difficulty || 'medium',
      };
    }
    return {
      board: initialBoard(),
      turn: 'w',
      history: [],
      capturedWhite: [],
      capturedBlack: [],
      isCheck: false,
      isCheckmate: false,
      isDraw: false,
      gameMode: 'computer',
      difficulty: 'medium',
    };
  });

  const [colors, setColors] = useState<ChessColors>(() => {
    try {
      const saved = localStorage.getItem('retro_chess_colors');
      if (saved) return { ...DEFAULT_COLORS, ...JSON.parse(saved) };
    } catch {
      // ignore
    }
    return DEFAULT_COLORS;
  });

  const [showColorPanel, setShowColorPanel] = useState(false);
  const [selectedSquare, setSelectedSquare] = useState<[number, number] | null>(null);
  const [validMoves, setValidMoves] = useState<[number, number][]>([]);
  const [p2pStatus, setP2PStatus] = useState<P2PStatus>(btManager.status);

  const stateRef = useRef(state);
  stateRef.current = state;

  useEffect(() => {
    saveGameState('chess', state);
  }, [state]);

  useEffect(() => {
    localStorage.setItem('retro_chess_colors', JSON.stringify(colors));
  }, [colors]);

  useEffect(() => {
    return btManager.onStatus(setP2PStatus);
  }, []);

  const applyMoveInternal = useCallback((fromR: number, fromC: number, toR: number, toC: number, broadcast: boolean) => {
    const prev = stateRef.current;
    const piece = prev.board[fromR][fromC];
    if (!piece) return;

    const target = prev.board[toR][toC];
    const newBoard = applySimpleMove(prev.board, [fromR, fromC], [toR, toC]);
    const nextTurn: PieceColor = prev.turn === 'w' ? 'b' : 'w';
    const check = isKingInCheck(newBoard, nextTurn);
    const hasMoves = collectAllMoves(newBoard, nextTurn).length > 0;
    const checkmate = check && !hasMoves;
    const draw = !check && !hasMoves;

    if (target) soundFx.playCapture();
    else soundFx.playMove();
    if (checkmate) {
      // VictoryOverlay plays royal brass fanfare on mount
      recordGameStats('chess', prev.difficulty === 'hard' ? 300 : prev.difficulty === 'medium' ? 200 : 100, piece.color === 'w');
    } else if (check) {
      soundFx.playCheck();
    }

    const files = 'abcdefgh';
    const notation = `${piece.type.toUpperCase()}${files[fromC]}${8 - fromR}-${files[toC]}${8 - toR}${checkmate ? '#' : check ? '+' : ''}`;

    setState((curr) => ({
      ...curr,
      board: newBoard,
      turn: nextTurn,
      history: [...curr.history, notation],
      capturedWhite: target && target.color === 'w' ? [...curr.capturedWhite, target.type] : curr.capturedWhite,
      capturedBlack: target && target.color === 'b' ? [...curr.capturedBlack, target.type] : curr.capturedBlack,
      isCheck: check,
      isCheckmate: checkmate,
      isDraw: draw,
    }));

    setSelectedSquare(null);
    setValidMoves([]);

    if (broadcast && prev.gameMode === 'p2p' && btManager.status.connected) {
      btManager.send({ game: 'chess', type: 'MOVE', payload: { fromR, fromC, toR, toC } });
    }
  }, []);

  // Listen for incoming P2P chess moves/resets
  useEffect(() => {
    return btManager.onMessage((msg) => {
      if (msg.game !== 'chess') return;
      if (msg.type === 'MOVE' && msg.payload) {
        const { fromR, fromC, toR, toC } = msg.payload as { fromR: number; fromC: number; toR: number; toC: number };
        setState((p) => (p.gameMode === 'p2p' ? p : { ...p, gameMode: 'p2p' }));
        applyMoveInternal(fromR, fromC, toR, toC, false);
      } else if (msg.type === 'RESET') {
        setState((p) => ({
          ...p,
          board: initialBoard(),
          turn: 'w',
          history: [],
          capturedWhite: [],
          capturedBlack: [],
          isCheck: false,
          isCheckmate: false,
          isDraw: false,
          gameMode: 'p2p',
        }));
        setSelectedSquare(null);
        setValidMoves([]);
      }
    });
  }, [applyMoveInternal]);

  // Computer opponent turn
  useEffect(() => {
    if (state.gameMode === 'computer' && state.turn === 'b' && !state.isCheckmate && !state.isDraw) {
      const timer = setTimeout(() => {
        const move = pickComputerMove(state.board, state.difficulty);
        if (move) {
          applyMoveInternal(move.from[0], move.from[1], move.to[0], move.to[1], false);
        }
      }, 380);
      return () => clearTimeout(timer);
    }
  }, [state.turn, state.gameMode, state.difficulty, state.board, state.isCheckmate, state.isDraw, applyMoveInternal]);

  const handleSquareClick = (r: number, c: number) => {
    if (state.isCheckmate || state.isDraw) return;
    if (state.gameMode === 'computer' && state.turn === 'b') return;
    if (state.gameMode === 'p2p') {
      const myColor: PieceColor = p2pStatus.role === 'guest' ? 'b' : 'w';
      if (p2pStatus.connected && state.turn !== myColor) return;
    }

    const clicked = state.board[r][c];
    if (selectedSquare) {
      if (validMoves.some(([tr, tc]) => tr === r && tc === c)) {
        applyMoveInternal(selectedSquare[0], selectedSquare[1], r, c, true);
        return;
      }
      if (selectedSquare[0] === r && selectedSquare[1] === c) {
        setSelectedSquare(null);
        setValidMoves([]);
        return;
      }
    }

    if (clicked && clicked.color === state.turn) {
      soundFx.playBeep(520, 0.03);
      setSelectedSquare([r, c]);
      setValidMoves(getValidMoves(state.board, r, c, true));
    } else {
      setSelectedSquare(null);
      setValidMoves([]);
    }
  };

  const resetGame = (broadcast = true) => {
    soundFx.playBeep(440, 0.08);
    setState((p) => ({
      ...p,
      board: initialBoard(),
      turn: 'w',
      history: [],
      capturedWhite: [],
      capturedBlack: [],
      isCheck: false,
      isCheckmate: false,
      isDraw: false,
    }));
    setSelectedSquare(null);
    setValidMoves([]);
    if (broadcast && state.gameMode === 'p2p' && btManager.status.connected) {
      btManager.send({ game: 'chess', type: 'RESET' });
    }
  };

  const lightBg = colors.mode === 'theme' ? 'var(--chess-light)' : colors.light;
  const darkBg = colors.mode === 'theme' ? 'var(--chess-dark)' : colors.dark;
  const pieceWColor = colors.mode === 'theme' ? 'var(--chess-piece-w)' : colors.pieceW;
  const pieceBColor = colors.mode === 'theme' ? 'var(--chess-piece-b)' : colors.pieceB;
  const pieceWStroke = colors.mode === 'theme' ? 'var(--chess-piece-w-stroke)' : '#111111';
  const pieceBStroke = colors.mode === 'theme' ? 'var(--chess-piece-b-stroke)' : '#ffffff';

  // Highlight attacking pieces + checkmated king in sequence before showing checkmate modal
  const mateHighlights: Array<{ r: number; c: number; role: 'attacker' | 'king' }> = [];
  if (state.isCheckmate) {
    const matedColor = state.turn;
    const winnerColor: PieceColor = matedColor === 'w' ? 'b' : 'w';
    const kingPos = findKing(state.board, matedColor);
    if (kingPos) {
      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
          const p = state.board[r][c];
          if (p && p.color === winnerColor) {
            if (getValidMoves(state.board, r, c, false).some(([tr, tc]) => tr === kingPos[0] && tc === kingPos[1])) {
              mateHighlights.push({ r, c, role: 'attacker' });
            }
          }
        }
      }
      mateHighlights.push({ r: kingPos[0], c: kingPos[1], role: 'king' });
    }
  }
  const { revealedCount, showModal } = useWinReveal(
    state.isCheckmate || state.isDraw,
    mateHighlights.length,
    { stepMs: 420, holdMs: 950 }
  );

  return (
    <div className="flex flex-col gap-3 font-mono text-sm max-w-2xl mx-auto w-full select-none" dir={ar ? 'rtl' : 'ltr'}>
      {/* Mode & Controls Toolbar */}
      <div className="arcade-panel flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-md text-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          <button onClick={() => resetGame(true)} className="arcade-btn-primary flex items-center gap-1 px-2.5 py-1.5 rounded">
            <Play className="w-3.5 h-3.5" />
            <span>{ar ? 'لعبة جديدة' : 'New Game'}</span>
          </button>

          <button
            onClick={() => setState((p) => ({ ...p, gameMode: 'computer' }))}
            className={`px-2 py-1.5 rounded flex items-center gap-1 ${state.gameMode === 'computer' ? 'arcade-btn-primary' : 'arcade-btn'}`}
          >
            <Monitor className="w-3.5 h-3.5" />
            <span>{ar ? 'ضد الكمبيوتر' : 'vs Computer'}</span>
          </button>

          <button
            onClick={() => setState((p) => ({ ...p, gameMode: 'local' }))}
            className={`px-2 py-1.5 rounded flex items-center gap-1 ${state.gameMode === 'local' ? 'arcade-btn-primary' : 'arcade-btn'}`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>{ar ? 'لاعبان' : '2 Players'}</span>
          </button>

          <button
            onClick={() => {
              setState((p) => ({ ...p, gameMode: 'p2p' }));
              if (!p2pStatus.connected && onOpenP2P) onOpenP2P();
            }}
            className={`px-2 py-1.5 rounded flex items-center gap-1 ${state.gameMode === 'p2p' ? 'arcade-btn-primary' : 'arcade-btn'}`}
          >
            <Link2 className="w-3.5 h-3.5" />
            <span>{ar ? 'ربط أوفلاين' : 'P2P Link'}</span>
          </button>
        </div>

        <button
          onClick={() => setShowColorPanel((v) => !v)}
          className="arcade-btn px-2 py-1.5 rounded flex items-center gap-1"
          title={ar ? 'تخصيص ألوان الرقعة والحجارة' : 'Customize board & piece colors'}
        >
          <Palette className="w-3.5 h-3.5 arcade-accent" />
          <span>{ar ? 'الألوان' : 'Colors'}</span>
        </button>
      </div>

      {/* Difficulty Selector (3 levels) + Turn Indicator */}
      <div className="arcade-panel flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-md text-xs">
        {state.gameMode === 'computer' ? (
          <div className="flex items-center gap-1.5">
            <span className="arcade-muted">{ar ? 'مستوى الكمبيوتر:' : 'Computer:'}</span>
            {(['easy', 'medium', 'hard'] as Difficulty[]).map((d) => (
              <button
                key={d}
                onClick={() => {
                  soundFx.playBeep(500, 0.03);
                  setState((p) => ({ ...p, difficulty: d }));
                }}
                className={`px-2 py-0.5 rounded font-bold text-[11px] ${
                  state.difficulty === d ? 'arcade-btn-primary' : 'arcade-btn'
                }`}
              >
                {d === 'easy' ? (ar ? 'سهل' : 'Easy') : d === 'medium' ? (ar ? 'متوسط' : 'Medium') : ar ? 'صعب' : 'Hard'}
              </button>
            ))}
          </div>
        ) : state.gameMode === 'p2p' ? (
          <div className="text-[11px]">
            {p2pStatus.connected
              ? `${ar ? 'متصل' : 'Linked'} · ${ar ? 'أنت تلعب بـ' : 'You are'} ${p2pStatus.role === 'guest' ? (ar ? 'الأسود' : 'Black') : ar ? 'الأبيض' : 'White'}`
              : ar
              ? 'اضغط "ربط أوفلاين" لربط متصفح آخر'
              : 'Click "P2P Link" to connect another browser'}
          </div>
        ) : (
          <div className="text-[11px] arcade-muted">{ar ? 'لعب محلي على نفس الجهاز' : 'Local pass-and-play'}</div>
        )}

        <div className="flex items-center gap-2 font-bold">
          <span
            className="w-3.5 h-3.5 rounded-full border border-neutral-500 inline-block"
            style={{ backgroundColor: state.turn === 'w' ? pieceWColor : pieceBColor }}
          />
          <span>
            {ar ? 'الدور:' : 'Turn:'}{' '}
            {state.turn === 'w'
              ? ar ? 'الأبيض' : 'White'
              : state.gameMode === 'computer'
              ? ar ? 'الكمبيوتر' : 'Computer'
              : ar ? 'الأسود' : 'Black'}
          </span>
          {state.isCheck && !state.isCheckmate && (
            <span className="text-red-400 font-bold">· {ar ? 'كش!' : 'Check!'}</span>
          )}
          {state.isCheckmate && (
            <span className="px-2 py-0.5 rounded-full bg-red-600 text-white font-black font-num text-[11px] animate-pulse">
              {ar
                ? `كش مات! ${Math.min(revealedCount, mateHighlights.length)}/${mateHighlights.length}`
                : `MATE! ${Math.min(revealedCount, mateHighlights.length)}/${mateHighlights.length}`}
            </span>
          )}
        </div>
      </div>

      {/* Collapsible Board & Piece Color Customizer */}
      {showColorPanel && (
        <div className="arcade-panel rounded-md p-3 space-y-3 text-xs">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              onClick={() => setColors((c) => ({ ...c, mode: 'theme' }))}
              className={`px-2 py-1 rounded text-[11px] ${colors.mode === 'theme' ? 'arcade-btn-primary' : 'arcade-btn'}`}
            >
              {ar ? 'حسب الثيم' : 'Match Theme'}
            </button>
            {BOARD_PRESETS.map((pr) => (
              <button
                key={pr.id}
                onClick={() =>
                  setColors({
                    mode: 'custom',
                    light: pr.light,
                    dark: pr.dark,
                    pieceW: pr.pieceW,
                    pieceB: pr.pieceB,
                  })
                }
                className="arcade-btn px-2 py-1 rounded flex items-center gap-1.5 text-[11px]"
              >
                <span className="inline-flex w-4 h-3 rounded-xs overflow-hidden border border-black/30">
                  <span className="w-1/2 h-full" style={{ backgroundColor: pr.light }} />
                  <span className="w-1/2 h-full" style={{ backgroundColor: pr.dark }} />
                </span>
                <span>{ar ? pr.labelAr : pr.labelEn}</span>
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
            {[
              { key: 'light', labelEn: 'Light Square', labelAr: 'مربع فاتح', val: colors.light },
              { key: 'dark', labelEn: 'Dark Square', labelAr: 'مربع غامق', val: colors.dark },
              { key: 'pieceW', labelEn: 'Side 1 Pieces', labelAr: 'حجارة اللاعب 1', val: colors.pieceW },
              { key: 'pieceB', labelEn: 'Side 2 Pieces', labelAr: 'حجارة اللاعب 2', val: colors.pieceB },
            ].map((item) => (
              <label key={item.key} className="flex items-center justify-between gap-2 px-2 py-1 rounded border border-[var(--arcade-border)] cursor-pointer">
                <span>{ar ? item.labelAr : item.labelEn}</span>
                <input
                  type="color"
                  value={item.val}
                  onChange={(e) =>
                    setColors((c) => ({ ...c, mode: 'custom', [item.key]: e.target.value }))
                  }
                  className="w-6 h-5 bg-transparent border-0 cursor-pointer"
                />
              </label>
            ))}
          </div>
        </div>
      )}

      {/* Captured Pieces */}
      <div className="arcade-panel flex items-center justify-between px-3 py-1.5 rounded text-xs" dir="ltr">
        <div className="flex items-center gap-1.5">
          <span className="arcade-muted text-[11px]">{ar ? 'أسر 1:' : 'P1:'}</span>
          <span className="text-base tracking-wide" style={{ color: pieceBColor, textShadow: `0 0 1px ${pieceBStroke}` }}>
            {state.capturedBlack.map((t) => FILLED_GLYPHS[t]).join('') || '—'}
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="arcade-muted text-[11px]">{ar ? 'أسر 2:' : 'P2:'}</span>
          <span className="text-base tracking-wide" style={{ color: pieceWColor, textShadow: `0 0 1px ${pieceWStroke}` }}>
            {state.capturedWhite.map((t) => PIECE_GLYPHS.w[t]).join('') || '—'}
          </span>
        </div>
      </div>

      {/* Chess Board (always LTR coordinates, colors follow master theme OR user custom colors) */}
      <div className="flex justify-center" dir="ltr">
        <div className="p-1.5 sm:p-2 rounded-md shadow-2xl border-2 border-[var(--arcade-border)] bg-[var(--arcade-surface-alt)]">
          <div className="grid grid-cols-8 grid-rows-8 w-[312px] sm:w-[440px] h-[312px] sm:h-[440px] rounded-xs overflow-hidden">
            {state.board.map((row, r) =>
              row.map((sq, c) => {
                const isDark = (r + c) % 2 === 1;
                const isSelected = selectedSquare && selectedSquare[0] === r && selectedSquare[1] === c;
                const isValidMove = validMoves.some(([mr, mc]) => mr === r && mc === c);

                const mateIdx = state.isCheckmate
                  ? mateHighlights.findIndex((h) => h.r === r && h.c === c)
                  : -1;
                const mateEntry = mateIdx >= 0 && mateIdx < revealedCount ? mateHighlights[mateIdx] : null;
                const isMateDimmed = state.isCheckmate && sq && !mateEntry;

                return (
                  <button
                    key={`${r}-${c}`}
                    type="button"
                    onClick={() => handleSquareClick(r, c)}
                    style={{
                      backgroundColor: mateEntry
                        ? mateEntry.role === 'king'
                          ? '#dc2626'
                          : '#eab308'
                        : isDark
                          ? darkBg
                          : lightBg,
                      boxShadow: mateEntry
                        ? mateEntry.role === 'king'
                          ? 'inset 0 0 0 3px #fef2f2, 0 0 18px rgba(220,38,38,0.85)'
                          : 'inset 0 0 0 3px #fefce8, 0 0 18px rgba(234,179,8,0.85)'
                        : undefined,
                    }}
                    className={`relative flex items-center justify-center transition-all duration-200 ${
                      isSelected ? 'ring-3 ring-inset ring-[var(--arcade-primary)] z-10' : ''
                    } ${mateEntry ? 'z-20 scale-[1.04]' : ''}`}
                  >
                    {c === 0 && (
                      <span
                        className="absolute top-0.5 left-1 text-[9px] font-bold opacity-55"
                        style={{ color: isDark ? lightBg : darkBg }}
                      >
                        {8 - r}
                      </span>
                    )}
                    {r === 7 && (
                      <span
                        className="absolute bottom-0.5 right-1 text-[9px] font-bold opacity-55"
                        style={{ color: isDark ? lightBg : darkBg }}
                      >
                        {'abcdefgh'[c]}
                      </span>
                    )}

                    {mateEntry && (
                      <span
                        className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-white text-slate-950 text-[11px] font-black font-num flex items-center justify-center shadow-lg z-30"
                        style={{ border: `2px solid ${mateEntry.role === 'king' ? '#dc2626' : '#ca8a04'}` }}
                      >
                        {mateIdx + 1}
                      </span>
                    )}

                    {isValidMove && (
                      <div
                        className={`absolute rounded-full pointer-events-none z-10 ${
                          sq
                            ? 'w-[86%] h-[86%] border-3 border-[var(--arcade-primary)]'
                            : 'w-3.5 h-3.5 bg-[var(--arcade-primary)] opacity-85'
                        }`}
                      />
                    )}

                    {sq && (
                      <span
                        style={{
                          color: sq.color === 'w' ? pieceWColor : pieceBColor,
                          WebkitTextStroke: `1.2px ${sq.color === 'w' ? pieceWStroke : pieceBStroke}`,
                          opacity: isMateDimmed ? 0.35 : 1,
                        }}
                        className="text-[28px] sm:text-[42px] leading-none select-none font-normal transition-all duration-200 active:scale-90"
                      >
                        {FILLED_GLYPHS[sq.type]}
                      </span>
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* Controls Hint */}
      <p className="text-[11px] arcade-muted text-center">
        {ar
          ? 'انقر على أي قطعة لإظهار الحركات المتاحة ثم انقر على المربع الهدف. اضغط "الألوان" لتغيير ألوان الرقعة والحجارة.'
          : 'Tap any piece to view legal moves, then tap the target square. Use "Colors" to customize board & piece colors.'}
      </p>

      {/* Move History */}
      {state.history.length > 0 && (
        <div className="arcade-panel flex items-center gap-1.5 overflow-x-auto px-2.5 py-1.5 rounded text-[11px]" dir="ltr">
          <span className="arcade-muted shrink-0">{ar ? 'السجل:' : 'Moves:'}</span>
          {state.history.slice(-10).map((m, i) => (
            <span key={i} className="px-1.5 py-0.5 rounded bg-black/25 shrink-0 tabular-nums">
              {m}
            </span>
          ))}
        </div>
      )}

      {/* Checkmate Celebration / Draw Modal */}
      {showModal && state.isCheckmate && (
        <VictoryOverlay
          gameId="chess"
          headline={ar ? `كش مات! ♛` : `CHECKMATE! ♛`}
          subline={ar ? `فاز ${state.turn === 'w' ? 'الأسود' : 'الأبيض'}` : `${state.turn === 'w' ? 'Black' : 'White'} Wins`}
          onReplay={() => resetGame(true)}
          replayLabel={ar ? 'مباراة جديدة' : 'New Game'}
        />
      )}
      {showModal && state.isDraw && !state.isCheckmate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 text-center">
          <div className="arcade-mother-board rounded-2xl p-6 max-w-sm w-full shadow-2xl space-y-3">
            <Trophy className="w-12 h-12 mx-auto arcade-accent" />
            <h3 className="text-xl font-bold">{ar ? 'تعادل!' : 'Stalemate / Draw!'}</h3>
            <button onClick={() => resetGame(true)} className="arcade-btn-primary w-full py-2.5 rounded-xl text-sm">
              {ar ? 'مباراة جديدة' : 'New Game'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
