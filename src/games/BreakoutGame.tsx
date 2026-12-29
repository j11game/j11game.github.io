import React, { useState, useEffect, useRef, useCallback } from 'react';
import { RotateCcw, Play, Trophy, Heart } from 'lucide-react';
import { Language } from '../types/arcade';
import { soundFx } from '../utils/audio';
import { sharp } from '../engine/sharp';
import { VictoryOverlay } from '../components/VictoryOverlay';
import { loadGameState, saveGameState, recordGameStats } from '../utils/storage';

interface Brick {
  x: number;
  y: number;
  w: number;
  h: number;
  hp: number;
  maxHp: number;
  hue: number;
}

interface Ball {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
}

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  hue: number;
  life: number;
  maxLife: number;
  size: number;
  rect?: boolean;
  rot?: number;
  vrot?: number;
}

interface Shockwave {
  x: number;
  y: number;
  r: number;
  maxR: number;
  life: number;
  maxLife: number;
  color: string;
}

interface DropItem {
  x: number;
  y: number;
  type: 'wide' | 'multi';
}

interface Props {
  lang: Language;
}

const W = 380;
const H = 500;

function makeLevel(level: number): Brick[] {
  const cols = 7;
  const rows = Math.min(7, 4 + Math.floor(level / 2));
  const pad = 6;
  const marginX = 14;
  const bw = (W - marginX * 2 - pad * (cols - 1)) / cols;
  const bh = 22;
  const bricks: Brick[] = [];

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (level % 2 === 0 && (r + c) % 5 === 0) continue;
      const hp = r === 0 && level >= 2 ? 2 : 1;
      bricks.push({
        x: marginX + c * (bw + pad),
        y: 54 + r * (bh + pad),
        w: bw,
        h: bh,
        hp,
        maxHp: hp,
        hue: (r * 34 + level * 45) % 360,
      });
    }
  }
  return bricks;
}

export const BreakoutGame: React.FC<Props> = ({ lang }) => {
  const ar = lang === 'ar';
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [score, setScore] = useState(0);
  const [best, setBest] = useState(() => loadGameState<{ best: number }>('breakout')?.best || 0);
  const [lives, setLives] = useState(3);
  const [level, setLevel] = useState(1);
  const [phase, setPhase] = useState<'ready' | 'playing' | 'over'>('ready');

  const ref = useRef({
    paddleX: W / 2,
    paddleW: 86,
    wideTimer: 0,
    balls: [{ x: W / 2, y: H - 56, vx: 190, vy: -270, r: 7 }] as Ball[],
    bricks: makeLevel(1),
    sparks: [] as Spark[],
    waves: [] as Shockwave[],
    drops: [] as DropItem[],
    score: 0,
    lives: 3,
    level: 1,
    phase: 'ready' as 'ready' | 'playing' | 'over',
    keys: { left: false, right: false },
    lastTime: 0,
    shake: 0,
    flash: 0,
    clearTimer: 0,
    finishing: false,
    finishTextTimer: 0,
    time: 0,
  });

  const resetGame = useCallback((lvl = 1, keepScore = false, startNow = true) => {
    const g = ref.current;
    g.paddleX = W / 2;
    g.paddleW = 86;
    g.wideTimer = 0;
    g.balls = [{ x: W / 2, y: H - 58, vx: (Math.random() > 0.5 ? 1 : -1) * (175 + lvl * 12), vy: -(265 + lvl * 16), r: 7 }];
    g.bricks = makeLevel(lvl);
    g.sparks = [];
    g.waves = [];
    g.drops = [];
    g.shake = 0;
    g.flash = 0;
    g.clearTimer = 0;
    g.finishing = false;
    g.finishTextTimer = 0;
    g.level = lvl;
    if (!keepScore) {
      g.score = 0;
      g.lives = 3;
      setScore(0);
      setLives(3);
    }
    setLevel(lvl);
    g.phase = startNow ? 'playing' : 'ready';
    setPhase(g.phase);
  }, []);

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') ref.current.keys.left = true;
      if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') ref.current.keys.right = true;
      if (e.code === 'Space' && ref.current.phase !== 'playing') resetGame(1, false, true);
    };
    const up = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') ref.current.keys.left = false;
      if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') ref.current.keys.right = false;
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, [resetGame]);

  const handlePointer = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    const x = ((e.clientX - rect.left) / rect.width) * W;
    ref.current.paddleX = Math.max(ref.current.paddleW / 2 + 4, Math.min(W - ref.current.paddleW / 2 - 4, x));
  };

  useEffect(() => {
    let raf = 0;
    const loop = (now: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = sharp(canvas, W, H);
      if (!ctx) return;

      const g = ref.current;
      const dt = Math.min(0.035, g.lastTime ? (now - g.lastTime) / 1000 : 0.016);
      g.lastTime = now;
      g.time += dt;

      const triggerFinisher = (cx: number, cy: number, hue: number) => {
        g.finishing = true;
        g.clearTimer = 1.45;
        g.finishTextTimer = 1.45;
        g.shake = 22;
        g.flash = 0.95;
        g.bricks = [];
        g.score += 100;
        setScore(g.score);
        soundFx.playExplosion();
        setTimeout(() => soundFx.playExplosion(), 120);
        setTimeout(() => soundFx.playVictory(), 220);

        // Triple expanding shockwave rings across entire canvas
        g.waves.push(
          { x: cx, y: cy, r: 8, maxR: 520, life: 0.72, maxLife: 0.72, color: '#fde047' },
          { x: cx, y: cy, r: 4, maxR: 460, life: 0.9, maxLife: 0.9, color: `hsl(${hue}, 95%, 68%)` },
          { x: cx, y: cy, r: 2, maxR: 600, life: 1.05, maxLife: 1.05, color: '#ffffff' }
        );

        // 140+ blazing brick shards, confetti, and embers
        for (let k = 0; k < 140; k++) {
          const ang = (Math.PI * 2 * k) / 140 + (Math.random() - 0.5) * 0.25;
          const spd = 90 + Math.random() * 420;
          const isShard = k % 2 === 0;
          const life = 0.65 + Math.random() * 0.95;
          g.sparks.push({
            x: cx + (Math.random() - 0.5) * 14,
            y: cy + (Math.random() - 0.5) * 10,
            vx: Math.cos(ang) * spd,
            vy: Math.sin(ang) * spd - (isShard ? 80 : 40),
            hue: k % 4 === 0 ? 48 : (hue + Math.random() * 140) % 360,
            life,
            maxLife: life,
            size: isShard ? 5 + Math.random() * 7 : 2.5 + Math.random() * 3.5,
            rect: isShard,
            rot: Math.random() * Math.PI * 2,
            vrot: (Math.random() - 0.5) * 14,
          });
        }
      };

      if (g.phase === 'playing') {
        if (g.keys.left) g.paddleX -= 360 * dt;
        if (g.keys.right) g.paddleX += 360 * dt;
        g.paddleX = Math.max(g.paddleW / 2 + 4, Math.min(W - g.paddleW / 2 - 4, g.paddleX));

        if (g.wideTimer > 0) {
          g.wideTimer -= dt;
          if (g.wideTimer <= 0) g.paddleW = 86;
        }

        if (g.finishing) {
          g.clearTimer -= dt;
          g.finishTextTimer = Math.max(0, g.finishTextTimer - dt);
          if (g.clearTimer <= 0) {
            resetGame(g.level + 1, true, true);
          }
        } else {
          // Guided finisher: down to the last brick -> force-magnetize & detonate!
          if (g.bricks.length === 1 && g.balls.length > 0) {
            const target = g.bricks[0];
            const tx = target.x + target.w / 2;
            const ty = target.y + target.h / 2;
            for (const b of g.balls) {
              const dx = tx - b.x;
              const dy = ty - b.y;
              const dist = Math.hypot(dx, dy) || 1;
              const speed = Math.max(520, Math.hypot(b.vx, b.vy) * 1.06);
              b.vx = (dx / dist) * speed;
              b.vy = (dy / dist) * speed;
              // Emit fiery homing trail
              g.sparks.push({
                x: b.x,
                y: b.y,
                vx: (Math.random() - 0.5) * 40,
                vy: (Math.random() - 0.5) * 40,
                hue: 42 + Math.random() * 20,
                life: 0.25,
                maxLife: 0.25,
                size: 4,
              });
            }
          }

          // Update power-up drops
          for (const d of g.drops) d.y += 130 * dt;
          g.drops = g.drops.filter((d) => {
            if (d.y > H) return false;
            if (Math.abs(d.y - (H - 36)) < 16 && Math.abs(d.x - g.paddleX) < g.paddleW / 2 + 12) {
              soundFx.playMatch();
              if (d.type === 'wide') {
                g.paddleW = 132;
                g.wideTimer = 9;
              } else if (g.balls.length < 4 && g.balls[0]) {
                const b = g.balls[0];
                g.balls.push({ x: b.x, y: b.y, vx: -b.vx, vy: b.vy, r: 7 });
              }
              return false;
            }
            return true;
          });

          // Update balls
          const aliveBalls: Ball[] = [];
          for (const b of g.balls) {
            b.x += b.vx * dt;
            b.y += b.vy * dt;

            if (b.x - b.r < 0) {
              b.x = b.r;
              b.vx = Math.abs(b.vx);
              soundFx.playBeep(360, 0.02, 'triangle');
            } else if (b.x + b.r > W) {
              b.x = W - b.r;
              b.vx = -Math.abs(b.vx);
              soundFx.playBeep(360, 0.02, 'triangle');
            }
            if (b.y - b.r < 0) {
              b.y = b.r;
              b.vy = Math.abs(b.vy);
              soundFx.playBeep(420, 0.02, 'triangle');
            }

            // Paddle collision with angled rebound
            if (b.vy > 0 && b.y + b.r >= H - 40 && b.y - b.r <= H - 24 && Math.abs(b.x - g.paddleX) <= g.paddleW / 2 + b.r) {
              const hit = (b.x - g.paddleX) / (g.paddleW / 2);
              const speed = Math.hypot(b.vx, b.vy);
              const angle = hit * 1.15;
              b.vx = Math.sin(angle) * speed;
              b.vy = -Math.cos(angle) * speed;
              b.y = H - 40 - b.r;
              soundFx.playBeep(520, 0.03, 'triangle');
            }

            // Brick collisions
            for (let i = g.bricks.length - 1; i >= 0; i--) {
              const br = g.bricks[i];
              if (b.x + b.r > br.x && b.x - b.r < br.x + br.w && b.y + b.r > br.y && b.y - b.r < br.y + br.h) {
                if (g.bricks.length === 1) {
                  // BOOM — obliterate the final brick and blow up the whole screen!
                  triggerFinisher(br.x + br.w / 2, br.y + br.h / 2, br.hue);
                  break;
                }

                const overlapX = Math.min(b.x + b.r - br.x, br.x + br.w - (b.x - b.r));
                const overlapY = Math.min(b.y + b.r - br.y, br.y + br.h - (b.y - b.r));
                if (overlapX < overlapY) b.vx = -b.vx;
                else b.vy = -b.vy;

                br.hp -= 1;
                g.score += 10;
                setScore(g.score);
                for (let k = 0; k < 8; k++) {
                  const life = 0.45 + Math.random() * 0.2;
                  g.sparks.push({
                    x: br.x + br.w / 2,
                    y: br.y + br.h / 2,
                    vx: (Math.random() - 0.5) * 200,
                    vy: (Math.random() - 0.5) * 200,
                    hue: br.hue,
                    life,
                    maxLife: life,
                    size: 2.8,
                  });
                }

                if (br.hp <= 0) {
                  g.bricks.splice(i, 1);
                  g.shake = Math.max(g.shake, 2.5);
                  soundFx.playBeep(580 + (br.hue % 240), 0.04, 'triangle');
                  if (Math.random() < 0.16) {
                    g.drops.push({ x: br.x + br.w / 2, y: br.y + br.h / 2, type: Math.random() < 0.5 ? 'wide' : 'multi' });
                  }
                } else {
                  soundFx.playBeep(320, 0.03, 'square');
                }
                break;
              }
            }

            if (g.finishing) break;
            if (b.y - b.r < H + 12) aliveBalls.push(b);
          }

          if (!g.finishing) {
            g.balls = aliveBalls;
            if (g.balls.length === 0) {
              g.lives -= 1;
              setLives(g.lives);
              if (g.lives <= 0) {
                g.phase = 'over';
                setPhase('over');
                soundFx.playGameOver();
                setBest((prev) => {
                  const nb = Math.max(prev, g.score);
                  saveGameState('breakout', { best: nb });
                  return nb;
                });
                recordGameStats('breakout', g.score, false);
              } else {
                soundFx.playExplosion();
                g.shake = 8;
                g.balls = [{ x: g.paddleX, y: H - 58, vx: 185, vy: -265, r: 7 }];
              }
            }
          }
        }
      }

      // Decay screen shake & flash
      g.shake = Math.max(0, g.shake - dt * 28);
      g.flash = Math.max(0, g.flash - dt * 2.2);

      // Update shockwaves
      for (const w of g.waves) {
        w.life -= dt;
        const p = 1 - Math.max(0, w.life / w.maxLife);
        w.r = w.maxR * (1 - Math.pow(1 - p, 2.6));
      }
      g.waves = g.waves.filter((w) => w.life > 0);

      // Update sparks & shards
      for (const s of g.sparks) {
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.vy += (s.rect ? 340 : 200) * dt;
        if (s.rot !== undefined && s.vrot !== undefined) s.rot += s.vrot * dt;
        s.life -= dt;
      }
      g.sparks = g.sparks.filter((s) => s.life > 0);

      ctx.save();
      if (g.shake > 0.2) {
        const sx = (Math.random() - 0.5) * g.shake;
        const sy = (Math.random() - 0.5) * g.shake;
        ctx.translate(sx, sy);
      }

      // Draw rich dark-studio canvas backdrop
      const bg = ctx.createLinearGradient(0, 0, 0, H);
      bg.addColorStop(0, '#0f1722');
      bg.addColorStop(1, '#182436');
      ctx.fillStyle = bg;
      ctx.fillRect(-20, -20, W + 40, H + 40);

      // Draw 3D beveled bricks with specular top highlight (pulsing target on last brick!)
      for (const br of g.bricks) {
        const isLast = g.bricks.length === 1;
        if (isLast) {
          const pulse = 0.5 + 0.5 * Math.sin(g.time * 18);
          ctx.save();
          ctx.shadowColor = '#fde047';
          ctx.shadowBlur = 14 + pulse * 14;
          ctx.strokeStyle = `rgba(253,224,71,${0.55 + pulse * 0.45})`;
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.roundRect(br.x - 3, br.y - 3, br.w + 6, br.h + 6, 7);
          ctx.stroke();
          ctx.restore();
        }

        ctx.fillStyle = 'rgba(0,0,0,0.38)';
        ctx.beginPath();
        ctx.roundRect(br.x, br.y + 4, br.w, br.h, 5);
        ctx.fill();

        const bGrad = ctx.createLinearGradient(0, br.y, 0, br.y + br.h);
        bGrad.addColorStop(0, isLast ? '#fef08a' : `hsl(${br.hue}, 72%, ${br.hp > 1 ? 74 : 64}%)`);
        bGrad.addColorStop(1, isLast ? '#f59e0b' : `hsl(${br.hue}, 68%, ${br.hp > 1 ? 48 : 38}%)`);
        ctx.fillStyle = bGrad;
        ctx.beginPath();
        ctx.roundRect(br.x, br.y, br.w, br.h, 5);
        ctx.fill();

        ctx.fillStyle = 'rgba(255,255,255,0.32)';
        ctx.beginPath();
        ctx.roundRect(br.x + 2, br.y + 2, br.w - 4, 5, 3);
        ctx.fill();
      }

      // Draw power-ups
      for (const d of g.drops) {
        ctx.fillStyle = d.type === 'wide' ? '#38bdf8' : '#fbbf24';
        ctx.beginPath();
        ctx.roundRect(d.x - 13, d.y - 8, 26, 16, 8);
        ctx.fill();
        ctx.fillStyle = '#0b1120';
        ctx.font = 'bold 10px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(d.type === 'wide' ? '↔' : '×2', d.x, d.y + 4);
      }

      // Draw 3D metallic paddle
      const px = g.paddleX - g.paddleW / 2;
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.beginPath();
      ctx.roundRect(px, H - 34, g.paddleW, 13, 6);
      ctx.fill();
      const pGrad = ctx.createLinearGradient(0, H - 40, 0, H - 26);
      pGrad.addColorStop(0, '#f8fafc');
      pGrad.addColorStop(0.55, '#94a3b8');
      pGrad.addColorStop(1, '#475569');
      ctx.fillStyle = pGrad;
      ctx.beginPath();
      ctx.roundRect(px, H - 40, g.paddleW, 14, 7);
      ctx.fill();

      // Draw glossy glass balls (fiery golden on last-brick finisher!)
      if (!g.finishing) {
        for (const b of g.balls) {
          const isHoming = g.bricks.length === 1;
          const rad = ctx.createRadialGradient(b.x - 2, b.y - 2, 1, b.x, b.y, b.r * (isHoming ? 1.4 : 1));
          rad.addColorStop(0, '#ffffff');
          rad.addColorStop(0.55, isHoming ? '#fde047' : '#bae6fd');
          rad.addColorStop(1, isHoming ? '#ef4444' : '#0284c7');
          ctx.fillStyle = rad;
          ctx.beginPath();
          ctx.arc(b.x, b.y, b.r * (isHoming ? 1.25 : 1), 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Shockwaves
      for (const w of g.waves) {
        const alpha = Math.max(0, w.life / w.maxLife);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.strokeStyle = w.color;
        ctx.lineWidth = 10 * alpha + 2;
        ctx.beginPath();
        ctx.arc(w.x, w.y, w.r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Sparks & spinning brick shards
      for (const s of g.sparks) {
        const alpha = Math.max(0, s.life / s.maxLife);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = `hsl(${s.hue}, 90%, 66%)`;
        if (s.rect) {
          ctx.translate(s.x, s.y);
          ctx.rotate(s.rot || 0);
          ctx.fillRect(-s.size / 2, -s.size / 3, s.size, s.size * 0.65);
        } else {
          ctx.beginPath();
          ctx.arc(s.x, s.y, s.size, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // Supernova white-gold flash
      if (g.flash > 0.01) {
        ctx.fillStyle = `rgba(255, 248, 200, ${g.flash * 0.72})`;
        ctx.fillRect(-20, -20, W + 40, H + 40);
      }

      // Celebratory universal level-clear star burst
      if (g.finishTextTimer > 0) {
        const p = 1 - g.finishTextTimer / 1.45;
        const scale = 0.7 + Math.sin(Math.min(1, p * 2.4) * Math.PI * 0.5) * 0.5;
        ctx.save();
        ctx.translate(W / 2, H / 2);
        ctx.scale(scale, scale);
        ctx.globalAlpha = Math.max(0, 1 - Math.max(0, (p - 0.55) / 0.45));
        ctx.font = '900 58px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#fde047';
        ctx.strokeStyle = '#78350f';
        ctx.lineWidth = 4;
        ctx.strokeText(`★ L${g.level + 1} ★`, 0, 0);
        ctx.fillText(`★ L${g.level + 1} ★`, 0, 0);
        ctx.restore();
      }

      ctx.restore();

      raf = window.requestAnimationFrame(loop);
    };
    raf = window.requestAnimationFrame(loop);
    return () => window.cancelAnimationFrame(raf);
  }, [resetGame]);

  return (
    <div className="flex flex-col items-center gap-3 w-full max-w-md mx-auto select-none" dir={ar ? 'rtl' : 'ltr'}>
      <div className="arcade-panel w-full flex items-center justify-between gap-2 p-2.5 rounded-xl text-xs">
        <button type="button" onClick={() => resetGame(1, false, true)} className="arcade-btn-primary flex items-center gap-1.5 px-3 py-1.5 rounded-lg">
          <RotateCcw className="w-3.5 h-3.5" />
          <span>{ar ? 'جديد' : 'New'}</span>
        </button>
        <div className="flex items-center gap-3 font-num">
          <span className="flex items-center gap-0.5" style={{ color: 'var(--arcade-danger)' }}>
            {Array.from({ length: lives }).map((_, i) => <Heart key={i} className="w-3.5 h-3.5 fill-current" />)}
          </span>
          <span>L{level}</span>
          <strong className="arcade-accent">{score}</strong>
        </div>
      </div>

      <div
        className="relative w-full max-w-[380px] aspect-[38/50] rounded-2xl overflow-hidden border touch-none"
        style={{ borderColor: 'var(--arcade-border-strong)', boxShadow: 'var(--shadow-elevated)' }}
      >
        <canvas
          ref={canvasRef}
          width={W}
          height={H}
          onPointerDown={handlePointer}
          onPointerMove={handlePointer}
          className="w-full h-full block cursor-ew-resize"
        />

        {phase === 'ready' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/45 backdrop-blur-[1px] text-white p-5 text-center space-y-4">
            <h3 className="text-2xl font-extrabold">{ar ? 'محطم الطوب' : 'Breakout'}</h3>
            <p className="text-xs text-white/80">{ar ? 'اسحب بالإصبع لتحريك المضرب وتكسير جميع الطوب.' : 'Drag paddle directly to shatter every beveled brick.'}</p>
            <button type="button" onClick={() => resetGame(1, false, true)} className="arcade-btn-primary inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl text-sm">
              <Play className="w-4 h-4 fill-current" />
              {ar ? 'ابدأ اللعب' : 'Start Game'}
            </button>
          </div>
        )}

        {phase === 'over' && score >= best && score > 0 && (
          <VictoryOverlay
            gameId="breakout"
            headline={ar ? 'رقم قياسي! ▬' : 'NEW RECORD! ▬'}
            score={score}
            subline={`🏆 ${best} · L${level}`}
            onReplay={() => resetGame(1, false, true)}
            replayLabel={ar ? 'إعادة المحاولة' : 'Play Again'}
          />
        )}
        {phase === 'over' && (score < best || score === 0) && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/65 backdrop-blur-sm text-white p-6 text-center space-y-4">
            <Trophy className="w-12 h-12 text-amber-300" />
            <div className="text-3xl font-extrabold font-num">{score}</div>
            <div className="text-xs text-white/75 font-num">{ar ? `أعلى نتيجة: ${best}` : `Best: ${best}`}</div>
            <button type="button" onClick={() => resetGame(1, false, true)} className="arcade-btn-primary px-6 py-2.5 rounded-xl text-sm">
              {ar ? 'إعادة المحاولة' : 'Play Again'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
