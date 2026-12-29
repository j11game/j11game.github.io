import React, { useState, useEffect, useCallback, useRef } from 'react';
import { soundFx } from '../utils/audio';
import { saveGameState, loadGameState, recordGameStats } from '../utils/storage';
import { Play, Pause, RotateCcw, Trophy } from 'lucide-react';
import { VirtualGamepad } from '../components/VirtualGamepad';
import { Language } from '../types/arcade';
import { VictoryOverlay } from '../components/VictoryOverlay';

interface Point {
  x: number;
  y: number;
}

interface SnakeState {
  snake: Point[];
  food: Point;
  bonusFood: Point | null;
  bonusTimer: number;
  direction: 'UP' | 'DOWN' | 'LEFT' | 'RIGHT';
  nextDirection: 'UP' | 'DOWN' | 'LEFT' | 'RIGHT';
  score: number;
  highScore: number;
  speedMode: 'slow' | 'normal' | 'turbo';
  wallMode: boolean;
  isGameOver: boolean;
  isPaused: boolean;
}

const GRID_SIZE = 20;

function getRandomPoint(exclude: Point[]): Point {
  for (let attempt = 0; attempt < 400; attempt++) {
    const pt: Point = {
      x: Math.floor(Math.random() * GRID_SIZE),
      y: Math.floor(Math.random() * GRID_SIZE),
    };
    if (!exclude.some((p) => p.x === pt.x && p.y === pt.y)) {
      return pt;
    }
  }
  return { x: 0, y: 0 };
}

interface SnakeProps {
  lang: Language;
}

export const SnakeGame: React.FC<SnakeProps> = ({ lang }) => {
  const ar = lang === 'ar';

  const [state, setState] = useState<SnakeState>(() => {
    const saved = loadGameState<SnakeState>('snake');
    if (saved && saved.snake && saved.snake.length > 0) {
      return { ...saved, isPaused: true };
    }
    const initialSnake: Point[] = [
      { x: 10, y: 10 },
      { x: 9, y: 10 },
      { x: 8, y: 10 },
    ];
    return {
      snake: initialSnake,
      food: getRandomPoint(initialSnake),
      bonusFood: null,
      bonusTimer: 0,
      direction: 'RIGHT',
      nextDirection: 'RIGHT',
      score: 0,
      highScore: 0,
      speedMode: 'slow',
      wallMode: true,
      isGameOver: false,
      isPaused: true,
    };
  });

  const stateRef = useRef(state);
  stateRef.current = state;

  useEffect(() => {
    saveGameState('snake', state);
  }, [state]);

  const changeDirection = useCallback((newDir: 'UP' | 'DOWN' | 'LEFT' | 'RIGHT') => {
    const { direction, isGameOver } = stateRef.current;
    if (isGameOver) return;
    if (
      (newDir === 'UP' && direction === 'DOWN') ||
      (newDir === 'DOWN' && direction === 'UP') ||
      (newDir === 'LEFT' && direction === 'RIGHT') ||
      (newDir === 'RIGHT' && direction === 'LEFT')
    ) {
      return;
    }
    soundFx.playMove();
    setState((p) => ({ ...p, nextDirection: newDir }));
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) {
        e.preventDefault();
      }
      switch (e.key) {
        case 'ArrowUp':
        case 'w':
        case 'W':
          changeDirection('UP');
          break;
        case 'ArrowDown':
        case 's':
        case 'S':
          changeDirection('DOWN');
          break;
        case 'ArrowLeft':
        case 'a':
        case 'A':
          changeDirection('LEFT');
          break;
        case 'ArrowRight':
        case 'd':
        case 'D':
          changeDirection('RIGHT');
          break;
        case ' ':
        case 'p':
        case 'P':
          setState((p) => (p.isGameOver ? p : { ...p, isPaused: !p.isPaused }));
          break;
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [changeDirection]);

  useEffect(() => {
    if (state.isPaused || state.isGameOver) return;

    const speeds = { slow: 190, normal: 130, turbo: 85 };
    const timer = window.setInterval(() => {
      const cur = stateRef.current;
      const head = cur.snake[0];
      const dir = cur.nextDirection;

      let nx = head.x;
      let ny = head.y;
      if (dir === 'UP') ny -= 1;
      if (dir === 'DOWN') ny += 1;
      if (dir === 'LEFT') nx -= 1;
      if (dir === 'RIGHT') nx += 1;

      if (cur.wallMode) {
        if (nx < 0 || nx >= GRID_SIZE || ny < 0 || ny >= GRID_SIZE) {
          soundFx.playGameOver();
          recordGameStats('snake', cur.score, false);
          setState((p) => ({ ...p, isGameOver: true }));
          return;
        }
      } else {
        nx = (nx + GRID_SIZE) % GRID_SIZE;
        ny = (ny + GRID_SIZE) % GRID_SIZE;
      }

      const newHead: Point = { x: nx, y: ny };
      if (cur.snake.some((seg) => seg.x === newHead.x && seg.y === newHead.y)) {
        soundFx.playGameOver();
        recordGameStats('snake', cur.score, false);
        setState((p) => ({ ...p, isGameOver: true }));
        return;
      }

      const ateFood = newHead.x === cur.food.x && newHead.y === cur.food.y;
      const ateBonus = Boolean(
        cur.bonusFood && newHead.x === cur.bonusFood.x && newHead.y === cur.bonusFood.y
      );

      const newSnake = [newHead, ...cur.snake];
      if (!ateFood && !ateBonus) newSnake.pop();

      // Faster snakes and solid walls earn more, so every score on the board means the same
      const bite = { slow: 10, normal: 15, turbo: 20 }[cur.speedMode] + (cur.wallMode ? 5 : 0);
      let newScore = cur.score;
      let newFood = cur.food;
      let newBonus = cur.bonusFood;
      let nextBonusTimer = cur.bonusTimer > 0 ? cur.bonusTimer - 1 : 0;

      if (ateFood) {
        soundFx.playSnakeEat();
        newScore += bite;
        newFood = getRandomPoint(newSnake);
        if (Math.random() < 0.25 && !newBonus) {
          newBonus = getRandomPoint([...newSnake, newFood]);
          nextBonusTimer = 45;
        }
      }

      if (ateBonus) {
        soundFx.playMatch();
        newScore += bite * 4;
        newBonus = null;
        nextBonusTimer = 0;
      }

      if (nextBonusTimer === 0) newBonus = null;

      setState((p) => ({
        ...p,
        snake: newSnake,
        food: newFood,
        bonusFood: newBonus,
        bonusTimer: nextBonusTimer,
        direction: dir,
        score: newScore,
        highScore: Math.max(p.highScore, newScore),
      }));
    }, speeds[state.speedMode]);

    return () => window.clearInterval(timer);
  }, [state.isPaused, state.isGameOver, state.speedMode]);

  const resetGame = () => {
    soundFx.playBeep(440, 0.1);
    const initialSnake: Point[] = [
      { x: 10, y: 10 },
      { x: 9, y: 10 },
      { x: 8, y: 10 },
    ];
    setState({
      snake: initialSnake,
      food: getRandomPoint(initialSnake),
      bonusFood: null,
      bonusTimer: 0,
      direction: 'RIGHT',
      nextDirection: 'RIGHT',
      score: 0,
      highScore: state.highScore,
      speedMode: state.speedMode,
      wallMode: state.wallMode,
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
            <span>{ar ? 'إعادة' : 'New Game'}</span>
          </button>
          <button
            type="button"
            onClick={() => !state.isGameOver && setState((p) => ({ ...p, isPaused: !p.isPaused }))}
            className="arcade-btn-primary flex items-center gap-1 px-3 py-1.5 rounded text-xs"
          >
            {state.isPaused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
            <span>{state.isPaused ? (ar ? 'ابدأ اللعب' : 'Start Play') : (ar ? 'إيقاف' : 'Pause')}</span>
          </button>
        </div>

        <div className="flex items-center gap-3 tabular-nums">
          <span>
            <span className="arcade-muted">{ar ? 'النقاط:' : 'Score:'} </span>
            <strong className="arcade-accent">{state.score}</strong>
          </span>
          <span>
            <span className="arcade-muted">{ar ? 'الأعلى:' : 'Best:'} </span>
            <strong>{state.highScore}</strong>
          </span>
        </div>
      </div>

      {/* Speed & Wall Wrap */}
      <div className="arcade-panel flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded text-xs">
        <div className="flex items-center gap-1.5">
          <span className="arcade-muted">{ar ? 'السرعة:' : 'Speed:'}</span>
          {(['slow', 'normal', 'turbo'] as const).map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => setState((p) => ({ ...p, speedMode: mode }))}
              className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                state.speedMode === mode ? 'arcade-btn-primary' : 'arcade-btn'
              }`}
            >
              {mode === 'slow'
                ? ar ? 'بطيء' : 'Slow'
                : mode === 'normal'
                ? ar ? 'عادي' : 'Normal'
                : ar ? 'سريع' : 'Turbo'}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => setState((p) => ({ ...p, wallMode: !p.wallMode }))}
          className="arcade-btn px-2.5 py-0.5 rounded text-[11px]"
        >
          {state.wallMode
            ? ar ? 'الجدران: تصادم' : 'Walls: Solid'
            : ar ? 'الجدران: عبور' : 'Walls: Wrap'}
        </button>
      </div>

      {/* Snake Arena */}
      <div className="flex justify-center">
        <div
          className="relative rounded-lg border-2 p-1 shadow-2xl"
          style={{
            backgroundColor: 'var(--arcade-surface)',
            borderColor: 'var(--arcade-border)',
          }}
        >
          <div
            className="grid w-[300px] sm:w-[380px] h-[300px] sm:h-[380px]"
            style={{
              gridTemplateColumns: `repeat(${GRID_SIZE}, minmax(0, 1fr))`,
              gridTemplateRows: `repeat(${GRID_SIZE}, minmax(0, 1fr))`,
              backgroundColor: 'var(--arcade-bg)',
            }}
          >
            {Array.from({ length: GRID_SIZE * GRID_SIZE }).map((_, idx) => {
              const x = idx % GRID_SIZE;
              const y = Math.floor(idx / GRID_SIZE);

              const isHead = state.snake[0].x === x && state.snake[0].y === y;
              const isBody = !isHead && state.snake.some((s) => s.x === x && s.y === y);
              const isFood = state.food.x === x && state.food.y === y;
              const isBonus = Boolean(state.bonusFood && state.bonusFood.x === x && state.bonusFood.y === y);

              return (
                <div
                  key={idx}
                  className="w-full h-full flex items-center justify-center"
                  style={{
                    border: '0.5px solid color-mix(in srgb, var(--arcade-border) 22%, transparent)',
                  }}
                >
                  {isHead && (
                    <div
                      className="w-[90%] h-[90%] rounded-sm"
                      style={{ backgroundColor: 'var(--arcade-accent)' }}
                    />
                  )}
                  {isBody && (
                    <div
                      className="w-[82%] h-[82%] rounded-[2px]"
                      style={{ backgroundColor: 'var(--arcade-primary)' }}
                    />
                  )}
                  {isFood && !isHead && !isBody && (
                    <div
                      className="w-[70%] h-[70%] rounded-full"
                      style={{ backgroundColor: 'var(--arcade-danger)' }}
                    />
                  )}
                  {isBonus && !isHead && !isBody && (
                    <div
                      className="w-[80%] h-[80%] rotate-45"
                      style={{ backgroundColor: 'var(--arcade-warn)' }}
                    />
                  )}
                </div>
              );
            })}
          </div>

          {state.isPaused && !state.isGameOver && (
            <div className="absolute inset-0 bg-black/75 backdrop-blur-[2px] flex flex-col items-center justify-center p-4 text-center">
              <h3 className="text-lg font-bold mb-2 arcade-accent">
                {ar ? 'جاهز للعب؟' : 'Ready to Play?'}
              </h3>
              <p className="text-xs arcade-muted mb-4 max-w-[230px]">
                {ar
                  ? 'اضغط "ابدأ اللعب" للانطلاق، واختر السرعة التي تناسبك من الأعلى.'
                  : 'Press Start Play to begin. Adjust speed or wall mode above anytime.'}
              </p>
              <button
                type="button"
                onClick={() => setState((p) => ({ ...p, isPaused: false }))}
                className="arcade-btn-primary px-5 py-2 rounded text-xs"
              >
                {ar ? 'ابدأ اللعب' : 'Start Play'}
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Controls hint */}
      <div className="arcade-panel rounded px-3 py-2 text-[11px] arcade-muted text-center">
        {ar
          ? 'الهاتف: استخدم أزرار الأسهم بالأسفل · الكيبورد: الأسهم / WASD · مسافة أو P للإيقاف.'
          : 'Touch: Use D-Pad below · Keys: Arrows/WASD · Space or P to Pause.'}
      </div>

      <VirtualGamepad
        lang={lang}
        onDirection={(dir) => changeDirection(dir)}
        onActionA={() => !state.isGameOver && setState((p) => ({ ...p, isPaused: !p.isPaused }))}
        onActionB={resetGame}
        labelA={state.isPaused ? (ar ? 'ابدأ' : 'Play') : (ar ? 'إيقاف' : 'Pause')}
        labelB={ar ? 'إعادة' : 'Reset'}
      />

      {/* Game Over / Record Celebration */}
      {state.isGameOver && state.score >= state.highScore && state.score > 0 && (
        <VictoryOverlay
          gameId="snake"
          headline={ar ? 'رقم قياسي! ●' : 'NEW RECORD! ●'}
          score={state.score}
          subline={`🏆 ${state.highScore} · ${state.snake.length} ●`}
          onReplay={resetGame}
          replayLabel={ar ? 'العب مجدداً' : 'Play Again'}
        />
      )}
      {state.isGameOver && (state.score < state.highScore || state.score === 0) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 text-center">
          <div className="arcade-mother-board rounded-2xl p-6 max-w-sm w-full shadow-2xl">
            <Trophy className="w-12 h-12 mx-auto mb-3" style={{ color: 'var(--arcade-warn)' }} />
            <h3 className="text-xl font-bold mb-2">
              {ar ? 'انتهت اللعبة' : 'Game Over'}
            </h3>
            <div className="arcade-panel rounded-xl p-3 text-xs flex justify-around tabular-nums mb-4">
              <span>{ar ? 'النقاط:' : 'Score:'} <strong className="arcade-accent">{state.score}</strong></span>
              <span>{ar ? 'الطول:' : 'Length:'} <strong>{state.snake.length}</strong></span>
              <span>{ar ? 'الأعلى:' : 'Best:'} <strong>{state.highScore}</strong></span>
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
