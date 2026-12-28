import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Language } from '../types/arcade';
import { soundFx } from '../utils/audio';
import { saveGameState, loadGameState, clearGameState, recordGameStats } from '../utils/storage';
import { btManager, P2PStatus } from '../utils/bluetooth';
import { VictoryOverlay } from '../components/VictoryOverlay';
import { RotateCcw, Shuffle, Wifi, Users, Bot, Shield, Crosshair, RotateCw } from 'lucide-react';

interface BattleshipGameProps {
  lang: Language;
  onOpenP2P?: () => void;
}

const SIZE = 8;
const SHIP_DEFS = [
  { id: 1, len: 4, nameEn: 'Carrier', nameAr: 'حاملة' },
  { id: 2, len: 3, nameEn: 'Cruiser', nameAr: 'طراد' },
  { id: 3, len: 3, nameEn: 'Sub', nameAr: 'غواصة' },
  { id: 4, len: 2, nameEn: 'Destroyer', nameAr: 'مدمرة' },
  { id: 5, len: 2, nameEn: 'Patrol', nameAr: 'زورق' },
];

type Mode = 'cpu' | 'local' | 'p2p';
type Phase = 'setup' | 'pass' | 'battle' | 'over';

interface SavedBS {
  mode: Mode;
  phase: Phase;
  nextPhaseAfterPass?: 'setup' | 'battle';
  turn: 1 | 2;
  ships: { 1: number[]; 2: number[] }; // 0 empty, 1..5 shipId
  shots: { 1: number[]; 2: number[] }; // 0 unknown, 1 miss, 2 hit (shots fired BY player 1 / 2)
  winner: 0 | 1 | 2;
  setupPlayer: 1 | 2;
}

function generateRandomFleet(): number[] {
  const grid = Array(SIZE * SIZE).fill(0);
  for (const ship of SHIP_DEFS) {
    let placed = false;
    for (let tries = 0; tries < 200 && !placed; tries++) {
      const horiz = Math.random() < 0.5;
      const r = Math.floor(Math.random() * (horiz ? SIZE : SIZE - ship.len + 1));
      const c = Math.floor(Math.random() * (horiz ? SIZE - ship.len + 1 : SIZE));
      let ok = true;
      for (let k = 0; k < ship.len; k++) {
        const nr = horiz ? r : r + k;
        const nc = horiz ? c + k : c;
        if (grid[nr * SIZE + nc] !== 0) {
          ok = false;
          break;
        }
      }
      if (ok) {
        for (let k = 0; k < ship.len; k++) {
          const nr = horiz ? r : r + k;
          const nc = horiz ? c + k : c;
          grid[nr * SIZE + nc] = ship.id;
        }
        placed = true;
      }
    }
  }
  return grid;
}

function createFresh(mode: Mode): SavedBS {
  return {
    mode,
    phase: 'setup',
    nextPhaseAfterPass: 'battle',
    turn: 1,
    ships: { 1: generateRandomFleet(), 2: generateRandomFleet() },
    shots: { 1: Array(SIZE * SIZE).fill(0), 2: Array(SIZE * SIZE).fill(0) },
    winner: 0,
    setupPlayer: 1,
  };
}

function countRemainingShips(ships: number[], oppShots: number[]): number {
  let alive = 0;
  for (const def of SHIP_DEFS) {
    const hasIntact = ships.some((v, idx) => v === def.id && oppShots[idx] !== 2);
    if (hasIntact) alive++;
  }
  return alive;
}

function isShipSunk(shipId: number, ships: number[], oppShots: number[]): boolean {
  if (!shipId) return false;
  return ships.every((v, idx) => v !== shipId || oppShots[idx] === 2);
}

// Smart Admiral AI: hunts adjacent squares around wounded unsunk hits, else checkerboard search
function pickAiShot(playerShips: number[], aiShots: number[]): number {
  const woundedHits: number[] = [];
  for (let i = 0; i < SIZE * SIZE; i++) {
    if (aiShots[i] === 2 && !isShipSunk(playerShips[i], playerShips, aiShots)) {
      woundedHits.push(i);
    }
  }

  const candidates: number[] = [];
  if (woundedHits.length > 0) {
    // Prefer aligned neighbors if 2+ hits on a line
    for (const h of woundedHits) {
      const r = Math.floor(h / SIZE);
      const c = h % SIZE;
      for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
        const nr = r + dr;
        const nc = c + dc;
        if (nr >= 0 && nr < SIZE && nc >= 0 && nc < SIZE) {
          const idx = nr * SIZE + nc;
          if (aiShots[idx] === 0) candidates.push(idx);
        }
      }
    }
    if (candidates.length > 0) {
      return candidates[Math.floor(Math.random() * candidates.length)];
    }
  }

  const parity: number[] = [];
  const allOpen: number[] = [];
  for (let i = 0; i < SIZE * SIZE; i++) {
    if (aiShots[i] === 0) {
      allOpen.push(i);
      const r = Math.floor(i / SIZE);
      const c = i % SIZE;
      if ((r + c) % 2 === 0) parity.push(i);
    }
  }
  const pool = parity.length > 0 ? parity : allOpen;
  return pool[Math.floor(Math.random() * pool.length)] ?? 0;
}

export const BattleshipGame: React.FC<BattleshipGameProps> = ({ lang, onOpenP2P }) => {
  const ar = lang === 'ar';
  const [st, setSt] = useState<SavedBS>(() => loadGameState<SavedBS>('battleship') || createFresh('cpu'));
  const [selectedShipId, setSelectedShipId] = useState<number>(1);
  const [horiz, setHoriz] = useState<boolean>(true);
  const [statusMsg, setStatusMsg] = useState<string>('');
  const [p2pStatus, setP2pStatus] = useState<P2PStatus>(btManager.status);
  const [p2pReady, setP2pReady] = useState<{ me: boolean; peer: boolean }>({ me: false, peer: false });
  const stRef = useRef(st);
  stRef.current = st;

  const myP2PRole: 1 | 2 = p2pStatus.role === 'guest' ? 2 : 1;

  useEffect(() => {
    saveGameState('battleship', st);
  }, [st]);

  useEffect(() => btManager.onStatus(setP2pStatus), []);

  // Auto-switch to P2P mode when connected
  useEffect(() => {
    if (p2pStatus.connected && stRef.current.mode !== 'p2p') {
      setSt(createFresh('p2p'));
      setP2pReady({ me: false, peer: false });
    }
  }, [p2pStatus.connected]);

  // Listen for P2P packets
  useEffect(() => {
    return btManager.onMessage((msg) => {
      if (msg.game !== 'battleship') return;
      if (msg.type === 'READY') {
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
        const shipId = cur.ships[myRole][idx];
        const hit = shipId > 0;
        const nextOppShots = [...cur.shots[oppRole]];
        nextOppShots[idx] = hit ? 2 : 1;
        const sunk = hit && isShipSunk(shipId, cur.ships[myRole], nextOppShots);
        const rem = countRemainingShips(cur.ships[myRole], nextOppShots);
        const lost = rem === 0;

        btManager.send({
          game: 'battleship',
          type: 'RESULT',
          payload: { idx, hit, sunk, won: lost },
        });

        if (hit) soundFx.playExplosion();
        else soundFx.playDrop();

        setSt((prev) => ({
          ...prev,
          shots: { ...prev.shots, [oppRole]: nextOppShots },
          turn: hit ? oppRole : myRole,
          phase: lost ? 'over' : 'battle',
          winner: lost ? oppRole : 0,
        }));
      } else if (msg.type === 'RESULT') {
        const { idx, hit, sunk, won } = msg.payload as { idx: number; hit: boolean; sunk: boolean; won: boolean };
        const myRole: 1 | 2 = btManager.status.role === 'guest' ? 2 : 1;
        const oppRole: 1 | 2 = myRole === 1 ? 2 : 1;
        if (won) soundFx.playVictory('battleship');
        else if (hit) soundFx.playExplosion();
        else soundFx.playBeep(260, 0.08, 'sine');

        setStatusMsg(
          sunk
            ? ar
              ? '💥 أغرقت سفينة للعدو! دور إضافي!'
              : '💥 Enemy ship sunk! Fire again!'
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
          return {
            ...prev,
            shots: { ...prev.shots, [myRole]: nextMyShots },
            turn: hit ? myRole : oppRole,
            phase: won ? 'over' : 'battle',
            winner: won ? myRole : 0,
          };
        });
      } else if (msg.type === 'RESET') {
        setSt(createFresh('p2p'));
        setP2pReady({ me: false, peer: false });
        setStatusMsg('');
      }
    });
  }, [ar]);

  // CPU turn loop
  useEffect(() => {
    if (st.mode !== 'cpu' || st.phase !== 'battle' || st.turn !== 2 || st.winner !== 0) return;
    const t = window.setTimeout(() => {
      setSt((prev) => {
        if (prev.phase !== 'battle' || prev.turn !== 2) return prev;
        const idx = pickAiShot(prev.ships[1], prev.shots[2]);
        const hit = prev.ships[1][idx] > 0;
        const nextShots2 = [...prev.shots[2]];
        nextShots2[idx] = hit ? 2 : 1;
        if (hit) soundFx.playExplosion();
        else soundFx.playBeep(240, 0.07, 'sine');

        const rem = countRemainingShips(prev.ships[1], nextShots2);
        if (rem === 0) {
          soundFx.playGameOver();
          recordGameStats('battleship', 0, false);
          return { ...prev, shots: { ...prev.shots, 2: nextShots2 }, phase: 'over', winner: 2 };
        }
        return {
          ...prev,
          shots: { ...prev.shots, 2: nextShots2 },
          turn: hit ? 2 : 1,
        };
      });
    }, 520);
    return () => window.clearTimeout(t);
  }, [st.mode, st.phase, st.turn, st.winner, st.shots]);

  const placeShipAt = (idx: number) => {
    const owner = st.mode === 'p2p' ? myP2PRole : st.setupPlayer;
    const def = SHIP_DEFS.find((d) => d.id === selectedShipId);
    if (!def) return;
    const r = Math.floor(idx / SIZE);
    const c = idx % SIZE;
    if ((horiz && c + def.len > SIZE) || (!horiz && r + def.len > SIZE)) {
      soundFx.playDrop();
      return;
    }
    const nextGrid = st.ships[owner].map((v) => (v === def.id ? 0 : v));
    for (let k = 0; k < def.len; k++) {
      const nr = horiz ? r : r + k;
      const nc = horiz ? c + k : c;
      if (nextGrid[nr * SIZE + nc] !== 0) {
        soundFx.playDrop();
        return;
      }
    }
    for (let k = 0; k < def.len; k++) {
      const nr = horiz ? r : r + k;
      const nc = horiz ? c + k : c;
      nextGrid[nr * SIZE + nc] = def.id;
    }
    soundFx.playMove();
    setSt((prev) => ({ ...prev, ships: { ...prev.ships, [owner]: nextGrid } }));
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

  const fireAt = useCallback(
    (idx: number) => {
      if (st.phase !== 'battle' || st.winner !== 0) return;
      const actor: 1 | 2 = st.mode === 'p2p' ? myP2PRole : st.turn;
      if (st.mode === 'cpu' && st.turn !== 1) return;
      if (st.mode === 'p2p' && st.turn !== myP2PRole) return;
      if (st.shots[actor][idx] !== 0) return;

      if (st.mode === 'p2p') {
        soundFx.playShoot();
        btManager.send({ game: 'battleship', type: 'FIRE', payload: { idx } });
        return;
      }

      const opp: 1 | 2 = actor === 1 ? 2 : 1;
      const targetShip = st.ships[opp][idx];
      const hit = targetShip > 0;
      const nextShots = [...st.shots[actor]];
      nextShots[idx] = hit ? 2 : 1;
      const sunk = hit && isShipSunk(targetShip, st.ships[opp], nextShots);
      const rem = countRemainingShips(st.ships[opp], nextShots);

      if (rem === 0) {
        soundFx.playVictory('battleship');
        const shotsFired = nextShots.filter((x) => x > 0).length;
        const accuracyScore = Math.max(50, 220 - shotsFired * 2);
        recordGameStats('battleship', accuracyScore, actor === 1);
        setSt((prev) => ({
          ...prev,
          shots: { ...prev.shots, [actor]: nextShots },
          phase: 'over',
          winner: actor,
        }));
        return;
      }

      if (hit) soundFx.playExplosion();
      else soundFx.playBeep(280, 0.08, 'sine');

      setStatusMsg(
        sunk
          ? ar
            ? '💥 أغرقت سفينة كاملة! اقصف مجدداً'
            : '💥 Ship sunk! Fire again!'
          : hit
            ? ar
              ? '🔥 إصابة مباشرة! دور إضافي'
              : '🔥 Direct hit! Bonus shot!'
            : ar
              ? '🌊 في الماء!'
              : '🌊 Splash!'
      );

      if (st.mode === 'local' && !hit) {
        setSt((prev) => ({
          ...prev,
          shots: { ...prev.shots, [actor]: nextShots },
          turn: opp,
          phase: 'pass',
          nextPhaseAfterPass: 'battle',
        }));
      } else {
        setSt((prev) => ({
          ...prev,
          shots: { ...prev.shots, [actor]: nextShots },
          turn: hit ? actor : opp,
        }));
      }
    },
    [st, myP2PRole, ar]
  );

  const switchMode = (m: Mode) => {
    soundFx.playBeep(540, 0.04, 'triangle');
    clearGameState('battleship');
    setStatusMsg('');
    if (m === 'p2p' && !p2pStatus.connected) {
      onOpenP2P?.();
    }
    setP2pReady({ me: false, peer: false });
    setSt(createFresh(m));
  };

  const resetGame = () => {
    soundFx.playBeep(520, 0.04, 'triangle');
    clearGameState('battleship');
    setStatusMsg('');
    setP2pReady({ me: false, peer: false });
    if (st.mode === 'p2p' && p2pStatus.connected) {
      btManager.send({ game: 'battleship', type: 'RESET' });
    }
    setSt(createFresh(st.mode));
  };

  const viewerRole: 1 | 2 = st.mode === 'cpu' ? 1 : st.mode === 'p2p' ? myP2PRole : st.turn;
  const oppRole: 1 | 2 = viewerRole === 1 ? 2 : 1;
  const myFleet = st.ships[viewerRole];
  const myShots = st.shots[viewerRole];
  const oppShots = st.shots[oppRole];
  const myAlive = countRemainingShips(myFleet, oppShots);
  const oppAlive = st.mode === 'p2p' ? null : countRemainingShips(st.ships[oppRole], myShots);

  return (
    <div className="w-full max-w-3xl mx-auto flex flex-col items-center gap-3 select-none">
      {/* Mode Bar */}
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
            <span>{ar ? 'ربط أوفلاين' : 'Offline P2P'}</span>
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

      {/* FLEET SETUP PHASE */}
      {st.phase === 'setup' && (
        <div className="w-full max-w-md space-y-3">
          <div className="arcade-well rounded-2xl p-3 flex items-center justify-between gap-2 text-xs">
            <span className="font-extrabold">
              {ar
                ? `رتّب أسطولك (اللاعب ${st.mode === 'p2p' ? myP2PRole : st.setupPlayer})`
                : `Deploy Fleet (Player ${st.mode === 'p2p' ? myP2PRole : st.setupPlayer})`}
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setHoriz((h) => !h)}
                className="arcade-btn px-2.5 py-1 rounded-lg font-bold flex items-center gap-1 cursor-pointer"
              >
                <RotateCw className="w-3.5 h-3.5" />
                <span>{horiz ? (ar ? 'أفقي' : 'Horiz') : ar ? 'عمودي' : 'Vert'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  soundFx.playMove();
                  const owner = st.mode === 'p2p' ? myP2PRole : st.setupPlayer;
                  setSt((prev) => ({ ...prev, ships: { ...prev.ships, [owner]: generateRandomFleet() } }));
                }}
                className="arcade-btn px-2.5 py-1 rounded-lg font-bold flex items-center gap-1 cursor-pointer"
              >
                <Shuffle className="w-3.5 h-3.5" />
                <span>{ar ? 'عشوائي' : 'Shuffle'}</span>
              </button>
            </div>
          </div>

          {/* Ship Selector */}
          <div className="flex items-center justify-center gap-1.5 flex-wrap">
            {SHIP_DEFS.map((d) => (
              <button
                key={d.id}
                type="button"
                onClick={() => setSelectedShipId(d.id)}
                className={`px-2.5 py-1 rounded-xl text-[11px] font-bold cursor-pointer ${selectedShipId === d.id ? 'arcade-btn-primary' : 'arcade-btn'}`}
              >
                {ar ? d.nameAr : d.nameEn} ({d.len})
              </button>
            ))}
          </div>

          {/* Setup 8x8 Ocean Grid */}
          <div
            className="grid grid-cols-8 gap-1 p-2 rounded-2xl border-2 shadow-xl mx-auto"
            style={{ backgroundColor: '#071b2d', borderColor: 'var(--arcade-border-strong)' }}
            dir="ltr"
          >
            {st.ships[st.mode === 'p2p' ? myP2PRole : st.setupPlayer].map((cell, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => placeShipAt(idx)}
                className="aspect-square rounded-lg border transition-all flex items-center justify-center cursor-pointer active:scale-95"
                style={{
                  backgroundColor: cell > 0 ? (cell === selectedShipId ? '#38bdf8' : '#2563eb') : '#0c2a44',
                  borderColor: cell > 0 ? '#bae6fd' : 'rgba(125,211,252,0.14)',
                }}
              >
                {cell > 0 && <span className="w-2 h-2 rounded-full bg-white/75" />}
              </button>
            ))}
          </div>

          <button
            type="button"
            disabled={st.mode === 'p2p' && p2pReady.me}
            onClick={confirmSetup}
            className="arcade-btn-primary w-full py-3 rounded-2xl font-black text-sm cursor-pointer disabled:opacity-60"
          >
            {st.mode === 'p2p' && p2pReady.me
              ? ar
                ? 'بانتظار جاهزية الطرف الآخر...'
                : 'Waiting for opponent to ready up...'
              : st.mode === 'local' && st.setupPlayer === 1
                ? ar
                  ? '⚓ تثبيت أسطول اللاعب 1 ← ترتيب اللاعب 2'
                  : '⚓ Lock Player 1 Fleet → Player 2 Setup'
                : ar
                  ? '⚓ تثبيت الأسطول وبدء المعركة'
                  : '⚓ Lock Fleet & Start Battle'}
          </button>
        </div>
      )}

      {/* BATTLE PHASE */}
      {(st.phase === 'battle' || st.phase === 'over') && (
        <div className="relative w-full space-y-3">
          {/* Status Header */}
          <div className="arcade-panel rounded-2xl px-3.5 py-2 flex items-center justify-between gap-2 text-xs flex-wrap">
            <span className="font-extrabold flex items-center gap-1.5" style={{ color: 'var(--arcade-primary)' }}>
              <Crosshair className="w-4 h-4" />
              <span>
                {st.turn === viewerRole
                  ? ar
                    ? 'دورك! اختر مربعاً على رادار العدو'
                    : 'Your Turn! Tap enemy radar to fire'
                  : ar
                    ? 'دور الخصم...'
                    : 'Opponent firing...'}
              </span>
            </span>
            <span className="text-[11px] font-bold arcade-muted">
              {statusMsg || (ar ? `سفنك: ${myAlive}/5` : `Your ships: ${myAlive}/5`)}
              {oppAlive !== null && (ar ? ` · العدو: ${oppAlive}/5` : ` · Enemy: ${oppAlive}/5`)}
            </span>
          </div>

          {/* Dual Ocean Boards */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start" dir="ltr">
            {/* Enemy Radar */}
            <div className="space-y-1.5">
              <div className="text-xs font-extrabold text-center flex items-center justify-center gap-1.5" style={{ color: 'var(--arcade-danger)' }}>
                <Crosshair className="w-3.5 h-3.5" />
                <span>{ar ? 'رادار العدو (اضغط للقصف)' : 'Enemy Radar (Tap to Fire)'}</span>
              </div>
              <div
                className="grid grid-cols-8 gap-1 p-2 rounded-2xl border-2 shadow-2xl"
                style={{
                  background: 'radial-gradient(circle at 50% 50%, #0d3344 0%, #061826 100%)',
                  borderColor: st.turn === viewerRole ? 'var(--arcade-primary)' : 'var(--arcade-border)',
                }}
              >
                {myShots.map((shot, idx) => {
                  const sunkHere =
                    shot === 2 && st.mode !== 'p2p' && isShipSunk(st.ships[oppRole][idx], st.ships[oppRole], myShots);
                  return (
                    <button
                      key={idx}
                      type="button"
                      disabled={shot !== 0 || st.turn !== viewerRole || st.phase === 'over'}
                      onClick={() => fireAt(idx)}
                      className="aspect-square rounded-lg border text-sm font-black flex items-center justify-center transition-transform active:scale-90 cursor-pointer disabled:cursor-default"
                      style={{
                        backgroundColor:
                          shot === 2 ? (sunkHere ? '#991b1b' : '#dc2626') : shot === 1 ? '#16354d' : 'rgba(14,116,144,0.16)',
                        borderColor:
                          shot === 2 ? '#fca5a5' : shot === 1 ? 'rgba(125,211,252,0.22)' : 'rgba(56,189,248,0.28)',
                      }}
                    >
                      {shot === 2 ? (sunkHere ? '☠' : '💥') : shot === 1 ? '•' : ''}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* My Fleet */}
            <div className="space-y-1.5">
              <div className="text-xs font-extrabold text-center flex items-center justify-center gap-1.5" style={{ color: 'var(--arcade-cool)' }}>
                <Shield className="w-3.5 h-3.5" />
                <span>{ar ? `أسطولك (${myAlive}/5 باقية)` : `Your Fleet (${myAlive}/5 intact)`}</span>
              </div>
              <div
                className="grid grid-cols-8 gap-1 p-2 rounded-2xl border shadow-xl opacity-95"
                style={{
                  backgroundColor: '#071b2d',
                  borderColor: 'var(--arcade-border)',
                }}
              >
                {myFleet.map((shipId, idx) => {
                  const hit = oppShots[idx] === 2;
                  const miss = oppShots[idx] === 1;
                  return (
                    <div
                      key={idx}
                      className="aspect-square rounded-lg border text-xs font-black flex items-center justify-center"
                      style={{
                        backgroundColor: hit ? '#dc2626' : shipId > 0 ? '#2563eb' : miss ? '#16354d' : '#0b253b',
                        borderColor: hit ? '#fca5a5' : shipId > 0 ? '#93c5fd' : 'rgba(125,211,252,0.12)',
                      }}
                    >
                      {hit ? '🔥' : miss ? '•' : ''}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {st.winner !== 0 && (
            <VictoryOverlay
              gameId="battleship"
              headline={
                st.mode === 'cpu'
                  ? st.winner === 1
                    ? ar
                      ? 'انتصار بحري ساحق!'
                      : 'Naval Victory!'
                    : ar
                      ? 'أغرق الأدميرال أسطولك!'
                      : 'Fleet Sunk!'
                  : ar
                    ? `فاز اللاعب ${st.winner}!`
                    : `Player ${st.winner} Wins!`
              }
              subline={ar ? 'معركة تكتيكية رائعة' : 'Tactical fleet command'}
              onReplay={resetGame}
              replayLabel={ar ? 'معركة جديدة' : 'New Battle'}
            />
          )}
        </div>
      )}
    </div>
  );
};
