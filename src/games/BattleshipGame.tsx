import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { Language } from '../types/arcade';
import { soundFx } from '../utils/audio';
import { saveGameState, loadGameState, clearGameState, recordGameStats } from '../utils/storage';
import { btManager, P2PStatus } from '../utils/bluetooth';
import { useResult } from '../hooks/useResult';
import { VictoryOverlay } from '../components/VictoryOverlay';
import { Defeat } from '../components/Defeat';
import {
  RotateCcw,
  Shuffle,
  Wifi,
  Users,
  Bot,
  Shield,
  Crosshair,
  RotateCw,
  Sliders,
  Plus,
  Minus,
  Anchor,
  Grid2x2,
} from 'lucide-react';
import {
  VESSEL_SPECS,
  FLEET_PRESETS,
  createFXState,
  renderOceanScene,
  screenToIsoCell,
  spawnShellFX,
  spawnImpactParticles,
  type FleetCounts,
  type IsoMetrics,
  type NavalFXState,
  type ShipInstance,
  type VesselType,
} from './battleship3d';

interface BattleshipGameProps {
  lang: Language;
  onOpenP2P?: () => void;
}

type Mode = 'cpu' | 'local' | 'p2p';
type Phase = 'setup' | 'pass' | 'battle' | 'over';

interface SavedBS3D {
  version: 2;
  mode: Mode;
  phase: Phase;
  nextPhaseAfterPass?: 'setup' | 'battle';
  size: 8 | 10;
  fleetCounts: FleetCounts;
  turn: 1 | 2;
  ships: { 1: ShipInstance[]; 2: ShipInstance[] };
  shots: { 1: number[]; 2: number[] }; // 0 unknown, 1 miss, 2 hit (fired BY player 1 / 2)
  winner: 0 | 1 | 2;
  setupPlayer: 1 | 2;
}

function getFleetTotalCells(counts: FleetCounts): number {
  return VESSEL_SPECS.reduce((sum, spec) => sum + (counts[spec.type] || 0) * spec.len, 0);
}

function getFleetTotalShips(counts: FleetCounts): number {
  return VESSEL_SPECS.reduce((sum, spec) => sum + (counts[spec.type] || 0), 0);
}

function maxAllowedCellsForSize(size: 8 | 10): number {
  return size === 10 ? 34 : 22;
}

function buildShipGrid(size: number, ships: ShipInstance[]): number[] {
  const grid = new Array<number>(size * size).fill(0);
  for (const s of ships) {
    for (let k = 0; k < s.len; k++) {
      const r = s.horiz ? s.r : s.r + k;
      const c = s.horiz ? s.c + k : s.c;
      if (r >= 0 && r < size && c >= 0 && c < size) {
        grid[r * size + c] = s.id;
      }
    }
  }
  return grid;
}

function canPlaceShip(
  size: number,
  ships: ShipInstance[],
  shipId: number,
  len: number,
  r: number,
  c: number,
  horiz: boolean
): boolean {
  if (r < 0 || c < 0) return false;
  if (horiz && c + len > size) return false;
  if (!horiz && r + len > size) return false;
  const occupied = new Set<number>();
  for (const s of ships) {
    if (s.id === shipId) continue;
    for (let k = 0; k < s.len; k++) {
      const sr = s.horiz ? s.r : s.r + k;
      const sc = s.horiz ? s.c + k : s.c;
      occupied.add(sr * size + sc);
    }
  }
  for (let k = 0; k < len; k++) {
    const nr = horiz ? r : r + k;
    const nc = horiz ? c + k : c;
    if (occupied.has(nr * size + nc)) return false;
  }
  return true;
}

function generateRandomFleet(size: number, counts: FleetCounts): ShipInstance[] {
  // Place longest vessels first so even dense custom fleets pack effortlessly
  const blueprint: Array<{ type: VesselType; len: number }> = [];
  for (const spec of VESSEL_SPECS) {
    const n = Math.max(0, Math.min(spec.maxCount, counts[spec.type] || 0));
    for (let i = 0; i < n; i++) {
      blueprint.push({ type: spec.type, len: spec.len });
    }
  }
  blueprint.sort((a, b) => b.len - a.len);

  for (let attempt = 0; attempt < 25; attempt++) {
    const placed: ShipInstance[] = [];
    let allPlaced = true;
    for (let i = 0; i < blueprint.length; i++) {
      const bp = blueprint[i];
      const id = i + 1;
      let ok = false;
      for (let tries = 0; tries < 220; tries++) {
        const horiz = Math.random() < 0.5;
        const r = Math.floor(Math.random() * (horiz ? size : size - bp.len + 1));
        const c = Math.floor(Math.random() * (horiz ? size - bp.len + 1 : size));
        if (canPlaceShip(size, placed, id, bp.len, r, c, horiz)) {
          placed.push({ id, type: bp.type, len: bp.len, r, c, horiz });
          ok = true;
          break;
        }
      }
      if (!ok) {
        allPlaced = false;
        break;
      }
    }
    if (allPlaced) return placed;
  }

  // Guaranteed deterministic fallback scan if random packing was super tight
  const fallback: ShipInstance[] = [];
  for (let i = 0; i < blueprint.length; i++) {
    const bp = blueprint[i];
    const id = i + 1;
    let done = false;
    for (let r = 0; r < size && !done; r++) {
      for (let c = 0; c < size && !done; c++) {
        for (const horiz of [true, false]) {
          if (canPlaceShip(size, fallback, id, bp.len, r, c, horiz)) {
            fallback.push({ id, type: bp.type, len: bp.len, r, c, horiz });
            done = true;
            break;
          }
        }
      }
    }
  }
  return fallback;
}

function getSunkShipIds(size: number, ships: ShipInstance[], oppShots: number[]): Set<number> {
  const sunk = new Set<number>();
  for (const s of ships) {
    let allHit = true;
    for (let k = 0; k < s.len; k++) {
      const r = s.horiz ? s.r : s.r + k;
      const c = s.horiz ? s.c + k : s.c;
      if (oppShots[r * size + c] !== 2) {
        allHit = false;
        break;
      }
    }
    if (allHit) sunk.add(s.id);
  }
  return sunk;
}

function createFresh(
  mode: Mode,
  size: 8 | 10 = 8,
  fleetCounts: FleetCounts = { ...FLEET_PRESETS[0].counts }
): SavedBS3D {
  return {
    version: 2,
    mode,
    phase: 'setup',
    nextPhaseAfterPass: 'battle',
    size,
    fleetCounts: { ...fleetCounts },
    turn: 1,
    ships: {
      1: generateRandomFleet(size, fleetCounts),
      2: generateRandomFleet(size, fleetCounts),
    },
    shots: {
      1: new Array<number>(size * size).fill(0),
      2: new Array<number>(size * size).fill(0),
    },
    winner: 0,
    setupPlayer: 1,
  };
}

// Smart Admiral AI: tracks wounded unsunk ships along their orientation axis, else checkerboard parity search
function pickAiShot(size: number, playerShips: ShipInstance[], aiShots: number[]): number {
  const grid = buildShipGrid(size, playerShips);
  const sunkSet = getSunkShipIds(size, playerShips, aiShots);

  const wounded: Array<{ r: number; c: number }> = [];
  for (let i = 0; i < size * size; i++) {
    if (aiShots[i] === 2 && grid[i] > 0 && !sunkSet.has(grid[i])) {
      wounded.push({ r: Math.floor(i / size), c: i % size });
    }
  }

  if (wounded.length > 0) {
    const aligned: number[] = [];
    const neighbors: number[] = [];

    // Prefer extending along aligned multi-hit line!
    if (wounded.length >= 2) {
      const sameRow = wounded.every((w) => w.r === wounded[0].r);
      const sameCol = wounded.every((w) => w.c === wounded[0].c);
      if (sameRow) {
        const row = wounded[0].r;
        const cols = wounded.map((w) => w.c);
        const minC = Math.min(...cols);
        const maxC = Math.max(...cols);
        if (minC - 1 >= 0 && aiShots[row * size + (minC - 1)] === 0) aligned.push(row * size + (minC - 1));
        if (maxC + 1 < size && aiShots[row * size + (maxC + 1)] === 0) aligned.push(row * size + (maxC + 1));
      } else if (sameCol) {
        const col = wounded[0].c;
        const rows = wounded.map((w) => w.r);
        const minR = Math.min(...rows);
        const maxR = Math.max(...rows);
        if (minR - 1 >= 0 && aiShots[(minR - 1) * size + col] === 0) aligned.push((minR - 1) * size + col);
        if (maxR + 1 < size && aiShots[(maxR + 1) * size + col] === 0) aligned.push((maxR + 1) * size + col);
      }
    }
    if (aligned.length > 0) return aligned[Math.floor(Math.random() * aligned.length)];

    for (const h of wounded) {
      for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
        const nr = h.r + dr;
        const nc = h.c + dc;
        if (nr >= 0 && nr < size && nc >= 0 && nc < size) {
          const idx = nr * size + nc;
          if (aiShots[idx] === 0) neighbors.push(idx);
        }
      }
    }
    if (neighbors.length > 0) return neighbors[Math.floor(Math.random() * neighbors.length)];
  }

  const parity: number[] = [];
  const allOpen: number[] = [];
  for (let i = 0; i < size * size; i++) {
    if (aiShots[i] === 0) {
      allOpen.push(i);
      const r = Math.floor(i / size);
      const c = i % size;
      if ((r + c) % 2 === 0) parity.push(i);
    }
  }
  const pool = parity.length > 0 ? parity : allOpen;
  return pool[Math.floor(Math.random() * pool.length)] ?? 0;
}

/** Interactive 60fps High-DPI 3D Isometric Ocean Canvas */
interface OceanCanvas3DProps {
  size: number;
  mode: 'own' | 'radar' | 'setup';
  ships: ShipInstance[];
  shots: number[];
  sunkShipIds: Set<number>;
  fxRef: React.MutableRefObject<NavalFXState>;
  interactive: boolean;
  onCellClick?: (r: number, c: number) => void;
  onRightClick?: () => void;
  ghostConfig?: { shipId: number; type: VesselType; len: number; horiz: boolean } | null;
  aspectClass?: string;
}

const OceanCanvas3D: React.FC<OceanCanvas3DProps> = ({
  size,
  mode,
  ships,
  shots,
  sunkShipIds,
  fxRef,
  interactive,
  onCellClick,
  onRightClick,
  ghostConfig,
  aspectClass = 'aspect-[16/11]',
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const metricsRef = useRef<IsoMetrics | null>(null);
  const hoverRef = useRef<{ r: number; c: number } | null>(null);

  const propsRef = useRef({
    size,
    mode,
    ships,
    shots,
    sunkShipIds,
    interactive,
    ghostConfig,
  });
  propsRef.current = { size, mode, ships, shots, sunkShipIds, interactive, ghostConfig };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    const renderLoop = (nowMs: number) => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const targetW = Math.max(240, Math.round(rect.width * dpr));
      const targetH = Math.max(180, Math.round(rect.height * dpr));
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      ctx.save();
      ctx.scale(dpr, dpr);
      const p = propsRef.current;
      const hover = hoverRef.current;

      let ghostShip: { ship: ShipInstance; valid: boolean } | null = null;
      if (p.mode === 'setup' && p.ghostConfig && hover) {
        const valid = canPlaceShip(
          p.size,
          p.ships,
          p.ghostConfig.shipId,
          p.ghostConfig.len,
          hover.r,
          hover.c,
          p.ghostConfig.horiz
        );
        ghostShip = {
          ship: {
            id: p.ghostConfig.shipId,
            type: p.ghostConfig.type,
            len: p.ghostConfig.len,
            r: hover.r,
            c: hover.c,
            horiz: p.ghostConfig.horiz,
          },
          valid,
        };
      }

      metricsRef.current = renderOceanScene({
        ctx,
        width: rect.width,
        height: rect.height,
        size: p.size,
        timeSec: nowMs * 0.001,
        mode: p.mode,
        ships: p.ships,
        shots: p.shots,
        sunkShipIds: p.sunkShipIds,
        hoverCell: hover,
        ghostShip,
        fx: fxRef.current,
        interactive: p.interactive,
      });
      ctx.restore();

      rafId = requestAnimationFrame(renderLoop);
    };

    rafId = requestAnimationFrame(renderLoop);
    return () => cancelAnimationFrame(rafId);
  }, [fxRef]);

  const pickCell = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    const m = metricsRef.current;
    if (!canvas || !m) return null;
    const rect = canvas.getBoundingClientRect();
    return screenToIsoCell(m, clientX - rect.left, clientY - rect.top);
  };

  return (
    <canvas
      ref={canvasRef}
      onPointerMove={(e) => {
        if (!interactive) return;
        hoverRef.current = pickCell(e.clientX, e.clientY);
      }}
      onPointerLeave={() => {
        hoverRef.current = null;
      }}
      onClick={(e) => {
        if (!interactive || !onCellClick) return;
        const cell = pickCell(e.clientX, e.clientY);
        if (cell) onCellClick(cell.r, cell.c);
      }}
      onContextMenu={(e) => {
        if (onRightClick) {
          e.preventDefault();
          onRightClick();
        }
      }}
      className={`w-full ${aspectClass} rounded-2xl border border-sky-400/30 shadow-2xl block touch-manipulation ${
        interactive ? 'cursor-crosshair' : 'cursor-default'
      }`}
    />
  );
};

export const BattleshipGame: React.FC<BattleshipGameProps> = ({ lang, onOpenP2P }) => {
  const ar = lang === 'ar';

  const [st, setSt] = useState<SavedBS3D>(() => {
    const saved = loadGameState<SavedBS3D>('battleship');
    if (saved && saved.version === 2 && (saved.size === 8 || saved.size === 10) && saved.ships?.[1]) {
      return saved;
    }
    return createFresh('cpu');
  });

  const [selectedShipId, setSelectedShipId] = useState<number>(1);
  const [horiz, setHoriz] = useState<boolean>(true);
  const [showBuilder, setShowBuilder] = useState<boolean>(true);
  const [statusMsg, setStatusMsg] = useState<string>('');
  const [p2pStatus, setP2pStatus] = useState<P2PStatus>(btManager.status);
  const [p2pReady, setP2pReady] = useState<{ me: boolean; peer: boolean }>({ me: false, peer: false });

  const radarFxRef = useRef<NavalFXState>(createFXState());
  const ownFxRef = useRef<NavalFXState>(createFXState());
  const stRef = useRef(st);
  stRef.current = st;

  const myP2PRole: 1 | 2 = p2pStatus.role === 'guest' ? 2 : 1;

  useEffect(() => {
    saveGameState('battleship', st);
  }, [st]);

  useEffect(() => btManager.onStatus(setP2pStatus), []);

  // Keyboard 'R' shortcut to rotate ship during setup
  useEffect(() => {
    if (st.phase !== 'setup') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'r' || e.key === 'R') {
        soundFx.playBeep(520, 0.03, 'triangle');
        setHoriz((h) => !h);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [st.phase]);

  // Keep selectedShipId valid if fleet changes
  const activeSetupOwner: 1 | 2 = st.mode === 'p2p' ? myP2PRole : st.setupPlayer;
  const setupFleet = st.ships[activeSetupOwner];
  useEffect(() => {
    if (setupFleet.length > 0 && !setupFleet.some((s) => s.id === selectedShipId)) {
      setSelectedShipId(setupFleet[0].id);
    }
  }, [setupFleet, selectedShipId]);

  const triggerChainSunkFX = useCallback((fx: NavalFXState, ship: ShipInstance | undefined) => {
    if (!ship) return;
    for (let k = 0; k < ship.len; k++) {
      const r = ship.horiz ? ship.r : ship.r + k;
      const c = ship.horiz ? ship.c + k : ship.c;
      window.setTimeout(() => {
        spawnImpactParticles(fx, r, c, true, true);
      }, 280 + k * 90);
    }
  }, []);

  // Auto-switch to P2P mode when connected
  useEffect(() => {
    if (p2pStatus.connected && stRef.current.mode !== 'p2p') {
      setSt(createFresh('p2p'));
      setP2pReady({ me: false, peer: false });
    }
  }, [p2pStatus.connected]);

  // Listen for P2P packets
  useEffect(() => {
    return btManager.listen('battleship', (msg) => {
      if (msg.type === 'CONFIG') {
        const payload = msg.payload as { size?: 8 | 10; fleetCounts?: FleetCounts };
        if ((payload.size === 8 || payload.size === 10) && payload.fleetCounts) {
          setSt(createFresh('p2p', payload.size, payload.fleetCounts));
          setP2pReady({ me: false, peer: false });
        }
      } else if (msg.type === 'READY') {
        setP2pReady((r) => {
          const next = { ...r, peer: true };
          if (next.me && next.peer) {
            setSt((prev) => ({ ...prev, phase: 'battle', turn: 1 }));
          }
          return next;
        });
      } else if (msg.type === 'FIRE') {
        const idx = Number((msg.payload as { idx?: number })?.idx);
        const cur = stRef.current;
        const myRole: 1 | 2 = btManager.status.role === 'guest' ? 2 : 1;
        const oppRole: 1 | 2 = myRole === 1 ? 2 : 1;
        const r = Math.floor(idx / cur.size);
        const c = idx % cur.size;
        const grid = buildShipGrid(cur.size, cur.ships[myRole]);
        const shipId = grid[idx];
        const hit = shipId > 0;
        const nextOppShots = [...cur.shots[oppRole]];
        nextOppShots[idx] = hit ? 2 : 1;
        const sunkIds = getSunkShipIds(cur.size, cur.ships[myRole], nextOppShots);
        const sunk = hit && sunkIds.has(shipId);
        const sunkShip = sunk ? cur.ships[myRole].find((s) => s.id === shipId) : undefined;
        const lost = sunkIds.size >= cur.ships[myRole].length;

        spawnShellFX(ownFxRef.current, r, c, hit, sunk, false);
        if (sunk) triggerChainSunkFX(ownFxRef.current, sunkShip);

        btManager.send({
          game: 'battleship',
          type: 'RESULT',
          payload: { idx, hit, sunk, sunkShip, won: lost },
        });

        if (hit) soundFx.playExplosion();
        else soundFx.playSplash();

        setSt((prev) => ({
          ...prev,
          shots: { ...prev.shots, [oppRole]: nextOppShots },
          turn: hit ? oppRole : myRole,
          phase: lost ? 'over' : 'battle',
          winner: lost ? oppRole : 0,
        }));
      } else if (msg.type === 'RESULT') {
        const { idx, hit, sunk, sunkShip, won } = msg.payload as {
          idx: number;
          hit: boolean;
          sunk: boolean;
          sunkShip?: ShipInstance;
          won: boolean;
        };
        const cur = stRef.current;
        const myRole: 1 | 2 = btManager.status.role === 'guest' ? 2 : 1;
        const oppRole: 1 | 2 = myRole === 1 ? 2 : 1;
        const r = Math.floor(idx / cur.size);
        const c = idx % cur.size;

        spawnShellFX(radarFxRef.current, r, c, hit, sunk, true);
        if (sunk && sunkShip) triggerChainSunkFX(radarFxRef.current, sunkShip);

        if (won) soundFx.playVictory('battleship');
        else if (hit) soundFx.playExplosion();
        else soundFx.playSplash();

        setStatusMsg(
          sunk
            ? ar
              ? '💥 أغرقت سفينة للعدو! دور إضافي!'
              : '💥 Enemy vessel sunk! Fire again!'
            : hit
              ? ar
                ? '🔥 إصابة مباشرة! دور إضافي!'
                : '🔥 Direct hit! Fire again!'
              : ar
                ? '🌊 في الماء — دور الخصم'
                : '🌊 Splash — opponent turn'
        );

        setSt((prev) => {
          const nextMyShots = [...prev.shots[myRole]];
          nextMyShots[idx] = hit ? 2 : 1;
          const nextOppShips =
            sunk && sunkShip && !prev.ships[oppRole].some((s) => s.id === sunkShip.id)
              ? [...prev.ships[oppRole], sunkShip]
              : prev.ships[oppRole];
          return {
            ...prev,
            ships: { ...prev.ships, [oppRole]: nextOppShips },
            shots: { ...prev.shots, [myRole]: nextMyShots },
            turn: hit ? myRole : oppRole,
            phase: won ? 'over' : 'battle',
            winner: won ? myRole : 0,
          };
        });
      } else if (msg.type === 'RESET') {
        setSt(createFresh('p2p', stRef.current.size, stRef.current.fleetCounts));
        setP2pReady({ me: false, peer: false });
        setStatusMsg('');
      }
    });
  }, [ar, triggerChainSunkFX]);

  // CPU Admiral AI Turn Loop with 3D Parabolic Shell FX
  useEffect(() => {
    if (st.mode !== 'cpu' || st.phase !== 'battle' || st.turn !== 2 || st.winner !== 0) return;
    const t = window.setTimeout(() => {
      const prev = stRef.current;
      if (prev.phase !== 'battle' || prev.turn !== 2) return;
      const idx = pickAiShot(prev.size, prev.ships[1], prev.shots[2]);
      const r = Math.floor(idx / prev.size);
      const c = idx % prev.size;
      const grid = buildShipGrid(prev.size, prev.ships[1]);
      const shipId = grid[idx];
      const hit = shipId > 0;
      const nextShots2 = [...prev.shots[2]];
      nextShots2[idx] = hit ? 2 : 1;
      const sunkIds = getSunkShipIds(prev.size, prev.ships[1], nextShots2);
      const sunk = hit && sunkIds.has(shipId);

      spawnShellFX(ownFxRef.current, r, c, hit, sunk, false);
      if (sunk) triggerChainSunkFX(ownFxRef.current, prev.ships[1].find((s) => s.id === shipId));

      window.setTimeout(() => {
        if (hit) soundFx.playExplosion();
        else soundFx.playSplash();
      }, 240);

      if (sunkIds.size >= prev.ships[1].length) {
        soundFx.playGameOver();
        setSt((cur) => ({ ...cur, shots: { ...cur.shots, 2: nextShots2 }, phase: 'over', winner: 2 }));
        return;
      }

      setSt((cur) => ({
        ...cur,
        shots: { ...cur.shots, 2: nextShots2 },
        turn: hit ? 2 : 1,
      }));
    }, 640);
    return () => window.clearTimeout(t);
  }, [st.mode, st.phase, st.turn, st.winner, st.shots, triggerChainSunkFX]);

  // Customize Fleet Counts or Board Size (re-generates both fleets cleanly)
  const applyFleetConfig = (nextSize: 8 | 10, nextCounts: FleetCounts) => {
    const totalShips = getFleetTotalShips(nextCounts);
    const totalCells = getFleetTotalCells(nextCounts);
    if (totalShips < 1 || totalCells > maxAllowedCellsForSize(nextSize)) {
      soundFx.playDrop();
      return;
    }
    soundFx.playBeep(540, 0.04, 'triangle');
    const fresh = createFresh(st.mode, nextSize, nextCounts);
    setSt(fresh);
    setSelectedShipId(fresh.ships[1][0]?.id || 1);
    if (st.mode === 'p2p' && p2pStatus.connected && myP2PRole === 1) {
      btManager.send({ game: 'battleship', type: 'CONFIG', payload: { size: nextSize, fleetCounts: nextCounts } });
    }
  };

  const adjustVesselCount = (type: VesselType, delta: -1 | 1) => {
    const spec = VESSEL_SPECS.find((s) => s.type === type);
    if (!spec) return;
    const cur = st.fleetCounts[type] || 0;
    const nextVal = Math.max(0, Math.min(spec.maxCount, cur + delta));
    if (nextVal === cur) return;
    applyFleetConfig(st.size, { ...st.fleetCounts, [type]: nextVal });
  };

  const placeShipAt = (r: number, c: number) => {
    const owner = activeSetupOwner;
    const targetShip = st.ships[owner].find((s) => s.id === selectedShipId);
    if (!targetShip) return;
    if (!canPlaceShip(st.size, st.ships[owner], targetShip.id, targetShip.len, r, c, horiz)) {
      soundFx.playDrop();
      return;
    }
    soundFx.playMove();
    const nextShips = st.ships[owner].map((s) =>
      s.id === targetShip.id ? { ...s, r, c, horiz } : s
    );
    setSt((prev) => ({ ...prev, ships: { ...prev.ships, [owner]: nextShips } }));
  };

  const confirmSetup = () => {
    soundFx.playMatch();
    if (st.mode === 'cpu') {
      setSt((prev) => ({ ...prev, phase: 'battle', turn: 1 }));
    } else if (st.mode === 'local') {
      if (st.setupPlayer === 1) {
        setSt((prev) => ({ ...prev, setupPlayer: 2, phase: 'pass', nextPhaseAfterPass: 'setup' }));
      } else {
        setSt((prev) => ({ ...prev, phase: 'pass', nextPhaseAfterPass: 'battle', turn: 1 }));
      }
    } else {
      btManager.send({ game: 'battleship', type: 'READY' });
      setP2pReady((r) => {
        const next = { ...r, me: true };
        if (next.me && next.peer) {
          setSt((prev) => ({ ...prev, phase: 'battle', turn: 1 }));
        }
        return next;
      });
    }
  };

  // Same count for the computer and for a linked friend; two players on one phone are not ranked
  useResult(st.winner, () => {
    if (st.mode === 'local') return;
    const me: 1 | 2 = st.mode === 'p2p' ? myP2PRole : 1;
    const fired = st.shots[me].filter((x) => x > 0).length;
    const points = Math.max(80, getFleetTotalCells(st.fleetCounts) * 14 + st.size * 22 - fired * 2);
    recordGameStats('battleship', st.winner === me ? points : 0, st.winner === me);
  });

  const fireAt = useCallback(
    (r: number, c: number) => {
      if (st.phase !== 'battle' || st.winner !== 0) return;
      const actor: 1 | 2 = st.mode === 'p2p' ? myP2PRole : st.turn;
      if (st.mode === 'cpu' && st.turn !== 1) return;
      if (st.mode === 'p2p' && st.turn !== myP2PRole) return;
      const idx = r * st.size + c;
      if (st.shots[actor][idx] !== 0) return;

      soundFx.playShoot();

      if (st.mode === 'p2p') {
        btManager.send({ game: 'battleship', type: 'FIRE', payload: { idx } });
        return;
      }

      const opp: 1 | 2 = actor === 1 ? 2 : 1;
      const oppGrid = buildShipGrid(st.size, st.ships[opp]);
      const targetShipId = oppGrid[idx];
      const hit = targetShipId > 0;
      const nextShots = [...st.shots[actor]];
      nextShots[idx] = hit ? 2 : 1;
      const sunkIds = getSunkShipIds(st.size, st.ships[opp], nextShots);
      const sunk = hit && sunkIds.has(targetShipId);
      const sunkShip = sunk ? st.ships[opp].find((s) => s.id === targetShipId) : undefined;

      spawnShellFX(radarFxRef.current, r, c, hit, sunk, true);
      if (sunk) triggerChainSunkFX(radarFxRef.current, sunkShip);

      window.setTimeout(() => {
        if (hit) soundFx.playExplosion();
        else soundFx.playSplash();
      }, 240);

      if (sunkIds.size >= st.ships[opp].length) {
        soundFx.playVictory('battleship');
        setSt((prev) => ({
          ...prev,
          shots: { ...prev.shots, [actor]: nextShots },
          phase: 'over',
          winner: actor,
        }));
        return;
      }

      const spec = sunkShip ? VESSEL_SPECS.find((v) => v.type === sunkShip.type) : null;
      setStatusMsg(
        sunk && spec
          ? ar
            ? `💥 أغرقت ${spec.nameAr} بالكامل! اقصف مجدداً!`
            : `💥 Sunk enemy ${spec.nameEn}! Fire again!`
          : hit
            ? ar
              ? '🔥 إصابة مباشرة! دور إضافي!'
              : '🔥 Direct hit! Bonus shot!'
            : ar
              ? '🌊 في الماء!'
              : '🌊 Splash!'
      );

      if (st.mode === 'local' && !hit) {
        window.setTimeout(() => {
          setSt((prev) => ({
            ...prev,
            shots: { ...prev.shots, [actor]: nextShots },
            turn: opp,
            phase: 'pass',
            nextPhaseAfterPass: 'battle',
          }));
        }, 420);
        setSt((prev) => ({ ...prev, shots: { ...prev.shots, [actor]: nextShots } }));
      } else {
        setSt((prev) => ({
          ...prev,
          shots: { ...prev.shots, [actor]: nextShots },
          turn: hit ? actor : opp,
        }));
      }
    },
    [st, myP2PRole, ar, triggerChainSunkFX]
  );

  const switchMode = (m: Mode) => {
    soundFx.playBeep(540, 0.04, 'triangle');
    clearGameState('battleship');
    setStatusMsg('');
    if (m === 'p2p' && !p2pStatus.connected) {
      onOpenP2P?.();
    }
    setP2pReady({ me: false, peer: false });
    setSt(createFresh(m, st.size, st.fleetCounts));
  };

  const resetGame = () => {
    soundFx.playBeep(520, 0.04, 'triangle');
    clearGameState('battleship');
    setStatusMsg('');
    setP2pReady({ me: false, peer: false });
    if (st.mode === 'p2p' && p2pStatus.connected) {
      btManager.send({ game: 'battleship', type: 'RESET' });
    }
    setSt(createFresh(st.mode, st.size, st.fleetCounts));
  };

  const bsLost = st.phase === 'over' && (st.mode === 'cpu' ? st.winner === 2 : st.mode === 'p2p' && st.winner !== myP2PRole);
  const viewerRole: 1 | 2 = st.mode === 'cpu' ? 1 : st.mode === 'p2p' ? myP2PRole : st.turn;
  const oppRole: 1 | 2 = viewerRole === 1 ? 2 : 1;
  const myFleet = st.ships[viewerRole];
  const oppFleet = st.ships[oppRole];
  const myShots = st.shots[viewerRole];
  const oppShots = st.shots[oppRole];

  const mySunkIds = useMemo(() => getSunkShipIds(st.size, myFleet, oppShots), [st.size, myFleet, oppShots]);
  const oppSunkIds = useMemo(() => getSunkShipIds(st.size, oppFleet, myShots), [st.size, oppFleet, myShots]);

  const myAlive = Math.max(0, myFleet.length - mySunkIds.size);
  const oppAlive = st.mode === 'p2p' ? null : Math.max(0, oppFleet.length - oppSunkIds.size);

  const canCustomizeFleet =
    st.phase === 'setup' && (st.mode === 'cpu' || (st.mode === 'local' && st.setupPlayer === 1) || (st.mode === 'p2p' && myP2PRole === 1));

  const selectedShip = setupFleet.find((s) => s.id === selectedShipId) || setupFleet[0] || null;
  const usedCells = getFleetTotalCells(st.fleetCounts);
  const maxCells = maxAllowedCellsForSize(st.size);
  const canFireNow =
    st.phase === 'battle' &&
    ((st.mode === 'cpu' && st.turn === 1) ||
      st.mode === 'local' ||
      (st.mode === 'p2p' && st.turn === myP2PRole));

  return (
    <div className="w-full max-w-5xl mx-auto flex flex-col items-center gap-3 select-none">
      {/* Top Mode & Reset Bar */}
      <div className="w-full flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            type="button"
            onClick={() => switchMode('cpu')}
            className={`px-2.5 py-1.5 rounded-xl font-extrabold flex items-center gap-1 cursor-pointer ${st.mode === 'cpu' ? 'arcade-btn-primary' : 'arcade-btn'}`}
          >
            <Bot className="w-3.5 h-3.5" />
            <span>{ar ? 'ضد الأدميرال' : 'vs CPU'}</span>
          </button>
          <button
            type="button"
            onClick={() => switchMode('local')}
            className={`px-2.5 py-1.5 rounded-xl font-extrabold flex items-center gap-1 cursor-pointer ${st.mode === 'local' ? 'arcade-btn-primary' : 'arcade-btn'}`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>{ar ? 'لاعبان (تمرير)' : '2P Pass'}</span>
          </button>
          <button
            type="button"
            onClick={() => switchMode('p2p')}
            className={`px-2.5 py-1.5 rounded-xl font-extrabold flex items-center gap-1 cursor-pointer ${st.mode === 'p2p' ? 'arcade-btn-primary' : 'arcade-btn'}`}
          >
            <Wifi className="w-3.5 h-3.5" />
            <span>{ar ? 'واي فاي' : 'Offline P2P'}</span>
          </button>
        </div>

        <button type="button" onClick={resetGame} className="arcade-btn px-2.5 py-1.5 rounded-xl font-bold flex items-center gap-1 cursor-pointer">
          <RotateCcw className="w-3.5 h-3.5" />
          <span>{ar ? 'جديد' : 'Reset'}</span>
        </button>
      </div>

      {/* PASS-AND-PLAY PRIVACY CURTAIN */}
      {st.phase === 'pass' && (
        <div className="w-full max-w-md arcade-panel rounded-3xl p-6 text-center space-y-4">
          <div className="w-14 h-14 mx-auto rounded-2xl arcade-well flex items-center justify-center text-2xl">🛡️</div>
          <h3 className="text-base font-black">
            {st.nextPhaseAfterPass === 'setup'
              ? ar
                ? 'مرّر الجهاز للاعب 2 لترتيب أسطوله'
                : 'Pass device to Player 2 to arrange fleet'
              : ar
                ? `مرّر الجهاز للاعب ${st.turn} لبدء دوره (لا تطلّع على السفن!)`
                : `Pass device to Player ${st.turn} for their turn (No peeking!)`}
          </h3>
          <button
            type="button"
            onClick={() => {
              soundFx.playBeep(620, 0.05, 'triangle');
              setSt((prev) => ({
                ...prev,
                phase: prev.nextPhaseAfterPass === 'setup' ? 'setup' : 'battle',
                nextPhaseAfterPass: 'battle',
              }));
            }}
            className="arcade-btn-primary w-full py-3 rounded-2xl font-black text-sm cursor-pointer"
          >
            {ar ? 'أنا جاهز — ابدأ!' : "I'm Ready — Continue!"}
          </button>
        </div>
      )}

      {/* 3D FLEET SETUP + CUSTOM FLEET BUILDER */}
      {st.phase === 'setup' && (
        <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-3 items-start">
          {/* Left/Top: 3D Interactive Deployment Ocean */}
          <div className="lg:col-span-7 space-y-2.5">
            <div className="arcade-well rounded-2xl p-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-black flex items-center gap-1.5">
                <Anchor className="w-4 h-4 arcade-accent" />
                <span>
                  {ar
                    ? `نشر الأسطول 3D (اللاعب ${activeSetupOwner})`
                    : `3D Fleet Deployment (Player ${activeSetupOwner})`}
                </span>
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    soundFx.playBeep(500, 0.03, 'triangle');
                    setHoriz((h) => !h);
                  }}
                  className="arcade-btn px-2.5 py-1 rounded-lg font-bold flex items-center gap-1 cursor-pointer"
                  title={ar ? 'تدوير اتجاه السفينة (أو زر R)' : 'Rotate ship (or press R)'}
                >
                  <RotateCw className="w-3.5 h-3.5" />
                  <span>{horiz ? (ar ? 'أفقي' : 'Horiz') : ar ? 'عمودي' : 'Vert'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    soundFx.playMove();
                    setSt((prev) => ({
                      ...prev,
                      ships: { ...prev.ships, [activeSetupOwner]: generateRandomFleet(prev.size, prev.fleetCounts) },
                    }));
                  }}
                  className="arcade-btn px-2.5 py-1 rounded-lg font-bold flex items-center gap-1 cursor-pointer"
                >
                  <Shuffle className="w-3.5 h-3.5" />
                  <span>{ar ? 'عشوائي' : 'Shuffle'}</span>
                </button>
              </div>
            </div>

            {/* Interactive 3D Isometric Deployment Arena */}
            <OceanCanvas3D
              size={st.size}
              mode="setup"
              ships={setupFleet}
              shots={new Array<number>(st.size * st.size).fill(0)}
              sunkShipIds={new Set<number>()}
              fxRef={ownFxRef}
              interactive={true}
              onCellClick={placeShipAt}
              onRightClick={() => setHoriz((h) => !h)}
              ghostConfig={
                selectedShip
                  ? { shipId: selectedShip.id, type: selectedShip.type, len: selectedShip.len, horiz }
                  : null
              }
              aspectClass="aspect-[16/11]"
            />

            {/* Selectable Fleet Pieces to Move Manually */}
            <div className="flex flex-wrap justify-center gap-1.5">
              {setupFleet.map((ship, idx) => {
                const spec = VESSEL_SPECS.find((v) => v.type === ship.type)!;
                const active = selectedShip?.id === ship.id;
                return (
                  <button
                    key={ship.id}
                    type="button"
                    onClick={() => {
                      soundFx.playBeep(560, 0.03, 'triangle');
                      setSelectedShipId(ship.id);
                      setHoriz(ship.horiz);
                    }}
                    className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold flex items-center gap-1.5 cursor-pointer transition-all ${
                      active ? 'arcade-btn-primary scale-105 shadow' : 'arcade-btn'
                    }`}
                  >
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: spec.accent }}
                    />
                    <span>
                      {ar ? spec.nameAr : spec.nameEn} #{idx + 1}
                    </span>
                    <span className="opacity-70 font-num">({ship.len})</span>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={confirmSetup}
              disabled={st.mode === 'p2p' && p2pReady.me}
              className="arcade-btn-primary w-full py-3 rounded-2xl font-black text-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 shadow-lg"
            >
              <Shield className="w-4 h-4" />
              <span>
                {st.mode === 'p2p' && p2pReady.me
                  ? ar
                    ? 'بانتظار جاهزية الخصم...'
                    : 'Waiting for opponent...'
                  : st.mode === 'local' && st.setupPlayer === 1
                    ? ar
                      ? 'تثبيت أسطول لاعب 1 ← تمرير للاعب 2'
                      : 'Lock P1 Fleet → Pass to P2'
                    : ar
                      ? 'تثبيت الأسطول وبدء المعركة 3D ⚓'
                      : 'Lock Fleet & Start 3D Battle ⚓'}
              </span>
            </button>
          </div>

          {/* Right/Bottom: Custom Fleet Builder & Presets */}
          <div className="lg:col-span-5 arcade-panel rounded-3xl p-3.5 space-y-3 text-xs">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setShowBuilder((b) => !b)}
                className="font-black text-xs sm:text-sm flex items-center gap-1.5 cursor-pointer"
              >
                <Sliders className="w-4 h-4 arcade-accent" />
                <span>{ar ? 'تخصيص الأسطول والبحر' : 'Custom Fleet & Ocean'}</span>
              </button>
              <span className="text-[11px] font-num arcade-muted font-bold">
                {getFleetTotalShips(st.fleetCounts)} {ar ? 'سفينة' : 'ships'} · {usedCells}/{maxCells}
              </span>
            </div>

            {showBuilder && (
              <div className="space-y-3">
                {/* Board Size Switcher */}
                {canCustomizeFleet && (
                  <div className="flex items-center justify-between gap-2 arcade-well rounded-xl p-2">
                    <span className="font-bold flex items-center gap-1.5">
                      <Grid2x2 className="w-3.5 h-3.5 arcade-accent" />
                      <span>{ar ? 'حجم البحر:' : 'Ocean Grid:'}</span>
                    </span>
                    <div className="flex items-center gap-1">
                      {([8, 10] as const).map((sz) => (
                        <button
                          key={sz}
                          type="button"
                          onClick={() => applyFleetConfig(sz, st.fleetCounts)}
                          className={`px-2.5 py-1 rounded-lg font-black font-num cursor-pointer ${
                            st.size === sz ? 'arcade-btn-primary' : 'arcade-btn'
                          }`}
                        >
                          {sz}×{sz}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Ready Fleet Presets */}
                {canCustomizeFleet && (
                  <div className="grid grid-cols-2 gap-1.5">
                    {FLEET_PRESETS.map((preset) => {
                      const isMatch = VESSEL_SPECS.every(
                        (s) => (st.fleetCounts[s.type] || 0) === (preset.counts[s.type] || 0)
                      );
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => applyFleetConfig(st.size, preset.counts)}
                          className={`px-2.5 py-2 rounded-xl text-[11px] font-extrabold text-center cursor-pointer transition-all ${
                            isMatch ? 'arcade-btn-primary shadow' : 'arcade-btn'
                          }`}
                        >
                          {ar ? preset.nameAr : preset.nameEn}
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Individual Vessel Class Counters */}
                <div className="space-y-1.5">
                  {VESSEL_SPECS.map((spec) => {
                    const count = st.fleetCounts[spec.type] || 0;
                    const canAdd =
                      canCustomizeFleet &&
                      count < spec.maxCount &&
                      usedCells + spec.len <= maxCells;
                    const canSub = canCustomizeFleet && count > 0 && getFleetTotalShips(st.fleetCounts) > 1;
                    return (
                      <div
                        key={spec.type}
                        className="arcade-well rounded-xl px-2.5 py-2 flex items-center justify-between gap-2"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: spec.accent }}
                          />
                          <div className="min-w-0">
                            <div className="font-extrabold truncate">
                              {ar ? spec.nameAr : spec.nameEn}
                            </div>
                            <div className="flex items-center gap-0.5 mt-0.5">
                              {Array.from({ length: spec.len }).map((_, idx) => (
                                <span
                                  key={idx}
                                  className="w-2.5 h-1.5 rounded-sm"
                                  style={{ backgroundColor: spec.accent, opacity: 0.75 }}
                                />
                              ))}
                              <span className="text-[10px] arcade-muted ms-1 font-num">
                                {spec.len} {ar ? 'خانة' : 'cells'}
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0" dir="ltr">
                          <button
                            type="button"
                            disabled={!canSub}
                            onClick={() => adjustVesselCount(spec.type, -1)}
                            className="arcade-btn w-7 h-7 rounded-lg flex items-center justify-center disabled:opacity-30 cursor-pointer"
                            aria-label={`Remove ${spec.nameEn}`}
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="w-5 text-center font-black font-num text-sm">{count}</span>
                          <button
                            type="button"
                            disabled={!canAdd}
                            onClick={() => adjustVesselCount(spec.type, 1)}
                            className="arcade-btn w-7 h-7 rounded-lg flex items-center justify-center disabled:opacity-30 cursor-pointer"
                            aria-label={`Add ${spec.nameEn}`}
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <p className="text-[10px] arcade-muted text-center leading-relaxed">
                  {ar
                    ? 'اختر عدد الحاملات، البوارج، الغواصات، المدمّرات والزوارق كما تشاء — انقر على البحر 3D لنقل السفينة المختارة أو انقر بالزر الأيمن لتدويرها.'
                    : 'Customize carriers, battleships, submarines, destroyers & speedboats — click the 3D ocean to position or right-click to rotate.'}
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 3D BATTLE PHASE */}
      {(st.phase === 'battle' || st.phase === 'over') && (
        <div className="w-full space-y-3">
          {/* Status Telemetry Bar */}
          <div className="arcade-well rounded-2xl px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="font-black flex items-center gap-2">
              <Crosshair className="w-4 h-4 arcade-accent" />
              <span>
                {st.phase === 'over'
                  ? ar
                    ? `انتهت المعركة — فاز اللاعب ${st.winner}!`
                    : `Battle Over — Player ${st.winner} Wins!`
                  : canFireNow
                    ? ar
                      ? 'دورك الآن — استهدف رادار العدو 3D!'
                      : 'Your turn — strike Enemy 3D Radar!'
                    : st.mode === 'cpu'
                      ? ar
                        ? 'الأدميرال يطلق قذيفة...'
                        : 'Admiral firing...'
                      : ar
                        ? 'دور الخصم...'
                        : 'Opponent turn...'}
              </span>
            </div>
            <div className="flex items-center gap-3 font-num font-bold">
              <span style={{ color: 'var(--arcade-cool)' }}>
                {ar ? `أسطولك: ${myAlive}/${myFleet.length}` : `Your Fleet: ${myAlive}/${myFleet.length}`}
              </span>
              {oppAlive !== null && (
                <span style={{ color: 'var(--arcade-warn)' }}>
                  {ar ? `العدو: ${oppAlive}/${oppFleet.length}` : `Enemy: ${oppAlive}/${oppFleet.length}`}
                </span>
              )}
            </div>
          </div>

          {statusMsg && (
            <div className="text-center text-xs font-black arcade-accent animate-pulse">{statusMsg}</div>
          )}

          {/* Dual 3D Isometric Naval Arenas */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5 items-start">
            {/* Enemy 3D Radar Ocean (Interactive Targeting) */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between px-1 text-xs font-black">
                <span className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-amber-400 animate-ping" />
                  <span>{ar ? '🎯 رادار العدو 3D (انقر للقصف)' : '🎯 Enemy 3D Radar (Tap to Strike)'}</span>
                </span>
                <span className="text-[10px] arcade-muted font-num">{st.size}×{st.size}</span>
              </div>
              <OceanCanvas3D
                size={st.size}
                mode="radar"
                ships={oppFleet}
                shots={myShots}
                sunkShipIds={oppSunkIds}
                fxRef={radarFxRef}
                interactive={canFireNow}
                onCellClick={fireAt}
                aspectClass="aspect-[16/11]"
              />
            </div>

            {/* Your Own 3D Fleet Ocean */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between px-1 text-xs font-black">
                <span className="flex items-center gap-1.5">
                  <Shield className="w-3.5 h-3.5 text-sky-400" />
                  <span>{ar ? '⚓ أسطولك البحري 3D' : '⚓ Your 3D Naval Fleet'}</span>
                </span>
                <span className="text-[10px] arcade-muted font-num">
                  {myFleet.length - mySunkIds.size} {ar ? 'متبقية' : 'afloat'}
                </span>
              </div>
              <OceanCanvas3D
                size={st.size}
                mode="own"
                ships={myFleet}
                shots={oppShots}
                sunkShipIds={mySunkIds}
                fxRef={ownFxRef}
                interactive={false}
                aspectClass="aspect-[16/11]"
              />
            </div>
          </div>

          {/* Remaining Enemy Fleet Class Tracker (shows which exact vessel classes remain!) */}
          {st.mode !== 'p2p' && (
            <div className="arcade-well rounded-2xl px-3 py-2 flex flex-wrap items-center justify-center gap-2 text-[11px]">
              <span className="font-bold arcade-muted">{ar ? 'سفن العدو:' : 'Enemy Vessels:'}</span>
              {oppFleet.map((s) => {
                const spec = VESSEL_SPECS.find((v) => v.type === s.type)!;
                const isSunk = oppSunkIds.has(s.id);
                return (
                  <span
                    key={s.id}
                    className={`px-2 py-0.5 rounded-lg font-bold border flex items-center gap-1 transition-all ${
                      isSunk ? 'opacity-40 line-through' : ''
                    }`}
                    style={{
                      borderColor: isSunk ? '#ef4444' : spec.accent,
                      color: isSunk ? '#f87171' : undefined,
                    }}
                  >
                    <span
                      className="w-1.5 h-1.5 rounded-full"
                      style={{ backgroundColor: isSunk ? '#ef4444' : spec.accent }}
                    />
                    <span>{ar ? spec.nameAr : spec.nameEn}</span>
                  </span>
                );
              })}
            </div>
          )}
        </div>
      )}

      {st.phase === 'over' && bsLost && <Defeat gameId="battleship" headline={ar ? 'غرق أسطولك!' : 'Your fleet sank!'} onReplay={resetGame} replayLabel={ar ? 'معركة جديدة' : 'New battle'} />}
      {st.phase === 'over' && !bsLost && (
        <VictoryOverlay
          gameId="battleship"
          headline={
            st.mode === 'cpu'
              ? st.winner === 1
                ? ar
                  ? 'انتصار بحري ساحق!'
                  : 'NAVAL VICTORY!'
                : ar
                  ? 'تدمّر أسطولك!'
                  : 'FLEET DESTROYED!'
              : ar
                ? `فاز اللاعب ${st.winner}!`
                : `PLAYER ${st.winner} WINS!`
          }
          subline={
            ar
              ? `دقة القصف: ${myShots.filter((x) => x === 2).length} إصابة من ${myShots.filter((x) => x > 0).length} قذيفة`
              : `Accuracy: ${myShots.filter((x) => x === 2).length} hits / ${myShots.filter((x) => x > 0).length} shots`
          }
          onReplay={resetGame}
          replayLabel={ar ? 'معركة جديدة' : 'New Battle'}
        />
      )}
    </div>
  );
};
