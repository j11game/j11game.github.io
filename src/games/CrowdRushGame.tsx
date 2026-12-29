import React, { useEffect, useRef, useState, useCallback } from 'react';
import { Play, RotateCcw, Trophy, Zap, Shield, Skull } from 'lucide-react';
import { Language } from '../types/arcade';
import { soundFx } from '../utils/audio';
import { sharp } from '../engine/sharp';
import { recordGameStats, loadGameState, saveGameState, requestExitToLobby } from '../utils/storage';
import { VictoryOverlay } from '../components/VictoryOverlay';

interface GateEntity {
  id: number;
  side: -1 | 1; // left or right lane
  z: number; // 1.0 = far horizon, 0.0 = player line
  op: 'add' | 'mul' | 'sub' | 'div' | 'gun' | 'salvo';
  val: number;
  shootable?: boolean;
  hitFlash: number;
  triggered: boolean;
}

interface EnemyEntity {
  id: number;
  x: number; // -0.9 .. 0.9
  z: number;
  hp: number;
  maxHp: number;
  speed: number;
  kind: 'grunt' | 'brute';
  hitFlash: number;
}

type BulletKind = 'bolt' | 'laser' | 'rocket' | 'gold';

interface Bullet {
  x: number;
  z: number;
  vx: number;
  speed: number;
  dmg: number;
  tier: number;
  kind: BulletKind;
  color: string;
  glow: string;
  aoe?: number;
  smokeTimer?: number;
}

interface Grenade {
  startX: number;
  startZ: number;
  targetX: number;
  targetZ: number;
  t: number; // 0..1 flight progress
  duration: number;
  dmg: number;
  aoe: number;
  color: string;
}

interface Shockwave {
  x: number;
  y: number;
  r: number;
  maxR: number;
  color: string;
  life: number;
  maxLife: number;
  lineWidth: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
  gravity?: number;
  fade?: boolean;
}

interface PopText {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

interface BossState {
  active: boolean;
  hp: number;
  maxHp: number;
  z: number;
  x: number;
  dir: number;
  hitFlash: number;
  minionTimer: number;
}

interface SavedCrowdMeta {
  bestStage: number;
  bestScore: number;
  /** Stage the player will resume on next visit (saved after every clear / defeat) */
  resumeStage?: number;
  /** Accumulated run score carried into resumeStage */
  resumeScore?: number;
}

interface WeaponTierStyle {
  level: number;
  main: string;
  glow: string;
  core: string;
  badgeBg: string;
  badgeText: string;
  labelAr: string;
  labelEn: string;
  kind: BulletKind;
}

const WEAPON_TIERS: WeaponTierStyle[] = [
  { level: 1, main: '#e0f2fe', glow: '#38bdf8', core: '#ffffff', badgeBg: 'rgba(56,189,248,0.2)', badgeText: '#bae6fd', labelAr: 'بلاستر', labelEn: 'PULSE', kind: 'bolt' },
  { level: 2, main: '#38bdf8', glow: '#0ea5e9', core: '#f0f9ff', badgeBg: 'rgba(14,165,233,0.24)', badgeText: '#7dd3fc', labelAr: 'بلازما', labelEn: 'PLASMA', kind: 'bolt' },
  { level: 3, main: '#4ade80', glow: '#16a34a', core: '#f0fdf4', badgeBg: 'rgba(34,197,94,0.24)', badgeText: '#86efac', labelAr: 'ليزر', labelEn: 'LASER', kind: 'laser' },
  { level: 4, main: '#fb923c', glow: '#ea580c', core: '#ffedd5', badgeBg: 'rgba(249,115,22,0.26)', badgeText: '#fdba74', labelAr: 'صواريخ', labelEn: 'ROCKET', kind: 'rocket' },
  { level: 5, main: '#c084fc', glow: '#9333ea', core: '#faf5ff', badgeBg: 'rgba(168,85,247,0.28)', badgeText: '#e9d5ff', labelAr: 'نوفا', labelEn: 'NOVA', kind: 'laser' },
  { level: 6, main: '#facc15', glow: '#f59e0b', core: '#ffffff', badgeBg: 'linear-gradient(135deg,#facc15,#f59e0b)', badgeText: '#1c1917', labelAr: 'دهبي 👑', labelEn: 'GOLD 👑', kind: 'gold' },
];

const getWeaponStyle = (tier: number): WeaponTierStyle =>
  WEAPON_TIERS[Math.max(0, Math.min(WEAPON_TIERS.length - 1, tier - 1))];

const LOGICAL_W = 420;
const LOGICAL_H = 620;
const PLAYER_Y = 532;
const HORIZON_Y = 112;
const BRIDGE_HALF_TOP = 54;
const BRIDGE_HALF_BOT = 186;

// Pure-math 3D perspective projection (max visual depth with zero 3D engine weight!)
function project(worldX: number, z: number): { sx: number; sy: number; sc: number } {
  const clamped = Math.max(-0.15, Math.min(1.15, z));
  const depth = 1 - clamped; // 0 = horizon, 1 = player
  const ease = Math.pow(depth, 1.45);
  const sy = HORIZON_Y + ease * (PLAYER_Y - HORIZON_Y);
  const halfW = BRIDGE_HALF_TOP + ease * (BRIDGE_HALF_BOT - BRIDGE_HALF_TOP);
  const sx = LOGICAL_W / 2 + worldX * halfW;
  const sc = 0.3 + ease * 0.7;
  return { sx, sy, sc };
}

function formatGateLabel(g: GateEntity): string {
  if (g.op === 'salvo') return '🚀×7';
  if (g.op === 'gun') return `⚡+${g.val}`;
  if (g.op === 'mul') return `×${g.val}`;
  if (g.op === 'div') return `÷${g.val}`;
  if (g.op === 'add') return `+${g.val}`;
  return `-${g.val}`;
}

function isGatePositive(g: GateEntity): boolean {
  return g.op === 'add' || g.op === 'mul' || g.op === 'gun' || g.op === 'salvo';
}

interface Props {
  lang: Language;
}

export const CrowdRushGame: React.FC<Props> = ({ lang }) => {
  const ar = lang === 'ar';
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rafRef = useRef<number>(0);

  const [meta, setMeta] = useState<SavedCrowdMeta>(() => {
    const saved = loadGameState<SavedCrowdMeta>('crowd_rush');
    return saved && saved.bestStage >= 1 ? saved : { bestStage: 1, bestScore: 0 };
  });

  // Resume exactly where the player left off (stage + run score), even after visiting other games
  const [stage, setStage] = useState(() => Math.max(1, Math.floor(meta.resumeStage || 1)));
  const resumeScoreInit = stage > 1 ? Math.max(0, Math.floor(meta.resumeScore || 0)) : 0;
  const [phase, setPhase] = useState<'ready' | 'playing' | 'won' | 'lost'>('ready');
  const [hudSquad, setHudSquad] = useState(4);
  const [hudGun, setHudGun] = useState(1);
  const [hudScore, setHudScore] = useState(resumeScoreInit);
  const [hudProg, setHudProg] = useState(0);
  const [hudBoss, setHudBoss] = useState<{ hp: number; maxHp: number } | null>(null);

  // Mutable high-FPS simulation state (zero React churn!)
  const simRef = useRef({
    running: false,
    stage: 1,
    squad: 4,
    gunTier: 1,
    score: resumeScoreInit,
    playerX: 0,
    targetX: 0,
    dist: 0,
    stageLength: 100,
    scroll: 0,
    fireTimer: 0,
    grenadeTimer: 2.0,
    rocketTimer: 1.4,
    muzzleFlash: 0,
    muzzleColor: '#38bdf8',
    boomCooldown: 0,
    gateTimer: 0,
    enemyTimer: 0,
    shake: 0,
    nextId: 1,
    time: 0,
    gates: [] as GateEntity[],
    enemies: [] as EnemyEntity[],
    bullets: [] as Bullet[],
    grenades: [] as Grenade[],
    shockwaves: [] as Shockwave[],
    particles: [] as Particle[],
    pops: [] as PopText[],
    boss: {
      active: false,
      hp: 0,
      maxHp: 0,
      z: 0.96,
      x: 0,
      dir: 1,
      hitFlash: 0,
      minionTimer: 0,
    } as BossState,
    keys: { left: false, right: false },
    dragging: false,
    hudTimer: 0,
  });

  const addPop = (worldX: number, z: number, text: string, color: string) => {
    const { sx, sy } = project(worldX, z);
    simRef.current.pops.push({ x: sx, y: sy - 20, text, color, life: 0.9, maxLife: 0.9 });
  };

  const addShockwave = (sx: number, sy: number, maxR: number, color: string, lineWidth = 4) => {
    const s = simRef.current;
    s.shockwaves.push({ x: sx, y: sy, r: 6, maxR, color, life: 0.34, maxLife: 0.34, lineWidth });
    if (s.shockwaves.length > 18) s.shockwaves.splice(0, s.shockwaves.length - 18);
  };

  const addBurst = (
    sx: number,
    sy: number,
    color: string,
    count = 8,
    speed = 150,
    gravity = 320,
    sizeBase = 3
  ) => {
    const s = simRef.current;
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = (0.35 + Math.random() * 0.75) * speed;
      s.particles.push({
        x: sx,
        y: sy,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - (gravity > 0 ? 35 : 0),
        life: 0.3 + Math.random() * 0.28,
        maxLife: 0.58,
        color,
        size: sizeBase + Math.random() * 3.8,
        gravity,
      });
    }
    if (s.particles.length > 220) s.particles.splice(0, s.particles.length - 220);
  };

  const triggerBlast = (worldX: number, z: number, radius: number, dmg: number, isGold = false) => {
    const s = simRef.current;
    const pt = project(worldX, z);
    addShockwave(pt.sx, pt.sy - 12 * pt.sc, Math.max(36, 115 * radius * pt.sc * 2.2), isGold ? '#facc15' : '#fb923c', 5);
    addBurst(pt.sx, pt.sy - 14 * pt.sc, isGold ? '#fef08a' : '#fde047', 12, 190, 260, 3.2);
    addBurst(pt.sx, pt.sy - 14 * pt.sc, isGold ? '#f59e0b' : '#f97316', 10, 140, 180, 4.2);
    addBurst(pt.sx, pt.sy - 18 * pt.sc, 'rgba(148,163,184,0.65)', 5, 70, -40, 6);
    s.shake = Math.min(13, s.shake + 5);

    if (s.boomCooldown <= 0) {
      s.boomCooldown = 0.22;
      soundFx.playBeep(110 + Math.random() * 40, 0.11, 'sawtooth');
    }

    // Damage enemies in blast radius
    for (let j = s.enemies.length - 1; j >= 0; j--) {
      const e = s.enemies[j];
      const dx = e.x - worldX;
      const dz = e.z - z;
      if (Math.hypot(dx * 0.85, dz * 1.15) <= radius) {
        e.hp -= dmg;
        e.hitFlash = 1;
        if (e.hp <= 0) {
          const ep = project(e.x, e.z);
          addBurst(ep.sx, ep.sy - 10, isGold ? '#facc15' : '#fb7185', 8, 145);
          s.enemies.splice(j, 1);
          s.score += e.kind === 'brute' ? 40 : 12;
        }
      }
    }

    // Damage boss if inside blast radius
    if (s.boss.active && Math.abs(worldX - s.boss.x) < 0.45 + radius && Math.abs(z - s.boss.z) < 0.14 + radius * 0.6) {
      s.boss.hp -= dmg;
      s.boss.hitFlash = 1;
      s.score += dmg * 2;
    }
  };

  const spawnGatePair = (stageNum: number) => {
    const s = simRef.current;
    const roll = Math.random();
    const gunChance = s.gunTier < 6 ? 0.3 : 0;

    const makeGood = (side: -1 | 1): GateEntity => {
      if (Math.random() < 0.14 && s.dist > 14) {
        return { id: s.nextId++, side, z: 1.02, op: 'salvo', val: 7, hitFlash: 0, triggered: false };
      }
      if (Math.random() < gunChance) {
        return { id: s.nextId++, side, z: 1.02, op: 'gun', val: 1, hitFlash: 0, triggered: false };
      }
      if (Math.random() < 0.42) {
        const mult = stageNum >= 3 && Math.random() < 0.3 ? 3 : 2;
        return { id: s.nextId++, side, z: 1.02, op: 'mul', val: mult, hitFlash: 0, triggered: false };
      }
      const addVal = 4 + Math.floor(Math.random() * (6 + stageNum * 2));
      return { id: s.nextId++, side, z: 1.02, op: 'add', val: addVal, hitFlash: 0, triggered: false };
    };

    const makeBad = (side: -1 | 1): GateEntity => {
      if (roll < 0.22 && s.squad > 12) {
        return { id: s.nextId++, side, z: 1.02, op: 'div', val: 2, hitFlash: 0, triggered: false };
      }
      // Shootable TikTok gate: starts negative, shooting flips it positive!
      const subVal = 3 + Math.floor(Math.random() * (5 + stageNum * 2));
      return {
        id: s.nextId++,
        side,
        z: 1.02,
        op: 'sub',
        val: subVal,
        shootable: true,
        hitFlash: 0,
        triggered: false,
      };
    };

    const goodLeft = Math.random() < 0.5;
    if (Math.random() < 0.18) {
      // Bonus double-good pair occasionally
      s.gates.push(makeGood(-1), makeGood(1));
    } else {
      s.gates.push(goodLeft ? makeGood(-1) : makeBad(-1), goodLeft ? makeBad(1) : makeGood(1));
    }
  };

  const spawnHorde = (stageNum: number, countOverride?: number) => {
    const s = simRef.current;
    const count = countOverride ?? (4 + Math.min(8, Math.floor(stageNum * 1.4)) + Math.floor(Math.random() * 4));
    const centerX = (Math.random() - 0.5) * 1.0;
    const hpBase = 1 + Math.floor((stageNum - 1) * 1.15);
    for (let i = 0; i < count; i++) {
      const spreadX = Math.max(-0.88, Math.min(0.88, centerX + (Math.random() - 0.5) * 0.65));
      const isBrute = stageNum >= 2 && i === 0 && Math.random() < 0.45;
      s.enemies.push({
        id: s.nextId++,
        x: spreadX,
        z: 0.96 + Math.random() * 0.12,
        hp: isBrute ? hpBase * 3 : hpBase,
        maxHp: isBrute ? hpBase * 3 : hpBase,
        speed: isBrute ? 0.17 : 0.22 + stageNum * 0.012,
        kind: isBrute ? 'brute' : 'grunt',
        hitFlash: 0,
      });
    }
  };

  const startStage = useCallback((nextStage: number) => {
    const s = simRef.current;
    s.stage = nextStage;
    s.running = true;
    s.squad = Math.max(4, Math.min(6, 3 + nextStage));
    s.gunTier = 1;
    if (nextStage === 1) s.score = 0;
    s.playerX = 0;
    s.targetX = 0;
    s.dist = 0;
    s.stageLength = 92 + (nextStage - 1) * 18;
    s.scroll = 0;
    s.fireTimer = 0;
    s.grenadeTimer = 1.9;
    s.rocketTimer = 1.3;
    s.muzzleFlash = 0;
    s.muzzleColor = '#38bdf8';
    s.boomCooldown = 0;
    s.gateTimer = 0.6;
    s.enemyTimer = 2.6;
    s.shake = 0;
    s.gates = [];
    s.enemies = [];
    s.bullets = [];
    s.grenades = [];
    s.shockwaves = [];
    s.particles = [];
    s.pops = [];
    s.boss = {
      active: false,
      hp: 0,
      maxHp: 0,
      z: 0.96,
      x: 0,
      dir: 1,
      hitFlash: 0,
      minionTimer: 0,
    };

    // Spawn an immediate first pair so action begins on frame 1!
    spawnGatePair(nextStage);

    setStage(nextStage);
    setHudSquad(s.squad);
    setHudGun(s.gunTier);
    setHudScore(s.score);
    setHudProg(0);
    setHudBoss(null);
    setPhase('playing');
    soundFx.playBeep(520, 0.08, 'triangle');
  }, []);

  const persistBest = useCallback((nextStage: number, nextScore: number, won: boolean) => {
    setMeta((prev) => {
      const updated: SavedCrowdMeta = {
        bestStage: Math.max(prev.bestStage, nextStage),
        bestScore: Math.max(prev.bestScore, nextScore),
        resumeStage: nextStage,
        resumeScore: nextScore,
      };
      saveGameState('crowd_rush', updated);
      return updated;
    });
    recordGameStats('crowd_rush', nextScore, won);
  }, []);

  // Main 60FPS Simulation & 3D-Perspective Renderer
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = sharp(canvas, LOGICAL_W, LOGICAL_H);
    if (!ctx) return;

    let last = performance.now();

    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const s = simRef.current;
      s.time += dt;

      if (s.running) {
        s.scroll = (s.scroll + dt * 2.1) % 1;
        s.dist = Math.min(s.stageLength, s.dist + dt * 5.2);

        // Keyboard steering
        const kbSpeed = 1.9;
        if (s.keys.left) s.targetX -= kbSpeed * dt;
        if (s.keys.right) s.targetX += kbSpeed * dt;
        s.targetX = Math.max(-0.8, Math.min(0.8, s.targetX));
        s.playerX += (s.targetX - s.playerX) * Math.min(1, dt * 14);

        // Decay screen shake, muzzle flash & boom audio cooldown
        s.shake = Math.max(0, s.shake - dt * 28);
        s.muzzleFlash = Math.max(0, s.muzzleFlash - dt * 9);
        s.boomCooldown = Math.max(0, s.boomCooldown - dt);

        const wStyle = getWeaponStyle(s.gunTier);

        // Helper for boss defeat when killed by bullets, rockets, or grenades
        const checkBossDefeated = () => {
          if (s.boss.active && s.boss.hp <= 0) {
            s.boss.active = false;
            s.enemies = [];
            s.grenades = [];
            s.score += 250 * s.stage;
            s.shake = 18;
            const bp = project(s.boss.x, s.boss.z);
            addShockwave(bp.sx, bp.sy - 36, 170, '#facc15', 7);
            addShockwave(bp.sx, bp.sy - 36, 115, '#fb7185', 5);
            addBurst(bp.sx, bp.sy - 40, '#facc15', 36, 250);
            addBurst(bp.sx, bp.sy - 40, '#fb7185', 26, 210);
            soundFx.playExplosion();
            s.running = false;
            persistBest(s.stage + 1, s.score, true);
            setHudScore(s.score);
            setHudBoss(null);
            setPhase('won');
            return true;
          }
          return false;
        };

        // Spawn gates & enemy hordes before boss arrives
        if (!s.boss.active) {
          if (s.dist < s.stageLength - 10) {
            s.gateTimer -= dt;
            if (s.gateTimer <= 0) {
              spawnGatePair(s.stage);
              s.gateTimer = 3.1;
            }
            s.enemyTimer -= dt;
            if (s.enemyTimer <= 0) {
              spawnHorde(s.stage);
              s.enemyTimer = Math.max(2.0, 3.6 - s.stage * 0.16);
            }
          } else {
            // Giant Boss marches onto the bridge!
            const bossHp = 135 + (s.stage - 1) * 110 + Math.round(s.squad * 2.5);
            s.boss = {
              active: true,
              hp: bossHp,
              maxHp: bossHp,
              z: 0.94,
              x: 0,
              dir: 1,
              hitFlash: 0,
              minionTimer: 2.2,
            };
            addPop(0, 0.72, ar ? '⚠ وحش ضخم!' : '⚠ BOSS!', '#facc15');
            soundFx.playCheck();
          }
        } else {
          // Boss movement & minion waves
          s.boss.z = Math.max(0.24, s.boss.z - dt * 0.055);
          s.boss.x += s.boss.dir * dt * (0.28 + s.stage * 0.03);
          if (s.boss.x > 0.45) s.boss.dir = -1;
          if (s.boss.x < -0.45) s.boss.dir = 1;
          s.boss.hitFlash = Math.max(0, s.boss.hitFlash - dt * 7);

          s.boss.minionTimer -= dt;
          if (s.boss.minionTimer <= 0) {
            spawnHorde(s.stage, 3 + Math.min(4, s.stage));
            s.boss.minionTimer = Math.max(2.6, 4.2 - s.stage * 0.15);
          }

          // Boss reaches squad line = heavy clash loss!
          if (s.boss.z <= 0.08) {
            s.running = false;
            soundFx.playGameOver();
            persistBest(s.stage, s.score, false);
            setPhase('lost');
          }
        }

        // Auto-fire scaled by squad count & 6-tier weapon palette!
        const fireInterval = Math.max(0.075, 0.23 - s.gunTier * 0.026);
        s.fireTimer -= dt;
        if (s.fireTimer <= 0 && s.squad > 0) {
          s.fireTimer = fireInterval;
          s.muzzleFlash = 1;
          s.muzzleColor = wStyle.main;
          const streams = Math.min(5, s.gunTier === 6 ? 5 : s.gunTier);
          const dmg = 1 + Math.floor(s.squad / 13) + Math.floor((s.gunTier - 1) * 1.15);
          for (let i = 0; i < streams; i++) {
            const offset = streams === 1 ? 0 : (i / (streams - 1) - 0.5) * (s.gunTier >= 5 ? 0.36 : 0.28);
            const isSideRocket = s.gunTier === 4 && (i === 0 || i === streams - 1);
            s.bullets.push({
              x: s.playerX + offset,
              z: 0.04,
              vx: offset * (s.gunTier >= 5 ? 0.32 : 0.24),
              speed: s.gunTier >= 6 ? 1.75 : s.gunTier === 3 || s.gunTier === 5 ? 1.68 : isSideRocket ? 1.25 : 1.48,
              dmg: isSideRocket ? dmg * 2 : s.gunTier === 6 ? Math.round(dmg * 1.5) : dmg,
              tier: s.gunTier,
              kind: isSideRocket ? 'rocket' : wStyle.kind,
              color: isSideRocket ? '#fb923c' : wStyle.main,
              glow: isSideRocket ? '#ea580c' : wStyle.glow,
              aoe: isSideRocket ? 0.22 : undefined,
              smokeTimer: 0,
            });
          }
          if (s.bullets.length > 130) s.bullets.splice(0, s.bullets.length - 130);
        }

        // Periodic heavy homing rocket volley at LV4+ (and dual golden rockets at LV6!)
        if (s.gunTier >= 4 && s.squad > 0) {
          s.rocketTimer -= dt;
          if (s.rocketTimer <= 0) {
            s.rocketTimer = s.gunTier === 6 ? 0.9 : 1.55;
            const isGold = s.gunTier === 6;
            const sides = isGold ? [-0.22, 0.22] : [Math.random() < 0.5 ? -0.18 : 0.18];
            const dmg = 5 + Math.floor(s.squad / 8) + s.gunTier * 2;
            for (const off of sides) {
              s.bullets.push({
                x: s.playerX + off,
                z: 0.04,
                vx: 0,
                speed: 1.18,
                dmg,
                tier: s.gunTier,
                kind: 'rocket',
                color: isGold ? '#facc15' : '#fb923c',
                glow: isGold ? '#f59e0b' : '#ea580c',
                aoe: isGold ? 0.3 : 0.24,
                smokeTimer: 0,
              });
            }
          }
        }

        // Auto-lobbing Grenade Bombs at LV3+ (bigger & faster at LV5/LV6!)
        if (s.gunTier >= 3 && s.squad > 0 && (s.enemies.length > 0 || s.boss.active)) {
          s.grenadeTimer -= dt;
          if (s.grenadeTimer <= 0) {
            s.grenadeTimer = Math.max(1.05, 2.5 - s.gunTier * 0.23);
            let tx = s.playerX;
            let tz = 0.58;
            if (s.boss.active) {
              tx = s.boss.x;
              tz = s.boss.z;
            } else if (s.enemies.length > 0) {
              const target = s.enemies[Math.floor(Math.random() * Math.min(4, s.enemies.length))];
              tx = target.x;
              tz = Math.max(0.28, target.z - 0.06);
            }
            const isGold = s.gunTier >= 6;
            s.grenades.push({
              startX: s.playerX,
              startZ: 0.04,
              targetX: tx,
              targetZ: tz,
              t: 0,
              duration: 0.58,
              dmg: 6 + s.gunTier * 3 + Math.floor(s.squad / 7),
              aoe: isGold ? 0.36 : s.gunTier >= 5 ? 0.31 : 0.26,
              color: isGold ? '#facc15' : s.gunTier >= 5 ? '#c084fc' : '#f97316',
            });
          }
        }

        // Update parabolic grenades
        for (let i = s.grenades.length - 1; i >= 0; i--) {
          const gr = s.grenades[i];
          gr.t += dt / gr.duration;
          if (gr.t >= 1) {
            triggerBlast(gr.targetX, gr.targetZ, gr.aoe, gr.dmg, s.gunTier >= 6);
            s.grenades.splice(i, 1);
            if (checkBossDefeated()) break;
          }
        }

        // Update bullets & check collisions with enemies, boss, and shootable gates!
        for (let i = s.bullets.length - 1; i >= 0; i--) {
          const b = s.bullets[i];
          b.z += dt * b.speed;
          b.x += b.vx * dt;

          // Gentle homing curve for rockets
          if (b.kind === 'rocket') {
            if (s.boss.active) {
              b.x += (s.boss.x - b.x) * dt * 2.2;
            } else if (s.enemies.length > 0) {
              let nearest = s.enemies[0];
              let bestDist = Math.abs(nearest.z - b.z) + Math.abs(nearest.x - b.x);
              for (let k = 1; k < s.enemies.length; k++) {
                const cand = s.enemies[k];
                if (cand.z < b.z - 0.05) continue;
                const d = Math.abs(cand.z - b.z) + Math.abs(cand.x - b.x);
                if (d < bestDist) {
                  bestDist = d;
                  nearest = cand;
                }
              }
              if (nearest.z >= b.z - 0.05) b.x += (nearest.x - b.x) * dt * 2.0;
            }
            b.smokeTimer = (b.smokeTimer ?? 0) - dt;
            if (b.smokeTimer <= 0) {
              b.smokeTimer = 0.032;
              const rp = project(b.x, b.z);
              s.particles.push({
                x: rp.sx + (Math.random() - 0.5) * 4,
                y: rp.sy - 6 * rp.sc,
                vx: (Math.random() - 0.5) * 16,
                vy: 14 + Math.random() * 16,
                life: 0.28,
                maxLife: 0.28,
                color: b.tier >= 6 ? 'rgba(253,224,71,0.75)' : 'rgba(203,213,225,0.58)',
                size: Math.max(2.5, 5.5 * rp.sc),
                gravity: -30,
              });
            }
          }

          if (b.z > 1.06) {
            s.bullets.splice(i, 1);
            continue;
          }

          let hit = false;

          // Shootable math gates (shoot red gates to turn them positive!)
          for (const g of s.gates) {
            if (!g.triggered && g.shootable && Math.abs(b.z - g.z) < 0.055) {
              const onSide = g.side === -1 ? b.x < 0 : b.x >= 0;
              if (onSide) {
                g.hitFlash = 1;
                const step = b.kind === 'rocket' ? 2 : 1;
                if (g.op === 'sub') {
                  g.val -= step;
                  if (g.val <= 0) {
                    g.op = 'add';
                    g.val = 1;
                    soundFx.playBeep(760, 0.04, 'triangle');
                  }
                } else if (g.op === 'add') {
                  g.val += step;
                }
                const pt = project(g.side * 0.48, g.z);
                addBurst(pt.sx, pt.sy - 14, g.op === 'add' ? '#4ade80' : b.color, 4, 85);
                hit = true;
                break;
              }
            }
          }
          if (hit) {
            s.bullets.splice(i, 1);
            continue;
          }

          // Boss hit
          if (s.boss.active && Math.abs(b.z - s.boss.z) < 0.095 && Math.abs(b.x - s.boss.x) < 0.42) {
            if (b.kind === 'rocket') {
              triggerBlast(b.x, s.boss.z, b.aoe ?? 0.25, b.dmg, b.tier >= 6);
            } else {
              s.boss.hp -= b.dmg;
              s.boss.hitFlash = 1;
              const pt = project(b.x, s.boss.z);
              addBurst(pt.sx, pt.sy - 36, b.color, b.kind === 'gold' ? 6 : 4, 125);
              s.score += b.dmg * 2;
            }
            hit = true;
            if (checkBossDefeated()) {
              s.bullets.splice(i, 1);
              break;
            }
          }
          if (hit) {
            s.bullets.splice(i, 1);
            continue;
          }

          // Enemy hit
          for (let j = s.enemies.length - 1; j >= 0; j--) {
            const e = s.enemies[j];
            if (Math.abs(b.z - e.z) < 0.065 && Math.abs(b.x - e.x) < (e.kind === 'brute' ? 0.17 : 0.12)) {
              hit = true;
              if (b.kind === 'rocket') {
                triggerBlast(b.x, e.z, b.aoe ?? 0.24, b.dmg, b.tier >= 6);
              } else {
                e.hp -= b.dmg;
                e.hitFlash = 1;
                const pt = project(e.x, e.z);
                addBurst(pt.sx, pt.sy - 12, b.color, b.kind === 'gold' ? 6 : 4, 105);
                if (e.hp <= 0) {
                  s.enemies.splice(j, 1);
                  s.score += e.kind === 'brute' ? 35 : 10;
                  addBurst(pt.sx, pt.sy - 10, b.kind === 'gold' ? '#facc15' : '#f43f5e', 9, 135);
                  soundFx.playBeep(260 + Math.random() * 90, 0.025, 'square');
                }
              }
              break;
            }
          }
          if (hit) s.bullets.splice(i, 1);
        }

        // Move gates & apply when player crosses them
        for (let i = s.gates.length - 1; i >= 0; i--) {
          const g = s.gates[i];
          g.z -= dt * 0.28;
          g.hitFlash = Math.max(0, g.hitFlash - dt * 6);

          if (!g.triggered && g.z <= 0.05) {
            const onSide = g.side === -1 ? s.playerX < 0 : s.playerX >= 0;
            if (onSide) {
              g.triggered = true;
              // Disable sibling gate on the same row so player gets 1 clean choice
              for (const og of s.gates) {
                if (og.id !== g.id && Math.abs(og.z - g.z) < 0.08) og.triggered = true;
              }
              const before = s.squad;
              const pp = project(s.playerX, 0.04);
              if (g.op === 'add') {
                s.squad += g.val;
                addPop(s.playerX, 0.1, `+${g.val}`, '#4ade80');
                addShockwave(pp.sx, pp.sy - 12, 58, '#4ade80', 3.5);
                soundFx.playMatch();
              } else if (g.op === 'mul') {
                s.squad = Math.min(999, s.squad * g.val);
                addPop(s.playerX, 0.1, `×${g.val}!`, '#38bdf8');
                addShockwave(pp.sx, pp.sy - 12, 74, '#38bdf8', 4.5);
                soundFx.playMatch();
              } else if (g.op === 'salvo') {
                // Fire a sweeping fan of 7 explosive rockets across the whole bridge!
                const dmg = 8 + s.gunTier * 3 + Math.floor(s.squad / 6);
                for (let k = 0; k < 7; k++) {
                  const spread = (k / 6 - 0.5) * 1.4;
                  s.bullets.push({
                    x: s.playerX + spread * 0.15,
                    z: 0.06,
                    vx: spread * 0.55,
                    speed: 1.25 + (k % 2) * 0.12,
                    dmg,
                    tier: Math.max(4, s.gunTier),
                    kind: 'rocket',
                    color: s.gunTier >= 6 ? '#facc15' : '#fb923c',
                    glow: s.gunTier >= 6 ? '#f59e0b' : '#ea580c',
                    aoe: 0.28,
                    smokeTimer: 0,
                  });
                }
                addPop(s.playerX, 0.12, ar ? '🚀 صواريخ!' : '🚀 SALVO!', '#fb923c');
                addShockwave(pp.sx, pp.sy - 12, 92, '#fb923c', 5);
                s.shake = 6;
                soundFx.playBeep(680, 0.1, 'triangle');
              } else if (g.op === 'gun') {
                s.gunTier = Math.min(6, s.gunTier + g.val);
                const ws = getWeaponStyle(s.gunTier);
                addPop(
                  s.playerX,
                  0.12,
                  s.gunTier === 6 ? (ar ? '👑 دهبي!' : '👑 GOLD!') : `LV${s.gunTier} ${ar ? ws.labelAr : ws.labelEn}!`,
                  ws.main
                );
                addShockwave(pp.sx, pp.sy - 14, s.gunTier === 6 ? 110 : 76, ws.main, s.gunTier === 6 ? 6 : 4);
                addBurst(pp.sx, pp.sy - 14, ws.main, s.gunTier === 6 ? 26 : 16, 180);
                soundFx.playMatch();
              } else if (g.op === 'sub') {
                s.squad = Math.max(0, s.squad - g.val);
                addPop(s.playerX, 0.1, `-${g.val}`, '#fb7185');
                s.shake = 7;
                soundFx.playCapture();
              } else if (g.op === 'div') {
                s.squad = Math.max(0, Math.floor(s.squad / g.val));
                addPop(s.playerX, 0.1, `÷${g.val}`, '#fb7185');
                s.shake = 9;
                soundFx.playCapture();
              }
              if (s.squad > before) s.score += (s.squad - before) * 5;
              addBurst(pp.sx, pp.sy - 14, isGatePositive(g) ? getWeaponStyle(s.gunTier).main : '#fb7185', 14, 150);

              if (s.squad <= 0) {
                s.running = false;
                soundFx.playGameOver();
                persistBest(s.stage, s.score, false);
                setPhase('lost');
              }
            }
          }

          if (g.z < -0.14) s.gates.splice(i, 1);
        }

        // Move enemies & clash with squad!
        for (let i = s.enemies.length - 1; i >= 0; i--) {
          const e = s.enemies[i];
          e.z -= dt * e.speed;
          e.hitFlash = Math.max(0, e.hitFlash - dt * 8);

          // Gentle funneling toward player as they get close
          if (e.z < 0.38) {
            e.x += (s.playerX - e.x) * dt * 1.4;
          }

          if (e.z <= 0.05) {
            const dist = Math.abs(e.x - s.playerX);
            if (dist < 0.45) {
              const loss = e.kind === 'brute' ? 3 : 1;
              s.squad = Math.max(0, s.squad - loss);
              s.shake = Math.min(12, s.shake + 4);
              const pt = project(e.x, 0.04);
              addBurst(pt.sx, pt.sy - 10, '#fb7185', 8, 120);
              soundFx.playBeep(170, 0.04, 'sawtooth');
            }
            s.enemies.splice(i, 1);
            if (s.squad <= 0) {
              s.running = false;
              soundFx.playGameOver();
              persistBest(s.stage, s.score, false);
              setPhase('lost');
              break;
            }
          }
        }

        // Sync HUD ~10x/sec (keeps React ultra-light!)
        s.hudTimer -= dt;
        if (s.hudTimer <= 0) {
          s.hudTimer = 0.09;
          setHudSquad(s.squad);
          setHudGun(s.gunTier);
          setHudScore(s.score);
          setHudProg(Math.min(100, Math.round((s.dist / s.stageLength) * 100)));
          setHudBoss(s.boss.active ? { hp: Math.max(0, s.boss.hp), maxHp: s.boss.maxHp } : null);
        }
      }

      // Shockwaves, particles & floating texts update even during end burst!
      for (let i = s.shockwaves.length - 1; i >= 0; i--) {
        const sw = s.shockwaves[i];
        sw.life -= dt;
        const p = 1 - Math.max(0, sw.life / sw.maxLife);
        sw.r = 6 + p * sw.maxR;
        if (sw.life <= 0) s.shockwaves.splice(i, 1);
      }
      for (let i = s.particles.length - 1; i >= 0; i--) {
        const p = s.particles[i];
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += (p.gravity ?? 320) * dt;
        p.life -= dt;
        if (p.life <= 0) s.particles.splice(i, 1);
      }
      for (let i = s.pops.length - 1; i >= 0; i--) {
        const pop = s.pops[i];
        pop.y -= 48 * dt;
        pop.life -= dt;
        if (pop.life <= 0) s.pops.splice(i, 1);
      }

      // === RENDER ===
      ctx.save();
      if (s.shake > 0.2) {
        ctx.translate((Math.random() - 0.5) * s.shake, (Math.random() - 0.5) * s.shake);
      }

      // Vibrant sunlit 3D sky backdrop
      const sky = ctx.createLinearGradient(0, 0, 0, HORIZON_Y + 40);
      sky.addColorStop(0, '#0f172a');
      sky.addColorStop(0.58, '#1e3a5f');
      sky.addColorStop(1, '#38bdf8');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);

      // Subtle glowing horizon sun
      const sun = ctx.createRadialGradient(LOGICAL_W / 2, HORIZON_Y, 8, LOGICAL_W / 2, HORIZON_Y, 120);
      sun.addColorStop(0, 'rgba(254,240,138,0.8)');
      sun.addColorStop(0.35, 'rgba(56,189,248,0.28)');
      sun.addColorStop(1, 'rgba(56,189,248,0)');
      ctx.fillStyle = sun;
      ctx.fillRect(0, 0, LOGICAL_W, HORIZON_Y + 110);

      // Void side abyss below horizon
      ctx.fillStyle = '#09111f';
      ctx.fillRect(0, HORIZON_Y, LOGICAL_W, LOGICAL_H - HORIZON_Y);

      // 3D Bridge Deck
      const pBL = project(-1, 0);
      const pBR = project(1, 0);
      const pTL = project(-1, 1);
      const pTR = project(1, 1);
      const deckGrad = ctx.createLinearGradient(0, HORIZON_Y, 0, LOGICAL_H);
      deckGrad.addColorStop(0, '#334155');
      deckGrad.addColorStop(0.45, '#475569');
      deckGrad.addColorStop(1, '#1e293b');
      ctx.fillStyle = deckGrad;
      ctx.beginPath();
      ctx.moveTo(pTL.sx, pTL.sy);
      ctx.lineTo(pTR.sx, pTR.sy);
      ctx.lineTo(LOGICAL_W, LOGICAL_H);
      ctx.lineTo(0, LOGICAL_H);
      ctx.closePath();
      ctx.fill();

      // Side curb rails
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(pTL.sx, pTL.sy);
      ctx.lineTo(pBL.sx - 28, LOGICAL_H);
      ctx.moveTo(pTR.sx, pTR.sy);
      ctx.lineTo(pBR.sx + 28, LOGICAL_H);
      ctx.stroke();

      // Scrolling center dashes
      for (let i = 0; i < 9; i++) {
        const z1 = ((i + (1 - s.scroll)) / 9);
        const z2 = Math.max(0, z1 - 0.055);
        const a = project(0, z1);
        const b = project(0, z2);
        ctx.strokeStyle = 'rgba(255,255,255,0.28)';
        ctx.lineWidth = Math.max(1.5, 4.5 * a.sc);
        ctx.beginPath();
        ctx.moveTo(a.sx, a.sy);
        ctx.lineTo(b.sx, b.sy);
        ctx.stroke();
      }

      // Draw Math Gates back-to-front
      const sortedGates = [...s.gates].filter((g) => !g.triggered).sort((a, b) => b.z - a.z);
      for (const g of sortedGates) {
        const L = project(g.side === -1 ? -0.96 : 0.03, g.z);
        const R = project(g.side === -1 ? -0.03 : 0.96, g.z);
        const w = R.sx - L.sx;
        const h = Math.max(18, 66 * L.sc);
        const pos = isGatePositive(g);
        const isGun = g.op === 'gun';
        const isSalvo = g.op === 'salvo';

        ctx.save();
        // Translucent glowing barrier panel
        ctx.fillStyle = g.hitFlash > 0.2
          ? 'rgba(255,255,255,0.85)'
          : isSalvo
            ? 'rgba(249,115,22,0.48)'
            : isGun
              ? 'rgba(250,204,21,0.44)'
              : pos
                ? 'rgba(34,197,94,0.38)'
                : 'rgba(239,68,68,0.42)';
        ctx.strokeStyle = isSalvo ? '#fb923c' : isGun ? '#fde047' : pos ? '#4ade80' : '#fb7185';
        ctx.lineWidth = Math.max(1.5, 3 * L.sc);
        ctx.beginPath();
        ctx.roundRect(L.sx, L.sy - h, w, h, Math.max(4, 10 * L.sc));
        ctx.fill();
        ctx.stroke();

        // Top gloss bar
        ctx.fillStyle = 'rgba(255,255,255,0.3)';
        ctx.fillRect(L.sx + 4, L.sy - h + 3, Math.max(0, w - 8), Math.max(2, h * 0.2));

        // Crisp big math label
        ctx.fillStyle = '#ffffff';
        ctx.shadowColor = 'rgba(0,0,0,0.85)';
        ctx.shadowBlur = 4;
        ctx.font = `900 ${Math.max(10, Math.round(28 * L.sc))}px system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(formatGateLabel(g), L.sx + w / 2, L.sy - h * 0.5);
        ctx.restore();
      }

      // Draw Giant Boss
      if (s.boss.active) {
        const bp = project(s.boss.x, s.boss.z);
        const br = 44 * bp.sc;
        // Shadow
        ctx.fillStyle = 'rgba(0,0,0,0.45)';
        ctx.beginPath();
        ctx.ellipse(bp.sx, bp.sy + 4, br * 1.15, br * 0.36, 0, 0, Math.PI * 2);
        ctx.fill();
        // Bobbing stomp
        const bob = Math.abs(Math.sin(s.time * 6)) * 8 * bp.sc;
        const bodyCol = s.boss.hitFlash > 0.2 ? '#ffffff' : '#be123c';
        ctx.fillStyle = bodyCol;
        ctx.beginPath();
        ctx.roundRect(bp.sx - br, bp.sy - br * 2.1 - bob, br * 2, br * 2, br * 0.55);
        ctx.fill();
        ctx.strokeStyle = '#fda4af';
        ctx.lineWidth = Math.max(2, 3.5 * bp.sc);
        ctx.stroke();

        // Horns
        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.moveTo(bp.sx - br * 0.65, bp.sy - br * 1.95 - bob);
        ctx.lineTo(bp.sx - br * 1.05, bp.sy - br * 2.6 - bob);
        ctx.lineTo(bp.sx - br * 0.25, bp.sy - br * 2.05 - bob);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(bp.sx + br * 0.65, bp.sy - br * 1.95 - bob);
        ctx.lineTo(bp.sx + br * 1.05, bp.sy - br * 2.6 - bob);
        ctx.lineTo(bp.sx + br * 0.25, bp.sy - br * 2.05 - bob);
        ctx.fill();

        // Glowing angry eyes
        ctx.fillStyle = '#fde047';
        ctx.beginPath();
        ctx.arc(bp.sx - br * 0.35, bp.sy - br * 1.3 - bob, br * 0.18, 0, Math.PI * 2);
        ctx.arc(bp.sx + br * 0.35, bp.sy - br * 1.3 - bob, br * 0.18, 0, Math.PI * 2);
        ctx.fill();

        // HP bar directly over Boss
        const bw = br * 2.2;
        const bh = Math.max(6, 10 * bp.sc);
        ctx.fillStyle = 'rgba(0,0,0,0.65)';
        ctx.fillRect(bp.sx - bw / 2, bp.sy - br * 2.95 - bob, bw, bh);
        ctx.fillStyle = '#facc15';
        ctx.fillRect(
          bp.sx - bw / 2,
          bp.sy - br * 2.95 - bob,
          bw * Math.max(0, s.boss.hp / s.boss.maxHp),
          bh
        );
      }

      // Draw Enemies back-to-front
      const sortedEnemies = [...s.enemies].sort((a, b) => b.z - a.z);
      for (const e of sortedEnemies) {
        const ep = project(e.x, e.z);
        const rad = (e.kind === 'brute' ? 14 : 9.5) * ep.sc;
        const bob = Math.abs(Math.sin(s.time * 12 + e.id)) * 4 * ep.sc;
        // Shadow
        ctx.fillStyle = 'rgba(0,0,0,0.36)';
        ctx.beginPath();
        ctx.ellipse(ep.sx, ep.sy + 2, rad * 0.9, rad * 0.38, 0, 0, Math.PI * 2);
        ctx.fill();
        // Body
        ctx.fillStyle = e.hitFlash > 0.2 ? '#ffffff' : e.kind === 'brute' ? '#9f1239' : '#ef4444';
        ctx.beginPath();
        ctx.arc(ep.sx, ep.sy - rad - bob, rad, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#fecaca';
        ctx.lineWidth = Math.max(1, 1.5 * ep.sc);
        ctx.stroke();
        // Eyes
        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.arc(ep.sx - rad * 0.3, ep.sy - rad * 1.15 - bob, rad * 0.16, 0, Math.PI * 2);
        ctx.arc(ep.sx + rad * 0.3, ep.sy - rad * 1.15 - bob, rad * 0.16, 0, Math.PI * 2);
        ctx.fill();
      }

      // Draw Projectiles (bolts, glowing lasers, homing rockets with flames, golden star cannons!)
      for (const b of s.bullets) {
        const bp = project(b.x, b.z);
        const tail = project(b.x - b.vx * 0.04, Math.max(0.02, b.z - 0.065));
        const sc = bp.sc;

        ctx.save();
        if (b.kind === 'rocket') {
          // Flickering exhaust flame
          const rLen = Math.max(10, 22 * sc);
          const rWid = Math.max(4, 7 * sc);
          const flame = (0.7 + Math.random() * 0.5) * rLen * 0.7;
          ctx.fillStyle = b.tier >= 6 ? '#fef08a' : '#f97316';
          ctx.shadowColor = b.glow;
          ctx.shadowBlur = 12;
          ctx.beginPath();
          ctx.moveTo(bp.sx - rWid * 0.55, bp.sy - 10 * sc + rLen * 0.4);
          ctx.lineTo(bp.sx, bp.sy - 10 * sc + rLen * 0.4 + flame);
          ctx.lineTo(bp.sx + rWid * 0.55, bp.sy - 10 * sc + rLen * 0.4);
          ctx.closePath();
          ctx.fill();

          // Fins
          ctx.fillStyle = b.tier >= 6 ? '#d97706' : '#dc2626';
          ctx.beginPath();
          ctx.moveTo(bp.sx - rWid * 1.15, bp.sy - 10 * sc + rLen * 0.45);
          ctx.lineTo(bp.sx, bp.sy - 10 * sc + rLen * 0.05);
          ctx.lineTo(bp.sx + rWid * 1.15, bp.sy - 10 * sc + rLen * 0.45);
          ctx.closePath();
          ctx.fill();

          // Rocket body + bright nose cone
          ctx.fillStyle = b.tier >= 6 ? '#facc15' : '#f8fafc';
          ctx.beginPath();
          ctx.roundRect(bp.sx - rWid * 0.55, bp.sy - 10 * sc - rLen * 0.35, rWid * 1.1, rLen * 0.8, 3);
          ctx.fill();
          ctx.fillStyle = b.tier >= 6 ? '#ffffff' : '#ef4444';
          ctx.beginPath();
          ctx.arc(bp.sx, bp.sy - 10 * sc - rLen * 0.35, rWid * 0.58, Math.PI, 0);
          ctx.fill();
        } else if (b.kind === 'gold') {
          // Radiant golden energy trail + blazing diamond star bolt!
          ctx.strokeStyle = 'rgba(250,204,21,0.55)';
          ctx.lineWidth = Math.max(3, 8 * sc);
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(tail.sx, tail.sy - 10 * tail.sc);
          ctx.lineTo(bp.sx, bp.sy - 10 * sc);
          ctx.stroke();

          ctx.shadowColor = '#facc15';
          ctx.shadowBlur = 14;
          const dr = Math.max(5, 11 * sc);
          ctx.fillStyle = '#facc15';
          ctx.beginPath();
          ctx.moveTo(bp.sx, bp.sy - 10 * sc - dr * 1.45);
          ctx.lineTo(bp.sx + dr * 0.72, bp.sy - 10 * sc);
          ctx.lineTo(bp.sx, bp.sy - 10 * sc + dr * 0.9);
          ctx.lineTo(bp.sx - dr * 0.72, bp.sy - 10 * sc);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(bp.sx, bp.sy - 10 * sc - dr * 0.15, dr * 0.35, 0, Math.PI * 2);
          ctx.fill();
        } else if (b.kind === 'laser') {
          // High-speed glowing laser streak
          ctx.shadowColor = b.glow;
          ctx.shadowBlur = 11;
          ctx.strokeStyle = b.color;
          ctx.lineWidth = Math.max(3, 6.5 * sc);
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(tail.sx, tail.sy - 10 * tail.sc);
          ctx.lineTo(bp.sx, bp.sy - 10 * sc);
          ctx.stroke();
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = Math.max(1.2, 2.5 * sc);
          ctx.beginPath();
          ctx.moveTo((tail.sx + bp.sx) * 0.5, (tail.sy + bp.sy) * 0.5 - 10 * sc);
          ctx.lineTo(bp.sx, bp.sy - 10 * sc);
          ctx.stroke();
        } else {
          // Tapered plasma/pulse bolt with crisp white core
          ctx.strokeStyle = b.glow;
          ctx.globalAlpha = 0.45;
          ctx.lineWidth = Math.max(2, 5 * sc);
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(tail.sx, tail.sy - 10 * tail.sc);
          ctx.lineTo(bp.sx, bp.sy - 10 * sc);
          ctx.stroke();
          ctx.globalAlpha = 1;

          const r = Math.max(2.6, (4.2 + b.tier * 0.75) * sc);
          ctx.fillStyle = b.color;
          ctx.shadowColor = b.glow;
          ctx.shadowBlur = 10;
          ctx.beginPath();
          ctx.ellipse(bp.sx, bp.sy - 10 * sc, r * 0.72, r * 1.85, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(bp.sx, bp.sy - 11.5 * sc, r * 0.35, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // Draw Parabolic Lobbing Grenades (with ground landing shadow & lit spark fuse!)
      for (const gr of s.grenades) {
        const wx = gr.startX + (gr.targetX - gr.startX) * gr.t;
        const wz = gr.startZ + (gr.targetZ - gr.startZ) * gr.t;
        const gp = project(wx, wz);
        const arcH = Math.sin(gr.t * Math.PI) * 115;
        const targetPt = project(gr.targetX, gr.targetZ);

        // Landing danger ring
        ctx.save();
        ctx.strokeStyle = gr.color;
        ctx.globalAlpha = 0.4 + gr.t * 0.4;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(targetPt.sx, targetPt.sy, 22 * targetPt.sc, 9 * targetPt.sc, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();

        // Ground shadow under flying grenade
        ctx.fillStyle = 'rgba(0,0,0,0.35)';
        ctx.beginPath();
        ctx.ellipse(gp.sx, gp.sy + 2, 7 * gp.sc, 3 * gp.sc, 0, 0, Math.PI * 2);
        ctx.fill();

        // Bomb body
        const gx = gp.sx;
        const gy = gp.sy - 10 - arcH;
        ctx.fillStyle = '#1e293b';
        ctx.strokeStyle = gr.color;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(gx, gy, Math.max(5.5, 8.5 * gp.sc), 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        // Flashing fuse spark
        ctx.fillStyle = Math.random() < 0.5 ? '#ffffff' : '#facc15';
        ctx.beginPath();
        ctx.arc(gx + 3, gy - 7, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }

      // Draw Hero Squad (up to 42 sculpted running soldiers with weapon-tier colors & LV6 golden halo!)
      const visible = Math.min(42, s.squad);
      const sqCenter = project(s.playerX, 0.02);
      const activeW = getWeaponStyle(s.gunTier);

      // Radiant golden aura ring beneath the squad when hitting LV6 Golden Cannon!
      if (s.gunTier >= 6 && s.squad > 0) {
        ctx.save();
        const aura = ctx.createRadialGradient(sqCenter.sx, sqCenter.sy - 6, 8, sqCenter.sx, sqCenter.sy - 6, 68);
        aura.addColorStop(0, 'rgba(250,204,21,0.55)');
        aura.addColorStop(0.55, 'rgba(245,158,11,0.2)');
        aura.addColorStop(1, 'rgba(245,158,11,0)');
        ctx.fillStyle = aura;
        ctx.beginPath();
        ctx.ellipse(sqCenter.sx, sqCenter.sy - 4, 72, 28, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(254,240,138,0.85)';
        ctx.lineWidth = 2.5;
        ctx.setLineDash([8, 6]);
        ctx.lineDashOffset = -s.time * 40;
        ctx.beginPath();
        ctx.ellipse(sqCenter.sx, sqCenter.sy - 2, 54, 20, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Muzzle flash glow in front of squad on volley
      if (s.muzzleFlash > 0.05 && s.squad > 0) {
        ctx.save();
        ctx.globalAlpha = s.muzzleFlash * 0.65;
        const mf = ctx.createRadialGradient(sqCenter.sx, sqCenter.sy - 26, 2, sqCenter.sx, sqCenter.sy - 26, 36);
        mf.addColorStop(0, '#ffffff');
        mf.addColorStop(0.45, s.muzzleColor);
        mf.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = mf;
        ctx.beginPath();
        ctx.arc(sqCenter.sx, sqCenter.sy - 26, 36, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      for (let i = visible - 1; i >= 0; i--) {
        const ring = i === 0 ? 0 : Math.floor((Math.sqrt(i * 4 + 1) - 1) / 2) + 1;
        const angle = i * 2.39996;
        const spread = ring * 13;
        const sx = sqCenter.sx + Math.cos(angle) * spread * 1.15;
        const sy = sqCenter.sy + Math.sin(angle) * spread * 0.42;
        const bob = Math.abs(Math.sin(s.time * 14 + i * 0.7)) * 4;
        // Shadow
        ctx.fillStyle = 'rgba(0,0,0,0.4)';
        ctx.beginPath();
        ctx.ellipse(sx, sy + 2, 8, 3.2, 0, 0, Math.PI * 2);
        ctx.fill();
        // Soldier body & glossy helmet (golden trim at LV6!)
        ctx.fillStyle = i === 0 || s.gunTier >= 6 ? '#facc15' : '#38bdf8';
        ctx.beginPath();
        ctx.arc(sx, sy - 10 - bob, i === 0 ? 9.5 : 7.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = s.gunTier >= 6 ? '#fffbeb' : '#e0f2fe';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        // Visor highlight
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(sx - 4, sy - 13 - bob, 8, 3);
        // Upgraded blaster barrel colored by weapon tier!
        ctx.fillStyle = activeW.main;
        ctx.fillRect(sx + 4.5, sy - 14 - bob, s.gunTier >= 4 ? 5 : 4, s.gunTier >= 4 ? 8 : 6);
      }

      // Bold Squad Count Pill directly over the squad!
      if (s.squad > 0) {
        const py = sqCenter.sy - 46;
        ctx.fillStyle = s.gunTier >= 6 ? '#ca8a04' : '#0284c7';
        ctx.strokeStyle = s.gunTier >= 6 ? '#fef08a' : '#e0f2fe';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(sqCenter.sx - 28, py - 14, 56, 26, 13);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.font = '900 15px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(s.squad), sqCenter.sx, py - 1);
      }

      // Shockwave rings
      for (const sw of s.shockwaves) {
        const alpha = Math.max(0, sw.life / sw.maxLife);
        ctx.save();
        ctx.globalAlpha = alpha * 0.9;
        ctx.strokeStyle = sw.color;
        ctx.lineWidth = sw.lineWidth * alpha;
        ctx.beginPath();
        ctx.ellipse(sw.x, sw.y, sw.r, sw.r * 0.56, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Particles
      for (const p of s.particles) {
        ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // Floating Popups
      for (const pop of s.pops) {
        ctx.globalAlpha = Math.max(0, pop.life / pop.maxLife);
        ctx.font = '900 22px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.strokeStyle = 'rgba(0,0,0,0.85)';
        ctx.lineWidth = 4;
        ctx.strokeText(pop.text, pop.x, pop.y);
        ctx.fillStyle = pop.color;
        ctx.fillText(pop.text, pop.x, pop.y);
      }
      ctx.globalAlpha = 1;

      ctx.restore();
      rafRef.current = requestAnimationFrame(loop);
    };

    rafRef.current = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafRef.current);
  }, [ar, persistBest]);

  // Keyboard bindings
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') simRef.current.keys.left = true;
      if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') simRef.current.keys.right = true;
    };
    const up = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') simRef.current.keys.left = false;
      if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') simRef.current.keys.right = false;
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, []);

  const steerFromClientX = (clientX: number) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    const norm = (clientX - rect.left) / rect.width; // 0..1
    simRef.current.targetX = Math.max(-0.8, Math.min(0.8, (norm - 0.5) * 2.0));
  };

  return (
    <div className="w-full max-w-md mx-auto flex flex-col items-center gap-2.5 select-none" dir={ar ? 'rtl' : 'ltr'}>
      {/* Crisp HUD Strip */}
      <div className="arcade-panel w-full rounded-2xl px-3 py-2 flex items-center justify-between gap-2 text-xs font-extrabold">
        <div className="flex items-center gap-2">
          <span className="arcade-well px-2.5 py-1 rounded-xl font-num flex items-center gap-1" style={{ color: 'var(--arcade-cool)' }}>
            <Shield className="w-3.5 h-3.5" />
            {hudSquad}
          </span>
          {(() => {
            const ws = getWeaponStyle(hudGun);
            return (
              <span
                className="px-2.5 py-1 rounded-xl font-num flex items-center gap-1 border"
                style={{
                  background: ws.badgeBg,
                  color: ws.badgeText,
                  borderColor: ws.main,
                }}
              >
                <Zap className="w-3.5 h-3.5" />
                <span>{hudGun >= 6 ? (ar ? ws.labelAr : ws.labelEn) : `LV${hudGun}`}</span>
              </span>
            );
          })()}
        </div>

        {/* Stage progress to Boss */}
        <div className="flex-1 mx-1 flex flex-col gap-1" dir="ltr">
          <div className="flex items-center justify-between text-[10px] opacity-80 font-num">
            <span>{ar ? `مرحلة ${stage}` : `STG ${stage}`}</span>
            <Skull className="w-3 h-3 text-rose-400" />
          </div>
          <div className="h-2 rounded-full bg-black/40 overflow-hidden">
            <div
              className="h-full rounded-full transition-all duration-100"
              style={{
                width: `${hudBoss ? 100 : hudProg}%`,
                background: hudBoss
                  ? 'linear-gradient(90deg, #f43f5e, #facc15)'
                  : 'linear-gradient(90deg, #38bdf8, #4ade80)',
              }}
            />
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <span className="arcade-well px-2.5 py-1 rounded-xl font-num flex items-center gap-1">
            <Trophy className="w-3.5 h-3.5" style={{ color: 'var(--arcade-primary)' }} />
            {hudScore}
          </span>
          <button
            type="button"
            onClick={() => startStage(stage)}
            className="arcade-btn p-1.5 rounded-xl"
            aria-label="Restart"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* 3D Perspective Action Stage */}
      <div className="relative w-full aspect-[420/620] max-w-[390px] rounded-3xl overflow-hidden shadow-2xl border-2 border-[var(--arcade-border-strong)] touch-none">
        <canvas
          ref={canvasRef}
          width={LOGICAL_W}
          height={LOGICAL_H}
          className="w-full h-full block cursor-ew-resize"
          onPointerDown={(e) => {
            simRef.current.dragging = true;
            steerFromClientX(e.clientX);
          }}
          onPointerMove={(e) => {
            if (simRef.current.dragging) steerFromClientX(e.clientX);
          }}
          onPointerUp={() => {
            simRef.current.dragging = false;
          }}
          onPointerCancel={() => {
            simRef.current.dragging = false;
          }}
          onPointerLeave={() => {
            simRef.current.dragging = false;
          }}
        />

        {/* Ready Start Overlay */}
        {phase === 'ready' && (
          <div className="absolute inset-0 bg-black/45 backdrop-blur-[2px] flex flex-col items-center justify-center p-5 text-center gap-4">
            <div className="text-3xl font-black tracking-tight text-white drop-shadow-lg">
              {ar ? 'هجوم الجيش ×2' : 'SQUAD RUSH ×2'}
            </div>
            <div className="flex items-center gap-2 text-xs font-black" dir="ltr">
              <span className="px-3 py-1 rounded-full bg-emerald-500 text-white">×2 / +10</span>
              <span className="px-3 py-1 rounded-full bg-amber-400 text-slate-950">⚡ +GUN</span>
              <span className="px-3 py-1 rounded-full bg-rose-500 text-white">-4 / ÷2</span>
            </div>
            <button
              type="button"
              onClick={() => startStage(stage)}
              className="arcade-btn-primary px-9 py-3.5 rounded-2xl text-base font-black flex items-center gap-2 shadow-2xl active:scale-95 transition-transform"
            >
              <Play className="w-5 h-5 fill-current" />
              <span>
                {stage > 1
                  ? ar
                    ? `كمّل المرحلة ${stage}`
                    : `Continue Stage ${stage}`
                  : ar
                    ? 'ابدأ الجري!'
                    : 'PLAY'}
              </span>
            </button>
            {stage > 1 && (
              <div className="flex flex-col items-center gap-1.5">
                <span className="text-[11px] font-black text-emerald-300">
                  {ar
                    ? `💾 تقدمك محفوظ · النقاط ${hudScore || resumeScoreInit}`
                    : `💾 Progress saved · Score ${hudScore || resumeScoreInit}`}
                </span>
                <button
                  type="button"
                  onClick={() => startStage(1)}
                  className="text-[11px] font-bold text-white/70 underline underline-offset-2 cursor-pointer"
                >
                  {ar ? 'ابدأ من المرحلة 1' : 'Restart from Stage 1'}
                </button>
              </div>
            )}
            <p className="text-[11px] text-white/80 font-bold">
              {ar ? `أعلى مرحلة: ${meta.bestStage} · اسحب يميناً ويساراً للتحكم` : `Best Stage: ${meta.bestStage} · Drag left & right`}
            </p>
          </div>
        )}

        {/* Defeat Modal */}
        {phase === 'lost' && (
          <div className="absolute inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center p-5">
            <div className="arcade-mother-board rounded-3xl p-6 max-w-xs w-full text-center space-y-4">
              <Skull className="w-12 h-12 mx-auto text-rose-400" />
              <h3 className="text-xl font-black">{ar ? 'انهزم الجيش!' : 'SQUAD DEFEATED'}</h3>
              <p className="text-xs arcade-muted font-num">
                {ar ? `المرحلة ${stage} · النقاط ${hudScore}` : `Stage ${stage} · Score ${hudScore}`}
              </p>
              <button
                type="button"
                onClick={() => startStage(stage)}
                className="arcade-btn-primary w-full py-3 rounded-2xl text-sm font-black"
              >
                {ar ? 'إعادة المحاولة' : 'Try Again'}
              </button>
              <button
                type="button"
                onClick={requestExitToLobby}
                className="arcade-btn w-full py-2.5 rounded-2xl text-xs font-extrabold"
              >
                {ar ? `💾 احفظ المرحلة ${stage} وارجع للقائمة` : `💾 Save Stage ${stage} & Exit`}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Stage Clear / Boss Defeated Finale */}
      {phase === 'won' && (
        <VictoryOverlay
          gameId="crowd_rush"
          headline={ar ? `سحقت الوحش! ★` : `BOSS DEFEATED! ★`}
          subline={ar ? `المرحلة ${stage} مكتملة` : `Stage ${stage} Cleared`}
          score={hudScore}
          onReplay={() => startStage(stage + 1)}
          replayLabel={ar ? `المرحلة ${stage + 1} ←` : `Stage ${stage + 1} →`}
          secondaryAction={{
            label: ar
              ? `💾 احفظ (المرحلة ${stage + 1} جاهزة) وارجع للقائمة`
              : `💾 Save (Stage ${stage + 1} ready) & Exit`,
            onClick: requestExitToLobby,
          }}
        />
      )}
    </div>
  );
};
