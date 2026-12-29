import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Pause, Plane, Play, RotateCcw, Users, Zap } from 'lucide-react';
import { Language } from '../types/arcade';
import { soundFx } from '../utils/audio';
import { loadGameState, recordGameStats, saveGameState, sandbox } from '../utils/storage';
import { SadFace } from '../components/Defeat';
import { BALL, BOX, CONE, TUBE, Sparks, hex, type Stage, type Vec3 } from '../engine/stage';
import { WORLDS, drawJet, drawPortal, drawValley, mixLook } from '../engine/worlds';
import { LevelPicker, StageBanner, useStage } from '../engine/useStage';
import { HALF, LAST, callPlane, hammer, mobSize, newRun, sawAt, spread, step, veterans, type Boss, type Item, type Run } from '../engine/army';

const BLUE = hex('#4a9bff'), NAVY = hex('#2c5cc0'), SKIN = hex('#f3c49b'), IRON = hex('#2a303c'), STEEL = hex('#aab8cc'), GOLD = hex('#ffc53d'), RED = hex('#e8413a'), WHITE = hex('#f4f8ff');
const WINE = hex('#7c1d2b'), GREY = hex('#9aa3b2'), CYAN = hex('#6fe3ff'), GREEN = hex('#3ddc84'), VIOLET = hex('#8f5bff'), FIRE = hex('#ff7a2a'), ROAD = hex('#7d8698'), ROAD2 = hex('#6b7486'), EDGE = hex('#e9edf5');
const GUN: Vec3[] = [CYAN, hex('#3aa8ff'), GREEN, FIRE, hex('#c98bff'), GOLD];
const FOES: { body: Vec3; hat: Vec3; big: number }[] = [
  { body: RED, hat: WINE, big: 1 },
  { body: hex('#6a4bb8'), hat: IRON, big: 1.28 },
  { body: hex('#f08a24'), hat: hex('#7a3d08'), big: 0.92 },
];
const DOORS: Vec3[] = [hex('#2f7bff'), hex('#9a4dff'), hex('#12a594')];
const PRIZE = ['⚡', '👥', '✈️', '💥'];

/** One soldier, facing -z. `at` moves his legs. */
function soldier(g: Stage, x: number, z: number, turn: number, at: number, size: number, body: Vec3, hat: Vec3, gun: Vec3, plain: boolean) {
  const swing = Math.sin(at), up = Math.abs(Math.cos(at)) * 0.1;
  g.body(x, up * size, z, 0, turn, 0, size, () => {
    for (const s of [-1, 1]) g.add(BOX, s * 0.15, 0.3, s * swing * 0.2, 0.2, 0.62, 0.24, hat, 0, s * swing * 0.7);
    g.add(BOX, 0, 0.9, 0, 0.56, 0.66, 0.36, body, 0.14);
    g.add(BALL, 0, 1.42, 0, 0.42, 0.44, 0.42, SKIN);
    g.add(BALL, 0, 1.52, 0.02, 0.5, 0.36, 0.5, hat, 0.1);
    g.add(BOX, 0.14, 0.98, -0.44, 0.12, 0.14, 0.86, gun, gun === GOLD ? -1 : 0);
    if (plain) return;
    g.add(BOX, 0, 0.98, -0.22, 0.66, 0.16, 0.34, body);
    g.add(BOX, 0, 0.98, 0.27, 0.38, 0.44, 0.2, hat, 0.1);
  });
}

function drawBoss(g: Stage, b: Boss, now: number) {
  const c = (v: Vec3) => v, hot = b.hit > 0 ? 0.22 : 0, walk = Math.sin(now * 5), rage = b.hp < b.max / 2;
  const hurl = Math.max(0, 1 - b.cool / 0.5), sway = Math.sin(now * 2.5);
  g.body(b.x, 0, b.z, 0, Math.PI, walk * 0.03, 1.15, () => {
    if (b.type === 0) {
      // The ogre with his club
      const skin = c(rage ? hex('#c43c3c') : hex('#5fa052'));
      for (const s of [-1, 1]) {
        g.add(TUBE, s * 1, 1, s * walk * 0.6, 1.1, 2, 1.1, c(WINE), hot, s * walk * 0.4);
        g.add(BOX, s * 1, 0.25, s * walk * 0.9 - 0.3, 1.2, 0.5, 1.7, IRON);
        g.add(CONE, s * 0.85, 7.4, -0.2, 0.6, 1.7, 0.6, c(EDGE), hot, 0, 0, s * -0.6);
        g.add(BALL, s * 0.42, 6.35, -1.05, 0.36, 0.36, 0.3, GOLD, 1);
        g.add(CONE, s * 0.35, 5.7, -1.05, 0.22, 0.5, 0.22, EDGE);
      }
      g.add(BALL, 0, 3.5, 0, 4.2, 4, 3.2, skin, hot);
      g.add(BOX, 0, 2.5, 0, 3.6, 0.6, 2.9, c(IRON), hot);
      g.add(BALL, 0, 6.2, -0.1, 2.3, 2.1, 2.1, skin, hot);
      g.add(TUBE, -2.3, 3.6, -0.5, 0.9, 2.6, 0.9, skin, hot, 0.7 + walk * 0.2, 0, -0.3);
      g.add(TUBE, 2.4, 4.3 + hurl, -0.6, 0.9, 2.6, 0.9, skin, hot, 1.2 + hurl, 0, 0.3);
    } else if (b.type === 1) {
      // The walking machine
      const m = c(STEEL), eye = rage ? RED : CYAN;
      for (const s of [-1, 1]) {
        g.add(BOX, s * 1.3, 1.3, s * walk * 0.7, 0.7, 2.6, 0.9, c(IRON), hot, s * walk * 0.35);
        g.add(BOX, s * 1.3, 0.2, s * walk * 1.1 - 0.4, 1.3, 0.4, 2.2, m, hot || -0.6);
        g.add(BALL, s * 2.5, 5, 0, 1.5, 1.5, 1.5, m, hot || -0.6);
        g.add(BOX, s * 2.6, 4.1, -1.1, 0.8, 0.9, 2.4, c(RED), hot);
        for (const e of [-0.2, 0.2]) g.add(TUBE, s * 2.6 + e, 4.1, -2.8 + hurl * 0.4, 0.3, 1.8, 0.3, IRON, 0, Math.PI / 2);
        if (hurl > 0.7) g.glow(b.x - s * 3, 4.8, b.z + 4.4, 1.6, FIRE, 1);
      }
      g.add(BOX, 0, 4.2, 0, 3.8, 3, 2.6, m, hot || -0.6);
      g.add(BOX, 0, 4.2, -1.32, 1.7, 1.5, 0.2, c(RED), hot);
      g.add(TUBE, 0, 4.2, -1.45, 0.9, 0.2, 0.9, eye, 1, Math.PI / 2);
      g.add(BOX, 0, 6.4, 0, 1.9, 1.3, 1.7, c(IRON), hot);
      g.add(BOX, sway * 0.4, 6.5, -0.88, 0.7, 0.3, 0.1, eye, 1);
      g.add(TUBE, 0.7, 7.6, 0.3, 0.1, 1.4, 0.1, IRON);
      g.add(BALL, 0.7, 8.3, 0.3, 0.35, 0.35, 0.35, RED, 0.5 + 0.5 * walk);
    } else if (b.type === 2) {
      // The spider
      const s0 = c(rage ? hex('#a02f6a') : hex('#4a3a6e'));
      g.add(BALL, 0, 3.6, 2.1, 4.2, 3.4, 4.4, s0, hot);
      g.add(BALL, 0, 3, -0.8, 2.6, 2.1, 2.6, s0, hot);
      for (let i = 0; i < 3; i++) g.add(BALL, 0, 5.1 - i * 0.25, 1 + i * 1.3, 0.9 - i * 0.12, 0.5, 0.9, c(GREEN), 0.8);
      for (let i = 0; i < 6; i++) g.add(BALL, (i % 3 - 1) * 0.55, 3.2 + (i > 2 ? 0.45 : 0), -1.95 + Math.abs((i % 3) - 1) * 0.2, 0.3, 0.3, 0.3, rage ? RED : GOLD, 1);
      for (const s of [-1, 1]) {
        g.add(CONE, s * 0.4, 2.1, -2, 0.3, 0.9, 0.3, EDGE, 0, Math.PI);
        for (let i = 0; i < 4; i++) {
          const a = Math.sin(now * 9 + i * 1.6 + (s > 0 ? 3 : 0)) * 0.3, z = -1.4 + i * 0.95 + a;
          g.add(BOX, s * 2.1, 3.7 + a * 0.6, z, 2.7, 0.32, 0.32, c(IRON), hot, 0, 0, s * 0.55);
          g.add(BOX, s * 3.7, 2.2 + a, z, 0.28, 4.4, 0.28, c(IRON), hot, 0, 0, s * 0.3);
        }
      }
    } else {
      // The dragon, once every ten stages
      const d = c(rage ? hex('#d8402a') : hex('#1f9c7a')), flap = Math.sin(now * 5.5);
      for (let i = 0; i < 9; i++) {
        const k = 1 - i * 0.085, x = Math.sin(now * 2 - i * 0.55) * i * 0.28;
        g.add(BALL, x, 5 + Math.cos(now * 1.6 - i * 0.4) * 0.5 - i * 0.12, i * 1.35, 2.5 * k, 2.3 * k, 2.4 * k, d, hot);
        g.add(CONE, x, 6.2 + Math.cos(now * 1.6 - i * 0.4) * 0.5 - i * 0.2, i * 1.35, 0.5 * k, 1.2 * k, 0.6 * k, c(GOLD), hot);
      }
      g.add(BALL, 0, 6.1, -2.1, 1.9, 1.7, 2.1, d, hot);
      g.add(BOX, 0, 5.75, -3.5, 1.2, 0.6, 1.7, d, hot);
      g.add(BOX, 0, 5.2 - hurl * 0.4, -3.3, 1.1, 0.3, 1.5, d, hot, hurl * 0.5);
      for (const s of [-1, 1]) {
        g.add(CONE, s * 0.6, 7.3, -1.5, 0.35, 1.7, 0.35, c(EDGE), hot, 0.7);
        g.add(BALL, s * 0.62, 6.5, -2.85, 0.4, 0.4, 0.4, GOLD, 1);
        g.add(BOX, s * 3, 6 + flap * 1.3, 1, 4.4, 0.16, 3.2, c(FIRE), hot, 0, s * -0.2, s * flap * 0.55);
        g.add(BOX, s * 6, 6.2 + flap * 3, 1.5, 3, 0.12, 2.4, c(GOLD), hot, 0, s * -0.4, s * flap * 0.8);
      }
      if (hurl > 0) g.glow(b.x, 6, b.z + 5, 2 + hurl * 2, FIRE, hurl);
    }
  });
  if (b.type === 0) g.body(b.x - 2.9, 6 + hurl * 1.6, b.z + 1.6, 0.5 - hurl * 1.4, 0, 0.35, 1.1, () => {
    g.add(TUBE, 0, 0, 0, 0.5, 3.4, 0.5, hex('#6b4526'));
    g.add(BALL, 0, 1.9, 0, 1.5, 1.7, 1.5, IRON, hot);
    for (let i = 0; i < 5; i++) g.add(CONE, Math.cos(i * 1.26) * 0.8, 1.9, Math.sin(i * 1.26) * 0.8, 0.3, 0.6, 0.3, EDGE, 0, 0, -i * 1.26, -1.57);
  });
}

interface Save { bestStage: number; bestScore: number; resumeStage?: number; resumeScore?: number; squad?: number; gun?: number }
type Phase = 'ready' | 'play' | 'pause' | 'over';
interface Body { x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number; kind: number }

export const CrowdRushGame: React.FC<{ lang: Language }> = ({ lang }) => {
  const ar = lang === 'ar';
  const [save, setSave] = useState<Save>(() => {
    const s = loadGameState<Save>('crowd_rush');
    return s && s.bestStage >= 1 ? s : { bestStage: 1, bestScore: 0 };
  });
  /** The stage you stopped at starts with what you brought to it. Older ones start from nothing. */
  const fresh = (n: number) => (n === save.resumeStage ? newRun(n, save.resumeScore, save.squad, save.gun) : newRun(n));
  const [level, setLevel] = useState(() => Math.max(1, Math.min(LAST, Math.floor(save.resumeStage || 1))));
  const [phase, setPhase] = useState<Phase>('ready');
  const [hud, setHud] = useState({ score: 0, squad: 6, gun: 1, strikes: 1, way: 0, boss: 0 });
  const [banner, setBanner] = useState(0);
  const run = useRef<Run>(null as unknown as Run);
  if (!run.current) run.current = fresh(level);
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const sparks = useRef(new Sparks());
  const fx = useRef({ way: 0, shake: 0, flash: 0, mix: 1, from: WORLDS[0], words: [] as { text: string; t: number; c: string; big: number; x: number; z: number }[], bodies: [] as Body[], noise: 0 });
  const keys = useRef(new Set<string>());
  const drag = useRef<number | null>(null);
  const mouse = useRef<[number, number] | null>(null);

  useEffect(() => saveGameState('crowd_rush', save), [save]);

  const world = (n: number) => WORLDS[(n - 1) % WORLDS.length];
  const start = useCallback((r: Run) => {
    run.current = r;
    fx.current.bodies = [];
    fx.current.words = [];
    setPhase('play');
    soundFx.playMatch();
  }, []);

  /** Through the neon gate: the next stage begins while everybody keeps running. */
  function goOn(s: Run) {
    const f = fx.current, n = Math.min(LAST, s.stage + 1), extra = veterans(s.squad), gun = Math.max(1, s.gun - 1), next = newRun(n, s.score, extra, gun);
    next.x = s.x;
    next.tx = s.tx;
    next.speed = s.speed;
    next.strikes = Math.max(1, s.strikes);
    next.men.forEach((m, i) => s.men[i] && Object.assign(m, { x: s.men[i].x, z: s.men[i].z }));
    run.current = next;
    f.from = world(s.stage);
    f.mix = 0;
    f.flash = 1;
    f.words = extra ? [{ text: ar ? `${s.squad} ÷ 15 ← ${extra} أبطال معك` : `${s.squad} ÷ 15 → ${extra} heroes stay`, t: -0.6, c: '#ffd35a', big: 1.2, x: s.x, z: 0 }] : [];
    soundFx.playExplosion();
    soundFx.tune([392, 523, 659, 784, 1047, 1319], 0.075, 'bell', 0.2);
    recordGameStats('crowd_rush', s.score, true);
    setSave((p) => ({
      ...p, bestStage: Math.max(p.bestStage, n), bestScore: Math.max(p.bestScore, s.score),
      ...(n > (p.resumeStage || 1) || (n === p.resumeStage && s.score > (p.resumeScore || 0)) ? { resumeStage: n, resumeScore: s.score, squad: extra, gun } : null),
    }));
    setLevel(n);
    setBanner((b) => b + 1);
  }

  /** What happened in the last step becomes sound, light and flying pieces. */
  function show(s: Run) {
    const f = fx.current, p = sparks.current, c = GUN[s.gun - 1];
    const word = (text: string, color: string, big = 1.5, x = s.x, z = -4) => f.words.push({ text, t: 0, c: color, big, x, z });
    for (const e of s.out) {
      const v = e.k;
      if (v === 'fall' || v === 'foe') {
        if (f.bodies.length < 70) f.bodies.push({ x: e.x, y: 0.6, z: e.z, vx: (Math.random() - 0.5) * 9, vy: 5 + Math.random() * 6, vz: (v === 'foe' ? -1 : 1) * (2 + Math.random() * 6), t: 0, kind: v === 'fall' ? -1 : e.n });
        if (v === 'foe') p.burst(e.x, 1, e.z, 3, 6, 0.25, FOES[e.n].body, 0.4);
      } else if (v === 'hit') p.burst(e.x, 1.2, e.z, 1, 6, 0.2, c, 0.25);
      else if (v === 'blast' || v === 'boom') {
        p.burst(e.x, 1, e.z, v === 'boom' ? 30 : 16, 12, 0.6, FIRE, 0.7);
        p.burst(e.x, 1, e.z, 8, 7, 0.8, GOLD, 0.5);
        f.shake = Math.max(f.shake, v === 'boom' ? 1.1 : 0.4);
        if (f.noise <= 0) { soundFx.playExplosion(); f.noise = 0.16; }
      } else if (v === 'shot') {
        if (f.noise <= 0) { soundFx.playBeep(700 + s.gun * 60, 0.02, 'square'); f.noise = 0.12; }
      } else if (v === 'clash') {
        p.burst(e.x + (Math.random() - 0.5) * 4, 1.2, e.z, 2, 8, 0.3, GOLD, 0.35);
        f.shake = Math.max(f.shake, 0.35);
        if (f.noise <= 0) { soundFx.playCapture(); f.noise = 0.13; }
      } else if (v === 'hurt') { f.shake = 1; soundFx.playCapture(); }
      else if (v === 'door') {
        word(`${e.text} ${e.good ? '✓' : '✗'}`, e.good ? '#6dffa8' : '#ff9d8a', 1.7);
        f.flash = Math.max(f.flash, 0.25);
        p.burst(s.x, 1, -1, 30, 9, 0.35, e.good ? GREEN : RED, 0.7);
        if (e.good) soundFx.tune([523, 659, 784].map((n) => n * (1 + s.streak * 0.06)), 0.06, 'bell', 0.18);
        else soundFx.playCapture();
      } else if (v === 'better') word(ar ? `الأحسن كان ${e.text}` : `${e.text} was better`, '#ffe08a', 1.1, s.x, 0);
      else if (v === 'smart') { word(ar ? `حساب ${e.n} على ${e.n}! +طيارة` : `${e.n} in a row! +jet`, '#7fe9ff', 1.5, 0, -12); soundFx.playMatch(); }
      else if (v === 'gun') { word(`⚡ ${e.n}`, '#ffd35a', 1.8, s.x, -7); soundFx.tune([440, 660, 880], 0.05, 'marimba', 0.2); p.burst(s.x, 1.5, 0, 24, 9, 0.35, GUN[e.n - 1], 0.7); }
      else if (v === 'plus') word(`+${e.n}`, '#6dffa8', 1.8);
      else if (v === 'join') { soundFx.playBeep(700 + Math.random() * 300, 0.05, 'triangle'); p.burst(e.x, 1, e.z, 6, 5, 0.25, BLUE, 0.4); }
      else if (v === 'crate') { p.burst(e.x, 1.2, e.z, 34, 11, 0.6, e.n === 9 ? IRON : GOLD, 0.8); f.shake = 0.6; soundFx.playExplosion(); if (e.n === 2) word('+✈️', '#fff', 1.6, e.x, e.z); }
      else if (v === 'boss') { word(ar ? 'الوحش وصل!' : 'The boss is here!', '#ff8a7a', 2, 0, -14); soundFx.playCheck(); }
      else if (v === 'throw') soundFx.playBeep(140, 0.12, 'sawtooth');
      else if (v === 'plane') soundFx.scrape(1.1);
      else if (v === 'bombs') {
        for (let i = 0; i < 7; i++) p.burst((i % 2 ? 3 : -3) + Math.random() * 2, 1, -10 - i * 8, 16, 14, 1, i % 2 ? FIRE : GOLD, 0.9);
        f.shake = 2.4;
        f.flash = 0.7;
        soundFx.playExplosion();
      } else if (v === 'bossdown') {
        p.burst(e.x, 4, e.z, 160, 20, 1.1, GOLD, 1.7);
        p.burst(e.x, 4, e.z, 60, 13, 1.4, FIRE, 1.2);
        f.shake = 2.6;
        f.flash = 0.8;
        word(ar ? 'وقع الوحش! على البوابة' : 'Boss down! To the gate', '#ffd35a', 1.6, s.x, -2);
        soundFx.playExplosion();
        soundFx.tune([523, 659, 784, 1047], 0.09, 'brass', 0.16);
      }
    }
    s.out = [];
  }

  if (import.meta.env.VITE_TEST) (window as any).__army = { run, newRun, start, setPhase };

  const { ref, pen, ok } = useStage((g, dt) => {
    const f = fx.current, playing = phaseRef.current === 'play', idle = phaseRef.current === 'ready';
    let s = run.current;
    if (sandbox.play) {
      const n = s.squad, it = s.items.find((o) => !o.done && s.dist - o.at < 1 && (o.doors.length || o.mob.length || o.kind === 'crate'));
      const w = it?.doors.length ? (HALF * 2) / it.doors.length : 0, worth = it?.doors.map((d) => (d.live !== undefined ? d.live + n : d.f(n))) || [];
      const to = !it ? 0 : w ? -HALF + w * ((it.kind === 'quiz' ? it.right : worth.indexOf(Math.max(...worth))) + 0.5) : it.x + (it.mob[0]?.x || 0);
      sandbox.play.eye = [g.project(to, 0, g.aim(0.5, 0.75)[1])[0], 0.75];
    }
    if (playing) {
      if (mouse.current) s.tx = g.aim(...mouse.current)[0];
      const k = keys.current, d = (k.has('ArrowRight') || k.has('d') ? 1 : 0) - (k.has('ArrowLeft') || k.has('a') ? 1 : 0);
      s.tx = Math.max(-HALF + 1, Math.min(HALF - 1, s.tx + d * 17 * dt));
      const was = s.dist;
      step(s, dt);
      f.way += s.dist - was;
      show(s);
      if (s.over === 'won') {
        goOn(s);
        s = run.current;
      } else if (s.over === 'lost') {
        setPhase('over');
        recordGameStats('crowd_rush', Math.round(s.score), false);
        setSave((p) => ({ ...p, bestScore: Math.max(p.bestScore, Math.round(s.score)) }));
      }
    } else if (idle) f.way += dt * 7;
    f.noise -= dt;
    f.shake *= Math.exp(-5 * dt);
    f.flash = Math.max(0, f.flash - dt * 1.6);
    f.mix = Math.min(1, f.mix + dt * 0.7);

    const w = world(s.stage), t = g.time, q = () => (Math.random() - 0.5) * f.shake * 0.5, tall = g.aspect < 0.8, a = t * 0.3;
    const look = { ...mixLook(f.from.look, w.look, f.mix), shadow: [s.x * 0.3, 0, -9, 24] as [number, number, number, number] };
    g.begin(
      idle ? [Math.sin(a) * 9, 5, Math.cos(a) * 9] : [s.x * 0.4 + q(), (tall ? 14.5 : 12) + q(), tall ? 14 : 14.5],
      idle ? [0, 1.2, 0] : [s.x * 0.32, tall ? 0 : 0.5, tall ? -12 : -13], 1, look
    );
    g.land({ ...w.land, y: -19, shape: [w.land.shape[0], w.land.shape[1], w.land.shape[2], Math.max(11, w.land.shape[3])], seed: s.stage * 7.3 }, f.way, 78);
    drawValley(g, w, f.way, s.stage, 8);

    // The bridge
    const part = 8, first = Math.floor(f.way / part);
    for (let i = -3; i < 13; i++) {
      const z = -i * part + (f.way % part), odd = (first + i) % 2;
      g.add(BOX, 0, -0.5, z, HALF * 2 + 0.6, 1, part, odd ? ROAD : ROAD2);
      g.add(BOX, 0, 0.02, z, 0.22, 0.04, part * 0.5, EDGE);
      for (const e of [-1, 1]) {
        g.add(BOX, e * (HALF + 0.5), 0.2, z, 0.5, 1.4, part, odd ? RED : EDGE);
        if (odd) g.add(TUBE, e * (HALF - 0.6), -10, z, 1.6, 18, 1.6, STEEL);
        if (!odd) {
          g.add(TUBE, e * (HALF + 0.5), 1.9, z, 0.2, 2.4, 0.2, IRON);
          g.add(BALL, e * (HALF + 0.5), 3.2, z, 0.5, 0.5, 0.5, GOLD, 0.9);
          g.glow(e * (HALF + 0.5), 3.2, z, 1.1, GOLD, 0.35);
        }
      }
    }

    for (const it of s.items) {
      const z = s.dist - it.at;
      if (!it.born || z < -96 || z > 13) continue;
      if (!it.done || it.doors.length) drawItem(g, it, z, t, s, idle);
    }
    if (s.gate) {
      const z = s.dist - s.gate;
      drawPortal(g, 0, z, HALF * 2 + 1, 9.5);
      if (z < -8) g.say(ar ? `المرحلة ${s.stage + 1}` : `Stage ${s.stage + 1}`, 0, 11.6, z, 2.4, '#fff');
    }

    const plain = s.men.length > 45, pace = playing ? s.speed / 12 : idle ? 0.8 : 0, gun = s.gun >= 6 ? GOLD : IRON;
    const cheer = s.gate ? 0.6 : 0;
    if (s.men.length) {
      for (const m of s.men) soldier(g, m.x, m.z, 0, t * 13 * Math.min(1, pace + 0.25) + m.id * 1.7, m.s * (1.12 + (cheer ? Math.abs(Math.sin(t * 9 + m.id)) * 0.12 : 0)), BLUE, NAVY, gun, plain);
      // The flag bearer
      g.add(TUBE, s.x + 0.4, 2.4, 0.5, 0.09, 3.2, 0.09, GOLD, -1);
      for (let i = 0; i < 5; i++) g.add(BOX, s.x + 0.62 + i * 0.34, 3.5 + Math.sin(t * 8 - i) * 0.07, 0.5 + Math.sin(t * 8 - i) * 0.12, 0.36, 0.95, 0.07, i % 2 ? WHITE : BLUE, 0.15, 0, Math.cos(t * 8 - i) * 0.4);
    }
    if (s.gun > 1) for (let i = 0; i < Math.min(6, s.men.length); i++) g.glow(s.men[i].x + 0.15, 1.1, s.men[i].z - 1.2, 0.5 + Math.random() * 0.3, GUN[s.gun - 1], playing && !s.end ? 0.6 : 0);

    for (const b of s.shots) {
      const c = b.big ? FIRE : GUN[s.gun - 1];
      if (b.big) {
        g.add(TUBE, b.x, 1.5, b.z, 0.4, 1.4, 0.4, WHITE, 0, Math.PI / 2);
        g.add(CONE, b.x, 1.5, b.z - 1, 0.4, 0.6, 0.4, RED, 0, -Math.PI / 2);
        g.glow(b.x, 1.5, b.z + 1, 1.3, c, 1);
      } else {
        g.add(BOX, b.x, 1.15, b.z, 0.13, 0.13, 1.5 + s.gun * 0.15, c, 1, 0, Math.atan2(-b.vx, 62));
        g.glow(b.x, 1.15, b.z, 0.6, c, 0.5);
      }
    }

    const b = s.boss;
    if (b && b.hp > 0) drawBoss(g, b, t);
    for (const o of s.zones) {
      const k = o.t / o.life, rock = Math.max(0, 1 - k);
      g.add(TUBE, o.x, 0.05, o.z, o.r * 2, 0.06, o.r * 2, RED, 0.35 + 0.35 * Math.sin(o.t * 22));
      g.add(TUBE, o.x, 0.09, o.z, o.r * 2 * k, 0.06, o.r * 2 * k, GOLD, 0.7);
      if (b) {
        const x = o.x + (b.x - o.x) * rock, y = 1 + Math.sin(k * Math.PI) * 11 + rock * 4, z = o.z + (b.z - o.z) * rock;
        g.add(BALL, x, y, z, 1.7, 1.7, 1.7, IRON, 0, t * 5, t * 4);
        g.glow(x, y, z, 2.4, FIRE, 0.8);
      }
    }
    if (s.plane < 1.9) {
      const z = 24 - s.plane * 85;
      g.body(0, 9, z, 0.05, 0, Math.sin(s.plane * 3) * 0.3, 2.3, () => drawJet(g, WHITE, hex('#3d8bff'), 1));
      for (const e of [-0.6, 0.6]) g.glow(e, 9, z + 4.6, 2.2, GOLD, 0.9);
      for (let i = 0; i < 6; i++) if (s.plane > 0.4 && s.plane < 0.95) g.add(TUBE, i % 2 ? 2 : -2, Math.max(0.4, 9 - (s.plane - 0.4) * 17), -12 - i * 7, 0.7, 1.6, 0.7, IRON, 0, 0.6);
    }

    f.bodies = f.bodies.filter((o) => (o.t += dt) < 1.3);
    for (const o of f.bodies) {
      o.vy -= 22 * dt;
      o.x += o.vx * dt;
      o.y = Math.max(0.3, o.y + o.vy * dt);
      o.z += (o.vz + (playing ? s.speed * 0.5 : 0)) * dt;
      const c = FOES[o.kind];
      g.body(o.x, o.y, o.z, o.t * 8, o.t * 5, o.t * 3, 1.1 * Math.min(1, (1.3 - o.t) * 3), () => {
        g.add(BOX, 0, 0, 0, 0.56, 0.9, 0.36, c ? c.body : BLUE);
        g.add(BALL, 0, 0.75, 0, 0.46, 0.46, 0.46, c ? c.hat : NAVY);
      });
    }
    sparks.current.draw(g, dt, 14);
    if (f.flash > 0) g.glow(s.x, 3, -8, 34, WHITE, f.flash);
    g.end(0.08);

    if (!idle) g.say(`${s.squad}`, s.x, 3.4, spread(s.men.length) * 0.2, 1.7, '#fff');
    f.words = f.words.filter((o) => (o.t += dt) < 2);
    for (const o of f.words) if (o.t > 0) g.say(o.text, o.x * 0.5, 4.6 + o.t * 1.6, o.z, o.big * Math.min(1, 0.5 + o.t * 4), o.c, (2 - o.t) * 2);

    const next = { score: Math.round(s.score), squad: s.squad, gun: s.gun, strikes: s.strikes, way: Math.min(100, Math.round((s.dist / s.length) * 100)), boss: b && b.hp > 0 ? Math.max(1, Math.round((b.hp / b.max) * 100)) : 0 };
    setHud((h) => (Object.keys(next) as (keyof typeof next)[]).every((k) => h[k] === next[k]) ? h : next);
  });

  function drawItem(g: Stage, it: Item, z: number, t: number, s: Run, idle: boolean) {
    // Far signs are written a little bigger, so there is time to work them out
    const far = 1 + Math.max(0, -z - 22) * 0.018, lit = it.hit > 0;
    if (it.done && z > 1.5) return;
    if (it.doors.length) {
      const k = it.doors.length, w = (HALF * 2) / k;
      // Only the next row can be read, the one behind it after that, never one over the other
      const near = s.items.find((o) => o.born && !o.done && o.doors.length), read = !it.done && !idle && (it === near || s.dist - near!.at > -16);
      it.doors.forEach((d, i) => {
        const x = -HALF + w * (i + 0.5), v = d.live, c = v !== undefined ? (v < 0 ? RED : GREEN) : s.stage < 3 && it.kind === 'doors' ? (d.f(20) > 20 ? GREEN : RED) : DOORS[i];
        g.add(BOX, x, 3.7, z, w - 0.5, 2.3, 0.4, c, lit && v !== undefined ? 0.7 : 0.12);
        g.add(BOX, x, 2.45, z, w - 0.3, 0.2, 0.55, WHITE);
        g.add(BOX, x, 4.95, z, w - 0.3, 0.2, 0.55, WHITE);
        for (const e of [-1, 1]) g.add(TUBE, x + e * (w / 2 - 0.2), 2.5, z, 0.32, 5, 0.32, WHITE);
        for (let j = 0; j < 3; j++) g.glow(x + (j - 1) * w * 0.28, 1.2, z, 1.7, c, it.done ? 0.08 : 0.3 + 0.08 * Math.sin(t * 5 + j));
        if (!read) return;
        const text = v !== undefined ? `${v < 0 ? '−' : '+'}${Math.abs(v)}` : d.text;
        g.say(text, x, 3.75, z + 0.3, Math.min(2.1, (w * 1.5) / text.length) * far, '#fff');
      });
      if (it.ask && !it.done) {
        g.add(BOX, 0, 7, z, 12, 2.7, 0.5, IRON);
        g.add(BOX, 0, 7, z - 0.05, 12.5, 3.2, 0.4, GOLD, -1);
        if (read) g.say(`${it.ask} = ?`, 0, 7, z + 0.3, 1.9 * far, '#ffe08a');
      }
    } else if (it.kind === 'foes') {
      const c = FOES[it.type], few = it.mob.length > 34;
      it.mob.forEach((m, i) => soldier(g, it.x + m.x, z + m.z, Math.PI, t * 12 + i * 1.3, c.big * 1.1, lit && i % 3 === 0 ? WHITE : c.body, c.hat, IRON, few));
      if (!idle && z > -44) g.say(`${mobSize(it)}`, it.x, 3.6 * c.big, z, 1.7 * far, '#ff8f85');
    } else if (it.kind === 'crate') {
      const c = lit ? WHITE : [GOLD, BLUE, VIOLET, RED][it.type];
      if (it.type === 3) {
        g.add(TUBE, it.x, 1.3, z, 2.1, 2.6, 2.1, c, lit ? 0.5 : 0);
        for (const y of [0.5, 2.1]) g.add(TUBE, it.x, y, z, 2.25, 0.25, 2.25, IRON);
      } else {
        g.add(BOX, it.x, 1.3, z, 2.5, 2.5, 2.5, c, lit ? 0.5 : 0);
        for (const e of [-1, 1]) g.add(BOX, it.x + e * 0.8, 1.3, z, 0.3, 2.62, 2.62, IRON);
      }
      g.glow(it.x, 1.5, z, 3.2, c, 0.25);
      if (idle || z < -50) return;
      g.say(PRIZE[it.type], it.x, 4.6 + Math.sin(t * 4) * 0.2, z, 1.7 * far);
      g.say(`${Math.max(1, Math.ceil(it.hp))}`, it.x, 1.4, z + 1.4, 1.5 * far, '#fff');
    } else if (it.kind === 'trap') {
      if (it.type === 0) {
        const x = sawAt(it);
        g.add(BOX, 0, 0.04, z, HALF * 2, 0.1, 0.5, IRON);
        g.add(TUBE, x, 0.9, z, 3.4, 0.16, 3.4, STEEL, -1, Math.PI / 2, 0, t * 9);
        for (let i = 0; i < 10; i++) {
          const a = t * 9 + (i * Math.PI) / 5;
          g.add(CONE, x + Math.cos(a) * 1.75, 0.9 + Math.sin(a) * 1.75, z, 0.6, 0.6, 0.16, RED, 0.3, 0, 0, a - Math.PI / 2);
        }
        g.glow(x, 0.3, z, 1.4, GOLD, 0.5);
      } else if (it.type === 1) {
        const x = it.x * HALF * 0.5, up = 0.55 + 0.2 * Math.sin(it.t * 3);
        g.add(BOX, x, 0.06, z, HALF - 0.4, 0.14, 2.8, RED, 0.15);
        for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) g.add(CONE, x + (i - 2) * 1.4, up, z + (j - 1) * 0.9, 0.55, 1.3, 0.55, STEEL, -0.8);
      } else {
        const a = hammer(it), x = Math.sin(a) * 8.4, y = 10 - Math.cos(a) * 8.4;
        for (const e of [-1, 1]) g.add(TUBE, e * (HALF + 0.4), 5, z, 0.6, 10, 0.6, IRON);
        g.add(BOX, 0, 10, z, HALF * 2 + 2, 0.6, 0.8, IRON);
        g.add(TUBE, x / 2, (y + 10) / 2, z, 0.3, 8.4, 0.3, STEEL, -1, 0, 0, a);
        g.add(TUBE, x, y, z, 2.4, 3, 2.4, RED, 0, 0, 0, a + Math.PI / 2);
        for (const e of [-1, 1]) g.add(TUBE, x + Math.cos(a) * e * 1.4, y + Math.sin(a) * e * 1.4, z, 2.6, 0.4, 2.6, STEEL, -1, 0, 0, a + Math.PI / 2);
      }
    } else for (const m of it.mob) {
      soldier(g, m.x, z + m.z, Math.sin(t * 2 + m.id) * 0.5, t * 3 + m.id, 1.1, GREY, IRON, IRON, true);
      g.glow(m.x, 2.6 + Math.sin(t * 5 + m.id) * 0.2, z + m.z, 0.4, GREEN, 0.7);
    }
  }

  const bomb = useCallback(() => {
    if (phaseRef.current === 'play') callPlane(run.current);
  }, []);

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
      const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      if (k.startsWith('Arrow') || k === ' ') e.preventDefault();
      if (e.repeat) return;
      keys.current.add(k);
      if (/^(Arrow|[ad]$)/.test(k)) mouse.current = null;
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
    soundFx.music(phase === 'play' ? 7 + level : 0);
    return () => soundFx.music(0);
  }, [phase, level]);

  const btn = 'w-11 h-11 rounded-2xl flex items-center justify-center bg-black/45 text-white border border-white/20 backdrop-blur-sm cursor-pointer';
  const name = ar ? world(level).ar : world(level).en;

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
          drag.current = e.clientX;
          (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
        }}
        onPointerMove={(e) => {
          const box = e.currentTarget.getBoundingClientRect();
          if (e.pointerType === 'mouse') mouse.current = [(e.clientX - box.left) / box.width, Math.max(0.55, (e.clientY - box.top) / box.height)];
          if (drag.current === null || phase !== 'play') return;
          // The army follows the finger's movement, so the finger never hides it
          run.current.tx += ((e.clientX - drag.current) * 24) / Math.min(box.width, 520);
          drag.current = e.clientX;
        }}
        onPointerUp={() => (drag.current = null)}
        onPointerCancel={() => (drag.current = null)}
      >
        <canvas ref={ref} className={`absolute inset-0 w-full h-full block ${phase === 'over' ? 'pp-gray' : ''}`} />
        <canvas ref={pen} className="absolute inset-0 w-full h-full block pointer-events-none" />
        {!ok && <p className="absolute inset-0 flex items-center justify-center p-8 text-center text-white">{ar ? 'هالمتصفح ما بيدعم الرسم الثلاثي الأبعاد. جرب Chrome.' : 'This browser cannot draw 3D. Try Chrome.'}</p>}
        <StageBanner n={banner} title={ar ? `المرحلة ${level}` : `Stage ${level}`} sub={name} />

        {phase !== 'ready' && (
          <div className="absolute inset-x-0 top-0 p-3 flex items-start gap-3 text-white pointer-events-none" dir="ltr" style={{ textShadow: '0 1px 4px #000a' }}>
            <button type="button" className={`${btn} pointer-events-auto shrink-0`} aria-label="Pause" onPointerDown={(e) => e.stopPropagation()} onClick={() => setPhase((p) => (p === 'play' ? 'pause' : p))}>
              <Pause className="w-5 h-5" />
            </button>
            <div>
              <div className="text-2xl font-extrabold font-num leading-none" data-score>{hud.score}</div>
              <div className="flex items-center gap-2 mt-1.5 text-sm font-bold font-num">
                <span className="flex items-center gap-1"><Users className="w-4 h-4 text-sky-300" />{hud.squad}</span>
                <span className="flex items-center gap-1"><Zap className="w-4 h-4 text-amber-300" />{hud.gun}</span>
              </div>
            </div>
            <div className="flex-1 max-w-md mx-3 mt-1.5 h-2.5 rounded-full bg-black/50 overflow-hidden border border-white/25">
              <div className={`h-full ${hud.boss ? 'bg-red-500' : 'bg-sky-400'}`} style={{ width: `${hud.boss || hud.way}%` }} />
            </div>
          </div>
        )}
        {phase === 'play' && (
          <button type="button" className={`${btn} absolute bottom-4 right-4 w-16 h-16 !rounded-full`} disabled={!hud.strikes} style={{ opacity: hud.strikes ? 1 : 0.4 }} aria-label={ar ? 'طيارة' : 'Air strike'}
            onPointerDown={(e) => { e.stopPropagation(); bomb(); }}>
            <Plane className="w-6 h-6" /><b className="font-num text-sm">{hud.strikes}</b>
          </button>
        )}

        {phase !== 'play' && ok && (
          <div className="absolute inset-0 flex flex-col items-center justify-end gap-3 p-6 text-white text-center" style={{ background: 'linear-gradient(transparent 20%, #000c 75%)' }} onPointerDown={(e) => e.stopPropagation()}>
            {phase === 'over' && <SadFace />}
            <h3 className="text-3xl font-extrabold">{phase === 'over' ? (ar ? 'راح الجيش...' : 'The army is gone...') : ar ? 'هجوم الجيش' : 'Army Rush'}</h3>
            {phase === 'over' && <div className="font-num text-xl font-bold">{hud.score}<span className="opacity-60 text-sm"> · {ar ? 'أحسن' : 'best'} {save.bestScore}</span></div>}
            {phase !== 'pause' && (
              <LevelPicker level={level} reached={save.bestStage} last={LAST} label={name} onPick={(n) => { run.current = fresh(n); setLevel(n); setPhase('ready'); }} />
            )}
            {phase === 'ready' && <p className="text-sm opacity-85">{ar ? 'احسب بسرعة وفوت من الباب اللي بيكبّر جيشك أكتر. كل 3 حسابات صح بتجيك طيارة قصف!' : 'Work it out fast and take the door that makes the biggest army. Three right in a row earn an air strike!'}</p>}
            <button type="button" data-start className="arcade-btn-primary px-10 py-3.5 rounded-2xl text-base font-extrabold flex items-center gap-2 cursor-pointer" onClick={() => (phase === 'pause' ? setPhase('play') : start(fresh(level)))}>
              {phase === 'over' ? <RotateCcw className="w-5 h-5" /> : <Play className="w-5 h-5" />}
              {phase === 'pause' ? (ar ? 'كمّل' : 'Resume') : phase === 'over' ? (ar ? 'مرة ثانية' : 'Try again') : ar ? 'هجوم!' : 'Charge!'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
