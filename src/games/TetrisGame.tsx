import React, { useState, useEffect, useCallback, useRef } from 'react';
import { soundFx } from '../utils/audio';
import { saveGameState, loadGameState, recordGameStats } from '../utils/storage';
import { Play, Pause, RotateCcw, Trophy } from 'lucide-react';
import { VirtualGamepad } from '../components/VirtualGamepad';
import { Language } from '../types/arcade';
import { VictoryOverlay } from '../components/VictoryOverlay';
import { BOX, Sparks, hex, seeded, type Look, type Vec3 } from '../engine/stage';
import { LevelPicker, useStage } from '../engine/useStage';

export type TetrominoType = 'I' | 'O' | 'T' | 'S' | 'Z' | 'J' | 'L';

interface TetrisPiece {
  type: TetrominoType;
  shape: number[][];
  x: number;
  y: number;
}

interface TetrisState {
  grid: number[][];
  currentPiece: TetrisPiece | null;
  nextPieceType: TetrominoType;
  heldPieceType: TetrominoType | null;
  canHold: boolean;
  score: number;
  lines: number;
  level: number;
  isGameOver: boolean;
  isPaused: boolean;
  /** 0 = endless, otherwise the stage being played */
  stage: number;
  goal: number;
  reached: number;
  isWon: boolean;
}

const LAST = 300;
export const BLOCKS = ['#000000', '#35d0f2', '#f7cf3d', '#b57bf5', '#59d977', '#f4606c', '#5b8df7', '#f79a3e', '#8d97a8'];
const RGB = BLOCKS.map(hex);

/** Every stage grows from its number: what is already on the board, how many lines, how fast. */
function buildStage(n: number): { grid: number[][]; goal: number; speed: number } {
  const r = seeded(n * 17 + 3);
  const grid = createEmptyGrid();
  const rows = Math.min(12, 1 + Math.floor(n / 14 + r() * 4));
  const style = Math.floor(r() * 4);
  let hole = Math.floor(r() * 10);
  for (let i = 0; i < rows; i++) {
    const row = grid[19 - i];
    for (let c = 0; c < 10; c++) {
      const d = Math.abs(c - 4.5);
      const full =
        style === 0 ? c !== hole
        : style === 1 ? d > 0.6 + (i % 5) * 0.9
        : style === 2 ? (c + i) % 4 !== hole % 4
        : d < 4.6 - (i % 5) || r() < 0.2;
      if (full) row[c] = 1 + Math.floor(r() * 7);
    }
    if (r() < 0.35) hole = Math.floor(r() * 10);
    if (row.every(Boolean)) row[hole] = 0;
  }
  return { grid, goal: 4 + Math.min(21, Math.floor(n / 14)) + (rows > 8 ? 2 : 0), speed: 1 + Math.min(9, Math.floor(n / 32)) };
}

const LOOKS: Look[] = ([
  ['#101c3c', '#31508a', [0.9, 1, 1.2]],
  ['#2a1038', '#8a3a78', [1.2, 0.9, 1.1]],
  ['#08261f', '#2f7a5f', [0.9, 1.2, 1]],
  ['#2e1408', '#a5552a', [1.3, 1, 0.8]],
  ['#0a0a12', '#3a3a58', [1, 1, 1.1]],
] as [string, string, Vec3][]).map(([top, fog, light]) => ({
  top: hex(top), fog: hex(fog), ground: hex('#20263a'), sun: [0.45, 0.75, 0.7], light, far: 130, stars: 1,
}));

const TETROMINOES: Record<TetrominoType, { shape: number[][]; colorId: number }> = {
  I: { shape: [[0, 0, 0, 0], [1, 1, 1, 1], [0, 0, 0, 0], [0, 0, 0, 0]], colorId: 1 },
  O: { shape: [[1, 1], [1, 1]], colorId: 2 },
  T: { shape: [[0, 1, 0], [1, 1, 1], [0, 0, 0]], colorId: 3 },
  S: { shape: [[0, 1, 1], [1, 1, 0], [0, 0, 0]], colorId: 4 },
  Z: { shape: [[1, 1, 0], [0, 1, 1], [0, 0, 0]], colorId: 5 },
  J: { shape: [[1, 0, 0], [1, 1, 1], [0, 0, 0]], colorId: 6 },
  L: { shape: [[0, 0, 1], [1, 1, 1], [0, 0, 0]], colorId: 7 },
};

const PIECE_TYPES: TetrominoType[] = ['I', 'O', 'T', 'S', 'Z', 'J', 'L'];

// All seven pieces come once in every seven: nobody loses because of bad luck.
let bag: TetrominoType[] = [];
function getRandomPieceType(): TetrominoType {
  if (!bag.length) bag = [...PIECE_TYPES];
  return bag.splice(Math.floor(Math.random() * bag.length), 1)[0];
}

function freshGame(stage: number, reached: number, isPaused: boolean): TetrisState {
  const s = stage ? buildStage(stage) : { grid: createEmptyGrid(), goal: 0, speed: 1 };
  return {
    grid: s.grid, currentPiece: spawnPiece(getRandomPieceType()), nextPieceType: getRandomPieceType(), heldPieceType: null,
    canHold: true, score: 0, lines: 0, level: s.speed, isGameOver: false, isPaused, stage, goal: s.goal, reached, isWon: false,
  };
}

function spawnPiece(type: TetrominoType): TetrisPiece {
  const shape = TETROMINOES[type].shape.map((row) => [...row]);
  const x = Math.floor((10 - shape[0].length) / 2);
  return { type, shape, x, y: 0 };
}

function createEmptyGrid(): number[][] {
  return Array.from({ length: 20 }, () => Array(10).fill(0));
}

function checkCollision(
  grid: number[][],
  piece: TetrisPiece,
  offsetX = 0,
  offsetY = 0,
  newShape?: number[][]
): boolean {
  const shape = newShape || piece.shape;
  for (let r = 0; r < shape.length; r++) {
    for (let c = 0; c < shape[r].length; c++) {
      if (shape[r][c] !== 0) {
        const nx = piece.x + c + offsetX;
        const ny = piece.y + r + offsetY;
        if (nx < 0 || nx >= 10 || ny >= 20) return true;
        if (ny >= 0 && grid[ny][nx] !== 0) return true;
      }
    }
  }
  return false;
}

function rotateMatrix(matrix: number[][]): number[][] {
  const N = matrix.length;
  const result: number[][] = Array.from({ length: N }, () => Array(N).fill(0));
  for (let r = 0; r < N; r++) {
    for (let c = 0; c < N; c++) {
      result[c][N - 1 - r] = matrix[r][c];
    }
  }
  return result;
}

interface TetrisProps {
  lang: Language;
}

export const TetrisGame: React.FC<TetrisProps> = ({ lang }) => {
  const ar = lang === 'ar';

  const [state, setState] = useState<TetrisState>(() => {
    const saved = loadGameState<TetrisState>('tetris');
    if (saved?.grid?.length === 20 && saved.goal !== undefined && !saved.isGameOver && !saved.isWon) return { ...saved, isPaused: true };
    return freshGame(saved?.stage ?? 1, saved?.reached || 1, true);
  });

  const stateRef = useRef(state);
  stateRef.current = state;

  useEffect(() => {
    saveGameState('tetris', state);
  }, [state]);

  const sparks = useRef(new Sparks());
  const feel = useRef({ x: 0, y: 0, shake: 0, lean: 0, id: '' });

  const lockPieceAndNext = useCallback(() => {
    const { grid, currentPiece, nextPieceType, score, lines, level, stage, goal } = stateRef.current;
    if (!currentPiece) return;

    soundFx.playDrop();
    const newGrid = grid.map((r) => [...r]);
    const colorId = TETROMINOES[currentPiece.type].colorId;

    for (let r = 0; r < currentPiece.shape.length; r++) {
      for (let c = 0; c < currentPiece.shape[r].length; c++) {
        if (currentPiece.shape[r][c] !== 0) {
          const gy = currentPiece.y + r;
          const gx = currentPiece.x + c;
          if (gy >= 0 && gy < 20 && gx >= 0 && gx < 10) {
            newGrid[gy][gx] = colorId;
          }
        }
      }
    }

    let clearedCount = 0;
    const remainingRows = newGrid.filter((row) => {
      const full = row.every((cell) => cell !== 0);
      if (full) clearedCount++;
      return !full;
    });
    while (remainingRows.length < 20) {
      remainingRows.unshift(Array(10).fill(0));
    }

    if (clearedCount > 0) {
      soundFx.playLineClear();
      feel.current.shake = clearedCount * 0.35;
      newGrid.forEach((row, r) => {
        if (row.every((v) => v !== 0)) row.forEach((v, c) => sparks.current.burst(c - 4.5, 19.5 - r, 0.5, clearedCount > 3 ? 6 : 4, 7, 0.38, RGB[v]));
      });
    }

    const linePoints = [0, 100, 300, 500, 800];
    const addedScore = (linePoints[clearedCount] || 0) * level;
    const totalLines = lines + clearedCount;
    const newLevel = stage ? level : Math.floor(totalLines / 10) + 1;
    const isWon = stage > 0 && totalLines >= goal;
    const bonus = isWon ? 200 + stage * 10 : 0;

    const nextCurrent = spawnPiece(nextPieceType);
    const brandNext = getRandomPieceType();
    const isGameOver = !isWon && checkCollision(remainingRows, nextCurrent);

    if (isGameOver) {
      soundFx.playGameOver();
      recordGameStats('tetris', score + addedScore, false);
    }

    if (isWon) recordGameStats('tetris', score + addedScore + bonus, true);

    setState((prev) => ({
      ...prev,
      isWon,
      reached: isWon ? Math.min(LAST, Math.max(prev.reached, stage + 1)) : prev.reached,
      grid: remainingRows,
      currentPiece: isGameOver || isWon ? null : nextCurrent,
      nextPieceType: brandNext,
      canHold: true,
      score: prev.score + addedScore + bonus,
      lines: totalLines,
      level: newLevel,
      isGameOver,
    }));
  }, []);

  const moveHorizontal = useCallback((dir: number) => {
    const { grid, currentPiece, isPaused, isGameOver } = stateRef.current;
    if (isPaused || isGameOver || !currentPiece) return;
    if (!checkCollision(grid, currentPiece, dir, 0)) {
      soundFx.playMove();
      setState((prev) => ({
        ...prev,
        currentPiece: prev.currentPiece
          ? { ...prev.currentPiece, x: prev.currentPiece.x + dir }
          : null,
      }));
    }
  }, []);

  const moveDown = useCallback((byHand = true): boolean => {
    const { grid, currentPiece, isPaused, isGameOver } = stateRef.current;
    if (isPaused || isGameOver || !currentPiece) return false;
    if (!checkCollision(grid, currentPiece, 0, 1)) {
      setState((prev) => ({
        ...prev,
        currentPiece: prev.currentPiece
          ? { ...prev.currentPiece, y: prev.currentPiece.y + 1 }
          : null,
        score: prev.score + (byHand ? 1 : 0),
      }));
      return true;
    }
    lockPieceAndNext();
    return false;
  }, [lockPieceAndNext]);

  const hardDrop = useCallback(() => {
    const { grid, currentPiece, isPaused, isGameOver } = stateRef.current;
    if (isPaused || isGameOver || !currentPiece) return;

    let dropDist = 0;
    while (!checkCollision(grid, currentPiece, 0, dropDist + 1)) dropDist++;

    const droppedPiece = { ...currentPiece, y: currentPiece.y + dropDist };
    stateRef.current = {
      ...stateRef.current,
      currentPiece: droppedPiece,
      score: stateRef.current.score + dropDist * 2,
    };
    setState((prev) => ({
      ...prev,
      currentPiece: droppedPiece,
      score: prev.score + dropDist * 2,
    }));
    feel.current.shake = Math.min(0.3, dropDist * 0.03);
    lockPieceAndNext();
  }, [lockPieceAndNext]);

  const rotate = useCallback(() => {
    const { grid, currentPiece, isPaused, isGameOver } = stateRef.current;
    if (isPaused || isGameOver || !currentPiece) return;
    const rotatedShape = rotateMatrix(currentPiece.shape);
    for (const kick of [0, -1, 1, -2, 2]) {
      if (!checkCollision(grid, currentPiece, kick, 0, rotatedShape)) {
        soundFx.playRotate();
        setState((prev) => ({
          ...prev,
          currentPiece: prev.currentPiece
            ? { ...prev.currentPiece, shape: rotatedShape, x: prev.currentPiece.x + kick }
            : null,
        }));
        return;
      }
    }
  }, []);

  const holdPiece = useCallback(() => {
    const { currentPiece, heldPieceType, nextPieceType, canHold, isPaused, isGameOver } =
      stateRef.current;
    if (isPaused || isGameOver || !currentPiece || !canHold) return;
    soundFx.playCardFlip();
    const currentType = currentPiece.type;
    if (heldPieceType === null) {
      setState((prev) => ({
        ...prev,
        heldPieceType: currentType,
        currentPiece: spawnPiece(nextPieceType),
        nextPieceType: getRandomPieceType(),
        canHold: false,
      }));
    } else {
      setState((prev) => ({
        ...prev,
        heldPieceType: currentType,
        currentPiece: spawnPiece(heldPieceType),
        canHold: false,
      }));
    }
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
          moveHorizontal(-1);
          break;
        case 'ArrowRight':
        case 'd':
        case 'D':
          moveHorizontal(1);
          break;
        case 'ArrowDown':
        case 's':
        case 'S':
          moveDown();
          break;
        case 'ArrowUp':
        case 'w':
        case 'W':
          rotate();
          break;
        case ' ':
          hardDrop();
          break;
        case 'c':
        case 'C':
          holdPiece();
          break;
        case 'p':
        case 'P':
          setState((p) => (p.isGameOver ? p : { ...p, isPaused: !p.isPaused }));
          break;
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [moveHorizontal, moveDown, rotate, hardDrop, holdPiece]);

  useEffect(() => {
    if (state.isPaused || state.isGameOver) return;
    const speed = Math.max(120, 780 - (state.level - 1) * 65);
    const timer = window.setInterval(() => moveDown(false), speed);
    return () => window.clearInterval(timer);
  }, [state.isPaused, state.isGameOver, state.level, moveDown]);

  useEffect(() => {
    const hide = () => document.hidden && setState((p) => (p.isGameOver || p.isWon ? p : { ...p, isPaused: true }));
    document.addEventListener('visibilitychange', hide);
    return () => document.removeEventListener('visibilitychange', hide);
  }, []);

  const play = (stage: number, paused = false) => {
    soundFx.playBeep(440, 0.1);
    setState((p) => freshGame(stage, p.reached, paused));
  };
  const resetGame = () => play(state.stage);

  const { ref, ok } = useStage((g, dt) => {
    const s = stateRef.current, f = feel.current, p = s.currentPiece;
    f.shake *= Math.exp(-7 * dt);
    const look = LOOKS[(s.stage ? Math.floor((s.stage - 1) / 10) : s.level - 1) % LOOKS.length];
    f.lean += (((p ? p.x - 3.5 : 0) * 0.55) - f.lean) * Math.min(1, dt * 3);
    const q = () => (Math.random() - 0.5) * f.shake;
    g.begin([f.lean + Math.sin(g.time * 0.4) * 1.4 + q(), 12.4 + q(), 36], [0, 10 + q() * 0.5, 0], 0.4, look);
    // The well
    const rim = look.fog;
    g.add(BOX, 0, 10, -0.85, 10.2, 20.2, 0.5, look.top);
    for (const x of [-5.3, 5.3]) g.add(BOX, x, 9.9, 0, 0.5, 20.6, 1.6, rim, 0.12);
    g.add(BOX, 0, -0.35, 0, 11.1, 0.6, 1.6, rim, 0.12);
    for (let c = 1; c < 10; c++) g.add(BOX, c - 5, 10, -0.58, 0.03, 20, 0.02, rim, 0.05);
    const cube = (c: number, r: number, id: number, glow = 0) => g.add(BOX, c - 4.5, 19.5 - r, 0, 0.97, 0.97, 0.97, RGB[id], glow);
    s.grid.forEach((row, r) => row.forEach((v, c) => v && cube(c, r, v, s.isGameOver ? 0 : 0.03)));
    if (p) {
      const color = TETROMINOES[p.type].colorId;
      let drop = 0;
      while (!checkCollision(s.grid, p, 0, drop + 1)) drop++;
      const id = p.type + s.lines + s.nextPieceType + s.heldPieceType;
      if (f.id !== id) {
        f.id = id;
        f.x = p.x;
        f.y = p.y - 1;
      }
      const k = Math.min(1, dt * 24);
      f.x += (p.x - f.x) * k;
      f.y += (p.y - f.y) * k;
      p.shape.forEach((row, r) => row.forEach((v, c) => {
        if (!v) return;
        if (drop > 0) g.add(BOX, p.x + c - 4.5, 19.5 - p.y - drop - r, -0.4, 0.86, 0.86, 0.1, RGB[color], 0.1);
        cube(f.x + c, f.y + r, color, 0.1);
        g.glow(f.x + c - 4.5, 19.5 - f.y - r, 0.3, 1.1, RGB[color], 0.13);
      }));
    }
    sparks.current.draw(g, dt, 16);
    g.end(0.13);
  });

  if (import.meta.env.VITE_TEST) (window as any).__tetris = { buildStage, TETROMINOES, checkCollision, stateRef, setState, play };

  // Fingers on the board: drag to move, tap to turn, flick down to drop
  const touch = useRef<{ x: number; y: number; x0: number; y0: number; t: number; moved: boolean } | null>(null);
  const onDown = (e: React.PointerEvent<HTMLDivElement>) => {
    touch.current = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: performance.now(), moved: false };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const t = touch.current;
    if (!t) return;
    const cell = e.currentTarget.clientWidth / 15;
    const dx = Math.trunc((e.clientX - t.x) / cell), dy = Math.trunc((e.clientY - t.y) / cell);
    if (dx) {
      moveHorizontal(Math.sign(dx));
      t.x += Math.sign(dx) * cell;
      t.moved = true;
    } else if (dy > 0 && performance.now() - t.t > 180) {
      moveDown();
      t.y += cell;
      t.moved = true;
    }
  };
  const onUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const t = touch.current;
    touch.current = null;
    if (!t || state.isPaused) return;
    const dy = e.clientY - t.y0, ms = performance.now() - t.t;
    if (dy > 60 && ms < 260 && Math.abs(e.clientX - t.x0) < dy) hardDrop();
    else if (!t.moved && Math.hypot(e.clientX - t.x0, dy) < 12) rotate();
  };

  const renderMiniPiece = (type: TetrominoType) => {
    const { shape, colorId } = TETROMINOES[type];
    const rows = shape.filter((r) => r.some(Boolean));
    return (
      <div className="grid gap-0.5 h-6 content-center" style={{ gridTemplateColumns: `repeat(${shape[0].length}, 9px)` }}>
        {rows.flatMap((row, r) =>
          row.map((v, c) => <span key={`${r}-${c}`} className="h-[9px] rounded-[2px]" style={{ background: v ? BLOCKS[colorId] : 'none' }} />)
        )}
      </div>
    );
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
            <span>{ar ? 'إعادة' : 'New Game'}</span>
          </button>
          <button
            type="button"
            onClick={() => !state.isGameOver && setState((p) => ({ ...p, isPaused: !p.isPaused }))}
            className="arcade-btn-primary flex items-center gap-1 px-3 py-1.5 rounded text-xs"
          >
            {state.isPaused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
            <span>{state.isPaused ? (ar ? 'ابدأ' : 'Play') : (ar ? 'إيقاف' : 'Pause')}</span>
          </button>
        </div>

        <div className="flex items-center gap-3 tabular-nums">
          <span><span className="arcade-muted">{ar ? 'النقاط:' : 'Score:'} </span><strong className="arcade-accent">{state.score}</strong></span>
          <span><span className="arcade-muted">{ar ? 'الأسطر:' : 'Lines:'} </span><strong dir="ltr">{state.lines}{state.stage ? ` / ${state.goal}` : ''}</strong></span>
          <span><span className="arcade-muted">{state.stage ? (ar ? 'مرحلة:' : 'Stage:') : ar ? 'سرعة:' : 'Speed:'} </span><strong>{state.stage || state.level}</strong></span>
        </div>
      </div>

      <div
        className="relative w-full max-w-[400px] mx-auto rounded-3xl overflow-hidden touch-none bg-black"
        style={{ aspectRatio: '14 / 21', boxShadow: 'var(--shadow-elevated)' }}
        dir="ltr"
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={() => (touch.current = null)}
      >
        <canvas ref={ref} className="absolute inset-0 w-full h-full block" />
        {!ok && <p className="absolute inset-0 flex items-center justify-center p-8 text-center text-white">{ar ? 'هالمتصفح ما بيدعم الرسم الثلاثي الأبعاد. جرب Chrome.' : 'This browser cannot draw 3D. Try Chrome.'}</p>}
        <button
          type="button"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={holdPiece}
          disabled={!state.canHold || state.isPaused}
          aria-label={ar ? 'احتفاظ' : 'Hold'}
          className="absolute top-2 left-2 w-14 h-16 rounded-xl bg-black/45 border border-white/20 text-white flex flex-col items-center justify-center gap-1 disabled:opacity-50 cursor-pointer"
        >
          <span className="text-[10px] font-bold">{ar ? 'احتفظ' : 'HOLD'}</span>
          {state.heldPieceType ? renderMiniPiece(state.heldPieceType) : <span className="h-6">+</span>}
        </button>
        <div className="absolute top-2 right-2 w-14 h-16 rounded-xl bg-black/45 border border-white/20 text-white flex flex-col items-center justify-center gap-1 pointer-events-none">
          <span className="text-[10px] font-bold">{ar ? 'الجاي' : 'NEXT'}</span>
          {renderMiniPiece(state.nextPieceType)}
        </div>

        {state.isPaused && !state.isGameOver && !state.isWon && ok && (
          <div className="absolute inset-0 flex flex-col items-center justify-end gap-3 p-6 text-white text-center" style={{ background: 'linear-gradient(transparent, #000d 70%)' }} dir={ar ? 'rtl' : 'ltr'} onPointerDown={(e) => e.stopPropagation()}>
            <div className="grid grid-cols-2 gap-1 p-1 rounded-2xl bg-black/50 text-sm font-bold w-full max-w-[260px]">
              <button type="button" onClick={() => !state.stage && play(state.reached, true)} className={`py-2 rounded-xl cursor-pointer ${state.stage ? 'arcade-btn-primary' : ''}`}>{ar ? 'مراحل' : 'Stages'}</button>
              <button type="button" onClick={() => state.stage && play(0, true)} className={`py-2 rounded-xl cursor-pointer ${state.stage ? '' : 'arcade-btn-primary'}`}>{ar ? 'بلا نهاية' : 'Endless'}</button>
            </div>
            {state.stage > 0 && (
              <LevelPicker level={state.stage} reached={state.reached} last={LAST} onPick={(n) => play(n, true)} label={ar ? `امسح ${state.goal} أسطر` : `Clear ${state.goal} lines`} />
            )}
            <button type="button" onClick={() => setState((p) => ({ ...p, isPaused: false }))} className="arcade-btn-primary px-10 py-3.5 rounded-2xl text-base font-extrabold flex items-center gap-2 cursor-pointer">
              <Play className="w-5 h-5" />
              {ar ? 'يلا نلعب' : 'Play'}
            </button>
          </div>
        )}
      </div>

      {/* Controls hint */}
      <div className="arcade-panel rounded px-3 py-2 text-[11px] arcade-muted text-center">
        {ar
          ? 'اسحب لتحرك، اكبس لتدوّر، اسحب بسرعة لتحت لتنزل.'
          : 'Drag to move, tap to turn, flick down to drop.'}
      </div>

      <VirtualGamepad
        lang={lang}
        onDirection={(dir) => {
          if (dir === 'LEFT') moveHorizontal(-1);
          if (dir === 'RIGHT') moveHorizontal(1);
          if (dir === 'DOWN') moveDown();
          if (dir === 'UP') rotate();
        }}
        onActionA={hardDrop}
        onActionB={rotate}
        labelA={ar ? 'إسقاط' : 'Drop'}
        labelB={ar ? 'تدوير' : 'Rotate'}
      />

      {state.isWon && (
        <VictoryOverlay
          gameId="tetris"
          headline={ar ? `خلصت المرحلة ${state.stage}!` : `STAGE ${state.stage} CLEAR!`}
          score={state.score}
          onReplay={() => play(Math.min(LAST, state.stage + 1))}
          replayLabel={ar ? 'المرحلة الجاية' : 'Next stage'}
        />
      )}
      {state.isGameOver && state.score >= 200 && (
        <VictoryOverlay
          gameId="tetris"
          headline={ar ? 'أداء رائع! ▙' : 'AWESOME RUN! ▙'}
          score={state.score}
          subline={`${state.lines} ▤ · L${state.level}`}
          onReplay={resetGame}
          replayLabel={ar ? 'العب مجدداً' : 'Play Again'}
        />
      )}
      {state.isGameOver && state.score < 200 && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 text-center">
          <div className="arcade-mother-board rounded-2xl p-6 max-w-sm w-full shadow-2xl">
            <Trophy className="w-12 h-12 mx-auto mb-3" style={{ color: 'var(--arcade-warn)' }} />
            <h3 className="text-xl font-bold mb-2">{ar ? 'انتهت اللعبة' : 'Game Over'}</h3>
            <div className="arcade-panel rounded-xl p-3 text-xs flex justify-around tabular-nums mb-4">
              <span>{ar ? 'النقاط:' : 'Score:'} <strong className="arcade-accent">{state.score}</strong></span>
              <span>{ar ? 'الأسطر:' : 'Lines:'} <strong>{state.lines}</strong></span>
              <span>{ar ? 'المستوى:' : 'Level:'} <strong>{state.level}</strong></span>
            </div>
            <button
              type="button"
              onClick={resetGame}
              className="arcade-btn-primary w-full py-2.5 rounded-xl text-sm"
            >
              {ar ? 'العب مجدداً' : 'Play Again'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
