import React, { useState, useEffect, useRef, useCallback } from 'react';
import { RotateCcw, Monitor, Users, Wifi } from 'lucide-react';
import { Language } from '../types/arcade';
import { soundFx } from '../utils/audio';
import { sharp } from '../engine/sharp';
import { VictoryOverlay } from '../components/VictoryOverlay';
import { Defeat } from '../components/Defeat';
import { recordGameStats, sandbox } from '../utils/storage';
import { btManager } from '../utils/bluetooth';
import { useLink } from '../hooks/useLink';

type Mode = 'cpu' | '2p' | 'p2p';
type Body = [x: number, y: number, vx: number, vy: number];
type Level = 'easy' | 'medium' | 'hard';

const W = 360;
const H = 560;
const GOAL_W = 128;
const PUCK_R = 16;
const MALLET_R = 26;
const WIN_SCORE = 7;

interface Props {
  lang: Language;
}

export const AirHockeyGame: React.FC<Props> = ({ lang }) => {
  const ar = lang === 'ar';
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const { connected, me } = useLink();
  const [mode, setMode] = useState<Mode>(btManager.status.connected ? 'p2p' : 'cpu');
  const [level, setLevel] = useState<Level>('medium');
  const [scores, setScores] = useState({ top: 0, bottom: 0 });
  const [winner, setWinner] = useState<'top' | 'bottom' | null>(null);

  const gRef = useRef({
    puck: { x: W / 2, y: H / 2, vx: 0, vy: 0 },
    top: { x: W / 2, y: 78, vx: 0, vy: 0 },
    bot: { x: W / 2, y: H - 78, vx: 0, vy: 0 },
    topScore: 0,
    botScore: 0,
    mode: 'cpu' as Mode,
    guest: false,
    sent: 0,
    hit: 0,
    level: 'medium' as Level,
    winner: null as 'top' | 'bottom' | null,
    sparks: [] as { x: number; y: number; vx: number; vy: number; life: number }[],
    pointers: new Map<number, 'top' | 'bot'>(),
    flash: 0,
    last: 0,
  });

  useEffect(() => {
    gRef.current.mode = mode;
    gRef.current.level = level;
    gRef.current.guest = mode === 'p2p' && me === 2;
  }, [mode, level, me]);

  const resetPuck = (toward: 'top' | 'bot') => {
    const g = gRef.current;
    g.puck = { x: W / 2, y: toward === 'top' ? H / 2 - 42 : H / 2 + 42, vx: 0, vy: 0 };
    g.top.x = W / 2;
    g.top.y = 78;
    g.bot.x = W / 2;
    g.bot.y = H - 78;
  };

  const resetMatch = useCallback((nextMode: Mode = mode) => {
    const g = gRef.current;
    g.mode = nextMode;
    g.topScore = 0;
    g.botScore = 0;
    g.winner = null;
    g.sparks = [];
    setMode(nextMode);
    setScores({ top: 0, bottom: 0 });
    setWinner(null);
    resetPuck('bot');
    soundFx.playBeep(500, 0.06, 'triangle');
  }, [mode]);

  // Over the Wi-Fi the host's phone moves the puck. Each player sees their own side at the bottom.
  useEffect(() => {
    if (connected) resetMatch('p2p');
    else if (gRef.current.mode === 'p2p') resetMatch('cpu');
    return btManager.listen('air_hockey', ({ type, payload }) => {
      const g = gRef.current, turn = ([x, y, vx, vy]: Body) => ({ x: W - x, y: H - y, vx: -vx, vy: -vy });
      if (g.mode !== 'p2p') return;
      if (type === 'NEW') return !g.guest && resetMatch('p2p');
      if (type === 'M') return !g.guest && void Object.assign(g.top, turn(payload as Body));
      if (type !== 'STATE' || !g.guest) return;
      const s = payload as { p: Body; m: Body; s: [number, number]; w: typeof g.winner }, p = turn(s.p), [bottom, top] = s.s;
      Object.assign(g.top, turn(s.m));
      if (top !== g.topScore || bottom !== g.botScore) {
        g.puck = p;
        if (top + bottom) {
          g.flash = 0.6;
          if (bottom > g.botScore) soundFx.playMatch();
          else soundFx.playExplosion();
        }
        g.topScore = top;
        g.botScore = bottom;
        setScores({ top, bottom });
      } else if (performance.now() - g.hit > 120) {
        // Just after a hit here the host has not seen it yet, so its news is old
        const near = Math.hypot(p.x - g.puck.x, p.y - g.puck.y) < 90 ? 0.4 : 1;
        g.puck = { ...p, x: g.puck.x + (p.x - g.puck.x) * near, y: g.puck.y + (p.y - g.puck.y) * near };
      }
      const w = s.w && (s.w === 'top' ? 'bottom' : 'top');
      if (w !== g.winner) setWinner((g.winner = w));
    });
  }, [connected]);
  const rematch = () => (gRef.current.guest ? void btManager.send({ game: 'air_hockey', type: 'NEW' }) : resetMatch());

  const toCanvas = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = canvasRef.current!.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * W,
      y: ((e.clientY - rect.top) / rect.height) * H,
    };
  };

  const clampMallet = (x: number, y: number, side: 'top' | 'bot') => ({
    x: Math.max(MALLET_R + 6, Math.min(W - MALLET_R - 6, x)),
    y: side === 'top'
      ? Math.max(MALLET_R + 6, Math.min(H / 2 - MALLET_R, y))
      : Math.max(H / 2 + MALLET_R, Math.min(H - MALLET_R - 6, y)),
  });

  const handleDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const pt = toCanvas(e);
    const side: 'top' | 'bot' = gRef.current.mode === '2p' && pt.y < H / 2 ? 'top' : 'bot';
    gRef.current.pointers.set(e.pointerId, side);
    e.currentTarget.setPointerCapture(e.pointerId);
    const pos = clampMallet(pt.x, pt.y, side);
    const m = gRef.current[side];
    m.vx = (pos.x - m.x) * 18;
    m.vy = (pos.y - m.y) * 18;
    m.x = pos.x;
    m.y = pos.y;
  };

  const handleMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    // A mouse guides the mallet without holding the button
    const side = gRef.current.pointers.get(e.pointerId) || (e.pointerType === 'mouse' && gRef.current.mode !== '2p' ? 'bot' : undefined);
    if (!side) return;
    const pt = toCanvas(e);
    const pos = clampMallet(pt.x, pt.y, side);
    const m = gRef.current[side];
    m.vx = (pos.x - m.x) * 26;
    m.vy = (pos.y - m.y) * 26;
    m.x = pos.x;
    m.y = pos.y;
  };

  const handleUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    gRef.current.pointers.delete(e.pointerId);
  };

  useEffect(() => {
    let raf = 0;
    const collideMallet = (m: { x: number; y: number; vx: number; vy: number }) => {
      const p = gRef.current.puck;
      const dx = p.x - m.x;
      const dy = p.y - m.y;
      const dist = Math.hypot(dx, dy);
      const minD = PUCK_R + MALLET_R;
      if (dist > 0 && dist < minD) {
        const nx = dx / dist;
        const ny = dy / dist;
        p.x = m.x + nx * minD;
        p.y = m.y + ny * minD;
        const relVx = p.vx - m.vx;
        const relVy = p.vy - m.vy;
        const sep = relVx * nx + relVy * ny;
        if (sep < 0) {
          p.vx -= 1.85 * sep * nx;
          p.vy -= 1.85 * sep * ny;
        }
        p.vx += m.vx * 0.28;
        p.vy += m.vy * 0.28;
        const spd = Math.hypot(p.vx, p.vy);
        if (spd > 780) {
          p.vx = (p.vx / spd) * 780;
          p.vy = (p.vy / spd) * 780;
        }
        if (m === gRef.current.bot) gRef.current.hit = performance.now();
        soundFx.playBeep(640, 0.03, 'triangle');
        for (let k = 0; k < 5; k++) {
          gRef.current.sparks.push({
            x: m.x + nx * MALLET_R,
            y: m.y + ny * MALLET_R,
            vx: (Math.random() - 0.5) * 200,
            vy: (Math.random() - 0.5) * 200,
            life: 0.35,
          });
        }
      }
    };

    const tick = (now: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = sharp(canvas, W, H);
      if (!ctx) return;

      const g = gRef.current;
      const dt = Math.min(0.025, g.last ? (now - g.last) / 1000 : 0.016);
      g.last = now;

      if (!g.winner) {
        // Computer opponent on top half
        if (g.mode === 'cpu') {
          const speed = g.level === 'easy' ? 190 : g.level === 'medium' ? 310 : 450;
          const targetX = g.puck.y < H * 0.55 ? g.puck.x : W / 2;
          const targetY = g.puck.y < H * 0.45 && g.puck.vy >= -30 ? Math.min(H / 2 - 48, g.puck.y - 8) : 78;
          const dx = targetX - g.top.x;
          const dy = targetY - g.top.y;
          const d = Math.hypot(dx, dy);
          if (d > 1) {
            const step = Math.min(d, speed * dt);
            const nx = (dx / d) * step;
            const ny = (dy / d) * step;
            g.top.vx = nx / dt;
            g.top.vy = ny / dt;
            g.top.x = Math.max(MALLET_R + 6, Math.min(W - MALLET_R - 6, g.top.x + nx));
            g.top.y = Math.max(MALLET_R + 6, Math.min(H / 2 - MALLET_R, g.top.y + ny));
          } else {
            g.top.vx = 0;
            g.top.vy = 0;
          }
        }

        // Puck physics
        const p = g.puck;
        if (sandbox.play) sandbox.play.eye = [p.x / W, p.y > H * 0.49 && p.y < H * 0.84 && p.vy > -90 ? p.y / H : 0.88];
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= Math.pow(0.84, dt);
        p.vy *= Math.pow(0.84, dt);

        if (p.x - PUCK_R < 6) { p.x = 6 + PUCK_R; p.vx = Math.abs(p.vx) * 0.92; soundFx.playBeep(280, 0.02, 'triangle'); }
        if (p.x + PUCK_R > W - 6) { p.x = W - 6 - PUCK_R; p.vx = -Math.abs(p.vx) * 0.92; soundFx.playBeep(280, 0.02, 'triangle'); }

        const inGoalX = Math.abs(p.x - W / 2) < GOAL_W / 2;
        if (p.y - PUCK_R < 6) {
          if (inGoalX) {
            if (g.guest) p.y = Math.max(p.y, -PUCK_R);
            else {
            g.botScore += 1;
            g.flash = 0.6;
            soundFx.playMatch();
            setScores({ top: g.topScore, bottom: g.botScore });
            if (g.botScore >= WIN_SCORE) {
              g.winner = 'bottom';
              setWinner('bottom');
              if (g.mode === 'cpu') recordGameStats('air_hockey', { easy: 200, medium: 500, hard: 800 }[g.level] + Math.round(((WIN_SCORE - g.topScore) / WIN_SCORE) * 200), true);
            } else resetPuck('top');
            }
          } else {
            p.y = 6 + PUCK_R;
            p.vy = Math.abs(p.vy) * 0.92;
            soundFx.playBeep(280, 0.02, 'triangle');
          }
        } else if (p.y + PUCK_R > H - 6) {
          if (inGoalX) {
            if (g.guest) p.y = Math.min(p.y, H + PUCK_R);
            else {
            g.topScore += 1;
            g.flash = 0.6;
            soundFx.playExplosion();
            setScores({ top: g.topScore, bottom: g.botScore });
            if (g.topScore >= WIN_SCORE) {
              g.winner = 'top';
              setWinner('top');
              if (g.mode === 'cpu') recordGameStats('air_hockey', g.botScore * 15, false);
            } else resetPuck('bot');
            }
          } else {
            p.y = H - 6 - PUCK_R;
            p.vy = -Math.abs(p.vy) * 0.92;
            soundFx.playBeep(280, 0.02, 'triangle');
          }
        }

        if (!g.guest) collideMallet(g.top);
        collideMallet(g.bot);

        g.top.vx *= 0.85; g.top.vy *= 0.85;
        g.bot.vx *= 0.85; g.bot.vy *= 0.85;
      }

      if (g.mode === 'p2p' && now - g.sent > 30) {
        g.sent = now;
        const flat = (b: typeof g.puck): Body => [b.x, b.y, b.vx, b.vy].map(Math.round) as Body;
        btManager.send({ game: 'air_hockey', ...(g.guest ? { type: 'M', payload: flat(g.bot) } : { type: 'STATE', payload: { p: flat(g.puck), m: flat(g.bot), s: [g.topScore, g.botScore], w: g.winner } }) });
      }
      if (g.flash > 0) g.flash -= dt * 2;
      for (const s of g.sparks) { s.x += s.vx * dt; s.y += s.vy * dt; s.life -= dt; }
      g.sparks = g.sparks.filter((s) => s.life > 0);

      // Draw glossy ice rink
      const bg = ctx.createLinearGradient(0, 0, W, H);
      bg.addColorStop(0, '#0f2230');
      bg.addColorStop(0.5, '#173245');
      bg.addColorStop(1, '#0d1d2a');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);

      // Crisp rink markings
      ctx.strokeStyle = 'rgba(255,255,255,0.16)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, H / 2);
      ctx.lineTo(W, H / 2);
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(W / 2, H / 2, 54, 0, Math.PI * 2);
      ctx.stroke();

      // Goal arcs
      ctx.strokeStyle = 'rgba(251,113,133,0.55)';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(W / 2 - GOAL_W / 2, 4);
      ctx.lineTo(W / 2 + GOAL_W / 2, 4);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(56,189,248,0.65)';
      ctx.beginPath();
      ctx.moveTo(W / 2 - GOAL_W / 2, H - 4);
      ctx.lineTo(W / 2 + GOAL_W / 2, H - 4);
      ctx.stroke();

      // Rink inner border
      ctx.strokeStyle = 'rgba(255,255,255,0.22)';
      ctx.lineWidth = 6;
      ctx.strokeRect(3, 3, W - 6, H - 6);

      // Puck shadow + 3D puck
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.beginPath();
      ctx.ellipse(g.puck.x, g.puck.y + 5, PUCK_R, PUCK_R * 0.9, 0, 0, Math.PI * 2);
      ctx.fill();
      const pGrad = ctx.createRadialGradient(g.puck.x - 5, g.puck.y - 5, 2, g.puck.x, g.puck.y, PUCK_R);
      pGrad.addColorStop(0, '#ffffff');
      pGrad.addColorStop(0.55, '#fde68a');
      pGrad.addColorStop(1, '#b45309');
      ctx.fillStyle = pGrad;
      ctx.beginPath();
      ctx.arc(g.puck.x, g.puck.y, PUCK_R, 0, Math.PI * 2);
      ctx.fill();

      // Draw glass strikers
      const drawMallet = (m: { x: number; y: number }, c1: string, c2: string) => {
        ctx.fillStyle = 'rgba(0,0,0,0.45)';
        ctx.beginPath();
        ctx.arc(m.x, m.y + 6, MALLET_R, 0, Math.PI * 2);
        ctx.fill();
        const mg = ctx.createRadialGradient(m.x - 8, m.y - 8, 3, m.x, m.y, MALLET_R);
        mg.addColorStop(0, '#ffffff');
        mg.addColorStop(0.35, c1);
        mg.addColorStop(1, c2);
        ctx.fillStyle = mg;
        ctx.beginPath();
        ctx.arc(m.x, m.y, MALLET_R, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.55)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(m.x, m.y, MALLET_R * 0.52, 0, Math.PI * 2);
        ctx.stroke();
      };
      drawMallet(g.top, '#fb7185', '#9f1239');
      drawMallet(g.bot, '#38bdf8', '#0369a1');

      // Collision sparks
      for (const s of g.sparks) {
        ctx.fillStyle = `rgba(255, 240, 190, ${s.life * 2.5})`;
        ctx.beginPath();
        ctx.arc(s.x, s.y, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }

      if (g.flash > 0) {
        ctx.fillStyle = `rgba(255,255,255,${g.flash * 0.28})`;
        ctx.fillRect(0, 0, W, H);
      }

      raf = window.requestAnimationFrame(tick);
    };
    if (import.meta.env.VITE_TEST) (window as any).__puck = gRef.current;
    raf = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(raf);
  }, []);

  return (
    <div className="flex flex-col items-center gap-3 w-full max-w-md mx-auto select-none" dir={ar ? 'rtl' : 'ltr'}>
      <div className="arcade-panel w-full flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl text-xs">
        <div className="flex items-center gap-1.5">
          <button type="button" onClick={() => resetMatch('cpu')} className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg font-bold ${mode === 'cpu' ? 'arcade-btn-primary' : 'arcade-btn'}`}>
            <Monitor className="w-3.5 h-3.5" />
            <span>{ar ? 'كمبيوتر' : 'CPU'}</span>
          </button>
          <button type="button" onClick={() => resetMatch('2p')} className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg font-bold ${mode === '2p' ? 'arcade-btn-primary' : 'arcade-btn'}`}>
            <Users className="w-3.5 h-3.5" />
            <span>{ar ? 'لاعبان' : '2P'}</span>
          </button>
          {connected && (
            <button type="button" onClick={() => resetMatch('p2p')} className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg font-bold ${mode === 'p2p' ? 'arcade-btn-primary' : 'arcade-btn'}`}>
              <Wifi className="w-3.5 h-3.5" />
              <span>{ar ? 'أنا وياه' : 'Me & you'}</span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-2 font-num">
          {mode === 'cpu' && (['easy', 'medium', 'hard'] as Level[]).map((lv) => (
            <button key={lv} type="button" onClick={() => setLevel(lv)} className={`px-2 py-1 rounded-lg text-[10px] font-bold ${level === lv ? 'arcade-btn-primary' : 'arcade-btn'}`}>
              {lv === 'easy' ? (ar ? 'سهل' : 'E') : lv === 'medium' ? (ar ? 'وسط' : 'M') : ar ? 'صعب' : 'H'}
            </button>
          ))}
          <button type="button" onClick={rematch} className="arcade-btn p-1.5 rounded-lg">
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Live Score Strip */}
      <div className="flex items-center justify-between w-full max-w-[340px] font-num text-sm px-2">
        <span className="font-bold" style={{ color: '#fb7185' }}>{mode === 'cpu' ? (ar ? 'الكمبيوتر' : 'CPU') : mode === 'p2p' ? (ar ? 'صاحبك' : 'Friend') : ar ? 'الأعلى' : 'P2'}: {scores.top}</span>
        <span className="text-[11px] arcade-muted">{ar ? `الأول إلى ${WIN_SCORE}` : `First to ${WIN_SCORE}`}</span>
        <span className="font-bold" style={{ color: '#38bdf8' }}>{ar ? 'أنت' : 'P1'}: {scores.bottom}</span>
      </div>

      <div
        className="relative w-full max-w-[340px] aspect-[36/56] rounded-2xl overflow-hidden border touch-none"
        style={{ borderColor: 'var(--arcade-border-strong)', boxShadow: 'var(--shadow-elevated)' }}
      >
        <canvas
          ref={canvasRef}
          width={W}
          height={H}
          onPointerDown={handleDown}
          onPointerMove={handleMove}
          onPointerUp={handleUp}
          onPointerCancel={handleUp}
          className="w-full h-full block cursor-none"
        />

        {winner && (winner === 'bottom' || mode === '2p') && (
          <VictoryOverlay
            gameId="air_hockey"
            headline={winner === 'bottom' ? (ar ? 'فزت بالمباراة! ◎' : 'VICTORY! ◎') : (ar ? 'فاز اللاعب 2! ◎' : 'PLAYER 2 WINS! ◎')}
            onReplay={rematch}
            replayLabel={ar ? 'مباراة جديدة' : 'Rematch'}
          />
        )}
        {winner === 'top' && mode !== '2p' && <Defeat gameId="air_hockey" headline={mode === 'p2p' ? (ar ? 'صاحبك فاز هالمرة' : 'Your friend wins this time') : ar ? 'فاز الكمبيوتر' : 'Computer wins'} onReplay={rematch} replayLabel={ar ? 'مباراة جديدة' : 'Rematch'} />}
      </div>
    </div>
  );
};
