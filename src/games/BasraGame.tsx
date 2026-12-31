import React, { useEffect, useRef, useState } from 'react';
import { Play } from 'lucide-react';
import type { Language } from '../types/arcade';
import { soundFx } from '../utils/audio';
import { loadGameState, recordMatch, saveGameState } from '../utils/storage';
import { useResult } from '../hooks/useResult';
import { useTable } from '../hooks/useTable';
import { CardTable, type Laid } from '../components/CardTable';
import { DeckPicker } from '../components/DeckPicker';
import { Defeat } from '../components/Defeat';
import { VictoryOverlay } from '../components/VictoryOverlay';
import { catches, GOAL, newRound, playCard, settle, think, type Basra, type Count, type Level, type Seat } from './basra';

type Saved = Basra & { level?: Level };
const LEVELS: [Level, string, string][] = [['easy', 'سهل', 'Easy'], ['medium', 'وسط', 'Medium'], ['hard', 'صعب', 'Hard']];
const lean = (id: string) => ((id.charCodeAt(0) * 7 + Number(id.slice(1)) * 13) % 9) - 4;

export const BasraGame: React.FC<{ lang: Language }> = ({ lang }) => {
  const ar = lang === 'ar';
  const saved = () => {
    const s = loadGameState<Saved>('basra');
    return s?.hands && s.winner === null ? s : null;
  };
  const [level, setLevel] = useState<Level>(() => saved()?.level || 'easy');
  const [state, setState] = useState<Basra>(() => saved() || newRound());
  const { linked, host, seat: at, ask } = useTable<Basra>('basra', state, setState, newRound, () => saved() || newRound(), (type, payload, from) => {
    if (type === 'PLAY') setState((s) => (s.turn === from ? playCard(s, payload) : s));
    else if (type === 'NEXT') setState((s) => (s.sum && s.winner === null ? newRound(s.scores, s.round + 1, (1 - s.starter) as Seat) : s));
    else if (type === 'NEW') setState(newRound());
  });
  const seat = at as Seat, other = (1 - seat) as Seat, mine = state.turn === seat && !state.play && !state.sum;

  useEffect(() => {
    if (!linked) saveGameState('basra', { ...state, level });
  }, [state, level, linked]);

  // The host's phone keeps the time: show the card, take the catch, let the computer think
  useEffect(() => {
    if (!host || state.winner !== null) return;
    let wait = 0, then: (s: Basra) => Basra = settle;
    if (state.play) wait = state.play.basra ? 1700 : state.play.took.length ? 1050 : 520;
    else if (state.sum) [wait, then] = [9000, (s) => newRound(s.scores, s.round + 1, (1 - s.starter) as Seat)];
    else if (!linked && state.turn === 1) [wait, then] = [750, (s) => playCard(s, think(s, level))];
    if (!wait) return;
    const t = window.setTimeout(() => setState(then), wait);
    return () => window.clearTimeout(t);
  }, [state, host, linked, level]);

  // Sounds follow what is seen, on both phones
  const now = state.play;
  useEffect(() => {
    if (!now) return;
    soundFx.playCardPlace();
    if (now.basra) soundFx.tune([523, 659, 784, 1047, 1319], 0.09, 'bell', 0.2);
    else if (now.took.length) soundFx.tune([523, 784], 0.08, 'marimba', 0.16);
  }, [now?.id]);
  useEffect(() => {
    for (let i = 0; i < 4; i++) window.setTimeout(() => soundFx.playCardFlip(), i * 110);
  }, [state.deck.length]);
  useResult(state.winner !== null, () => recordMatch('basra', linked ? 'p2p' : 'cpu', level, state.winner === seat));

  // Cards that were just dealt leave the pack one after another
  const dealt = useRef({ deck: 52, until: 0 });
  if (dealt.current.deck !== state.deck.length) dealt.current = { deck: state.deck.length, until: Date.now() + 1100 };
  const fresh = Date.now() < dealt.current.until;

  const lay = (w: number, h: number): Laid[] => {
    const out: Laid[] = [], hand = (w - 1.2) / 2;
    state.deck.forEach((card, i) => out.push({ card: { ...card, faceUp: false }, x: i * 0.003, y: h / 2 - 0.68 - i * 0.004, z: i }));
    for (const p of [other, seat]) {
      const own = p === seat, cards = state.hands[p];
      cards.forEach((card, i) => {
        const at = i - (cards.length - 1) / 2;
        out.push({ card: { ...card, faceUp: own }, x: hand + at * 1.07 - 0.5 + (own ? 0 : at * -0.35), y: own ? h - 1.36 + at * at * 0.025 : -0.62 - at * at * 0.02, z: 60 + i, tilt: at * (own ? 3 : -4), delay: fresh ? i * 110 + (own ? 55 : 0) : 0, can: own && mine, glow: own && mine && level === 'easy' && !linked && catches(card, state.table).length > 0 });
      });
      state.taken[p].forEach((card, i) => out.push({ card: { ...card, faceUp: false }, x: w - 1, y: (own ? h - 1.36 : -0.62) - i * 0.006 * (own ? 1 : -1), z: 100 + i, tilt: lean(card.id) * 1.4 }));
    }
    const left = 1.2, wide = w - left, top = 0.95, room = h - 1.5 - top, n = state.table.length;
    const cols = Math.max(2, Math.min(n || 1, Math.floor((wide + 0.12) / 1.14))), rows = Math.ceil(n / cols), step = Math.min(1.5, (room - 1.36) / Math.max(1, rows - 1));
    state.table.forEach((card, i) => {
      const r = Math.floor(i / cols), inRow = r === rows - 1 ? n - r * cols : cols;
      const lit = now?.id === card.id || Boolean(now?.took.includes(card.id));
      out.push({ card, x: left + wide / 2 + ((i % cols) - (inRow - 1) / 2) * 1.14 - 0.5, y: top + (room - 1.36 - (rows - 1) * step) / 2 + r * step, z: 200 + i, tilt: lean(card.id), delay: fresh && !now ? 450 + i * 60 : 0, glow: Boolean(now?.took.length) && lit });
    });
    return out;
  };

  const me = ar ? 'إنت' : 'You', him = linked ? (ar ? 'صاحبك' : 'Friend') : ar ? 'الكمبيوتر' : 'Computer';
  const side = (name: string, p: Seat, color: string) => (
    <div className="flex-1 flex items-center gap-2 rounded-xl px-3 py-1.5 text-sm font-bold" style={{ background: `${color}${state.turn === p && !state.sum ? '55' : '22'}`, border: `1.5px solid ${state.turn === p && !state.sum ? color : 'transparent'}` }}>
      <span className="truncate">{name}</span>
      {state.basras[p] > 0 && <span className="text-xs text-amber-300">★{state.basras[p]}</span>}
      <span className="ms-auto font-num text-lg leading-none" data-side={p}>{state.scores[p]}</span>
    </div>
  );
  const lines: [string, keyof Count][] = [[ar ? 'أكتر ورق' : 'Most cards', 'most'], ['10♦', 'ten'], ['2♣', 'two'], [ar ? 'أص' : 'Aces', 'aces'], [ar ? 'شب' : 'Jacks', 'jacks'], [ar ? 'باصرة' : 'Basra', 'basras']];
  return (
    <div className="pp-fill pp-cards flex flex-col gap-2 p-1.5" dir={ar ? 'rtl' : 'ltr'}>
      <div className="flex items-center gap-1.5">
        <button type="button" onClick={() => ask('NEW')} className="arcade-btn-primary flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold"><Play className="w-3.5 h-3.5" />{ar ? 'جديدة' : 'New'}</button>
        {!linked && LEVELS.map(([id, a, e]) => (
          <button key={id} type="button" onClick={() => setLevel(id)} className={`${level === id ? 'arcade-btn-primary' : 'arcade-btn'} px-2.5 py-1.5 rounded-lg text-xs font-bold`}>{ar ? a : e}</button>
        ))}
        <DeckPicker ar={ar} />
        <span className="ms-auto text-xs opacity-70 font-num">{ar ? `للـ ${GOAL}` : `to ${GOAL}`}</span>
      </div>
      <div className="flex gap-2">{side(me, seat, '#38bdf8')}{side(him, other, '#fb7185')}</div>
      <CardTable need={[5.75, 5.5]} lay={lay} onTap={(id) => (state.hands[seat].some((c) => c.id === id) ? (mine ? ask('PLAY', id) : false) : undefined)}>
        {now?.basra && <div key={now.id} className="pp-stage z-[1200]" style={{ top: '36%' }}><b>{ar ? 'باصرة!' : 'Basra!'}</b><span>+10</span></div>}
        {state.sum && state.winner === null && (
          <div className="absolute inset-0 z-[1100] flex items-center justify-center p-3" dir={ar ? 'rtl' : 'ltr'}>
            <div className="arcade-mother-board rounded-2xl p-4 w-full max-w-xs text-sm space-y-1.5" data-sum>
              <div className="grid grid-cols-3 text-center font-extrabold"><span /><span>{me}</span><span>{him}</span></div>
              {lines.map(([name, k]) => (
                <div key={k} className="grid grid-cols-3 text-center font-num"><span className="text-start opacity-75">{name}</span><span>{state.sum![seat][k] || '–'}</span><span>{state.sum![other][k] || '–'}</span></div>
              ))}
              <div className="grid grid-cols-3 text-center font-num font-extrabold text-lg border-t pt-1.5" style={{ borderColor: 'var(--arcade-border)' }}><span className="text-start text-sm">{ar ? 'المجموع' : 'Total'}</span><span>{state.scores[seat]}</span><span>{state.scores[other]}</span></div>
              <button type="button" data-next onClick={() => ask('NEXT')} className="arcade-btn-primary w-full py-2.5 rounded-xl font-extrabold">{ar ? 'كمّل' : 'Go on'}</button>
            </div>
          </div>
        )}
      </CardTable>
      {state.winner === seat && <VictoryOverlay gameId="basra" headline={ar ? 'فزت بالباصرة!' : 'You win!'} score={state.scores[seat]} subline={`${state.scores[seat]} : ${state.scores[other]}`} onReplay={() => ask('NEW')} replayLabel={ar ? 'لعبة جديدة' : 'New game'} />}
      {state.winner === other && <Defeat gameId="basra" headline={ar ? `${him} فاز هالمرة` : `${him} wins this time`} subline={`${state.scores[seat]} : ${state.scores[other]}`} onReplay={() => ask('NEW')} />}
    </div>
  );
};
