import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Hand, Lightbulb, Lock, Play, RotateCcw, Star, Timer, Undo2 } from 'lucide-react';
import { Language } from '../types/arcade';
import { soundFx } from '../utils/audio';
import { loadGameState, saveGameState, recordGameStats } from '../utils/storage';
import { SadFace } from '../components/Defeat';
import { VictoryOverlay } from '../components/VictoryOverlay';
import { BALL, BOX, CONE, TUBE, Sparks, hex, type Stage, type Vec3 } from '../engine/stage';
import { LevelPicker, useStage } from '../engine/useStage';
import { canLift, solve, step, type Act, type Board, type Sim } from '../engine/temple';
import { HINTS, ROOMS, openRoom } from './templeRooms';

const LAST = ROOMS.length, LESSONS = 10, TRIES = 10, SECONDS = 300;
const GOLD = hex('#ffc94a'), RED = hex('#e0352f'), WHITE = hex('#f7f4ea'), SKIN = hex('#f2c08a'), DARK = hex('#17130f'), FIRE = hex('#ff8a2b'), STONE = hex('#8d63e8'), VEIN = hex('#d9c8ff'), BLUE = hex('#2f86ff'), AMBER = hex('#ff9f2e'), DUST = hex('#d8c7a0'), GREEN = hex('#4ade80');
// Six wings of the temple, ten rooms each: wall, back wall, name
const WINGS: [Vec3, Vec3, string, string][] = [
  [hex('#d9b766'), hex('#4a3a2a'), 'قاعة التعليم', 'Hall of lessons'],
  [hex('#c98f5a'), hex('#3f2a24'), 'جناح الطين', 'Clay wing'],
  [hex('#8fb39a'), hex('#22382f'), 'جناح الحديقة', 'Garden wing'],
  [hex('#a9b8c9'), hex('#27303f'), 'جناح الفضة', 'Silver wing'],
  [hex('#c98a9a'), hex('#3b2030'), 'جناح الورد', 'Rose wing'],
  [hex('#e8e2d2'), hex('#2d2447'), 'عرش الرموز', 'Throne of runes'],
];
type Phase = 'ready' | 'play' | 'stuck' | 'lost' | 'won' | 'crown';
interface Save { v: 3; done: number; n: number; stars: string; tries: Record<number, number> }
interface Item { x: number; y: number; v: number; i: number }

const X = (i: number) => (i % 16) - 7.5, Y = (i: number) => 4.5 - (i >> 4);
const soft = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
const speck = (i: number) => ((Math.sin(i * 127.1) * 43758.5) % 1 + 1) % 1;

function enter(n: number) {
  const b: Board = openRoom(n), s: Sim = b.start;
  return {
    n, b, s, past: [] as Sim[], acts: 0, best: 0, t: 0, left: SECONDS, end: 0, late: false, demo: null as Act[] | null,
    items: s.stones.map((i): Item => ({ x: X(i), y: Y(i), v: 0, i })), held: null as Item | null, lift: 1, from: [0, 0],
    x: X(s.p), y: Y(s.p), v: 0, climb: false, yaw: 1, walk: 0, squash: 0, rest: 0, gate: 0, shake: 0, moving: false,
    check: solve(b, s) as ReturnType<typeof solve> | null, way: null as Act[] | null | undefined, words: [] as { text: string; x: number; y: number; t: number }[],
  };
}
type Room = ReturnType<typeof enter>;

export const OracleRunesGame: React.FC<{ lang: Language }> = ({ lang }) => {
  const ar = lang === 'ar';
  const [save, setSave] = useState<Save>(() => {
    const s = loadGameState<Save>('oracle_runes');
    return s?.v === 3 ? s : { v: 3, done: 0, n: 1, stars: '', tries: {} };
  });
  const [phase, setPhase] = useState<Phase>('ready');
  const [hud, setHud] = useState({ acts: 0, left: SECONDS, carry: false, undo: false, late: false, demo: false, stars: 0 });
  const room = useRef<Room>(enter(save.n));
  const phaseRef = useRef<Phase>('ready');
  const sparks = useRef(new Sparks()), queue = useRef<('L' | 'R' | 'G')[]>([]), hold = useRef<['L' | 'R' | '', number]>(['', 0]), goal = useRef<{ x: number; stone: boolean } | null>(null);
  const eye = useRef<Stage | null>(null);
  phaseRef.current = phase;
  const n = save.n, tries = save.tries[n] || 0, reached = Math.min(LAST, save.done + 1);

  useEffect(() => saveGameState('oracle_runes', save), [save]);

  const reset = useCallback((level: number, next: Phase = 'play') => {
    room.current = enter(level);
    queue.current = [];
    goal.current = null;
    setPhase(next);
  }, []);
  const go = (level: number, next: Phase = 'play') => {
    setSave((p) => ({ ...p, n: level }));
    reset(level, next);
  };
  /** Who has played before goes straight to the first real room. The lessons stay open. */
  const skip = () => {
    soundFx.playBeep(620, 0.07, 'triangle');
    setSave((p) => ({ ...p, done: Math.max(p.done, LESSONS), n: LESSONS + 1 }));
    reset(LESSONS + 1);
  };
  const learning = n <= LESSONS && save.done < LESSONS;
  const countTry = (level: number) => setSave((p) => ({ ...p, tries: { ...p.tries, [level]: (p.tries[level] || 0) + 1 } }));

  function undo() {
    const r = room.current, s = r.past.pop();
    if (!s || r.demo) return;
    const { past, acts, best, left, n: level } = r;
    Object.assign(r, enter(level), { s, past, acts: acts + 1, best, left, t: 9 });
    r.check = solve(r.b, s);
    r.items = s.stones.map((i) => ({ x: X(i), y: Y(i), v: 0, i }));
    r.held = s.carry ? { x: X(s.p), y: Y(s.p) + 1, v: 0, i: -1 } : null;
    if (r.held) r.items.push(r.held);
    r.x = X(s.p);
    r.y = Y(s.p);
    r.gate = s.open ? 1 : 0;
    r.yaw = s.dir;
    goal.current = null;
    soundFx.stone(0.25);
    setPhase('play');
  }

  function act(r: Room, a: Act): boolean {
    const k = step(r.b, r.s, a), was = r.s;
    if (k.jammed) {
      r.words.push({ text: ar ? 'البوابة ما بتسكر على حجرة' : 'The gate will not shut on a stone', x: 0, y: 3.4, t: 0 });
      soundFx.stone(0.7);
    }
    if (!k.moved) {
      if (k.s.dir === was.dir) {
        r.squash = 0.5;
        soundFx.stone(0.12);
      }
      r.s = { ...was, dir: k.s.dir };
      return false;
    }
    r.past.push(was);
    if (r.past.length > 300) r.past.shift();
    r.acts++;
    r.s = k.s;
    if (k.lifted !== undefined) {
      r.held = r.items.find((o) => o.i === k.lifted)!;
      r.held.i = -1;
      r.lift = 0;
      r.from = [r.held.x, r.held.y];
      sparks.current.burst(r.held.x, r.held.y - 0.5, 0.3, 8, 2, 0.3, DUST, 0.5);
      soundFx.scrape(0.3);
    }
    if (k.dropped !== undefined && r.held) {
      r.held.i = k.dropped;
      r.held = null;
      soundFx.scrape(0.12);
    }
    for (const [o, to] of k.falls.map(([f, to]) => [r.items.find((x) => x.i === f)!, to] as const)) o.i = to;
    if (k.toggled) {
      soundFx.tune(k.s.open ? [392, 587, 880] : [587, 392, 294], 0.06, 'bell', 0.14);
      soundFx.scrape(0.55);
      r.b.cells.split('').forEach((c, i) => (c === 'B' || c === 'b') && sparks.current.burst(X(i), Y(i), 0.5, 7, 4, 0.35, (c === 'B') === k.s.open ? BLUE : AMBER, 0.6));
    }
    r.climb = !!k.climbed;
    if (!k.climbed && k.s.p !== was.p) soundFx.sandStep();
    r.check = k.won ? null : solve(r.b, r.s);
    return true;
  }

  function choose(r: Room, a: 'L' | 'R' | 'G') {
    const s = r.s, d = a === 'L' ? -1 : 1;
    if (a === 'G') {
      const side = (x: number): Act => (x < 0 ? 'GL' : 'GR');
      if (s.carry || canLift(r.b, s, s.dir)) act(r, side(s.dir));
      else if (canLift(r.b, s, -s.dir)) act(r, side(-s.dir));
      else act(r, r.b.cells[s.p] === 'S' ? 'T' : side(s.dir));
    } else if (s.dir !== d) {
      r.s = { ...s, dir: d };
      r.rest = 0.1;
    } else act(r, a);
  }

  /** A press far away: he walks there, but never jumps into a hole by himself. */
  function stroll(r: Room) {
    const g = goal.current!, s = r.s, x = s.p % 16, d = g.x < x ? -1 : 1;
    if (g.stone && Math.abs(g.x - x) === 1 && canLift(r.b, s, d)) {
      goal.current = null;
      act(r, d < 0 ? 'GL' : 'GR');
      return;
    }
    const k = step(r.b, s, d < 0 ? 'L' : 'R');
    if (x === g.x || !k.moved || (k.fell || 0) > 1) {
      goal.current = null;
      if (x !== g.x) r.s = { ...s, dir: d };
      return;
    }
    act(r, d < 0 ? 'L' : 'R');
  }

  function live(r: Room, dt: number) {
    r.t += dt;
    const tx = X(r.s.p), ty = Y(r.s.p), pace = (r.held ? 5.4 : 6.6) * dt, dx = tx - r.x;
    // He walks, climbs or falls
    r.moving = Math.abs(dx) > 0.001 || Math.abs(ty - r.y) > 0.001;
    if (r.climb && r.y < ty) r.y = Math.min(ty, r.y + dt * 6.5);
    if (!r.climb || r.y > ty - 0.3) r.x += Math.sign(dx) * Math.min(Math.abs(dx), pace);
    if (!r.climb && Math.abs(tx - r.x) < 0.35 && r.y > ty) {
      r.v += 32 * dt;
      r.y -= r.v * dt;
      if (r.y <= ty) {
        r.y = ty;
        if (r.v > 6) {
          soundFx.stone(Math.min(0.6, r.v / 26));
          sparks.current.burst(r.x, r.y - 0.45, 0.4, 10, 3, 0.3, DUST, 0.5);
        }
        r.squash = Math.min(1, r.v / 9);
        r.v = 0;
      }
    }
    if (r.climb && !r.moving) r.climb = false;
    if (r.moving) r.walk += dt * 13;
    r.yaw += (r.s.dir - r.yaw) * (1 - Math.exp(-16 * dt));
    r.squash *= Math.exp(-9 * dt);
    r.shake *= Math.exp(-8 * dt);
    r.gate += Math.sign((r.s.open ? 1 : 0) - r.gate) * Math.min(Math.abs((r.s.open ? 1 : 0) - r.gate), dt * 3.6);

    // Stones hang on his hands, slide off, fall and hit the ground
    let busy = r.moving;
    r.lift = Math.min(1, r.lift + dt * 3.8);
    if (r.held) {
      r.held.x = r.from[0] + (r.x - r.from[0]) * soft(r.lift * 1.7 - 0.7);
      r.held.y = r.from[1] + (r.y + 1 - r.from[1]) * soft(r.lift * 1.5);
      if (r.lift < 1) busy = true;
      else r.from = [r.x, r.y];
    }
    for (const o of r.items) {
      if (o === r.held) continue;
      const cx = X(o.i), cy = Y(o.i);
      if (Math.abs(cx - o.x) > 0.001) o.x += Math.sign(cx - o.x) * Math.min(Math.abs(cx - o.x), dt * 8);
      else if (o.y > cy + 0.001) {
        o.v += 34 * dt;
        o.y -= o.v * dt;
        if (o.y <= cy) {
          o.y = cy;
          const hit = Math.min(1, 0.35 + o.v / 18);
          soundFx.stone(hit);
          r.shake = Math.max(r.shake, hit * 0.7);
          sparks.current.burst(o.x, cy - 0.45, 0.5, 8 + hit * 14, 4, 0.35, DUST, 0.7);
          o.v = 0;
        }
      } else continue;
      busy = true;
    }
    return busy;
  }

  function think(r: Room) {
    const till = performance.now() + 4;
    while (r.check && performance.now() < till) {
      const k = r.check.next();
      if (!k.done) continue;
      r.check = null;
      r.way = k.value;
      if (!r.acts) r.best = k.value?.length || 0;
    }
  }

  function play(r: Room, dt: number, busy: boolean) {
    if (!r.demo && r.n > LESSONS && r.t > 1 && (r.left -= dt) <= 0) {
      r.late = true;
      countTry(r.n);
      setPhase('lost');
      return;
    }
    r.rest -= dt;
    if (busy || r.rest > 0 || r.t < 0.7) return;
    if (r.s.p === r.b.exit) {
      if (r.demo) {
        reset(r.n);
        room.current.words.push({ text: ar ? 'هلأ دورك!' : 'Now you try!', x: 0, y: 3.4, t: 0 });
        return;
      }
      const stars = r.acts <= r.best + 2 ? 3 : r.acts <= r.best * 1.6 + 2 ? 2 : 1;
      r.end = 0;
      setPhase('won');
      setHud((h) => ({ ...h, stars }));
      soundFx.playLineClear();
      soundFx.tune([523, 659, 784, 1047, 1319], 0.09, 'bell', 0.16);
      sparks.current.burst(r.x, r.y, 0.6, 70, 8, 0.6, GOLD, 1.3);
      recordGameStats('oracle_runes', Math.round(1000 * Math.pow(r.n / LAST, 0.7) * (0.7 + stars * 0.1)), true);
      setSave((p) => {
        const all = p.stars.padEnd(LAST, '0').split('');
        all[r.n - 1] = String(Math.max(stars, +all[r.n - 1]));
        return { ...p, done: Math.max(p.done, r.n), stars: all.join('') };
      });
      return;
    }
    if (r.demo) {
      const a = r.demo.shift();
      if (a) act(r, a);
      r.rest = a && a.length > 1 ? 0.22 : 0.02;
      return;
    }
    // No way to the door any more: say so instead of letting the player search for nothing
    if (!r.check && r.way === null) {
      r.end = 0;
      queue.current = [];
      goal.current = null;
      setPhase('stuck');
      soundFx.trapped();
      return;
    }
    const a = queue.current.shift();
    if (a) choose(r, a);
    else if (hold.current[0] && performance.now() - hold.current[1] > 210) choose(r, hold.current[0]);
    else if (goal.current) stroll(r);
  }

  function hero(g: Stage, r: Room, sad: boolean) {
    const swing = r.moving && !r.climb ? Math.sin(r.walk) : 0, up = r.held && r.lift > 0.25, gone = phaseRef.current === 'won' || phaseRef.current === 'crown' ? soft(r.end * 1.4) : 0;
    const look = sad ? Math.sin(r.end * 5) * 0.7 : 0, breath = Math.sin(g.time * 2.4) * 0.008;
    g.body(r.x, r.y - 0.5 + Math.abs(swing) * 0.03, 0.1 - gone * 0.6, 0, r.yaw * 1.05 * (1 - gone) + gone * Math.PI + (sad ? look * 0.4 : 0), 0, (1 - gone * 0.55) * 1.02, () => {
      const h = 1 - r.squash * 0.16;
      for (const d of [-1, 1]) {
        g.add(TUBE, d * 0.1, 0.15, d * swing * 0.13, 0.12, 0.32, 0.12, SKIN, 0, -d * swing * 0.6);
        g.add(BOX, d * 0.1, 0.03, d * swing * 0.2 + 0.04, 0.13, 0.07, 0.22, hex('#6b3d1c'));
        if (up) g.add(TUBE, d * 0.24, 0.8 * h, 0, 0.09, 0.46, 0.09, SKIN, 0, 0, 0, -d * 0.12);
        else if (sad) g.add(TUBE, d * 0.27, 0.72 * h, 0.08, 0.09, 0.34, 0.09, SKIN, 0, 0.5, 0, -d * 0.5);
        else g.add(TUBE, d * 0.23, 0.5 * h, -d * swing * 0.1, 0.09, 0.32, 0.09, SKIN, 0, d * swing * 0.8, 0, d * 0.15);
      }
      g.add(CONE, 0, 0.5 * h, 0, 0.52, 0.62 * h, 0.44, WHITE);
      g.add(TUBE, 0, 0.55 * h, 0, 0.32, 0.34 * h, 0.27, WHITE);
      g.add(TUBE, 0, 0.42 * h, 0, 0.4, 0.06, 0.34, GOLD, -1);
      g.add(BOX, 0, 0.45 * h, -0.2 - Math.abs(swing) * 0.05, 0.36, 0.58, 0.05, RED, 0, -0.18 - Math.abs(swing) * 0.25);
      const y = (0.83 + breath) * h;
      g.add(BALL, 0, y, 0, 0.31, 0.32, 0.31, SKIN);
      for (const d of [-1, 1]) {
        g.add(BALL, d * 0.065 + look * 0.05, y + 0.01, 0.135, 0.075, 0.085, 0.05, WHITE, 0.2);
        g.add(BALL, d * 0.065 + look * 0.08, y + (sad ? -0.01 : 0.01), 0.157, 0.04, 0.05, 0.03, DARK);
      }
      g.add(BALL, 0, y + 0.07, -0.03, 0.36, 0.28, 0.36, GOLD, -1);
      g.add(BOX, 0, y + 0.24, -0.04, 0.07, 0.15, 0.36, RED);
      g.add(BOX, 0, y + 0.05, 0.165, 0.05, 0.16, 0.03, GOLD, -1);
    });
  }

  const { ref, pen, ok } = useStage((g, dt) => {
    const r = room.current, now = phaseRef.current, [wall, back] = WINGS[Math.floor((r.n - 1) / 10) % 6], wide = g.aspect > 1.3;
    eye.current = g;
    const busy = live(r, dt);
    if (now === 'play' || now === 'ready') think(r);
    if (now === 'play') play(r, dt, busy);
    else r.end += dt;
    if (now === 'stuck' && r.end > 3) {
      countTry(r.n);
      setPhase('lost');
    }

    const corner = [-1, 1].flatMap((x) => [-1, 1].map((y) => [x * (wide ? 8.4 : 8.05), y * 5.05, 0.5] as Vec3));
    let [from, at] = g.frame(corner, [0, wide ? 0.13 : 0.2, 1], 0.62, wide ? [0.01, 0.015, 0.015] : [0.005, 0.02, 0.02]);
    // Trapped: the picture closes in on him
    const near = now === 'stuck' || now === 'lost' ? soft(r.end * 0.9) : 0, sway = Math.sin(g.time * 0.35) * 0.35 * (1 - near);
    const close: Vec3 = [r.x, r.y + 0.35, 0], shake = () => (Math.random() - 0.5) * (r.shake * 0.12 + (now === 'stuck' ? 0.03 : 0));
    const mix = (a: Vec3, b: Vec3) => a.map((v, i) => v + (b[i] - v) * near + shake()) as Vec3;
    from = mix([from[0] + sway, from[1], from[2]], [r.x + 1.1, r.y + 1.3, 8.2]);
    at = mix(at, close);
    g.begin(from, at, 0.62, { top: hex('#0d0a12'), fog: back.map((v) => v * 0.35) as Vec3, ground: DARK, sun: [-0.5, 0.95, 0.85], light: [1.35, 1.2, 1], far: 60, shadow: [0, 0, 0, 10.5] });

    // Back wall of big bricks, torches, and the columns of the hall
    for (let y = 0; y < 10; y++) for (let x = 0; x < 9; x++) {
      const k = 0.8 + speck(y * 13 + x) * 0.4;
      g.add(BOX, x * 2 - 8 + (y % 2) + (wide ? 0 : 0), y - 4.5, -1.15, 1.96, 0.96, 0.5, back.map((v) => v * k) as Vec3);
    }
    const side = wide ? 18 : 9;
    g.add(BOX, 0, 0, -1.9, 60, 26, 0.6, back.map((v) => v * 0.55) as Vec3);
    for (let x = 9.3; x < side; x += 2.5) for (const d of [-1, 1]) {
      g.add(TUBE, d * x, 0, -0.4, 1.3, 9.2, 1.3, wall);
      for (const e of [-1, 1]) {
        g.add(BOX, d * x, e * 4.75, -0.4, 1.8, 0.5, 1.8, wall);
        g.add(TUBE, d * x, e * 4.3, -0.4, 1.5, 0.25, 1.5, GOLD, -1);
      }
    }
    for (const e of [-1, 1]) g.add(BOX, 0, e * 5.9, -0.5, 60, 1.75, 2.2, wall.map((v) => v * 0.72) as Vec3);
    for (const x of [-4.6, 4.6]) {
      const f = 0.8 + 0.2 * Math.sin(g.time * 11 + x) + 0.1 * Math.sin(g.time * 23);
      g.add(CONE, x, 2.6, -0.7, 0.3, 0.6, 0.3, GOLD, -1, Math.PI);
      g.add(CONE, x, 3.05, -0.65, 0.26, 0.55 * f, 0.26, FIRE, 1);
      g.glow(x, 3.05, -0.4, 1.9 * f, FIRE, 0.55);
      if (Math.random() < dt * 5) sparks.current.burst(x, 3.2, -0.4, 1, 1.4, 0.2, FIRE, 0.8);
    }

    const rise = (i: number) => soft(r.t * 2.4 - (i % 16) * 0.05 - (i >> 4) * 0.03);
    for (let i = 0; i < 160; i++) {
      const c = r.b.cells[i], x = X(i), y = Y(i);
      if (c === '#') {
        const k = 0.86 + speck(i) * 0.24, s = 0.5 + rise(i) * 0.49;
        g.add(BOX, x, y, 0, s, s, 1, wall.map((v) => v * k) as Vec3);
        if (i > 16 && r.b.cells[i - 16] !== '#') g.add(BOX, x, y + 0.47, 0.03, 1, 0.1, 1.02, GOLD.map((v) => v * 0.85) as Vec3, -0.5);
        else for (const d of [-0.25, 0.25]) g.add(BOX, x + d, y, 0.49, 0.09, 0.62, 0.04, wall.map((v) => v * k * 0.62) as Vec3);
      } else if (c === 'B' || c === 'b') {
        const col = c === 'B' ? BLUE : AMBER, k = soft(c === 'B' ? 1 - r.gate : r.gate);
        if (k > 0.02) {
          g.add(BOX, x, y, 0, 0.96 * k, 0.96 * k, 0.94 * k, col, 0.12);
          g.add(BOX, x, y, 0.48 * k, 0.5 * k, 0.08 * k, 0.08, WHITE, 0.6, 0, 0, 0.785);
          g.add(BOX, x, y, 0.48 * k, 0.5 * k, 0.08 * k, 0.08, WHITE, 0.6, 0, 0, -0.785);
          g.glow(x, y, 0.6, 0.9, col, 0.16 * k);
        }
        if (k < 0.98) outline(g, x, y, col.map((v) => v * (1 - k)) as Vec3, 0.03, 0.86);
      } else if (c === 'S') {
        const lit = r.gate > 0.5 ? GREEN : RED, down = r.s.p === i ? 0.07 : 0;
        g.add(BOX, x, y - 0.44, 0.1, 0.78, 0.12, 0.7, STONE.map((v) => v * 0.4) as Vec3);
        g.add(TUBE, x, y - 0.33 - down, 0.1, 0.5, 0.14, 0.5, GOLD, -1);
        g.add(BALL, x, y - 0.24 - down, 0.1, 0.3, 0.16, 0.3, lit, 0.8);
        g.glow(x, y - 0.15, 0.4, 0.8 + 0.1 * Math.sin(g.time * 4), lit, 0.35);
      } else if (c === 'E') {
        g.add(BOX, x, y, -0.6, 0.62, 0.94, 0.6, hex('#fff1c0'), 0.75);
        for (const d of [-1, 1]) g.add(TUBE, x + d * 0.38, y, -0.1, 0.16, 0.98, 0.16, GOLD, -1);
        g.add(BOX, x, y + 0.5, -0.1, 0.98, 0.14, 0.3, GOLD, -1);
        g.glow(x, y, -0.1, 1.15 + 0.12 * Math.sin(g.time * 2.2) + (now === 'won' ? r.end : 0), GOLD, 0.4);
      }
    }

    for (const o of r.items) {
      const k = o === r.held ? 1 : 0.6 + 0.4 * soft(r.t * 2.4 - 0.5);
      g.add(BOX, o.x, o.y, 0.02, 0.95 * k, 0.95 * k, 0.95 * k, STONE);
      g.add(BOX, o.x - 0.12, o.y + 0.1, 0.47, 0.6 * k, 0.05, 0.06, VEIN, 0.1, 0, 0, 0.5);
      g.add(BOX, o.x + 0.14, o.y - 0.16, 0.47, 0.5 * k, 0.04, 0.06, VEIN, 0.1, 0, 0, -0.35);
    }
    hero(g, r, now === 'stuck' || now === 'lost');

    // Which stone can be lifted, and where it would land
    if (now === 'play' && !busy && !r.demo) {
      const bob = Math.sin(g.time * 5) * 0.06;
      if (r.s.carry) {
        const k = step(r.b, r.s, r.s.dir < 0 ? 'GL' : 'GR');
        if (k.dropped !== undefined) {
          outline(g, X(k.dropped), Y(k.dropped), GOLD, 0.06, 0.86);
          g.say('▼', X(k.dropped), Y(k.dropped) + bob, 0.6, 0.5, '#ffe9a8');
        }
      } else for (const d of [-1, 1]) if (canLift(r.b, r.s, d)) {
        outline(g, X(r.s.p + d), Y(r.s.p), GOLD, 0.05, 0.98);
        g.say('▲', X(r.s.p + d), Y(r.s.p) + bob, 0.6, 0.5, '#ffe9a8');
      }
    }
    if (near) g.say('؟!', r.x + 0.75, r.y + 0.95 + Math.sin(r.end * 9) * 0.05, 0.3, 0.55, '#ff8d85', near);
    sparks.current.draw(g, dt, 7);
    g.end(0.055);
    r.words = r.words.filter((w) => (w.t += dt) < 2.2);
    for (const w of r.words) g.say(w.text, w.x, w.y + w.t * 0.15, 0.6, 0.62, '#ffe9a8', 2.2 - w.t);

    const next = { acts: r.acts, left: Math.max(0, Math.ceil(r.left)), carry: r.s.carry, undo: r.past.length > 0 && !r.demo, late: r.late, demo: !!r.demo };
    setHud((h) => ((Object.keys(next) as (keyof typeof next)[]).every((k) => h[k] === next[k]) ? h : { ...h, ...next }));
  });

  function outline(g: Stage, x: number, y: number, c: Vec3, w: number, s: number) {
    for (const d of [-1, 1]) {
      g.add(BOX, x + (d * s) / 2, y, 0.52, w, s, w, c, 0.8);
      g.add(BOX, x, y + (d * s) / 2, 0.52, s, w, w, c, 0.8);
    }
  }

  const press = (a: 'L' | 'R' | 'G') => {
    goal.current = null;
    if (phaseRef.current !== 'play' || room.current.demo) return;
    if (queue.current.length < 3) queue.current.push(a);
    if (a !== 'G') hold.current = [a, performance.now()];
  };
  const release = () => (hold.current = ['', 0]);
  const restart = () => {
    if (room.current.acts > 0 && phaseRef.current === 'play' && !room.current.demo) countTry(n);
    soundFx.scrape(0.3);
    reset(n);
  };
  const demo = () => {
    reset(n);
    const r = room.current, g = r.check!;
    let k = g.next();
    while (!k.done) k = g.next();
    r.check = null;
    r.way = k.value;
    r.best = k.value?.length || 0;
    r.demo = [...(k.value || [])];
  };
  const forward = () => (n % 10 === 0 && phase === 'won' ? setPhase('crown') : n < LAST ? go(n + 1) : reset(n, 'ready'));

  if (import.meta.env.VITE_TEST) (window as any).__temple = { room, press, release, act, go, demo, setSave };

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
      const k = e.key.toLowerCase(), a = k === 'arrowleft' || k === 'a' ? 'L' : k === 'arrowright' || k === 'd' ? 'R' : ['arrowup', 'arrowdown', 'w', 's', ' ', 'enter'].includes(k) ? 'G' : '';
      if (a) e.preventDefault();
      if (e.repeat) return;
      if (a === 'G' && phaseRef.current === 'won' && room.current.end > 0.8) next.current();
      else if (a) press(a);
      else if (k === 'z' && phaseRef.current === 'play') undo();
      else if (k === 'r' && phaseRef.current === 'play') again.current();
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', release);
    window.addEventListener('blur', release);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', release);
      window.removeEventListener('blur', release);
    };
  }, []);
  const next = useRef(forward), again = useRef(restart);
  next.current = forward;
  again.current = restart;

  /** A press on the picture: a stone, the landing place, himself, or somewhere to walk to. */
  const tap = (e: React.PointerEvent) => {
    const g = eye.current, r = room.current, box = e.currentTarget.getBoundingClientRect();
    if (phase !== 'play' || !g || r.demo) return;
    const mx = (e.clientX - box.left) / box.width, my = (e.clientY - box.top) / box.height;
    let cell = 0, best = 9;
    for (let i = 0; i < 160; i++) {
      const [x, y] = g.project(X(i), Y(i), 0.4), d = Math.hypot((x - mx) * box.width, (y - my) * box.height) / box.width;
      if (d < best) [cell, best] = [i, d];
    }
    const s = r.s, d = (cell % 16) - (s.p % 16), stone = s.stones.includes(cell);
    queue.current = [];
    goal.current = null;
    if (!d) press('G');
    else if (s.carry && Math.abs(d) === 1) {
      if (Math.sign(d) !== s.dir) press(d < 0 ? 'L' : 'R');
      press('G');
    } else goal.current = { x: cell % 16, stone };
    release();
  };

  const open = tries >= TRIES, hint = HINTS[n - 1], wing = WINGS[Math.floor((n - 1) / 10) % 6], stars = +(save.stars[n - 1] || 0);
  const btn = 'h-12 rounded-2xl flex items-center justify-center gap-2 font-extrabold text-sm cursor-pointer touch-none select-none';
  const small = 'h-10 px-2.5 sm:px-3 whitespace-nowrap rounded-xl bg-black/50 border border-white/20 flex items-center gap-1.5 text-xs font-bold cursor-pointer pointer-events-auto disabled:opacity-35';
  const Stars = ({ k, big }: { k: number; big?: boolean }) => (
    <div className="flex justify-center gap-1" dir="ltr">{[1, 2, 3].map((i) => <Star key={i} className={`${big ? 'w-9 h-9' : 'w-4 h-4'} ${i <= k ? 'text-amber-300 fill-current' : 'opacity-30'}`} />)}</div>
  );

  return (
    <div className="pp-temple flex flex-col gap-2 select-none" dir={ar ? 'rtl' : 'ltr'}>
      <div className="pp-scene relative w-full overflow-hidden rounded-3xl bg-black text-white touch-none" onPointerDown={tap}>
        <canvas ref={ref} className="absolute inset-0 w-full h-full block" />
        <canvas ref={pen} className="absolute inset-0 w-full h-full block pointer-events-none" />
        {!ok && <p className="absolute inset-0 flex items-center justify-center p-8 text-center">{ar ? 'هالمتصفح ما بيدعم الرسم الثلاثي الأبعاد. جرب Chrome.' : 'This browser cannot draw 3D. Try Chrome.'}</p>}

        {phase === 'play' && (
          <div className="absolute inset-x-0 top-0 p-2.5 flex flex-wrap items-center gap-2 pointer-events-none" onPointerDown={(e) => e.target !== e.currentTarget && e.stopPropagation()}>
            <span className={small} data-room>{ar ? 'غرفة' : 'Room'} <b className="font-num text-base">{n}</b></span>
            <span className={`${small} max-sm:hidden`}>{ar ? 'خطوات' : 'Moves'} <b className="font-num">{hud.acts}</b></span>
            {n > LESSONS && !hud.demo && <span className={`${small} ${hud.left <= 30 ? 'text-red-400' : ''}`} dir="ltr"><Timer className="w-4 h-4" /><b className="font-num">{Math.floor(hud.left / 60)}:{String(hud.left % 60).padStart(2, '0')}</b></span>}
            <span className="flex-1" />
            <button type="button" className={small} onClick={undo} disabled={!hud.undo} aria-label={ar ? 'تراجع' : 'Undo'}><Undo2 className="w-4 h-4" /><span className="hidden sm:inline">{ar ? 'تراجع' : 'Undo'}</span></button>
            <button type="button" className={small} onClick={restart} aria-label={ar ? 'من الأول' : 'Restart'}><RotateCcw className="w-4 h-4" /><span className="hidden sm:inline">{ar ? 'من الأول' : 'Restart'}</span></button>
            <button type="button" className={small} onClick={() => (hud.demo ? reset(n) : demo())} disabled={!open && !hud.demo} aria-label={ar ? 'الحل' : 'Solution'}>
              {open ? <Lightbulb className="w-4 h-4 text-amber-300" /> : <Lock className="w-4 h-4" />}
              {hud.demo ? (ar ? 'وقّف' : 'Stop') : open ? (ar ? 'الحل' : 'Solution') : <span className="font-num" dir="ltr">{tries}/{TRIES}</span>}
            </button>
          </div>
        )}
        {phase === 'play' && learning && !hud.demo && (
          <div className="absolute inset-x-0 top-[3.7rem] flex justify-center pointer-events-none">
            <button type="button" data-skip className={small} onPointerDown={(e) => e.stopPropagation()} onClick={skip}>{ar ? 'بعرف ألعب، تخطّى التعليم' : 'I know how to play, skip the lessons'}</button>
          </div>
        )}
        {phase === 'play' && hint && !hud.demo && (
          <div className="absolute inset-x-0 bottom-3 flex justify-center px-3 pointer-events-none">
            <p className="px-4 py-2 rounded-2xl bg-black/70 border border-amber-300/50 text-sm sm:text-base font-bold text-center text-amber-100" data-hint>{hint[ar ? 0 : 1]}</p>
          </div>
        )}

        {phase === 'ready' && ok && (
          <div className="absolute inset-0 flex flex-col items-center justify-end gap-3 p-5 text-center" style={{ background: 'linear-gradient(transparent 10%, #000d 75%)' }} onPointerDown={(e) => e.stopPropagation()}>
            <h3 className="text-3xl sm:text-5xl font-extrabold">{ar ? 'معبد الرموز' : 'Temple of Runes'}</h3>
            <LevelPicker level={n} reached={reached} last={LAST} onPick={(k) => go(k, 'ready')} label={wing[ar ? 2 : 3]} />
            {stars > 0 && <Stars k={stars} />}
            <button type="button" data-start className="arcade-btn-primary px-10 py-3.5 rounded-2xl font-extrabold flex items-center gap-2 cursor-pointer" onClick={() => reset(n)}><Play className="w-5 h-5" />{ar ? 'ادخل الغرفة' : 'Enter'}</button>
            {learning && <button type="button" data-skip className="arcade-btn px-5 py-2.5 rounded-xl text-sm font-bold cursor-pointer" onClick={skip}>{ar ? 'بعرف ألعب، تخطّى التعليم' : 'I know how to play, skip the lessons'}</button>}
          </div>
        )}
        {phase === 'stuck' && <div className="absolute inset-x-0 bottom-[12%] text-center text-4xl sm:text-6xl font-extrabold text-red-300 sad-word" data-stuck style={{ textShadow: '0 3px 14px #000' }}>{ar ? 'انحشرت!' : 'Trapped!'}</div>}
        {phase === 'lost' && (
          <div className="pp-loss absolute inset-0 flex items-center justify-center p-4 text-center" onPointerDown={(e) => e.stopPropagation()}>
            <div className="arcade-mother-board rounded-3xl p-5 max-w-xs w-full space-y-3" style={{ color: 'var(--arcade-text)' }}>
              <SadFace />
              <h3 className="text-xl font-extrabold">{hud.late ? (ar ? 'خلص الوقت!' : 'Time is up!') : ar ? 'ما عاد في طريق للباب' : 'No way to the door'}</h3>
              <p className="text-xs font-bold arcade-muted">{open ? (ar ? 'الحل صار مفتوح إلك.' : 'The solution is open for you now.') : ar ? `محاولة ${tries} من ${TRIES}، وبعدها بينفتح الحل.` : `Try ${tries} of ${TRIES}, then the solution opens.`}</p>
              <button type="button" data-again onClick={() => reset(n)} className="arcade-btn-primary w-full py-3 rounded-2xl font-extrabold flex items-center justify-center gap-2 cursor-pointer"><RotateCcw className="w-5 h-5" />{ar ? 'من الأول' : 'Start again'}</button>
              {n <= LESSONS && !hud.late && <button type="button" onClick={undo} className="arcade-btn w-full py-2.5 rounded-2xl font-bold text-sm cursor-pointer">{ar ? 'ارجع خطوة وتعلّم من الغلطة' : 'Step back and learn from it'}</button>}
              {open && <button type="button" onClick={demo} className="arcade-btn w-full py-2.5 rounded-2xl font-bold text-sm cursor-pointer">{ar ? 'فرجيني الحل' : 'Show me the solution'}</button>}
            </div>
          </div>
        )}
        {phase === 'won' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 text-center temple-won" style={{ background: 'radial-gradient(#000a, transparent 70%)' }} onPointerDown={(e) => e.stopPropagation()}>
            <Stars k={hud.stars} big />
            <h3 className="text-3xl sm:text-5xl font-extrabold text-amber-200" style={{ textShadow: '0 3px 14px #000' }}>{ar ? `خلصت الغرفة ${n}!` : `Room ${n} done!`}</h3>
            {hud.stars < 3 && <p className="text-sm font-bold" style={{ textShadow: '0 1px 6px #000' }}>{ar ? `عملتها بـ ${hud.acts} خطوة، وفي طريق بـ ${room.current.best}` : `${hud.acts} moves, and it can be done in ${room.current.best}`}</p>}
            <div className="flex gap-2">
              <button type="button" data-next onClick={forward} className="arcade-btn-primary px-8 py-3 rounded-2xl font-extrabold cursor-pointer">{ar ? 'الغرفة الجاية' : 'Next room'}</button>
              <button type="button" onClick={() => reset(n)} className="arcade-btn px-4 py-3 rounded-2xl cursor-pointer" aria-label={ar ? 'إعادة' : 'Replay'}><RotateCcw className="w-5 h-5" /></button>
            </div>
          </div>
        )}
      </div>

      <div className="grid grid-cols-[1fr_1.7fr_1fr] gap-2 w-full max-w-lg mx-auto" dir="ltr">
        {(['L', 'G', 'R'] as const).map((a) => (
          <button key={a} type="button" className={`${a === 'G' ? 'arcade-btn-primary' : 'arcade-btn'} ${btn}`} onPointerDown={() => press(a)} onPointerUp={release} onPointerLeave={release} onPointerCancel={release} aria-label={a}>
            {a === 'L' ? <ChevronLeft className="w-8 h-8" /> : a === 'R' ? <ChevronRight className="w-8 h-8" /> : <><Hand className="w-5 h-5" />{hud.carry ? (ar ? 'نزّل الحجرة' : 'Put down') : ar ? 'احمل / مفتاح' : 'Lift / switch'}</>}
          </button>
        ))}
      </div>

      {phase === 'crown' && (
        <VictoryOverlay gameId="oracle_runes" headline={n === LAST ? (ar ? 'المعبد كله إلك!' : 'THE TEMPLE IS YOURS!') : ar ? `خلصت ${wing[2]}!` : `${wing[3]} done!`} score={`${n} / ${LAST}`} onReplay={forward} replayLabel={n === LAST ? (ar ? 'إعادة' : 'Again') : ar ? 'الجناح الجاي' : 'Next wing'} />
      )}
    </div>
  );
};
