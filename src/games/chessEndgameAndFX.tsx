/**
 * Modern 3D Chess Palettes, Sculpted Vector Pieces, Forced-Win Bare-King Auto-Mate Solver,
 * and 60fps Capture-Toss + Cinematic Checkmate Crown-Shatter FX Engine (zero external images).
 */

import React, { useEffect, useRef } from 'react';
import type { BoardSquare, PieceColor, PieceType } from './ChessGame';

export interface ChessPalette {
  id: string;
  labelEn: string;
  labelAr: string;
  side1En: string;
  side1Ar: string;
  side2En: string;
  side2Ar: string;
  light: string;
  dark: string;
  frame: string;
  pieceW: string;       // Primary fill for Side 1 ('w')
  pieceWLight: string;  // Specular highlight
  pieceWStroke: string; // Deep rim shadow
  pieceB: string;       // Primary fill for Side 2 ('b')
  pieceBLight: string;  // Specular highlight
  pieceBStroke: string; // Deep rim shadow
}

export const CHESS_PALETTES: readonly ChessPalette[] = [
  {
    id: 'royal',
    labelEn: 'Gold vs Sapphire',
    labelAr: 'ذهب × ياقوت أزرق',
    side1En: 'Gold',
    side1Ar: 'الذهبي',
    side2En: 'Sapphire',
    side2Ar: 'الأزرق',
    light: '#cbd5e1',
    dark: '#1e293b',
    frame: '#0f172a',
    pieceW: '#f59e0b',
    pieceWLight: '#fef08a',
    pieceWStroke: '#451a03',
    pieceB: '#0284c7',
    pieceBLight: '#7dd3fc',
    pieceBStroke: '#082f49',
  },
  {
    id: 'emerald_ruby',
    labelEn: 'Emerald vs Ruby',
    labelAr: 'زمرد × روبي',
    side1En: 'Emerald',
    side1Ar: 'الزمردي',
    side2En: 'Ruby',
    side2Ar: 'الروبي',
    light: '#e5dfd5',
    dark: '#222733',
    frame: '#14171f',
    pieceW: '#10b981',
    pieceWLight: '#a7f3d0',
    pieceWStroke: '#022c22',
    pieceB: '#e11d48',
    pieceBLight: '#fda4af',
    pieceBStroke: '#4c0519',
  },
  {
    id: 'cyber_amber',
    labelEn: 'Cyan vs Blaze',
    labelAr: 'فيروزي × برتقالي',
    side1En: 'Cyan',
    side1Ar: 'الفيروزي',
    side2En: 'Blaze',
    side2Ar: 'البرتقالي',
    light: '#334155',
    dark: '#0f172a',
    frame: '#020617',
    pieceW: '#14b8a6',
    pieceWLight: '#99f6e4',
    pieceWStroke: '#042f2e',
    pieceB: '#ea580c',
    pieceBLight: '#fed7aa',
    pieceBStroke: '#431407',
  },
  {
    id: 'amethyst_rose',
    labelEn: 'Amethyst vs Rose',
    labelAr: 'بنفسجي × وردي',
    side1En: 'Rose Gold',
    side1Ar: 'الوردي',
    side2En: 'Amethyst',
    side2Ar: 'البنفسجي',
    light: '#e2d9f3',
    dark: '#2b234a',
    frame: '#17112b',
    pieceW: '#f472b6',
    pieceWLight: '#fce7f3',
    pieceWStroke: '#500724',
    pieceB: '#7c3aed',
    pieceBLight: '#ddd6fe',
    pieceBStroke: '#2e1065',
  },
  {
    id: 'walnut',
    labelEn: 'Classic Wood',
    labelAr: 'خشب فاخر',
    side1En: 'Ivory',
    side1Ar: 'العاجي',
    side2En: 'Bronze',
    side2Ar: 'البرونزي',
    light: '#e6caa1',
    dark: '#7c4e29',
    frame: '#3d2210',
    pieceW: '#fef3c7',
    pieceWLight: '#ffffff',
    pieceWStroke: '#451a03',
    pieceB: '#44403c',
    pieceBLight: '#a8a29e',
    pieceBStroke: '#0c0a09',
  },
];

/** Sculpted 3D Metallic/Crystal SVG Chess Pieces (zero flat Unicode text!) */
interface ChessPiece3DProps {
  type: PieceType;
  fill: string;
  highlight: string;
  stroke: string;
  sizeClass?: string;
}

export const ChessPiece3DSVG: React.FC<ChessPiece3DProps> = ({
  type,
  fill,
  highlight,
  stroke,
  sizeClass = 'w-[84%] h-[84%]',
}) => {
  const gradId = `cp3d_${type}_${fill.replace(/[^a-z0-9]/gi, '')}`;
  return (
    <svg
      viewBox="0 0 48 48"
      className={`${sizeClass} drop-shadow-[0_4px_4px_rgba(0,0,0,0.52)] pointer-events-none select-none`}
    >
      <defs>
        <linearGradient id={gradId} x1="0.15" y1="0.05" x2="0.88" y2="0.95">
          <stop offset="0%" stopColor={highlight} />
          <stop offset="45%" stopColor={fill} />
          <stop offset="100%" stopColor={stroke} />
        </linearGradient>
      </defs>

      {/* Subtle 3D contact shadow ellipse */}
      <ellipse cx="24" cy="43.5" rx="14" ry="2.6" fill="rgba(0,0,0,0.34)" />

      {type === 'p' && (
        <g fill={`url(#${gradId})`} stroke={stroke} strokeWidth="1.9" strokeLinejoin="round">
          <circle cx="24" cy="15.5" r="6.2" />
          <path d="M18.5,23.5 C19.5,21.5 28.5,21.5 29.5,23.5 L27.5,26.5 C30,30.5 32.5,34 34,37.5 L14,37.5 C15.5,34 18,30.5 20.5,26.5 Z" />
          <rect x="11.5" y="37.5" width="25" height="4.8" rx="2.2" />
          <circle cx="22.2" cy="13.6" r="1.6" fill={highlight} stroke="none" opacity="0.75" />
        </g>
      )}

      {type === 'r' && (
        <g fill={`url(#${gradId})`} stroke={stroke} strokeWidth="1.9" strokeLinejoin="round">
          <path d="M13,9 L17.5,9 L17.5,13.5 L21.5,13.5 L21.5,9 L26.5,9 L26.5,13.5 L30.5,13.5 L30.5,9 L35,9 L35,18.5 L31.5,21.5 L32.5,35.5 L35.5,38 L12.5,38 L15.5,35.5 L16.5,21.5 L13,18.5 Z" />
          <rect x="10.5" y="38" width="27" height="4.5" rx="2" />
          <line x1="16" y1="19.5" x2="32" y2="19.5" stroke={highlight} strokeWidth="1.4" opacity="0.65" />
        </g>
      )}

      {type === 'n' && (
        <g fill={`url(#${gradId})`} stroke={stroke} strokeWidth="1.9" strokeLinejoin="round">
          <path d="M14,37.5 C14.5,31.5 17.5,27 20.5,23.5 C17,24.5 14,25.5 12,23.5 C10.8,22 11.5,19 14,17 L19.5,12.5 L18.5,8.5 L24,10.5 C31.5,11 36,16.5 35.5,25.5 C35.2,30.5 34.5,34.5 35.5,37.5 Z" />
          <rect x="10.5" y="37.5" width="27" height="4.8" rx="2.2" />
          <circle cx="20.5" cy="15.5" r="1.4" fill={stroke} stroke="none" />
          <path d="M25,14 Q31,17 31,26" fill="none" stroke={highlight} strokeWidth="1.6" strokeLinecap="round" opacity="0.65" />
        </g>
      )}

      {type === 'b' && (
        <g fill={`url(#${gradId})`} stroke={stroke} strokeWidth="1.9" strokeLinejoin="round">
          <circle cx="24" cy="8.2" r="2.6" />
          <path d="M24,11 C17.5,15.5 15.5,22 18.5,28 L15,37.5 L33,37.5 L29.5,28 C32.5,22 30.5,15.5 24,11 Z" />
          <path d="M21.5,17.5 L26.5,22.5 M26.5,17.5 L21.5,22.5" stroke={highlight} strokeWidth="1.9" strokeLinecap="round" opacity="0.85" />
          <rect x="11" y="37.5" width="26" height="4.8" rx="2.2" />
        </g>
      )}

      {type === 'q' && (
        <g fill={`url(#${gradId})`} stroke={stroke} strokeWidth="1.8" strokeLinejoin="round">
          <circle cx="9.5" cy="14" r="2.3" />
          <circle cx="16.8" cy="10.2" r="2.3" />
          <circle cx="24" cy="8.5" r="2.6" />
          <circle cx="31.2" cy="10.2" r="2.3" />
          <circle cx="38.5" cy="14" r="2.3" />
          <path d="M10.5,16.5 L16.2,26 L17.4,13 L22.2,25 L24,11.5 L25.8,25 L30.6,13 L31.8,26 L37.5,16.5 L34,37.5 L14,37.5 Z" />
          <rect x="11" y="37.5" width="26" height="4.8" rx="2.2" />
          <line x1="15.5" y1="32.5" x2="32.5" y2="32.5" stroke={highlight} strokeWidth="1.5" opacity="0.7" />
        </g>
      )}

      {type === 'k' && (
        <g fill={`url(#${gradId})`} stroke={stroke} strokeWidth="1.85" strokeLinejoin="round">
          {/* Royal Cross */}
          <path d="M22.2,4.5 L25.8,4.5 L25.8,8.2 L29.2,8.2 L29.2,11.5 L25.8,11.5 L25.8,15.5 L22.2,15.5 L22.2,11.5 L18.8,11.5 L18.8,8.2 L22.2,8.2 Z" />
          {/* Sculpted Imperial Crown Body */}
          <path d="M12.5,20.5 C12.5,15.5 18.5,14.5 24,18.2 C29.5,14.5 35.5,15.5 35.5,20.5 C35.5,25.5 32.5,31.5 33.5,37.5 L14.5,37.5 C15.5,31.5 12.5,25.5 12.5,20.5 Z" />
          <rect x="11" y="37.5" width="26" height="4.8" rx="2.2" />
          <line x1="15.5" y1="31.5" x2="32.5" y2="31.5" stroke={highlight} strokeWidth="1.6" opacity="0.78" />
        </g>
      )}
    </svg>
  );
};

// =========================================================================
// FORCED-WIN BARE-KING ENDGAME ANALYZER & AUTO-MATE SOLVER
// =========================================================================

export interface ChessMoveOps {
  collectAllMoves: (board: BoardSquare[][], color: PieceColor) => { from: [number, number]; to: [number, number] }[];
  applySimpleMove: (board: BoardSquare[][], from: [number, number], to: [number, number]) => BoardSquare[][];
  isKingInCheck: (board: BoardSquare[][], color: PieceColor) => boolean;
  findKing: (board: BoardSquare[][], color: PieceColor) => [number, number] | null;
}

export interface EndgameStatus {
  insufficientMaterial: boolean;
  bareKingColor: PieceColor | null;       // Which side has ONLY their bare King left
  winningAttacker: PieceColor | null;     // Side with mathematically guaranteed checkmate material
}

export function hashBoard(board: BoardSquare[][], turn: PieceColor): string {
  let out = turn + '|';
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const sq = board[r][c];
      out += sq ? (sq.color === 'w' ? sq.type.toUpperCase() : sq.type) : '.';
    }
  }
  return out;
}

function hasGuaranteedMatingMaterial(
  pieces: Array<{ type: PieceType; r: number; c: number }>
): boolean {
  let queens = 0;
  let rooks = 0;
  let pawns = 0;
  let knights = 0;
  const bishopColors = new Set<number>();

  for (const p of pieces) {
    if (p.type === 'q') queens++;
    else if (p.type === 'r') rooks++;
    else if (p.type === 'p') pawns++;
    else if (p.type === 'n') knights++;
    else if (p.type === 'b') bishopColors.add((p.r + p.c) % 2);
  }

  if (queens > 0 || rooks > 0 || pawns > 0) return true;
  if (bishopColors.size >= 2) return true; // Opposite-color bishops
  if (bishopColors.size >= 1 && knights >= 1) return true; // Bishop + Knight
  if (knights >= 3) return true;
  return false;
}

/**
 * Inspects the board to detect:
 *  1) Automatic Insufficient Material draws (K vs K, K+N vs K, K+B vs K)
 *  2) Bare-King Doomed Endgames where one side only has a lone King and the other side
 *     has guaranteed mating material (Q, R, P, B+B, B+N) -> enables 1-tap Auto-Mate!
 */
export function analyzeEndgame(board: BoardSquare[][]): EndgameStatus {
  const white: Array<{ type: PieceType; r: number; c: number }> = [];
  const black: Array<{ type: PieceType; r: number; c: number }> = [];

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const sq = board[r][c];
      if (!sq) continue;
      if (sq.color === 'w') white.push({ type: sq.type, r, c });
      else black.push({ type: sq.type, r, c });
    }
  }

  const wNonKing = white.filter((p) => p.type !== 'k');
  const bNonKing = black.filter((p) => p.type !== 'k');

  // Strict insufficient material check (no pawns, rooks, queens, and at most 1 minor piece total)
  if (
    !hasGuaranteedMatingMaterial(white) &&
    !hasGuaranteedMatingMaterial(black) &&
    wNonKing.length <= 1 &&
    bNonKing.length <= 1
  ) {
    return { insufficientMaterial: true, bareKingColor: null, winningAttacker: null };
  }

  if (black.length === 1 && hasGuaranteedMatingMaterial(white)) {
    return { insufficientMaterial: false, bareKingColor: 'b', winningAttacker: 'w' };
  }
  if (white.length === 1 && hasGuaranteedMatingMaterial(black)) {
    return { insufficientMaterial: false, bareKingColor: 'w', winningAttacker: 'b' };
  }

  return { insufficientMaterial: false, bareKingColor: null, winningAttacker: null };
}

/** Mop-up endgame evaluation driving a lone enemy King into the corner without stalemating */
function evaluateMopUp(
  board: BoardSquare[][],
  attacker: PieceColor,
  defender: PieceColor,
  ops: ChessMoveOps
): number {
  const defMoves = ops.collectAllMoves(board, defender);
  const inCheck = ops.isKingInCheck(board, defender);

  if (defMoves.length === 0) {
    if (inCheck) return 1_000_000; // CHECKMATE!
    return -900_000; // NEVER STALEMATE!
  }

  const myKing = ops.findKing(board, attacker);
  const oppKing = ops.findKing(board, defender);
  if (!myKing || !oppKing) return 0;

  let material = 0;
  let pawnProgress = 0;
  const vals: Record<PieceType, number> = { p: 180, n: 320, b: 340, r: 550, q: 1100, k: 0 };

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const sq = board[r][c];
      if (!sq) continue;
      if (sq.color === attacker) {
        material += vals[sq.type];
        if (sq.type === 'p') {
          const rankAdv = attacker === 'w' ? 7 - r : r;
          pawnProgress += rankAdv * rankAdv * 22;
        }
      } else {
        material -= vals[sq.type];
      }
    }
  }

  // Distance of defender's King from board center (push toward edge & corners!)
  const oppCenterDist = Math.abs(oppKing[0] - 3.5) + Math.abs(oppKing[1] - 3.5);
  const edgeBonus =
    (oppKing[0] === 0 || oppKing[0] === 7 ? 75 : 0) +
    (oppKing[1] === 0 || oppKing[1] === 7 ? 75 : 0);

  // Bring attacker's King close to cut off escape squares (opposition!)
  const kingDist = Math.abs(myKing[0] - oppKing[0]) + Math.abs(myKing[1] - oppKing[1]);

  // Shrink defender's legal mobility (fewer escape squares -> closer to mate!)
  const mobilityPenalty = -defMoves.length * 48;

  return (
    material * 4 +
    pawnProgress +
    oppCenterDist * 65 +
    edgeBonus +
    (14 - kingDist) * 34 +
    mobilityPenalty +
    (inCheck ? 18 : 0)
  );
}

/**
 * Picks the sharpest legal move to rapidly box-in and checkmate a lone bare King!
 * Uses Mate-in-1 -> Forced Mate-in-2 -> 2-ply Mop-Up Minimax with anti-stalemate & anti-repetition.
 */
export function pickAutoMateMove(
  board: BoardSquare[][],
  attacker: PieceColor,
  visitedHashes: Map<string, number>,
  ops: ChessMoveOps
): { from: [number, number]; to: [number, number] } | null {
  const defender: PieceColor = attacker === 'w' ? 'b' : 'w';
  const myMoves = ops.collectAllMoves(board, attacker);
  if (myMoves.length === 0) return null;

  // 1. Instant Mate-in-1 check
  for (const m of myMoves) {
    const b1 = ops.applySimpleMove(board, m.from, m.to);
    if (ops.isKingInCheck(b1, defender) && ops.collectAllMoves(b1, defender).length === 0) {
      return m;
    }
  }

  // 2. 2-ply Minimax (automatically detects forced Mate-in-2 AND avoids losing any piece or stalemating!)
  let bestMove = myMoves[0];
  let bestScore = -Infinity;

  for (const m of myMoves) {
    const b1 = ops.applySimpleMove(board, m.from, m.to);
    const defMoves = ops.collectAllMoves(b1, defender);
    const inCheck1 = ops.isKingInCheck(b1, defender);

    if (defMoves.length === 0) {
      if (inCheck1) return m;
      continue; // Skip stalemate move!
    }

    const h1 = hashBoard(b1, defender);
    const repeatCount = visitedHashes.get(h1) || 0;
    const repeatPenalty = repeatCount * 1200;

    // Assume defender picks the reply that minimizes our best follow-up!
    let worstForUs = Infinity;
    for (const dm of defMoves) {
      const b2 = ops.applySimpleMove(b1, dm.from, dm.to);
      // Check if we have Mate-in-1 after defender's reply dm
      const replies = ops.collectAllMoves(b2, attacker);
      let bestReplyVal = -Infinity;
      for (const rm of replies) {
        const b3 = ops.applySimpleMove(b2, rm.from, rm.to);
        const defMoves3 = ops.collectAllMoves(b3, defender);
        if (defMoves3.length === 0 && ops.isKingInCheck(b3, defender)) {
          bestReplyVal = 900_000;
          break;
        }
        const val = evaluateMopUp(b3, attacker, defender, ops);
        if (val > bestReplyVal) bestReplyVal = val;
      }
      if (bestReplyVal < worstForUs) worstForUs = bestReplyVal;
      if (worstForUs < bestScore + repeatPenalty) break; // alpha-beta cutoff
    }

    const total = worstForUs - repeatPenalty + (Math.random() * 6 - 3);
    if (total > bestScore) {
      bestScore = total;
      bestMove = m;
    }
  }

  return bestMove;
}

// =========================================================================
// 60FPS CANVAS CAPTURE-TOSS & CINEMATIC CHECKMATE SHATTER OVERLAY
// =========================================================================

export interface CaptureTossEvent {
  id: number;
  type: PieceType;
  fill: string;
  highlight: string;
  stroke: string;
  fromR: number;
  fromC: number;
  dirX: number; // toss direction left/right
  startTime: number;
}

export interface CheckmateFinaleData {
  kingR: number;
  kingC: number;
  kingFill: string;
  kingHighlight: string;
  kingStroke: string;
  attackerR: number;
  attackerC: number;
  attackerType: PieceType;
  attackerFill: string;
  attackerHighlight: string;
  attackerStroke: string;
  startTime: number;
}

interface Shard3D {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  rot: number;
  vrot: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
  kind: 'shard' | 'spark' | 'ring' | 'crown';
}

interface ChessFXCanvasProps {
  tossEvents: CaptureTossEvent[];
  finale: CheckmateFinaleData | null;
  onShatterMoment?: () => void;
}

const PIECE_UNICODE_SILHOUETTE: Record<PieceType, string> = {
  k: '♚',
  q: '♛',
  r: '♜',
  b: '♝',
  n: '♞',
  p: '♟',
};

export const ChessFXCanvas: React.FC<ChessFXCanvasProps> = ({
  tossEvents,
  finale,
  onShatterMoment,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const shardsRef = useRef<Shard3D[]>([]);
  const processedTossIds = useRef<Set<number>>(new Set());
  const shatteredStartRef = useRef<number>(0);

  const propsRef = useRef({ tossEvents, finale, onShatterMoment });
  propsRef.current = { tossEvents, finale, onShatterMoment };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;

    const tick = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const W = rect.width;
      const H = rect.height;
      const targetW = Math.max(100, Math.round(W * dpr));
      const targetH = Math.max(100, Math.round(H * dpr));
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, W, H);

      const cellW = W / 8;
      const cellH = H / 8;
      const now = performance.now();
      const { tossEvents: activeTosses, finale: activeFinale, onShatterMoment: onShatter } = propsRef.current;

      // Spawn sparks for newly captured pieces
      for (const ev of activeTosses) {
        if (!processedTossIds.current.has(ev.id)) {
          processedTossIds.current.add(ev.id);
          const cx = (ev.fromC + 0.5) * cellW;
          const cy = (ev.fromR + 0.5) * cellH;
          shardsRef.current.push({
            x: cx,
            y: cy,
            vx: 0,
            vy: 0,
            size: cellW * 0.65,
            rot: 0,
            vrot: 0,
            color: ev.highlight,
            alpha: 0.9,
            life: 0,
            maxLife: 0.42,
            kind: 'ring',
          });
          for (let i = 0; i < 14; i++) {
            const ang = Math.random() * Math.PI * 2;
            const spd = 60 + Math.random() * 140;
            shardsRef.current.push({
              x: cx,
              y: cy,
              vx: Math.cos(ang) * spd,
              vy: Math.sin(ang) * spd - 45,
              size: 2.5 + Math.random() * 3.5,
              rot: Math.random() * Math.PI,
              vrot: (Math.random() - 0.5) * 14,
              color: i % 2 === 0 ? ev.highlight : ev.fill,
              alpha: 1,
              life: 0,
              maxLife: 0.48 + Math.random() * 0.25,
              kind: 'spark',
            });
          }
        }
      }

      // 1. Render 3D Parabolic Flying Captured Pieces ("زت الحجر"!)
      for (const ev of activeTosses) {
        const t = (now - ev.startTime) / 760;
        if (t < 0 || t > 1) continue;

        const startX = (ev.fromC + 0.5) * cellW;
        const startY = (ev.fromR + 0.5) * cellH;
        const dx = ev.dirX * (W * 0.48) * t;
        const arcY = -Math.sin(t * Math.PI) * (H * 0.34) + t * t * (H * 0.22);
        const px = startX + dx;
        const py = startY + arcY;
        const scale = 1.0 + Math.sin(t * Math.PI) * 0.65 - t * 0.3;
        const rot = ev.dirX * t * Math.PI * 3.4;
        const alpha = t < 0.72 ? 1 : Math.max(0, 1 - (t - 0.72) / 0.28);

        // Ground shadow sweeping underneath the flying piece
        ctx.save();
        ctx.globalAlpha = alpha * 0.32;
        ctx.fillStyle = '#000000';
        ctx.beginPath();
        ctx.ellipse(startX + dx * 0.85, startY + t * 24, cellW * 0.28, cellH * 0.12, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        // Spinning 3D tossed piece
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(px, py);
        ctx.rotate(rot);
        ctx.scale(scale, scale);
        ctx.font = `bold ${Math.round(cellW * 0.78)}px serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineWidth = 3;
        ctx.strokeStyle = ev.stroke;
        ctx.strokeText(PIECE_UNICODE_SILHOUETTE[ev.type], 0, 0);
        ctx.fillStyle = ev.fill;
        ctx.fillText(PIECE_UNICODE_SILHOUETTE[ev.type], 0, 0);
        ctx.restore();
      }

      // 2. Render Cinematic Checkmate Zoom Lock-On, Lunge Strike & Crown Shatter!
      if (activeFinale) {
        const elapsed = (now - activeFinale.startTime) / 1000;
        const kx = (activeFinale.kingC + 0.5) * cellW;
        const ky = (activeFinale.kingR + 0.5) * cellH;
        const ax = (activeFinale.attackerC + 0.5) * cellW;
        const ay = (activeFinale.attackerR + 0.5) * cellH;

        // Dramatic Spotlight Vignette focusing strictly on the trapped King
        const vig = ctx.createRadialGradient(kx, ky, cellW * 0.45, kx, ky, W * 0.82);
        vig.addColorStop(0, 'rgba(0,0,0,0)');
        vig.addColorStop(0.55, 'rgba(10,5,15,0.45)');
        vig.addColorStop(1, 'rgba(5,2,10,0.82)');
        ctx.fillStyle = vig;
        ctx.fillRect(0, 0, W, H);

        // Phase 1 (0..0.55s): Golden-Crimson Targeting Lock & Energy Strike Beam
        if (elapsed < 0.62) {
          const p = Math.min(1, elapsed / 0.55);
          // Rotating crimson-gold targeting ring around trapped King
          ctx.save();
          ctx.translate(kx, ky);
          ctx.rotate(elapsed * 4.5);
          ctx.strokeStyle = '#ef4444';
          ctx.lineWidth = 2.6;
          ctx.setLineDash([7, 5]);
          ctx.beginPath();
          ctx.arc(0, 0, cellW * (0.78 - p * 0.24), 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();

          // Blazing strike beam shooting from Attacker -> Trapped King
          const bx = ax + (kx - ax) * p;
          const by = ay + (ky - ay) * p;
          const grad = ctx.createLinearGradient(ax, ay, bx, by);
          grad.addColorStop(0, activeFinale.attackerHighlight);
          grad.addColorStop(1, '#ef4444');
          ctx.strokeStyle = grad;
          ctx.lineWidth = 4.5;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(ax, ay);
          ctx.lineTo(bx, by);
          ctx.stroke();

          // Glowing strike orb tip
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(bx, by, 6, 0, Math.PI * 2);
          ctx.fill();
        }

        // Trigger King Shatter Explosion at t = 0.55s!
        if (elapsed >= 0.55 && shatteredStartRef.current !== activeFinale.startTime) {
          shatteredStartRef.current = activeFinale.startTime;
          onShatter?.();

          // Triple expanding impact shockwaves
          for (let r = 0; r < 3; r++) {
            shardsRef.current.push({
              x: kx,
              y: ky,
              vx: 0,
              vy: 0,
              size: cellW * (1.1 + r * 0.55),
              rot: 0,
              vrot: 0,
              color: r === 0 ? '#ffffff' : r === 1 ? '#facc15' : '#ef4444',
              alpha: 0.95,
              life: -r * 0.06,
              maxLife: 0.65,
              kind: 'ring',
            });
          }

          // 42 spinning 3D triangular metallic shards of the defeated King!
          const shardColors = [
            activeFinale.kingHighlight,
            activeFinale.kingFill,
            activeFinale.kingStroke,
            '#facc15',
            '#ef4444',
          ];
          for (let i = 0; i < 42; i++) {
            const ang = Math.random() * Math.PI * 2;
            const spd = 70 + Math.random() * 220;
            shardsRef.current.push({
              x: kx + (Math.random() - 0.5) * 12,
              y: ky + (Math.random() - 0.5) * 12,
              vx: Math.cos(ang) * spd,
              vy: Math.sin(ang) * spd - 90,
              size: 4 + Math.random() * 7.5,
              rot: Math.random() * Math.PI * 2,
              vrot: (Math.random() - 0.5) * 18,
              color: shardColors[i % shardColors.length],
              alpha: 1,
              life: 0,
              maxLife: 1.15 + Math.random() * 0.55,
              kind: 'shard',
            });
          }

          // Pop the Golden Crown high into the air & tumble!
          shardsRef.current.push({
            x: kx,
            y: ky - 6,
            vx: (kx > W * 0.5 ? -1 : 1) * 48,
            vy: -195,
            size: cellW * 0.55,
            rot: 0,
            vrot: 7.5,
            color: '#facc15',
            alpha: 1,
            life: 0,
            maxLife: 1.7,
            kind: 'crown',
          });
        }

        // Brief blinding impact flash right at t = 0.55..0.72s
        if (elapsed >= 0.55 && elapsed < 0.75) {
          const flash = 1 - (elapsed - 0.55) / 0.2;
          ctx.fillStyle = `rgba(255, 250, 220, ${flash * 0.55})`;
          ctx.fillRect(0, 0, W, H);
        }
      }

      // 3. Update & Render Shards, Sparks, Shockwaves & Tumbling Crown
      const dt = 1 / 60;
      const alive: Shard3D[] = [];
      for (const s of shardsRef.current) {
        s.life += dt;
        if (s.life < 0) {
          alive.push(s);
          continue;
        }
        if (s.life >= s.maxLife) continue;
        alive.push(s);

        const t = s.life / s.maxLife;
        if (s.kind === 'ring') {
          ctx.save();
          ctx.globalAlpha = (1 - t) * s.alpha;
          ctx.strokeStyle = s.color;
          ctx.lineWidth = Math.max(1, 4.2 * (1 - t));
          ctx.beginPath();
          ctx.arc(s.x, s.y, s.size * (0.2 + t * 1.1), 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
          continue;
        }

        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.vy += (s.kind === 'crown' ? 420 : 340) * dt;
        s.rot += s.vrot * dt;

        ctx.save();
        ctx.globalAlpha = Math.max(0, (1 - t * 0.88) * s.alpha);
        ctx.translate(s.x, s.y);
        ctx.rotate(s.rot);

        if (s.kind === 'crown') {
          // Drawn 3D Golden Crown tumbling through the air!
          const sc = s.size * 0.04;
          ctx.scale(sc, sc);
          ctx.fillStyle = '#facc15';
          ctx.strokeStyle = '#78350f';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(-12, 8);
          ctx.lineTo(-14, -6);
          ctx.lineTo(-5, 1);
          ctx.lineTo(0, -10);
          ctx.lineTo(5, 1);
          ctx.lineTo(14, -6);
          ctx.lineTo(12, 8);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        } else if (s.kind === 'shard') {
          ctx.fillStyle = s.color;
          ctx.beginPath();
          ctx.moveTo(0, -s.size);
          ctx.lineTo(s.size * 0.8, s.size * 0.65);
          ctx.lineTo(-s.size * 0.7, s.size * 0.5);
          ctx.closePath();
          ctx.fill();
        } else {
          ctx.fillStyle = s.color;
          ctx.beginPath();
          ctx.arc(0, 0, s.size * (1 - t * 0.5), 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
      shardsRef.current = alive;

      ctx.restore();
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className="absolute inset-0 w-full h-full pointer-events-none z-30"
    />
  );
};
