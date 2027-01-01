import React, { memo, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { CardFace, type RenderableCard } from './CardRenderer';
import { useCards, type Deck } from './decks';

/** Where a card lies. One unit is the width of a card; its height is 1.36. */
export interface Laid { card: RenderableCard; x: number; y: number; z: number; tilt?: number; delay?: number; can?: boolean; glow?: boolean; /** 1: fits a meld, 2: part of a new one */ fit?: number; dim?: boolean; /** Travel time in ms */ slow?: number; /** The mark is still this many cards away: only a thin frame around the whole row, no number */ near?: number; /** Smaller than the others; x and y stay its corner */ k?: number; /** A small note on the card, and a big one */ tag?: string; mark?: string; /** A hand comes down on the table and the card bends; 2: the hand is drawn here */ slap?: number }
/** A place for cards: an empty frame, and a target for a card that is dragged (`tall`: anywhere below it too). */
export interface Spot { id: string; x: number; y: number; tall?: boolean; hidden?: boolean; label?: React.ReactNode }

interface Props {
  /** The smallest table that holds the game, in units */
  need: [number, number];
  lay: (w: number, h: number) => Laid[];
  spots?: (w: number, h: number) => Spot[];
  /** false = not allowed, and the card shakes its head */
  onTap?: (id: string) => boolean | void;
  onSpot?: (id: string) => void;
  /** The cards that come along when this one is lifted */
  grab?: (id: string) => string[] | null;
  drop?: (ids: string[], spot: string) => boolean;
  children?: React.ReactNode;
}

const TALL = 1.36;
type One = Laid & { u: number; dx: number; dy: number; held: boolean; deck: Deck };
const same = (a: One, b: One) => a.card.id === b.card.id && a.card.faceUp === b.card.faceUp && (['x', 'y', 'z', 'tilt', 'delay', 'can', 'glow', 'fit', 'dim', 'slow', 'k', 'tag', 'mark', 'near', 'slap', 'u', 'dx', 'dy', 'held', 'deck'] as const).every((k) => a[k] === b[k]);

const Card = memo<One>(({ card, x, y, z, tilt = 0, delay = 0, can, glow, fit, dim, slow, k = 1, tag, mark, near, slap, u, dx, dy, held, deck }) => {
  const el = useRef<HTMLDivElement>(null), place = useRef(''), up = card.faceUp !== false;
  const [drawn, setDrawn] = useState(up);
  useEffect(() => {
    if (up) return setDrawn(true);
    const t = window.setTimeout(() => setDrawn(false), 1500 + delay);
    return () => window.clearTimeout(t);
  }, [up]);
  // A travelling card is above all others and a little closer to the eye
  useLayoutEffect(() => {
    const at = `${x},${y}`;
    if (place.current && place.current !== at && !held && el.current?.animate) {
      const time = { duration: slow || 470, delay };
      el.current.animate([{ zIndex: 600 + z }, { zIndex: 600 + z }], time);
      el.current.querySelector('.pc-turn')!.animate([{ scale: '1' }, { scale: '1.09' }, { scale: '1' }], { ...time, easing: 'ease-in-out' });
    }
    if (!held) place.current = at;
  }, [x, y, held]);
  return (
    <div
      ref={el}
      data-card={card.id}
      className={`pc ${held ? 'held' : ''} ${can ? 'can' : ''} ${glow ? 'glow' : ['', 'fit', 'fit new'][fit || 0]} ${dim ? 'dim' : ''} ${slap ? 'slap' : ''}`}
      style={{ width: u, height: u * TALL, zIndex: held ? 900 + z : z, transform: `translateX(${(x - (1 - k) / 2) * u + dx}px)`, transitionDelay: `${delay}ms`, ...(slow && { '--t': `${slow}ms` }) } as React.CSSProperties}
    >
      <div className="pc-y" style={{ transform: `translateY(${(y - ((1 - k) / 2) * TALL) * u + dy}px) rotate(${tilt}deg) scale(${k})` }}>
        <div className="pc-turn" style={{ transform: up ? 'none' : 'rotateY(180deg)' }}>
          <div className="card-front">{(up || drawn) && <CardFace suit={card.suit} value={card.value} deck={deck} />}</div>
          <div className="card-back-pattern" />
        </div>
        {tag && <b className="pc-tag font-num">{tag}</b>}
        {mark && !near && <b className="pc-tag pc-mark font-num" data-mark={mark}>{mark}</b>}
        {near && <i className="pc-near" data-near={near} data-for={mark} style={{ '--near': near } as React.CSSProperties} />}
        {slap === 2 && <i className="pc-slap">🖐️</i>}
      </div>
    </div>
  );
}, same);

/** The table of every card game: it lays the cards, moves them gracefully, and understands a tap and a drag. */
export const CardTable: React.FC<Props> = ({ need, lay, spots, onTap, onSpot, grab, drop, children }) => {
  const box = useRef<HTMLDivElement>(null), { deck } = useCards();
  const [size, setSize] = useState<[number, number]>([0, 0]);
  const [drag, setDrag] = useState<{ ids: string[]; dx: number; dy: number } | null>(null);
  const press = useRef<{ id: string; x: number; y: number; ids: string[] | null } | null>(null);
  useLayoutEffect(() => {
    const el = box.current!, read = () => setSize([el.clientWidth, el.clientHeight]);
    read();
    const watch = new ResizeObserver(read);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);

  const pad = size[0] < 600 ? 9 : 14, u = Math.min((size[0] - pad * 2) / need[0], (size[1] - pad * 2) / need[1], 138);
  const w = (size[0] - pad * 2) / u, h = (size[1] - pad * 2) / u;
  const cards = u > 0 ? lay(w, h) : [], places = u > 0 && spots ? spots(w, h) : [];

  const down = (e: React.PointerEvent) => {
    const id = (e.target as HTMLElement).closest<HTMLElement>('[data-card]')?.dataset.card;
    if (!id || e.button) return;
    press.current = { id, x: e.clientX, y: e.clientY, ids: grab?.(id) || null };
  };
  const move = (e: React.PointerEvent) => {
    const p = press.current;
    if (!p?.ids) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    if (!drag && Math.hypot(dx, dy) < 8) return;
    if (!drag) box.current!.setPointerCapture(e.pointerId);
    setDrag({ ids: p.ids, dx, dy });
  };
  const up = () => {
    const p = press.current;
    press.current = null;
    setDrag(null);
    if (!p) return;
    if (drag) {
      const c = cards.find((l) => l.card.id === drag.ids[0]);
      if (!c) return;
      const x = c.x + drag.dx / u, y = c.y + drag.dy / u;
      const far = (s: Spot) => Math.abs(s.x - x) + (s.tall && y > s.y - 0.8 ? 0 : Math.abs(s.y - y));
      const near = places.filter((s) => far(s) < 0.95).sort((a, b) => far(a) - far(b));
      near.some((s) => drop?.(drag.ids, s.id));
    } else if (onTap?.(p.id) === false) {
      box.current!.querySelector(`[data-card="${p.id}"]`)?.animate([0, -6, 6, -4, 0].map((m) => ({ marginLeft: `${m}px` })), 260);
    }
  };
  return (
    <div ref={box} className="velvet flex-1 min-h-0 w-full" style={{ '--u': `${Math.max(u, 1)}px`, '--pad': `${pad}px` } as React.CSSProperties} dir="ltr" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => { press.current = null; setDrag(null); }}>
      <div className="absolute" style={{ left: pad, top: pad }}>
        {places.map((s) => !s.hidden && (
          <div key={s.id} data-spot={s.id} className={`pc-spot ${onSpot ? 'cursor-pointer' : ''}`} onClick={() => onSpot?.(s.id)} style={{ left: s.x * u, top: s.y * u, width: u, height: u * TALL, fontSize: u * 0.4 }}>{s.label}</div>
        ))}
        {cards.map((l) => {
          const held = Boolean(drag?.ids.includes(l.card.id));
          return <Card key={l.card.id} {...l} u={u} deck={deck} held={held} dx={held ? drag!.dx : 0} dy={held ? drag!.dy : 0} />;
        })}
      </div>
      <div dir={document.documentElement.lang === 'ar' ? 'rtl' : 'ltr'} className="contents">{children}</div>
    </div>
  );
};
