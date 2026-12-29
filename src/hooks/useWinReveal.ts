import { useEffect, useState } from 'react';
import { soundFx } from '../utils/audio';

const SCALE_NOTES = [523.25, 659.25, 783.99, 1046.5, 1174.66, 1318.51];

/**
 * Sequentially highlights & counts winning pieces (1 → 2 → 3 → 4...) with ascending chimes,
 * holding the final board visible for a moment before popping up the win/loss modal.
 */
export function useWinReveal(
  isOver: boolean,
  totalPieces: number,
  options?: { stepMs?: number; holdMs?: number; silent?: boolean; sad?: boolean }
): { revealedCount: number; showModal: boolean } {
  const stepMs = options?.stepMs ?? 360;
  const holdMs = options?.holdMs ?? 700;
  const silent = options?.silent ?? false;

  const sad = options?.sad ?? false;

  const [revealedCount, setRevealedCount] = useState(0);
  const [showModal, setShowModal] = useState(false);

  useEffect(() => {
    if (!isOver) {
      setRevealedCount(0);
      setShowModal(false);
      return;
    }

    setRevealedCount(0);
    setShowModal(false);

    const timers: number[] = [];

    if (totalPieces <= 0) {
      timers.push(window.setTimeout(() => setShowModal(true), holdMs));
      return () => timers.forEach(window.clearTimeout);
    }

    for (let i = 1; i <= totalPieces; i++) {
      timers.push(
        window.setTimeout(() => {
          setRevealedCount(i);
          if (!silent) {
            const freq = SCALE_NOTES[Math.min(i - 1, SCALE_NOTES.length - 1)];
            soundFx.playBeep(sad ? 440 / Math.pow(1.122, i) : freq, 0.14, sad ? 'sine' : 'triangle');
          }
        }, i * stepMs)
      );
    }

    timers.push(
      window.setTimeout(() => {
        setShowModal(true);
      }, totalPieces * stepMs + holdMs)
    );

    return () => timers.forEach(window.clearTimeout);
  }, [isOver, totalPieces, stepMs, holdMs, silent, sad]);

  return { revealedCount, showModal };
}
