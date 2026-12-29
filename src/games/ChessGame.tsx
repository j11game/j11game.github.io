import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { soundFx } from '../utils/audio';
import { saveGameState, loadGameState, recordMatch } from '../utils/storage';
import { chessMove } from '../engine/chessAi';
import { btManager, P2PStatus } from '../utils/bluetooth';
import { COLOURS, Sides, useSides, type Pick } from '../components/Sides';
import { VictoryOverlay } from '../components/VictoryOverlay';
import { Defeat } from '../components/Defeat';
import {
  Play,
  Users,
  Monitor,
  Trophy,
  Palette,
  Link2,
  Zap,
  Flag,
  Square,
  Crown,
  Undo2,
} from 'lucide-react';
import { Language } from '../types/arcade';
import {
  CHESS_PALETTES,
  ChessPiece3DSVG,
  ChessFXCanvas,
  analyzeEndgame,
  hashBoard,
  pickAutoMateMove,
  type CaptureTossEvent,
  type CheckmateFinaleData,
  type ChessMoveOps,
  type ChessPalette,
} from './chessEndgameAndFX';

export type PieceColor = 'w' | 'b';
export type PieceType = 'p' | 'n' | 'b' | 'r' | 'q' | 'k';
export type ChessMode = 'computer' | 'local' | 'p2p';
export type Difficulty = 'easy' | 'medium' | 'hard';

export interface ChessPiece {
  type: PieceType;
  color: PieceColor;
  hasMoved?: boolean;
  /** This pawn has just moved two squares and may be taken in passing. */
  ep?: boolean;
}

export type BoardSquare = ChessPiece | null;

interface ChessState {
  board: BoardSquare[][];
  turn: PieceColor;
  history: string[];
  capturedWhite: PieceType[];
  capturedBlack: PieceType[];
  lastMove?: { from: [number, number]; to: [number, number]; ms?: number; took?: ChessPiece | null } | null;
  /** The player who has the first move. 1 is you, or the phone that made the link. */
  first?: 1 | 2;
  isCheck: boolean;
  isCheckmate: boolean;
  isDraw: boolean;
  resignedWinner?: PieceColor | null;
  /** Positions since the last capture or pawn move, for repetition and the 50-move rule. */
  past?: string[];
  gameMode: ChessMode;
  difficulty: Difficulty;
}

const PALETTE_STORAGE_KEY = 'pocketplay_chess_palette_v2';

function initialBoard(): BoardSquare[][] {
  const b: BoardSquare[][] = Array(8)
    .fill(null)
    .map(() => Array(8).fill(null));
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

export function getValidMoves(
  board: BoardSquare[][],
  r: number,
  c: number,
  checkKingSafety = true
): [number, number][] {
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
        if (!inBounds(tr, tc)) continue;
        const beside = board[r][tc];
        if (board[tr][tc]?.color === oppColor || (!board[tr][tc] && beside?.ep && beside.color === oppColor)) moves.push([tr, tc]);
      }
      break;
    }
    case 'n':
      for (const [dr, dc] of [
        [-2, -1],
        [-2, 1],
        [-1, -2],
        [-1, 2],
        [1, -2],
        [1, 2],
        [2, -1],
        [2, 1],
      ]) {
        addMove(r + dr, c + dc);
      }
      break;
    case 'b':
      for (const [dr, dc] of [
        [-1, -1],
        [-1, 1],
        [1, -1],
        [1, 1],
      ]) {
        let s = 1;
        while (addMove(r + dr * s, c + dc * s)) s++;
      }
      break;
    case 'r':
      for (const [dr, dc] of [
        [-1, 0],
        [1, 0],
        [0, -1],
        [0, 1],
      ]) {
        let s = 1;
        while (addMove(r + dr * s, c + dc * s)) s++;
      }
      break;
    case 'q':
      for (const [dr, dc] of [
        [-1, -1],
        [-1, 1],
        [1, -1],
        [1, 1],
        [-1, 0],
        [1, 0],
        [0, -1],
        [0, 1],
      ]) {
        let s = 1;
        while (addMove(r + dr * s, c + dc * s)) s++;
      }
      break;
    case 'k':
      for (const [dr, dc] of [
        [-1, -1],
        [-1, 0],
        [-1, 1],
        [0, -1],
        [0, 1],
        [1, -1],
        [1, 0],
        [1, 1],
      ]) {
        addMove(r + dr, c + dc);
      }
      // Castling: king and rook untouched, the way free, no square on the way attacked
      if (checkKingSafety && !piece.hasMoved && c === 4 && r === (color === 'w' ? 7 : 0) && !isKingInCheck(board, color)) {
        for (const [rook, step] of [[7, 1], [0, -1]]) {
          const rk = board[r][rook];
          if (!rk || rk.type !== 'r' || rk.color !== color || rk.hasMoved) continue;
          let free = true;
          for (let x = c + step; x !== rook; x += step) if (board[r][x]) free = false;
          if (free && !isKingInCheck(applySimpleMove(board, [r, c], [r, c + step]), color)) moves.push([r, c + 2 * step]);
        }
      }
      break;
  }

  if (!checkKingSafety) return moves;
  return moves.filter(([tr, tc]) => !isKingInCheck(applySimpleMove(board, [r, c], [tr, tc]), color));
}

export function findKing(board: BoardSquare[][], color: PieceColor): [number, number] | null {
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (p && p.type === 'k' && p.color === color) return [r, c];
    }
  }
  return null;
}

export function isKingInCheck(board: BoardSquare[][], color: PieceColor): boolean {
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

export function collectAllMoves(
  board: BoardSquare[][],
  color: PieceColor
): { from: [number, number]; to: [number, number] }[] {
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

export function applySimpleMove(
  board: BoardSquare[][],
  from: [number, number],
  to: [number, number],
  promo: PieceType = 'q'
): BoardSquare[][] {
  const next = cloneBoard(board);
  const p = next[from[0]][from[1]];
  if (!p) return next;
  for (const row of next) for (const sq of row) if (sq?.ep) delete sq.ep;
  const moved: ChessPiece = { ...p, hasMoved: true };
  delete moved.ep;
  if (p.type === 'p') {
    if (from[1] !== to[1] && !next[to[0]][to[1]]) next[from[0]][to[1]] = null;
    if (Math.abs(from[0] - to[0]) === 2) moved.ep = true;
    if (to[0] === 0 || to[0] === 7) moved.type = promo;
  }
  if (p.type === 'k' && Math.abs(from[1] - to[1]) === 2) {
    const [rf, rt] = to[1] > from[1] ? [7, 5] : [0, 3];
    next[to[0]][rt] = { ...next[to[0]][rf]!, hasMoved: true };
    next[to[0]][rf] = null;
  }
  next[to[0]][to[1]] = moved;
  next[from[0]][from[1]] = null;
  return next;
}

/** Plays the written moves again from the first one, so going back needs no stored boards. */
function replay(history: string[]) {
  const at = (s: string): [number, number] => [8 - Number(s[1]), 'abcdefgh'.indexOf(s[0])];
  let board = initialBoard(), turn: PieceColor = 'w', past: string[] = [], lastMove: ChessState['lastMove'] = null;
  const capturedWhite: PieceType[] = [], capturedBlack: PieceType[] = [];
  for (const m of history) {
    const [from, to] = m.slice(1).split('-').map(at), piece = board[from[0]][from[1]];
    const took = board[to[0]][to[1]] || (piece?.type === 'p' && from[1] !== to[1] ? board[from[0]][to[1]] : null);
    if (took) (took.color === 'w' ? capturedWhite : capturedBlack).push(took.type);
    board = applySimpleMove(board, from, to, (/=(\w)/.exec(m)?.[1].toLowerCase() || 'q') as PieceType);
    turn = turn === 'w' ? 'b' : 'w';
    past = [...(took || piece?.type === 'p' ? [] : past), hashBoard(board, turn)];
    lastMove = { from, to, ms: 1 };
  }
  return { board, turn, past, lastMove, capturedWhite, capturedBlack, history, isCheck: isKingInCheck(board, turn) };
}

export const CHESS_MOVE_OPS: ChessMoveOps = {
  collectAllMoves,
  applySimpleMove,
  isKingInCheck,
  findKing,
};

/** Lightens/darkens a hex color cleanly for custom color picker 3D shading */
function shiftHex(hex: string, factor: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return hex;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const adjust = (c: number) =>
    factor > 0
      ? Math.min(255, Math.round(c + (255 - c) * factor))
      : Math.max(0, Math.round(c * (1 + factor)));
  return `#${[adjust(r), adjust(g), adjust(b)].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

/** Whoever starts plays the side that moves first in chess. */
const myColorIn = (mode: ChessMode, first: 1 | 2 = 1): PieceColor =>
  mode !== 'local' && (mode === 'p2p' && btManager.status.role === 'guest' ? 2 : 1) !== first ? 'b' : 'w';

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
        lastMove: saved.lastMove || null,
        isCheck: !!saved.isCheck,
        isCheckmate: !!saved.isCheckmate,
        isDraw: !!saved.isDraw,
        resignedWinner: saved.resignedWinner || null,
        past: saved.past || [],
        gameMode: saved.gameMode || 'computer',
        difficulty: saved.difficulty || 'medium',
        first: saved.first || 1,
      };
    }
    return {
      board: initialBoard(),
      turn: 'w',
      history: [],
      capturedWhite: [],
      capturedBlack: [],
      lastMove: null,
      isCheck: false,
      isCheckmate: false,
      isDraw: false,
      resignedWinner: null,
      gameMode: 'computer',
      difficulty: 'medium',
    };
  });

  // Modern Luxury Palette (defaults to Royal Gold vs Sapphire — goodbye Stone Age Black & White!)
  const [palette, setPalette] = useState<ChessPalette>(() => {
    try {
      const saved = localStorage.getItem(PALETTE_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as Partial<ChessPalette>;
        if (parsed && parsed.light && parsed.dark && parsed.pieceW && parsed.pieceB) {
          return { ...CHESS_PALETTES[0], ...parsed };
        }
      }
    } catch {
      // ignore
    }
    return CHESS_PALETTES[0];
  });

  const [showColorPanel, setShowColorPanel] = useState(false);
  const [selectedSquare, setSelectedSquare] = useState<[number, number] | null>(null);
  const [validMoves, setValidMoves] = useState<[number, number][]>([]);
  const [p2pStatus, setP2PStatus] = useState<P2PStatus>(btManager.status);

  // Auto-Mate Endgame chase mode + 3D Capture Toss + Cinematic Checkmate Zoom Finale!
  const [autoMating, setAutoMating] = useState(false);
  const [promotion, setPromotion] = useState<{ from: [number, number]; to: [number, number] } | null>(null);
  const [tossEvents, setTossEvents] = useState<CaptureTossEvent[]>([]);
  const [finale, setFinale] = useState<CheckmateFinaleData | null>(null);
  const [kingShattered, setKingShattered] = useState(false);
  const [showVictoryModal, setShowVictoryModal] = useState(false);

  const tossIdRef = useRef(1);
  const autoMateVisitedRef = useRef<Map<string, number>>(new Map());
  const finaleTimerRef = useRef<number | null>(null);
  const stateRef = useRef(state);
  stateRef.current = state;
  const myColor = myColorIn(state.gameMode, state.first), cpuColor: PieceColor = myColor === 'w' ? 'b' : 'w';
  const guestView = myColor === 'b' && (state.gameMode === 'computer' || p2pStatus.connected);
  const autoRef = useRef(autoMating);
  autoRef.current = autoMating;
  const one = palette.pieceW, two = palette.pieceB, first = state.first || 1;
  const now: Pick = { first, cols: first === 1 ? [one, two] : [two, one] };
  const newGame = (p: ChessState, first = p.first): ChessState => ({
    ...p, first, board: initialBoard(), turn: 'w', history: [], capturedWhite: [], capturedBlack: [],
    lastMove: null, isCheck: false, isCheckmate: false, isDraw: false, resignedWinner: null, past: [],
  });
  const clearTable = () => {
    setAutoMating(false);
    setFinale(null);
    setKingShattered(false);
    setShowVictoryModal(false);
    setPromotion(null);
    setSelectedSquare(null);
    setValidMoves([]);
    if (finaleTimerRef.current !== null) window.clearTimeout(finaleTimerRef.current);
  };
  /** Messages can come faster than pictures, so the newest state is known at once. */
  const put = (next: ChessState) => {
    stateRef.current = next;
    setState(next);
  };
  const sides = useSides('chess', now, (p) => {
    const w = p.cols[p.first - 1], b = p.cols[2 - p.first];
    setPalette((c) => c.pieceW === w && c.pieceB === b ? c : {
      ...c, id: 'custom', labelAr: 'على ذوقك', labelEn: 'My colours',
      pieceW: w, pieceWLight: shiftHex(w, 0.55), pieceWStroke: shiftHex(w, -0.65),
      pieceB: b, pieceBLight: shiftHex(b, 0.55), pieceBStroke: shiftHex(b, -0.65),
    });
    if (p.first === (stateRef.current.first || 1)) return;
    clearTable();
    put(newGame(stateRef.current, p.first));
  });
  const guestViewRef = useRef(guestView);
  guestViewRef.current = guestView;
  // Effects are drawn in screen squares, which are turned around for the guest.
  const seen = (x: number) => (guestViewRef.current ? 7 - x : x);
  const paletteRef = useRef(palette);
  paletteRef.current = palette;

  useEffect(() => {
    saveGameState('chess', state);
  }, [state]);

  useEffect(() => {
    try {
      localStorage.setItem(PALETTE_STORAGE_KEY, JSON.stringify(palette));
    } catch {
      // ignore
    }
  }, [palette]);

  useEffect(() => btManager.onStatus(setP2PStatus), []);

  useEffect(() => {
    return () => {
      if (finaleTimerRef.current !== null) window.clearTimeout(finaleTimerRef.current);
    };
  }, []);

  const endgame = useMemo(() => analyzeEndgame(state.board), [state.board]);

  // Helper to launch the Cinematic 2.15× Checkmate Zoom & Crown Shatter Finale!
  const triggerCheckmateFinale = useCallback(
    (board: BoardSquare[][], losingColor: PieceColor, lastAttackerPos?: [number, number]) => {
      const kingPos = findKing(board, losingColor);
      if (!kingPos) {
        setShowVictoryModal(true);
        return;
      }
      const winnerColor: PieceColor = losingColor === 'w' ? 'b' : 'w';
      let attackerPos: [number, number] | null = lastAttackerPos || null;
      if (!attackerPos || board[attackerPos[0]][attackerPos[1]]?.color !== winnerColor) {
        // Find the strongest piece delivering check or closest winner piece
        for (let r = 0; r < 8 && !attackerPos; r++) {
          for (let c = 0; c < 8 && !attackerPos; c++) {
            const p = board[r][c];
            if (
              p &&
              p.color === winnerColor &&
              getValidMoves(board, r, c, false).some(([tr, tc]) => tr === kingPos[0] && tc === kingPos[1])
            ) {
              attackerPos = [r, c];
            }
          }
        }
      }
      if (!attackerPos) {
        // Fallback: strongest attacking piece on the board
        for (let r = 0; r < 8 && !attackerPos; r++) {
          for (let c = 0; c < 8 && !attackerPos; c++) {
            const p = board[r][c];
            if (p && p.color === winnerColor && p.type !== 'k') attackerPos = [r, c];
          }
        }
      }
      if (!attackerPos) attackerPos = [kingPos[0], Math.max(0, kingPos[1] - 1)];

      const pal = paletteRef.current;
      const attackerPiece = board[attackerPos[0]][attackerPos[1]];
      setKingShattered(false);
      setShowVictoryModal(false);
      setFinale({
        kingR: seen(kingPos[0]),
        kingC: seen(kingPos[1]),
        kingFill: losingColor === 'w' ? pal.pieceW : pal.pieceB,
        kingHighlight: losingColor === 'w' ? pal.pieceWLight : pal.pieceBLight,
        kingStroke: losingColor === 'w' ? pal.pieceWStroke : pal.pieceBStroke,
        attackerR: seen(attackerPos[0]),
        attackerC: seen(attackerPos[1]),
        attackerType: attackerPiece?.type || 'q',
        attackerFill: winnerColor === 'w' ? pal.pieceW : pal.pieceB,
        attackerHighlight: winnerColor === 'w' ? pal.pieceWLight : pal.pieceBLight,
        attackerStroke: winnerColor === 'w' ? pal.pieceWStroke : pal.pieceBStroke,
        startTime: performance.now(),
      });

      if (finaleTimerRef.current !== null) window.clearTimeout(finaleTimerRef.current);
      finaleTimerRef.current = window.setTimeout(() => {
        setShowVictoryModal(true);
      }, 2150);
    },
    []
  );

  const applyMoveInternal = useCallback(
    (fromR: number, fromC: number, toR: number, toC: number, broadcast: boolean, promo: PieceType = 'q') => {
      const prev = stateRef.current;
      const piece = prev.board[fromR][fromC];
      if (!piece) return;

      const target =
        prev.board[toR][toC] || (piece.type === 'p' && fromC !== toC ? prev.board[fromR][toC] : null);
      const newBoard = applySimpleMove(prev.board, [fromR, fromC], [toR, toC], promo);
      const nextTurn: PieceColor = prev.turn === 'w' ? 'b' : 'w';
      const check = isKingInCheck(newBoard, nextTurn);
      const hasMoves = collectAllMoves(newBoard, nextTurn).length > 0;
      const checkmate = check && !hasMoves;
      const eg = analyzeEndgame(newBoard);
      const h = hashBoard(newBoard, nextTurn);
      const past = [...(target || piece.type === 'p' ? [] : prev.past || []), h];
      const draw =
        (!check && !hasMoves) ||
        eg.insufficientMaterial ||
        (!checkmate && (past.length > 100 || past.filter((x) => x === h).length >= 3));

      // The other side's piece travels slowly enough to follow it
      const ms = broadcast ? 220 : autoRef.current ? 160 : 750;
      soundFx.playChessSlide();
      if (target) window.setTimeout(() => {
        soundFx.playChessCapture();
        const pal = paletteRef.current;
        const id = tossIdRef.current++;
        const tossEv: CaptureTossEvent = {
          id,
          type: target.type,
          fill: target.color === 'w' ? pal.pieceW : pal.pieceB,
          highlight: target.color === 'w' ? pal.pieceWLight : pal.pieceBLight,
          stroke: target.color === 'w' ? pal.pieceWStroke : pal.pieceBStroke,
          fromR: seen(toR),
          fromC: seen(toC),
          dirX: seen(toC) >= 4 ? 1 : -1,
          startTime: performance.now(),
        };
        setTossEvents((curr) => [...curr.slice(-6), tossEv]);
        window.setTimeout(() => {
          setTossEvents((curr) => curr.filter((e) => e.id !== id));
        }, 820);
      }, ms * 0.9);

      if (checkmate) {
        setAutoMating(false);
        recordMatch('chess', prev.gameMode, prev.difficulty, piece.color === myColorIn(prev.gameMode, prev.first));
        finaleTimerRef.current = window.setTimeout(() => triggerCheckmateFinale(newBoard, nextTurn, [toR, toC]), ms);
      } else if (draw) {
        setAutoMating(false);
        setShowVictoryModal(true);
      } else if (check) {
        soundFx.playCheck();
      }

      const files = 'abcdefgh';
      const notation = `${piece.type.toUpperCase()}${files[fromC]}${8 - fromR}-${files[toC]}${8 - toR}${
        newBoard[toR][toC]?.type !== piece.type ? `=${newBoard[toR][toC]?.type.toUpperCase()}` : ''
      }${
        checkmate ? '#' : check ? '+' : ''
      }`;

      setState((curr) => ({
        ...curr,
        board: newBoard,
        turn: nextTurn,
        history: [...curr.history, notation],
        capturedWhite:
          target && target.color === 'w' ? [...curr.capturedWhite, target.type] : curr.capturedWhite,
        capturedBlack:
          target && target.color === 'b' ? [...curr.capturedBlack, target.type] : curr.capturedBlack,
        lastMove: { from: [fromR, fromC], to: [toR, toC], ms, took: prev.board[toR][toC] },
        isCheck: check,
        isCheckmate: checkmate,
        isDraw: draw,
        past,
      }));

      setSelectedSquare(null);
      setValidMoves([]);

      if (broadcast && prev.gameMode === 'p2p' && btManager.status.connected) {
        btManager.send({ game: 'chess', type: 'MOVE', payload: { fromR, fromC, toR, toC, promo } });
      }
    },
    [triggerCheckmateFinale]
  );

  // Instant Resignation Victory when enemy King is alone & mathematically doomed
  const acceptEnemyResignation = () => {
    const winner: PieceColor = endgame.winningAttacker || 'w';
    const loser: PieceColor = winner === 'w' ? 'b' : 'w';
    setAutoMating(false);
    recordMatch('chess', state.gameMode, state.difficulty, winner === myColor);
    setState((curr) => ({
      ...curr,
      turn: loser,
      isCheckmate: true,
      resignedWinner: winner,
    }));
    triggerCheckmateFinale(state.board, loser);
  };

  // Start cinematic Auto-Mate sequence (boxes in the lone King automatically until real Checkmate!)
  const startAutoMate = () => {
    autoMateVisitedRef.current.clear();
    soundFx.playMatch();
    setAutoMating(true);
  };

  // Listen for incoming P2P chess moves/resets
  useEffect(() => {
    return btManager.listen('chess', (msg) => {
      sides.hear(msg);
      if (msg.type === 'MOVE' && msg.payload) {
        const { fromR, fromC, toR, toC, promo } = msg.payload as {
          promo?: PieceType;
          fromR: number;
          fromC: number;
          toR: number;
          toC: number;
        };
        const cur = stateRef.current;
        // Only a legal move of the friend's own colour, and only on their turn
        if (cur.turn === myColorIn('p2p', cur.first) || cur.board[fromR]?.[fromC]?.color !== cur.turn) return;
        if (!getValidMoves(cur.board, fromR, fromC).some(([r, c]) => r === toR && c === toC)) return;
        applyMoveInternal(fromR, fromC, toR, toC, false, promo);
      } else if (msg.type === 'RESET') {
        clearTable();
        put({ ...newGame(stateRef.current), gameMode: 'p2p' });
      }
    });
  }, [applyMoveInternal]);

  useEffect(() => {
    if (p2pStatus.connected && stateRef.current.gameMode !== 'p2p') {
      clearTable();
      put({ ...newGame(stateRef.current), gameMode: 'p2p' });
    }
  }, [p2pStatus.connected]);

  // Computer opponent turn (speeds up smoothly during cinematic Auto-Mate!)
  useEffect(() => {
    if (state.gameMode === 'computer' && state.turn === cpuColor && !state.isCheckmate && !state.isDraw && !sides.open) {
      const from = performance.now();
      let timer = window.setTimeout(() => {
        const move = chessMove(state.board, cpuColor, state.difficulty, autoMating ? 80 : 700);
        // A computer that answers in a blink cannot be followed: it always takes a little over a second
        if (move) timer = window.setTimeout(() => applyMoveInternal(move.from[0], move.from[1], move.to[0], move.to[1], false), autoMating ? 0 : Math.max(0, 1150 - (performance.now() - from)));
      }, autoMating ? 190 : 350);
      return () => window.clearTimeout(timer);
    }
  }, [
    state.turn,
    state.gameMode,
    cpuColor,
    sides.open,
    state.difficulty,
    state.board,
    state.isCheckmate,
    state.isDraw,
    autoMating,
    applyMoveInternal,
  ]);

  // Auto-Mate Solver Turn Loop (automatically corners and checkmates the bare enemy King!)
  useEffect(() => {
    if (!autoMating || state.isCheckmate || state.isDraw) return;
    const targetAttacker = endgame.winningAttacker;
    if (!targetAttacker) {
      setAutoMating(false);
      return;
    }
    // In computer mode, play White automatically; in local mode, play both sides automatically to demonstrate mate!
    if (state.gameMode === 'computer' && state.turn !== targetAttacker) return;

    const timer = window.setTimeout(() => {
      const h = hashBoard(state.board, state.turn);
      autoMateVisitedRef.current.set(h, (autoMateVisitedRef.current.get(h) || 0) + 1);

      const move =
        state.turn === targetAttacker
          ? pickAutoMateMove(state.board, targetAttacker, autoMateVisitedRef.current, CHESS_MOVE_OPS)
          : chessMove(state.board, state.turn, 'best', 80);
      if (move) {
        applyMoveInternal(move.from[0], move.from[1], move.to[0], move.to[1], false);
      } else {
        setAutoMating(false);
      }
    }, 260);

    return () => window.clearTimeout(timer);
  }, [autoMating, state.turn, state.board, state.isCheckmate, state.isDraw, state.gameMode, endgame.winningAttacker, applyMoveInternal]);

  const handleSquareClick = (r: number, c: number) => {
    if (state.isCheckmate || state.isDraw || autoMating || promotion) return;
    if (state.gameMode === 'computer' && state.turn === cpuColor) return;
    if (state.gameMode === 'p2p') {
      if (!p2pStatus.connected || state.turn !== myColor) return;
    }

    const clicked = state.board[r][c];
    if (selectedSquare) {
      if (validMoves.some(([tr, tc]) => tr === r && tc === c)) {
        if (state.board[selectedSquare[0]][selectedSquare[1]]?.type === 'p' && (r === 0 || r === 7)) {
          setPromotion({ from: selectedSquare, to: [r, c] });
          return;
        }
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
      soundFx.playChessSelect();
      setSelectedSquare([r, c]);
      setValidMoves(getValidMoves(state.board, r, c, true));
    } else {
      setSelectedSquare(null);
      setValidMoves([]);
    }
  };

  const resetGame = (broadcast = true) => {
    soundFx.playChessSlide();
    clearTable();
    autoMateVisitedRef.current.clear();
    put(newGame(stateRef.current));
    if (broadcast && state.gameMode === 'p2p' && btManager.status.connected) {
      btManager.send({ game: 'chess', type: 'RESET' });
    }
  };

  // On easy you may take your move back, together with the answer to it
  const back = state.history.length - (state.turn === myColor ? 2 : 1);
  const canUndo = useMemo(
    () => state.gameMode === 'computer' && state.difficulty === 'easy' && !state.isCheckmate && !state.isDraw && back >= first - 1 && hashBoard(replay(state.history).board, state.turn) === hashBoard(state.board, state.turn),
    [state, back, first]
  );
  const undo = () => {
    if (!canUndo || autoMating) return;
    soundFx.playChessSlide();
    clearTable();
    put({ ...state, ...replay(state.history.slice(0, back)) });
  };

  const own = palette.id === 'custom', called = (c: string, n: number) => COLOURS[c]?.[ar ? 0 : 1] || (ar ? `لاعب ${n}` : `Side ${n}`);
  const side1Name = own ? called(palette.pieceW, 1) : ar ? palette.side1Ar : palette.side1En;
  const side2Name = own ? called(palette.pieceB, 2) : ar ? palette.side2Ar : palette.side2En;
  const winningSideColor: PieceColor = state.resignedWinner || (state.turn === 'w' ? 'b' : 'w');
  const winningSideLabel = winningSideColor === 'w' ? side1Name : side2Name;

  const iLost = state.isCheckmate && state.gameMode !== 'local' && (state.resignedWinner || (state.turn === 'w' ? 'b' : 'w')) !== myColor;

  // Dynamic Camera Zoom Origin directly on the trapped enemy King during Checkmate Finale!
  const zoomTransform = finale
    ? {
        transform: 'scale(2.15)',
        transformOrigin: `${(finale.kingC + 0.5) * 12.5}% ${(finale.kingR + 0.5) * 12.5}%`,
      }
    : {
        transform: 'scale(1)',
        transformOrigin: '50% 50%',
      };

  // The guest plays black and sees the board from their own side.
  const rows = guestView ? [7, 6, 5, 4, 3, 2, 1, 0] : [0, 1, 2, 3, 4, 5, 6, 7];

  const canOfferAutoMate =
    !state.isCheckmate &&
    !state.isDraw &&
    state.gameMode !== 'p2p' &&
    endgame.bareKingColor !== null &&
    endgame.winningAttacker !== null &&
    (state.gameMode === 'local' || endgame.winningAttacker === myColor);

  return (
    <div className="flex flex-col gap-3 text-sm max-w-2xl mx-auto w-full select-none" dir={ar ? 'rtl' : 'ltr'}>
      {/* Mode & Controls Toolbar */}
      <div className="arcade-panel flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-2xl text-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => resetGame(true)}
            className="arcade-btn-primary flex items-center gap-1 px-2.5 py-1.5 rounded-xl font-black cursor-pointer"
          >
            <Play className="w-3.5 h-3.5" />
            <span>{ar ? 'لعبة جديدة' : 'New Game'}</span>
          </button>

          <button
            type="button"
            onClick={() => { setState((p) => ({ ...p, gameMode: 'computer' })); sides.setOpen(true); }}
            className={`px-2.5 py-1.5 rounded-xl font-bold flex items-center gap-1 cursor-pointer ${
              state.gameMode === 'computer' ? 'arcade-btn-primary' : 'arcade-btn'
            }`}
          >
            <Monitor className="w-3.5 h-3.5" />
            <span>{ar ? 'ضد الكمبيوتر' : 'vs CPU'}</span>
          </button>

          <button
            type="button"
            onClick={() => { setState((p) => ({ ...p, gameMode: 'local' })); sides.setOpen(true); }}
            className={`px-2.5 py-1.5 rounded-xl font-bold flex items-center gap-1 cursor-pointer ${
              state.gameMode === 'local' ? 'arcade-btn-primary' : 'arcade-btn'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>{ar ? 'لاعبان' : '2P'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setState((p) => ({ ...p, gameMode: 'p2p' }));
              if (!p2pStatus.connected && onOpenP2P) onOpenP2P();
            }}
            className={`px-2.5 py-1.5 rounded-xl font-bold flex items-center gap-1 cursor-pointer ${
              state.gameMode === 'p2p' ? 'arcade-btn-primary' : 'arcade-btn'
            }`}
          >
            <Link2 className="w-3.5 h-3.5" />
            <span>{ar ? 'واي فاي' : 'Wi-Fi'}</span>
          </button>
        </div>

        <Sides ar={ar} sides={sides} now={now} mode={state.gameMode === 'computer' ? 'cpu' : state.gameMode} button="arcade-btn px-2.5 py-1.5 rounded-xl font-bold" />
        <button
          type="button"
          onClick={() => {
            soundFx.playChessSelect();
            setShowColorPanel((v) => !v);
          }}
          className="arcade-btn px-2.5 py-1.5 rounded-xl font-bold flex items-center gap-1.5 cursor-pointer"
          title={ar ? 'تخصيص ألوان الرقعة والحجارة' : 'Customize board & piece colors'}
        >
          <Palette className="w-3.5 h-3.5 arcade-accent" />
          <span>{ar ? 'الرقعة' : 'Board'}</span>
        </button>
      </div>

      {/* Difficulty Selector + Turn Telemetry */}
      <div className="arcade-panel flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-2xl text-xs">
        {state.gameMode === 'computer' ? (
          <div className="flex items-center gap-1.5">
            <span className="arcade-muted font-bold">{ar ? 'المستوى:' : 'AI:'}</span>
            {(['easy', 'medium', 'hard'] as Difficulty[]).map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => {
                  soundFx.playChessSelect();
                  setState((p) => ({ ...p, difficulty: d }));
                }}
                className={`px-2.5 py-0.5 rounded-lg font-bold text-[11px] cursor-pointer ${
                  state.difficulty === d ? 'arcade-btn-primary' : 'arcade-btn'
                }`}
              >
                {d === 'easy' ? (ar ? 'سهل' : 'Easy') : d === 'medium' ? (ar ? 'متوسط' : 'Medium') : ar ? 'صعب' : 'Hard'}
              </button>
            ))}
            {state.difficulty === 'easy' && (
              <button type="button" data-undo onClick={undo} disabled={!canUndo || autoMating} className="arcade-btn flex items-center gap-1 px-3 py-1.5 ms-1 rounded-xl font-extrabold cursor-pointer disabled:opacity-40">
                <Undo2 className="w-4 h-4" />
                <span>{ar ? 'تراجع' : 'Undo'}</span>
              </button>
            )}
          </div>
        ) : state.gameMode === 'p2p' ? (
          <div className="text-[11px] font-bold">
            {p2pStatus.connected
              ? `${ar ? 'متصل' : 'Linked'} · ${ar ? 'أنت تلعب بـ' : 'You are'} ${
                  myColor === 'b' ? side2Name : side1Name
                }`
              : ar
                ? 'اضغط "واي فاي" لربط متصفح آخر'
                : 'Click "P2P" to link another device'}
          </div>
        ) : (
          <div className="text-[11px] arcade-muted font-bold">{ar ? 'مباراة محلية على نفس الجهاز' : 'Local 2-Player Match'}</div>
        )}

        <div className="flex items-center gap-2 font-black">
          <span
            className="w-4 h-4 rounded-full border-2 inline-block shadow"
            style={{
              backgroundColor: state.turn === 'w' ? palette.pieceW : palette.pieceB,
              borderColor: state.turn === 'w' ? palette.pieceWLight : palette.pieceBLight,
            }}
          />
          <span>
            {ar ? 'الدور:' : 'Turn:'}{' '}
            {state.turn === 'w' ? side1Name : side2Name}
            {state.gameMode === 'computer' && ` (${state.turn === cpuColor ? (ar ? 'الكمبيوتر' : 'CPU') : ar ? 'إنت' : 'You'})`}
          </span>
          {state.isCheck && !state.isCheckmate && (
            <span className="px-2 py-0.5 rounded-full bg-red-500/20 text-red-400 border border-red-400/50 font-black animate-pulse">
              {ar ? 'كش!' : 'CHECK!'}
            </span>
          )}
        </div>
      </div>

      {/* Bare-King Forced-Win Auto-Mate Banner! (Never chase a lone King for 30 minutes!) */}
      {canOfferAutoMate && (
        <div
          className="rounded-2xl p-3 border-2 flex flex-wrap items-center justify-between gap-2.5 text-xs shadow-lg"
          style={{
            background:
              'linear-gradient(135deg, rgba(245,158,11,0.18) 0%, rgba(15,23,42,0.92) 100%)',
            borderColor: '#f59e0b',
          }}
        >
          <div className="flex items-center gap-2 min-w-0">
            <Crown className="w-5 h-5 text-amber-400 shrink-0 animate-bounce" />
            <div>
              <div className="font-black text-amber-300">
                {ar ? 'ملك الخصم وحيد وخاسر حتماً!' : 'Enemy King is Alone & Doomed!'}
              </div>
              <div className="text-[11px] opacity-85">
                {autoMating
                  ? ar
                    ? 'جاري حصار الملك تلقائياً نحو الكش مات...'
                    : 'Auto-boxing the lone King into Checkmate...'
                  : ar
                    ? 'بدل ملاحقته يدوياً، دع المحرك يحاصره تلقائياً ويسحقه أو اقبل استسلامه فوراً!'
                    : 'Skip the chase — let the engine box him into Checkmate or accept instant surrender!'}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            {autoMating ? (
              <button
                type="button"
                onClick={() => setAutoMating(false)}
                className="arcade-btn px-3 py-1.5 rounded-xl font-black flex items-center gap-1.5 cursor-pointer"
              >
                <Square className="w-3.5 h-3.5 fill-current" />
                <span>{ar ? 'إيقاف' : 'Stop'}</span>
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={startAutoMate}
                  className="arcade-btn-primary px-3 py-1.5 rounded-xl font-black flex items-center gap-1.5 cursor-pointer shadow"
                >
                  <Zap className="w-3.5 h-3.5 fill-current" />
                  <span>{ar ? 'حاصره تلقائياً (كش مات 🎬)' : 'Auto-Mate Finale 🎬'}</span>
                </button>
                <button
                  type="button"
                  onClick={acceptEnemyResignation}
                  className="arcade-btn px-3 py-1.5 rounded-xl font-extrabold flex items-center gap-1.5 cursor-pointer"
                >
                  <Flag className="w-3.5 h-3.5 text-amber-400" />
                  <span>{ar ? 'استسلام فوري' : 'Instant Win'}</span>
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {/* Modern Luxury Color & Piece Palette Customizer */}
      {showColorPanel && (
        <div className="arcade-panel rounded-2xl p-3 space-y-3 text-xs">
          <div className="flex flex-wrap items-center gap-1.5">
            {CHESS_PALETTES.map((pr) => {
              const active = palette.id === pr.id;
              return (
                <button
                  key={pr.id}
                  type="button"
                  onClick={() => {
                    soundFx.playChessSelect();
                    setPalette(pr);
                  }}
                  className={`px-2.5 py-1.5 rounded-xl flex items-center gap-1.5 text-[11px] font-bold cursor-pointer ${
                    active ? 'arcade-btn-primary shadow' : 'arcade-btn'
                  }`}
                >
                  <span className="inline-flex items-center gap-0.5">
                    <span className="w-3 h-3 rounded-full border border-black/30" style={{ backgroundColor: pr.pieceW }} />
                    <span className="w-3 h-3 rounded-full border border-black/30" style={{ backgroundColor: pr.pieceB }} />
                  </span>
                  <span>{ar ? pr.labelAr : pr.labelEn}</span>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
            {[
              { key: 'pieceW', labelEn: 'Side 1 Color', labelAr: 'لون حجارة 1', val: palette.pieceW },
              { key: 'pieceB', labelEn: 'Side 2 Color', labelAr: 'لون حجارة 2', val: palette.pieceB },
              { key: 'light', labelEn: 'Light Tile', labelAr: 'مربع فاتح', val: palette.light },
              { key: 'dark', labelEn: 'Dark Tile', labelAr: 'مربع غامق', val: palette.dark },
            ].map((item) => (
              <label
                key={item.key}
                className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl border border-[var(--arcade-border)] cursor-pointer font-bold"
              >
                <span>{ar ? item.labelAr : item.labelEn}</span>
                <input
                  type="color"
                  value={item.val}
                  onChange={(e) => {
                    const hex = e.target.value;
                    setPalette((curr) => {
                      const next = { ...curr, id: 'custom', [item.key]: hex };
                      if (item.key === 'pieceW') {
                        next.pieceWLight = shiftHex(hex, 0.55);
                        next.pieceWStroke = shiftHex(hex, -0.65);
                      } else if (item.key === 'pieceB') {
                        next.pieceBLight = shiftHex(hex, 0.55);
                        next.pieceBStroke = shiftHex(hex, -0.65);
                      }
                      return next;
                    });
                  }}
                  className="w-6 h-5 bg-transparent border-0 cursor-pointer"
                />
              </label>
            ))}
          </div>
        </div>
      )}

      {/* Captured Pieces Trophy Tray */}
      <div className="arcade-panel flex items-center justify-between px-3 py-1.5 rounded-xl text-xs gap-2" dir="ltr">
        <div className="flex items-center gap-1 flex-wrap min-h-[22px]">
          <span className="arcade-muted text-[10px] font-bold me-1">{side1Name}:</span>
          {state.capturedBlack.length === 0 ? (
            <span className="opacity-35">—</span>
          ) : (
            state.capturedBlack.map((t, i) => (
              <span key={i} className="w-5 h-5 inline-flex items-center justify-center">
                <ChessPiece3DSVG
                  type={t}
                  fill={palette.pieceB}
                  highlight={palette.pieceBLight}
                  stroke={palette.pieceBStroke}
                  sizeClass="w-5 h-5"
                />
              </span>
            ))
          )}
        </div>
        <div className="flex items-center gap-1 flex-wrap min-h-[22px]">
          <span className="arcade-muted text-[10px] font-bold me-1">{side2Name}:</span>
          {state.capturedWhite.length === 0 ? (
            <span className="opacity-35">—</span>
          ) : (
            state.capturedWhite.map((t, i) => (
              <span key={i} className="w-5 h-5 inline-flex items-center justify-center">
                <ChessPiece3DSVG
                  type={t}
                  fill={palette.pieceW}
                  highlight={palette.pieceWLight}
                  stroke={palette.pieceWStroke}
                  sizeClass="w-5 h-5"
                />
              </span>
            ))
          )}
        </div>
      </div>

      {/* Sculpted 3D Beveled Chessboard with Cinematic Zoom Camera & Physics FX Canvas */}
      <div className="flex justify-center" dir="ltr">
        <div
          className="relative p-2 sm:p-3 rounded-2xl shadow-2xl border-2 overflow-hidden"
          style={{
            backgroundColor: palette.frame,
            borderColor: 'var(--arcade-border-strong)',
            boxShadow: '0 24px 50px -12px rgba(0,0,0,0.68)',
          }}
        >
          {/* Zoomable Camera Rig */}
          <div
            className="relative w-[312px] sm:w-[448px] h-[312px] sm:h-[448px] rounded-lg overflow-hidden transition-transform duration-700 ease-out"
            style={zoomTransform}
          >
            <div
              className="grid grid-cols-8 grid-rows-8 w-full h-full"
            >
              {rows.map((r) =>
                rows.map((c) => {
                  const sq = state.board[r][c];
                  const isDark = (r + c) % 2 === 1;
                  const isSelected = selectedSquare && selectedSquare[0] === r && selectedSquare[1] === c;
                  const isValidMove = validMoves.some(([mr, mc]) => mr === r && mc === c);
                  const isLastFrom = state.lastMove?.from[0] === r && state.lastMove?.from[1] === c;
                  const isLastTo = state.lastMove?.to[0] === r && state.lastMove?.to[1] === c;
                  const l = state.lastMove, ms = { '--ms': `${l?.ms || 1}ms` } as React.CSSProperties;
                  const isKingInDanger =
                    state.isCheck && sq?.type === 'k' && sq.color === state.turn;
                  const isTrappedFinaleKing =
                    finale && finale.kingR === seen(r) && finale.kingC === seen(c);
                  const isFinaleAttacker =
                    finale && finale.attackerR === seen(r) && finale.attackerC === seen(c);

                  return (
                    <button
                      key={`${r}-${c}`}
                      type="button"
                      onClick={() => handleSquareClick(r, c)}
                      style={{
                        backgroundColor: isTrappedFinaleKing
                          ? '#991b1b'
                          : isFinaleAttacker
                            ? '#ca8a04'
                            : isDark
                              ? palette.dark
                              : palette.light,
                        boxShadow: isLastFrom || isLastTo
                          ? 'inset 0 0 0 3px #facc15e6, inset 0 0 0 60px #facc154d'
                          : isKingInDanger
                            ? 'inset 0 0 14px rgba(239,68,68,0.85)'
                            : undefined,
                      }}
                      className={`relative flex items-center justify-center transition-colors duration-150 cursor-pointer ${
                        isSelected ? 'ring-3 ring-inset ring-amber-300 z-10' : isLastTo ? 'z-10' : ''
                      }`}
                      data-last={isLastFrom || isLastTo || undefined}
                    >
                      {/* Subtle 3D square sheen */}
                      <span
                        className="pointer-events-none absolute inset-0"
                        style={{
                          background:
                            'linear-gradient(135deg, rgba(255,255,255,0.08) 0%, transparent 55%, rgba(0,0,0,0.12) 100%)',
                        }}
                      />

                      {seen(c) === 0 && (
                        <span
                          className="absolute top-0.5 left-1 text-[9px] font-black opacity-55 pointer-events-none"
                          style={{ color: isDark ? palette.light : palette.dark }}
                        >
                          {8 - r}
                        </span>
                      )}
                      {seen(r) === 7 && (
                        <span
                          className="absolute bottom-0.5 right-1 text-[9px] font-black opacity-55 pointer-events-none"
                          style={{ color: isDark ? palette.light : palette.dark }}
                        >
                          {'abcdefgh'[c]}
                        </span>
                      )}

                      {isValidMove && (
                        <div
                          className={`absolute rounded-full pointer-events-none z-10 ${
                            sq
                              ? 'w-[88%] h-[88%] border-[3px] border-amber-300 shadow-[0_0_10px_rgba(251,191,36,0.75)]'
                              : 'w-3.5 h-3.5 bg-amber-300/90 shadow-[0_0_8px_rgba(251,191,36,0.75)]'
                          }`}
                        />
                      )}

                      {isLastTo && l?.took && (
                        <div key={`x${state.history.length}`} className="pp-gone absolute inset-0 flex items-center justify-center" style={ms}>
                          <ChessPiece3DSVG
                            type={l.took.type}
                            fill={l.took.color === 'w' ? palette.pieceW : palette.pieceB}
                            highlight={l.took.color === 'w' ? palette.pieceWLight : palette.pieceBLight}
                            stroke={l.took.color === 'w' ? palette.pieceWStroke : palette.pieceBStroke}
                          />
                        </div>
                      )}
                      {sq && !(isTrappedFinaleKing && kingShattered) && (
                        <div
                          key={isLastTo ? state.history.length : 0}
                          style={isLastTo && l ? { ...ms, '--dx': `${(seen(l.from[1]) - seen(c)) * 100}%`, '--dy': `${(seen(l.from[0]) - seen(r)) * 100}%` } as React.CSSProperties : undefined}
                          className={`relative w-full h-full flex items-center justify-center transition-all duration-200 ${isLastTo ? 'pp-slide' : ''} ${
                            isSelected ? '-translate-y-1 scale-110' : ''
                          } ${isTrappedFinaleKing ? 'animate-pulse' : ''}`}
                        >
                          <ChessPiece3DSVG
                            type={sq.type}
                            fill={sq.color === 'w' ? palette.pieceW : palette.pieceB}
                            highlight={sq.color === 'w' ? palette.pieceWLight : palette.pieceBLight}
                            stroke={sq.color === 'w' ? palette.pieceWStroke : palette.pieceBStroke}
                          />
                        </div>
                      )}
                    </button>
                  );
                })
              )}
            </div>

            {promotion && (
              <div className="absolute inset-0 z-30 flex items-center justify-center gap-2 bg-black/65">
                {(['q', 'r', 'b', 'n'] as PieceType[]).map((t) => (
                  <button
                    key={t}
                    type="button"
                    aria-label={t}
                    onClick={() => {
                      const { from, to } = promotion;
                      setPromotion(null);
                      applyMoveInternal(from[0], from[1], to[0], to[1], true, t);
                    }}
                    className="arcade-btn w-14 h-16 rounded-2xl p-1 cursor-pointer"
                  >
                    <ChessPiece3DSVG
                      type={t}
                      fill={state.turn === 'w' ? palette.pieceW : palette.pieceB}
                      highlight={state.turn === 'w' ? palette.pieceWLight : palette.pieceBLight}
                      stroke={state.turn === 'w' ? palette.pieceWStroke : palette.pieceBStroke}
                    />
                  </button>
                ))}
              </div>
            )}

            {/* 60fps Canvas Capture-Toss + Checkmate Laser Lock & Crown Shatter FX */}
            <ChessFXCanvas
              tossEvents={tossEvents}
              finale={finale}
              onShatterMoment={() => {
                setKingShattered(true);
                if (iLost) soundFx.playGameOver();
                else soundFx.playChessShatter();
              }}
            />
          </div>

          {/* Dramatic Checkmate Banner overlay during Camera Zoom */}
          {finale && !showVictoryModal && (
            <div className="pointer-events-none absolute inset-x-0 bottom-3 z-40 flex justify-center px-3">
              <div
                className={`px-4 py-1.5 rounded-2xl border-2 text-xs sm:text-sm font-black shadow-2xl ${iLost ? '' : 'animate-bounce'}`}
                style={{
                  backgroundColor: 'rgba(15, 10, 20, 0.92)',
                  borderColor: iLost ? '#8fa3b8' : '#facc15',
                  color: iLost ? '#cbd5e1' : '#fef08a',
                }}
              >
                {ar
                  ? `♛ كش مات! سقط الملك — انتصار ${winningSideLabel}!`
                  : `♛ CHECKMATE! KING FALLEN — ${winningSideLabel} WINS!`}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Move History */}
      {state.history.length > 0 && (
        <div
          className="arcade-panel flex items-center gap-1.5 overflow-x-auto px-3 py-1.5 rounded-xl text-[11px]"
          dir="ltr"
        >
          <span className="arcade-muted shrink-0 font-bold">{ar ? 'السجل:' : 'Moves:'}</span>
          {state.history.slice(-10).map((m, i) => (
            <span key={i} className="px-1.5 py-0.5 rounded bg-black/25 shrink-0 font-num font-bold">
              {m}
            </span>
          ))}
        </div>
      )}

      {/* Checkmate Victory Overlay (appears cleanly right after the 2.15s Zoom & Crown Shatter Finale!) */}
      {showVictoryModal && state.isCheckmate && iLost && (
        <Defeat gameId="chess" headline={ar ? 'كش مات، خسرت هالمرة' : 'Checkmate, you lost'} onReplay={() => resetGame(true)} replayLabel={ar ? 'مباراة جديدة' : 'New Game'} />
      )}
      {showVictoryModal && state.isCheckmate && !iLost && (
        <VictoryOverlay
          gameId="chess"
          headline={ar ? 'كش مات ملكي! ♛' : 'ROYAL CHECKMATE! ♛'}
          score={state.gameMode === 'computer' ? { easy: 100, medium: 200, hard: 300 }[state.difficulty] : undefined}
          subline={
            state.resignedWinner
              ? ar
                ? `استسلم الملك المحاصر — فاز ${winningSideLabel}`
                : `Doomed King Surrendered — ${winningSideLabel} Wins`
              : ar
                ? `سقط الملك — فاز ${winningSideLabel}`
                : `King Shattered — ${winningSideLabel} Wins`
          }
          onReplay={() => resetGame(true)}
          replayLabel={ar ? 'مباراة جديدة' : 'New Game'}
        />
      )}

      {showVictoryModal && state.isDraw && !state.isCheckmate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 text-center">
          <div className="arcade-mother-board rounded-3xl p-6 max-w-sm w-full shadow-2xl space-y-3">
            <Trophy className="w-12 h-12 mx-auto arcade-accent" />
            <h3 className="text-xl font-black">{ar ? 'تعادل!' : 'Draw / Stalemate!'}</h3>
            <p className="text-xs arcade-muted">
              {endgame.insufficientMaterial
                ? ar
                  ? 'لا توجد قطع كافية لإماتة الملك.'
                  : 'Insufficient material to force checkmate.'
                : ar
                  ? 'لا توجد حركات قانونية متاحة.'
                  : 'No legal moves remaining.'}
            </p>
            <button
              type="button"
              onClick={() => resetGame(true)}
              className="arcade-btn-primary w-full py-2.5 rounded-xl text-sm font-black cursor-pointer"
            >
              {ar ? 'مباراة جديدة' : 'New Game'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
