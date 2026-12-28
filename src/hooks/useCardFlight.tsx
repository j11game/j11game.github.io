import { useCallback, useEffect, useRef, useState } from 'react';

interface FlightOptions {
  /** DOM element clone (actual rendered card or stack!) or selector */
  fromEl: HTMLElement | null;
  toSelector: string;
  flip?: boolean;
  durationMs?: number;
  cardId?: string;
}

/**
 * Silky-smooth 60fps imperative Web Animations API card flight hook.
 * Clones the ACTUAL rendered card DOM node (zero remount glitches, zero double cards!),
 * lifts it along a smooth parabolic arc with dynamic shadow & tilt, optionally flips
 * it in 3D mid-flight, and temporarily masks `hiddenIds` until exact arrival.
 */
export function useCardFlight() {
  const [hiddenIds, setHiddenIds] = useState<Set<string>>(() => new Set());
  const timersRef = useRef<number[]>([]);

  useEffect(() => {
    return () => {
      timersRef.current.forEach((id) => window.clearTimeout(id));
      timersRef.current = [];
    };
  }, []);

  const flyClone = useCallback(({ fromEl, toSelector, flip = false, durationMs = 280, cardId }: FlightOptions) => {
    if (!fromEl || typeof document === 'undefined') return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;

    const toEl = document.querySelector(toSelector) as HTMLElement | null;
    if (!toEl) return;

    const fRect = fromEl.getBoundingClientRect();
    const tRect = toEl.getBoundingClientRect();
    if (fRect.width < 10 || tRect.width < 10) return;

    // Mask the destination card until our physical clone lands (zero double-card flicker!)
    if (cardId) {
      setHiddenIds((prev) => {
        const next = new Set(prev);
        next.add(cardId);
        return next;
      });
    }

    const dx = tRect.left - fRect.left;
    const dy = tRect.top - fRect.top;
    const sx = tRect.width / fRect.width;
    const sy = tRect.height / fRect.height;
    const dist = Math.hypot(dx, dy);
    const lift = Math.min(34, Math.max(12, dist * 0.14));
    const tilt = Math.max(-9, Math.min(9, dx * 0.025));

    // Create self-contained floating host directly on document.body (never unmounted by React!)
    const ghost = document.createElement('div');
    ghost.style.position = 'fixed';
    ghost.style.left = `${fRect.left}px`;
    ghost.style.top = `${fRect.top}px`;
    ghost.style.width = `${fRect.width}px`;
    ghost.style.height = `${fRect.height}px`;
    ghost.style.pointerEvents = 'none';
    ghost.style.zIndex = '9999';
    ghost.style.transformOrigin = 'center center';
    ghost.style.willChange = 'transform, filter';

    const clone = fromEl.cloneNode(true) as HTMLElement;
    clone.style.position = 'relative';
    clone.style.top = '0';
    clone.style.left = '0';
    clone.style.right = '0';
    clone.style.margin = '0';
    clone.style.width = '100%';
    clone.style.height = '100%';
    clone.style.visibility = 'visible';
    clone.style.opacity = '1';
    clone.style.animation = 'none';
    clone.style.transition = 'none';

    ghost.appendChild(clone);
    document.body.appendChild(ghost);

    // Smooth 3-stage curved parabolic flight
    const keyframes: Keyframe[] = [
      {
        transform: `translate3d(0px, 0px, 0) scale(1) rotate(0deg)${flip ? ' perspective(800px) rotateY(0deg)' : ''}`,
        filter: 'drop-shadow(0 4px 8px rgba(0,0,0,0.28))',
      },
      {
        offset: 0.45,
        transform: `translate3d(${dx * 0.46}px, ${dy * 0.46 - lift}px, 0) scale(${(1 + sx) * 0.54}, ${(1 + sy) * 0.54}) rotate(${tilt}deg)${
          flip ? ' perspective(800px) rotateY(90deg)' : ''
        }`,
        filter: 'drop-shadow(0 20px 24px rgba(0,0,0,0.42))',
      },
      {
        transform: `translate3d(${dx}px, ${dy}px, 0) scale(${sx}, ${sy}) rotate(0deg)${flip ? ' perspective(800px) rotateY(0deg)' : ''}`,
        filter: 'drop-shadow(0 3px 6px rgba(0,0,0,0.24))',
      },
    ];

    const anim = ghost.animate(keyframes, {
      duration: durationMs,
      easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
      fill: 'forwards',
    });

    const cleanup = () => {
      ghost.remove();
      if (cardId) {
        setHiddenIds((prev) => {
          if (!prev.has(cardId)) return prev;
          const next = new Set(prev);
          next.delete(cardId);
          return next;
        });
      }
    };

    anim.onfinish = cleanup;
    const safety = window.setTimeout(cleanup, durationMs + 60);
    timersRef.current.push(safety);
  }, []);

  const clearHidden = useCallback(() => {
    setHiddenIds((prev) => (prev.size === 0 ? prev : new Set()));
  }, []);

  return { flyClone, hiddenIds, clearHidden };
}
