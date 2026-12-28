import React, { useState, useEffect, useCallback, useRef } from 'react';
import { soundFx } from '../utils/audio';
import { saveGameState, loadGameState, recordGameStats } from '../utils/storage';
import { Play, Pause, RotateCcw, Trophy, Shield, Flame, Zap, Bomb } from 'lucide-react';
import { VirtualGamepad } from '../components/VirtualGamepad';
import { Language } from '../types/arcade';
import { VictoryOverlay } from '../components/VictoryOverlay';

interface Bullet {
  id: number;
  x: number;
  y: number;
  isEnemy: boolean;
}

interface Enemy {
  id: number;
  type: 'fighter' | 'interceptor' | 'cruiser';
  x: number;
  y: number;
  hp: number;
  speed: number;
  scoreVal: number;
}

interface PowerUp {
  id: number;
  type: 'fuel' | 'power' | 'bomb' | 'shield';
  x: number;
  y: number;
}

interface Particle {
  id: number;
  x: number;
  y: number;
  life: number;
}

interface PlaneShooterState {
  playerX: number;
  playerY: number;
  bullets: Bullet[];
  enemies: Enemy[];
  powerups: PowerUp[];
  particles: Particle[];
  score: number;
  sector: number;
  shields: number;
  fuel: number;
  weaponLevel: number;
  bombs: number;
  isGameOver: boolean;
  isPaused: boolean;
}

const WIDTH = 25;
const HEIGHT = 30;

// Ultra-lightweight inline SVG fighter sprites synced to theme CSS variables (zero image files, zero emojis)
const PlayerJetSprite: React.FC = () => (
  <svg viewBox="0 0 36 40" className="w-8 h-9 block" aria-hidden="true">
    {/* Afterburner flame */}
    <polygon points="14,31 18,39 22,31" fill="var(--arcade-warn)" opacity="0.9" />
    {/* Main delta wings */}
    <polygon
      points="18,2 23,14 34,25 32,29 22,25 20,31 16,31 14,25 4,29 2,25 13,14"
      fill="var(--arcade-primary)"
      stroke="var(--arcade-bg)"
      strokeWidth="1.2"
      strokeLinejoin="round"
    />
    {/* Wing stripes */}
    <line x1="8" y1="22" x2="12" y2="25" stroke="var(--arcade-primary-ink)" strokeWidth="1.6" strokeLinecap="round" />
    <line x1="28" y1="22" x2="24" y2="25" stroke="var(--arcade-primary-ink)" strokeWidth="1.6" strokeLinecap="round" />
    {/* Glass cockpit canopy */}
    <ellipse cx="18" cy="14" rx="2.6" ry="5.5" fill="var(--arcade-primary-ink)" />
    <ellipse cx="17.2" cy="12.5" rx="0.9" ry="2.6" fill="var(--arcade-accent)" opacity="0.85" />
  </svg>
);

const EnemySprite: React.FC<{ type: Enemy['type'] }> = ({ type }) => {
  if (type === 'fighter') {
    return (
      <svg viewBox="0 0 30 30" className="w-6 h-6 block" aria-hidden="true">
        <polygon
          points="15,27 20,16 28,9 26,5 18,9 15,3 12,9 4,5 2,9 10,16"
          fill="var(--arcade-danger)"
          stroke="var(--arcade-bg)"
          strokeWidth="1.1"
          strokeLinejoin="round"
        />
        <circle cx="15" cy="14" r="2.6" fill="var(--arcade-bg)" />
      </svg>
    );
  }
  if (type === 'interceptor') {
    return (
      <svg viewBox="0 0 32 32" className="w-7 h-7 block" aria-hidden="true">
        <polygon
          points="16,30 22,19 31,14 29,6 20,10 16,2 12,10 3,6 1,14 10,19"
          fill="var(--arcade-warn)"
          stroke="var(--arcade-bg)"
          strokeWidth="1.2"
          strokeLinejoin="round"
        />
        <rect x="13" y="12" width="6" height="8" rx="2" fill="var(--arcade-bg)" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 38 34" className="w-8 h-7 block" aria-hidden="true">
      <polygon
        points="19,32 28,24 36,14 33,5 24,8 19,2 14,8 5,5 2,14 10,24"
        fill="var(--arcade-accent)"
        stroke="var(--arcade-danger)"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <circle cx="19" cy="16" r="4.5" fill="var(--arcade-danger)" />
      <circle cx="19" cy="16" r="2" fill="var(--arcade-bg)" />
    </svg>
  );
};

const PowerUpBadge: React.FC<{ type: PowerUp['type'] }> = ({ type }) => {
  const colorMap: Record<PowerUp['type'], string> = {
    fuel: 'var(--arcade-warn)',
    power: 'var(--arcade-primary)',
    bomb: 'var(--arcade-danger)',
    shield: 'var(--arcade-accent)',
  };
  const labelMap: Record<PowerUp['type'], string> = {
    fuel: 'F',
    power: 'W',
    bomb: 'B',
    shield: 'S',
  };
  return (
    <div
      className="w-5 h-5 rounded-sm border-2 flex items-center justify-center text-[10px] font-bold leading-none shadow"
      style={{
        borderColor: colorMap[type],
        color: colorMap[type],
        backgroundColor: 'var(--arcade-surface)',
      }}
    >
      {labelMap[type]}
    </div>
  );
};

interface PlaneShooterProps {
  lang: Language;
}

export const PlaneShooterGame: React.FC<PlaneShooterProps> = ({ lang }) => {
  const ar = lang === 'ar';

  const [state, setState] = useState<PlaneShooterState>(() => {
    const saved = loadGameState<PlaneShooterState>('plane_shooter');
    if (saved && saved.playerX !== undefined) {
      return { ...saved, isPaused: true };
    }
    return {
      playerX: 12.5,
      playerY: 26,
      bullets: [],
      enemies: [],
      powerups: [],
      particles: [],
      score: 0,
      sector: 1,
      shields: 3,
      fuel: 100,
      weaponLevel: 1,
      bombs: 2,
      isGameOver: false,
      isPaused: true,
    };
  });

  const [autoFire, setAutoFire] = useState(true);
  const stateRef = useRef(state);
  stateRef.current = state;
  const nextId = useRef(1);
  const fieldRef = useRef<HTMLDivElement>(null);
  const tickRef = useRef(0);

  useEffect(() => {
    saveGameState('plane_shooter', state);
  }, [state]);

  const movePlayer = useCallback((dx: number, dy: number) => {
    const { playerX, playerY, isGameOver, isPaused } = stateRef.current;
    if (isGameOver || isPaused) return;

    const nx = Math.max(1.5, Math.min(WIDTH - 1.5, playerX + dx));
    const ny = Math.max(4, Math.min(HEIGHT - 1.8, playerY + dy));
    setState((p) => ({ ...p, playerX: nx, playerY: ny }));
  }, []);

  const shoot = useCallback(() => {
    const { playerX, playerY, weaponLevel, isGameOver, isPaused } = stateRef.current;
    if (isGameOver || isPaused) return;

    soundFx.playShoot();
    const newBullets: Bullet[] = [];
    if (weaponLevel === 1) {
      newBullets.push({ id: nextId.current++, x: playerX, y: playerY - 1.2, isEnemy: false });
    } else if (weaponLevel === 2) {
      newBullets.push(
        { id: nextId.current++, x: playerX - 1.1, y: playerY - 1, isEnemy: false },
        { id: nextId.current++, x: playerX + 1.1, y: playerY - 1, isEnemy: false }
      );
    } else {
      newBullets.push(
        { id: nextId.current++, x: playerX - 1.3, y: playerY - 0.9, isEnemy: false },
        { id: nextId.current++, x: playerX, y: playerY - 1.6, isEnemy: false },
        { id: nextId.current++, x: playerX + 1.3, y: playerY - 0.9, isEnemy: false }
      );
    }
    setState((p) => ({ ...p, bullets: [...p.bullets, ...newBullets] }));
  }, []);

  const dropBomb = useCallback(() => {
    const { bombs, enemies, isGameOver, isPaused } = stateRef.current;
    if (isGameOver || isPaused || bombs <= 0) return;

    soundFx.playExplosion();
    const clearedScore = enemies.reduce((sum, e) => sum + e.scoreVal, 0);
    const boomParticles: Particle[] = enemies.map((e) => ({
      id: nextId.current++,
      x: e.x,
      y: e.y,
      life: 5,
    }));

    setState((p) => ({
      ...p,
      bombs: p.bombs - 1,
      enemies: [],
      bullets: p.bullets.filter((b) => !b.isEnemy),
      particles: [...p.particles, ...boomParticles],
      score: p.score + clearedScore + 50,
    }));
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) {
        e.preventDefault();
      }
      switch (e.key) {
        case 'ArrowLeft':
        case 'a':
        case 'A':
          movePlayer(-1.2, 0);
          break;
        case 'ArrowRight':
        case 'd':
        case 'D':
          movePlayer(1.2, 0);
          break;
        case 'ArrowUp':
        case 'w':
        case 'W':
          movePlayer(0, -1.2);
          break;
        case 'ArrowDown':
        case 's':
        case 'S':
          movePlayer(0, 1.2);
          break;
        case ' ':
          shoot();
          break;
        case 'b':
        case 'B':
          dropBomb();
          break;
        case 'p':
        case 'P':
          setState((p) => (p.isGameOver ? p : { ...p, isPaused: !p.isPaused }));
          break;
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [movePlayer, shoot, dropBomb]);

  useEffect(() => {
    if (state.isGameOver || state.isPaused) return;

    const interval = window.setInterval(() => {
      tickRef.current += 1;
      const cur = stateRef.current;

      const nextFuel = cur.fuel - 0.1;
      if (nextFuel <= 0) {
        soundFx.playGameOver();
        recordGameStats('plane_shooter', cur.score, false);
        setState((p) => ({ ...p, fuel: 0, isGameOver: true }));
        return;
      }

      const nextEnemies = [...cur.enemies];
      if (Math.random() < 0.14 + cur.sector * 0.015 && nextEnemies.length < 7 + Math.min(4, cur.sector)) {
        const rand = Math.random();
        if (rand < 0.58) {
          nextEnemies.push({
            id: nextId.current++,
            type: 'fighter',
            x: Math.random() * (WIDTH - 4) + 2,
            y: 0,
            hp: 1,
            speed: 0.48 + cur.sector * 0.05,
            scoreVal: 20,
          });
        } else if (rand < 0.87) {
          nextEnemies.push({
            id: nextId.current++,
            type: 'interceptor',
            x: Math.random() * (WIDTH - 5) + 2.5,
            y: 0,
            hp: 2,
            speed: 0.58 + cur.sector * 0.05,
            scoreVal: 50,
          });
        } else {
          nextEnemies.push({
            id: nextId.current++,
            type: 'cruiser',
            x: Math.random() * (WIDTH - 6) + 3,
            y: 0,
            hp: 3,
            speed: 0.35 + cur.sector * 0.04,
            scoreVal: 100,
          });
        }
      }

      const spawnedBullets: Bullet[] = [];
      if (autoFire && tickRef.current % 5 === 0) {
        if (cur.weaponLevel === 1) {
          spawnedBullets.push({ id: nextId.current++, x: cur.playerX, y: cur.playerY - 1.2, isEnemy: false });
        } else if (cur.weaponLevel === 2) {
          spawnedBullets.push(
            { id: nextId.current++, x: cur.playerX - 1.1, y: cur.playerY - 1, isEnemy: false },
            { id: nextId.current++, x: cur.playerX + 1.1, y: cur.playerY - 1, isEnemy: false }
          );
        } else {
          spawnedBullets.push(
            { id: nextId.current++, x: cur.playerX - 1.3, y: cur.playerY - 0.9, isEnemy: false },
            { id: nextId.current++, x: cur.playerX, y: cur.playerY - 1.6, isEnemy: false },
            { id: nextId.current++, x: cur.playerX + 1.3, y: cur.playerY - 0.9, isEnemy: false }
          );
        }
      }

      const updatedEnemies: Enemy[] = [];
      for (const e of nextEnemies) {
        const ny = e.y + e.speed;
        if (ny < HEIGHT + 1) {
          updatedEnemies.push({ ...e, y: ny });
          if (Math.random() < 0.025 && ny < HEIGHT - 6) {
            spawnedBullets.push({
              id: nextId.current++,
              x: e.x,
              y: ny + 1,
              isEnemy: true,
            });
          }
        }
      }

      const nextBullets: Bullet[] = [];
      for (const b of [...cur.bullets, ...spawnedBullets]) {
        const ny = b.isEnemy ? b.y + 0.85 : b.y - 1.25;
        if (ny >= -1 && ny < HEIGHT + 1) {
          nextBullets.push({ ...b, y: ny });
        }
      }

      const nextPowerups = [...cur.powerups];
      if (Math.random() < 0.022 && nextPowerups.length < 3) {
        const pTypes: PowerUp['type'][] = ['fuel', 'power', 'bomb', 'shield'];
        nextPowerups.push({
          id: nextId.current++,
          type: pTypes[Math.floor(Math.random() * pTypes.length)],
          x: Math.random() * (WIDTH - 4) + 2,
          y: 0,
        });
      }

      const movedPowerups: PowerUp[] = nextPowerups
        .map((p) => ({ ...p, y: p.y + 0.38 }))
        .filter((p) => p.y < HEIGHT + 1);

      let addedScore = 0;
      const survivingBullets: Bullet[] = [];
      const aliveEnemies = [...updatedEnemies];
      const newParticles: Particle[] = [];

      for (const b of nextBullets) {
        if (b.isEnemy) {
          survivingBullets.push(b);
          continue;
        }
        let hit = false;
        for (let i = 0; i < aliveEnemies.length; i++) {
          const e = aliveEnemies[i];
          if (Math.abs(b.x - e.x) <= 1.5 && Math.abs(b.y - e.y) <= 1.2) {
            hit = true;
            e.hp -= 1;
            if (e.hp <= 0) {
              soundFx.playExplosion();
              addedScore += e.scoreVal;
              newParticles.push({ id: nextId.current++, x: e.x, y: e.y, life: 4 });
              aliveEnemies.splice(i, 1);
            }
            break;
          }
        }
        if (!hit) survivingBullets.push(b);
      }

      let playerShields = cur.shields;
      let playerFuel = nextFuel;
      let playerWep = cur.weaponLevel;
      let playerBombs = cur.bombs;
      let gameOver = false;

      const survivingPowerups: PowerUp[] = [];
      for (const p of movedPowerups) {
        if (Math.abs(cur.playerX - p.x) <= 1.8 && Math.abs(cur.playerY - p.y) <= 1.8) {
          soundFx.playMatch();
          if (p.type === 'fuel') playerFuel = Math.min(100, playerFuel + 35);
          if (p.type === 'power') playerWep = Math.min(3, playerWep + 1);
          if (p.type === 'bomb') playerBombs = Math.min(5, playerBombs + 1);
          if (p.type === 'shield') playerShields = Math.min(5, playerShields + 1);
          addedScore += 50;
        } else {
          survivingPowerups.push(p);
        }
      }

      for (let i = aliveEnemies.length - 1; i >= 0; i--) {
        const e = aliveEnemies[i];
        if (Math.abs(cur.playerX - e.x) <= 1.5 && Math.abs(cur.playerY - e.y) <= 1.5) {
          aliveEnemies.splice(i, 1);
          newParticles.push({ id: nextId.current++, x: e.x, y: e.y, life: 4 });
          playerShields -= 1;
          soundFx.playExplosion();
          if (playerShields <= 0) gameOver = true;
        }
      }

      const activeBulletsAfterPlayerHit: Bullet[] = [];
      for (const b of survivingBullets) {
        if (b.isEnemy && Math.abs(cur.playerX - b.x) <= 1.1 && Math.abs(cur.playerY - b.y) <= 1.1) {
          playerShields -= 1;
          soundFx.playExplosion();
          if (playerShields <= 0) gameOver = true;
        } else {
          activeBulletsAfterPlayerHit.push(b);
        }
      }

      const updatedParticles = [...cur.particles, ...newParticles]
        .map((pt) => ({ ...pt, life: pt.life - 1 }))
        .filter((pt) => pt.life > 0);

      const totalScore = cur.score + addedScore;
      const newSector = Math.floor(totalScore / 500) + 1;

      if (gameOver) {
        soundFx.playGameOver();
        recordGameStats('plane_shooter', totalScore, false);
      }

      setState((p) => ({
        ...p,
        fuel: playerFuel,
        shields: Math.max(0, playerShields),
        weaponLevel: playerWep,
        bombs: playerBombs,
        enemies: aliveEnemies,
        bullets: activeBulletsAfterPlayerHit,
        powerups: survivingPowerups,
        particles: updatedParticles,
        score: totalScore,
        sector: newSector,
        isGameOver: gameOver,
      }));
    }, 65);

    return () => window.clearInterval(interval);
  }, [state.isGameOver, state.isPaused, autoFire]);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (stateRef.current.isPaused || stateRef.current.isGameOver) return;
    if (e.buttons === 0 && e.pointerType === 'mouse') return;
    const rect = fieldRef.current?.getBoundingClientRect();
    if (!rect) return;
    const relX = ((e.clientX - rect.left) / rect.width) * WIDTH;
    const relY = ((e.clientY - rect.top) / rect.height) * HEIGHT;
    setState((p) => ({
      ...p,
      playerX: Math.max(1.5, Math.min(WIDTH - 1.5, relX)),
      playerY: Math.max(4, Math.min(HEIGHT - 1.8, relY)),
    }));
  };

  const resetGame = () => {
    soundFx.playBeep(440, 0.1);
    setState({
      playerX: 12.5,
      playerY: 26,
      bullets: [],
      enemies: [],
      powerups: [],
      particles: [],
      score: 0,
      sector: 1,
      shields: 3,
      fuel: 100,
      weaponLevel: 1,
      bombs: 2,
      isGameOver: false,
      isPaused: false,
    });
  };

  return (
    <div className="flex flex-col gap-3 font-mono text-sm max-w-xl mx-auto w-full select-none" dir={ar ? 'rtl' : 'ltr'}>
      {/* Top Bar */}
      <div className="arcade-panel flex flex-wrap items-center justify-between gap-2 p-2.5 rounded text-xs">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={resetGame}
            className="arcade-btn flex items-center gap-1 px-2.5 py-1.5 rounded text-xs"
          >
            <RotateCcw className="w-3.5 h-3.5 arcade-accent" />
            <span>{ar ? 'إعادة' : 'Restart'}</span>
          </button>
          <button
            type="button"
            onClick={() => !state.isGameOver && setState((p) => ({ ...p, isPaused: !p.isPaused }))}
            className="arcade-btn-primary flex items-center gap-1 px-3 py-1.5 rounded text-xs"
          >
            {state.isPaused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
            <span>{state.isPaused ? (ar ? 'إقلاع' : 'Start') : (ar ? 'إيقاف' : 'Pause')}</span>
          </button>
          <button
            type="button"
            onClick={() => setAutoFire((v) => !v)}
            className={`px-2 py-1.5 rounded text-[11px] border ${autoFire ? 'arcade-btn-primary' : 'arcade-btn'}`}
          >
            {ar ? 'إطلاق تلقائي' : 'Auto-Fire'}
          </button>
        </div>

        <div className="flex items-center gap-3 tabular-nums">
          <span>
            <span className="arcade-muted">{ar ? 'النقاط:' : 'Score:'} </span>
            <strong className="arcade-accent">{state.score}</strong>
          </span>
          <span>
            <span className="arcade-muted">{ar ? 'القطاع:' : 'Sector:'} </span>
            <strong>{state.sector}</strong>
          </span>
        </div>
      </div>

      {/* Compact HUD strip */}
      <div className="arcade-panel grid grid-cols-4 gap-2 text-center text-[11px] p-2 rounded tabular-nums">
        <div className="flex items-center justify-center gap-1">
          <Shield className="w-3.5 h-3.5 arcade-accent" />
          <span>{state.shields}</span>
        </div>
        <div className="flex items-center justify-center gap-1" style={{ color: 'var(--arcade-warn)' }}>
          <Flame className="w-3.5 h-3.5" />
          <span>{Math.round(state.fuel)}%</span>
        </div>
        <div className="flex items-center justify-center gap-1 arcade-accent">
          <Zap className="w-3.5 h-3.5" />
          <span>Lv.{state.weaponLevel}</span>
        </div>
        <div className="flex items-center justify-center gap-1" style={{ color: 'var(--arcade-danger)' }}>
          <Bomb className="w-3.5 h-3.5" />
          <span>{state.bombs}</span>
        </div>
      </div>

      {/* Vector Radar Sky Playfield */}
      <div className="flex justify-center">
        <div
          ref={fieldRef}
          onPointerDown={handlePointerMove}
          onPointerMove={handlePointerMove}
          className="relative w-[300px] sm:w-[360px] h-[400px] sm:h-[460px] rounded-lg border-2 overflow-hidden touch-none cursor-crosshair shadow-2xl"
          style={{
            backgroundColor: 'var(--arcade-bg)',
            borderColor: 'var(--arcade-border)',
            backgroundImage:
              'linear-gradient(to right, color-mix(in srgb, var(--arcade-border) 22%, transparent) 1px, transparent 1px), linear-gradient(to bottom, color-mix(in srgb, var(--arcade-border) 22%, transparent) 1px, transparent 1px)',
            backgroundSize: '36px 36px',
          }}
        >
          {/* Player fighter jet */}
          <div
            className="absolute -translate-x-1/2 -translate-y-1/2 z-20 pointer-events-none"
            style={{
              left: `${(state.playerX / WIDTH) * 100}%`,
              top: `${(state.playerY / HEIGHT) * 100}%`,
            }}
          >
            <PlayerJetSprite />
          </div>

          {/* Bullets */}
          {state.bullets.map((b) => (
            <div
              key={b.id}
              className="absolute -translate-x-1/2 -translate-y-1/2 pointer-events-none rounded-full"
              style={{
                left: `${(b.x / WIDTH) * 100}%`,
                top: `${(b.y / HEIGHT) * 100}%`,
                width: b.isEnemy ? 6 : 3,
                height: b.isEnemy ? 6 : 12,
                backgroundColor: b.isEnemy ? 'var(--arcade-danger)' : 'var(--arcade-accent)',
              }}
            />
          ))}

          {/* Enemy planes */}
          {state.enemies.map((e) => (
            <div
              key={e.id}
              className="absolute -translate-x-1/2 -translate-y-1/2 z-10 pointer-events-none"
              style={{
                left: `${(e.x / WIDTH) * 100}%`,
                top: `${(e.y / HEIGHT) * 100}%`,
              }}
            >
              <EnemySprite type={e.type} />
            </div>
          ))}

          {/* Power-ups */}
          {state.powerups.map((p) => (
            <div
              key={p.id}
              className="absolute -translate-x-1/2 -translate-y-1/2 z-10 pointer-events-none"
              style={{
                left: `${(p.x / WIDTH) * 100}%`,
                top: `${(p.y / HEIGHT) * 100}%`,
              }}
            >
              <PowerUpBadge type={p.type} />
            </div>
          ))}

          {/* Clean expanding blast rings */}
          {state.particles.map((pt) => (
            <div
              key={pt.id}
              className="absolute -translate-x-1/2 -translate-y-1/2 rounded-full border-2 pointer-events-none z-20"
              style={{
                left: `${(pt.x / WIDTH) * 100}%`,
                top: `${(pt.y / HEIGHT) * 100}%`,
                width: `${(6 - pt.life) * 10}px`,
                height: `${(6 - pt.life) * 10}px`,
                opacity: pt.life / 5,
                borderColor: 'var(--arcade-warn)',
              }}
            />
          ))}

          {/* Ready / Paused overlay */}
          {state.isPaused && !state.isGameOver && (
            <div className="absolute inset-0 bg-black/75 backdrop-blur-[2px] flex flex-col items-center justify-center p-4 text-center z-30">
              <div className="mb-3 scale-125">
                <PlayerJetSprite />
              </div>
              <h3 className="text-base font-bold mb-1" style={{ color: 'var(--arcade-primary)' }}>
                {ar ? 'المقاتلة جاهزة للإقلاع' : 'Fighter Jet Ready'}
              </h3>
              <p className="text-xs arcade-muted mb-4 max-w-[240px]">
                {ar
                  ? 'اسحب بالإصبع أو استخدم الأسهم للتحرك. اجمع F للوقود، W للسلاح، S للدرع، B للقنابل.'
                  : 'Drag on screen or use arrows to fly. Grab F=Fuel, W=Weapon, S=Shield, B=Bomb.'}
              </p>
              <button
                type="button"
                onClick={() => setState((p) => ({ ...p, isPaused: false }))}
                className="arcade-btn-primary px-5 py-2 rounded text-xs"
              >
                {ar ? 'بدء المهمة' : 'Start Mission'}
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Controls hint */}
      <div className="arcade-panel rounded px-3 py-2 text-[11px] arcade-muted text-center">
        {ar
          ? 'الهاتف: اسحب المقاتلة مباشرة أو استخدم أزرار اللمس · الكيبورد: الأسهم / WASD · مسافة للنار · B للقنبلة · P إيقاف.'
          : 'Touch: Drag fighter directly or use touch pad · Keys: Arrows/WASD · Space=Fire · B=Bomb · P=Pause.'}
      </div>

      <VirtualGamepad
        lang={lang}
        onDirection={(dir) => {
          if (dir === 'LEFT') movePlayer(-1.8, 0);
          if (dir === 'RIGHT') movePlayer(1.8, 0);
          if (dir === 'UP') movePlayer(0, -1.8);
          if (dir === 'DOWN') movePlayer(0, 1.8);
        }}
        onActionA={shoot}
        onActionB={dropBomb}
        labelA={ar ? 'نار' : 'Fire'}
        labelB={ar ? 'قنبلة' : 'Bomb'}
      />

      {/* Game Over / Heroic Mission Celebration */}
      {state.isGameOver && state.score >= 150 && (
        <VictoryOverlay
          gameId="plane_shooter"
          headline={ar ? 'بطل السماء! ▲' : 'ACE PILOT! ▲'}
          score={state.score}
          subline={`S${state.sector}`}
          onReplay={resetGame}
          replayLabel={ar ? 'إعادة الإقلاع' : 'Play Again'}
        />
      )}
      {state.isGameOver && state.score < 150 && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 text-center">
          <div className="arcade-mother-board rounded-2xl p-6 max-w-sm w-full shadow-2xl">
            <Trophy className="w-12 h-12 mx-auto mb-3" style={{ color: 'var(--arcade-warn)' }} />
            <h3 className="text-xl font-bold mb-2">
              {ar ? 'انتهت المهمة' : 'Mission Over'}
            </h3>
            <div className="arcade-panel rounded-xl p-3 text-xs flex justify-around tabular-nums mb-4">
              <span>{ar ? 'النقاط:' : 'Score:'} <strong className="arcade-accent">{state.score}</strong></span>
              <span>{ar ? 'القطاع:' : 'Sector:'} <strong>{state.sector}</strong></span>
            </div>
            <button
              type="button"
              onClick={resetGame}
              className="arcade-btn-primary w-full py-2.5 rounded-xl text-sm"
            >
              {ar ? 'إعادة الإقلاع' : 'Play Again'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
