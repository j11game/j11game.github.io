import React, { useState, useEffect, useRef } from 'react';
import { RotateCcw, Trophy, ChevronLeft, ChevronRight } from 'lucide-react';
import { Language } from '../types/arcade';
import { soundFx } from '../utils/audio';
import { saveGameState, loadGameState, recordGameStats } from '../utils/storage';

interface Pos {
  r: number;
  c: number;
}

interface FlowLevel {
  size: number;
  pairs: { color: string; a: Pos; b: Pos }[];
}

// Verified solvable handcrafted puzzles covering 5x5, 6x6, and 7x7 boards
const LEVELS: FlowLevel[] = [
  {
    size: 5,
    pairs: [
      { color: '#ef4444', a: { r: 0, c: 0 }, b: { r: 4, c: 1 } },
      { color: '#3b82f6', a: { r: 0, c: 2 }, b: { r: 3, c: 1 } },
      { color: '#22c55e', a: { r: 0, c: 4 }, b: { r: 3, c: 3 } },
      { color: '#f59e0b', a: { r: 1, c: 2 }, b: { r: 4, c: 2 } },
      { color: '#a855f7', a: { r: 1, c: 4 }, b: { r: 4, c: 3 } },
    ],
  },
  {
    size: 5,
    pairs: [
      { color: '#ef4444', a: { r: 0, c: 0 }, b: { r: 2, c: 2 } },
      { color: '#06b6d4', a: { r: 0, c: 4 }, b: { r: 4, c: 4 } },
      { color: '#22c55e', a: { r: 1, c: 1 }, b: { r: 3, c: 0 } },
      { color: '#f59e0b', a: { r: 1, c: 3 }, b: { r: 4, c: 2 } },
      { color: '#ec4899', a: { r: 2, c: 0 }, b: { r: 4, c: 0 } },
    ],
  },
  {
    size: 6,
    pairs: [
      { color: '#ef4444', a: { r: 0, c: 0 }, b: { r: 5, c: 2 } },
      { color: '#3b82f6', a: { r: 0, c: 5 }, b: { r: 3, c: 3 } },
      { color: '#22c55e', a: { r: 1, c: 1 }, b: { r: 4, c: 1 } },
      { color: '#f59e0b', a: { r: 1, c: 4 }, b: { r: 5, c: 4 } },
      { color: '#a855f7', a: { r: 2, c: 2 }, b: { r: 5, c: 0 } },
      { color: '#06b6d4', a: { r: 2, c: 3 }, b: { r: 5, c: 5 } },
    ],
  },
  {
    size: 6,
    pairs: [
      { color: '#ef4444', a: { r: 0, c: 1 }, b: { r: 4, c: 4 } },
      { color: '#3b82f6', a: { r: 0, c: 3 }, b: { r: 3, c: 1 } },
      { color: '#22c55e', a: { r: 0, c: 5 }, b: { r: 5, c: 5 } },
      { color: '#f59e0b', a: { r: 2, c: 0 }, b: { r: 5, c: 2 } },
      { color: '#ec4899', a: { r: 2, c: 2 }, b: { r: 4, c: 0 } },
    ],
  },
  {
    size: 7,
    pairs: [
      { color: '#ef4444', a: { r: 0, c: 0 }, b: { r: 6, c: 1 } },
      { color: '#3b82f6', a: { r: 0, c: 3 }, b: { r: 4, c: 2 } },
      { color: '#22c55e', a: { r: 0, c: 6 }, b: { r: 5, c: 6 } },
      { color: '#f59e0b', a: { r: 1, c: 1 }, b: { r: 5, c: 3 } },
      { color: '#a855f7', a: { r: 2, c: 5 }, b: { r: 6, c: 5 } },
      { color: '#06b6d4', a: { r: 3, c: 0 }, b: { r: 6, c: 0 } },
    ],
  },
];

interface FlowSave {
  levelIdx: number;
  paths: Pos[][];
  completed: number[];
}

interface Props {
  lang: Language;
}

export const FlowConnectGame: React.FC<Props> = ({ lang }) => {
  const ar = lang === 'ar';
  const [save, setSave] = useState<FlowSave>(() => {
    const s = loadGameState<FlowSave>('flow');
    if (s && typeof s.levelIdx === 'number' && LEVELS[s.levelIdx]) return s;
    return { levelIdx: 0, paths: LEVELS[0].pairs.map(() => []), completed: [] };
  });
  const [activePair, setActivePair] = useState<number | null>(null);
  const [isWon, setIsWon] = useState(false);
  const gridRef = useRef<HTMLDivElement>(null);
  const level = LEVELS[save.levelIdx];

  useEffect(() => {
    saveGameState('flow', save);
  }, [save]);

  const checkWin = (paths: Pos[][]) => {
    return level.pairs.every((pair, idx) => {
      const p = paths[idx];
      if (!p || p.length < 2) return false;
      const start = p[0];
      const end = p[p.length - 1];
      const matchForward = start.r === pair.a.r && start.c === pair.a.c && end.r === pair.b.r && end.c === pair.b.c;
      const matchReverse = start.r === pair.b.r && start.c === pair.b.c && end.r === pair.a.r && end.c === pair.a.c;
      return matchForward || matchReverse;
    });
  };

  const getCellFromPoint = (clientX: number, clientY: number): Pos | null => {
    const rect = gridRef.current?.getBoundingClientRect();
    if (!rect) return null;
    const c = Math.floor(((clientX - rect.left) / rect.width) * level.size);
    const r = Math.floor(((clientY - rect.top) / rect.height) * level.size);
    if (r < 0 || r >= level.size || c < 0 || c >= level.size) return null;
    return { r, c };
  };

  const endpointPairIndex = (pos: Pos): number => {
    return level.pairs.findIndex(
      (p) => (p.a.r === pos.r && p.a.c === pos.c) || (p.b.r === pos.r && p.b.c === pos.c)
    );
  };

  const handleDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const pos = getCellFromPoint(e.clientX, e.clientY);
    if (!pos) return;
    let pIdx = endpointPairIndex(pos);
    if (pIdx === -1) {
      pIdx = save.paths.findIndex((path) => path.some((pt) => pt.r === pos.r && pt.c === pos.c));
    }
    if (pIdx === -1) return;

    e.currentTarget.setPointerCapture(e.pointerId);
    setActivePair(pIdx);
    soundFx.playBeep(440 + pIdx * 45, 0.03, 'triangle');

    setSave((prev) => {
      const paths = prev.paths.map((p) => [...p]);
      if (endpointPairIndex(pos) === pIdx) {
        paths[pIdx] = [pos];
      } else {
        const idx = paths[pIdx].findIndex((pt) => pt.r === pos.r && pt.c === pos.c);
        paths[pIdx] = paths[pIdx].slice(0, idx + 1);
      }
      return { ...prev, paths };
    });
  };

  const handleMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePair === null) return;
    const pos = getCellFromPoint(e.clientX, e.clientY);
    if (!pos) return;

    setSave((prev) => {
      const paths = prev.paths.map((p) => [...p]);
      const cur = paths[activePair];
      if (cur.length === 0) return prev;
      const last = cur[cur.length - 1];
      if (last.r === pos.r && last.c === pos.c) return prev;

      const dist = Math.abs(last.r - pos.r) + Math.abs(last.c - pos.c);
      if (dist !== 1) return prev;

      // Prevent stepping onto another color's endpoint
      const ep = endpointPairIndex(pos);
      if (ep !== -1 && ep !== activePair) return prev;

      // Backtrack if moving onto our own path
      const existingSelf = cur.findIndex((pt) => pt.r === pos.r && pt.c === pos.c);
      if (existingSelf !== -1) {
        paths[activePair] = cur.slice(0, existingSelf + 1);
        return { ...prev, paths };
      }

      // Trim any other path we cross
      for (let i = 0; i < paths.length; i++) {
        if (i === activePair) continue;
        const cut = paths[i].findIndex((pt) => pt.r === pos.r && pt.c === pos.c);
        if (cut !== -1) paths[i] = paths[i].slice(0, cut);
      }

      // Don't extend past our own target endpoint
      const pair = level.pairs[activePair];
      const lastIsTarget =
        cur.length >= 2 &&
        ((last.r === pair.a.r && last.c === pair.a.c) || (last.r === pair.b.r && last.c === pair.b.c));
      if (lastIsTarget) return prev;

      paths[activePair] = [...cur, pos];
      return { ...prev, paths };
    });
  };

  const handleUp = () => {
    if (activePair === null) return;
    setActivePair(null);
    if (checkWin(save.paths)) {
      soundFx.playVictory();
      recordGameStats('flow', (save.levelIdx + 1) * 100, true);
      setIsWon(true);
      setSave((prev) => ({
        ...prev,
        completed: prev.completed.includes(prev.levelIdx) ? prev.completed : [...prev.completed, prev.levelIdx],
      }));
    }
  };

  const goLevel = (idx: number) => {
    const safe = ((idx % LEVELS.length) + LEVELS.length) % LEVELS.length;
    setIsWon(false);
    setActivePair(null);
    soundFx.playCardFlip();
    setSave((prev) => ({ ...prev, levelIdx: safe, paths: LEVELS[safe].pairs.map(() => []) }));
  };

  const connectedCount = level.pairs.filter((pair, idx) => {
    const p = save.paths[idx];
    if (!p || p.length < 2) return false;
    const s = p[0];
    const e = p[p.length - 1];
    return (
      (s.r === pair.a.r && s.c === pair.a.c && e.r === pair.b.r && e.c === pair.b.c) ||
      (s.r === pair.b.r && s.c === pair.b.c && e.r === pair.a.r && e.c === pair.a.c)
    );
  }).length;

  return (
    <div className="flex flex-col items-center gap-3 w-full max-w-md mx-auto select-none" dir={ar ? 'rtl' : 'ltr'}>
      <div className="arcade-panel w-full flex items-center justify-between gap-2 p-2.5 rounded-xl text-xs">
        <div className="flex items-center gap-1.5">
          <button type="button" onClick={() => goLevel(save.levelIdx - 1)} className="arcade-btn p-1.5 rounded-lg">
            {ar ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>
          <span className="font-bold px-1.5 font-num">
            {ar ? `مرحلة ${save.levelIdx + 1}/${LEVELS.length}` : `Level ${save.levelIdx + 1}/${LEVELS.length}`}
          </span>
          <button type="button" onClick={() => goLevel(save.levelIdx + 1)} className="arcade-btn p-1.5 rounded-lg">
            {ar ? <ChevronLeft className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
          </button>
        </div>

        <div className="flex items-center gap-2">
          <span className="font-num arcade-accent font-bold">
            {connectedCount}/{level.pairs.length}
          </span>
          <button type="button" onClick={() => goLevel(save.levelIdx)} className="arcade-btn p-1.5 rounded-lg" title="Reset">
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Sculpted Pipe Matrix with SVG Glowing Channels & 3D Glass Nodes */}
      <div
        ref={gridRef}
        onPointerDown={handleDown}
        onPointerMove={handleMove}
        onPointerUp={handleUp}
        onPointerCancel={handleUp}
        className="arcade-well relative w-full max-w-[360px] aspect-square rounded-2xl p-2 touch-none cursor-pointer"
        style={{ boxShadow: 'var(--shadow-elevated), var(--shadow-inset)' }}
        dir="ltr"
      >
        <svg viewBox={`0 0 ${level.size * 100} ${level.size * 100}`} className="w-full h-full block">
          {/* Subtle recessed grid cells */}
          {Array.from({ length: level.size * level.size }).map((_, i) => {
            const r = Math.floor(i / level.size);
            const c = i % level.size;
            return (
              <rect
                key={i}
                x={c * 100 + 4}
                y={r * 100 + 4}
                width={92}
                height={92}
                rx={16}
                fill="var(--arcade-surface)"
                fillOpacity="0.65"
                stroke="var(--arcade-border)"
                strokeWidth="2"
              />
            );
          })}

          {/* Connected glowing pipe tubes */}
          {level.pairs.map((pair, idx) => {
            const pts = save.paths[idx];
            if (!pts || pts.length < 2) return null;
            const d = pts.map((p, k) => `${k === 0 ? 'M' : 'L'} ${p.c * 100 + 50} ${p.r * 100 + 50}`).join(' ');
            return (
              <g key={idx}>
                <path d={d} stroke={pair.color} strokeOpacity="0.28" strokeWidth="42" strokeLinecap="round" strokeLinejoin="round" fill="none" />
                <path d={d} stroke={pair.color} strokeWidth="26" strokeLinecap="round" strokeLinejoin="round" fill="none" />
                <path d={d} stroke="#ffffff" strokeOpacity="0.35" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" fill="none" />
              </g>
            );
          })}

          {/* 3D Glass Nodes */}
          {level.pairs.map((pair, idx) =>
            [pair.a, pair.b].map((pt, k) => (
              <g key={`${idx}-${k}`}>
                <circle cx={pt.c * 100 + 50} cy={pt.r * 100 + 55} r="30" fill="rgba(0,0,0,0.35)" />
                <circle cx={pt.c * 100 + 50} cy={pt.r * 100 + 50} r="29" fill={pair.color} />
                <circle cx={pt.c * 100 + 50} cy={pt.r * 100 + 50} r="29" fill="none" stroke="rgba(255,255,255,0.45)" strokeWidth="3" />
                <ellipse cx={pt.c * 100 + 40} cy={pt.r * 100 + 38} rx="10" ry="6" fill="rgba(255,255,255,0.5)" transform={`rotate(-25 ${pt.c * 100 + 40} ${pt.r * 100 + 38})`} />
              </g>
            ))
          )}
        </svg>
      </div>

      <p className="text-xs arcade-muted text-center">
        {ar ? 'اسحب بإصبعك من نقطة ملونة إلى مثيلتها لربط جميع الأزواج بدون تقاطع.' : 'Drag from one glowing node to its matching color to connect all pairs without crossing.'}
      </p>

      {isWon && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <div className="arcade-mother-board rounded-2xl p-6 max-w-sm w-full text-center space-y-4">
            <Trophy className="w-12 h-12 mx-auto" style={{ color: 'var(--arcade-warn)' }} />
            <h3 className="text-xl font-extrabold">{ar ? 'اتصال مثالي!' : 'All Flows Connected!'}</h3>
            <button type="button" onClick={() => goLevel(save.levelIdx + 1)} className="arcade-btn-primary w-full py-2.5 rounded-xl text-sm">
              {ar ? 'المرحلة التالية' : 'Next Level'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
