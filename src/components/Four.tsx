import React, { useEffect, useRef, useState } from 'react';
import { applyUpdate } from '../utils/autoUpdate';
import { Play as PlayIcon, SlidersHorizontal } from 'lucide-react';
import type { ArcadeGameId } from '../types/arcade';
import { soundFx } from '../utils/audio';
import { btManager } from '../utils/bluetooth';
import { loadGameState, recordMatch, saveGameState, sandbox, type MatchLevel } from '../utils/storage';
import { useResult } from '../hooks/useResult';
import { chair, useTable } from '../hooks/useTable';
import { cardNo, cleanRules, face, type Play, type Rule, type Rules } from '../games/tricks';
import { CardTable, type Laid } from './CardTable';
import { DeckPicker } from './DeckPicker';
import { useDoor, Tables, Who } from './Tables';

/** What a game for four people has to answer; everything else around the table is shared. */
export interface FourGame<S> {
  id: ArcadeGameId;
  all: Rule[];
  base: Rules;
  fresh: (rules: Rules) => S;
  /** Who has to do something now */
  waiting: (s: S) => number[];
  /** What happens by itself after a while; after Infinity only when somebody presses */
  auto: (s: S) => [ms: number, then: (s: S) => S] | null;
  think: (s: S, seat: number, level: number) => S;
  /** How much longer than usual the table can be looked at before this step of the computer */
  pause?: (s: S, next: S) => number;
  /** How well the partner of a person plays at least. Usual: 1 */
  mate?: number;
  /** How long a turn may take at an open table, in seconds, and how long until it can begin. Without it a minute, and no hourglass */
  time?: (s: S) => [seconds: number, wait: number];
  act: (s: S, seat: number, type: string, payload: any) => S;
  winners: (s: S) => number[] | null;
  partners: (r: Rules) => boolean;
  /** The cards were just dealt. Usual: all 52 are in the hands */
  dealt?: (s: S) => boolean;
  /** The game seen from another chair. Who has this lets others take the chairs of the computer in the middle of a game, see Tables.tsx */
  spin?: (s: S, by: number) => S;
}
type Table = Play & { rules: Rules };
const key = (id: string) => `pocketplay_rules_${id}`;

export function useFour<S extends Table>(g: FourGame<S>) {
  const mineRules = () => {
    let r: Rules | null = null;
    try { r = JSON.parse(localStorage.getItem(key(g.id)) || 'null'); } catch { /* the usual rules */ }
    return cleanRules(g.all, g.base, r);
  };
  const load = () => {
    const s = loadGameState<S>(g.id);
    // Saved by an older version: rules that came later are the usual ones
    return s?.hands?.length === 4 && s.rules && !g.winners(s) ? { ...s, rules: cleanRules(g.all, g.base, s.rules) } : null;
  };
  const fresh = () => g.fresh(mineRules());
  const [state, setState] = useState<S>(() => load() || fresh());
  const [sheet, setSheet] = useState<'new' | 'rules' | 'tables' | number | null>(() => (load() ? null : 'new'));
  // Where I sat as long as we were linked through an open table: the game goes on from there when the others are gone
  const sat = useRef({ host: false, at: 0, abroad: false });
  const home = () => (g.spin && sat.current.abroad && (sat.current.host || left) ? g.spin(state, sat.current.host ? 0 : sat.current.at) : load() || fresh());
  const { linked, host, seat, here, names, sits, calm, off, abroad, left, ask } = useTable<S>(g.id, state, setState, () => (g.spin && btManager.status.abroad ? state : fresh()), home, (type, payload, from) => {
    btManager.rest(from, false);
    if (type === 'HERE') return;
    if (from && btManager.status.abroad && (type === 'NEW' || type === 'RULES')) return;
    if (type === 'NEW') setState(g.fresh(payload || state.rules));
    else if (type === 'RULES') setState((s) => ({ ...s, rules: cleanRules(g.all, g.base, { ...s.rules, level: payload?.level, pace: payload?.pace }) }));
    else if (type === 'NEXT') setState((s) => (g.waiting(s).length ? s : g.auto(s)?.[1](s) || s));
    else setState((s) => g.act(s, at(from), type, payload));
  });
  const { rules } = state, at = (p: number) => sits[p] ?? chair(p, rules.seats), mine = at(seat), over = g.winners(state);
  const person = (i: number) => here.find((p) => at(p) === i) ?? -1, human = (i: number) => person(i) >= 0;
  const friends = g.partners(rules), together = friends && here.every((p) => at(p) % 2 === mine % 2);
  if (linked) sat.current = { host, at: mine, abroad };
  const door = useDoor({ game: g.spin && g.id, sheet, setSheet, linked, abroad, host, seat, here, names, free: over || (sheet && sheet !== 'tables') ? '' : `${human(2) ? '' : 'p'}${human(1) && human(3) ? '' : 'o'}` });

  // The hourglass: it turns with every turn, and every move that changes the hand leaves at least ten seconds. Each device lets its own sand run, the host's counts
  const glass = useRef({ who: -1, cards: 0, end: 0, ms: 0, k: 0, on: false, spent: false }), gl = glass.current;
  const turn = over ? -1 : g.waiting(state)[0] ?? -1, asleep = off.includes(person(turn)), watched = Boolean(g.time && linked && abroad && human(turn) && !asleep);
  const timed = watched && here.some((p) => p !== person(turn) && !calm[p]), cards = state.hands[turn]?.length ?? 0;
  const fill = (s: number, wait = 0) => Object.assign(gl, { ms: s * 1000, end: Date.now() + (wait + s) * 1000, k: gl.k + 1 });
  if (gl.who !== turn) Object.assign(gl, { who: turn, on: false, spent: false });
  // The computer finishes the turn of somebody who fell asleep in the middle of it
  if (gl.on && asleep) gl.spent = true;
  if (timed && !gl.spent) {
    const [s, wait] = g.time!(state), full = Math.min(30, Math.max(10, s));
    if (!gl.on) fill(full, wait);
    else if (cards !== gl.cards) {
      const least = cards > gl.cards + 5 ? full : 10;
      if (gl.end - Date.now() < least * 1000) fill(least);
    }
  }
  Object.assign(gl, { on: timed, cards });

  // The host's phone keeps the time and plays for whoever is not a person
  useEffect(() => {
    if (!host || over || (sheet && !linked)) return;
    // A stranger may just walk away: the computer plays for him until he touches his screen again
    const auto = g.auto(state), slow = abroad ? g.waiting(state)[0] : undefined, who = g.waiting(state).find((i) => !human(i)) ?? slow, wait = who === slow && human(who!) && !asleep && !gl.spent;
    if (auto ? auto[0] === Infinity : who === undefined || (wait && g.time && !timed)) return;
    let t = window.setTimeout(() => {
      if (auto) return setState(auto[1]);
      if (wait) return (gl.spent = true), btManager.rest(person(who!), true);
      // Your own partner is never the weakest player at the table
      const mate = friends && human((who! + 2) % 4);
      const next = g.think(state, who!, Math.max(rules.level, mate ? g.mate ?? 1 : 0));
      if (!g.pause) return setState(next);
      t = window.setTimeout(() => setState(next), g.pause(state, next));
    }, auto ? auto[0] : !wait ? 600 : g.time ? gl.end - Date.now() + 1200 : 60_000);
    return () => window.clearTimeout(t);
  }, [state, host, linked, sheet, here, abroad]);
  const dozing = linked && off.includes(seat);
  useEffect(() => {
    if (!dozing) return;
    const back = () => ask('HERE');
    window.addEventListener('pointerdown', back);
    return () => window.removeEventListener('pointerdown', back);
  }, [dozing]);
  useEffect(() => {
    if (!linked) saveGameState(g.id, state);
  }, [state, linked]);
  useEffect(() => {
    if (linked) setSheet(null);
  }, [linked]);

  // A new deal starts as one pack in the middle and flies to the four players
  const held = state.hands.reduce((n, h) => n + h.length, 0), deal = useRef(''), full = g.dealt ? g.dealt(state) : held === 52;
  if (full) deal.current = state.hands[0].join();
  const [spread, setSpread] = useState('');
  useEffect(() => {
    const t = window.setTimeout(() => {
      setSpread(deal.current);
      // Who deals in a way of its own makes the sounds for it too
      if (full && !g.dealt) for (let i = 0; i < 6; i++) window.setTimeout(() => soundFx.playCardFlip(), i * 90);
    }, 380);
    return () => window.clearTimeout(t);
  }, [deal.current]);
  const old = useRef(held);
  useEffect(() => {
    if (held < old.current) soundFx.playCardPlace();
    old.current = held;
  }, [held]);
  // Cards that were won leave towards their winner
  const gone = useRef<{ trick: number[]; to: Record<number, number> }>({ trick: [], to: {} });
  if (full) gone.current.to = {};
  if (gone.current.trick.length === 4 && !state.trick.length) gone.current.trick.forEach((c) => (gone.current.to[c] = state.lead));
  gone.current.trick = state.trick;

  const won = Boolean(over?.includes(mine) || (friends && over?.includes((mine + 2) % 4)));
  useResult(over, () => recordMatch(g.id, linked && !together ? 'p2p' : 'cpu', (['easy', 'medium', 'hard'] as MatchLevel[])[rules.level], won));
  const start = (r: Rules, again: boolean) => {
    if (!sandbox.play) localStorage.setItem(key(g.id), JSON.stringify(r));
    setSheet(null);
    ask(again ? 'NEW' : 'RULES', r);
  };
  return { g, state, ask, linked, abroad, host, door, person, mine, human, called: (i: number) => names[person(i)], dozing, asleep: (i: number) => off.includes(person(i)), glass: watched && !gl.spent ? { k: timed ? gl.k : -1, end: gl.end, ms: gl.ms, rest: !timed } : null, over, won, sheet, setSheet, start, dealt: spread === deal.current, gone: gone.current.to, partners: friends };
}
export type Four<S extends Table> = ReturnType<typeof useFour<S>>;

const BOTS = [['إنت', 'أبو خليل', 'أبو عرب', 'أبو العبد'], ['You', 'Abu Khalil', 'Abu Arab', 'Abu Abed']];
/** Everyone sees themselves at the bottom; the next player sits at the right. */
export const placeOf = (i: number, mine: number) => (i - mine + 4) % 4;
export const nameOf = (f: Four<any>, i: number, ar: boolean) => (f.human(i) && i !== f.mine ? f.called(i) || (ar ? (f.abroad ? 'لاعب' : 'صاحبك') : f.abroad ? 'Player' : 'Friend') : BOTS[ar ? 0 : 1][placeOf(i, f.mine)]);
const SPOTS: React.CSSProperties[] = [
  { left: 'max(6px, calc(50% - var(--u) * 5.7))', bottom: 'calc(var(--u) * 2.2 + 10px)' },
  { right: 4, top: '22%' },
  { left: '50%', top: 4, translate: '-50% 0' },
  { left: 4, top: '22%' },
];
export const TEAM = ['#38bdf8', '#fb7185'], ALONE = ['#38bdf8', '#fbbf24', '#34d399', '#fb7185'];

/** Lays everything the four games have in common: hands, the trick, and the cards that are gone. */
export function layFour(f: Four<any>, w: number, h: number, o: { can: number[]; by?: number; open?: number[]; lift?: number[] }): Laid[] {
  const { state, mine, dealt } = f, s = state as Table, out: Laid[] = [], seen = new Set<number>();
  const add = (c: number, up: boolean, at: Omit<Laid, 'card'>) => {
    seen.add(c);
    out.push(dealt ? { card: face(c, up), ...at } : { card: face(c, false), x: w / 2 - 0.5 + (seen.size % 13) * 0.004, y: h * 0.36 - seen.size * 0.004, z: seen.size });
  };
  s.hands.forEach((hand, i) => {
    const at = placeOf(i, mine), n = hand.length, wait = held(s) === 52;
    if (at === 0) {
      const one = Math.min(0.78, (w - 1) / Math.max(1, n - 1)), two = one < 0.56, cut = two ? Math.ceil(n / 2) : n;
      hand.forEach((c, k) => {
        const top = two && k < cut, row = two ? (top ? cut : n - cut) : n, j = k - (top || !two ? 0 : cut), step = Math.min(0.78, (w - 1) / Math.max(1, row - 1)), mid = j - (row - 1) / 2;
        const may = o.can.includes(c), up = may || o.lift?.includes(c);
        add(c, true, { x: w / 2 - 0.5 + mid * step, y: h - 1.36 - (top ? 0.74 : 0) + mid * mid * 0.008 - (up ? 0.1 : 0), z: 60 + k, tilt: mid * 0.9, delay: wait ? k * 45 : 0, can: may, dim: o.can.length > 0 && !may, glow: o.lift?.includes(c) });
      });
    } else hand.forEach((c, k) => {
      const mid = k - (n - 1) / 2, side = at === 2 ? 0.24 : Math.min(0.2, (h * 0.42) / 13), shown = Boolean(o.open?.includes(c));
      add(c, shown, at === 2
        ? { x: w / 2 - 0.5 + mid * side, y: -0.86 + (shown ? 0.4 : 0), z: 20 + k, tilt: -mid, delay: wait ? 120 + k * 45 : 0 }
        : { x: at === 1 ? w - 0.34 - (shown ? 0.4 : 0) : -0.66 + (shown ? 0.4 : 0), y: h * 0.25 + mid * side, z: 20 + k, tilt: shown ? 0 : at === 1 ? -90 : 90, delay: wait ? 60 * at + k * 45 : 0 });
    });
  });
  const cx = w / 2 - 0.5, cy = Math.max(0.75, (h - 1.65) / 2 - 0.68);
  s.trick.forEach((c, k) => {
    const at = placeOf((s.lead + k) % 4, mine);
    add(c, true, { x: cx + [0, 0.74, 0, -0.74][at], y: cy + [0.6, 0.05, -0.55, -0.05][at], z: 200 + k, tilt: [2, 8, -3, -7][at] + (c % 5) - 2, glow: o.by !== undefined && o.by >= 0 && (s.lead + k) % 4 === o.by });
  });
  for (const id in f.gone) {
    const at = placeOf(f.gone[id], mine), c = Number(id);
    if (!seen.has(c)) add(c, false, { x: cx + [0, w * 0.8, 0, -w * 0.8][at], y: [h + 0.6, h * 0.3, -2.4, h * 0.3][at], z: 210, tilt: c % 9, slow: 520 });
  }
  return out;
}
const held = (s: Table) => s.hands.reduce((n, h) => n + h.length, 0);

/** Whose turn it is, as an hourglass without numbers. It lies down when the others let this player take their time. A tap opens the choice. */
export const Glass: React.FC<{ f: Four<any>; ar: boolean; style: React.CSSProperties }> = ({ f, ar, style }) => f.glass && <Sand key={f.glass.k} f={f} ar={ar} style={style} {...f.glass} />;
const Sand: React.FC<{ f: Four<any>; ar: boolean; style: React.CSSProperties; end: number; ms: number; rest: boolean }> = ({ f, ar, style, end, ms, rest }) => {
  const [late] = useState(() => end - ms - Date.now()), me = f.g.waiting(f.state)[0] === f.mine;
  // Four soft notes before my sand is through
  useEffect(() => {
    if (rest || !me) return;
    const t = [784, 880, 988, 1175].map((n, i) => window.setTimeout(() => soundFx.tune([n, n * 1.5], 0.07, 'marimba', 0.16), end - Date.now() - 4000 + i * 1000));
    return () => t.forEach((x) => window.clearTimeout(x));
  }, []);
  return (
    <button type="button" data-glass={rest ? 'rest' : Math.round(ms / 1000)} aria-label={ar ? 'وقت الدور' : 'Time for this turn'} onClick={() => f.setSheet('tables')} className={`glass ${rest ? 'rest' : ''}`} style={{ ...style, '--ms': `${ms}ms`, '--late': `${late}ms` } as React.CSSProperties}>
      <svg viewBox="0 0 20 30"><path className="bulb" d="M4 3C4 10 9 12 9 15S4 20 4 27H16C16 20 11 18 11 15S16 10 16 3Z" /><path className="top" d="M4.6 5H15.4Q15 10.5 10 15Q5 10.5 4.6 5Z" /><path className="low" d="M4.6 26.5H15.4Q13.500 21 10 19.500Q6.500 21 4.6 26.5Z" /><path className="run" d="M10 15V26" /><path className="wood" d="M2.500 2.500H17.500M2.500 27.500H17.500" /></svg>
    </button>
  );
};

/** The table itself: bar on top, four people around, cards in between, and the window with the rules. */
export function FourTable<S extends Table>({ f, ar, lay, chip, bar, turn, onCard, need = [5.75, 5.7], spots = SPOTS, onTap, children }: {
  f: Four<S>;
  ar: boolean;
  lay: (w: number, h: number) => Laid[];
  /** The line under a name, and what else is worth seeing about that player */
  chip: (i: number) => React.ReactNode;
  bar: React.ReactNode;
  turn: number[];
  onCard?: (c: number) => boolean | void;
  need?: [number, number];
  /** Where the names are, and what a tap on any card does, when it is not the usual table */
  spots?: React.CSSProperties[];
  onTap?: (id: string) => boolean | void;
  children?: React.ReactNode;
}) {
  const { mine, state } = f;
  return (
    <div className="pp-fill pp-cards pp-fan flex flex-col gap-1.5 p-1.5" dir={ar ? 'rtl' : 'ltr'}>
      <div className="flex flex-wrap items-center gap-1.5">
        {(!f.abroad || f.host) && <button type="button" data-new onClick={() => f.setSheet('new')} className="arcade-btn-primary flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold"><PlayIcon className="w-3.5 h-3.5" />{ar ? 'جديدة' : 'New'}</button>}
        {(!f.abroad || f.host) && <button type="button" data-rules onClick={() => f.setSheet('rules')} className="arcade-btn flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold"><SlidersHorizontal className="w-3.5 h-3.5" />{ar ? 'الشروط' : 'Rules'}</button>}
        {f.g.spin && (!f.linked || f.abroad) && (f.host || !f.linked
          ? <button type="button" data-tables onClick={() => f.setSheet('tables')} aria-label={ar ? 'العب مع ناس' : 'Play with people'} className="arcade-btn px-2 py-1 rounded-lg">🌍</button>
          : <button type="button" data-leave onClick={() => btManager.disconnect()} className="arcade-btn px-2.5 py-1.5 rounded-lg text-xs font-bold">🚪 {ar ? 'اطلع' : 'Leave'}</button>)}
        <DeckPicker ar={ar} />
        {bar}
      </div>
      <CardTable need={need} lay={lay} onTap={onTap || ((id) => (state.hands[mine].includes(cardNo(id)) ? onCard?.(cardNo(id)) : undefined))}>
        {[0, 1, 2, 3].map((i) => {
          const at = placeOf(i, mine), on = turn.includes(i), c = f.partners ? TEAM[(i - mine + 4) % 2] : ALONE[at];
          return (
            <div key={i} data-seat={at} className="absolute z-[500] pointer-events-none rounded-xl px-2 py-0.5 text-center text-[11px] sm:text-sm font-bold text-white leading-tight whitespace-nowrap transition-shadow" style={{ ...spots[at], background: '#10141fd9', border: `1.5px solid ${c}`, boxShadow: on ? `0 0 0 2px ${c}, 0 0 16px ${c}` : undefined }}>
              <div style={{ color: c }}>
                {f.linked && i !== mine && (!f.human(i) ? '🤖 ' : f.asleep(i) ? '💤 ' : '👤 ')}
                {f.abroad && f.human(i) && i !== mine ? <button type="button" data-who={at} onClick={() => f.setSheet(f.person(i))} className="pointer-events-auto underline decoration-dotted underline-offset-2">{nameOf(f, i, ar)}</button> : nameOf(f, i, ar)}
              </div>
              {chip(i)}
              {at > 0 && f.g.waiting(state)[0] === i && <Glass f={f} ar={ar} style={{ top: -3, [at === 1 ? 'right' : 'left']: 'calc(100% + 5px)' }} />}
            </div>
          );
        })}
        {children}
        {f.dozing && !f.door.news && <b data-doze role="status" dir="auto" className="drew" style={{ zIndex: 1095, insetInline: 0, top: 'calc(var(--pad) + var(--u) * 1.05)', borderColor: 'var(--arcade-warn)' }}>{ar ? '💤 خلص الرمل والكمبيوتر عم يلعب عنك. المس الشاشة لترجع' : '💤 The sand is through, the computer plays for you. Touch the screen to come back'}</b>}
        {f.door.news && <b data-news role="status" dir="auto" className="drew" style={{ zIndex: 1095, insetInline: 0, top: 'calc(var(--pad) + var(--u) * 1.05)', borderColor: 'var(--arcade-primary)' }}>{f.door.news(ar)}</b>}
      </CardTable>
      {(f.sheet === 'new' || f.sheet === 'rules') && <RuleSheet f={f} ar={ar} />}
      {f.sheet === 'tables' && <Tables ar={ar} game={f.g.id} linked={f.linked} door={f.door} close={() => f.setSheet(null)} />}
      {typeof f.sheet === 'number' && f.linked && <Who ar={ar} place={f.sheet} host={f.host} name={nameOf(f, [0, 1, 2, 3].find((i) => f.person(i) === f.sheet) ?? 0, ar)} close={() => f.setSheet(null)} />}
    </div>
  );
}

/** A question or a result in the middle of the table; it leaves your own cards free. */
export const Middle: React.FC<{ title?: React.ReactNode; children: React.ReactNode }> = ({ title, children }) => (
  <div className="absolute inset-x-0 top-0 z-[1100] flex items-end sm:items-center justify-center p-2 pointer-events-none" style={{ bottom: 'calc(var(--u) * 2.1)' }}>
    <div className="arcade-mother-board pointer-events-auto rounded-2xl p-3 w-full max-w-[21rem] text-center space-y-2 shadow-2xl">
      {title && <div className="font-extrabold text-sm sm:text-base">{title}</div>}
      {children}
    </div>
  </div>
);

/** What everybody won or lost in this hand. */
/** Between two deals is the moment for a new version: whoever plays for hours never goes back to the lobby */
export const goOn = (f: Four<any>) => (f.ask('NEXT'), void (!f.linked && setTimeout(applyUpdate, 300)));
export function Board<S extends Table>({ f, ar, rows, note, onNext }: { f: Four<S>; ar: boolean; rows: [name: string, hand: number, all: number, color: string][]; note?: React.ReactNode; onNext?: () => void }) {
  return (
    <Middle title={note}>
      {rows.length > 0 && <div data-sum className="text-sm space-y-1 font-num">
        {rows.map(([name, hand, all, color]) => (
          <div key={name} className="grid grid-cols-3 items-center rounded-lg px-2 py-1 font-bold" style={{ background: `${color}22` }}>
            <span className="text-start" style={{ color }}>{name}</span>
            <span dir="ltr" style={{ color: hand < 0 ? 'var(--arcade-danger)' : undefined }}>{hand > 0 ? `+${hand}` : hand}</span>
            <span dir="ltr" className="text-lg font-extrabold leading-none">{all}</span>
          </div>
        ))}
      </div>}
      <button type="button" data-next onClick={() => (onNext ? onNext() : goOn(f))} className="arcade-btn-primary w-full py-2 rounded-xl font-extrabold">{ar ? 'كمّل' : 'Go on'}</button>
    </Middle>
  );
}

const RuleSheet = <S extends Table>({ f, ar }: { f: Four<S>; ar: boolean }) => {
  const [r, setR] = useState<Rules>({ ...f.g.base, ...f.state.rules }), now: Rules = { ...f.g.base, ...f.state.rules }, fresh = f.sheet === 'new' || f.g.all.some(({ key: k }) => k !== 'level' && k !== 'pace' && r[k] !== now[k]);
  return (
    <div className="fixed inset-0 z-[45] flex items-center justify-center bg-black/70 p-3" dir={ar ? 'rtl' : 'ltr'} onClick={() => f.setSheet(null)}>
      <div data-sheet className="arcade-mother-board rounded-3xl p-4 w-full max-w-md max-h-full flex flex-col gap-3" role="dialog" onClick={(e) => e.stopPropagation()}>
        <h3 className="text-xl font-extrabold text-center">{ar ? 'شو الشروط؟' : 'House rules'}</h3>
        <div className="overflow-y-auto space-y-2.5 min-h-0 pe-1">
          {f.g.all.filter((x) => (!x.when || x.when(r)) && (x.key !== 'seats' || f.linked)).map((x) => (
            <div key={x.key} className="flex flex-wrap items-center justify-between gap-1.5">
              <span className="text-sm font-bold">{ar ? x.ar : x.en}</span>
              <div className="flex gap-1">
                {x.pick.map(([v, a, e]) => (
                  <button key={v} type="button" data-rule={`${x.key}=${v}`} aria-pressed={r[x.key] === v} onClick={() => { soundFx.playBeep(520, 0.04, 'triangle'); setR({ ...r, [x.key]: v }); }} className={`${r[x.key] === v ? 'arcade-btn-primary' : 'arcade-btn'} px-3 py-1.5 rounded-lg text-xs font-extrabold`}>{ar ? a : e}</button>
                ))}
              </div>
            </div>
          ))}
        </div>
        <button type="button" data-ok onClick={() => f.start(r, fresh)} className="arcade-btn-primary w-full py-3 rounded-2xl font-extrabold shrink-0">{!fresh ? (ar ? 'كمّل اللعبة' : 'Back to the game') : f.sheet === 'new' ? (ar ? 'يلا نلعب' : 'Play') : ar ? 'لعبة جديدة بهالشروط' : 'New game with these rules'}</button>
      </div>
    </div>
  );
};
