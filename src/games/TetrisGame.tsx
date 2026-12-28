import React, { useState, useEffect, useCallback, useRef } from 'react';
import { soundFx } from '../utils/audio';
import { saveGameState, loadGameState, recordGameStats } from '../utils/storage';
import { Play, Pause, RotateCcw, Trophy } from 'lucide-react';
import { VirtualGamepad } from '../components/VirtualGamepad';
import { Language } from '../types/arcade';
import { VictoryOverlay } from '../components/VictoryOverlay';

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
}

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

function getRandomPieceType(): TetrominoType {
  return PIECE_TYPES[Math.floor(Math.random() * PIECE_TYPES.length)];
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
    if (saved && saved.grid && saved.grid.length === 20) {
      return { ...saved, isPaused: true };
    }
    return {
      grid: createEmptyGrid(),
      currentPiece: spawnPiece(getRandomPieceType()),
      nextPieceType: getRandomPieceType(),
      heldPieceType: null,
      canHold: true,
      score: 0,
      lines: 0,
      level: 1,
      isGameOver: false,
      isPaused: true,
    };
  });

  const stateRef = useRef(state);
  stateRef.current = state;

  useEffect(() => {
    saveGameState('tetris', state);
  }, [state]);

  const lockPieceAndNext = useCallback(() => {
    const { grid, currentPiece, nextPieceType, score, lines, level } = stateRef.current;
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

    if (clearedCount > 0) soundFx.playLineClear();

    const linePoints = [0, 100, 300, 500, 800];
    const addedScore = (linePoints[clearedCount] || 0) * level;
    const totalLines = lines + clearedCount;
    const newLevel = Math.floor(totalLines / 10) + 1;

    const nextCurrent = spawnPiece(nextPieceType);
    const brandNext = getRandomPieceType();
    const isGameOver = checkCollision(remainingRows, nextCurrent);

    if (isGameOver) {
      soundFx.playGameOver();
      recordGameStats('tetris', score + addedScore, false);
    }

    setState((prev) => ({
      ...prev,
      grid: remainingRows,
      currentPiece: isGameOver ? null : nextCurrent,
      nextPieceType: brandNext,
      canHold: true,
      score: prev.score + addedScore,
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

  const moveDown = useCallback((): boolean => {
    const { grid, currentPiece, isPaused, isGameOver } = stateRef.current;
    if (isPaused || isGameOver || !currentPiece) return false;
    if (!checkCollision(grid, currentPiece, 0, 1)) {
      setState((prev) => ({
        ...prev,
        currentPiece: prev.currentPiece
          ? { ...prev.currentPiece, y: prev.currentPiece.y + 1 }
          : null,
        score: prev.score + 1,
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
    const timer = window.setInterval(moveDown, speed);
    return () => window.clearInterval(timer);
  }, [state.isPaused, state.isGameOver, state.level, moveDown]);

  const resetGame = () => {
    soundFx.playBeep(440, 0.1);
    setState({
      grid: createEmptyGrid(),
      currentPiece: spawnPiece(getRandomPieceType()),
      nextPieceType: getRandomPieceType(),
      heldPieceType: null,
      canHold: true,
      score: 0,
      lines: 0,
      level: 1,
      isGameOver: false,
      isPaused: false,
    });
  };

  const getGhostY = () => {
    if (!state.currentPiece) return 0;
    let dist = 0;
    while (!checkCollision(state.grid, state.currentPiece, 0, dist + 1)) dist++;
    return state.currentPiece.y + dist;
  };
  const ghostY = getGhostY();

  const renderMiniPiece = (type: TetrominoType, color: string) => (
    <div className="grid grid-cols-4 gap-0.5">
      {TETROMINOES[type].shape.map((row, r) =>
        row.map((cell, c) => (
          <span
            key={`${r}-${c}`}
            className="w-3 h-3 rounded-[1px]"
            style={{ backgroundColor: cell ? color : 'transparent' }}
          />
        ))
      )}
    </div>
  );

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
          <span><span className="arcade-muted">{ar ? 'الأسطر:' : 'Lines:'} </span><strong>{state.lines}</strong></span>
          <span><span className="arcade-muted">{ar ? 'مستوى:' : 'Lv:'} </span><strong>{state.level}</strong></span>
        </div>
      </div>

      {/* Playfield + Side Boxes */}
      <div className="flex items-start justify-center gap-2.5 sm:gap-3" dir="ltr">
        {/* Hold Box */}
        <div className="arcade-panel w-16 sm:w-20 flex flex-col items-center p-2 rounded">
          <span className="text-[10px] arcade-muted font-bold mb-1.5">{ar ? 'حفظ' : 'HOLD'}</span>
          <div
            className="w-12 h-12 sm:w-14 sm:h-14 flex items-center justify-center rounded border border-dashed"
            style={{ borderColor: 'var(--arcade-border)', backgroundColor: 'var(--arcade-bg)' }}
          >
            {state.heldPieceType ? (
              renderMiniPiece(state.heldPieceType, 'var(--arcade-warn)')
            ) : (
              <span className="text-xs arcade-muted">—</span>
            )}
          </div>
          <button
            type="button"
            onClick={holdPiece}
            disabled={!state.canHold || state.isPaused}
            className="arcade-btn mt-2 w-full py-1 rounded text-[10px]"
          >
            {ar ? 'تبديل' : 'Swap'}
          </button>
        </div>

        {/* 10x20 Grid */}
        <div
          className="relative rounded-lg border-2 p-1 shadow-2xl"
          style={{
            backgroundColor: 'var(--arcade-surface)',
            borderColor: 'var(--arcade-border)',
          }}
        >
          <div
            className="grid gap-[1px] w-[200px] sm:w-[240px] h-[400px] sm:h-[480px]"
            style={{
              gridTemplateColumns: 'repeat(10, minmax(0, 1fr))',
              gridTemplateRows: 'repeat(20, minmax(0, 1fr))',
              backgroundColor: 'var(--arcade-bg)',
            }}
          >
            {state.grid.map((row, r) =>
              row.map((cell, c) => {
                let isCurrent = false;
                if (state.currentPiece) {
                  const pr = r - state.currentPiece.y;
                  const pc = c - state.currentPiece.x;
                  if (
                    pr >= 0 &&
                    pr < state.currentPiece.shape.length &&
                    pc >= 0 &&
                    pc < state.currentPiece.shape[pr].length &&
                    state.currentPiece.shape[pr][pc] !== 0
                  ) {
                    isCurrent = true;
                  }
                }

                let isGhost = false;
                if (state.currentPiece && !isCurrent) {
                  const gr = r - ghostY;
                  const gc = c - state.currentPiece.x;
                  if (
                    gr >= 0 &&
                    gr < state.currentPiece.shape.length &&
                    gc >= 0 &&
                    gc < state.currentPiece.shape[gr].length &&
                    state.currentPiece.shape[gr][gc] !== 0
                  ) {
                    isGhost = true;
                  }
                }

                const style: React.CSSProperties = isCurrent
                  ? {
                      backgroundColor: 'var(--arcade-primary)',
                      border: '1px solid var(--arcade-accent)',
                    }
                  : isGhost
                  ? {
                      border: '1px dashed color-mix(in srgb, var(--arcade-primary) 45%, transparent)',
                    }
                  : cell !== 0
                  ? {
                      backgroundColor: 'color-mix(in srgb, var(--arcade-text) 78%, var(--arcade-border))',
                      border: '1px solid var(--arcade-bg)',
                    }
                  : {
                      border: '0.5px solid color-mix(in srgb, var(--arcade-border) 18%, transparent)',
                    };

                return <div key={`${r}-${c}`} className="w-full h-full rounded-[1px]" style={style} />;
              })
            )}
          </div>

          {state.isPaused && !state.isGameOver && (
            <div className="absolute inset-0 bg-black/75 backdrop-blur-[2px] flex flex-col items-center justify-center p-4 text-center">
              <span className="text-base font-bold arcade-accent mb-3">
                {ar ? 'جاهز للعب' : 'Paused'}
              </span>
              <button
                type="button"
                onClick={() => setState((p) => ({ ...p, isPaused: false }))}
                className="arcade-btn-primary px-5 py-2 rounded text-xs"
              >
                {ar ? 'ابدأ / استئناف' : 'Start / Resume'}
              </button>
            </div>
          )}
        </div>

        {/* Next Box */}
        <div className="arcade-panel w-16 sm:w-20 flex flex-col items-center p-2 rounded">
          <span className="text-[10px] arcade-muted font-bold mb-1.5">{ar ? 'التالي' : 'NEXT'}</span>
          <div
            className="w-12 h-12 sm:w-14 sm:h-14 flex items-center justify-center rounded border border-dashed"
            style={{ borderColor: 'var(--arcade-border)', backgroundColor: 'var(--arcade-bg)' }}
          >
            {renderMiniPiece(state.nextPieceType, 'var(--arcade-accent)')}
          </div>
        </div>
      </div>

      {/* Controls hint */}
      <div className="arcade-panel rounded px-3 py-2 text-[11px] arcade-muted text-center">
        {ar
          ? 'الكيبورد: ◄ ► تحريك · ▲ تدوير · ▼ نزول · مسافة إسقاط فوري · C احتفاظ · P إيقاف.'
          : 'Keys: ◄ ► Move · ▲ Rotate · ▼ Soft Drop · Space Hard Drop · C Hold · P Pause.'}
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
