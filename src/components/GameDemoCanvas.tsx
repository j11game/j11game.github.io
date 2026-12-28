import React, { useEffect, useRef } from 'react';
import { ArcadeGameId } from '../types/arcade';

interface GameDemoCanvasProps {
  gameId: ArcadeGameId;
  paused?: boolean;
  resetSignal?: number;
}

interface Palette {
  bg: string;
  surface: string;
  surfaceAlt: string;
  primary: string;
  primaryInk: string;
  text: string;
  muted: string;
  chessLight: string;
  chessDark: string;
  pieceW: string;
  pieceB: string;
  cardFace: string;
  cardRed: string;
  cardBlack: string;
  cardBack: string;
}

function readPalette(): Palette {
  const s = getComputedStyle(document.body);
  const v = (name: string, fallback: string) => s.getPropertyValue(name).trim() || fallback;
  return {
    bg: v('--arcade-bg', '#0f1d1a'),
    surface: v('--arcade-surface', '#162925'),
    surfaceAlt: v('--arcade-surface-alt', '#1e3731'),
    primary: v('--arcade-primary', '#e5b96f'),
    primaryInk: v('--arcade-primary-ink', '#1a1206'),
    text: v('--arcade-text', '#f3efe6'),
    muted: v('--arcade-muted', '#9eb6ae'),
    chessLight: v('--chess-light', '#e7decb'),
    chessDark: v('--chess-dark', '#355e53'),
    pieceW: v('--chess-piece-w', '#fcf9f2'),
    pieceB: v('--chess-piece-b', '#13211e'),
    cardFace: v('--card-face', '#fffdf8'),
    cardRed: v('--card-red', '#c2332f'),
    cardBlack: v('--card-black', '#172723'),
    cardBack: v('--card-back', '#1f423a'),
  };
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

/**
 * Pure-code 60fps interactive visual demo engine for all 16 games.
 * Teaches each game's core rule in ~4 seconds with zero text walls.
 */
export const GameDemoCanvas: React.FC<GameDemoCanvasProps> = ({ gameId, paused = false, resetSignal = 0 }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const startRef = useRef<number>(0);

  useEffect(() => {
    startRef.current = performance.now();
  }, [gameId, resetSignal]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = 320;
    const H = 200;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    ctx.scale(dpr, dpr);

    let rafId = 0;
    const prefersReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    let frozenT = 1.6;
    startRef.current = performance.now();

    const drawFrame = (t: number) => {
      const p = readPalette();
      ctx.clearRect(0, 0, W, H);
      // Soft dark recessed stage
      const grad = ctx.createLinearGradient(0, 0, W, H);
      grad.addColorStop(0, p.surfaceAlt);
      grad.addColorStop(1, p.bg);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, H);

      // Subtle pixel grid
      ctx.fillStyle = 'rgba(255,255,255,0.035)';
      for (let x = 0; x < W; x += 16) ctx.fillRect(x, 0, 1, H);
      for (let y = 0; y < H; y += 16) ctx.fillRect(0, y, W, 1);

      renderDemo(ctx, gameId, t, W, H, p);
    };

    if (prefersReduced || paused) {
      drawFrame(frozenT);
      return;
    }

    const tick = (now: number) => {
      const t = (now - startRef.current) / 1000;
      frozenT = t;
      drawFrame(t);
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);

    return () => cancelAnimationFrame(rafId);
  }, [gameId, paused, resetSignal]);

  return (
    <canvas
      ref={canvasRef}
      className="w-full aspect-[16/10] rounded-xl block"
      style={{
        border: '1px solid var(--arcade-border-strong)',
        boxShadow: 'inset 0 2px 10px rgba(0,0,0,0.4)',
      }}
    />
  );
};

function drawIsoSlab(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  w: number,
  d: number,
  h: number,
  top: string,
  left: string,
  right: string
) {
  ctx.fillStyle = left;
  ctx.beginPath();
  ctx.moveTo(cx - w, cy);
  ctx.lineTo(cx, cy + d);
  ctx.lineTo(cx, cy + d + h);
  ctx.lineTo(cx - w, cy + h);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = right;
  ctx.beginPath();
  ctx.moveTo(cx + w, cy);
  ctx.lineTo(cx, cy + d);
  ctx.lineTo(cx, cy + d + h);
  ctx.lineTo(cx + w, cy + h);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = top;
  ctx.beginPath();
  ctx.moveTo(cx, cy - d);
  ctx.lineTo(cx + w, cy);
  ctx.lineTo(cx, cy + d);
  ctx.lineTo(cx - w, cy);
  ctx.closePath();
  ctx.fill();
}

function drawTapRing(ctx: CanvasRenderingContext2D, x: number, y: number, phase: number, color: string) {
  if (phase < 0 || phase > 1) return;
  ctx.save();
  ctx.globalAlpha = 1 - phase;
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(x, y, 8 + phase * 18, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

function renderDemo(
  ctx: CanvasRenderingContext2D,
  id: ArcadeGameId,
  t: number,
  W: number,
  H: number,
  p: Palette
) {
  const cyc = t % 4.5;

  switch (id) {
    case 'stack': {
      // Base tower
      drawIsoSlab(ctx, 160, 148, 52, 20, 16, '#2dd4bf', '#0d9488', '#115e59');
      drawIsoSlab(ctx, 160, 132, 46, 18, 16, '#34d399', '#059669', '#065f46');
      drawIsoSlab(ctx, 160, 116, 40, 16, 16, '#a3e635', '#65a30d', '#3f6212');
      // Sliding top slab drops at cyc = 2.0
      if (cyc < 2.0) {
        const slide = Math.sin(cyc * Math.PI * 1.4) * 58;
        drawIsoSlab(ctx, 160 + slide, 92, 36, 14, 15, '#facc15', '#ca8a04', '#854d0e');
        drawTapRing(ctx, 160, 92, (cyc - 1.55) / 0.45, p.primary);
      } else {
        const dropP = Math.min(1, (cyc - 2.0) / 0.35);
        const y = 92 + dropP * 8;
        drawIsoSlab(ctx, 154, y, 32, 13, 15, '#facc15', '#ca8a04', '#854d0e');
        // Sliced chip falling off right side
        const fall = Math.max(0, cyc - 2.25);
        const fx = 192 + fall * 22;
        const fy = 100 + fall * fall * 90;
        ctx.save();
        ctx.translate(fx, fy);
        ctx.rotate(fall * 1.6);
        ctx.fillStyle = '#fb923c';
        ctx.fillRect(-8, -6, 16, 12);
        ctx.restore();
        if (dropP >= 1 && cyc < 3.1) {
          drawTapRing(ctx, 154, 100, (cyc - 2.35) / 0.75, '#fde047');
        }
      }
      break;
    }

    case 'game2048': {
      const bx = 92, by = 32, bs = 136, gap = 6, cs = (bs - gap * 5) / 4;
      roundRect(ctx, bx, by, bs, bs, 10);
      ctx.fillStyle = '#2a241e';
      ctx.fill();
      for (let r = 0; r < 4; r++) {
        for (let c = 0; c < 4; c++) {
          roundRect(ctx, bx + gap + c * (cs + gap), by + gap + r * (cs + gap), cs, cs, 5);
          ctx.fillStyle = 'rgba(255,255,255,0.08)';
          ctx.fill();
        }
      }
      const drawTile = (c: number, r: number, val: string, bg: string, fg: string, sc = 1) => {
        const cx = bx + gap + c * (cs + gap) + cs / 2;
        const cy = by + gap + r * (cs + gap) + cs / 2;
        ctx.save();
        ctx.translate(cx, cy);
        ctx.scale(sc, sc);
        roundRect(ctx, -cs / 2, -cs / 2, cs, cs, 5);
        ctx.fillStyle = bg;
        ctx.fill();
        ctx.fillStyle = fg;
        ctx.font = '800 13px monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(val, 0, 1);
        ctx.restore();
      };

      const phase = t % 4.0;
      if (phase < 1.3) {
        const s = Math.min(1, Math.max(0, (phase - 0.35) / 0.45));
        drawTile(0 + s * 1.0, 1, '2', '#eee4da', '#776e65');
        drawTile(2 - s * 1.0, 1, '2', '#eee4da', '#776e65');
        drawTile(1, 2, '4', '#ede0c8', '#776e65');
      } else if (phase < 2.6) {
        const pop = 1 + Math.sin(Math.min(1, (phase - 1.3) / 0.3) * Math.PI) * 0.22;
        const s2 = Math.min(1, Math.max(0, (phase - 1.8) / 0.45));
        drawTile(1, 1 + s2, '4', '#ede0c8', '#776e65', pop);
        drawTile(1, 2, '4', '#ede0c8', '#776e65');
      } else {
        const pop2 = 1 + Math.sin(Math.min(1, (phase - 2.6) / 0.35) * Math.PI) * 0.26;
        drawTile(1, 2, '8', '#f2b179', '#fff', pop2);
      }
      // Swipe cue arrow
      ctx.fillStyle = p.primary;
      ctx.font = '700 22px sans-serif';
      ctx.textAlign = 'center';
      if (phase < 1.3) ctx.fillText('→', 52, 100);
      else if (phase < 2.6) ctx.fillText('↓', 268, 100);
      else ctx.fillText('✓', 268, 100);
      break;
    }

    case 'air_hockey': {
      // Horizontal rink
      roundRect(ctx, 26, 24, 268, 152, 18);
      ctx.fillStyle = '#0b1f2d';
      ctx.fill();
      ctx.strokeStyle = p.primary;
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.setLineDash([5, 5]);
      ctx.strokeStyle = 'rgba(125,211,252,0.45)';
      ctx.beginPath();
      ctx.moveTo(160, 24);
      ctx.lineTo(160, 176);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.arc(160, 100, 28, 0, Math.PI * 2);
      ctx.stroke();
      // Goals
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(22, 68, 8, 64);
      ctx.fillStyle = '#fb7185';
      ctx.fillRect(290, 68, 8, 64);
      // Puck motion
      const u = (t * 0.85) % 2;
      const ping = u < 1 ? u : 2 - u;
      const px = 64 + ping * 194;
      const py = 100 + Math.sin(t * 4.2) * 44;
      // Strikers track puck Y
      const leftY = 100 + Math.sin(t * 4.2 - 0.3) * 38;
      const rightY = 100 + Math.sin(t * 4.2 + 0.3) * 38;
      const drawMallet = (x: number, y: number, col: string) => {
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.arc(x, y, 16, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.arc(x, y, 7, 0, Math.PI * 2);
        ctx.fill();
      };
      drawMallet(54, leftY, '#38bdf8');
      drawMallet(266, rightY, '#fb7185');
      // Puck + trail
      ctx.fillStyle = 'rgba(253,230,138,0.28)';
      ctx.beginPath();
      ctx.arc(px - (u < 1 ? 10 : -10), py, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.arc(px, py, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2;
      ctx.stroke();
      break;
    }

    case 'breakout': {
      const bCols = ['#f43f5e', '#fb923c', '#facc15', '#34d399'];
      const phase = t % 4.0;
      for (let r = 0; r < 4; r++) {
        for (let c = 0; c < 6; c++) {
          if (r === 3 && c === 2 && phase > 1.2) continue;
          if (r === 3 && c === 3 && phase > 2.6) continue;
          roundRect(ctx, 32 + c * 43, 24 + r * 18, 39, 13, 3);
          ctx.fillStyle = bCols[r];
          ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,0.3)';
          ctx.fillRect(34 + c * 43, 26 + r * 18, 35, 3);
        }
      }
      const bx = 160 + Math.sin(t * 2.1) * 76;
      const by = 128 - Math.abs(Math.sin(t * 2.9)) * 42;
      // Paddle follows ball
      roundRect(ctx, bx - 32, 166, 64, 12, 6);
      ctx.fillStyle = p.primary;
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.4)';
      roundRect(ctx, bx - 26, 168, 52, 3, 1.5);
      ctx.fill();
      // Ball
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(bx, by, 7, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'sudoku': {
      const bx = 88, by = 24, size = 144, cs = size / 4;
      roundRect(ctx, bx, by, size, size, 8);
      ctx.fillStyle = p.cardFace;
      ctx.fill();
      const phase = t % 4.0;
      const grid = [
        ['1', '2', '3', '4'],
        ['3', '4', '1', '2'],
        ['2', '1', '', '3'],
        ['4', '3', '2', '1'],
      ];
      // Highlight row/col of target (2,2)
      ctx.fillStyle = 'rgba(15,118,110,0.16)';
      ctx.fillRect(bx, by + cs * 2, size, cs);
      ctx.fillRect(bx + cs * 2, by, cs, size);
      // Dividers
      ctx.strokeStyle = 'rgba(15,23,42,0.25)';
      ctx.lineWidth = 1;
      for (let i = 1; i < 4; i++) {
        ctx.beginPath();
        ctx.moveTo(bx + i * cs, by);
        ctx.lineTo(bx + i * cs, by + size);
        ctx.moveTo(bx, by + i * cs);
        ctx.lineTo(bx + size, by + i * cs);
        ctx.stroke();
      }
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(bx + size / 2, by);
      ctx.lineTo(bx + size / 2, by + size);
      ctx.moveTo(bx, by + size / 2);
      ctx.lineTo(bx + size, by + size / 2);
      ctx.stroke();
      ctx.font = '800 18px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (let r = 0; r < 4; r++) {
        for (let c = 0; c < 4; c++) {
          const val = grid[r][c];
          if (val) {
            ctx.fillStyle = '#0f172a';
            ctx.fillText(val, bx + c * cs + cs / 2, by + r * cs + cs / 2 + 1);
          }
        }
      }
      // Show conflict then solution in (2,2)
      if (phase > 0.7 && phase < 2.0) {
        ctx.fillStyle = '#ef4444';
        ctx.fillText('2', bx + 2.5 * cs, by + 2.5 * cs + 1);
      } else if (phase >= 2.0) {
        ctx.fillStyle = '#10b981';
        ctx.fillText('4', bx + 2.5 * cs, by + 2.5 * cs + 1);
        drawTapRing(ctx, bx + 2.5 * cs, by + 2.5 * cs, (phase - 2.0) / 0.8, '#10b981');
      }
      break;
    }

    case 'flow': {
      const bx = 88, by = 24, cs = 36;
      roundRect(ctx, bx - 6, by - 6, cs * 4 + 12, cs * 4 + 12, 10);
      ctx.fillStyle = '#0e1726';
      ctx.fill();
      for (let r = 0; r < 4; r++) {
        for (let c = 0; c < 4; c++) {
          roundRect(ctx, bx + c * cs + 2, by + r * cs + 2, cs - 4, cs - 4, 4);
          ctx.fillStyle = 'rgba(255,255,255,0.05)';
          ctx.fill();
        }
      }
      const center = (c: number, r: number) => [bx + c * cs + cs / 2, by + r * cs + cs / 2];
      const drawPath = (pts: [number, number][], prog: number, color: string) => {
        if (prog <= 0) return;
        const total = pts.length - 1;
        const seg = Math.min(total, prog * total);
        ctx.strokeStyle = color;
        ctx.lineWidth = 10;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        const [sx, sy] = center(pts[0][0], pts[0][1]);
        ctx.moveTo(sx, sy);
        for (let i = 1; i <= Math.floor(seg); i++) {
          const [px, py] = center(pts[i][0], pts[i][1]);
          ctx.lineTo(px, py);
        }
        if (seg < total) {
          const i = Math.floor(seg);
          const f = seg - i;
          const [x1, y1] = center(pts[i][0], pts[i][1]);
          const [x2, y2] = center(pts[i + 1][0], pts[i + 1][1]);
          ctx.lineTo(x1 + (x2 - x1) * f, y1 + (y2 - y1) * f);
        }
        ctx.stroke();
      };
      const phase = t % 4.5;
      drawPath([[0, 0], [0, 1], [0, 2], [1, 2], [2, 2]], Math.min(1, phase / 1.4), '#f43f5e');
      drawPath([[1, 0], [2, 0], [3, 0], [3, 1]], Math.min(1, Math.max(0, (phase - 1.2) / 1.2)), '#38bdf8');
      drawPath([[3, 2], [3, 3], [2, 3], [1, 3], [0, 3]], Math.min(1, Math.max(0, (phase - 2.3) / 1.2)), '#34d399');
      const nodes: [number, number, string][] = [
        [0, 0, '#f43f5e'], [2, 2, '#f43f5e'],
        [1, 0, '#38bdf8'], [3, 1, '#38bdf8'],
        [3, 2, '#34d399'], [0, 3, '#34d399'],
      ];
      nodes.forEach(([c, r, col]) => {
        const [x, y] = center(c, r);
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.arc(x, y, 10, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.5)';
        ctx.beginPath();
        ctx.arc(x - 3, y - 3, 2.5, 0, Math.PI * 2);
        ctx.fill();
      });
      break;
    }

    case 'checkers': {
      const bx = 88, by = 24, cs = 36;
      for (let r = 0; r < 4; r++) {
        for (let c = 0; c < 4; c++) {
          ctx.fillStyle = (r + c) % 2 === 0 ? p.chessLight : p.chessDark;
          ctx.fillRect(bx + c * cs, by + r * cs, cs, cs);
        }
      }
      const phase = t % 3.6;
      const jump = Math.min(1, Math.max(0, (phase - 0.8) / 0.8));
      const mx = bx + (0.5 + jump * 2) * cs;
      const my = by + (2.5 - jump * 2) * cs - Math.sin(jump * Math.PI) * 18;
      // Captured black disc fades
      if (jump < 0.7) {
        ctx.save();
        ctx.globalAlpha = 1 - Math.max(0, (jump - 0.35) / 0.35);
        ctx.fillStyle = '#1e293b';
        ctx.beginPath();
        ctx.arc(bx + 1.5 * cs, by + 1.5 * cs, 12, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      // Red disc hopping
      ctx.fillStyle = '#e11d48';
      ctx.beginPath();
      ctx.arc(mx, my, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#fecdd3';
      ctx.lineWidth = 2;
      ctx.stroke();
      if (jump >= 1) {
        ctx.fillStyle = '#fde047';
        ctx.font = '900 13px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('★', mx, my + 1);
      }
      break;
    }

    case 'connect4': {
      const bx = 76, by = 52, cs = 28;
      roundRect(ctx, bx - 8, by - 8, cs * 6 + 16, cs * 4 + 16, 10);
      ctx.fillStyle = '#1d4ed8';
      ctx.fill();
      const phase = t % 4.0;
      for (let r = 0; r < 4; r++) {
        for (let c = 0; c < 6; c++) {
          ctx.fillStyle = '#0b1838';
          ctx.beginPath();
          ctx.arc(bx + c * cs + cs / 2, by + r * cs + cs / 2, 10.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      const placed: [number, number, string][] = [
        [1, 3, '#fb7185'], [2, 3, '#fb7185'], [3, 3, '#fb7185'],
        [2, 2, '#facc15'], [3, 2, '#facc15'], [4, 3, '#facc15'],
      ];
      placed.forEach(([c, r, col]) => {
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.arc(bx + c * cs + cs / 2, by + r * cs + cs / 2, 10, 0, Math.PI * 2);
        ctx.fill();
      });
      // Dropping 4th winning disc
      const dp = Math.min(1, phase / 0.85);
      const ease = dp * dp;
      const dy = 18 + ease * (by + 3.5 * cs - 18);
      ctx.fillStyle = '#fb7185';
      ctx.beginPath();
      ctx.arc(bx + 4.5 * cs, dy, 10, 0, Math.PI * 2);
      ctx.fill();
      if (phase > 1.2) {
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(bx + 1.5 * cs, by + 3.5 * cs);
        ctx.lineTo(bx + 4.5 * cs, by + 3.5 * cs);
        ctx.stroke();
      }
      break;
    }

    case 'chess': {
      const bx = 88, by = 24, cs = 36;
      for (let r = 0; r < 4; r++) {
        for (let c = 0; c < 4; c++) {
          ctx.fillStyle = (r + c) % 2 === 0 ? p.chessLight : p.chessDark;
          ctx.fillRect(bx + c * cs, by + r * cs, cs, cs);
        }
      }
      const phase = t % 3.6;
      const move = Math.min(1, Math.max(0, (phase - 0.9) / 0.75));
      // L-path dotted guide
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = p.primary;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(bx + 1.5 * cs, by + 3.5 * cs);
      ctx.lineTo(bx + 1.5 * cs, by + 1.5 * cs);
      ctx.lineTo(bx + 2.5 * cs, by + 1.5 * cs);
      ctx.stroke();
      ctx.setLineDash([]);
      // Pawn target
      if (move < 0.95) {
        ctx.fillStyle = p.pieceB;
        ctx.font = '700 24px serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('♟', bx + 2.5 * cs, by + 1.5 * cs);
      }
      // Knight hops L-shape
      const kx = bx + (1.5 + move * 1.0) * cs;
      const ky = by + (3.5 - move * 2.0) * cs - Math.sin(move * Math.PI) * 14;
      ctx.fillStyle = p.pieceW;
      ctx.strokeStyle = p.pieceB;
      ctx.lineWidth = 1.5;
      ctx.font = '700 28px serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.strokeText('♞', kx, ky);
      ctx.fillText('♞', kx, ky);
      break;
    }

    case 'solitaire': {
      const drawCard = (x: number, y: number, rank: string, suit: string, col: string) => {
        roundRect(ctx, x, y, 42, 58, 6);
        ctx.fillStyle = p.cardFace;
        ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,0.22)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.fillStyle = col;
        ctx.font = '900 14px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(rank, x + 21, y + 18);
        ctx.font = '20px sans-serif';
        ctx.fillText(suit, x + 21, y + 44);
      };
      // Foundation slot
      roundRect(ctx, 214, 24, 42, 58, 6);
      ctx.strokeStyle = p.primary;
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 3]);
      ctx.stroke();
      ctx.setLineDash([]);
      // 8 Spade base
      drawCard(72, 68, '8', '♠', p.cardBlack);
      const phase = t % 4.0;
      // Red 7 hops onto Black 8
      const hop = Math.min(1, Math.max(0, (phase - 0.5) / 0.9));
      drawCard(142 - hop * 70, 92 - Math.sin(hop * Math.PI) * 18 + hop * 2, '7', '♥', p.cardRed);
      // Ace zips to foundation
      const zip = Math.min(1, Math.max(0, (phase - 1.9) / 0.9));
      drawCard(214, 118 - zip * 94, 'A', '♠', p.cardBlack);
      break;
    }

    case 'hearts': {
      const cx = 160, cy = 100;
      const phase = t % 4.0;
      const s = Math.min(1, phase / 1.0);
      const drawMini = (x: number, y: number, rank: string, suit: string, col: string) => {
        roundRect(ctx, x - 18, y - 24, 36, 48, 5);
        ctx.fillStyle = p.cardFace;
        ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,0.22)';
        ctx.lineWidth = 1.2;
        ctx.stroke();
        ctx.fillStyle = col;
        ctx.font = '900 12px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(rank, x, y - 7);
        ctx.font = '16px sans-serif';
        ctx.fillText(suit, x, y + 14);
      };
      drawMini(cx - 88 + s * 66, cy, 'Q', '♠', p.cardBlack);
      drawMini(cx + 88 - s * 66, cy, '4', '♥', p.cardRed);
      drawMini(cx, cy - 64 + s * 38, '9', '♥', p.cardRed);
      drawMini(cx, cy + 64 - s * 38, 'K', '♥', p.cardRed);
      if (phase > 1.8) {
        drawTapRing(ctx, cx, cy + 26, (phase - 1.8) / 0.9, '#fb7185');
      }
      break;
    }

    case 'tetris': {
      const ox = 112, oy = 18, cs = 16;
      roundRect(ctx, ox - 4, oy - 4, cs * 6 + 8, cs * 10 + 8, 6);
      ctx.fillStyle = 'rgba(0,0,0,0.4)';
      ctx.fill();
      const base: [number, number, string][] = [
        [0, 9, '#ef4444'], [1, 9, '#ef4444'], [4, 9, '#22c55e'], [5, 9, '#22c55e'],
        [0, 8, '#3b82f6'], [5, 8, '#facc15'],
      ];
      base.forEach(([c, r, col]) => {
        roundRect(ctx, ox + c * cs + 1, oy + r * cs + 1, cs - 2, cs - 2, 2);
        ctx.fillStyle = col;
        ctx.fill();
      });
      const phase = t % 3.8;
      const fallR = Math.min(8, Math.floor((phase / 1.8) * 9));
      // Ghost line
      ctx.strokeStyle = 'rgba(168,85,247,0.55)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(ox + 2 * cs + 1, oy + 9 * cs + 1, cs * 2 - 2, cs - 2);
      // Falling piece fills gap
      const flash = phase > 2.2 && Math.floor(phase * 10) % 2 === 0;
      if (phase < 3.0) {
        const col = flash ? '#fff' : '#a855f7';
        roundRect(ctx, ox + 2 * cs + 1, oy + (fallR + 1) * cs + 1, cs - 2, cs - 2, 2);
        ctx.fillStyle = col;
        ctx.fill();
        roundRect(ctx, ox + 3 * cs + 1, oy + (fallR + 1) * cs + 1, cs - 2, cs - 2, 2);
        ctx.fill();
        if (phase < 2.1) {
          roundRect(ctx, ox + 2 * cs + 1, oy + fallR * cs + 1, cs - 2, cs - 2, 2);
          ctx.fill();
        }
      }
      break;
    }

    case 'plane_shooter': {
      // Scrolling stars
      ctx.fillStyle = 'rgba(255,255,255,0.6)';
      for (let i = 0; i < 14; i++) {
        const sx = (i * 53) % W;
        const sy = (i * 37 + t * 70) % H;
        ctx.fillRect(sx, sy, 2, 2);
      }
      const px = 160 + Math.sin(t * 2.0) * 76;
      // Enemy descending
      const ey = (t * 48) % 120;
      ctx.fillStyle = '#f43f5e';
      ctx.beginPath();
      ctx.moveTo(160, ey + 24);
      ctx.lineTo(142, ey + 4);
      ctx.lineTo(160, ey + 10);
      ctx.lineTo(178, ey + 4);
      ctx.closePath();
      ctx.fill();
      // Laser bolts
      ctx.fillStyle = '#fde047';
      const ly = 150 - ((t * 240) % 150);
      ctx.fillRect(px - 2, ly, 4, 14);
      // Player fighter
      ctx.fillStyle = p.primary;
      ctx.beginPath();
      ctx.moveTo(px, 144);
      ctx.lineTo(px + 20, 174);
      ctx.lineTo(px, 166);
      ctx.lineTo(px - 20, 174);
      ctx.closePath();
      ctx.fill();
      break;
    }

    case 'snake': {
      const path: [number, number][] = [
        [2, 2], [3, 2], [4, 2], [5, 2], [6, 2], [7, 2], [8, 2], [9, 2],
        [9, 3], [9, 4], [9, 5], [8, 5], [7, 5], [6, 5], [5, 5], [4, 5],
        [3, 5], [2, 5], [2, 4], [2, 3],
      ];
      const ox = 72, oy = 32, cs = 16;
      roundRect(ctx, ox - 4, oy - 4, 12 * cs + 8, 8 * cs + 8, 8);
      ctx.fillStyle = '#091f1a';
      ctx.fill();
      const headIdx = Math.floor(t * 4.5) % path.length;
      for (let i = 0; i < 6; i++) {
        const [c, r] = path[(headIdx - i + path.length) % path.length];
        roundRect(ctx, ox + c * cs + 1, oy + r * cs + 1, cs - 2, cs - 2, 3);
        ctx.fillStyle = i === 0 ? '#a3e635' : '#22c55e';
        ctx.fill();
      }
      // Apple
      const [ac, ar] = path[(headIdx + 4) % path.length];
      ctx.fillStyle = '#f43f5e';
      ctx.beginPath();
      ctx.arc(ox + ac * cs + cs / 2, oy + ar * cs + cs / 2, 5.5, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'minesweeper': {
      const bx = 92, by = 32, cs = 34;
      const phase = t % 4.0;
      const vals = [
        ['1', '1', '1', ''],
        ['1', 'b', '1', ''],
        ['1', '1', '1', ''],
        ['', '', '', ''],
      ];
      for (let r = 0; r < 4; r++) {
        for (let c = 0; c < 4; c++) {
          const revealed = phase > 0.8 && !(r === 1 && c === 1);
          roundRect(ctx, bx + c * cs + 2, by + r * cs + 2, cs - 4, cs - 4, 4);
          ctx.fillStyle = revealed ? 'rgba(0,0,0,0.3)' : p.surfaceAlt;
          ctx.fill();
          ctx.strokeStyle = 'rgba(255,255,255,0.16)';
          ctx.stroke();
          if (revealed && vals[r][c] === '1') {
            ctx.fillStyle = '#38bdf8';
            ctx.font = '800 15px monospace';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('1', bx + c * cs + cs / 2, by + r * cs + cs / 2 + 1);
          }
        }
      }
      // Flag placed on bomb (1,1)
      if (phase > 2.0) {
        const fx = bx + cs + 10, fy = by + cs + 8;
        ctx.fillStyle = p.text;
        ctx.fillRect(fx, fy, 2.5, 18);
        ctx.fillStyle = '#f43f5e';
        ctx.beginPath();
        ctx.moveTo(fx + 2, fy);
        ctx.lineTo(fx + 14, fy + 6);
        ctx.lineTo(fx + 2, fy + 12);
        ctx.closePath();
        ctx.fill();
        drawTapRing(ctx, bx + 1.5 * cs, by + 1.5 * cs, (phase - 2.0) / 0.8, '#f43f5e');
      }
      break;
    }

    case 'memory': {
      const phase = t % 4.0;
      const cards: { x: number; y: number; sym: string; flipAt: number }[] = [
        { x: 64, y: 42, sym: '★', flipAt: 0.4 },
        { x: 132, y: 42, sym: '♥', flipAt: 1.2 },
        { x: 200, y: 42, sym: '★', flipAt: 2.2 },
        { x: 64, y: 112, sym: '◆', flipAt: 99 },
        { x: 132, y: 112, sym: '●', flipAt: 99 },
        { x: 200, y: 112, sym: '♥', flipAt: 99 },
      ];
      cards.forEach((c) => {
        const open = phase > c.flipAt;
        roundRect(ctx, c.x, c.y, 52, 54, 7);
        ctx.fillStyle = open ? p.cardFace : p.cardBack;
        ctx.fill();
        ctx.strokeStyle = open && c.sym === '★' && phase > 2.3 ? p.primary : 'rgba(255,255,255,0.2)';
        ctx.lineWidth = open && c.sym === '★' && phase > 2.3 ? 2.5 : 1.2;
        ctx.stroke();
        ctx.font = '800 22px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = open ? (c.sym === '★' ? '#eab308' : '#e11d48') : p.primary;
        ctx.fillText(open ? c.sym : '?', c.x + 26, c.y + 28);
      });
      break;
    }

    case 'xo': {
      const bx = 94, by = 24, cs = 44;
      const phase = t % 4.0;
      const moves: { r: number; c: number; m: 'X' | 'O'; at: number }[] = [
        { r: 0, c: 0, m: 'X', at: 0.2 },
        { r: 0, c: 1, m: 'O', at: 0.8 },
        { r: 1, c: 1, m: 'X', at: 1.4 },
        { r: 2, c: 1, m: 'O', at: 2.0 },
        { r: 2, c: 2, m: 'X', at: 2.6 },
      ];
      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 3; c++) {
          const isWin = phase > 2.75 && r === c;
          roundRect(ctx, bx + c * cs + 3, by + r * cs + 3, cs - 6, cs - 6, 8);
          ctx.fillStyle = isWin ? 'rgba(56,189,248,0.2)' : p.surfaceAlt;
          ctx.fill();
          ctx.strokeStyle = isWin ? p.primary : 'rgba(255,255,255,0.14)';
          ctx.lineWidth = isWin ? 2 : 1;
          ctx.stroke();
        }
      }
      moves.forEach((mv) => {
        if (phase < mv.at) return;
        const cx = bx + mv.c * cs + cs / 2;
        const cy = by + mv.r * cs + cs / 2;
        ctx.font = '900 24px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = mv.m === 'X' ? p.primary : '#38bdf8';
        ctx.fillText(mv.m === 'X' ? '✕' : '◯', cx, cy + 1);
      });
      if (phase > 2.7) {
        ctx.strokeStyle = p.primary;
        ctx.lineWidth = 4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(bx + 18, by + 18);
        ctx.lineTo(bx + cs * 3 - 18, by + cs * 3 - 18);
        ctx.stroke();
        drawTapRing(ctx, bx + 2.5 * cs, by + 2.5 * cs, (phase - 2.7) / 0.8, p.primary);
      }
      break;
    }

    case 'uno': {
      const phase = t % 4.0;
      const drawUno = (x: number, y: number, col: string, lbl: string) => {
        roundRect(ctx, x - 24, y - 34, 48, 68, 8);
        ctx.fillStyle = col;
        ctx.fill();
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 2.5;
        ctx.stroke();
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(-0.24);
        ctx.fillStyle = 'rgba(255,255,255,0.94)';
        ctx.beginPath();
        ctx.ellipse(0, 0, 17, 24, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        ctx.fillStyle = col === '#eab308' ? '#854d0e' : col;
        ctx.font = '900 20px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(lbl, x, y + 1);
      };
      // Center top red 7
      drawUno(160, 74, '#dc2626', '7');
      // Flying matching blue 7 drops on top
      const hop = Math.min(1, Math.max(0, (phase - 0.6) / 0.85));
      if (phase > 0.2) {
        drawUno(90 + hop * 70, 148 - Math.sin(hop * Math.PI) * 24 - hop * 74, '#2563eb', '7');
      }
      // Next blue +2 slides in
      const hop2 = Math.min(1, Math.max(0, (phase - 2.1) / 0.85));
      if (phase > 1.7) {
        drawUno(232 - hop2 * 72, 148 - Math.sin(hop2 * Math.PI) * 24 - hop2 * 74, '#2563eb', '+2');
      }
      if (phase > 3.0) {
        drawTapRing(ctx, 160, 74, (phase - 3.0) / 0.8, '#2563eb');
      }
      break;
    }

    case 'crowd_rush': {
      const phase = t % 4.0;
      // 3D bridge
      ctx.fillStyle = '#334155';
      ctx.beginPath();
      ctx.moveTo(118, 22);
      ctx.lineTo(202, 22);
      ctx.lineTo(290, 185);
      ctx.lineTo(30, 185);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.28)';
      ctx.lineWidth = 3;
      ctx.setLineDash([12, 12]);
      ctx.lineDashOffset = -(t * 70);
      ctx.beginPath();
      ctx.moveTo(160, 26);
      ctx.lineTo(160, 180);
      ctx.stroke();
      ctx.setLineDash([]);

      // Gates sliding down
      const gp = (phase % 2.4) / 2.4;
      const gy = 38 + gp * 112;
      const gw = 44 + gp * 42;
      const gh = 24 + gp * 16;
      // Green x2 left
      roundRect(ctx, 154 - gw, gy, gw, gh, 6);
      ctx.fillStyle = 'rgba(34,197,94,0.48)';
      ctx.fill();
      ctx.strokeStyle = '#4ade80';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = '#fff';
      ctx.font = `900 ${Math.round(13 + gp * 7)}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('×2', 154 - gw / 2, gy + gh / 2);
      // Red -4 right
      roundRect(ctx, 166, gy, gw, gh, 6);
      ctx.fillStyle = 'rgba(239,68,68,0.48)';
      ctx.fill();
      ctx.strokeStyle = '#fb7185';
      ctx.stroke();
      ctx.fillStyle = '#fff';
      ctx.fillText('-4', 166 + gw / 2, gy + gh / 2);

      // Squad gliding toward ×2 gate
      const sx = 160 - Math.sin(Math.min(1, gp * 1.4) * Math.PI * 0.5) * 46;
      const count = gp > 0.7 ? 5 : 3;
      for (let i = 0; i < count; i++) {
        const ox = (i - (count - 1) / 2) * 14;
        const oy = (i % 2) * 9;
        ctx.fillStyle = i === 0 ? '#facc15' : '#38bdf8';
        ctx.beginPath();
        ctx.arc(sx + ox, 156 + oy, 7.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 1.4;
        ctx.stroke();
      }
      // Blaster bolts
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.ellipse(sx, 118 - ((t * 140) % 60), 3, 7, 0, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'oracle_runes': {
      const phase = t % 4.0;
      ctx.fillStyle = '#1e1e24';
      ctx.fillRect(0, 0, 320, 200);
      // Stone floor & pillars
      ctx.fillStyle = '#b99f54';
      ctx.fillRect(20, 146, 280, 26);
      ctx.fillRect(20, 26, 24, 146);
      ctx.fillRect(276, 26, 24, 146);
      // Pillar to climb over
      ctx.fillRect(130, 86, 28, 60);
      // Blue toggle gate
      const gateOpen = phase > 2.4;
      if (!gateOpen) {
        ctx.fillStyle = '#2563eb';
        ctx.fillRect(200, 146, 36, 26);
        ctx.strokeStyle = '#93c5fd';
        ctx.lineWidth = 2;
        ctx.strokeRect(200, 146, 36, 26);
      } else {
        ctx.strokeStyle = '#38bdf8';
        ctx.setLineDash([4, 4]);
        ctx.strokeRect(200, 146, 36, 26);
        ctx.setLineDash([]);
      }
      // Violet marble block moving with Marcus
      const mx = phase < 1.2 ? 96 : phase < 2.4 ? 102 + ((phase - 1.2) / 1.2) * 28 : 102;
      const my = phase < 1.2 ? 114 : 114;
      ctx.fillStyle = '#8b5cf6';
      ctx.fillRect(mx, my, 32, 32);
      ctx.strokeStyle = '#ede9fe';
      ctx.lineWidth = 2;
      ctx.strokeRect(mx, my, 32, 32);
      // Marcus
      const px = phase < 2.4 ? 70 + (phase / 2.4) * 110 : 180 + ((phase - 2.4) / 1.6) * 80;
      const py = phase < 2.4 ? 128 : 128;
      ctx.fillStyle = '#fde68a';
      ctx.beginPath();
      ctx.arc(px, py - 10, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(px - 7, py - 3, 14, 21);
      // Exit doorway
      ctx.fillStyle = '#090806';
      ctx.fillRect(244, 114, 22, 32);
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(244, 114, 22, 32);
      break;
    }

    case 'ludo': {
      const phase = t % 3.6;
      ctx.fillStyle = '#f8f5ee';
      ctx.fillRect(60, 12, 200, 176);
      // 4 color yards
      ctx.fillStyle = '#ef4444'; ctx.fillRect(60, 12, 72, 66);
      ctx.fillStyle = '#22c55e'; ctx.fillRect(188, 12, 72, 66);
      ctx.fillStyle = '#eab308'; ctx.fillRect(188, 122, 72, 66);
      ctx.fillStyle = '#3b82f6'; ctx.fillRect(60, 122, 72, 66);
      // Center goal
      ctx.fillStyle = '#facc15';
      ctx.beginPath(); ctx.arc(160, 100, 18, 0, Math.PI * 2); ctx.fill();
      // Animated red token hopping along track
      const hop = Math.floor(phase * 3) % 6;
      const bounce = Math.abs(Math.sin(phase * 9)) * 8;
      const tx = 86 + hop * 22;
      const ty = 88 - bounce;
      ctx.fillStyle = '#ef4444';
      ctx.beginPath(); ctx.arc(tx, ty, 9, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke();
      // Tumbling die badge
      roundRect(ctx, 272, 76, 36, 36, 8);
      ctx.fillStyle = '#fff'; ctx.fill();
      ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = '#dc2626';
      ctx.font = 'bold 20px system-ui';
      ctx.textAlign = 'center';
      ctx.fillText(String((Math.floor(t * 2) % 6) + 1), 290, 101);
      break;
    }

    case 'battleship': {
      const phase = t % 3.2;
      ctx.fillStyle = '#061a2c';
      ctx.fillRect(0, 0, 320, 200);
      // Radar grid
      ctx.strokeStyle = 'rgba(56,189,248,0.22)';
      ctx.lineWidth = 1;
      for (let x = 60; x <= 260; x += 25) {
        ctx.beginPath(); ctx.moveTo(x, 20); ctx.lineTo(x, 180); ctx.stroke();
      }
      for (let y = 20; y <= 180; y += 26.6) {
        ctx.beginPath(); ctx.moveTo(60, y); ctx.lineTo(260, y); ctx.stroke();
      }
      // Rotating radar sweep
      const ang = t * 2.1;
      ctx.strokeStyle = '#22d3ee';
      ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.moveTo(160, 100); ctx.lineTo(160 + Math.cos(ang) * 76, 100 + Math.sin(ang) * 76); ctx.stroke();
      // Ship silhouette & animated hit burst
      ctx.fillStyle = '#2563eb';
      roundRect(ctx, 112, 75, 96, 22, 6); ctx.fill();
      const pulse = 6 + Math.sin(phase * 8) * 4;
      ctx.fillStyle = '#ef4444';
      ctx.beginPath(); ctx.arc(160, 86, pulse + 4, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fef08a';
      ctx.beginPath(); ctx.arc(160, 86, pulse * 0.6, 0, Math.PI * 2); ctx.fill();
      break;
    }

    case 'tank_duel': {
      const phase = (t % 2.4) / 2.4;
      ctx.fillStyle = '#09151c';
      ctx.fillRect(0, 0, 320, 200);
      // Center steel ricochet wall
      roundRect(ctx, 134, 84, 52, 32, 6);
      ctx.fillStyle = '#475569'; ctx.fill();
      ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 2; ctx.stroke();
      // Blue tank (left) & Red tank (right)
      ctx.fillStyle = '#38bdf8';
      roundRect(ctx, 42, 124, 34, 24, 5); ctx.fill();
      ctx.fillStyle = '#fb7185';
      roundRect(ctx, 244, 52, 34, 24, 5); ctx.fill();
      // Ricocheting shell bouncing off top border to hit red tank
      const bx = phase < 0.5 ? 76 + phase * 2 * 84 : 160 + (phase - 0.5) * 2 * 92;
      const by = phase < 0.5 ? 132 - phase * 2 * 108 : 24 + (phase - 0.5) * 2 * 40;
      ctx.strokeStyle = 'rgba(254,240,138,0.4)';
      ctx.setLineDash([4, 4]);
      ctx.beginPath(); ctx.moveTo(76, 132); ctx.lineTo(160, 24); ctx.lineTo(252, 64); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#fef08a';
      ctx.beginPath(); ctx.arc(bx, by, 5, 0, Math.PI * 2); ctx.fill();
      break;
    }
  }
}
