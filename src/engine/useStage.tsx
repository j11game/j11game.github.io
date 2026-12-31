import React, { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Stage } from './stage';

/** What this device can carry: learned in one game, kept for the next ones, and tried one step higher on every visit. */
const POWER = 'pocketplay_power2', STEP = 0.8;
let best = 2, stuck = false;
try {
  best = Math.min(2, (Number(localStorage.getItem(POWER)) || 2) / STEP);
} catch { /* private window */ }
let shine = best >= Math.min(2, window.devicePixelRatio || 1);
const keep = (q: number) => {
  best = q;
  try {
    localStorage.setItem(POWER, q.toFixed(3));
  } catch { /* private window */ }
  return q;
};

/**
 * The loop of a 3D game: right size, real pixels, steady time steps, and asleep while the page is
 * hidden so it costs no battery. `draw` always sees the latest props and state.
 */
export function useStage(draw: (g: Stage, dt: number) => void) {
  const ref = useRef<HTMLCanvasElement>(null), pen = useRef<HTMLCanvasElement>(null);
  const [ok, setOk] = useState(true);
  const latest = useRef(draw);
  latest.current = draw;
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    let g: Stage;
    try {
      g = new Stage(canvas);
    } catch {
      setOk(false);
      return;
    }
    g.fancy = shine && (matchMedia('(pointer:fine)').matches || (navigator.hardwareConcurrency || 4) >= 8);
    let raf = 0, last = 0, was = 0, from = 0, quality = Math.min(best, window.devicePixelRatio || 1);
    // A phone never goes below what still looks sharp
    const least = Math.max(0.8, Math.min(1.3, (window.devicePixelRatio || 1) * 0.6)), gaps: number[] = [];
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      // Under a celebration the game only needs half its pictures
      if (document.body.dataset.party && now - last < 30) return;
      const gap = last ? (now - last) / 1000 : 0.016;
      last = now;
      // Weak phones: fewer pixels rather than fewer frames.
      if (gap < 0.3 && !document.body.dataset.party && !stuck) gaps.push(gap);
      if (gaps.length > 59) {
        // The usual frame counts, not a hiccup now and then
        const mid = gaps.sort((a, b) => a - b)[30];
        gaps.length = 0;
        if (mid < 0.021) was = 0;
        else if (g.fancy) g.fancy = shine = false;
        else if (quality > least) {
          if (!was) [was, from] = [mid, quality];
          quality = keep(Math.max(least, quality * STEP));
        } else if (was && mid > was * 0.9) {
          // Fewer pixels did not help (a battery saver, a slow processor): then at least a sharp picture
          quality = keep(from);
          stuck = true;
        }
      }
      const box = canvas.getBoundingClientRect(), q = Math.min(quality, Math.sqrt(3.3e6 / (box.width * box.height + 1))), w = Math.round(box.width * q), h = Math.round(box.height * q);
      if (!w || !h) return;
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      const top = pen.current;
      if (top) {
        if (top.width !== w || top.height !== h) {
          top.width = w;
          top.height = h;
        }
        g.pen ||= top.getContext('2d');
        if (g.inked) g.pen?.clearRect(0, 0, w, h);
        g.inked = false;
      }
      const dt = Math.min(0.05, gap);
      g.aspect = w / h;
      g.time += dt;
      latest.current(g, dt);
    };
    const wake = () => {
      cancelAnimationFrame(raf);
      last = 0;
      if (!document.hidden) raf = requestAnimationFrame(frame);
    };
    wake();
    document.addEventListener('visibilitychange', wake);
    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener('visibilitychange', wake);
      g.free();
    };
  }, []);
  return { ref, pen, ok };
}

/** "Stage 12" slides in at the top and leaves again. Give it a new `n` and it plays once more. */
export const StageBanner: React.FC<{ n: number; title: string; sub: string }> = ({ n, title, sub }) =>
  n ? (
    <div key={n} className="pp-stage" role="status">
      <b>{title}</b>
      <span>{sub}</span>
    </div>
  ) : null;

/** Pick any level reached so far. Shared by every game with levels. */
export const LevelPicker: React.FC<{ level: number; reached: number; last: number; onPick: (n: number) => void; label: string }> = ({
  level, reached, last, onPick, label,
}) => {
  const go = (d: number) => onPick(Math.max(1, Math.min(reached, last, level + d)));
  const cls = 'arcade-btn w-11 h-11 rounded-xl flex items-center justify-center disabled:opacity-30';
  return (
    <div className="flex items-center justify-center gap-3" dir="ltr">
      <button type="button" className={cls} disabled={level <= 1} onClick={() => go(-1)} aria-label="-1"><ChevronLeft className="w-5 h-5" /></button>
      <div className="min-w-[96px] text-center">
        <div className="text-xs opacity-75">{label}</div>
        <div className="text-3xl font-extrabold font-num leading-none">{level}</div>
        <div className="text-[11px] opacity-60 font-num">/ {last}</div>
      </div>
      <button type="button" className={cls} disabled={level >= Math.min(reached, last)} onClick={() => go(1)} aria-label="+1"><ChevronRight className="w-5 h-5" /></button>
    </div>
  );
};
