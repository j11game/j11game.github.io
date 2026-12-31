import React, { useEffect, useRef, useState } from 'react';

/** Room for a big picture: a computer or a wide tablet. Phones keep their own layout. */
const WIDE = '(min-width: 900px) and (min-height: 480px)';

export function useWide(query = WIDE): boolean {
  const [wide, setWide] = useState(() => matchMedia(query).matches);
  useEffect(() => {
    const m = matchMedia(query), on = () => setWide(m.matches);
    m.addEventListener('change', on);
    return () => m.removeEventListener('change', on);
  }, []);
  return wide;
}

/**
 * Full screen: the browser's own when it has one, and in any case nothing but the game.
 * iPhones have no full screen for pages, so there the bars are simply put away.
 */
export function useFullScreen(active: boolean): [boolean, () => void] {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const changed = () => setOn(Boolean(document.fullscreenElement));
    const key = (e: KeyboardEvent) => e.key === 'Escape' && !document.fullscreenElement && setOn(false);
    document.addEventListener('fullscreenchange', changed);
    window.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('fullscreenchange', changed);
      window.removeEventListener('keydown', key);
    };
  }, []);
  const set = (next: boolean) => {
    setOn(next);
    const root = document.documentElement;
    if (next) void root.requestFullscreen?.({ navigationUI: 'hide' }).catch(() => {});
    else if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
  };
  useEffect(() => {
    if (!active && on) set(false);
  }, [active, on]);
  return [active && on, () => set(!on)];
}

/** Enlarges a game made for a phone until it touches the edges of the screen, or shrinks it a little to show all of it. */
export const Fit: React.FC<{ on: boolean; children?: React.ReactNode }> = ({ on, children }) => {
  const box = useRef<HTMLDivElement>(null), inner = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const b = box.current, el = inner.current;
    if (!on || !b || !el) return;
    let zoom = 1, seen = '';
    const fit = () => {
      const game = el.lastElementChild as HTMLElement | null;
      if (!game || game.dataset.wait !== undefined || !game.offsetHeight) return;
      const size = `${b.clientWidth}x${b.clientHeight}`;
      const want = Math.max(0.72, Math.min(3, b.clientWidth / game.offsetWidth, b.clientHeight / game.offsetHeight));
      // While playing it only changes when it has to, so nothing jumps under the mouse.
      if (size === seen && want > zoom * 0.99 && want < zoom * 1.15) return;
      seen = size;
      zoom = Math.floor(want * 200) / 200;
      el.style.setProperty('zoom', String(zoom));
      el.style.setProperty('--z', String(zoom));
      // Very old browsers measure enlarged things differently, and there a press would land beside its target.
      if (Math.abs(game.getBoundingClientRect().width / (game.offsetWidth * zoom) - 1) > 0.05) for (const p of ['zoom', '--z']) el.style.removeProperty(p);
    };
    const watch = new ResizeObserver(() => requestAnimationFrame(fit));
    const attach = () => {
      watch.disconnect();
      watch.observe(b);
      if (el.lastElementChild) watch.observe(el.lastElementChild);
      fit();
    };
    const kids = new MutationObserver(attach);
    kids.observe(el, { childList: true });
    attach();
    return () => {
      watch.disconnect();
      kids.disconnect();
      el.style.removeProperty('zoom');
    };
  }, [on]);
  return (
    <div ref={box} className={on ? 'flex-1 min-h-0 w-full overflow-auto flex items-center justify-center' : 'contents'}>
      <div ref={inner} className={on ? 'w-full m-auto' : 'contents'}>{children}</div>
    </div>
  );
};
