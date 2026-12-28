import React, { useEffect, useRef } from 'react';
import { Play, Trophy } from 'lucide-react';
import { type CardSuit, VALUE_LABELS, SUIT_NAMES } from './CardRenderer';
import { soundFx } from '../utils/audio';

interface SolitaireCascadeProps {
  score: number;
  moves: number;
  timeText: string;
  ar: boolean;
  onReplay: () => void;
}

interface FlyingCard {
  suit: CardSuit;
  value: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  isRed: boolean;
}

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
}

const SUITS: CardSuit[] = ['S', 'H', 'D', 'C'];

/**
 * Iconic classic Solitaire bouncing-card waterfall finale rendered on a silky 60fps Canvas!
 * Leaves lush cascading trails of glossy playing cards bouncing across the screen
 * with delicate golden bounce sparks, topped by a clean replay banner.
 */
export const SolitaireCascade: React.FC<SolitaireCascadeProps> = ({
  score,
  moves,
  timeText,
  ar,
  onReplay,
}) => {
  const trailCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const sparkCanvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    soundFx.playGameFanfare('solitaire');

    const trailCv = trailCanvasRef.current;
    const sparkCv = sparkCanvasRef.current;
    if (!trailCv || !sparkCv) return;
    const tCtx = trailCv.getContext('2d');
    const sCtx = sparkCv.getContext('2d');
    if (!tCtx || !sCtx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const resize = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      trailCv.width = Math.round(w * dpr);
      trailCv.height = Math.round(h * dpr);
      trailCv.style.width = `${w}px`;
      trailCv.style.height = `${h}px`;
      tCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

      sparkCv.width = Math.round(w * dpr);
      sparkCv.height = Math.round(h * dpr);
      sparkCv.style.width = `${w}px`;
      sparkCv.style.height = `${h}px`;
      sCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    // Read theme card tokens dynamically so the waterfall matches the player's theme!
    const css = getComputedStyle(document.body);
    const cardFace = css.getPropertyValue('--card-face').trim() || '#fffdf8';
    const cardRed = css.getPropertyValue('--card-red').trim() || '#c2332f';
    const cardBlack = css.getPropertyValue('--card-black').trim() || '#172723';
    const cardAccent = css.getPropertyValue('--arcade-primary').trim() || '#e5b96f';

    // Capture exact foundation starting positions if visible
    const getOrigins = () => {
      const w = window.innerWidth;
      return [0, 1, 2, 3].map((i) => {
        const el = document.querySelector(`[data-card-slot="foundation-${i}"]`) as HTMLElement | null;
        if (el) {
          const r = el.getBoundingClientRect();
          if (r.width > 10) return { x: r.left, y: r.top, w: Math.min(82, Math.max(58, r.width)), h: Math.min(112, Math.max(80, r.height)) };
        }
        return { x: w * (0.35 + i * 0.14), y: 90, w: 68, h: 94 };
      });
    };

    const origins = getOrigins();
    const cw = origins[0].w;
    const ch = origins[0].h;

    // Build launch queue: K down to A alternating across all 4 suits!
    const queue: { suit: CardSuit; value: number; slot: number }[] = [];
    for (let v = 13; v >= 1; v--) {
      for (let s = 0; s < 4; s++) {
        queue.push({ suit: SUITS[s], value: v, slot: s });
      }
    }

    const active: FlyingCard[] = [];
    const sparks: Spark[] = [];
    let spawnTimer = 0;
    let lastBounceSound = 0;
    let rafId = 0;
    let last = performance.now();

    const drawCardStamp = (ctx: CanvasRenderingContext2D, c: FlyingCard) => {
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.22)';
      ctx.shadowBlur = 8;
      ctx.shadowOffsetY = 3;
      ctx.fillStyle = cardFace;
      ctx.beginPath();
      ctx.roundRect(c.x, c.y, cw, ch, 8);
      ctx.fill();
      ctx.shadowColor = 'transparent';

      ctx.strokeStyle = c.value >= 11 ? cardAccent : 'rgba(100,116,139,0.5)';
      ctx.lineWidth = c.value >= 11 ? 2 : 1.25;
      ctx.stroke();

      const col = c.isRed ? cardRed : cardBlack;
      ctx.fillStyle = col;
      const label = VALUE_LABELS[c.value] || String(c.value);
      const suitGlyph = SUIT_NAMES[c.suit];

      // Crisp top-left corner index
      ctx.font = `900 ${Math.round(cw * 0.24)}px system-ui, sans-serif`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(label, c.x + 7, c.y + 6);

      ctx.font = `700 ${Math.round(cw * 0.2)}px system-ui, sans-serif`;
      ctx.textAlign = 'right';
      ctx.fillText(suitGlyph, c.x + cw - 7, c.y + 7);

      // Bold center suit emblem
      ctx.font = `900 ${Math.round(cw * 0.5)}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(suitGlyph, c.x + cw / 2, c.y + ch * 0.58);
      ctx.restore();
    };

    const addBounceSparks = (bx: number, by: number, isRed: boolean) => {
      const palette = isRed ? ['#facc15', '#fb7185', '#ffffff'] : ['#facc15', '#38bdf8', '#ffffff'];
      for (let i = 0; i < 6; i++) {
        sparks.push({
          x: bx,
          y: by,
          vx: (Math.random() - 0.5) * 200,
          vy: -80 - Math.random() * 190,
          life: 0.45 + Math.random() * 0.25,
          maxLife: 0.7,
          color: palette[i % palette.length],
          size: 2.5 + Math.random() * 3,
        });
      }
      if (sparks.length > 160) sparks.splice(0, sparks.length - 160);
    };

    const loop = (now: number) => {
      const dt = Math.min(0.04, (now - last) / 1000);
      last = now;
      const w = window.innerWidth;
      const h = window.innerHeight;

      // Launch cards sequentially from the 4 foundations
      spawnTimer -= dt;
      if (spawnTimer <= 0 && queue.length > 0) {
        const next = queue.shift()!;
        const o = origins[next.slot];
        const dir = next.slot < 2 ? -1 : 1;
        active.push({
          suit: next.suit,
          value: next.value,
          x: o.x,
          y: o.y,
          vx: dir * (110 + Math.random() * 150) + (Math.random() - 0.5) * 140,
          vy: -(90 + Math.random() * 140),
          isRed: next.suit === 'H' || next.suit === 'D',
        });
        spawnTimer = 0.085;
      } else if (queue.length === 0 && active.length === 0) {
        // Keep a joyful encore wave launching every few beats
        for (let s = 0; s < 4; s++) {
          queue.push({ suit: SUITS[s], value: 13 - (Math.floor(now / 500) % 13), slot: s });
        }
        spawnTimer = 0.4;
      }

      // Update bouncing cards & stamp trail ribbons
      for (let i = active.length - 1; i >= 0; i--) {
        const c = active[i];
        c.vy += 980 * dt;
        c.x += c.vx * dt;
        c.y += c.vy * dt;

        if (c.y + ch >= h - 4) {
          c.y = h - 4 - ch;
          c.vy = -Math.max(220, Math.abs(c.vy) * 0.78);
          addBounceSparks(c.x + cw / 2, h - 6, c.isRed);
          if (now - lastBounceSound > 90) {
            lastBounceSound = now;
            soundFx.playBeep(480 + c.value * 28, 0.03, 'triangle');
          }
        }

        drawCardStamp(tCtx, c);

        if (c.x < -cw - 40 || c.x > w + 40) {
          active.splice(i, 1);
        }
      }

      // Update & draw sparkling particles on top canvas
      sCtx.clearRect(0, 0, w, h);
      for (let i = sparks.length - 1; i >= 0; i--) {
        const sp = sparks[i];
        sp.x += sp.vx * dt;
        sp.y += sp.vy * dt;
        sp.vy += 420 * dt;
        sp.life -= dt;
        if (sp.life <= 0) {
          sparks.splice(i, 1);
          continue;
        }
        sCtx.globalAlpha = Math.max(0, sp.life / sp.maxLife);
        sCtx.fillStyle = sp.color;
        sCtx.beginPath();
        sCtx.arc(sp.x, sp.y, sp.size, 0, Math.PI * 2);
        sCtx.fill();
      }
      sCtx.globalAlpha = 1;

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, []);

  return (
    <div className="fixed inset-0 z-50 overflow-hidden bg-black/45 backdrop-blur-[2px]">
      {/* Persistent classic waterfall card ribbon canvas */}
      <canvas ref={trailCanvasRef} className="absolute inset-0 pointer-events-none" />
      {/* Dynamic golden bounce sparks overlay */}
      <canvas ref={sparkCanvasRef} className="absolute inset-0 pointer-events-none" />

      {/* Clean celebratory floating card banner */}
      <div className="relative z-10 flex items-center justify-center min-h-full p-4 pointer-events-none">
        <div
          className="arcade-mother-board pointer-events-auto rounded-3xl p-6 max-w-xs w-full text-center space-y-4 shadow-2xl border-2"
          style={{
            borderColor: 'var(--arcade-primary)',
            animation: 'victory-pop 420ms cubic-bezier(0.22, 1, 0.36, 1) both',
          }}
          dir={ar ? 'rtl' : 'ltr'}
        >
          <div
            className="w-14 h-14 mx-auto rounded-2xl flex items-center justify-center shadow-lg"
            style={{
              background: 'linear-gradient(145deg, var(--arcade-accent), var(--arcade-primary))',
              color: 'var(--arcade-primary-ink)',
            }}
          >
            <Trophy className="w-7 h-7" />
          </div>

          <div className="space-y-1">
            <h3 className="text-2xl font-black tracking-tight">
              {ar ? 'مبروك! فزت ★' : 'YOU WIN! ★'}
            </h3>
            <p className="text-xs font-extrabold arcade-accent" dir="ltr">
              ♠ ♥ ♦ ♣
            </p>
          </div>

          <div className="grid grid-cols-3 gap-2 text-xs tabular-nums">
            <div className="arcade-well rounded-xl py-2 px-1">
              <div className="text-[10px] arcade-muted">{ar ? 'النقاط' : 'Score'}</div>
              <div className="font-black arcade-accent">{score}</div>
            </div>
            <div className="arcade-well rounded-xl py-2 px-1">
              <div className="text-[10px] arcade-muted">{ar ? 'الحركات' : 'Moves'}</div>
              <div className="font-black">{moves}</div>
            </div>
            <div className="arcade-well rounded-xl py-2 px-1">
              <div className="text-[10px] arcade-muted">{ar ? 'الوقت' : 'Time'}</div>
              <div className="font-black">{timeText}</div>
            </div>
          </div>

          <button
            type="button"
            onClick={onReplay}
            className="arcade-btn-primary w-full py-3 rounded-2xl text-sm font-black flex items-center justify-center gap-2 active:scale-95 transition-transform"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>{ar ? 'لعبة جديدة' : 'Play Again'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
