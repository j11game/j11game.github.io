import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Bomb, Pause, Play, RotateCcw, Shield, Zap } from 'lucide-react';
import { Language } from '../types/arcade';
import { soundFx } from '../utils/audio';
import { loadGameState, recordGameStats, saveGameState } from '../utils/storage';
import { VictoryOverlay } from '../components/VictoryOverlay';
import { BALL, BOX, CONE, TUBE, Sparks, hex, seeded, type Stage, type Vec3 } from '../engine/stage';
import { WORLDS, type World } from '../engine/worlds';
import { LevelPicker, useStage } from '../engine/useStage';

const LAST = 300;
/** Half the width of the sky you can fly in: a computer screen gets a much wider one. */
let half = 11;
const TAU = Math.PI * 2;

// dart, wasp, cruiser, mine, ace
const FOES = [
  { hp: 1, r: 1.7, pts: 20, fire: 0.25, color: hex('#e2504a') },
  { hp: 2, r: 1.8, pts: 40, fire: 0.4, color: hex('#f2a03a') },
  { hp: 6, r: 2.7, pts: 90, fire: 0.75, color: hex('#8c6cf0') },
  { hp: 3, r: 1.6, pts: 30, fire: 0, color: hex('#5a6478') },
  { hp: 5, r: 1.9, pts: 120, fire: 0.9, color: hex('#29c2a0') },
];
const CYAN = hex('#6fe3ff'), GOLD = hex('#ffd35a'), RED = hex('#ff5a45'), WHITE = hex('#f4f8ff'), STEEL = hex('#aab8cc'), DARK = hex('#26303f');
const DROPS = [CYAN, hex('#59e08a'), hex('#ff7ad0'), GOLD, hex('#b69bff')]; // weapon, shield, bomb, coin, helpers
const COINS = 25;

interface Wave { kind: number; path: number; n: number; gap: number; dir: number; x: number; wait: number }
interface Mission { world: World; seed: number; waves: Wave[]; boss: boolean }

/** A whole mission grows from its number. */
function buildMission(n: number): Mission {
  const r = seeded(n * 31 + 7), waves: Wave[] = [];
  const kinds = n < 3 ? 1 : n < 7 ? 2 : n < 13 ? 3 : n < 24 ? 4 : 5;
  const count = 5 + Math.min(8, Math.floor(n / 14)) + Math.floor(r() * 2);
  for (let i = 0; i < count; i++) {
    const kind = Math.min(kinds - 1, Math.floor(r() * kinds + (r() < 0.25 ? 1 : 0)));
    const big = kind === 2 || kind === 4;
    waves.push({
      kind,
      path: kind === 3 ? 0 : big ? 3 : Math.floor(r() * (n < 5 ? 3 : 5)),
      n: big ? 1 + Math.floor(r() * (1 + Math.min(2.9, n / 40))) : 4 + Math.floor(r() * (2 + Math.min(4, n / 25))),
      gap: 0.22 + r() * 0.2,
      dir: r() < 0.5 ? -1 : 1,
      x: (r() * 2 - 1) * 5,
      wait: Math.max(1.6, 3.4 - n * 0.008) + (big ? 1 : 0),
    });
  }
  return { world: WORLDS[Math.floor((n - 1) / 10) % WORLDS.length], seed: r() * 900, waves, boss: n % 10 === 0 };
}

interface Foe { k: number; path: number; slot: number; t: number; x: number; z: number; x0: number; dir: number; hp: number; max: number; cool: number; hit: number; roll: number }
interface Shot { x: number; z: number; vx: number; vz: number; bad: boolean; big?: boolean }
interface Drop { x: number; z: number; k: number; t: number }
type Phase = 'ready' | 'play' | 'pause' | 'won' | 'over';

const newRun = (level: number, keep?: { score: number; shield: number; weapon: number; bombs: number }) => ({
  // Later missions start better equipped, so a retry is never hopeless
  level, m: buildMission(level), t: 0, run: 0, wave: 0, next: 1.2, boss: 0,
  gold: 0, fever: 0, help: 0, words: [] as { text: string; x: number; z: number; t: number; c: string }[],
  x: 0, z: 0, tx: 0, tz: 0, roll: 0, safe: 1.5, cool: 0, shake: 0, flash: 0, end: 0,
  foes: [] as Foe[], shots: [] as Shot[], drops: [] as Drop[],
  score: keep?.score ?? 0, shield: Math.max(keep?.shield || 0, 3 + Math.floor(level / 100)), weapon: Math.max(keep?.weapon || 0, 1 + Math.min(3, Math.floor(level / 45))), bombs: Math.max(keep?.bombs || 0, 2 + Math.floor(level / 120)),
});
type Run = ReturnType<typeof newRun>;

/** Aircraft are put together from the engine's boxes and cones. Nose towards -z. */
function drawJet(g: Stage, main: Vec3, trim: Vec3, flame: number) {
  g.add(BOX, 0, 0, 0.1, 0.62, 0.5, 2.6, main);
  g.add(CONE, 0, 0, -1.85, 0.6, 1.4, 0.5, main, 0, -Math.PI / 2);
  g.add(BALL, 0, 0.3, -0.55, 0.42, 0.42, 1.1, DARK);
  for (const s of [-1, 1]) {
    g.add(BOX, s * 1.05, -0.06, 0.45, 1.7, 0.1, 1.05, trim, 0, 0, s * -0.42);
    g.add(BOX, s * 1.75, -0.02, 0.6, 0.12, 0.2, 1.3, main);
    g.add(BOX, s * 0.45, 0.42, 1.15, 0.09, 0.75, 0.6, trim, 0, 0.35, 0, s * -0.35);
    g.add(TUBE, s * 0.26, -0.04, 1.35, 0.36, 0.5, 0.36, DARK, 0, Math.PI / 2);
    g.add(CONE, s * 0.26, -0.04, 1.75 + flame * 0.3, 0.24, 0.5 + flame * 0.7, 0.24, GOLD, 1, Math.PI / 2);
  }
}

function drawFoe(g: Stage, f: Foe, now: number) {
  const { color } = FOES[f.k], c: Vec3 = f.hit > 0 ? WHITE : color, hot = f.hit > 0 ? 0.8 : 0;
  g.glow(f.x, 0, f.z, 3, color, 0.28);
  g.body(f.x, 0, f.z, 0, Math.PI, f.roll, 1.4, () => {
    if (f.k === 3) {
      g.add(BALL, 0, 0, 0, 1.6, 1.6, 1.6, c, hot, now, now * 0.7);
      for (let i = 0; i < 6; i++) {
        const a = now + (i * TAU) / 6;
        g.add(BOX, Math.cos(a) * 1.05, 0, Math.sin(a) * 1.05, 0.5, 0.18, 0.18, RED, 0.4, 0, -a);
      }
      return;
    }
    if (f.k === 2) {
      g.add(BOX, 0, 0, 0, 1.5, 0.8, 3.2, c, hot);
      g.add(BOX, 0, 0.55, 0.3, 0.7, 0.5, 1.1, DARK);
      for (const s of [-1, 1]) {
        g.add(BOX, s * 1.5, -0.1, 0.4, 1.9, 0.2, 1.5, c, hot, 0, s * -0.3);
        g.add(TUBE, s * 1.9, -0.1, -0.2, 0.5, 1.9, 0.5, DARK, 0, Math.PI / 2);
      }
    } else {
      drawJet(g, c, f.k === 4 ? DARK : c, 0.3);
      if (f.k === 1) g.add(BOX, 0, 0.1, -0.2, 3, 0.09, 0.4, GOLD, hot);
    }
  });
}

function drawBoss(g: Stage, f: Foe, w: World, now: number) {
  const c: Vec3 = f.hit > 0 ? WHITE : w.land.high, hot = f.hit > 0 ? 0.6 : 0;
  g.body(f.x, 0, f.z, 0, Math.PI, f.roll * 0.5, 1.5, () => {
    g.add(BOX, 0, 0, 0, 3, 1.3, 5.4, STEEL, hot);
    g.add(CONE, 0, 0, -3.8, 2.6, 2.4, 1.2, STEEL, hot, -Math.PI / 2);
    g.add(BALL, 0, 0.8, -0.8, 1.6, 1.2, 2.2, RED, 0.35 + 0.25 * Math.sin(now * 6));
    for (const s of [-1, 1]) {
      g.add(BOX, s * 3, -0.1, 0.6, 3.6, 0.35, 2.8, c, hot, 0, s * -0.28);
      g.add(TUBE, s * 3.3, -0.3, -0.3, 0.9, 3.4, 0.9, DARK, 0, Math.PI / 2);
      g.add(BOX, s * 1.1, 1.1, 2, 0.2, 1.7, 1.4, c, hot, 0.3, 0, s * -0.3);
      g.add(TUBE, s * 0.8, 0, 2.9, 0.9, 0.6, 0.9, GOLD, 0.9, Math.PI / 2);
    }
  });
}

interface Save { v: 3; reached: number; best: number }

export const PlaneShooterGame: React.FC<{ lang: Language }> = ({ lang }) => {
  const ar = lang === 'ar';
  const [save, setSave] = useState<Save>(() => {
    const s = loadGameState<Save>('plane_shooter');
    return s?.v === 3 ? s : { v: 3, reached: 1, best: 0 };
  });
  const [level, setLevel] = useState(save.reached);
  const [phase, setPhase] = useState<Phase>('ready');
  const [hud, setHud] = useState({ score: 0, shield: 3, weapon: 1, bombs: 2, gold: 0, boss: 0 });
  const run = useRef<Run>(newRun(level));
  const phaseRef = useRef<Phase>('ready');
  phaseRef.current = phase;
  const sparks = useRef(new Sparks());
  const keys = useRef(new Set<string>());
  const drag = useRef<{ x: number; y: number } | null>(null);
  const mouse = useRef<[number, number] | null>(null);

  useEffect(() => saveGameState('plane_shooter', save), [save]);

  const start = useCallback((n: number, keep?: Run) => {
    run.current = newRun(n, keep);
    setLevel(n);
    setPhase('play');
    soundFx.playMatch();
  }, []);

  const pick = (n: number) => {
    run.current = newRun(n);
    setLevel(n);
  };

  const bomb = useCallback(() => {
    const s = run.current;
    if (phaseRef.current !== 'play' || s.bombs <= 0) return;
    s.bombs--;
    s.flash = 1;
    s.shake = 1.4;
    s.shots = s.shots.filter((b) => !b.bad);
    for (const f of s.foes) if (f.t > 0) hurt(s, f, 12);
    soundFx.playExplosion();
  }, []);

  function hurt(s: Run, f: Foe, by: number) {
    f.hp -= by;
    f.hit = 0.09;
    if (f.hp > 0) return;
    const boss = f.k === 9;
    s.score += (boss ? 500 + s.level * 10 : FOES[f.k].pts) * (s.fever > 0 ? 2 : 1);
    for (let i = 0; i < (boss ? 14 : f.k === 2 || f.k === 4 ? 3 : 1); i++) s.drops.push({ x: f.x + (i ? (Math.random() - 0.5) * (boss ? 14 : 4) : 0), z: f.z + (i ? (Math.random() - 0.5) * 6 : 0), k: 3, t: i });
    sparks.current.burst(f.x, 0, f.z, boss ? 150 : 22, boss ? 22 : 11, boss ? 1 : 0.55, boss ? GOLD : FOES[f.k].color, boss ? 1.6 : 0.8);
    s.shake = Math.max(s.shake, boss ? 2.5 : 0.35);
    soundFx.playExplosion();
    // Always the same reward pace, never pure luck: every seventh kill drops something.
    if (boss || Math.floor(s.score / 260) !== Math.floor((s.score - (FOES[f.k]?.pts || 0)) / 260)) {
      const k = s.shield < 3 ? 1 : s.weapon < 4 ? 0 : [1, 2, 4][Math.floor(Math.random() * 3)];
      s.drops.push({ x: Math.max(2 - half, Math.min(half - 2, f.x)), z: f.z, k, t: 0 });
    }
  }

  function damage(s: Run) {
    if (s.safe > 0 || s.end) return;
    s.shield--;
    s.safe = 1.6;
    s.shake = 1.2;
    s.weapon = Math.max(1, s.weapon - 1);
    sparks.current.burst(s.x, 0, s.z, 24, 12, 0.5, RED);
    soundFx.playExplosion();
    if (s.shield <= 0) {
      s.end = -1.3;
      sparks.current.burst(s.x, 0, s.z, 120, 18, 0.9, GOLD, 1.5);
    }
  }

  function step(s: Run, dt: number) {
    const hard = 1 + s.level / 260, k = keys.current;
    s.t += dt;
    s.safe -= dt;
    s.fever -= dt;
    s.help -= dt;
    // Steering
    const kx = (k.has('ArrowRight') || k.has('d') ? 1 : 0) - (k.has('ArrowLeft') || k.has('a') ? 1 : 0);
    const kz = (k.has('ArrowDown') || k.has('s') ? 1 : 0) - (k.has('ArrowUp') || k.has('w') ? 1 : 0);
    s.tx = Math.max(-half, Math.min(half, s.tx + kx * 24 * dt));
    s.tz = Math.max(-15, Math.min(3.5, s.tz + kz * 20 * dt));
    const ease = 1 - Math.exp(-14 * dt), ox = s.x;
    s.x += (s.tx - s.x) * ease;
    s.z += (s.tz - s.z) * ease;
    s.roll += (Math.max(-0.95, Math.min(0.95, (ox - s.x) / Math.max(dt, 0.001) / 26)) - s.roll) * (1 - Math.exp(-9 * dt));

    // Guns
    s.cool -= dt;
    if (s.cool <= 0 && !s.end) {
      s.cool = 0.15;
      const up = (x: number, vx = 0) => s.shots.push({ x: s.x + x, z: s.z - 2, vx, vz: -68, bad: false });
      if (s.help > 0) [-3.2, 3.2].forEach((x) => up(x));
      if (s.fever > 0) [-2, 2].forEach((x) => up(x, x * 2));
      if (s.weapon !== 2) up(0);
      if (s.weapon >= 2) [-0.8, 0.8].forEach((x) => up(x));
      if (s.weapon >= 4) [-1, 1].forEach((d) => up(d * 1.2, d * 9));
      if (Math.round(s.t / 0.15) % 2 === 0) soundFx.playBeep(880, 0.02, 'square');
    }

    // Waves, then the boss, then home
    s.next -= dt;
    if (s.wave < s.m.waves.length) {
      if (s.next <= 0 || (!s.foes.length && s.next > 0.7 && s.wave > 0 && (s.next = 0.7))) {
        if (s.next <= 0) {
          const w = s.m.waves[s.wave++], f = FOES[w.kind];
          for (let i = 0; i < w.n; i++) {
            const hp = Math.round(f.hp * (0.8 + hard * 0.4));
            s.foes.push({ k: w.kind, path: w.path, slot: i - (w.n - 1) / 2, t: -(w.path === 0 ? Math.abs(i - (w.n - 1) / 2) * 0.16 : i * w.gap), x: 99, z: -99, x0: w.x, dir: w.dir, hp, max: hp, cool: 0.8 + Math.random() * 2, hit: 0, roll: 0 });
          }
          s.next = w.wait + w.n * 0.15;
        }
      }
    } else if (!s.foes.length && !s.end) {
      if (s.m.boss && !s.boss) {
        const hp = 70 + s.level * 1.6;
        s.boss = 1;
        s.foes.push({ k: 9, path: 9, slot: 0, t: 0, x: 0, z: -90, x0: 0, dir: 1, hp, max: hp, cool: 2, hit: 0, roll: 0 });
        soundFx.playCheck();
      } else s.end = 1.6;
    }

    for (const f of s.foes) {
      f.t += dt;
      f.hit -= dt;
      if (f.t < 0) continue;
      // Paths are written for a sky 11 wide and stretched to the real one
      const wide = half / 11, px = f.x, t = f.t, v = (19 + s.level * 0.03) * (f.k === 3 ? 0.65 : 1);
      if (f.k === 9) {
        f.z = -30 - 60 * Math.exp(-t * 1.1);
        f.x = Math.sin(t * 0.7) * 7 * wide;
      } else if (f.path === 0) {
        f.x = f.x0 * wide + f.slot * 2.9 * Math.sqrt(wide);
        f.z = -78 + t * v;
      } else if (f.path === 1) {
        f.x = Math.sin(t * 1.5) * 8.5 * f.dir * wide;
        f.z = -78 + t * v;
      } else if (f.path === 2) {
        f.x = f.dir * (18 - t * 9) * wide;
        f.z = -48 + Math.sin(t * 0.9) * 30;
      } else if (f.path === 3) {
        f.z = t < 8 ? -26 - 52 * Math.exp(-t * 1.5) - Math.abs(f.slot) * 3 : -26 + (t - 8) * (t - 8) * 9;
        f.x = Math.sin(t * 0.9 + f.slot * 2) * 8 * wide;
      } else {
        // The diver picks where you are and commits
        if (t < 1.6) f.x0 += (s.x + f.slot * 1.6 - f.x0) * Math.min(1, dt * 2);
        f.x = f.x0;
        f.z = -78 + t * v * 1.25;
      }
      if (px < 90) f.roll += (Math.max(-0.8, Math.min(0.8, (px - f.x) / Math.max(dt, 0.001) / 16)) - f.roll) * Math.min(1, dt * 8);
      // Fire
      f.cool -= dt;
      if (f.cool <= 0 && f.z > -62 && f.z < s.z - 9 && !s.end) {
        const aim = (d: number, speed: number, big = false) => {
          const a = Math.atan2(s.x - f.x, s.z - f.z) + d;
          s.shots.push({ x: f.x, z: f.z + 1.5, vx: Math.sin(a) * speed, vz: Math.cos(a) * speed, bad: true, big });
        };
        const speed = 17 + Math.min(12, s.level * 0.06);
        if (f.k === 9) {
          const mode = Math.floor(t / 5) % 3, rage = f.hp < f.max / 2 ? 0.7 : 1;
          if (mode === 0) for (let i = -2; i <= 2; i++) aim(i * 0.2, speed);
          else if (mode === 1) aim(0, speed * 1.4, true);
          else for (const d of [0, Math.PI]) {
            const a = Math.sin(t * 2.2) * 0.9 + (d ? 0.35 : -0.35);
            s.shots.push({ x: f.x, z: f.z + 3, vx: Math.sin(a) * speed, vz: Math.cos(a) * speed, bad: true });
          }
          f.cool = (mode === 0 ? 1.15 : mode === 1 ? 0.55 : 0.2) * rage;
        } else if (FOES[f.k].fire) {
          if (f.k === 2) [-0.22, 0, 0.22].forEach((d) => aim(d, speed * 0.9));
          else aim(0, speed);
          f.cool = (1.6 + Math.random() * 2) / FOES[f.k].fire / hard * (0.55 + 0.9 / s.level);
        } else f.cool = 9;
      }
      const r = f.k === 9 ? 5 : FOES[f.k].r;
      if (Math.hypot(f.x - s.x, f.z - s.z) < r * 0.8 + 0.6) {
        damage(s);
        if (f.k !== 9) hurt(s, f, 99);
      }
    }
    for (const b of s.shots) {
      b.x += b.vx * dt;
      b.z += b.vz * dt;
      if (b.bad) {
        if (Math.hypot(b.x - s.x, b.z - s.z) < (b.big ? 1.1 : 0.72)) {
          b.z = 99;
          damage(s);
        }
      } else for (const f of s.foes) {
        const r = f.k === 9 ? 4.2 : FOES[f.k]?.r;
        if (f.hp > 0 && Math.abs(b.x - f.x) < r && Math.abs(b.z - f.z) < r + 0.8) {
          b.z = -999;
          sparks.current.burst(b.x, 0, f.z + r * 0.5, 2, 7, 0.22, CYAN, 0.3);
          hurt(s, f, 1);
          break;
        }
      }
    }
    for (const d of s.drops) {
      d.t += dt;
      d.z += 11 * dt;
      const far = Math.hypot(d.x - s.x, d.z - s.z);
      // Good things come to you when you are near
      if (far < 7) {
        d.x += ((s.x - d.x) / far) * dt * 26;
        d.z += ((s.z - d.z) / far) * dt * 26;
      }
      if (far < 2.4 && d.k === 3) {
        s.score += 10;
        d.z = 99;
        soundFx.playBeep(1180 + (s.gold % 8) * 70, 0.05, 'triangle');
        if (s.fever <= 0 && ++s.gold >= COINS) {
          s.gold = 0;
          s.fever = 8;
          s.words.push({ text: ar ? 'حمّى الذهب ×2' : 'GOLD RUSH ×2', x: 0, z: -14, t: 0, c: '#ffd35a' });
          soundFx.tune([523, 659, 784, 1047, 1319], 0.07, 'bell', 0.18);
        }
      } else if (far < 2.4) {
        if (d.k === 4) s.help = 14;
        s.words.push({ text: (ar ? ['سلاح أقوى', 'درع', 'قنبلة', '', 'مساعدين!'] : ['Better gun', 'Shield', 'Bomb', '', 'Wingmen!'])[d.k], x: d.x, z: d.z - 3, t: 0, c: '#ffffff' });
        if (d.k === 0) s.weapon = Math.min(4, s.weapon + 1);
        if (d.k === 1) s.shield = Math.min(6, s.shield + 1);
        if (d.k === 2) s.bombs = Math.min(5, s.bombs + 1);
        s.score += 25;
        sparks.current.burst(d.x, 0, d.z, 14, 8, 0.35, DROPS[d.k]);
        d.z = 99;
        soundFx.playMatch();
      }
    }
    s.foes = s.foes.filter((f) => f.hp > 0 && f.z < 14 && Math.abs(f.x) < 100 && !(f.path === 2 && f.t > 5));
    s.shots = s.shots.filter((b) => b.z > -85 && b.z < 14 && Math.abs(b.x) < 30 + half);
    s.drops = s.drops.filter((d) => d.z < 12);

    if (s.end < 0) {
      s.end += dt;
      if (s.end >= 0) {
        setPhase('over');
        soundFx.playGameOver();
        recordGameStats('plane_shooter', s.score, false);
        setSave((p) => ({ ...p, best: Math.max(p.best, s.score) }));
      }
    } else if (s.end > 0) {
      s.end -= dt;
      if (s.end <= 0) {
        s.score += 100 + s.shield * 50;
        setPhase('won');
        recordGameStats('plane_shooter', s.score, true);
        setSave((p) => ({ ...p, reached: Math.min(LAST, Math.max(p.reached, s.level + 1)), best: Math.max(p.best, s.score) }));
      }
    }
  }

  if (import.meta.env.VITE_TEST) (window as any).__hawk = { run, step, newRun, setPhase, setLevel };

  const { ref, pen, ok } = useStage((g, dt) => {
    const s = run.current, w = s.m.world, playing = phaseRef.current === 'play';
    half = Math.max(11, Math.min(21, 9 * g.aspect));
    if (playing && mouse.current) {
      const [x, z] = g.aim(...mouse.current);
      s.tx = Math.max(-half, Math.min(half, x));
      s.tz = Math.max(-15, Math.min(3.5, z));
    }
    if (playing) step(s, dt);
    if (phaseRef.current !== 'pause') s.run += dt * (phaseRef.current === 'won' ? 60 : 30);
    s.shake *= Math.exp(-5 * dt);
    s.flash = Math.max(0, s.flash - dt * 2.5);
    const idle = phaseRef.current === 'ready', q = () => (Math.random() - 0.5) * s.shake * 0.5;
    const a = g.time * 0.35;
    g.begin(
      idle ? [Math.sin(a) * 9, 3.4, Math.cos(a) * 9 + 1] : [s.x * 0.55 + q(), 15 + q(), 15],
      idle ? [0, 0, 0] : [s.x * 0.45, -3, -17],
      1.0, w.look, idle ? 0 : s.roll * -0.09
    );
    g.land({ ...w.land, seed: s.m.seed }, s.run, 78);

    // Things standing in the valley, repeated for ever by the same formula
    const [mesh, wide, high, color, glow] = w.prop, base = w.land.y + Math.max(0, w.land.shape[2]) * w.land.shape[0];
    const row = Math.floor(s.run / 9);
    for (let i = 0; i < 15; i++) {
      const r = seeded((row + i) * 13 + s.level), z = 22 - i * 9 + (s.run % 9) - 9 + 0;
      for (const side of [-1, 1]) {
        if (r() < 0.3) continue;
        const x = side * (w.prop[2] > 12 ? 13 + r() * 26 : 6 + r() * 14), h = high * (0.45 + r()), b = wide * (0.6 + r() * 0.7);
        g.add(mesh, x, base + h / 2 - 0.4, z, b, h, b, color, 0, 0, r() * 3);
        if (glow) g.add(BOX, x, base + h * (0.35 + r() * 0.5), z, b * 1.03, 0.5, b * 1.03, r() < 0.5 ? GOLD : CYAN, glow + 0.5);
      }
    }
    for (let i = 0; i < 12; i++) {
      const z = 14 - ((i * 11 + 200 - ((s.run * 1.2) % 132)) % 132);
      g.glow(((i * 37) % 60) - 30, -8 - (i % 3) * 2, z, 5 + (i % 4) * 2, w.look.fog, 0.13);
    }

    if (phaseRef.current !== 'over' && s.end >= 0) {
      const blink = s.safe > 0 && playing && Math.sin(s.t * 40) > 0.2, fly = phaseRef.current === 'won' ? -(s.run % 400) * 0.02 : 0;
      if (!blink) g.body(s.x, Math.sin(g.time * 2) * 0.12, s.z + fly, 0, 0, s.roll, 1, () => drawJet(g, WHITE, hex('#3d8bff'), 0.6 + Math.random() * 0.5));
      for (const e of [-0.26, 0.26]) g.glow(s.x + e, 0, s.z + 2 + fly, 0.9, GOLD, 0.8);
      if (s.shield > 3) g.glow(s.x, 0, s.z, 3, CYAN, 0.16);
      if (s.fever > 0) g.glow(s.x, 0, s.z, 3.4 + Math.sin(g.time * 12) * 0.4, GOLD, 0.45);
      if (s.help > 0) for (const e of [-3.2, 3.2]) {
        g.body(s.x + e, Math.sin(g.time * 3 + e) * 0.2, s.z + 1.4, 0, 0, s.roll, 0.5, () => drawJet(g, DROPS[4], WHITE, 0.6));
        g.glow(s.x + e, 0, s.z + 2.4, 0.6, DROPS[4], 0.8);
      }
    }
    for (const f of s.foes) if (f.t > 0) f.k === 9 ? drawBoss(g, f, w, g.time) : drawFoe(g, f, g.time);
    for (const b of s.shots) {
      if (b.bad) {
        const r = b.big ? 0.95 : 0.6;
        g.add(BALL, b.x, 0, b.z, r, r, r, RED, 1);
        g.glow(b.x, 0, b.z, r * 2.4, RED, 0.9);
      } else {
        g.add(BOX, b.x, 0, b.z, 0.16, 0.16, 1.7, CYAN, 1, 0, Math.atan2(b.vx, b.vz));
        g.glow(b.x, 0, b.z, 0.8, CYAN, 0.55);
      }
    }
    for (const d of s.drops) {
      if (d.k === 3) {
        g.add(TUBE, d.x, 0, d.z, 1.15, 0.22, 1.15, GOLD, -1, Math.PI / 2, d.t * 5);
        g.glow(d.x, 0, d.z, 1.1, GOLD, 0.3);
        continue;
      }
      g.add(BOX, d.x, 0, d.z, 1.1, 1.1, 1.1, DROPS[d.k], 0.35, d.t * 2, d.t * 3);
      g.glow(d.x, 0, d.z, 2.4, DROPS[d.k], 0.5);
    }
    sparks.current.draw(g, dt, 4);
    if (s.flash) g.glow(s.x, 0, s.z - 14, 40 * (1.3 - s.flash), WHITE, s.flash);
    g.end(0.07);
    s.words = s.words.filter((o) => (o.t += dt) < 1.6);
    for (const o of s.words) g.say(o.text, o.x, 1 + o.t * 2, o.z, 1.7, o.c, 1.6 - o.t);

    const boss = s.foes.find((f) => f.k === 9);
    const next = { score: s.score, shield: s.shield, weapon: s.weapon, bombs: s.bombs, gold: s.fever > 0 ? 100 : Math.round((s.gold / COINS) * 100), boss: boss ? Math.max(1, Math.round((boss.hp / boss.max) * 100)) : 0 };
    setHud((h) => (h.score === next.score && h.shield === next.shield && h.weapon === next.weapon && h.bombs === next.bombs && h.gold === next.gold && h.boss === next.boss ? h : next));
  });

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
      const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      if (k.startsWith('Arrow') || k === ' ') e.preventDefault();
      if (e.repeat) return;
      keys.current.add(k);
      if (/^(Arrow|[wasd]$)/.test(k)) mouse.current = null;
      if (k === 'b' || k === ' ') bomb();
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
  }, [bomb]);

  useEffect(() => {
    soundFx.music(phase === 'play' ? 40 + Math.ceil(level / 10) : 0);
    return () => soundFx.music(0);
  }, [phase, level]);

  const world = buildMission(level).world;
  const btn = 'w-11 h-11 rounded-2xl flex items-center justify-center bg-black/45 text-white border border-white/20 backdrop-blur-sm cursor-pointer';

  return (
    <div className="pp-fill select-none" dir={ar ? 'rtl' : 'ltr'}>
      <div
        className={`relative w-full h-full overflow-hidden touch-none bg-black ${phase === 'play' ? 'cursor-none' : ''}`}
        onContextMenu={(e) => e.preventDefault()}
        onPointerDown={(e) => {
          if (e.pointerType === 'mouse') {
            if (e.button === 2) bomb();
            return;
          }
          mouse.current = null;
          drag.current = { x: e.clientX, y: e.clientY };
          (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
        }}
        onPointerMove={(e) => {
          const box = e.currentTarget.getBoundingClientRect();
          if (e.pointerType === 'mouse') mouse.current = [(e.clientX - box.left) / box.width, (e.clientY - box.top) / box.height];
          if (!drag.current || phase !== 'play') return;
          // The jet follows the finger's movement, so the finger never hides it
          const s = run.current, k = 26 / Math.min(box.width, 520);
          s.tx = Math.max(-half, Math.min(half, s.tx + (e.clientX - drag.current.x) * k * 1.15));
          s.tz = Math.max(-15, Math.min(3.5, s.tz + (e.clientY - drag.current.y) * k * 1.3));
          drag.current = { x: e.clientX, y: e.clientY };
        }}
        onPointerUp={() => (drag.current = null)}
        onPointerCancel={() => (drag.current = null)}
      >
        <canvas ref={ref} className={`absolute inset-0 w-full h-full block ${phase === 'over' ? 'pp-gray' : ''}`} />
        <canvas ref={pen} className="absolute inset-0 w-full h-full block pointer-events-none" />
        {!ok && <p className="absolute inset-0 flex items-center justify-center p-8 text-center text-white">{ar ? 'هالمتصفح ما بيدعم الرسم الثلاثي الأبعاد. جرب Chrome.' : 'This browser cannot draw 3D. Try Chrome.'}</p>}

        {phase !== 'ready' && (
          <div className="absolute inset-x-0 top-0 p-3 flex items-start gap-3 text-white pointer-events-none" dir="ltr" style={{ textShadow: '0 1px 4px #000a' }}>
            <button type="button" className={`${btn} pointer-events-auto shrink-0`} aria-label="Pause" onPointerDown={(e) => e.stopPropagation()} onClick={() => setPhase((p) => (p === 'play' ? 'pause' : p))}>
              <Pause className="w-5 h-5" />
            </button>
            <div>
              <div className="text-2xl font-extrabold font-num leading-none" data-score>{hud.score}</div>
              <div className="flex items-center gap-2 mt-1.5 text-sm font-bold font-num">
                <span className="flex items-center gap-1"><Shield className="w-4 h-4 text-emerald-300" />{hud.shield}</span>
                <span className="flex items-center gap-1"><Zap className="w-4 h-4 text-cyan-300" />{hud.weapon}</span>
              </div>
              <div className="mt-2 w-24 h-2 rounded-full bg-black/50 overflow-hidden border border-amber-200/40"><div className="h-full bg-amber-400" style={{ width: `${hud.gold}%` }} /></div>
            </div>
            {hud.boss > 0 && (
              <div className="flex-1 mx-4 mt-1.5 h-2.5 rounded-full bg-black/50 overflow-hidden border border-white/25">
                <div className="h-full bg-red-500" style={{ width: `${hud.boss}%` }} />
              </div>
            )}
          </div>
        )}
        {phase === 'play' && (
          <button type="button" className={`${btn} absolute bottom-4 right-4 w-16 h-16 !rounded-full`} disabled={!hud.bombs} style={{ opacity: hud.bombs ? 1 : 0.4 }} aria-label={ar ? 'قنبلة' : 'Bomb'}
            onPointerDown={(e) => { e.stopPropagation(); bomb(); }}>
            <Bomb className="w-6 h-6" /><b className="font-num text-sm">{hud.bombs}</b>
          </button>
        )}

        {(phase === 'ready' || phase === 'pause' || phase === 'over') && ok && (
          <div className="absolute inset-0 flex flex-col items-center justify-end gap-3 p-6 text-white text-center" style={{ background: 'linear-gradient(transparent 20%, #000c 75%)' }} onPointerDown={(e) => e.stopPropagation()}>
            <h3 className="text-3xl font-extrabold">{phase === 'over' ? (ar ? 'وقعت الطيارة!' : 'Shot down!') : ar ? 'الصقر الطائر' : 'Sky Hawk'}</h3>
            {phase === 'over' && <div className="font-num text-xl font-bold">{hud.score}<span className="opacity-60 text-sm"> · {ar ? 'أحسن' : 'best'} {save.best}</span></div>}
            {phase !== 'pause' && (
              <>
                <LevelPicker level={level} reached={save.reached} last={LAST} onPick={pick} label={ar ? world.ar : world.en} />
                {phase === 'ready' && <p className="text-sm opacity-85">{ar ? 'حرّك الماوس أو اسحب إصبعك، والرشاش بيشتغل لحاله. لمّ الذهب لتشتغل حمّى الذهب!' : 'Move the mouse or drag your finger. The guns fire by themselves. Collect gold for a gold rush!'}</p>}
              </>
            )}
            <button type="button" className="arcade-btn-primary px-10 py-3.5 rounded-2xl text-base font-extrabold flex items-center gap-2 cursor-pointer" onClick={() => (phase === 'pause' ? setPhase('play') : start(level))}>
              {phase === 'over' ? <RotateCcw className="w-5 h-5" /> : <Play className="w-5 h-5" />}
              {phase === 'pause' ? (ar ? 'كمّل' : 'Resume') : phase === 'over' ? (ar ? 'مرة ثانية' : 'Try again') : ar ? 'إقلاع' : 'Take off'}
            </button>
          </div>
        )}
      </div>

      {phase === 'won' && (
        <VictoryOverlay
          gameId="plane_shooter"
          headline={ar ? `خلصت المهمة ${level}!` : `MISSION ${level} DONE!`}
          score={hud.score}
          subline={level < LAST ? (ar ? `الجاية: ${buildMission(level + 1).world.ar}` : `Next: ${buildMission(level + 1).world.en}`) : '★★★'}
          onReplay={() => start(Math.min(LAST, level + 1), run.current)}
          replayLabel={ar ? 'المهمة الجاية' : 'Next mission'}
        />
      )}
    </div>
  );
};
