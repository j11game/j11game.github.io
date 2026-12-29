import React, { useEffect, useRef, useState, useCallback } from 'react';
import { Language } from '../types/arcade';
import { soundFx } from '../utils/audio';
import { sharp } from '../engine/sharp';
import { recordGameStats } from '../utils/storage';
import { VictoryOverlay } from '../components/VictoryOverlay';
import { RotateCcw, Bot, Users, Flame } from 'lucide-react';

interface TankDuelGameProps {
  lang: Language;
}

const W = 400;
const H = 520;
const WIN_SCORE = 3;

interface Wall {
  x: number;
  y: number;
  w: number;
  h: number;
  hp: number; // -1 = indestructible steel, 1..2 = destructible crate
}

interface Tank {
  x: number;
  y: number;
  angle: number;
  vx: number;
  vy: number;
  r: number;
  cooldown: number;
  recoil: number;
  shield: number;
  triple: number;
  speedBoost: number;
  alive: boolean;
  color: string;
  glow: string;
}

interface Bullet {
  x: number;
  y: number;
  vx: number;
  vy: number;
  owner: 1 | 2;
  bounces: number;
  life: number;
  trail: Array<[number, number]>;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
}

interface PowerUp {
  x: number;
  y: number;
  kind: 'triple' | 'shield' | 'speed';
  pulse: number;
}

// Seeded PRNG for crisp procedural symmetric arenas
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function buildProceduralArena(seed: number): Wall[] {
  const rng = mulberry32(seed);
  const walls: Wall[] = [];
  const pattern = Math.floor(rng() * 3);

  // Center tactical steel pillars (symmetric vertically so fair for both players)
  if (pattern === 0) {
    walls.push({ x: 158, y: H / 2 - 12, w: 84, h: 24, hp: -1 });
    walls.push({ x: 48, y: 150, w: 62, h: 20, hp: -1 });
    walls.push({ x: W - 110, y: H - 170, w: 62, h: 20, hp: -1 });
    walls.push({ x: W - 110, y: 150, w: 62, h: 20, hp: 2 });
    walls.push({ x: 48, y: H - 170, w: 62, h: 20, hp: 2 });
  } else if (pattern === 1) {
    walls.push({ x: 64, y: H / 2 - 12, w: 86, h: 24, hp: -1 });
    walls.push({ x: W - 150, y: H / 2 - 12, w: 86, h: 24, hp: -1 });
    walls.push({ x: 175, y: 135, w: 50, h: 22, hp: 2 });
    walls.push({ x: 175, y: H - 157, w: 50, h: 22, hp: 2 });
  } else {
    walls.push({ x: 112, y: 182, w: 22, h: 66, hp: -1 });
    walls.push({ x: W - 134, y: H - 248, w: 22, h: 66, hp: -1 });
    walls.push({ x: W - 134, y: 182, w: 22, h: 66, hp: 2 });
    walls.push({ x: 112, y: H - 248, w: 22, h: 66, hp: 2 });
    walls.push({ x: 176, y: H / 2 - 14, w: 48, h: 28, hp: 2 });
  }

  // Extra randomized destructible cover pair
  const cx = 60 + Math.floor(rng() * 90);
  const cy = 105 + Math.floor(rng() * 55);
  walls.push({ x: cx, y: cy, w: 34, h: 20, hp: 2 });
  walls.push({ x: W - cx - 34, y: H - cy - 20, w: 34, h: 20, hp: 2 });

  return walls;
}

function circleRectCollide(cx: number, cy: number, r: number, w: Wall): boolean {
  const closestX = Math.max(w.x, Math.min(cx, w.x + w.w));
  const closestY = Math.max(w.y, Math.min(cy, w.y + w.h));
  const dx = cx - closestX;
  const dy = cy - closestY;
  return dx * dx + dy * dy < r * r;
}

export const TankDuelGame: React.FC<TankDuelGameProps> = ({ lang }) => {
  const ar = lang === 'ar';
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [vsCpu, setVsCpu] = useState<boolean>(false);
  const [scores, setScores] = useState<{ 1: number; 2: number }>({ 1: 0, 2: 0 });
  const [winner, setWinner] = useState<0 | 1 | 2>(0);
  const [roundBanner, setRoundBanner] = useState<string>('');

  const vsCpuRef = useRef(vsCpu);
  vsCpuRef.current = vsCpu;
  const scoresRef = useRef(scores);
  scoresRef.current = scores;
  const winnerRef = useRef(winner);
  winnerRef.current = winner;

  const inputRef = useRef({
    p1: { up: false, down: false, left: false, right: false, fire: false },
    p2: { up: false, down: false, left: false, right: false, fire: false },
  });

  const simRef = useRef<{
    t1: Tank;
    t2: Tank;
    walls: Wall[];
    bullets: Bullet[];
    particles: Particle[];
    powerUps: PowerUp[];
    shake: number;
    roundSeed: number;
    roundFreeze: number;
    puTimer: number;
  }>({
    t1: { x: W / 2, y: H - 56, angle: -Math.PI / 2, vx: 0, vy: 0, r: 15, cooldown: 0, recoil: 0, shield: 0, triple: 0, speedBoost: 0, alive: true, color: '#38bdf8', glow: '#7dd3fc' },
    t2: { x: W / 2, y: 56, angle: Math.PI / 2, vx: 0, vy: 0, r: 15, cooldown: 0, recoil: 0, shield: 0, triple: 0, speedBoost: 0, alive: true, color: '#fb7185', glow: '#fda4af' },
    walls: buildProceduralArena(101),
    bullets: [],
    particles: [],
    powerUps: [],
    shake: 0,
    roundSeed: 101,
    roundFreeze: 0,
    puTimer: 260,
  });

  const initRound = useCallback((seedOffset = 1) => {
    const s = simRef.current;
    s.roundSeed += seedOffset + Math.floor(Math.random() * 97);
    s.walls = buildProceduralArena(s.roundSeed);
    s.bullets = [];
    s.particles = [];
    s.powerUps = [];
    s.shake = 0;
    s.roundFreeze = 0;
    s.puTimer = 220;
    s.t1 = { x: W / 2, y: H - 52, angle: -Math.PI / 2, vx: 0, vy: 0, r: 15, cooldown: 15, recoil: 0, shield: 0, triple: 0, speedBoost: 0, alive: true, color: '#38bdf8', glow: '#7dd3fc' };
    s.t2 = { x: W / 2, y: 52, angle: Math.PI / 2, vx: 0, vy: 0, r: 15, cooldown: 15, recoil: 0, shield: 0, triple: 0, speedBoost: 0, alive: true, color: '#fb7185', glow: '#fda4af' };
    setRoundBanner('');
  }, []);

  const resetMatch = useCallback(
    (cpuMode?: boolean) => {
      if (cpuMode !== undefined) {
        setVsCpu(cpuMode);
        vsCpuRef.current = cpuMode;
      }
      setScores({ 1: 0, 2: 0 });
      scoresRef.current = { 1: 0, 2: 0 };
      setWinner(0);
      winnerRef.current = 0;
      soundFx.playBeep(560, 0.05, 'triangle');
      initRound(7);
    },
    [initRound]
  );

  // Keyboard bindings (P1: WASD + Space, P2: Arrows + Enter)
  useEffect(() => {
    const setKey = (key: string, down: boolean, e: KeyboardEvent) => {
      const k = key.toLowerCase();
      const inp = inputRef.current;
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) {
        e.preventDefault();
      }
      if (k === 'w') inp.p1.up = down;
      else if (k === 's') inp.p1.down = down;
      else if (k === 'a') inp.p1.left = down;
      else if (k === 'd') inp.p1.right = down;
      else if (k === ' ') inp.p1.fire = down;
      else if (k === 'arrowup') {
        if (vsCpuRef.current) inp.p1.up = down;
        else inp.p2.up = down;
      } else if (k === 'arrowdown') {
        if (vsCpuRef.current) inp.p1.down = down;
        else inp.p2.down = down;
      } else if (k === 'arrowleft') {
        if (vsCpuRef.current) inp.p1.left = down;
        else inp.p2.left = down;
      } else if (k === 'arrowright') {
        if (vsCpuRef.current) inp.p1.right = down;
        else inp.p2.right = down;
      } else if (k === 'enter') inp.p2.fire = down;
    };
    const onDown = (e: KeyboardEvent) => setKey(e.key, true, e);
    const onUp = (e: KeyboardEvent) => setKey(e.key, false, e);
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    return () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
    };
  }, []);

  // Main 60fps Physics & Procedural Renderer
  useEffect(() => {
    let raf = 0;

    const spawnBurst = (x: number, y: number, color: string, count: number, speed = 3.8) => {
      const s = simRef.current;
      for (let i = 0; i < count; i++) {
        const ang = Math.random() * Math.PI * 2;
        const sp = 0.8 + Math.random() * speed;
        s.particles.push({
          x,
          y,
          vx: Math.cos(ang) * sp,
          vy: Math.sin(ang) * sp,
          life: 24 + Math.floor(Math.random() * 20),
          maxLife: 44,
          size: 2 + Math.random() * 3.5,
          color,
        });
      }
    };

    const fireTank = (t: Tank, owner: 1 | 2) => {
      const s = simRef.current;
      if (!t.alive || t.cooldown > 0) return;
      const spreadAngles = t.triple > 0 ? [-0.2, 0, 0.2] : [0];
      for (const da of spreadAngles) {
        const a = t.angle + da;
        const bx = t.x + Math.cos(a) * (t.r + 7);
        const by = t.y + Math.sin(a) * (t.r + 7);
        s.bullets.push({
          x: bx,
          y: by,
          vx: Math.cos(a) * 5.6,
          vy: Math.sin(a) * 5.6,
          owner,
          bounces: 2,
          life: 220,
          trail: [],
        });
      }
      t.cooldown = t.triple > 0 ? 22 : 26;
      t.recoil = 5;
      soundFx.playShoot();
      spawnBurst(t.x + Math.cos(t.angle) * (t.r + 6), t.y + Math.sin(t.angle) * (t.r + 6), '#fef08a', 5, 2.2);
    };

    const moveTank = (t: Tank, ctl: { up: boolean; down: boolean; left: boolean; right: boolean }, other: Tank) => {
      if (!t.alive) return;
      const s = simRef.current;
      const turnRate = 0.068;
      if (ctl.left) t.angle -= turnRate;
      if (ctl.right) t.angle += turnRate;
      const thrust = (ctl.up ? 1 : 0) - (ctl.down ? 0.65 : 0);
      const speed = t.speedBoost > 0 ? 3.2 : 2.35;
      const nx = t.x + Math.cos(t.angle) * thrust * speed;
      const ny = t.y + Math.sin(t.angle) * thrust * speed;

      const tryPos = (px: number, py: number) => {
        if (px < t.r + 6 || px > W - t.r - 6 || py < t.r + 6 || py > H - t.r - 6) return false;
        if (other.alive && Math.hypot(px - other.x, py - other.y) < t.r + other.r + 2) return false;
        for (const w of s.walls) {
          if (circleRectCollide(px, py, t.r, w)) return false;
        }
        return true;
      };

      if (tryPos(nx, t.y)) t.x = nx;
      if (tryPos(t.x, ny)) t.y = ny;

      if (t.cooldown > 0) t.cooldown--;
      if (t.recoil > 0) t.recoil *= 0.78;
      if (t.shield > 0) t.shield--;
      if (t.triple > 0) t.triple--;
      if (t.speedBoost > 0) t.speedBoost--;
    };

    const runBotAI = () => {
      const s = simRef.current;
      const bot = s.t2;
      const target = s.t1;
      if (!bot.alive || !target.alive) return { up: false, down: false, left: false, right: false, fire: false };

      const desired = Math.atan2(target.y - bot.y, target.x - bot.x);
      let diff = desired - bot.angle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;

      const dist = Math.hypot(target.x - bot.x, target.y - bot.y);
      const aheadX = bot.x + Math.cos(bot.angle) * 28;
      const aheadY = bot.y + Math.sin(bot.angle) * 28;
      const blocked =
        aheadX < 24 ||
        aheadX > W - 24 ||
        aheadY < 24 ||
        aheadY > H - 24 ||
        s.walls.some((w) => circleRectCollide(aheadX, aheadY, bot.r + 2, w));

      return {
        left: diff < -0.1 || (blocked && Math.sin(performance.now() / 400) > 0),
        right: diff > 0.1 || (blocked && Math.sin(performance.now() / 400) <= 0),
        up: !blocked && dist > 125,
        down: blocked || dist < 85,
        fire: Math.abs(diff) < 0.22 && bot.cooldown === 0,
      };
    };

    const awardRound = (roundWinner: 1 | 2) => {
      const s = simRef.current;
      s.roundFreeze = 75;
      const nextScores = { ...scoresRef.current, [roundWinner]: scoresRef.current[roundWinner] + 1 };
      scoresRef.current = nextScores;
      setScores(nextScores);

      if (nextScores[roundWinner] >= WIN_SCORE) {
        winnerRef.current = roundWinner;
        setWinner(roundWinner);
        soundFx.playVictory('tank_duel');
        if (vsCpuRef.current) recordGameStats('tank_duel', roundWinner === 1 ? 600 + (WIN_SCORE - nextScores[2]) * 100 : nextScores[1] * 100, roundWinner === 1);
      } else {
        setRoundBanner(
          roundWinner === 1
            ? ar
              ? 'نقطة للاعب 1 (الأزرق)!'
              : 'Point Player 1 (Blue)!'
            : vsCpuRef.current
              ? ar
                ? 'نقطة للكمبيوتر!'
                : 'Point CPU!'
              : ar
                ? 'نقطة للاعب 2 (الأحمر)!'
                : 'Point Player 2 (Red)!'
        );
      }
    };

    const tick = () => {
      const s = simRef.current;
      if (winnerRef.current === 0) {
        if (s.roundFreeze > 0) {
          s.roundFreeze--;
          if (s.roundFreeze === 0) initRound(1);
        } else {
          const p1Ctl = inputRef.current.p1;
          const p2Ctl = vsCpuRef.current ? runBotAI() : inputRef.current.p2;

          moveTank(s.t1, p1Ctl, s.t2);
          moveTank(s.t2, p2Ctl, s.t1);
          if (p1Ctl.fire) fireTank(s.t1, 1);
          if (p2Ctl.fire) fireTank(s.t2, 2);

          // Spawn procedural power-up in middle lane
          s.puTimer--;
          if (s.puTimer <= 0 && s.powerUps.length < 2) {
            s.puTimer = 340;
            const px = 44 + Math.random() * (W - 88);
            const py = H * 0.34 + Math.random() * (H * 0.32);
            if (!s.walls.some((w) => circleRectCollide(px, py, 16, w))) {
              const kinds: PowerUp['kind'][] = ['triple', 'shield', 'speed'];
              s.powerUps.push({ x: px, y: py, kind: kinds[Math.floor(Math.random() * 3)], pulse: 0 });
            }
          }

          // Collect power-ups
          for (let i = s.powerUps.length - 1; i >= 0; i--) {
            const pu = s.powerUps[i];
            pu.pulse += 0.08;
            for (const t of [s.t1, s.t2]) {
              if (t.alive && Math.hypot(t.x - pu.x, t.y - pu.y) < t.r + 12) {
                if (pu.kind === 'triple') t.triple = 420;
                else if (pu.kind === 'shield') t.shield = 480;
                else t.speedBoost = 420;
                soundFx.playMatch();
                spawnBurst(pu.x, pu.y, '#facc15', 12, 3);
                s.powerUps.splice(i, 1);
                break;
              }
            }
          }

          // Bullets physics + wall ricochet + crate destruction + tank hit
          for (let i = s.bullets.length - 1; i >= 0; i--) {
            const b = s.bullets[i];
            b.trail.push([b.x, b.y]);
            if (b.trail.length > 7) b.trail.shift();
            b.x += b.vx;
            b.y += b.vy;
            b.life--;

            let remove = b.life <= 0;

            // Arena borders bounce
            if (b.x < 6 || b.x > W - 6) {
              if (b.bounces > 0) {
                b.vx = -b.vx;
                b.x = Math.max(6, Math.min(W - 6, b.x));
                b.bounces--;
                soundFx.playBeep(680, 0.025, 'triangle');
                spawnBurst(b.x, b.y, '#fde68a', 4, 2);
              } else remove = true;
            }
            if (b.y < 6 || b.y > H - 6) {
              if (b.bounces > 0) {
                b.vy = -b.vy;
                b.y = Math.max(6, Math.min(H - 6, b.y));
                b.bounces--;
                soundFx.playBeep(680, 0.025, 'triangle');
                spawnBurst(b.x, b.y, '#fde68a', 4, 2);
              } else remove = true;
            }

            // Wall collisions
            if (!remove) {
              for (let wi = s.walls.length - 1; wi >= 0; wi--) {
                const w = s.walls[wi];
                if (b.x > w.x - 4 && b.x < w.x + w.w + 4 && b.y > w.y - 4 && b.y < w.y + w.h + 4) {
                  if (w.hp > 0) {
                    w.hp--;
                    spawnBurst(b.x, b.y, '#f59e0b', 10, 3);
                    if (w.hp === 0) {
                      s.walls.splice(wi, 1);
                      soundFx.playCapture();
                    } else {
                      soundFx.playBeep(360, 0.04, 'square');
                    }
                    remove = true;
                  } else if (b.bounces > 0) {
                    const prevX = b.x - b.vx;
                    const hitHoriz = prevX <= w.x - 3 || prevX >= w.x + w.w + 3;
                    if (hitHoriz) b.vx = -b.vx;
                    else b.vy = -b.vy;
                    b.bounces--;
                    soundFx.playBeep(760, 0.03, 'triangle');
                    spawnBurst(b.x, b.y, '#93c5fd', 5, 2.2);
                  } else {
                    remove = true;
                  }
                  break;
                }
              }
            }

            // Tank hits (owner immune for first 12 ticks so bounce-back is possible!)
            if (!remove) {
              const targets: Array<[Tank, 1 | 2]> = [
                [s.t1, 1],
                [s.t2, 2],
              ];
              for (const [tk, tid] of targets) {
                if (!tk.alive) continue;
                if (tid === b.owner && b.life > 205) continue;
                if (Math.hypot(b.x - tk.x, b.y - tk.y) < tk.r + 4) {
                  remove = true;
                  if (tk.shield > 0) {
                    tk.shield = 0;
                    soundFx.playCheck();
                    spawnBurst(tk.x, tk.y, '#38bdf8', 16, 4);
                  } else {
                    tk.alive = false;
                    s.shake = 12;
                    soundFx.playExplosion();
                    spawnBurst(tk.x, tk.y, tk.color, 26, 5.2);
                    spawnBurst(tk.x, tk.y, '#fef08a', 14, 3.6);
                    awardRound(tid === 1 ? 2 : 1);
                  }
                  break;
                }
              }
            }

            if (remove) s.bullets.splice(i, 1);
          }
        }
      }

      // Particles update
      for (let i = s.particles.length - 1; i >= 0; i--) {
        const p = s.particles[i];
        p.x += p.vx;
        p.y += p.vy;
        p.vx *= 0.95;
        p.vy *= 0.95;
        p.life--;
        if (p.life <= 0) s.particles.splice(i, 1);
      }
      if (s.shake > 0) s.shake *= 0.85;

      // Render Canvas
      const cv = canvasRef.current;
      const ctx = cv && sharp(cv, W, H);
      if (ctx) {
        ctx.save();
        if (s.shake > 0.4) {
          ctx.translate((Math.random() - 0.5) * s.shake, (Math.random() - 0.5) * s.shake);
        }

        // Tactical grid floor
        ctx.fillStyle = '#09151c';
        ctx.fillRect(0, 0, W, H);
        ctx.strokeStyle = 'rgba(56,189,248,0.07)';
        ctx.lineWidth = 1;
        for (let gx = 0; gx <= W; gx += 25) {
          ctx.beginPath();
          ctx.moveTo(gx, 0);
          ctx.lineTo(gx, H);
          ctx.stroke();
        }
        for (let gy = 0; gy <= H; gy += 25) {
          ctx.beginPath();
          ctx.moveTo(0, gy);
          ctx.lineTo(W, gy);
          ctx.stroke();
        }

        // Center divider line
        ctx.strokeStyle = 'rgba(255,255,255,0.12)';
        ctx.setLineDash([6, 6]);
        ctx.beginPath();
        ctx.moveTo(0, H / 2);
        ctx.lineTo(W, H / 2);
        ctx.stroke();
        ctx.setLineDash([]);

        // Walls (Steel vs Destructible Crates)
        for (const w of s.walls) {
          if (w.hp < 0) {
            const g = ctx.createLinearGradient(w.x, w.y, w.x, w.y + w.h);
            g.addColorStop(0, '#475569');
            g.addColorStop(1, '#1e293b');
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.roundRect(w.x, w.y, w.w, w.h, 5);
            ctx.fill();
            ctx.strokeStyle = '#94a3b8';
            ctx.lineWidth = 1.5;
            ctx.stroke();
          } else {
            ctx.fillStyle = w.hp === 2 ? '#b45309' : '#92400e';
            ctx.beginPath();
            ctx.roundRect(w.x, w.y, w.w, w.h, 4);
            ctx.fill();
            ctx.strokeStyle = '#fbbf24';
            ctx.lineWidth = 1.4;
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(w.x + 3, w.y + 3);
            ctx.lineTo(w.x + w.w - 3, w.y + w.h - 3);
            ctx.stroke();
          }
        }

        // Power-ups
        for (const pu of s.powerUps) {
          const r = 11 + Math.sin(pu.pulse) * 2;
          ctx.fillStyle = pu.kind === 'triple' ? '#f59e0b' : pu.kind === 'shield' ? '#38bdf8' : '#22c55e';
          ctx.beginPath();
          ctx.arc(pu.x, pu.y, r, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#0f172a';
          ctx.font = 'bold 12px system-ui';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(pu.kind === 'triple' ? '✦' : pu.kind === 'shield' ? '🛡' : '⚡', pu.x, pu.y + 1);
        }

        // Bullets & glowing ricochet trails
        for (const b of s.bullets) {
          for (let ti = 0; ti < b.trail.length; ti++) {
            const [tx, ty] = b.trail[ti];
            ctx.fillStyle = b.owner === 1 ? `rgba(56,189,248,${(ti + 1) / 14})` : `rgba(251,113,133,${(ti + 1) / 14})`;
            ctx.beginPath();
            ctx.arc(tx, ty, 3, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.fillStyle = '#fef08a';
          ctx.beginPath();
          ctx.arc(b.x, b.y, 4.2, 0, Math.PI * 2);
          ctx.fill();
        }

        // Sculpted Procedural Tanks
        const drawTank = (t: Tank) => {
          if (!t.alive) return;
          ctx.save();
          ctx.translate(t.x, t.y);
          ctx.rotate(t.angle);

          // Energy Shield Aura
          if (t.shield > 0) {
            ctx.strokeStyle = '#38bdf8';
            ctx.lineWidth = 2.5;
            ctx.beginPath();
            ctx.arc(0, 0, t.r + 6, 0, Math.PI * 2);
            ctx.stroke();
          }

          // Treads
          ctx.fillStyle = '#1e293b';
          ctx.beginPath();
          ctx.roundRect(-15, -14, 30, 7, 3);
          ctx.roundRect(-15, 7, 30, 7, 3);
          ctx.fill();

          // Armored Hull
          ctx.fillStyle = t.color;
          ctx.beginPath();
          ctx.roundRect(-13, -10, 26, 20, 5);
          ctx.fill();
          ctx.strokeStyle = t.glow;
          ctx.lineWidth = 1.5;
          ctx.stroke();

          // Cannon Barrel with recoil kick
          ctx.fillStyle = '#f8fafc';
          ctx.beginPath();
          ctx.roundRect(2 - t.recoil, -3, 18, 6, 2);
          ctx.fill();

          // Turret Dome
          ctx.fillStyle = '#0f172a';
          ctx.beginPath();
          ctx.arc(-1, 0, 6.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = t.glow;
          ctx.lineWidth = 1.5;
          ctx.stroke();

          ctx.restore();
        };

        drawTank(s.t1);
        drawTank(s.t2);

        // Explosion & spark particles
        for (const p of s.particles) {
          ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
        ctx.restore();
      }

      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [ar, initRound]);

  // Multi-touch pointer helpers for split-screen dual pads
  const bindBtn = (player: 'p1' | 'p2', key: 'up' | 'down' | 'left' | 'right' | 'fire') => ({
    onPointerDown: (e: React.PointerEvent) => {
      e.preventDefault();
      inputRef.current[player][key] = true;
    },
    onPointerUp: () => {
      inputRef.current[player][key] = false;
    },
    onPointerLeave: () => {
      inputRef.current[player][key] = false;
    },
    onPointerCancel: () => {
      inputRef.current[player][key] = false;
    },
  });

  return (
    <div className="w-full max-w-md mx-auto flex flex-col items-center gap-2.5 select-none">
      {/* Mode & Score Header */}
      <div className="w-full flex items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => resetMatch(false)}
            className={`px-2.5 py-1.5 rounded-xl font-extrabold flex items-center gap-1 cursor-pointer ${!vsCpu ? 'arcade-btn-primary' : 'arcade-btn'}`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>{ar ? '2 لاعبين (شاشة واحدة)' : '2P Split'}</span>
          </button>
          <button
            type="button"
            onClick={() => resetMatch(true)}
            className={`px-2.5 py-1.5 rounded-xl font-extrabold flex items-center gap-1 cursor-pointer ${vsCpu ? 'arcade-btn-primary' : 'arcade-btn'}`}
          >
            <Bot className="w-3.5 h-3.5" />
            <span>{ar ? 'ضد البوت' : 'vs Bot'}</span>
          </button>
        </div>

        <div className="arcade-well px-3 py-1 rounded-xl font-num font-black text-sm flex items-center gap-2" dir="ltr">
          <span style={{ color: '#38bdf8' }}>{scores[1]}</span>
          <span className="opacity-40">—</span>
          <span style={{ color: '#fb7185' }}>{scores[2]}</span>
        </div>

        <button
          type="button"
          onClick={() => resetMatch()}
          className="arcade-btn p-2 rounded-xl cursor-pointer"
          aria-label="Reset"
        >
          <RotateCcw className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Player 2 Top Touch Pad (Rotated 180° for face-to-face table play!) */}
      {!vsCpu && (
        <div className="w-full flex items-center justify-between gap-2 rotate-180 px-1" dir="ltr">
          <div className="flex items-center gap-1.5">
            <button type="button" {...bindBtn('p2', 'left')} className="arcade-btn w-11 h-11 rounded-xl font-black text-base touch-none">↺</button>
            <button type="button" {...bindBtn('p2', 'up')} className="arcade-btn w-11 h-11 rounded-xl font-black text-base touch-none">▲</button>
            <button type="button" {...bindBtn('p2', 'down')} className="arcade-btn w-11 h-11 rounded-xl font-black text-base touch-none">▼</button>
            <button type="button" {...bindBtn('p2', 'right')} className="arcade-btn w-11 h-11 rounded-xl font-black text-base touch-none">↻</button>
          </div>
          <button
            type="button"
            {...bindBtn('p2', 'fire')}
            className="h-11 px-4 rounded-xl font-black text-xs flex items-center gap-1.5 shadow-lg active:scale-95 touch-none cursor-pointer"
            style={{ backgroundColor: '#fb7185', color: '#fff' }}
          >
            <Flame className="w-4 h-4" />
            <span>P2</span>
          </button>
        </div>
      )}

      {/* Procedural Canvas Arena */}
      <div className="relative w-full rounded-2xl overflow-hidden border-2 shadow-2xl" style={{ borderColor: 'var(--arcade-border-strong)' }}>
        <canvas ref={canvasRef} width={W} height={H} className="w-full h-auto block touch-none" />

        {roundBanner && winner === 0 && (
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
            <div className="px-4 py-2 rounded-2xl bg-black/75 border border-white/25 text-white font-black text-sm shadow-xl">
              {roundBanner}
            </div>
          </div>
        )}

        {winner !== 0 && (
          <VictoryOverlay
            gameId="tank_duel"
            headline={
              winner === 1
                ? ar
                  ? 'فاز الأزرق (اللاعب 1)!'
                  : 'Blue Tank (P1) Wins!'
                : vsCpu
                  ? ar
                    ? 'فاز بوت الدبابات!'
                    : 'Tank Bot Wins!'
                  : ar
                    ? 'فاز الأحمر (اللاعب 2)!'
                    : 'Red Tank (P2) Wins!'
            }
            subline={`${scores[1]} — ${scores[2]}`}
            onReplay={() => resetMatch()}
            replayLabel={ar ? 'مباراة جديدة' : 'Rematch'}
          />
        )}
      </div>

      {/* Player 1 Bottom Touch Pad */}
      <div className="w-full flex items-center justify-between gap-2 px-1" dir="ltr">
        <div className="flex items-center gap-1.5">
          <button type="button" {...bindBtn('p1', 'left')} className="arcade-btn w-11 h-11 rounded-xl font-black text-base touch-none">↺</button>
          <button type="button" {...bindBtn('p1', 'up')} className="arcade-btn w-11 h-11 rounded-xl font-black text-base touch-none">▲</button>
          <button type="button" {...bindBtn('p1', 'down')} className="arcade-btn w-11 h-11 rounded-xl font-black text-base touch-none">▼</button>
          <button type="button" {...bindBtn('p1', 'right')} className="arcade-btn w-11 h-11 rounded-xl font-black text-base touch-none">↻</button>
        </div>
        <button
          type="button"
          {...bindBtn('p1', 'fire')}
          className="h-11 px-4 rounded-xl font-black text-xs flex items-center gap-1.5 shadow-lg active:scale-95 touch-none cursor-pointer"
          style={{ backgroundColor: '#38bdf8', color: '#04101a' }}
        >
          <Flame className="w-4 h-4" />
          <span>P1</span>
        </button>
      </div>

      <p className="text-[10px] arcade-muted text-center">
        {ar
          ? 'كمبيوتر: اللاعب 1 (WASD + Space) · اللاعب 2 (الأسهم + Enter) · الطلقات ترتد من الجدران الفولاذية!'
          : 'Desktop: P1 (WASD + Space) · P2 (Arrows + Enter) · Shells ricochet off steel walls!'}
      </p>
    </div>
  );
};
