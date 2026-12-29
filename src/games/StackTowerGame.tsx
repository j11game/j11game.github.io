import React, { useState, useEffect, useRef, useCallback } from 'react';
import { RotateCcw, Play, Trophy } from 'lucide-react';
import { Language } from '../types/arcade';
import { soundFx } from '../utils/audio';
import { sharp } from '../engine/sharp';
import { VictoryOverlay } from '../components/VictoryOverlay';
import { loadGameState, saveGameState, recordGameStats } from '../utils/storage';

interface Slab {
  x: number;
  z: number;
  w: number;
  d: number;
  y: number;
  hue: number;
}

interface Debris {
  x: number;
  z: number;
  w: number;
  d: number;
  y: number;
  vy: number;
  vx: number;
  vz: number;
  hue: number;
  alpha: number;
}

interface Ripple {
  x: number;
  z: number;
  w: number;
  d: number;
  y: number;
  life: number;
}

interface StackSave {
  best: number;
}

interface Props {
  lang: Language;
}

function hslShade(h: number, s: number, l: number, a = 1) {
  return `hsla(${((h % 360) + 360) % 360}, ${s}%, ${l}%, ${a})`;
}

// Convert 3D world coordinates (x, y, z) to crisp 2D isometric canvas projection
function iso(x: number, y: number, z: number, cx: number, cy: number, scale: number) {
  const sx = cx + (x - z) * 0.866 * scale;
  const sy = cy + (x + z) * 0.5 * scale - y * scale;
  return { x: sx, y: sy };
}

function drawIsoBox(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  hue: number,
  cx: number,
  cy: number,
  scale: number,
  alpha = 1
) {
  const p00 = iso(x, y + h, z, cx, cy, scale);
  const p10 = iso(x + w, y + h, z, cx, cy, scale);
  const p11 = iso(x + w, y + h, z + d, cx, cy, scale);
  const p01 = iso(x, y + h, z + d, cx, cy, scale);

  const b10 = iso(x + w, y, z, cx, cy, scale);
  const b11 = iso(x + w, y, z + d, cx, cy, scale);
  const b01 = iso(x, y, z + d, cx, cy, scale);

  // Left-front face (mid shadow)
  ctx.beginPath();
  ctx.moveTo(p01.x, p01.y);
  ctx.lineTo(p11.x, p11.y);
  ctx.lineTo(b11.x, b11.y);
  ctx.lineTo(b01.x, b01.y);
  ctx.closePath();
  ctx.fillStyle = hslShade(hue, 52, 42, alpha);
  ctx.fill();

  // Right-front face (deep ambient shadow)
  ctx.beginPath();
  ctx.moveTo(p11.x, p11.y);
  ctx.lineTo(p10.x, p10.y);
  ctx.lineTo(b10.x, b10.y);
  ctx.lineTo(b11.x, b11.y);
  ctx.closePath();
  ctx.fillStyle = hslShade(hue, 52, 28, alpha);
  ctx.fill();

  // Top face (lit with directional specular highlight gradient)
  const grad = ctx.createLinearGradient(p00.x, p00.y, p11.x, p11.y);
  grad.addColorStop(0, hslShade(hue, 60, 76, alpha));
  grad.addColorStop(1, hslShade(hue, 56, 58, alpha));
  ctx.beginPath();
  ctx.moveTo(p00.x, p00.y);
  ctx.lineTo(p10.x, p10.y);
  ctx.lineTo(p11.x, p11.y);
  ctx.lineTo(p01.x, p01.y);
  ctx.closePath();
  ctx.fillStyle = grad;
  ctx.fill();

  // Crisp edge rim highlight
  ctx.strokeStyle = hslShade(hue, 70, 90, alpha * 0.35);
  ctx.lineWidth = 1;
  ctx.stroke();
}

const SLAB_H = 0.72;
const START_SIZE = 4.2;

export const StackTowerGame: React.FC<Props> = ({ lang }) => {
  const ar = lang === 'ar';
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(0);
  const [best, setBest] = useState(() => loadGameState<StackSave>('stack')?.best || 0);
  const [phase, setPhase] = useState<'ready' | 'playing' | 'over'>('ready');

  const engineRef = useRef({
    stack: [] as Slab[],
    debris: [] as Debris[],
    ripples: [] as Ripple[],
    active: { x: 0, z: 0, w: START_SIZE, d: START_SIZE, y: 1, hue: 30 } as Slab,
    axis: 'x' as 'x' | 'z',
    dir: 1,
    speed: 4.1,
    camY: 0,
    targetCamY: 0,
    hue: 28,
    score: 0,
    combo: 0,
    phase: 'ready' as 'ready' | 'playing' | 'over',
    lastTime: 0,
  });

  const resetWorld = useCallback((startImmediately: boolean) => {
    const baseHue = Math.floor(Math.random() * 360);
    const baseSlab: Slab = { x: -START_SIZE / 2, z: -START_SIZE / 2, w: START_SIZE, d: START_SIZE, y: 0, hue: baseHue };
    const e = engineRef.current;
    e.stack = [
      { ...baseSlab, y: -SLAB_H * 3, hue: baseHue - 12 },
      { ...baseSlab, y: -SLAB_H * 2, hue: baseHue - 8 },
      { ...baseSlab, y: -SLAB_H, hue: baseHue - 4 },
      baseSlab,
    ];
    e.debris = [];
    e.ripples = [];
    e.axis = 'x';
    e.dir = 1;
    e.speed = 4.2;
    e.hue = baseHue + 8;
    e.active = { x: -5.2, z: -START_SIZE / 2, w: START_SIZE, d: START_SIZE, y: SLAB_H, hue: e.hue };
    e.camY = 0;
    e.targetCamY = 0;
    e.score = 0;
    e.combo = 0;
    e.phase = startImmediately ? 'playing' : 'ready';
    setScore(0);
    setCombo(0);
    setPhase(e.phase);
  }, []);

  useEffect(() => {
    resetWorld(false);
  }, [resetWorld]);

  const placeSlab = useCallback(() => {
    const e = engineRef.current;
    if (e.phase === 'ready') {
      resetWorld(true);
      soundFx.playBeep(480, 0.06, 'triangle');
      return;
    }
    if (e.phase !== 'playing') return;

    const top = e.stack[e.stack.length - 1];
    const act = e.active;
    const isX = e.axis === 'x';
    const delta = isX ? act.x - top.x : act.z - top.z;
    const absDelta = Math.abs(delta);
    const size = isX ? top.w : top.d;

    if (absDelta >= size) {
      // Missed completely — drop slab & end game
      e.debris.push({
        ...act,
        vy: 0,
        vx: isX ? Math.sign(delta) * 1.2 : 0,
        vz: isX ? 0 : Math.sign(delta) * 1.2,
        alpha: 1,
      });
      e.phase = 'over';
      setPhase('over');
      soundFx.playGameOver();
      setBest((prev) => {
        const nb = Math.max(prev, e.score);
        saveGameState('stack', { best: nb });
        return nb;
      });
      recordGameStats('stack', e.score, false);
      return;
    }

    const perfect = absDelta < 0.16;
    if (perfect) {
      e.combo += 1;
      act.x = top.x;
      act.z = top.z;
      act.w = top.w;
      act.d = top.d;
      if (e.combo >= 3) {
        act.w = Math.min(START_SIZE, act.w + 0.25);
        act.d = Math.min(START_SIZE, act.d + 0.25);
      }
      e.ripples.push({ x: act.x, z: act.z, w: act.w, d: act.d, y: act.y + SLAB_H, life: 1 });
      soundFx.playBeep(520 + Math.min(e.combo, 8) * 65, 0.09, 'triangle');
    } else {
      e.combo = 0;
      const overlap = size - absDelta;
      if (isX) {
        const cutW = absDelta;
        const cutX = delta > 0 ? act.x + overlap : act.x;
        e.debris.push({ x: cutX, z: act.z, w: cutW, d: act.d, y: act.y, vy: 0, vx: delta > 0 ? 1.5 : -1.5, vz: 0, hue: act.hue, alpha: 1 });
        act.x = delta > 0 ? act.x : top.x;
        act.w = overlap;
      } else {
        const cutD = absDelta;
        const cutZ = delta > 0 ? act.z + overlap : act.z;
        e.debris.push({ x: act.x, z: cutZ, w: act.w, d: cutD, y: act.y, vy: 0, vx: 0, vz: delta > 0 ? 1.5 : -1.5, hue: act.hue, alpha: 1 });
        act.z = delta > 0 ? act.z : top.z;
        act.d = overlap;
      }
      soundFx.playDrop();
    }

    e.stack.push({ ...act });
    e.score += 1;
    e.hue += 8;
    e.axis = isX ? 'z' : 'x';
    e.dir = 1;
    e.speed = Math.min(8.2, 4.2 + e.score * 0.09);
    e.targetCamY = (e.stack.length - 4) * SLAB_H;

    e.active = {
      x: e.axis === 'x' ? -5.2 : act.x,
      z: e.axis === 'z' ? -5.2 : act.z,
      w: act.w,
      d: act.d,
      y: act.y + SLAB_H,
      hue: e.hue,
    };

    setScore(e.score);
    setCombo(e.combo);
    if (e.score > best) {
      setBest(e.score);
      saveGameState('stack', { best: e.score });
    }
  }, [best, resetWorld]);

  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      if (ev.code === 'Space' || ev.key === 'ArrowDown' || ev.key === 'Enter') {
        ev.preventDefault();
        placeSlab();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [placeSlab]);

  useEffect(() => {
    let raf = 0;
    const render = (now: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = sharp(canvas, 380, 506);
      if (!ctx) return;

      const e = engineRef.current;
      const dt = Math.min(0.05, e.lastTime ? (now - e.lastTime) / 1000 : 0.016);
      e.lastTime = now;

      // Update active slab sweep
      if (e.phase === 'playing') {
        const key = e.axis;
        e.active[key] += e.dir * e.speed * dt;
        if (e.active[key] > 4.6) {
          e.active[key] = 4.6;
          e.dir = -1;
        } else if (e.active[key] < -5.2) {
          e.active[key] = -5.2;
          e.dir = 1;
        }
      }

      // Smooth camera lift
      e.camY += (e.targetCamY - e.camY) * Math.min(1, dt * 7);

      // Update falling off-cuts
      for (const d of e.debris) {
        d.vy -= 18 * dt;
        d.y += d.vy * dt;
        d.x += d.vx * dt;
        d.z += d.vz * dt;
        d.alpha -= dt * 0.7;
      }
      e.debris = e.debris.filter((d) => d.alpha > 0);

      for (const r of e.ripples) r.life -= dt * 2.2;
      e.ripples = e.ripples.filter((r) => r.life > 0);

      // Atmospheric background gradient synced smoothly to tower hue
      const W = 380;
      const H = 506;
      const bg = ctx.createLinearGradient(0, 0, 0, H);
      bg.addColorStop(0, hslShade(e.hue - 25, 38, 18));
      bg.addColorStop(0.55, hslShade(e.hue + 10, 32, 13));
      bg.addColorStop(1, hslShade(e.hue + 35, 30, 8));
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);

      // Subtle studio light halo
      const halo = ctx.createRadialGradient(W * 0.5, H * 0.25, 10, W * 0.5, H * 0.25, W * 0.6);
      halo.addColorStop(0, hslShade(e.hue + 15, 70, 75, 0.16));
      halo.addColorStop(1, 'transparent');
      ctx.fillStyle = halo;
      ctx.fillRect(0, 0, W, H);

      const scale = Math.min(W, H) / 9.8;
      const cx = W / 2;
      const cy = H * 0.66 + e.camY * scale;

      // Render visible stack slabs from bottom to top
      const visible = e.stack.slice(-28);
      for (const s of visible) {
        drawIsoBox(ctx, s.x, s.y, s.z, s.w, SLAB_H, s.d, s.hue, cx, cy, scale);
      }

      // Render perfect combo ripple glow
      for (const r of e.ripples) {
        const pad = (1 - r.life) * 0.8;
        const p00 = iso(r.x - pad, r.y, r.z - pad, cx, cy, scale);
        const p10 = iso(r.x + r.w + pad, r.y, r.z - pad, cx, cy, scale);
        const p11 = iso(r.x + r.w + pad, r.y, r.z + r.d + pad, cx, cy, scale);
        const p01 = iso(r.x - pad, r.y, r.z + r.d + pad, cx, cy, scale);
        ctx.beginPath();
        ctx.moveTo(p00.x, p00.y);
        ctx.lineTo(p10.x, p10.y);
        ctx.lineTo(p11.x, p11.y);
        ctx.lineTo(p01.x, p01.y);
        ctx.closePath();
        ctx.strokeStyle = `rgba(255,255,255,${r.life * 0.85})`;
        ctx.lineWidth = 3 * r.life + 1;
        ctx.stroke();
      }

      // Active moving slab
      if (e.phase === 'playing') {
        drawIsoBox(ctx, e.active.x, e.active.y, e.active.z, e.active.w, SLAB_H, e.active.d, e.active.hue, cx, cy, scale);
      }

      // Falling sliced debris
      for (const d of e.debris) {
        drawIsoBox(ctx, d.x, d.y, d.z, d.w, SLAB_H, d.d, d.hue, cx, cy, scale, d.alpha);
      }

      raf = window.requestAnimationFrame(render);
    };
    raf = window.requestAnimationFrame(render);
    return () => window.cancelAnimationFrame(raf);
  }, []);

  return (
    <div className="flex flex-col items-center gap-3 w-full max-w-md mx-auto select-none" dir={ar ? 'rtl' : 'ltr'}>
      <div className="arcade-panel w-full flex items-center justify-between gap-2 p-2.5 rounded-xl text-xs">
        <button type="button" onClick={() => resetWorld(true)} className="arcade-btn-primary flex items-center gap-1.5 px-3 py-1.5 rounded-lg">
          <RotateCcw className="w-3.5 h-3.5" />
          <span>{ar ? 'إعادة' : 'Restart'}</span>
        </button>
        <div className="flex items-center gap-3 font-num">
          <span><span className="arcade-muted">{ar ? 'الطابق:' : 'Floor:'}</span> <strong className="arcade-accent text-sm">{score}</strong></span>
          <span><span className="arcade-muted">{ar ? 'الأعلى:' : 'Best:'}</span> <strong className="text-sm">{best}</strong></span>
        </div>
      </div>

      {/* 3D Isometric Canvas */}
      <div
        onPointerDown={placeSlab}
        className="relative w-full max-w-[380px] aspect-[3/4] rounded-2xl overflow-hidden cursor-pointer touch-none border"
        style={{ borderColor: 'var(--arcade-border-strong)', boxShadow: 'var(--shadow-elevated)' }}
      >
        <canvas ref={canvasRef} width={380} height={506} className="w-full h-full block" />

        {/* Minimal floating score */}
        {phase === 'playing' && (
          <div className="absolute top-4 inset-x-0 text-center pointer-events-none">
            <div className="text-5xl font-extrabold font-num text-white drop-shadow-[0_4px_12px_rgba(0,0,0,0.45)]">{score}</div>
            {combo >= 2 && (
              <div className="text-xs font-bold tracking-widest text-amber-200 mt-1">
                {ar ? `مثالي ×${combo}` : `PERFECT ×${combo}`}
              </div>
            )}
          </div>
        )}

        {phase === 'ready' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/30 backdrop-blur-[1px] text-white p-5 text-center">
            <h3 className="text-2xl font-extrabold mb-1 drop-shadow">{ar ? 'برج التوازن 3D' : 'Stack 3D'}</h3>
            <p className="text-xs text-white/80 mb-5">{ar ? 'المس الشاشة لإيقاف كل طبقة في موقعها المثالي' : 'Tap anywhere to drop each layer directly on top'}</p>
            <span className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-white text-slate-900 font-bold text-sm shadow-xl">
              <Play className="w-4 h-4 fill-current" />
              {ar ? 'ابدأ البناء' : 'Tap to Start'}
            </span>
          </div>
        )}

        {phase === 'over' && score >= best && score > 0 && (
          <VictoryOverlay
            gameId="stack"
            headline={ar ? 'رقم قياسي! ◇' : 'NEW RECORD! ◇'}
            score={score}
            subline={`🏆 ${best}`}
            onReplay={() => resetWorld(true)}
            replayLabel={ar ? 'بناء جديد' : 'Stack Again'}
          />
        )}
        {phase === 'over' && (score < best || score === 0) && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/60 backdrop-blur-sm text-white p-6 text-center space-y-4">
            <Trophy className="w-12 h-12 text-amber-300" />
            <div className="space-y-1">
              <div className="text-4xl font-extrabold font-num">{score}</div>
              <div className="text-xs text-white/75 font-num">{ar ? `أعلى برج: ${best}` : `Best Tower: ${best}`}</div>
            </div>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                resetWorld(true);
              }}
              className="arcade-btn-primary px-6 py-2.5 rounded-xl text-sm"
            >
              {ar ? 'بناء جديد' : 'Stack Again'}
            </button>
          </div>
        )}
      </div>

      <p className="text-xs arcade-muted text-center">
        {ar ? 'المس في أي مكان على الشاشة أو اضغط المسافة لإسقاط الطبقة.' : 'Tap anywhere on the canvas or press Space to drop a slab.'}
      </p>
    </div>
  );
};
