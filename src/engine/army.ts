import { golden, seeded } from './seeded';

/** The rules of the army rush, without any drawing, so thousands of battles can be tested in seconds. */
export const HALF = 7.5, LAST = 300, GUNS = 6;
const VIEW = 95, GAP = 25;

type Rnd = () => number;
export interface Door { text: string; f: (n: number) => number; live?: number }
export interface Man { x: number; z: number; s: number; id: number }
export type Kind = 'doors' | 'charge' | 'quiz' | 'foes' | 'crate' | 'trap' | 'men';
export interface Item {
  kind: Kind; at: number; par: number; x: number; type: number; t: number; hp: number; max: number; hit: number;
  doors: Door[]; ask?: string; right: number; mob: Man[]; born?: boolean; done?: boolean;
}
export interface Zone { x: number; z: number; r: number; t: number; life: number }
export interface Boss { type: number; hp: number; max: number; x: number; z: number; t: number; cool: number; hit: number; calls: number }
export interface Shot { x: number; z: number; vx: number; dmg: number; big: boolean }
export interface Happening { k: string; x: number; z: number; n: number; text?: string; good?: boolean }

const int = (r: Rnd, a: number, b: number) => a + Math.floor(r() * (Math.max(a, b) - a + 1));
const whole = (n: number) => Math.max(0, Math.min(999, Math.floor(n + 1e-9)));

/** The kinds of sums on the doors, each with the stage where it first shows up. */
const SUMS: [number, (r: Rnd, n: number) => Door][] = [
  [1, (r, n) => { const a = int(r, 2, n * 1.2 + 2); return { text: `+${a}`, f: (x) => x + a }; }],
  [1, (r, n) => { const a = int(r, 1, n * 0.5); return { text: `−${a}`, f: (x) => x - a }; }],
  [2, (r) => { const a = r() < 0.7 ? 2 : 3; return { text: `×${a}`, f: (x) => x * a }; }],
  [3, () => ({ text: '÷2', f: (x) => x / 2 })],
  [6, (r, n) => { const a = int(r, 2, n * 0.7 + 3), b = int(r, 2, n * 0.6 + 3); return { text: `+${a}+${b}`, f: (x) => x + a + b }; }],
  [8, (r, n) => { const a = int(r, 2, 9), b = int(r, 2, Math.min(12, (n * 1.3) / a + 1)); return { text: `+${a}×${b}`, f: (x) => x + a * b }; }],
  [12, (r, n) => { const a = int(r, 2, n * 0.7); return { text: `×2−${a}`, f: (x) => x * 2 - a }; }],
  [15, (r, n) => { const a = int(r, 3, n * 1.3); return { text: `÷2+${a}`, f: (x) => x / 2 + a }; }],
  [19, (r, n) => { const b = int(r, 2, n * 0.8 + 2), a = b + int(r, 2, n + 2); return { text: `+${a}−${b}`, f: (x) => x + a - b }; }],
  [25, (r) => { const p = [25, 50, 75, 100][int(r, 0, 3)]; return { text: `+${p}%`, f: (x) => x + (x * p) / 100 }; }],
  [32, (r, n) => { const a = int(r, 3, Math.min(14, Math.sqrt(n * 1.3) + 1)); return { text: `+${a}²`, f: (x) => x + a * a }; }],
  [40, (r, n) => { const c = int(r, 2, 6), d = int(r, 2, Math.min(12, n / c + 1)), b = int(r, 2, 9); return { text: `+(${b + d}−${b})×${c}`, f: (x) => x + c * d }; }],
  [50, (r) => { const a = [3, 5, 7][int(r, 0, 2)]; return { text: `×${a}÷${a - 1}`, f: (x) => (x * a) / (a - 1) }; }],
];

/** Doors where the best one has to be worked out: the answers are close, but never the same. */
export function makeDoors(r: Rnd, n: number, stage: number): Door[] {
  const pool = SUMS.filter(([from]) => from <= stage), k = stage >= 10 && r() < 0.45 ? 3 : 2;
  n = Math.max(4, n);
  const most = n > 200 ? 1.06 : n > 90 ? 1.28 : 2, least = n > 200 ? 0.9 : n > 90 ? 1.08 : 1.22;
  for (let i = 0; i < 90; i++) {
    const doors = Array.from({ length: k }, () => pool[Math.floor(pool.length * r() ** (stage > 12 ? 0.75 : 1))][1](r, n));
    const got = doors.map((d) => whole(d.f(n))).sort((a, b) => b - a);
    if (got[0] >= n * least && got[0] <= n * most + (n > 90 ? 0 : 8) && got[1] <= got[0] * 0.92 && got[k - 1] >= n * 0.45 && (stage < 4 || got[1] >= got[0] * 0.5)) return doors;
  }
  const a = int(r, 6, Math.min(24, n)), doors: Door[] = [{ text: `+${a}`, f: (x) => x + a }, { text: '÷2', f: (x) => x / 2 }];
  return r() < 0.5 ? doors : doors.reverse();
}

/** A question over the road and three answers. */
export function makeQuiz(r: Rnd, stage: number): { ask: string; answers: number[]; right: number } {
  const lvl = Math.min(6, Math.floor(stage / 9)), a = int(r, 3, 9), b = int(r, 3, 9), c = int(r, 2, 9);
  const all: [string, number][] = [
    [`${a + 3} + ${b + 2}`, a + b + 5], [`${a} × ${b}`, a * b], [`${a} × ${b} + ${c}`, a * b + c], [`${a * b} ÷ ${a}`, b],
    [`(${a} + ${c}) × ${b}`, (a + c) * b], [`${a + 9} × ${c}`, (a + 9) * c], [`${a + 3}² − ${b}`, (a + 3) ** 2 - b], [`${100 - a * 3} − ${b * c}`, 100 - a * 3 - b * c],
  ];
  const [ask, ok] = all[int(r, Math.max(0, lvl - 2), Math.min(7, lvl + 1))], seen = new Set([ok]);
  while (seen.size < 3) {
    const v = ok + [1, 2, 10, a, b, c][int(r, 0, 5)] * (r() < 0.5 ? -1 : 1);
    if (v > 0) seen.add(v);
  }
  const answers = [...seen].sort(() => r() - 0.5);
  return { ask, answers, right: answers.indexOf(ok) };
}

export const dps = (n: number, gun: number) => (3 + n * 0.45) * (1 + 0.3 * (gun - 1));
export const spread = (men: number) => 0.62 * Math.sqrt(men) + 0.3;
/** How many figures are drawn for an army of `n`. */
const shown = (n: number) => Math.ceil(n <= 50 ? n : Math.min(86, 50 + (n - 50) * 0.18));
const slot = (i: number, z = 1): [number, number] => {
  const a = i * 2.39996, r = 0.62 * Math.sqrt(i + 0.3);
  return [Math.cos(a) * r, Math.sin(a) * r * z];
};
const hard = (stage: number) => 0.72 + Math.min(1.35, stage / 105);

function course(stage: number, start: number): Item[] {
  const r = seeded(stage * 53 + 11), kinds: Kind[] = [];
  const rows = Math.round(5 * golden(stage, 2)), quiz = 2 + Math.floor(r() * 2);
  for (let i = 0; i < rows; i++) {
    kinds.push(i > 0 && r() < 0.18 ? 'charge' : 'doors');
    if (i === 0) kinds.push('men');
    else if (i % 5 === quiz && stage > 1) kinds.push('quiz');
    kinds.push(i % 2 || r() < 0.35 ? 'foes' : stage < 2 ? 'crate' : (['crate', 'trap', 'men', 'crate', 'trap'] as Kind[])[int(r, 0, 4)]);
  }
  let par = start, at = 44;
  return kinds.map((kind) => {
    const it: Item = { kind, at, par, x: 0, type: 0, t: r() * 6, hp: 1, max: 1, hit: 0, doors: [], right: 0, mob: [] };
    at += kind === 'quiz' || (kind === 'doors' && stage > 11) ? GAP + 5 : GAP;
    if (kind === 'doors' || kind === 'charge') par = Math.min(170, par * 1.55 + 1);
    else if (kind === 'foes') par *= 0.86;
    return it;
  });
}

export const startSquad = (stage: number) => 6 + Math.floor(Math.min(10, stage / 10));
/** Behind the neon gate the best men stay: one of fifteen. */
export const veterans = (squad: number) => Math.min(24, Math.floor(squad / 15));

export function newRun(stage: number, base = 0, extra = 0, gun = 1) {
  const start = startSquad(stage) + extra, items = course(stage, start), last = items[items.length - 1];
  return {
    stage, base, score: base, items, length: last.at + 34, par: last.par, r: seeded(stage * 97 + 5),
    dist: 0, speed: 12, x: 0, tx: 0, squad: start, gun: Math.max(gun, 1 + Math.floor(Math.min(2, stage / 60))), strikes: 1, streak: 0, right: 0, asked: 0,
    men: Array.from({ length: shown(start) }, (_, i): Man => { const [x, z] = slot(i); return { x, z, s: 1, id: i }; }),
    ids: 99, debt: 0, cool: 0, rocket: 1, shots: [] as Shot[], zones: [] as Zone[], boss: null as Boss | null, plane: 9, fight: 0,
    end: 0, gate: 0, over: '' as '' | 'won' | 'lost', out: [] as Happening[],
  };
}
export type Run = ReturnType<typeof newRun>;

const say = (s: Run, k: string, x = 0, z = 0, n = 0, text?: string, good?: boolean) => s.out.push({ k, x, z, n, text, good });

function setSquad(s: Run, n: number) {
  s.squad = whole(n);
  const want = shown(s.squad);
  while (s.men.length < want) s.men.push({ x: s.x + (s.r() - 0.5), z: s.r() - 0.5, s: 0, id: s.ids++ });
  while (s.men.length > want) {
    const m = s.men.splice(Math.floor(s.r() * s.men.length), 1)[0];
    say(s, 'fall', m.x, m.z);
  }
  if (!s.squad && !s.gate && !s.end) {
    s.end = -1.5;
    say(s, 'lost');
  }
}

/** Takes the men that match, and with a big army every figure stands for several. */
function strike(s: Run, hits: (m: Man) => boolean) {
  const all = s.men.length, left = s.men.filter((m) => !hits(m) || (say(s, 'fall', m.x, m.z), false)), gone = all - left.length;
  if (!gone || s.end) return;
  s.men = left;
  setSquad(s, Math.min(s.squad - gone, Math.round((s.squad * left.length) / all)));
  say(s, 'hurt');
}

function born(s: Run, it: Item) {
  const { r, stage } = s, near = (it.par + s.squad) / 2;
  it.born = true;
  if (it.kind === 'doors') it.doors = makeDoors(r, s.squad, stage);
  else if (it.kind === 'charge') {
    it.doors = [0, 1].map((): Door => ({ text: '', f: (x) => x, live: -int(r, 3, near * 0.45 + 3) }));
  } else if (it.kind === 'quiz') {
    const q = makeQuiz(r, stage);
    it.ask = q.ask;
    it.right = q.right;
    it.doors = q.answers.map((a, i) => ({ text: `${a}`, f: (x) => (i === q.right ? x + Math.min(20, x * 0.25 + 1) : x * 0.75) }));
  } else if (it.kind === 'foes') {
    it.type = stage < 4 ? 0 : int(r, 0, stage < 9 ? 1 : 2);
    const n = Math.max(3, Math.round((it.par * 0.4 + near * 0.6) * (0.6 + r() * 0.4) * hard(stage) * [1, 0.62, 0.8][it.type]));
    it.x = (r() - 0.5) * 6;
    it.hp = it.max = n * [2, 4, 2][it.type];
    it.right = n;
    it.mob = Array.from({ length: Math.min(60, n) }, (_, i) => { const [x, z] = slot(i); return { x, z, s: 1, id: i }; });
  } else if (it.kind === 'crate') {
    it.type = stage === 1 ? 0 : int(r, 0, 3);
    it.x = r() < 0.5 ? -4 : 4;
    it.hp = it.max = Math.round(dps(near, 1) * 1.5 * hard(stage)) + 2;
  } else if (it.kind === 'trap') {
    it.type = int(r, 0, stage < 7 ? 1 : 2);
    it.x = r() < 0.5 ? -1 : 1;
    // One trap never takes more than two fifths of the army
    it.right = Math.ceil(s.men.length * 0.4);
  } else {
    const n = 5 + int(r, 0, 3), w = r() * 6;
    it.mob = Array.from({ length: n }, (_, i) => ({ x: Math.sin(w + i * 0.7) * 4.6, z: i * 1.5 - n * 0.75, s: 1, id: i }));
    it.right = Math.max(1, Math.round(near / 26));
  }
}

export const mobSize = (it: Item) => Math.ceil(it.hp / (it.max / it.right));
export const hammer = (it: Item) => Math.sin(it.t * 2) * 1.15;
export const sawAt = (it: Item) => Math.sin(it.t * 1.5) * 5.4;

function enter(s: Run, it: Item) {
  const k = it.doors.length, i = Math.max(0, Math.min(k - 1, Math.floor(((s.x + HALF) / (HALF * 2)) * k))), d = it.doors[i], n = s.squad;
  it.done = true;
  if (it.kind === 'charge') {
    const v = d.live!;
    setSquad(s, n + v);
    say(s, 'door', s.x, 0, 0, `${n} ${v < 0 ? '−' : '+'} ${Math.abs(v)} = ${s.squad}`, v > 0);
    s.score += Math.max(0, Math.min(40, v)) * 5;
    return;
  }
  const best = it.kind === 'quiz' ? it.right : it.doors.reduce((a, o, j) => (whole(o.f(n)) > whole(it.doors[a].f(n)) ? j : a), 0);
  const good = i === best || (it.kind === 'doors' && whole(d.f(n)) === whole(it.doors[best].f(n)));
  s.asked++;
  setSquad(s, d.f(n));
  if (it.kind === 'quiz') say(s, 'door', s.x, 0, 0, `${it.ask} = ${it.doors[it.right].text}`, good);
  else say(s, 'door', s.x, 0, 0, `${n} ${d.text} = ${s.squad}`, good);
  if (!good) {
    s.streak = 0;
    if (it.kind === 'doors') say(s, 'better', 0, 0, whole(it.doors[best].f(n)), it.doors[best].text);
    return;
  }
  s.right++;
  s.streak++;
  s.score += 30 + 20 * Math.min(5, s.streak);
  if (it.kind === 'quiz') upgrade(s);
  if (s.streak % 3 === 0 && s.strikes < 3) {
    s.strikes++;
    say(s, 'smart', s.x, 0, s.streak);
  }
}

function upgrade(s: Run) {
  if (s.gun < GUNS) s.gun++;
  say(s, 'gun', s.x, 0, s.gun);
}

function hurtFoes(s: Run, it: Item, by: number) {
  const was = mobSize(it);
  it.hp -= by;
  it.hit = 0.1;
  const now = Math.max(0, mobSize(it));
  s.score += (was - now) * 5 * Math.min(1, 24 / it.right);
  const want = Math.ceil((it.mob.length * now) / Math.max(1, was));
  while (it.mob.length > Math.max(now ? 1 : 0, Math.min(60, want))) {
    const m = it.mob.pop()!;
    say(s, 'foe', it.x + m.x, s.dist - it.at + m.z, it.type);
  }
  if (now <= 0) it.done = true;
}

function hurtBoss(s: Run, by: number) {
  const b = s.boss;
  if (!b || b.hp <= 0) return;
  b.hp -= by;
  b.hit = 0.08;
  if (b.hp > 0) return;
  s.score = Math.round(s.score) + 250 + 8 * s.stage + Math.min(250, s.squad);
  s.zones = [];
  s.end = 1;
  s.gate = s.dist + 62;
  for (const it of s.items) if (!it.done && it.born && it.kind === 'foes') hurtFoes(s, it, 1e9);
  say(s, 'bossdown', b.x, b.z);
}

function crack(s: Run, it: Item) {
  const z = s.dist - it.at;
  it.done = true;
  s.score += 20;
  say(s, 'crate', it.x, z, it.type);
  if (it.type === 0) upgrade(s);
  else if (it.type === 1) {
    const n = Math.max(4, Math.min(20, Math.round(s.squad * 0.3)));
    setSquad(s, s.squad + n);
    say(s, 'plus', s.x, 0, n);
  } else if (it.type === 2) s.strikes = Math.min(3, s.strikes + 1);
  else for (const o of s.items) if (o.kind === 'foes' && o.born && !o.done && Math.abs(o.at - it.at) < GAP * 1.6) hurtFoes(s, o, o.max * 0.6);
}

/** The jet from the plane game comes to help. */
export function callPlane(s: Run) {
  if (s.strikes <= 0 || s.end || s.plane < 1.6) return false;
  s.strikes--;
  s.plane = 0;
  say(s, 'plane');
  return true;
}

export function step(s: Run, dt: number) {
  const size = spread(s.men.length);
  s.x += (s.tx - s.x) * (1 - Math.exp(-11 * dt));
  s.fight = Math.max(0, s.fight - dt);
  const want = s.end < 0 ? 0 : s.gate ? 15 : s.fight ? 1.5 : s.boss ? 8 : 12;
  s.speed += (want - s.speed) * (1 - Math.exp(-7 * dt));
  s.dist += s.speed * dt;

  // The army keeps its shape, and squeezes together at the edge of the road
  s.men.forEach((m, i) => {
    const [x, z] = slot(i), e = 1 - Math.exp(-(6 + (m.id % 5)) * dt);
    m.x += (Math.max(-HALF + 0.35, Math.min(HALF - 0.35, s.x + x)) - m.x) * e;
    m.z += (z - m.z) * e;
    m.s = Math.min(1, m.s + dt * 4);
  });

  // Guns
  s.cool -= dt;
  if (s.cool <= 0 && !s.end && s.men.length) {
    s.cool += 0.14;
    const streams = Math.min(6, 1 + s.gun), dmg = (dps(s.squad, s.gun) * 0.14) / streams;
    const goal = s.boss ? s.boss.x : s.items.find((it) => it.born && !it.done && (it.kind === 'foes' || (it.kind === 'crate' && Math.abs(it.x - s.x) < 3.5)) && s.dist - it.at < -3)?.x;
    for (let i = 0; i < streams; i++) {
      const m = s.men[Math.floor(s.r() * s.men.length)], to = goal === undefined ? 0 : Math.max(-7, Math.min(7, (goal - m.x) * 1.1));
      s.shots.push({ x: m.x, z: m.z - 1, vx: to + (s.r() - 0.5) * 2, dmg, big: false });
    }
    say(s, 'shot');
  }
  s.rocket -= dt;
  if (s.gun >= 4 && s.rocket <= 0 && !s.end) {
    s.rocket = 1.5 - s.gun * 0.12;
    const goal = s.boss ? s.boss.x : s.items.find((it) => it.born && !it.done && it.kind === 'foes')?.x ?? s.x;
    s.shots.push({ x: s.x, z: -size, vx: (goal - s.x) * 1.2, dmg: dps(s.squad, 1) * 0.7, big: true });
    say(s, 'rocket');
  }

  for (const it of s.items) {
    if (it.done) continue;
    let z = s.dist - it.at;
    if (z < -VIEW) break;
    if (!it.born) born(s, it);
    it.t += dt;
    it.hit -= dt;
    if (z > 14) { it.done = true; continue; }
    if (it.doors.length) {
      if (z >= -0.4 && !s.end) enter(s, it);
    } else if (it.kind === 'foes') {
      const r = spread(it.mob.length);
      if (z > -48) {
        it.at -= [4, 3, 9][it.type] * dt * (s.fight ? 0.2 : 1);
        it.x += (s.x - it.x) * dt * 0.7;
      }
      if (z > -(r + size) * 0.8 && z < 4 && Math.abs(it.x - s.x) < r + size && !s.end) {
        // Man against man
        s.fight = 0.15;
        it.at = Math.max(it.at, s.dist + (r + size) * 0.45);
        const m = mobSize(it), by = Math.min(m, Math.max(7, Math.max(m, s.squad) * 1.7) * dt), cost = it.max / it.right;
        s.debt += by * (cost > 2 ? 1.5 : 1);
        hurtFoes(s, it, by * cost);
        if (s.debt >= 1) {
          setSquad(s, s.squad - Math.floor(s.debt));
          s.debt %= 1;
        }
        say(s, 'clash', (it.x + s.x) / 2, -size * 0.7);
      }
    } else if (it.kind === 'crate') {
      if (z > -size - 0.5 && Math.abs(it.x - s.x) < size + 1) {
        it.done = true;
        say(s, 'crate', it.x, z, 9);
        strike(s, (m) => Math.abs(m.x - it.x) < 1.9);
      }
    } else if (it.kind === 'trap') {
      if (Math.abs(z) < size + 3) strike(s, (m) => {
        if (it.right <= 0) return false;
        const dz = Math.abs(m.z - z);
        const hit = it.type === 0 ? Math.hypot(m.x - sawAt(it), dz) < 1.7 : it.type === 1 ? m.x * it.x > 0.4 && dz < 1.5 : dz < 1.4 && Math.abs(m.x - Math.sin(hammer(it)) * 8.4) < 1.8;
        if (hit) it.right--;
        return hit;
      });
    } else {
      it.mob = it.mob.filter((m) => {
        if (Math.abs(z + m.z) > size * 0.8 + 0.8 || Math.abs(m.x - s.x) > size + 1) return true;
        setSquad(s, s.squad + it.right);
        say(s, 'join', m.x, z + m.z, it.right);
        s.score += 10;
        return false;
      });
      if (!it.mob.length) it.done = true;
    }
    z = s.dist - it.at;
    // What the bullets meet on the way
    if (it.done || z > -1.5) continue;
    for (const b of s.shots) {
      if (b.dmg <= 0) continue;
      if (it.kind === 'foes') {
        const r = spread(it.mob.length);
        if (b.z < z + r * 0.7 && b.z > z - r && Math.abs(b.x - it.x) < r + 0.4) {
          hurtFoes(s, it, b.dmg);
          say(s, b.big ? 'blast' : 'hit', b.x, b.z, 0);
          b.dmg = 0;
          if (it.done) break;
        }
      } else if (it.kind === 'crate' && Math.abs(b.x - it.x) < 1.7 && b.z < z + 1.2 && b.z > z - 3) {
        it.hp -= b.dmg;
        it.hit = 0.08;
        say(s, b.big ? 'blast' : 'hit', b.x, b.z, 1);
        b.dmg = 0;
        if (it.hp <= 0) { crack(s, it); break; }
      } else if (it.kind === 'charge' && b.z < z + 0.6 && b.z > z - 3) {
        const d = it.doors[b.x < 0 ? 0 : 1];
        // Every shot adds: a red door can become a green one
        if (d.live! < it.par * 0.9) d.live! += b.big ? 3 : it.par > 40 ? 2 : 1;
        it.hit = b.x < 0 ? 0.1 : 0.2;
        say(s, 'hit', b.x, b.z, 2);
        b.dmg = 0;
      }
    }
  }

  // The boss waits at the end of the road
  if (!s.boss && s.dist > s.length - 40 && !s.end) {
    const hp = Math.round(dps((s.par * 2 + s.squad) / 3, 2.2) * (11 + Math.min(8, s.stage / 15)) * (0.75 + hard(s.stage) * 0.35));
    s.boss = { type: s.stage % 10 === 0 ? 3 : (s.stage - 1) % 3, hp, max: hp, x: 0, z: -80, t: 0, cool: 3.2, hit: 0, calls: 0 };
    say(s, 'boss');
  }
  const b = s.boss;
  if (b && b.hp > 0) {
    b.t += dt;
    b.hit -= dt;
    b.z = b.t < 2.5 ? -80 + 48 * (1 - (1 - b.t / 2.5) ** 2) : Math.min(-9, b.z + dt * 0.75);
    b.x = Math.sin(b.t * 0.6) * 3.4;
    b.cool -= dt;
    if (b.cool <= 0 && !s.end) {
      const rage = b.hp < b.max / 2 ? 0.75 : 1, mode = b.calls++ % 3, add = (x: number, z: number, r: number, life: number) => s.zones.push({ x: Math.max(-6.4, Math.min(6.4, x)), z, r, t: 0, life });
      if (mode === 0) add(s.x, 0, 2.6, 1.25);
      else if (mode === 1) {
        const side = s.x < 0 ? -1 : 1;
        for (const z of [-4, 0, 4]) for (const x of [1.8, 5.4]) add(side * x, z, 2.2, 1.6);
      } else for (let i = 0; i < 3; i++) add(s.x + (i - 1) * 4.2 + (s.r() - 0.5) * 2, (s.r() - 0.5) * 3, 1.9, 1.2 + i * 0.35);
      b.cool = (2.6 - Math.min(0.9, s.stage / 120)) * rage;
      say(s, 'throw', b.x, b.z);
    }
    for (const o of s.shots) if (o.dmg > 0 && o.z < b.z + 2.4 && Math.abs(o.x - b.x) < 3.4) {
      hurtBoss(s, o.dmg);
      say(s, o.big ? 'blast' : 'hit', o.x, o.z, 3);
      o.dmg = 0;
    }
  }
  for (const o of s.zones) {
    o.t += dt;
    if (o.t < o.life) continue;
    say(s, 'boom', o.x, o.z, o.r);
    strike(s, (m) => Math.hypot(m.x - o.x, m.z - o.z) < o.r);
  }
  s.zones = s.zones.filter((o) => o.t < o.life);

  if (s.plane < 3) {
    const was = s.plane;
    s.plane += dt;
    if (was < 0.9 && s.plane >= 0.9) {
      say(s, 'bombs');
      for (const it of s.items) if (it.born && !it.done && s.dist - it.at < 0) {
        if (it.kind === 'foes') hurtFoes(s, it, it.max * 0.7);
        else if (it.kind === 'crate') crack(s, it);
      }
      hurtBoss(s, (s.boss?.max || 0) * 0.16);
    }
  }

  for (const o of s.shots) {
    o.x += o.vx * dt;
    o.z -= (o.big ? 44 : 62) * dt;
  }
  s.shots = s.shots.filter((o) => o.dmg > 0 && o.z > -66 && Math.abs(o.x) < HALF + 1);

  if (s.gate && s.dist >= s.gate) s.over = 'won';
  if (s.end < 0 && (s.end += dt) >= 0) s.over = 'lost';
}
