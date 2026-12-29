import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Grid3X3, Lightbulb, Lock, Play, RotateCcw, Star, X } from 'lucide-react';
import { Language } from '../types/arcade';
import { soundFx } from '../utils/audio';
import { sharp } from '../engine/sharp';
import { VictoryOverlay } from '../components/VictoryOverlay';
import { saveGameState, loadGameState, recordGameStats } from '../utils/storage';
import { FLOW_LAST, flowLevel, flowSize, type FlowLevel } from './flowLevels';

const COLORS = ['#f43f5e', '#3b82f6', '#22c55e', '#facc15', '#a855f7', '#06b6d4', '#fb923c', '#f472b6', '#a3e635', '#e2e8f0', '#2dd4bf', '#b45309'];
const TUNE = [0, 2, 4, 7, 9]; // five notes that always sound good together
const S = 400;
const HINTS = 3;

interface FlowSave {
  v: 2;
  level: number;
  reached: number;
  /** 1 = solved, 2 = solved with the whole board filled */
  stars: Record<number, 1 | 2>;
  paths: number[][];
}
interface Bit { x: number; y: number; vx: number; vy: number; t: number; life: number; r: number; c: string }
interface Ring { x: number; y: number; t: number; c: string }

const loadSave = (): FlowSave => {
  const s = loadGameState<FlowSave & { completed?: number[] }>('flow');
  if (s?.v === 2) return s;
  // The first version had five levels, three of them impossible: nobody is asked to repeat those.
  const reached = Math.min(6, Math.max(0, ...(s?.completed || []).map((x) => x + 2), 1));
  return { v: 2, level: reached, reached, stars: {}, paths: [] };
};
const ends = (l: FlowLevel, i: number) => [l.answer[i][0], l.answer[i][l.answer[i].length - 1]];
const joined = (l: FlowLevel, i: number, p?: number[]) => {
  if (!p || p.length < 2) return false;
  const [a, b] = ends(l, i), x = p[0], y = p[p.length - 1];
  return (x === a && y === b) || (x === b && y === a);
};

export const FlowConnectGame: React.FC<{ lang: Language }> = ({ lang }) => {
  const ar = lang === 'ar';
  const [save, setSave] = useState<FlowSave>(loadSave);
  const [hud, setHud] = useState({ done: 0, fill: 0 });
  const [hints, setHints] = useState(HINTS);
  const [won, setWon] = useState<0 | 1 | 2>(0);
  const [map, setMap] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const game = useRef({
    level: null as FlowLevel | null, n: 0, paths: [] as number[][], before: [] as number[][],
    active: -1, finger: { x: 0, y: 0 }, grown: [] as number[], pop: [] as number[], tint: [] as number[],
    bits: [] as Bit[], rings: [] as Ring[], t: 0, winAt: -1, from: 0, full: false, hinted: false,
  }).current;

  useEffect(() => saveGameState('flow', save), [save]);

  const count = () => {
    const l = game.level!;
    const done = game.paths.filter((p, i) => joined(l, i, p)).length;
    const cells = new Set(game.paths.flatMap((p) => (p.length > 1 ? p : []))).size;
    setHud({ done, fill: Math.round((cells / (l.size * l.size)) * 100) });
    return done === l.answer.length;
  };

  const open = useCallback((n: number, paths?: number[][]) => {
    const level = flowLevel(n), k = level.answer.length;
    const ok = paths?.length === k;
    Object.assign(game, {
      level, n, paths: ok ? paths!.map((p) => [...p]) : level.answer.map(() => []), active: -1, winAt: -1, t: 0, hinted: false, full: false, bits: [], rings: [],
      grown: Array(k).fill(0), pop: Array(k).fill(0), tint: Array(level.size * level.size).fill(0),
    });
    if (ok && count()) game.paths = level.answer.map(() => []);
    setWon(0);
    setMap(false);
    setHints(HINTS);
    count();
  }, []);
  if (!game.level) {
    const level = flowLevel(save.level);
    game.level = level;
    game.tint = Array(level.size * level.size).fill(0);
    game.paths = level.answer.map(() => []);
    game.grown = level.answer.map(() => 0);
    game.pop = level.answer.map(() => 0);
  }
  useEffect(() => open(save.level, save.paths), []);

  const go = (n: number) => {
    const to = Math.max(1, Math.min(save.reached, FLOW_LAST, n));
    soundFx.playCardFlip();
    setSave((p) => ({ ...p, level: to, paths: [] }));
    open(to);
  };

  const spot = (cell: number): [number, number] => {
    const { size } = game.level!, u = S / size;
    return [(cell % size) * u + u / 2, Math.floor(cell / size) * u + u / 2];
  };
  const celebrate = (cell: number, c: string, n: number, power = 1) => {
    const [x, y] = spot(cell);
    game.rings.push({ x, y, t: 0, c });
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.283, v = (40 + Math.random() * 170) * power;
      game.bits.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40, t: 0, life: 0.4 + Math.random() * 0.6, r: 1.5 + Math.random() * 4, c });
    }
  };

  const finish = (cell: number) => {
    const l = game.level!, used = new Set(game.paths.flat()).size;
    game.full = used === l.size * l.size && !game.hinted;
    game.winAt = game.t;
    game.from = cell;
    game.active = -1;
    soundFx.playLineClear();
    if (game.full) window.setTimeout(() => soundFx.playVictory(), 500);
    const stars = game.full ? 2 : 1, n = game.n;
    // The deeper the level, the more it is worth. The last one gives 5000.
    recordGameStats('flow', Math.round(5000 * Math.pow(n / FLOW_LAST, 0.8)), true);
    setSave((p) => ({ ...p, paths: [], reached: Math.min(FLOW_LAST, Math.max(p.reached, n + 1)), stars: { ...p.stars, [n]: p.stars[n] === 2 ? 2 : stars } }));
    window.setTimeout(() => game.n === n && game.winAt >= 0 && setWon(stars), 1500);
  };

  /** Lines cut by the active one come back when it retreats, because they are always rebuilt from `before`. */
  const settle = () => {
    const mine = game.paths[game.active], own = new Set(mine);
    let cut = false;
    game.paths = game.before.map((p, i) => {
      if (i === game.active) return mine;
      const at = p.findIndex((c) => own.has(c));
      if (at >= 0 && at < game.paths[i].length) cut = true;
      return at >= 0 ? p.slice(0, at) : p;
    });
    if (cut) soundFx.playBeep(180, 0.06, 'sawtooth');
  };

  const cellAt = (e: React.PointerEvent): number => {
    const { size } = game.level!, r = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
    game.finger = { x: x * S, y: y * S };
    const inside = (v: number) => Math.max(0, Math.min(size - 1, Math.floor(v * size)));
    return inside(y) * size + inside(x);
  };

  const down = (e: React.PointerEvent) => {
    if (game.winAt >= 0) return;
    const l = game.level!, cell = cellAt(e);
    const node = l.answer.findIndex((_, i) => ends(l, i).includes(cell));
    const i = node >= 0 ? node : game.paths.findIndex((p) => p.includes(cell));
    if (i < 0) return;
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    game.active = i;
    game.paths[i] = node >= 0 ? [cell] : game.paths[i].slice(0, game.paths[i].indexOf(cell) + 1);
    game.before = game.paths.map((p) => [...p]);
    if (node >= 0) game.grown[i] = 0;
    game.pop[i] = 1;
    soundFx.playBeep(330, 0.05, 'triangle');
    count();
  };

  const move = (e: React.PointerEvent) => {
    const i = game.active;
    if (i < 0) return;
    const l = game.level!, { size } = l, to = cellAt(e);
    let changed = false;
    // A quick finger skips cells, so the line walks to it one cell at a time.
    for (let k = 0; k < size * 2; k++) {
      const p = game.paths[i], at = p[p.length - 1];
      if (at === to) break;
      const back = p.indexOf(to);
      if (back >= 0) {
        game.paths[i] = p.slice(0, back + 1);
        changed = true;
        break;
      }
      if (joined(l, i, p)) break;
      const dx = (to % size) - (at % size), dy = Math.floor(to / size) - Math.floor(at / size);
      const ways = [dx && Math.sign(dx), dy && Math.sign(dy) * size].filter(Boolean) as number[];
      if (Math.abs(dy) > Math.abs(dx)) ways.reverse();
      const free = ways.map((w) => at + w).find((c) => !p.includes(c) && !l.answer.some((_, j) => j !== i && ends(l, j).includes(c)));
      if (free === undefined) break;
      game.paths[i] = [...p, free];
      changed = true;
    }
    if (!changed) return;
    settle();
    const p = game.paths[i], step = Math.min(14, p.length);
    if (joined(l, i, p)) {
      const c = p[p.length - 1];
      game.pop[i] = 1;
      celebrate(c, COLORS[i], 18);
      celebrate(p[0], COLORS[i], 8);
      soundFx.playMatch();
      navigator.vibrate?.(18);
      if (count()) finish(c);
    } else {
      soundFx.playBeep(330 * Math.pow(2, (TUNE[step % 5] + 12 * Math.floor(step / 5)) / 12), 0.04, 'triangle');
      count();
    }
  };

  const up = () => {
    if (game.active < 0) return;
    game.active = -1;
    if (game.winAt < 0) setSave((p) => ({ ...p, paths: game.paths.map((x) => [...x]) }));
  };

  const hint = () => {
    const l = game.level!, i = l.answer.findIndex((a, k) => game.paths[k].join() !== a.join() && game.paths[k].join() !== [...a].reverse().join());
    if (i < 0 || !hints || game.winAt >= 0) return;
    game.hinted = true;
    game.active = i;
    game.before = game.paths.map((p) => [...p]);
    game.paths[i] = [...l.answer[i]];
    game.grown[i] = 0;
    game.pop[i] = 1;
    settle();
    game.active = -1;
    setHints(hints - 1);
    soundFx.playMatch();
    if (count()) finish(l.answer[i][0]);
    else setSave((p) => ({ ...p, paths: game.paths.map((x) => [...x]) }));
  };

  useEffect(() => {
    let raf = 0, last = 0;
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const canvas = canvasRef.current, l = game.level;
      if (!canvas || !l) return;
      const ctx = sharp(canvas, S, S);
      if (!ctx) return;
      const dt = Math.min(0.05, last ? (now - last) / 1000 : 0.016);
      last = now;
      game.t += dt;
      const { size } = l, u = S / size, won = game.winAt >= 0 ? game.t - game.winAt : -1;
      const owner = Array(size * size).fill(-1);
      game.paths.forEach((p, i) => p.length > 1 && p.forEach((c) => (owner[c] = i)));
      const bg = ctx.createRadialGradient(S / 2, S * 0.3, 20, S / 2, S / 2, S * 0.8);
      bg.addColorStop(0, '#1d2740');
      bg.addColorStop(1, '#0a0e1a');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, S, S);

      // Tiles: they rise one after another, take the colour of the line, and ripple when it is solved
      const [fx, fy] = spot(game.from);
      for (let c = 0; c < size * size; c++) {
        const [x, y] = spot(c), rise = Math.min(1, Math.max(0, game.t * 3.4 - ((c % size) + Math.floor(c / size)) * 0.1));
        game.tint[c] += ((owner[c] >= 0 ? 1 : 0) - game.tint[c]) * Math.min(1, dt * 12);
        const wave = won >= 0 ? Math.max(0, 1 - Math.abs(won * 480 - Math.hypot(x - fx, y - fy)) / 70) : 0;
        const k = (u - 4) * rise * (1 + wave * 0.16), o = (u - k) / 2, r = u * 0.18;
        ctx.fillStyle = '#05070d';
        ctx.beginPath();
        ctx.roundRect(x - u / 2 + o, y - u / 2 + o + 2.5, k, k, r);
        ctx.fill();
        ctx.fillStyle = '#263352';
        ctx.beginPath();
        ctx.roundRect(x - u / 2 + o, y - u / 2 + o, k, k, r);
        ctx.fill();
        if (owner[c] >= 0 || wave) {
          ctx.globalAlpha = Math.min(1, game.tint[c] * 0.3 + wave * 0.7);
          ctx.fillStyle = game.full && wave ? '#ffd76a' : COLORS[Math.max(0, owner[c])];
          ctx.fill();
          ctx.globalAlpha = 1;
        }
      }

      // Glass pipes with liquid running inside
      ctx.lineCap = ctx.lineJoin = 'round';
      game.paths.forEach((p, i) => {
        const goal = Math.max(0, p.length - 1), g = game.grown[i] > goal ? goal : Math.min(goal, game.grown[i] + dt * Math.max(14, (goal - game.grown[i]) * 16));
        game.grown[i] = g;
        if (!g) return;
        const line = new Path2D(), whole = Math.floor(g);
        p.slice(0, whole + 1).forEach((c, k) => {
          const [x, y] = spot(c);
          if (k) line.lineTo(x, y);
          else line.moveTo(x, y);
        });
        if (g > whole) {
          const [ax, ay] = spot(p[whole]), [bx, by] = spot(p[whole + 1]);
          line.lineTo(ax + (bx - ax) * (g - whole), ay + (by - ay) * (g - whole));
        }
        const live = joined(l, i, p), beat = won >= 0 ? 1 + 0.12 * Math.sin(won * 12) : 1;
        const draw = (w: number, c: string, a: number, dy = 0) => {
          ctx.globalAlpha = a;
          ctx.strokeStyle = c;
          ctx.lineWidth = u * w * beat;
          ctx.save();
          ctx.translate(0, dy);
          ctx.stroke(line);
          ctx.restore();
        };
        draw(0.4, '#000', 0.45, u * 0.06);
        if (live || i === game.active) draw(0.56, COLORS[i], 0.22);
        draw(0.36, COLORS[i], 1);
        draw(0.09, '#fff', 0.35, -u * 0.08);
        if (live) {
          ctx.setLineDash([u * 0.05, u * 0.55]);
          ctx.lineDashOffset = -game.t * u * 1.5;
          draw(0.17, '#fff', 0.6);
          ctx.setLineDash([]);
        }
        ctx.globalAlpha = 1;
      });

      // Glass marbles
      l.answer.forEach((_, i) => {
        game.pop[i] = Math.max(0, game.pop[i] - dt * 2.4);
        const live = joined(l, i, game.paths[i]);
        for (const c of ends(l, i)) {
          const [x, y] = spot(c), t = Math.max(0, game.t * 2.6 - i * 0.12 - 0.5);
          const born = t >= 1 ? 1 : t <= 0 ? 0 : 1 - Math.pow(1 - t, 3) * Math.cos(t * 9);
          const calm = live ? 0 : 0.03 * Math.sin(game.t * 3 + i);
          const r = u * 0.31 * born * (1 + calm + 0.3 * Math.sin(game.pop[i] * 9.4) * game.pop[i] + (i === game.active ? 0.08 : 0));
          if (r <= 0.5) continue;
          ctx.fillStyle = 'rgba(0,0,0,.45)';
          ctx.beginPath();
          ctx.arc(x, y + r * 0.2, r * 1.04, 0, 7);
          ctx.fill();
          const ball = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.05, x, y, r);
          ball.addColorStop(0, '#fff');
          ball.addColorStop(0.3, COLORS[i]);
          ball.addColorStop(1, `color-mix(in srgb, ${COLORS[i]} 55%, #000)`);
          ctx.fillStyle = ball;
          ctx.beginPath();
          ctx.arc(x, y, r, 0, 7);
          ctx.fill();
          if (live) {
            ctx.strokeStyle = '#fff';
            ctx.globalAlpha = 0.75;
            ctx.lineWidth = u * 0.045;
            ctx.beginPath();
            ctx.arc(x, y, r * 0.55, 0, 7);
            ctx.stroke();
            ctx.globalAlpha = 1;
          }
        }
      });

      ctx.globalCompositeOperation = 'lighter';
      if (game.active >= 0) {
        const { x, y } = game.finger, halo = ctx.createRadialGradient(x, y, 0, x, y, u * 0.9);
        halo.addColorStop(0, COLORS[game.active] + '88');
        halo.addColorStop(1, COLORS[game.active] + '00');
        ctx.fillStyle = halo;
        ctx.fillRect(x - u, y - u, u * 2, u * 2);
      }
      game.rings = game.rings.filter((r) => (r.t += dt) < 0.6);
      for (const r of game.rings) {
        ctx.globalAlpha = 1 - r.t / 0.6;
        ctx.strokeStyle = r.c;
        ctx.lineWidth = 5 * (1 - r.t / 0.6) + 1;
        ctx.beginPath();
        ctx.arc(r.x, r.y, u * (0.3 + r.t * 2.2), 0, 7);
        ctx.stroke();
      }
      if (won > 0.15 && won < 1.4 && Math.random() < dt * 14) celebrate(Math.floor(Math.random() * size * size), game.full ? '#ffd35a' : COLORS[Math.floor(Math.random() * l.answer.length)], 14, 1.2);
      game.bits = game.bits.filter((b) => (b.t += dt) < b.life);
      for (const b of game.bits) {
        b.vy += 260 * dt;
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        ctx.globalAlpha = 1 - b.t / b.life;
        ctx.fillStyle = b.c;
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r, 0, 7);
        ctx.fill();
      }
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, []);

  if (import.meta.env.VITE_TEST) (window as any).__flow = { game, go, setSave };

  const pairs = game.level.answer.length, icon = 'arcade-btn w-11 h-11 rounded-xl flex items-center justify-center shrink-0';
  const Prev = ar ? ChevronRight : ChevronLeft, Next = ar ? ChevronLeft : ChevronRight;
  return (
    <div className="flex flex-col items-center gap-3 w-full max-w-[420px] mx-auto select-none" dir={ar ? 'rtl' : 'ltr'}>
      <div className="arcade-panel w-full flex items-center justify-between gap-2 p-2 rounded-2xl">
        <button type="button" className={icon} disabled={save.level <= 1} onClick={() => go(save.level - 1)} aria-label={ar ? 'السابق' : 'Previous'}><Prev className="w-5 h-5" /></button>
        <button type="button" data-map className="arcade-btn h-11 px-3 rounded-xl flex items-center gap-2 font-bold text-sm" onClick={() => setMap(true)}>
          <Grid3X3 className="w-4 h-4 opacity-70" />
          <span className="font-num">{ar ? 'دور' : 'Level'} {save.level}<span className="opacity-55"> / {FLOW_LAST}</span></span>
          {save.stars[save.level] && <Star className={`w-4 h-4 ${save.stars[save.level] === 2 ? 'fill-amber-300 text-amber-300' : ''}`} />}
        </button>
        <button type="button" className={icon} disabled={save.level >= save.reached} onClick={() => go(save.level + 1)} aria-label={ar ? 'التالي' : 'Next'}><Next className="w-5 h-5" /></button>
      </div>

      <div
        className="relative w-full aspect-square rounded-3xl overflow-hidden touch-none cursor-pointer"
        style={{ boxShadow: 'var(--shadow-elevated)' }}
        dir="ltr"
      >
        <canvas ref={canvasRef} data-flow className="w-full h-full block" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} />
        {won > 0 && save.level % 10 !== 0 && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-black/60 text-white text-center p-6" dir={ar ? 'rtl' : 'ltr'} style={{ animation: 'victory-pop .4s both' }}>
            <div className="flex gap-2">
              {[1, 2].map((k) => <Star key={k} className={`w-14 h-14 ${won >= k ? 'fill-amber-300 text-amber-300' : 'opacity-30'}`} />)}
            </div>
            <h3 className="text-3xl font-extrabold">{won === 2 ? (ar ? 'لوحة ذهبية!' : 'Golden board!') : ar ? 'وصّلتهم كلهم!' : 'All connected!'}</h3>
            {won === 1 && <p className="text-sm opacity-85">{ar ? 'عبّي كل المربعات بدون مساعدة لتاخد النجمة الذهبية.' : 'Fill every tile without help to earn the golden star.'}</p>}
            <button type="button" data-next className="arcade-btn-primary px-8 py-3.5 rounded-2xl text-base font-extrabold flex items-center gap-2" onClick={() => go(save.level + 1)}>
              <Play className="w-5 h-5" />{ar ? 'الدور الجاي' : 'Next level'}
            </button>
          </div>
        )}
      </div>

      <div className="w-full flex items-center gap-3">
        <button type="button" className={icon} onClick={() => go(save.level)} aria-label={ar ? 'من الأول' : 'Restart'}><RotateCcw className="w-5 h-5" /></button>
        <div className="flex-1">
          <div className="flex justify-between text-xs font-bold font-num mb-1"><span>{hud.done}/{pairs}</span><span>{hud.fill}%</span></div>
          <div className="arcade-well h-3 rounded-full overflow-hidden"><div className="h-full rounded-full transition-all duration-300" style={{ width: `${hud.fill}%`, background: hud.fill === 100 ? '#ffd35a' : 'var(--arcade-primary)' }} /></div>
        </div>
        <button type="button" data-hint className={`${icon} !w-auto px-3 gap-1.5 font-num font-bold`} disabled={!hints} onClick={hint} aria-label={ar ? 'مساعدة' : 'Hint'}><Lightbulb className="w-5 h-5" />{hints}</button>
      </div>

      {map && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4" onClick={() => setMap(false)}>
          <div className="arcade-mother-board rounded-3xl p-4 w-full max-w-md max-h-[calc(80dvh/var(--z,1))] flex flex-col gap-3" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-extrabold">{ar ? 'اختار الدور' : 'Pick a level'}</h3>
              <button type="button" className={icon} onClick={() => setMap(false)} aria-label={ar ? 'إغلاق' : 'Close'}><X className="w-5 h-5" /></button>
            </div>
            <div className="grid grid-cols-5 sm:grid-cols-6 gap-2 overflow-y-auto p-1">
              {Array.from({ length: FLOW_LAST }, (_, i) => i + 1).map((n) => {
                const open = n <= save.reached, star = save.stars[n];
                return (
                  <button key={n} type="button" disabled={!open} onClick={() => go(n)} className={`${n === save.level ? 'arcade-btn-primary' : 'arcade-btn'} aspect-square rounded-xl flex flex-col items-center justify-center font-num font-bold`}>
                    {open ? n : <Lock className="w-4 h-4" />}
                    <span className="text-[10px] opacity-70 flex items-center gap-0.5">{star ? <Star className={`w-3 h-3 ${star === 2 ? 'fill-amber-300 text-amber-300' : ''}`} /> : `${flowSize(n)}×${flowSize(n)}`}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {won > 0 && save.level % 10 === 0 && (
        <VictoryOverlay
          gameId="flow"
          headline={won === 2 ? (ar ? 'لوحة ذهبية! ★★' : 'GOLDEN BOARD! ★★') : ar ? 'خلصت عشر أدوار!' : 'TEN MORE DONE!'}
          score={`${save.level} / ${FLOW_LAST}`}
          onReplay={() => go(save.level + 1)}
          replayLabel={ar ? 'الدور الجاي' : 'Next level'}
        />
      )}
    </div>
  );
};
