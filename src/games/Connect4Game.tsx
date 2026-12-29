import React, { useState, useEffect, useCallback, useRef } from 'react';
import { RotateCcw, Monitor, Users, Wifi, Trophy } from 'lucide-react';
import { Language } from '../types/arcade';
import { soundFx } from '../utils/audio';
import { saveGameState, loadGameState, recordMatch } from '../utils/storage';
import { btManager } from '../utils/bluetooth';
import { VictoryOverlay } from '../components/VictoryOverlay';
import { Defeat } from '../components/Defeat';
import { useWinReveal } from '../hooks/useWinReveal';
import { COLOURS, Sides, useSides, type Pick } from '../components/Sides';
import { BOX, TILE, TUBE, Sparks, hex, type Stage, type Vec3 } from '../engine/stage';
import { useStage } from '../engine/useStage';
import { bestMove, type Rules } from '../engine/search';

const WHITE = hex('#fff6e0'), BLUE = hex('#2b62f0'), NAVY = hex('#1a3cae'), WOOD = hex('#5a3420'), FELT = hex('#1d5a4a'), BRASS = hex('#e8b04a');
const ROWS = 6;
const COLS = 7;
type Cell = 0 | 1 | 2;
type Mode = 'cpu' | 'local' | 'p2p';
type Level = 'easy' | 'medium' | 'hard';

interface C4State {
  board: Cell[][];
  turn: 1 | 2;
  winner: 1 | 2 | 'draw' | null;
  winLine: [number, number][];
  mode: Mode;
  level: Level;
  first?: 1 | 2;
  cols?: [string, string];
}
/** Blue and black would get lost on the blue board. */
const DISCS = Object.keys(COLOURS).filter((c) => c !== '#0284c7' && c !== '#27272a');

interface FallingDisc {
  col: number;
  player: 1 | 2;
}

function emptyBoard(): Cell[][] {
  return Array.from({ length: ROWS }, () => Array(COLS).fill(0) as Cell[]);
}

function findDropRow(board: Cell[][], col: number): number {
  for (let r = ROWS - 1; r >= 0; r--) {
    if (board[r][col] === 0) return r;
  }
  return -1;
}

function checkWin(board: Cell[][], player: 1 | 2): [number, number][] | null {
  const dirs = [[0, 1], [1, 0], [1, 1], [1, -1]];
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      if (board[r][c] !== player) continue;
      for (const [dr, dc] of dirs) {
        const line: [number, number][] = [[r, c]];
        for (let k = 1; k < 4; k++) {
          const nr = r + dr * k;
          const nc = c + dc * k;
          if (nr < 0 || nr >= ROWS || nc < 0 || nc >= COLS || board[nr][nc] !== player) break;
          line.push([nr, nc]);
        }
        if (line.length === 4) return line;
      }
    }
  }
  return null;
}

function scoreWindow(win: Cell[], player: 1 | 2): number {
  const opp = player === 1 ? 2 : 1;
  const pCount = win.filter((v) => v === player).length;
  const oCount = win.filter((v) => v === opp).length;
  const eCount = win.filter((v) => v === 0).length;
  if (pCount === 4) return 1000;
  if (pCount === 3 && eCount === 1) return 12;
  if (pCount === 2 && eCount === 2) return 3;
  if (oCount === 3 && eCount === 1) return -18;
  return 0;
}

function evaluateBoard(board: Cell[][]): number {
  let score = 0;
  for (let r = 0; r < ROWS; r++) if (board[r][3] === 2) score += 6;
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c <= COLS - 4; c++) score += scoreWindow([board[r][c], board[r][c + 1], board[r][c + 2], board[r][c + 3]], 2);
  }
  for (let c = 0; c < COLS; c++) {
    for (let r = 0; r <= ROWS - 4; r++) score += scoreWindow([board[r][c], board[r + 1][c], board[r + 2][c], board[r + 3][c]], 2);
  }
  for (let r = 0; r <= ROWS - 4; r++) {
    for (let c = 0; c <= COLS - 4; c++) {
      score += scoreWindow([board[r][c], board[r + 1][c + 1], board[r + 2][c + 2], board[r + 3][c + 3]], 2);
      score += scoreWindow([board[r + 3][c], board[r + 2][c + 1], board[r + 1][c + 2], board[r][c + 3]], 2);
    }
  }
  return score;
}

interface Pos {
  board: Cell[][];
  turn: 1 | 2;
}

const RULES: Rules<Pos, number> = {
  moves: (s) => [3, 2, 4, 1, 5, 0, 6].filter((c) => s.board[0][c] === 0),
  play: (s, c) => {
    const r = findDropRow(s.board, c);
    const board = s.board.slice();
    board[r] = board[r].slice();
    board[r][c] = s.turn;
    return { board, turn: s.turn === 1 ? 2 : 1 };
  },
  side: (s) => s.turn,
  value: (s) => (s.turn === 2 ? 1 : -1) * evaluateBoard(s.board),
  lost: (s) => checkWin(s.board, s.turn === 1 ? 2 : 1) !== null,
};

function pickCpuColumn(board: Cell[][], level: Level): number {
  const pos: Pos = { board, turn: 2 };
  if (level === 'easy') return bestMove(pos, RULES, 200, 1, 40) ?? -1;
  if (level === 'medium') return bestMove(pos, RULES, 300, 3, 5) ?? -1;
  return bestMove(pos, RULES, 450, 42) ?? -1;
}

interface Props {
  lang: Language;
  onOpenP2P?: () => void;
}

export const Connect4Game: React.FC<Props> = ({ lang, onOpenP2P }) => {
  const ar = lang === 'ar';
  const [state, setState] = useState<C4State>(() => {
    const saved = loadGameState<C4State>('connect4');
    if (saved && Array.isArray(saved.board) && saved.board.length === ROWS) return saved;
    return { board: emptyBoard(), turn: 1, winner: null, winLine: [], mode: 'cpu', level: 'medium' };
  });

  const now: Pick = { first: state.first || 1, cols: state.cols || ['#e11d48', '#f59e0b'] }, tint = now.cols.map(hex);
  const sides = useSides('connect4', now, (p) => {
    if (p.first !== now.first) {
      drop.current = null;
      setFalling(null);
    }
    setState((s) => ({ ...s, ...p, ...(p.first === (s.first || 1) ? null : { board: emptyBoard(), turn: p.first, winner: null, winLine: [] }) }));
  });
  const { link } = sides;
  const [hoverCol, setHoverCol] = useState<number>(3);
  const [incoming, setIncoming] = useState<number[]>([]);
  const [falling, setFalling] = useState<FallingDisc | null>(null);
  const drop = useRef<{ col: number; p: 1 | 2; y: number; v: number; to: number; remote: boolean } | null>(null);
  const spilled = useRef<{ x: number; y: number; v: number; p: 1 | 2; t: number }[]>([]);
  const iLost = !!state.winner && (state.winner as unknown) !== 'draw' && state.mode !== 'local' && state.winner !== (state.mode === 'p2p' ? link.me : 1);
  const { revealedCount, showModal } = useWinReveal(
    Boolean(state.winner),
    state.winLine.length,
    { stepMs: 380, holdMs: 850, sad: iLost }
  );

  useEffect(() => {
    saveGameState('connect4', state);
  }, [state]);

  const commitDrop = useCallback((col: number, player: 1 | 2, fromRemote = false) => {
    setState((prev) => {
      if (prev.winner) return prev;
      const r = findDropRow(prev.board, col);
      if (r === -1) return prev;
      const next = prev.board.map((row) => [...row]);
      next[r][col] = player;
      const line = checkWin(next, player);
      let winner: C4State['winner'] = null;
      if (line) {
        winner = player;
        recordMatch('connect4', prev.mode, prev.level, winner === (prev.mode === 'p2p' && btManager.status.role === 'guest' ? 2 : 1));
      } else if (next.every((row) => row.every((cell) => cell !== 0))) {
        winner = 'draw';
      }

      if (prev.mode === 'p2p' && !fromRemote) {
        btManager.send({ game: 'connect4', type: 'DROP', payload: col });
      }
      return { ...prev, board: next, turn: player === 1 ? 2 : 1, winner, winLine: line || [] };
    });
  }, []);

  const dropDisc = useCallback(
    (col: number, fromRemote = false) => {
      if (state.winner || falling) return;
      const r = findDropRow(state.board, col);
      if (r === -1) return;
      const player = state.turn;
      setHoverCol(col);

      drop.current = { col, p: player, y: 6.25, v: 2, to: 5 - r, remote: fromRemote };
      setFalling({ col, player });
      soundFx.playBeep(player === 1 ? 460 : 380, 0.03, 'triangle');
    },
    [state.board, state.turn, state.winner, falling, commitDrop]
  );

  useEffect(() => {
    return btManager.listen('connect4', (msg) => {
      sides.hear(msg);
      if (msg.type === 'DROP' && typeof msg.payload === 'number') {
        const col = msg.payload;
        setIncoming((q) => [...q, col]);
      }
      if (msg.type === 'RESET') {
        drop.current = null;
        setFalling(null);
        setIncoming([]);
        setState((p) => ({ ...p, mode: 'p2p', board: emptyBoard(), turn: p.first || 1, winner: null, winLine: [] }));
      }
    });
  }, []);

  // A friend's disc waits its turn while another one is still falling.
  useEffect(() => {
    if (!incoming.length || falling || state.turn === link.me) return;
    setIncoming((q) => q.slice(1));
    dropDisc(incoming[0], true);
  }, [incoming, falling, state.turn, link.me, dropDisc]);

  useEffect(() => {
    if (link.connected) setState((p) => (p.mode === 'p2p' ? p : { ...p, mode: 'p2p', board: emptyBoard(), turn: p.first || 1, winner: null, winLine: [] }));
  }, [link.connected]);

  useEffect(() => {
    if (state.mode !== 'cpu' || state.turn !== 2 || state.winner || falling || sides.open) return;
    const t = window.setTimeout(() => {
      const col = pickCpuColumn(state.board, state.level);
      if (col !== -1) dropDisc(col);
    }, 340);
    return () => window.clearTimeout(t);
  }, [state.mode, state.turn, state.winner, state.board, state.level, falling, dropDisc, sides.open]);

  const reset = (nextMode: Mode = state.mode) => {
    spill();
    drop.current = null;
    setFalling(null);
    setIncoming([]);
    soundFx.scrape(0.25);
    setState((p) => ({ ...p, mode: nextMode, board: emptyBoard(), turn: p.first || 1, winner: null, winLine: [] }));
    if (nextMode === 'p2p') btManager.send({ game: 'connect4', type: 'RESET' });
  };

  const myTurn = state.mode === 'cpu' ? state.turn === 1 : state.mode === 'local' || (link.connected && state.turn === link.me);
  const isPlayerTurn = !state.winner && myTurn && !falling;
  const view = useRef<Stage | null>(null), sparks = useRef(new Sparks()), shine = useRef(0);

  /** The bottom opens: every disc falls out of the old game. */
  function spill() {
    state.board.forEach((row, r) => row.forEach((v, c) => v && spilled.current.push({ x: c - 3, y: 5 - r, v: -r * 0.6, p: v, t: -(5 - r) * 0.05 })));
  }

  function disc(g: Stage, x: number, y: number, z: number, p: 1 | 2, turn = 0, light = 0, size = 1) {
    const c = tint[p - 1];
    g.body(x, y, z, 0, turn, 0, size, () => {
      g.add(TUBE, 0, 0, 0, 0.92, 0.24, 0.92, c, light, Math.PI / 2);
      g.add(TUBE, 0, 0, 0, 0.72, 0.28, 0.72, c.map((v) => v * 0.72) as Vec3, light, Math.PI / 2);
      g.add(TUBE, 0, 0, 0, 0.56, 0.31, 0.56, c, light, Math.PI / 2);
      g.add(BOX, 0, 0, 0, 0.24, 0.24, 0.35, WHITE, Math.max(0.25, light), 0, 0, 0.785);
    });
  }

  const { ref, pen, ok } = useStage((g, dt) => {
    view.current = g;
    const corners = [-1, 1].flatMap((x) => [[x * 4.15, -1.75, 1], [x * 3.9, 6.75, 0]] as Vec3[]);
    const [eye, at] = g.frame(corners, [0, 0.16, 1], 0.6, [0.02, g.aspect > 1.2 ? 0.05 : 0.09, 0.02]);
    g.begin(eye, at, 0.6, { top: hex('#0b1030'), fog: hex('#3a2a63'), ground: hex('#1a1420'), sun: [-0.45, 0.8, 0.75], light: [1.4, 1.28, 1.1], far: 90, stars: 0.9, shadow: [0, 2, 0, 9] });
    // Table
    g.add(TUBE, 0, -2.05, 0, 30, 0.6, 15, WOOD);
    g.add(TUBE, 0, -1.76, 0, 28, 0.05, 13.4, FELT);
    g.add(TUBE, 0, -1.78, 0, 28.5, 0.06, 13.8, BRASS, -1);
    // Two plates with holes, and the frame
    for (let r = 0; r < 6; r++) for (let c = 0; c < 7; c++) for (const z of [-0.24, 0.24]) g.add(TILE, c - 3, r, z, 1.002, 1.002, 0.16, z > 0 ? BLUE : NAVY);
    g.add(BOX, 0, -0.72, 0, 8.1, 0.44, 0.95, NAVY);
    for (const d of [-1, 1]) {
      g.add(BOX, d * 3.78, 2.4, 0, 0.5, 6.7, 0.95, NAVY);
      g.add(TUBE, d * 3.78, 5.85, 0, 0.62, 0.22, 0.95, BRASS, -1);
      g.add(BOX, d * 3.78, -1.3, 0, 0.72, 0.95, 2.6, NAVY);
      g.add(BOX, d * 3.78, -1.7, 0, 0.95, 0.16, 3, BRASS, -1);
    }
    const won = state.winner && state.winLine.length > 0;
    shine.current = won ? shine.current + dt : 0;
    state.board.forEach((row, r) => row.forEach((v, c) => {
      if (!v) return;
      const k = won ? state.winLine.findIndex(([a, b]) => a === r && b === c) : -1, on = k >= 0 && k < revealedCount;
      if (on) {
        const t = shine.current * 3 + k * 0.5;
        disc(g, c - 3, 5 - r, 0.42 + Math.sin(t) * 0.12, v, iLost ? 0 : Math.sin(t * 0.7) * 0.5, 0.25 + 0.15 * Math.sin(t * 2), 1.05);
        g.glow(c - 3, 5 - r, 0.8, 1.05, tint[v - 1], iLost ? 0.3 : 0.7);
      } else disc(g, c - 3, 5 - r, 0, v);
    }));
    if (won && !iLost && Math.random() < dt * 3) sparks.current.burst((Math.random() - 0.5) * 9, 6 + Math.random() * 2, -1, 26, 5, 0.22, tint[Math.random() < 0.5 ? 0 : 1], 1.2);

    // The falling disc bounces like a real one, and locks when it rests
    const f = drop.current;
    if (f) {
      f.v += 34 * dt;
      f.y -= f.v * dt;
      if (f.y <= f.to) {
        f.y = f.to;
        soundFx.stone(Math.min(0.5, f.v / 26));
        sparks.current.burst(f.col - 3, f.to - 0.4, 0.5, Math.round(f.v), 2.4, 0.13, tint[f.p - 1], 0.45);
        if (f.v < 4.5) {
          drop.current = null;
          commitDrop(f.col, f.p, f.remote);
          setFalling(null);
        } else f.v *= -0.3;
      }
      disc(g, f.col - 3, f.y, 0, f.p);
    } else if (isPlayerTurn && findDropRow(state.board, hoverCol) >= 0) {
      const y = 6.25 + Math.sin(g.time * 3) * 0.08, to = 5 - findDropRow(state.board, hoverCol);
      disc(g, hoverCol - 3, y, 0, state.turn, Math.sin(g.time * 1.6) * 0.5);
      g.glow(hoverCol - 3, to, 0, 0.62, tint[state.turn - 1], 0.4 + 0.2 * Math.sin(g.time * 5));
    }
    spilled.current = spilled.current.filter((o) => {
      if ((o.t += dt) > 0) {
        o.v += 30 * dt;
        o.y -= o.v * dt;
        o.x += o.t * (o.x || 0.4) * dt * 2;
      }
      disc(g, o.x, o.y, o.y < -0.6 ? 0.9 : 0, o.p, o.t * 3);
      return o.y > -4;
    });
    sparks.current.draw(g, dt, 7);
    g.end(0.05);
  });

  const column = (e: React.PointerEvent) => {
    const g = view.current, box = e.currentTarget.getBoundingClientRect(), u = (e.clientX - box.left) / box.width;
    if (!g) return 3;
    const [a] = g.project(-3, 2.5, 0.3), [b] = g.project(3, 2.5, 0.3);
    return Math.max(0, Math.min(6, Math.round(((u - a) / (b - a)) * 6)));
  };

  const keys = useRef((_: KeyboardEvent) => {});
  keys.current = (e) => {
    if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
    const n = Number(e.key), side = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
    if (side) setHoverCol((c) => Math.max(0, Math.min(6, c + side)));
    else if (n >= 1 && n <= 7) {
      if (isPlayerTurn) dropDisc(n - 1);
    } else if (e.key === ' ' || e.key === 'ArrowDown' || e.key === 'Enter') {
      if (isPlayerTurn) dropDisc(hoverCol);
    } else return;
    e.preventDefault();
  };
  useEffect(() => {
    const on = (e: KeyboardEvent) => keys.current(e);
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, []);

  const tab = (on: boolean) => `h-9 px-3 rounded-xl flex items-center gap-1.5 text-xs font-bold cursor-pointer ${on ? 'arcade-btn-primary' : 'bg-black/50 border border-white/20 text-white'}`;
  const names = state.mode === 'cpu' ? (ar ? ['إنت', 'الكمبيوتر'] : ['You', 'Computer']) : state.mode === 'p2p' && link.connected ? (link.me === 1 ? (ar ? ['إنت', 'صاحبك'] : ['You', 'Friend']) : ar ? ['صاحبك', 'إنت'] : ['Friend', 'You']) : now.cols.map((c) => COLOURS[c]?.[ar ? 0 : 1] || c);

  return (
    <div className="pp-fill select-none" dir={ar ? 'rtl' : 'ltr'}>
      <div
        className={`relative w-full h-full overflow-hidden bg-black text-white ${isPlayerTurn ? 'cursor-pointer' : ''}`}
        style={{ touchAction: 'manipulation' }}
        onPointerMove={(e) => isPlayerTurn && setHoverCol(column(e))}
        onClick={(e) => isPlayerTurn && dropDisc(column(e as unknown as React.PointerEvent))}
        data-board
      >
        <canvas ref={ref} className={`absolute inset-0 w-full h-full block ${showModal && iLost ? 'pp-gray' : ''}`} />
        <canvas ref={pen} className="absolute inset-0 w-full h-full block pointer-events-none" />
        {!ok && <p className="absolute inset-0 flex items-center justify-center p-8 text-center">{ar ? 'هالمتصفح ما بيدعم الرسم الثلاثي الأبعاد. جرب Chrome.' : 'This browser cannot draw 3D. Try Chrome.'}</p>}
        <div className="absolute inset-x-0 top-0 p-2.5 flex flex-wrap items-center justify-center gap-1.5" onClick={(e) => e.stopPropagation()}>
          <button type="button" onClick={() => { reset('cpu'); sides.setOpen(true); }} className={tab(state.mode === 'cpu')}><Monitor className="w-4 h-4" />{ar ? 'كمبيوتر' : 'Computer'}</button>
          <button type="button" onClick={() => { reset('local'); sides.setOpen(true); }} className={tab(state.mode === 'local')}><Users className="w-4 h-4" />{ar ? 'لاعبين' : '2 players'}</button>
          <button type="button" onClick={() => { reset('p2p'); if (onOpenP2P && !btManager.status.connected) onOpenP2P(); }} className={tab(state.mode === 'p2p')}><Wifi className="w-4 h-4" />{ar ? 'واي فاي' : 'Wi-Fi'}</button>
          <Sides ar={ar} sides={sides} now={now} mode={state.mode} button={tab(false)} only={DISCS} />
          <button type="button" onClick={() => reset()} className={tab(false)} aria-label={ar ? 'من جديد' : 'Restart'}><RotateCcw className="w-4 h-4" /></button>
          {state.mode === 'cpu' && (
            <div className="flex gap-1 basis-full justify-center sm:basis-auto">
              {(['easy', 'medium', 'hard'] as Level[]).map((lv, i) => (
                <button key={lv} type="button" onClick={() => setState((p) => ({ ...p, level: lv }))} className={tab(state.level === lv)}>{(ar ? ['سهل', 'وسط', 'صعب'] : ['Easy', 'Medium', 'Hard'])[i]}</button>
              ))}
            </div>
          )}
        </div>
        <div className="absolute inset-x-0 bottom-3 flex items-center justify-center gap-3 pointer-events-none text-sm sm:text-base font-extrabold" dir="ltr">
          {([1, 2] as const).map((p) => (
            <span key={p} className="flex items-center gap-2 px-4 h-10 rounded-full bg-black/60 border-2 transition-all" style={{ borderColor: !state.winner && state.turn === p ? now.cols[p - 1] : 'transparent', opacity: state.winner || state.turn === p ? 1 : 0.55 }}>
              <i className="w-4 h-4 rounded-full" style={{ background: now.cols[p - 1] }} />{names[p - 1]}
            </span>
          ))}
        </div>
        {state.mode === 'p2p' && !link.connected && <p className="absolute inset-x-0 bottom-16 text-center text-sm font-bold">{ar ? 'اربط الجهازين أول' : 'Link the two phones first'}</p>}
      </div>

      {showModal && state.winner && state.winner !== 'draw' && (state.mode === 'local' || state.winner === (state.mode === 'p2p' ? link.me : 1)) && (
        <VictoryOverlay
          gameId="connect4"
          headline={
            state.mode !== 'local'
              ? ar ? 'فزت! ●●●●' : 'YOU WIN! ●●●●'
              : state.winner === 1
              ? ar ? `فاز ${names[0]}! ●●●●` : `${names[0]} WINS! ●●●●`
              : ar ? `فاز ${names[1]}! ●●●●` : `${names[1]} WINS! ●●●●`
          }
          onReplay={() => reset()}
          replayLabel={ar ? 'مباراة جديدة' : 'Play Again'}
        />
      )}
      {showModal && iLost && <Defeat gameId="connect4" headline={state.mode === 'p2p' ? (ar ? 'فاز صاحبك' : 'Your friend wins') : ar ? 'فاز الكمبيوتر' : 'Computer wins'} onReplay={() => reset()} replayLabel={ar ? 'مباراة جديدة' : 'Play again'} />}
      {showModal && state.winner === 'draw' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <div className="arcade-mother-board rounded-2xl p-6 max-w-sm w-full text-center space-y-4">
            <Trophy className="w-12 h-12 mx-auto" style={{ color: 'var(--arcade-warn)' }} />
            <h3 className="text-xl font-extrabold">
              {ar ? 'تعادل!' : 'Draw!'}
            </h3>
            <button type="button" onClick={() => reset()} className="arcade-btn-primary w-full py-2.5 rounded-xl text-sm">
              {ar ? 'مباراة جديدة' : 'Play Again'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
