import React, { useEffect, useRef, useState } from 'react';
import { Coins, Heart, Pause, Play, RotateCcw } from 'lucide-react';
import { Language } from '../types/arcade';
import { soundFx } from '../utils/audio';
import { loadGameState, saveGameState, recordGameStats, sandbox } from '../utils/storage';
import { BALL, BOX, CONE, TUBE, Sparks, hex, type Stage, type Vec3 } from '../engine/stage';
import { WORLDS, drawPortal, mixLook } from '../engine/worlds';
import { golden } from '../engine/seeded';
import { LevelPicker, StageBanner, useStage } from '../engine/useStage';
import { BREAK_LAST, GOLD_BRICK, STEEL, TNT, buildBricks, type Brick } from './breakoutLevels';

const GOLD = hex('#ffc22e'), WHITE = hex('#f6f9ff'), RED = hex('#ff3b30'), CYAN = hex('#43d9ff'), GREEN = hex('#3ee07a'), DARK = hex('#151b2b'), STEELY = hex('#9fb0c8'), FIRE = hex('#ff8a1e'), PINK = hex('#ff5fb0');

type Fx = 'wide' | 'fire' | 'laser' | 'catch' | 'slow' | 'gold' | 'floor' | 'small' | 'fast' | 'dizzy';
interface Gift { id: string; sign: string; ar: string; en: string; good: boolean; odds: number; from: number; time?: number }
const GIFTS: Gift[] = [
  { id: 'wide', sign: '↔', ar: 'مضرب كبير!', en: 'Big paddle!', good: true, odds: 10, from: 1, time: 16 },
  { id: 'multi', sign: '×3', ar: 'ثلاث طابات!', en: 'Three balls!', good: true, odds: 10, from: 1 },
  { id: 'fire', sign: '🔥', ar: 'طابة نار!', en: 'Fireball!', good: true, odds: 7, from: 1, time: 8 },
  { id: 'laser', sign: '⚡', ar: 'ليزر!', en: 'Laser!', good: true, odds: 8, from: 1, time: 10 },
  { id: 'catch', sign: '🧲', ar: 'مغناطيس!', en: 'Magnet!', good: true, odds: 5, from: 2, time: 14 },
  { id: 'slow', sign: '🐢', ar: 'طابة بطيئة', en: 'Slow ball', good: true, odds: 5, from: 1, time: 10 },
  { id: 'floor', sign: '🛡', ar: 'أرض تحميك!', en: 'Safety floor!', good: true, odds: 6, from: 1, time: 12 },
  { id: 'life', sign: '❤', ar: 'روح زيادة!', en: 'Extra life!', good: true, odds: 3, from: 1 },
  { id: 'gold', sign: '👑', ar: 'وقت الذهب!', en: 'GOLD RUSH!', good: true, odds: 5, from: 1, time: 9 },
  { id: 'gem', sign: '💎', ar: 'جوهرة +50', en: 'Diamond +50', good: true, odds: 4, from: 1 },
  { id: 'small', sign: '🤏', ar: 'المضرب صغر!', en: 'Tiny paddle!', good: false, odds: 8, from: 1, time: 11 },
  { id: 'fast', sign: '💨', ar: 'الطابة سرعت!', en: 'Too fast!', good: false, odds: 8, from: 1, time: 9 },
  { id: 'dizzy', sign: '🌀', ar: 'دوخة! انعكس التحكم', en: 'Dizzy! Reversed', good: false, odds: 5, from: 3, time: 6 },
  { id: 'thief', sign: '💸', ar: 'حرامي! -50', en: 'Robbed! -50', good: false, odds: 5, from: 2 },
  { id: 'skull', sign: '💀', ar: 'جمجمة! راحت روح', en: 'Skull! Life lost', good: false, odds: 4, from: 4 },
];

interface Ball { x: number; z: number; vx: number; vz: number; hold: number | null; tail: [number, number][] }
interface Falling { x: number; z: number; k: number; t: number; v: number; vx: number }
interface Word { text: string; x: number; z: number; t: number; color: string; size: number }
interface Boss { x: number; z: number; hp: number; max: number; hit: number; cool: number }
type Phase = 'ready' | 'play' | 'pause' | 'over';
interface Kit { score: number; lives: number; coins: number }
const COIN = -1;

const worldOf = (n: number) => WORLDS[(n - 1) % WORLDS.length];
const newBall = (hold: number | null = 0): Ball => ({ x: 0, z: 0, vx: 0, vz: -1, hold, tail: [] });
/** A stage is one wall at first, then two, then three: they drop in while the ball keeps flying. */
const wallsOf = (n: number) => (n % 10 ? Math.round(golden(n, 2.4)) : 1);
const newRun = (level: number, keep?: Kit) => ({
  level, t: 0, wall: 1, born: 0, x: 0, tx: 0, W: 0, L: 0, bricks: buildBricks(level), balls: [newBall()], falling: [] as Falling[], bolts: [] as { x: number; z: number }[],
  words: [] as Word[], fuse: [] as { x: number; z: number; t: number }[], fx: {} as Partial<Record<Fx, number>>, cool: 0, wait: 0, quiet: 0, combo: 0, shake: 0, flash: 0, end: 0, run: level * 40,
  boss: (level % 10 ? null : { x: 0, z: 0, hp: 12 + Math.round(level / 5), max: 12 + Math.round(level / 5), hit: 0, cool: 3 }) as Boss | null,
  score: keep?.score ?? 0, lives: Math.max(3, keep?.lives ?? 3), coins: keep?.coins ?? 0,
});
type Run = ReturnType<typeof newRun>;
interface Save { v: 2; best: number; reached: number; at?: number; kit?: Kit }

export const BreakoutGame: React.FC<{ lang: Language }> = ({ lang }) => {
  const ar = lang === 'ar';
  const [save, setSave] = useState<Save>(() => {
    const s = loadGameState<Partial<Save>>('breakout');
    return { v: 2, best: s?.best || 0, reached: s?.reached || 1, at: s?.at, kit: s?.kit };
  });
  const [level, setLevel] = useState(save.at || save.reached);
  const [banner, setBanner] = useState(0);
  /** The stage you stopped at starts with what you brought to it. */
  const fresh = (n: number) => newRun(n, n === save.at ? save.kit : undefined);
  const [phase, setPhase] = useState<Phase>('ready');
  const [hud, setHud] = useState({ score: 0, lives: 3, coins: 0, level, wall: '', boss: 0, fx: '' });
  const run = useRef<Run>(null as unknown as Run);
  if (!run.current) run.current = fresh(level);
  const air = useRef({ mix: 1, from: WORLDS[0] });
  const phaseRef = useRef<Phase>('ready');
  phaseRef.current = phase;
  const sparks = useRef(new Sparks()), keys = useRef(new Set<string>()), aim = useRef([0.5, 1]);

  useEffect(() => saveGameState('breakout', save), [save]);
  useEffect(() => {
    soundFx.music(phase === 'play' ? level + 3 : 0);
  }, [phase, level]);
  useEffect(() => () => soundFx.music(), []);

  const start = () => {
    run.current = fresh(level);
    setPhase('play');
    soundFx.playMatch();
  };

  /** The next table rises through the neon frames while the paddle keeps moving. */
  function goOn(s: Run) {
    const n = Math.min(BREAK_LAST, s.level + 1), { score, lives, coins } = s, next = newRun(n, s);
    Object.assign(next, { x: s.x, tx: s.tx, W: s.W, L: s.L, falling: s.falling, fx: s.fx, run: s.run, lives, flash: 1, shake: 1, wait: 3.2 });
    air.current = { mix: 0, from: worldOf(s.level) };
    run.current = next;
    setSave((p) => ({
      ...p, reached: Math.max(p.reached, n), best: Math.max(p.best, score),
      ...(n > (p.at || 0) || (n === p.at && score > (p.kit?.score || 0)) ? { at: n, kit: { score, lives, coins } } : null),
    }));
    setLevel(n);
    setBanner((b) => b + 1);
    soundFx.tune([392, 523, 659, 784, 1047, 1319], 0.075, 'bell', 0.2);
  }

  const say = (s: Run, text: string, x: number, z: number, color = '#fff', size = 1.3) => s.words.push({ text, x, z, t: 0, color, size });
  const on = (s: Run, f: Fx) => (s.fx[f] || 0) > 0;
  const paddle = (s: Run) => (s.W > 30 ? 6.4 : 4.6) * (on(s, 'wide') ? 1.55 : 1) * (on(s, 'small') ? 0.6 : 1);
  const home = (s: Run) => s.L / 2 - 1.7;
  const coin = (s: Run, x: number, z: number, n = 1) => {
    for (let i = 0; i < n; i++) s.falling.push({ x, z, k: COIN, t: Math.random() * 3, v: -5 - Math.random() * 7, vx: (Math.random() - 0.5) * 9 });
  };

  function launch(s: Run) {
    s.wait = 0;
    for (const b of s.balls) if (b.hold !== null) {
      const a = b.hold * 0.9 || (Math.random() < 0.5 ? -0.35 : 0.35);
      Object.assign(b, { hold: null, vx: Math.sin(a), vz: -Math.cos(a) });
      soundFx.playBeep(520, 0.05, 'triangle');
    }
  }

  function smash(s: Run, b: Brick, silent = false) {
    if (b.hp <= 0) return;
    b.hp = 0;
    const gold = b.k === GOLD_BRICK || on(s, 'gold');
    s.score += 5 + Math.min(15, s.combo++) + (gold ? 5 : 0);
    s.quiet = 0;
    sparks.current.burst(b.x, 0.5, b.z, 12, 9, 0.5, gold ? GOLD : b.k === TNT ? FIRE : b.color, 0.7);
    if (s.combo > 4 && s.combo % 5 === 0) say(s, `${s.combo}×`, b.x, b.z, '#ffe27a', 1.6);
    if (!silent) soundFx.playBeep(392 * Math.pow(2, Math.min(24, s.combo * 1.5) / 12), 0.05, 'triangle');
    if (b.k === TNT) s.fuse.push({ x: b.x, z: b.z, t: 0.07 });
    if (gold) coin(s, b.x, b.z, b.k === GOLD_BRICK ? 5 : 2);
    else if (Math.random() < 0.2 && s.falling.length < 14) {
      const fit = GIFTS.map((g, i) => ({ g, i })).filter(({ g }) => s.level >= g.from);
      let r = Math.random() * fit.reduce((a, { g }) => a + g.odds, 0);
      const pick = fit.find(({ g }) => (r -= g.odds) <= 0) || fit[0];
      s.falling.push({ x: b.x, z: b.z, k: pick.i, t: 0, v: 3, vx: 0 });
    }
  }

  function strike(s: Run, b: Brick): boolean {
    b.hit = 0.12;
    if (b.k === STEEL && !on(s, 'gold')) {
      soundFx.playFlag();
      return false;
    }
    if (b.hp > 1) {
      b.hp--;
      s.quiet = 0;
      s.score += 5;
      sparks.current.burst(b.x, 0.6, b.z, 4, 6, 0.3, b.k === GOLD_BRICK ? GOLD : b.color, 0.4);
      soundFx.playBeep(300, 0.04, 'square');
    } else smash(s, b);
    return true;
  }

  function hurtBoss(s: Run, by: number) {
    const o = s.boss!;
    o.hp -= by;
    o.hit = 0.1;
    s.quiet = 0;
    s.score += 10;
    coin(s, o.x, o.z + 1, 1);
    soundFx.playCapture();
    if (o.hp > 0) return;
    sparks.current.burst(o.x, 1, o.z, 160, 22, 1, GOLD, 1.5);
    s.score += 200;
    s.shake = 2.4;
    s.flash = 1;
    coin(s, o.x, o.z, 24);
    say(s, ar ? 'خلصت من الوحش!' : 'BOSS DOWN!', 0, 0, '#ffe27a', 3);
    s.boss = null;
    soundFx.playExplosion();
    s.bricks.forEach((b, i) => s.fuse.push({ x: b.x, z: b.z, t: 0.2 + i * 0.03 }));
  }

  function lose(s: Run) {
    s.lives--;
    s.combo = 0;
    s.shake = 1.6;
    s.fx = {};
    s.falling = [];
    sparks.current.burst(s.x, 0.5, home(s), 60, 14, 0.8, RED, 1);
    soundFx.playExplosion();
    if (s.lives > 0) {
      soundFx.tune([392, 330, 277], 0.16, 'piano', 0.16);
      s.balls = [newBall()];
      s.wait = 0;
      return;
    }
    s.balls = [];
    setPhase('over');
    soundFx.playGameOver();
    recordGameStats('breakout', s.score, false);
    setSave((p) => ({ ...p, best: Math.max(p.best, s.score) }));
  }

  function take(s: Run, f: Falling) {
    if (f.k === COIN) {
      s.coins++;
      s.score += 5;
      sparks.current.burst(f.x, 0.6, f.z, 4, 5, 0.25, GOLD, 0.35);
      soundFx.tune([1319, 1760], 0.045, 'bell', 0.1);
      return;
    }
    const g = GIFTS[f.k];
    say(s, ar ? g.ar : g.en, 0, s.L * 0.16, g.good ? '#9dffc0' : '#ff8d85', s.W > 30 ? 2.1 : 1.5);
    sparks.current.burst(f.x, 0.6, f.z, 24, 11, 0.5, g.good ? GREEN : RED, 0.6);
    if (g.good) soundFx.tune([523, 659, 784, 1047], 0.05, 'pluck', 0.18);
    else soundFx.tune([392, 330, 262, 196], 0.08, 'brass', 0.2);
    if (g.time) {
      s.fx[g.id as Fx] = g.time;
      if (g.id === 'wide') s.fx.small = 0;
      if (g.id === 'small') s.fx.wide = 0;
      if (g.id === 'slow') s.fx.fast = 0;
      if (g.id === 'fast') s.fx.slow = 0;
    }
    if (g.id === 'multi') for (const b of s.balls.slice(0, 3)) if (b.hold === null) for (const d of [-0.5, 0.5])
      s.balls.push({ ...b, vx: b.vx * Math.cos(d) - b.vz * Math.sin(d), vz: b.vx * Math.sin(d) + b.vz * Math.cos(d), tail: [] });
    if (g.id === 'life') s.lives = Math.min(6, s.lives + 1);
    if (g.id === 'gold') s.flash = 0.7;
    if (g.id === 'gem') s.score += 50;
    if (g.id === 'thief') s.score = Math.max(0, s.score - 50);
    if (g.id === 'skull') lose(s);
  }

  function step(s: Run, dt: number) {
    const { W, L } = s, wide = W > 30, k = keys.current, pz = home(s), R = 0.45;
    s.t += dt;
    for (const f in s.fx) s.fx[f as Fx] = Math.max(0, s.fx[f as Fx]! - dt);
    const dir = ((k.has('ArrowRight') || k.has('d') ? 1 : 0) - (k.has('ArrowLeft') || k.has('a') ? 1 : 0)) * (on(s, 'dizzy') ? -1 : 1);
    const reach = W / 2 - paddle(s) / 2;
    s.tx = Math.max(-reach, Math.min(reach, s.tx + dir * W * 1.05 * dt));
    s.x += (s.tx - s.x) * (1 - Math.exp(-70 * dt));

    const cw = (W - 0.8) / 12, ch = wide ? 1.2 : 1.25;
    for (const b of s.bricks) {
      b.x = (b.c - 5.5) * cw + (b.drift ? Math.sin(s.t * 0.9) * cw * b.drift : 0);
      b.z = -L / 2 + 1.7 + b.r * ch;
      b.hit -= dt;
    }
    const ready = s.t - s.born > 1.15;
    if (s.balls.some((b) => b.hold !== null) && ready && (s.wait += dt) > 5) launch(s);

    // Boss: a saucer that throws its own surprises
    if (s.boss) {
      const o = s.boss;
      o.x = Math.sin(s.t * 0.7) * (W / 2 - 4.5);
      o.z = -L / 2 + 2.6 + Math.sin(s.t * 1.3) * 0.5;
      o.hit -= dt;
      if ((o.cool -= dt) <= 0 && ready) {
        o.cool = Math.max(1.5, 3.4 - s.level * 0.008);
        const bad = GIFTS.map((g, i) => i).filter((i) => (Math.random() < 0.7 ? !GIFTS[i].good : GIFTS[i].good) && GIFTS[i].from <= s.level);
        if (bad.length) s.falling.push({ x: o.x, z: o.z + 1.5, k: bad[Math.floor(Math.random() * bad.length)], t: 0, v: 5, vx: (s.x - o.x) * 0.12 });
        soundFx.playShoot();
      }
    }

    // Dynamite goes off one after another
    for (const f of s.fuse) if ((f.t -= dt) <= 0) {
      s.shake = Math.max(s.shake, 0.9);
      sparks.current.burst(f.x, 0.5, f.z, 26, 15, 0.8, FIRE, 0.7);
      soundFx.playExplosion();
      for (const b of s.bricks) if (Math.abs(b.x - f.x) < cw * 1.3 && Math.abs(b.z - f.z) < ch * 1.3) smash(s, b, true);
      if (s.boss && Math.hypot(s.boss.x - f.x, s.boss.z - f.z) < 5) hurtBoss(s, 2);
    }
    s.fuse = s.fuse.filter((f) => f.t > 0);

    if (on(s, 'laser') && (s.cool -= dt) <= 0 && ready) {
      s.cool = 0.24;
      for (const d of [-1, 1]) s.bolts.push({ x: s.x + d * paddle(s) * 0.42, z: pz - 1 });
      soundFx.playBeep(1400, 0.03, 'triangle');
    }
    for (const b of s.bolts) {
      b.z -= 42 * dt;
      const hit = s.bricks.find((q) => q.hp > 0 && Math.abs(q.x - b.x) < cw / 2 && Math.abs(q.z - b.z) < ch / 2 + 0.4);
      if (hit) strike(s, hit);
      const o = s.boss, saucer = o && Math.abs(o.x - b.x) < 3 && Math.abs(o.z - b.z) < 1.3;
      if (saucer) hurtBoss(s, 1);
      if (hit || saucer) b.z = -99;
    }
    s.bolts = s.bolts.filter((b) => b.z > -L / 2);

    // Balls move in small steps, so even the fastest one never slips through a brick
    const breakable = s.bricks.filter((b) => b.hp > 0 && b.k !== STEEL);
    s.quiet += dt;
    const pace = (wide ? 20 : 12 + L * 0.2) * (1 + Math.min(0.4, s.level * 0.005)) * (1 + Math.min(0.2, s.t * 0.003)) * (on(s, 'fast') ? 1.35 : 1) * (on(s, 'slow') ? 0.68 : 1);
    for (const b of s.balls) {
      if (b.hold !== null) {
        b.x = s.x + b.hold * paddle(s) * 0.5;
        b.z = pz - 0.5 - R;
        continue;
      }
      b.tail.unshift([b.x, b.z]);
      b.tail.length = Math.min(b.tail.length, 11);
      // The last brick pulls the ball, so nobody waits for one lucky bounce
      const goal = s.boss ? (s.quiet > 9 ? s.boss : null) : breakable.length === 1 ? breakable[0] : s.quiet > 9 ? breakable[0] : null;
      if (goal && b.vz < 0) {
        const d = Math.hypot(goal.x - b.x, goal.z - b.z) || 1, pull = Math.min(1, dt * 7);
        b.vx += ((goal.x - b.x) / d - b.vx) * pull;
        b.vz += ((goal.z - b.z) / d - b.vz) * pull;
      }
      const n = Math.hypot(b.vx, b.vz) || 1;
      b.vx /= n;
      b.vz /= n;
      if (Math.abs(b.vz) < 0.24) b.vz = b.vz < 0 ? -0.24 : 0.24;
      const parts = Math.ceil((pace * dt) / 0.3), go = (pace * dt) / parts;
      for (let i = 0; i < parts; i++) {
        b.x += b.vx * go;
        b.z += b.vz * go;
        if (Math.abs(b.x) > W / 2 - R) {
          b.x = Math.sign(b.x) * (W / 2 - R);
          b.vx = -Math.sign(b.x) * Math.abs(b.vx);
          soundFx.playBeep(250, 0.03, 'triangle');
        }
        if (b.z < -L / 2 + R) {
          b.z = -L / 2 + R;
          b.vz = Math.abs(b.vz);
          soundFx.playBeep(280, 0.03, 'triangle');
        }
        const pw = paddle(s) / 2;
        if (b.vz > 0 && b.z > pz - 0.5 - R && b.z < pz + 0.6 && Math.abs(b.x - s.x) < pw + R) {
          const at = Math.max(-1, Math.min(1, (b.x - s.x) / pw));
          s.combo = 0;
          b.z = pz - 0.5 - R;
          if (on(s, 'catch')) {
            b.hold = at;
            s.wait = 2.5;
            soundFx.playDrop();
            break;
          }
          b.vx = Math.sin(at * 1.08);
          b.vz = -Math.cos(at * 1.08);
          sparks.current.burst(b.x, 0.3, b.z, 4, 6, 0.25, CYAN, 0.3);
          soundFx.playBeep(440, 0.05, 'triangle');
        }
        if (on(s, 'floor') && b.vz > 0 && b.z > L / 2 - R) {
          b.vz = -Math.abs(b.vz);
          soundFx.playBeep(620, 0.05, 'triangle');
        }
        const o = s.boss;
        if (o && Math.abs(b.x - o.x) < 3 + R && Math.abs(b.z - o.z) < 1.2 + R) {
          const side = (3 + R - Math.abs(b.x - o.x)) < (1.2 + R - Math.abs(b.z - o.z));
          if (side) b.vx = Math.sign(b.x - o.x) * Math.abs(b.vx);
          else b.vz = Math.sign(b.z - o.z) * Math.abs(b.vz);
          b.x += b.vx * 0.5;
          b.z += b.vz * 0.5;
          hurtBoss(s, on(s, 'fire') ? 3 : 1);
        }
        let turned = false;
        for (const q of s.bricks) {
          if (q.hp <= 0) continue;
          const ox = cw / 2 + R - Math.abs(b.x - q.x), oz = ch / 2 + R - Math.abs(b.z - q.z);
          if (ox <= 0 || oz <= 0) continue;
          if (on(s, 'fire')) {
            smash(s, q);
            s.shake = Math.max(s.shake, 0.25);
            continue;
          }
          strike(s, q);
          if (!turned) {
            if (ox < oz) {
              b.vx = Math.sign(b.x - q.x) * Math.abs(b.vx);
              b.x += Math.sign(b.x - q.x) * ox;
            } else {
              b.vz = Math.sign(b.z - q.z) * Math.abs(b.vz);
              b.z += Math.sign(b.z - q.z) * oz;
            }
            turned = true;
          }
        }
      }
    }
    s.bricks = s.bricks.filter((b) => b.hp > 0);
    s.balls = s.balls.filter((b) => b.z < L / 2 + 2);

    // Coins jump out of the brick, gifts just fall
    for (const f of s.falling) {
      f.t += dt;
      f.v = Math.min(f.k === COIN ? 13 : wide ? 6.5 : 7.5, f.v + 22 * dt);
      const near = Math.abs(f.z - pz) < 7;
      if (f.k === COIN && near && f.v > 0) f.vx += (Math.sign(s.x - f.x) * 6 - f.vx) * dt * 3;
      f.x = Math.max(-W / 2 + 0.7, Math.min(W / 2 - 0.7, f.x + f.vx * dt));
      f.z = Math.max(-L / 2 + 0.6, f.z + f.v * dt);
      if (s.lives > 0 && Math.abs(f.z - pz) < 1 && Math.abs(f.x - s.x) < paddle(s) / 2 + 0.7) {
        f.z = 999;
        take(s, f);
      }
    }
    s.falling = s.falling.filter((f) => f.z < L / 2 + 2);

    if (!s.end && !s.boss && s.wall < wallsOf(s.level) && !s.bricks.some((b) => b.k !== STEEL)) {
      // The next wall of the same stage drops in and the ball never stops
      s.bricks.forEach((b) => smash(s, b, true));
      s.fuse = [];
      s.bricks = buildBricks(s.level, s.wall++);
      s.born = s.t;
      s.score += 50;
      say(s, ar ? `حيط ${s.wall} من ${wallsOf(s.level)}` : `WALL ${s.wall} OF ${wallsOf(s.level)}`, 0, s.L * 0.12, '#7fe9ff', wide ? 2.4 : 1.6);
      soundFx.tune([523, 659, 784], 0.07, 'marimba', 0.2);
    } else if (!s.end && !s.boss && !s.bricks.some((b) => b.k !== STEEL)) {
      s.end = 1.7;
      s.score += 100;
      s.flash = 1;
      s.shake = 1.6;
      s.balls.forEach((b) => sparks.current.burst(b.x, 0.5, b.z, 50, 16, 0.8, GOLD, 1.1));
      s.bricks.forEach((b) => smash(s, b, true));
      s.balls = [];
      soundFx.playExplosion();
      soundFx.playLineClear();
      recordGameStats('breakout', s.score, true);
    } else if (s.end) {
      if ((s.end -= dt) <= 0) return goOn(s);
    } else if (!s.balls.length && s.lives > 0) lose(s);
  }

  function drawGift(g: Stage, f: Falling) {
    if (f.k === COIN) {
      g.add(TUBE, f.x, 0.75, f.z, 1.15, 0.22, 1.15, GOLD, -1, Math.PI / 2, f.t * 5);
      g.glow(f.x, 0.75, f.z, 1.3, GOLD, 0.35);
      return;
    }
    const { good, sign, id } = GIFTS[f.k], y = 0.9, c = id === 'gold' || id === 'gem' ? GOLD : id === 'life' ? PINK : GREEN;
    if (good) {
      g.add(TUBE, f.x, y, f.z, 1.25, 1.5, 1.25, c, id === 'gold' ? -1 : 0.1, 0, 0, Math.PI / 2);
      for (const d of [-1, 1]) g.add(BALL, f.x + d * 0.75, y, f.z, 1.25, 1.25, 1.25, WHITE, 0.1);
    } else {
      g.add(BALL, f.x, y, f.z, 1.5, 1.5, 1.5, DARK);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * 6.283 + f.t * 2;
        g.add(CONE, f.x + Math.cos(a) * 0.9, y, f.z + Math.sin(a) * 0.9, 0.4, 0.6, 0.4, RED, 0.5, 0, 0, 0);
      }
    }
    g.glow(f.x, y, f.z, 2.6, good ? c : RED, 0.4 + 0.15 * Math.sin(f.t * 8));
    g.say(sign, f.x, y + 0.7, f.z, sign === '×3' ? 1.05 : 1.15);
  }

  if (import.meta.env.VITE_TEST) (window as any).__brick = { run, step, take, GIFTS, start, setPhase };

  const { ref, pen, ok } = useStage((g, dt) => {
    let s = run.current;
    const wide = g.aspect >= 1, W = wide ? Math.max(37, Math.min(46, Math.round(25 * g.aspect - 2))) : 20, L = wide ? 21.5 : Math.max(26, Math.min(38, Math.round(19 / g.aspect)));
    if (s.W !== W || s.L !== L) {
      // The phone was turned: the same game goes on in the new shape
      const kx = W / (s.W || W), kz = L / (s.L || L);
      for (const o of [...s.balls, ...s.falling, ...s.bolts, ...s.words]) {
        o.x *= kx;
        o.z *= kz;
      }
      s.x *= kx;
      s.tx *= kx;
      s.W = W;
      s.L = L;
    }
    const playing = phaseRef.current === 'play';
    if (playing) {
      step(s, dt);
      s = run.current;
    } else if (phaseRef.current !== 'pause') {
      s.t = phaseRef.current === 'ready' ? Math.min(3, s.t + dt) : s.t;
      const cw = (W - 0.8) / 12;
      for (const b of s.bricks) {
        b.x = (b.c - 5.5) * cw;
        b.z = -L / 2 + 1.7 + b.r * (wide ? 1.2 : 1.25);
      }
      for (const b of s.balls) {
        b.x = s.x;
        b.z = home(s) - 0.95;
      }
    }
    s.run += dt * 5;
    s.shake *= Math.exp(-5 * dt);
    s.flash = Math.max(0, s.flash - dt * 1.8);

    const w = worldOf(s.level), o = air.current, gold = on(s, 'gold'), accent = gold ? GOLD : w.prop[3], pz = home(s);
    o.mix = Math.min(1, o.mix + dt * 0.7);
    const corner: Vec3[] = [-1, 1].flatMap((x) => [-1, 1].flatMap((z) => [0, 1.3].map((y) => [x * (W / 2 + 0.9), y, z * (L / 2 + 0.5)] as Vec3)));
    // Seen from above: nothing stands in front of the table and both sides are the same width
    const [eye, at] = g.frame(corner, [0, 1, 0.035], 0.5, wide ? [0.006, 0.045, 0.006] : [0.004, 0.05, 0.006]);
    const q = () => (Math.random() - 0.5) * s.shake * 0.7;
    const look = mixLook(o.from.look, w.look, o.mix), dim = (c: Vec3, k: number, add: Vec3) => c.map((v, i) => v * k + add[i]) as Vec3;
    g.begin([eye[0] + q(), eye[1] + q(), eye[2] + q()], at, 0.5, { ...look, fog: dim(look.fog, 0.3, [0.03, 0.04, 0.1]), stars: 1, sun: [-0.4, 0.75, -0.85], light: [1.25, 1.2, 1.1], far: 190, shadow: [0, 0, 0, Math.hypot(W, L) / 2 + 2] });

    for (let i = 1; i < 12; i++) g.add(BOX, -W / 2 + (i * W) / 12, -0.04, 0, 0.08, 0.03, L, hex('#2c3a66'));
    for (let i = 1; i < 8; i++) g.add(BOX, 0, -0.04, -L / 2 + (i * L) / 8, W, 0.03, 0.08, hex('#2c3a66'));
    for (const d of [-1, 1]) {
      g.add(BOX, d * (W / 2 + 0.45), 0.35, 0, 0.9, 1.3, L + 1, gold ? GOLD : STEELY, -0.8);
      g.add(BOX, d * (W / 2 + 0.45), 1.03, 0, 0.22, 0.1, L, accent, 0.9);
    }
    g.add(BOX, 0, 0.35, -L / 2 - 0.45, W + 1.8, 1.3, 0.9, gold ? GOLD : STEELY, -0.8);
    g.add(BOX, 0, 1.03, -L / 2 - 0.45, W, 0.1, 0.22, accent, 0.9);

    const bw = (W - 0.8) / 12 - 0.14, bh = (wide ? 1.2 : 1.25) - 0.14;
    for (const b of s.bricks) {
      const t = Math.min(1, Math.max(0, (s.t - s.born - b.r * 0.06 - Math.abs(b.c - 5.5) * 0.045) * 2.6)), y = (1 - t) * (1 - t) * 16 + 0.5 + Math.max(0, b.hit) * 2;
      if (!t) continue;
      const flash = b.hit > 0 ? 0.7 : 0;
      if (b.k === TNT) {
        g.add(BOX, b.x, y, b.z, bw, 1, bh, RED, 0.25 + 0.25 * Math.sin(g.time * 6 + b.c));
        g.add(BOX, b.x, y, b.z, bw * 0.3, 1.06, bh * 1.03, DARK);
      } else if (b.k === STEEL && !gold) g.add(BOX, b.x, y, b.z, bw, 1.15, bh, STEELY, flash || -1);
      else if (b.k === GOLD_BRICK || gold) {
        g.add(BOX, b.x, y, b.z, bw, 1, bh, GOLD, flash || -1);
        if ((b.c * 3 + b.r * 5 + Math.floor(g.time * 2)) % 11 === 0) g.glow(b.x + bw * 0.25, y + 0.6, b.z - 0.2, 0.9, WHITE, 0.6);
      } else {
        g.add(BOX, b.x, y, b.z, bw, 1, bh, b.color, flash);
        if (b.hp > 1) for (let i = 1; i < b.hp; i++) g.add(BOX, b.x, y + 0.5, b.z + (i - b.hp / 2) * 0.32, bw * 0.72, 0.12, 0.14, WHITE, 0.2);
      }
    }

    if (s.boss) {
      const o = s.boss, c = o.hit > 0 ? WHITE : hex('#7a5cff'), hot = o.hit > 0 ? 0.8 : 0;
      g.body(o.x, 1.4, o.z, 0, g.time * 1.5, 0, 1, () => {
        g.add(BALL, 0, 0, 0, 6.2, 1.5, 6.2, c, hot || -0.6);
        for (let i = 0; i < 8; i++) g.add(BALL, Math.cos(i * 0.785) * 2.5, -0.1, Math.sin(i * 0.785) * 2.5, 0.6, 0.6, 0.6, i % 2 ? RED : GOLD, 0.9);
      });
      g.add(BALL, o.x, 2.1, o.z, 2.6, 2.2, 2.6, CYAN, 0.3);
      g.glow(o.x, 1, o.z, 6, RED, 0.25);
      g.say('👾', o.x, 2.9, o.z, 1.7);
    }

    // Paddle
    if (s.lives > 0) {
      const p = paddle(s), c = on(s, 'small') || on(s, 'dizzy') ? RED : on(s, 'laser') ? CYAN : on(s, 'catch') ? PINK : gold ? GOLD : hex('#e8eefc');
      g.add(TUBE, s.x, 0.5, pz, 1.05, p - 1, 1.05, c, -0.75, 0, 0, Math.PI / 2);
      for (const d of [-1, 1]) {
        g.add(BALL, s.x + d * (p / 2 - 0.5), 0.5, pz, 1.2, 1.2, 1.2, gold ? GOLD : hex('#3d6bff'), 0.25);
        g.add(TUBE, s.x + d * p * 0.24, 0.5, pz, 1.15, 0.22, 1.15, DARK, 0, 0, 0, Math.PI / 2);
        if (on(s, 'laser')) g.add(CONE, s.x + d * p * 0.42, 1, pz - 0.4, 0.6, 1.3, 0.6, CYAN, 0.6, -Math.PI / 2);
      }
      g.glow(s.x, 1.2, pz, p * 0.45, c, 0.16);
    }
    if (on(s, 'floor')) {
      g.add(BOX, 0, 0.2, L / 2 + 0.1, W, 0.35, 0.25, CYAN, s.fx.floor! < 2 ? 0.5 + 0.5 * Math.sin(g.time * 20) : 0.9);
      for (let i = 0; i < 9; i++) g.glow(-W / 2 + ((i + 0.5) * W) / 9, 0.2, L / 2, 2.5, CYAN, 0.3);
    }
    for (const b of s.balls) {
      const c = on(s, 'fire') ? FIRE : gold ? GOLD : on(s, 'slow') ? GREEN : CYAN;
      b.tail.forEach(([x, z], i) => g.glow(x, 0.5, z, (on(s, 'fire') ? 1.7 : 0.9) * (1 - i / 12), c, 0.42 * (1 - i / 12)));
      g.add(BALL, b.x, 0.5, b.z, 0.95, 0.95, 0.95, on(s, 'fire') ? FIRE : gold ? GOLD : WHITE, on(s, 'fire') ? 0.8 : -0.7);
      g.glow(b.x, 0.5, b.z, 1.5, c, 0.5);
      if (on(s, 'fire') && playing) sparks.current.burst(b.x, 0.5, b.z, 1, 3, 0.4, FIRE, 0.4);
    }
    for (const b of s.bolts) {
      g.add(BOX, b.x, 0.6, b.z, 0.16, 0.16, 1.5, CYAN, 1);
      g.glow(b.x, 0.6, b.z, 0.9, CYAN, 0.6);
    }
    for (const f of s.falling) drawGift(g, f);
    if (s.end) {
      drawPortal(g, 0.5, 0, W * 0.96, L * 0.96, true);
      g.say(ar ? `المرحلة ${s.level + 1}` : `Stage ${s.level + 1}`, 0, 1, 0, wide ? 3.2 : 2.2, '#fff');
    }
    // The table wears the colour of its world. It comes last, so what lies on it is not painted twice
    g.add(BOX, 0, -0.55, 0, W + 1.8, 1, L + 1, dim(look.fog, 0.1, [0.07, 0.1, 0.2]));
    sparks.current.draw(g, dt, 14);
    if (s.flash) g.glow(0, 2, 0, W * 0.8, GOLD, s.flash * 0.55);
    g.end(0.13);

    s.words = s.words.filter((x) => (x.t += dt) < 1.3);
    for (const x of s.words) g.say(x.text, x.x, 1.5, x.z - x.t * 1.6, x.size * Math.min(1, 0.4 + x.t * 6), x.color, 2.6 - x.t * 2);
    const [x0] = g.project(0, 0.5, pz), [x1] = g.project(1, 0.5, pz);
    aim.current = [x0, x1 - x0];
    const low = s.balls.reduce((a, b) => (b.z > a.z ? b : a), s.balls[0]);
    if (sandbox.play && low) sandbox.play.eye = [x0 + (x1 - x0) * (low.x + Math.sin(s.t * 1.7) * W * 0.045), 0.8];

    const fx = GIFTS.filter((x) => x.time && on(s, x.id as Fx)).map((x) => `${x.good ? '+' : '-'}${x.sign} ${Math.ceil(s.fx[x.id as Fx]!)}`).join('|');
    const next = { score: s.score, lives: s.lives, coins: s.coins, level: s.level, wall: wallsOf(s.level) > 1 ? `${s.wall}/${wallsOf(s.level)}` : '', boss: s.boss ? Math.max(1, Math.round((s.boss.hp / s.boss.max) * 100)) : 0, fx };
    setHud((h) => ((Object.keys(next) as (keyof typeof next)[]).every((x) => h[x] === next[x]) ? h : next));
  });

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
      const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      if (k === 'ArrowLeft' || k === 'ArrowRight' || (k === ' ' && phaseRef.current === 'play')) e.preventDefault();
      keys.current.add(k);
      if (k === ' ' && phaseRef.current === 'play') launch(run.current);
      if (k === 'p') setPhase((p) => (p === 'play' ? 'pause' : p === 'pause' ? 'play' : p));
    };
    const up = (e: KeyboardEvent) => keys.current.delete(e.key.length === 1 ? e.key.toLowerCase() : e.key);
    const hide = () => {
      keys.current.clear();
      if (document.hidden) setPhase((p) => (p === 'play' ? 'pause' : p));
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    document.addEventListener('visibilitychange', hide);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      document.removeEventListener('visibilitychange', hide);
    };
  }, []);

  const steer = (e: React.PointerEvent) => {
    if (phase !== 'play') return;
    const box = e.currentTarget.getBoundingClientRect(), s = run.current;
    const x = ((e.clientX - box.left) / box.width - aim.current[0]) / aim.current[1];
    s.tx = on(s, 'dizzy') ? -x : x;
  };
  const world = worldOf(level);

  return (
    <div className="pp-fill select-none" dir={ar ? 'rtl' : 'ltr'}>
      <div
        className={`relative w-full h-full overflow-hidden touch-none bg-black ${phase === 'play' ? 'cursor-none' : ''}`}
        onPointerMove={steer}
        onPointerDown={(e) => {
          if (phase !== 'play') return;
          (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
          steer(e);
          if (run.current.t > 0.5) launch(run.current);
        }}
      >
        <canvas ref={ref} className={`absolute inset-0 w-full h-full block ${phase === 'over' ? 'pp-gray' : ''}`} />
        <canvas ref={pen} className="absolute inset-0 w-full h-full block pointer-events-none" />
        {!ok && <p className="absolute inset-0 flex items-center justify-center p-8 text-center text-white">{ar ? 'هالمتصفح ما بيدعم الرسم الثلاثي الأبعاد. جرب Chrome.' : 'This browser cannot draw 3D. Try Chrome.'}</p>}

        {phase !== 'ready' && (
          <div className="absolute inset-x-0 top-0 p-3 flex items-start gap-3 text-white pointer-events-none" dir="ltr" style={{ textShadow: '0 1px 4px #000c' }}>
            <button type="button" className="w-11 h-11 rounded-2xl flex items-center justify-center bg-black/45 border border-white/20 pointer-events-auto cursor-pointer shrink-0" aria-label={ar ? 'وقفة' : 'Pause'} onPointerDown={(e) => e.stopPropagation()} onClick={() => setPhase((p) => (p === 'play' ? 'pause' : p))}>
              <Pause className="w-5 h-5" />
            </button>
            <div>
              <div className="text-2xl sm:text-3xl font-extrabold font-num leading-none" data-score>{hud.score}</div>
              <div className="flex items-center gap-1 mt-1.5 font-num font-bold text-sm">
                {Array.from({ length: Math.max(0, hud.lives) }, (_, i) => <Heart key={i} className="w-4 h-4 fill-current text-rose-400" />)}
                <Coins className="w-4 h-4 text-amber-300 ml-2" />{hud.coins}
                <span className="ml-2 opacity-80">{ar ? 'مرحلة' : 'Level'} {hud.level}{hud.wall && <> · 🧱 {hud.wall}</>}</span>
              </div>
            </div>
            {hud.boss > 0 && <div className="flex-1 mt-2 h-3 rounded-full bg-black/50 overflow-hidden border border-white/25"><div className="h-full bg-red-500" style={{ width: `${hud.boss}%` }} /></div>}
            <div className="absolute top-20 left-3 flex flex-col gap-1.5">
              {hud.fx.split('|').filter(Boolean).map((x) => <span key={x.split(' ')[0]} className={`px-2.5 py-0.5 rounded-full text-sm font-bold font-num ${x[0] === '+' ? 'bg-emerald-600/80' : 'bg-red-600/85'}`}>{x.slice(1)}</span>)}
            </div>
          </div>
        )}

        <StageBanner n={banner} title={ar ? `المرحلة ${level}` : `Stage ${level}`} sub={ar ? world.ar : world.en} />
        {(phase === 'ready' || phase === 'pause' || phase === 'over') && ok && (
          <div className="absolute inset-0 flex flex-col items-center justify-end gap-3 p-5 sm:pb-10 text-white text-center cursor-default" style={{ background: 'linear-gradient(transparent 15%, #000d 75%)' }} onPointerDown={(e) => e.stopPropagation()}>
            <h3 className="text-3xl sm:text-5xl font-extrabold">{phase === 'over' ? (ar ? 'خلصت الأرواح!' : 'Out of lives!') : ar ? 'محطم الطوب' : 'Breakout'}</h3>
            {phase === 'over' && <div className="font-num text-2xl font-bold">{hud.score}<span className="opacity-60 text-sm"> · {ar ? 'أحسن' : 'best'} {save.best}</span></div>}
            {phase !== 'pause' && (
              <>
                <LevelPicker level={level} reached={save.reached} last={BREAK_LAST} onPick={(n) => { run.current = fresh(n); setLevel(n); }} label={ar ? world.ar : world.en} />
                {phase === 'ready' && <p className="text-sm opacity-90 max-w-md">{ar ? 'الأخضر والذهبي بيربّحك، والأسود أبو الأشواك بيخسّرك فابعد عنه.' : 'Green and gold gifts help you. Stay away from the black ones with spikes.'}</p>}
              </>
            )}
            <button type="button" data-start className="arcade-btn-primary px-10 py-3.5 rounded-2xl text-base font-extrabold flex items-center gap-2 cursor-pointer" onClick={() => (phase === 'pause' ? setPhase('play') : start())}>
              {phase === 'over' ? <RotateCcw className="w-5 h-5" /> : <Play className="w-5 h-5" />}
              {phase === 'pause' ? (ar ? 'كمّل' : 'Resume') : phase === 'over' ? (ar ? 'مرة ثانية' : 'Try again') : ar ? 'يلا نلعب' : 'Play'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
