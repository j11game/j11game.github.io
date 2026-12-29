import React, { useCallback, useEffect, useRef, useState } from 'react';
import { soundFx } from '../utils/audio';
import { btManager } from '../utils/bluetooth';
import { useLink } from '../hooks/useLink';

/** The colours a player can choose from. Shared by every game with two sides. */
export const COLOURS: Record<string, [ar: string, en: string]> = {
  '#e11d48': ['الأحمر', 'Red'],
  '#f59e0b': ['الذهبي', 'Gold'],
  '#10b981': ['الأخضر', 'Green'],
  '#0284c7': ['الأزرق', 'Blue'],
  '#8b5cf6': ['البنفسجي', 'Purple'],
  '#ec4899': ['الوردي', 'Pink'],
  '#ea580c': ['البرتقالي', 'Orange'],
  '#f1f5f9': ['الأبيض', 'White'],
  '#27272a': ['الأسود', 'Black'],
};

/** Player 1 is you (or the phone that made the link), player 2 the computer or the friend. */
export interface Pick {
  first: 1 | 2;
  cols: [string, string];
}

const sane = (p: Pick | undefined): p is Pick =>
  !!p && (p.first === 1 || p.first === 2) && Array.isArray(p.cols) && p.cols.length === 2 && p.cols.every((c) => /^(#[0-9a-f]{6}|var\(--arcade-(primary|cool)\))$/i.test(c)) && p.cols[0] !== p.cols[1];

/**
 * Who starts and in which colour. On two phones both see the same choice: the phone that made the
 * link has the last word, so pressing at the same moment can never leave them different.
 */
export function useSides(game: string, now: Pick, apply: (p: Pick) => void) {
  const link = useLink(), last = useRef({ now, apply });
  last.current = { now, apply };
  const [open, setOpen] = useState(false);
  /** Give every message of the game to this one: it takes the ones about colours. */
  const hear = useCallback((m: { type: string; payload?: unknown }) => {
    if (m.type !== 'SIDES' || !sane(m.payload as Pick)) return;
    last.current.apply(m.payload as Pick);
    if (btManager.status.role !== 'guest') btManager.send({ game, type: 'SIDES', payload: m.payload });
  }, [game]);
  useEffect(() => {
    if (link.connected && link.me === 1) btManager.send({ game, type: 'SIDES', payload: last.current.now });
  }, [link.connected, link.me]);
  const pick = (p: Pick) => {
    soundFx.playBeep(520, 0.04, 'triangle');
    apply(p);
    if (btManager.status.connected) btManager.send({ game, type: 'SIDES', payload: p });
  };
  return { open, setOpen, pick, link, hear };
}

const Dot: React.FC<{ c: string; s?: number }> = ({ c, s = 18 }) => (
  <i className="rounded-full inline-block shrink-0" style={{ width: s, height: s, background: `radial-gradient(circle at 32% 28%, #ffffffb0, #fff0 48%, #0006), ${c}`, boxShadow: '0 0 0 1.5px #ffffff55' }} />
);

/** The button that shows both colours, and the window behind it. */
export const Sides: React.FC<{
  ar: boolean;
  sides: ReturnType<typeof useSides>;
  now: Pick;
  mode: 'cpu' | 'local' | 'p2p';
  button: string;
  only?: string[];
  /** The game asks who starts in its own way. */
  plain?: boolean;
}> = ({ ar, sides, now, mode, button, only = Object.keys(COLOURS), plain }) => {
  const { open, setOpen, pick, link } = sides, friend = mode === 'p2p' && link.connected;
  const names = mode === 'local'
    ? ar ? ['لاعب 1', 'لاعب 2'] : ['Player 1', 'Player 2']
    : [ar ? 'أنا' : 'Me', mode === 'cpu' ? (ar ? 'الكمبيوتر' : 'Computer') : ar ? 'صاحبي' : 'My friend'];
  if (friend && link.me === 2) names.reverse();
  // On two phones you see yourself first
  const order = friend && link.me === 2 ? [1, 0] : [0, 1];
  const paint = (i: number, c: string) => {
    const cols = [...now.cols] as [string, string];
    // Taking the other one's colour swaps the two
    if (cols[1 - i] === c) cols[1 - i] = cols[i];
    cols[i] = c;
    pick({ ...now, cols });
  };
  return (
    <>
      <button type="button" data-sides className={`${button} flex items-center gap-1`} onClick={() => setOpen(true)} aria-label={ar ? 'الألوان ومين بيبدأ' : 'Colours and who starts'}>
        <Dot c={now.cols[order[0]]} s={14} /><Dot c={now.cols[order[1]]} s={14} />
        <span>{ar ? 'الألوان' : 'Colours'}</span>
      </button>
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 cursor-default" dir={ar ? 'rtl' : 'ltr'} onClick={(e) => { e.stopPropagation(); setOpen(false); }}>
          <div className="arcade-mother-board rounded-3xl p-5 w-full max-w-sm text-center space-y-4" role="dialog" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-xl font-extrabold">{plain ? (ar ? 'الألوان' : 'Colours') : ar ? 'مين بيبدأ؟' : 'Who starts?'}</h3>
            {!plain && <div className="grid grid-cols-2 gap-2.5">
              {order.map((i) => (
                <button key={i} type="button" data-first={i + 1} aria-pressed={now.first === i + 1} onClick={() => pick({ ...now, first: (i + 1) as 1 | 2 })} className={`h-14 rounded-2xl flex items-center justify-center gap-2 font-extrabold ${now.first === i + 1 ? 'arcade-btn-primary' : 'arcade-btn'}`}>
                  <Dot c={now.cols[i]} s={22} />{names[i]}
                </button>
              ))}
            </div>}
            {order.map((i) => (
              <div key={i} className="space-y-2">
                <div className="text-sm font-bold">{mode !== 'local' && i === order[0] ? (ar ? 'لوني' : 'My colour') : ar ? `لون ${names[i]}` : `Colour: ${names[i]}`}</div>
                <div className="flex flex-wrap justify-center gap-2.5">
                  {only.map((c) => (
                    <button key={c} type="button" data-colour={`${i + 1}${c}`} onClick={() => paint(i, c)} aria-label={COLOURS[c][ar ? 0 : 1]} aria-pressed={now.cols[i] === c} className="rounded-full p-1 cursor-pointer" style={{ boxShadow: now.cols[i] === c ? '0 0 0 3px var(--arcade-primary)' : undefined, opacity: now.cols[1 - i] === c ? 0.35 : 1 }}>
                      <Dot c={c} s={28} />
                    </button>
                  ))}
                </div>
              </div>
            ))}
            <button type="button" data-ok className="arcade-btn-primary w-full py-3 rounded-2xl font-extrabold" onClick={() => setOpen(false)}>{ar ? 'يلا نلعب' : 'Play'}</button>
          </div>
        </div>
      )}
    </>
  );
};
