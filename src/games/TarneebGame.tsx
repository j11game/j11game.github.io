import React, { useEffect } from 'react';
import type { Language } from '../types/arcade';
import { soundFx } from '../utils/audio';
import { Board, FourTable, layFour, Middle, nameOf, TEAM, useFour, type FourGame } from '../components/Four';
import { Defeat } from '../components/Defeat';
import { VictoryOverlay } from '../components/VictoryOverlay';
import { bidsFor, cardsFor, isPairs, nameSuit, newTarneeb, nextHand, play, sayBid, settle, TARNEEB_BASE, TARNEEB_RULES, think, trickTo, worth, type Tarneeb } from './tarneeb';
import { SIGN } from './tricks';

const GAME: FourGame<Tarneeb> = {
  id: 'tarneeb', all: TARNEEB_RULES, base: TARNEEB_BASE,
  fresh: (r) => newTarneeb(r),
  waiting: (s) => (s.turn >= 0 && s.phase !== 'sum' && s.trick.length < 4 ? [s.turn] : []),
  auto: (s) => (s.trick.length === 4 ? [1000, settle] : s.phase === 'sum' ? [Infinity, nextHand] : null),
  think,
  act: (s, seat, type, p) => (type === 'BID' ? sayBid(s, seat, p) : type === 'SUIT' ? nameSuit(s, seat, p) : type === 'PLAY' ? play(s, seat, p) : s),
  winners: (s) => (s.winner === null ? null : [s.winner, s.winner + 2]),
  partners: () => true,
};
const RED = [false, true, false, true];
const Sign: React.FC<{ t: number; ar: boolean; big?: boolean }> = ({ t, ar, big }) => (t < 0 ? <span className="text-xs">{ar ? 'بلا' : 'None'}</span> : <span className={big ? 'text-3xl leading-none' : ''} style={{ color: RED[t] ? '#f43f5e' : 'var(--arcade-text)' }}>{SIGN[t]}</span>);

export const TarneebGame: React.FC<{ lang: Language }> = ({ lang }) => {
  const ar = lang === 'ar', f = useFour(GAME), { state: s, mine, ask } = f, two = isPairs(s);
  const can = cardsFor(s, mine), bids = f.dealt ? bidsFor(s, mine) : [], by = trickTo(s), us = mine % 2;
  const taken = s.took[us] + s.took[us + 2];
  useEffect(() => {
    if (taken) soundFx.tune([587, 784], 0.07, 'marimba', 0.14);
  }, [taken]);
  useEffect(() => {
    if (s.phase === 'play' && s.trump !== null && two) soundFx.tune([392, 523, 659], 0.09, 'pluck', 0.18);
  }, [s.phase === 'play', s.trump]);

  const said = (n: number) => (n < 0 ? '…' : n === 0 ? (ar ? 'باص' : 'Pass') : String(n));
  const chip = (i: number) => (
    <div className="font-num flex items-center justify-center gap-1">
      {s.phase === 'bid' ? <span className={s.bids[i] > 0 ? 'text-amber-300 text-base' : 'opacity-75'}>{said(s.bids[i])}</span>
        : <span>{s.took[i]}{(!two || i === s.bidder) && <span className="text-amber-300"> / {s.bids[i]}</span>}</span>}
      {!two && <span className="opacity-60 text-[10px]" dir="ltr">({s.scores[i]})</span>}
    </div>
  );
  const teams = ar ? ['نحنا', 'هنّن'] : ['Us', 'Them'], sum = (t: number) => (two ? s.scores[t] : s.scores[t] + s.scores[t + 2]);
  const bar = (
    <div className="ms-auto flex items-center gap-1.5 text-sm font-extrabold font-num">
      {s.trump !== null && s.phase !== 'bid' && <span data-trump className="rounded-lg px-2 py-0.5 arcade-panel flex items-center gap-1 text-lg leading-none"><Sign t={s.trump} ar={ar} />{two && <span className="text-sm">{s.bids[s.bidder]}</span>}</span>}
      {[us, 1 - us].map((t, i) => (
        <span key={t} className="rounded-lg px-2 py-1 text-xs" style={{ background: `${TEAM[i]}33`, border: `1.5px solid ${TEAM[i]}` }}>{teams[i]} <b className="text-base leading-none" data-team={i} dir="ltr">{sum(t)}</b></span>
      ))}
      <span className="text-xs opacity-70">{ar ? `للـ ${s.rules.goal}` : `to ${s.rules.goal}`}</span>
    </div>
  );
  const rows: [string, number, number, string][] = two
    ? [us, 1 - us].map((t, i) => [teams[i], s.gain[t], s.scores[t], TEAM[i]])
    : [0, 1, 2, 3].map((k) => (k + mine) % 4).map((i, k) => [nameOf(f, i, ar), s.gain[i], s.scores[i], TEAM[k % 2]]);
  const made = two && s.phase === 'sum' && s.gain[s.bidder % 2] > 0;
  const end = `${teams[0]} ${sum(us)} : ${sum(1 - us)} ${teams[1]}`, top = Math.max(0, ...s.bids);
  return (
    <>
      <FourTable f={f} ar={ar} lay={(w, h) => layFour(f, w, h, { can, by })} chip={chip} bar={bar} turn={s.turn >= 0 ? [s.turn] : by >= 0 ? [by] : []} onCard={(c) => (can.includes(c) ? ask('PLAY', c) : false)}>
        {bids.length > 0 && (
          <Middle title={two ? (ar ? (top ? `الطلب ${top}. بتزيد؟` : 'كم أكلة بتطلب؟') : top ? `The bid is ${top}. More?` : 'How many tricks?') : ar ? 'الطرنيب كبة ♥. كم أكلة بتاخد إنت؟' : 'Hearts ♥ are trumps. How many tricks will you take?'}>
            <div className="flex flex-wrap justify-center gap-1.5">
              {bids.filter(Boolean).slice(0, two ? 7 : 8).map((n) => (
                <button key={n} type="button" data-bid={n} onClick={() => ask('BID', n)} className="arcade-btn w-11 h-11 rounded-xl font-num font-extrabold text-lg relative">{n}{!two && worth(n) > n && <sup className="text-[9px] text-amber-400 absolute top-1 end-1">×2</sup>}</button>
              ))}
              {bids.includes(0) && <button type="button" data-bid={0} onClick={() => ask('BID', 0)} className="arcade-btn-primary px-5 h-11 rounded-xl font-extrabold">{ar ? 'باص' : 'Pass'}</button>}
            </div>
          </Middle>
        )}
        {s.phase === 'suit' && s.turn === mine && (
          <Middle title={ar ? `أخدتها بـ ${s.bids[mine]}! شو الطرنيب؟` : `Yours for ${s.bids[mine]}! Which suit is trump?`}>
            <div className="flex justify-center gap-2">
              {[0, 1, 2, 3].map((t) => <button key={t} type="button" data-suit={t} onClick={() => ask('SUIT', t)} className="arcade-btn w-14 h-14 rounded-2xl font-extrabold"><Sign t={t} ar={ar} big /></button>)}
              {s.rules.none > 0 && <button type="button" data-suit={-1} onClick={() => ask('SUIT', -1)} className="arcade-btn px-3 h-14 rounded-2xl font-extrabold text-sm">{ar ? 'بلا' : 'None'}</button>}
            </div>
          </Middle>
        )}
        {s.phase === 'sum' && s.winner === null && (
          <Board f={f} ar={ar} rows={rows} note={!two ? (ar ? 'خلصت الجولة' : 'End of the hand') : ar ? `${nameOf(f, s.bidder, ar)} طلب ${s.bids[s.bidder]}: ${made ? 'طلعت معه!' : 'انكسر!'}` : `${nameOf(f, s.bidder, ar)} bid ${s.bids[s.bidder]}: ${made ? 'made it!' : 'broken!'}`} />
        )}
      </FourTable>
      {f.over && f.won && <VictoryOverlay gameId="tarneeb" headline={ar ? 'فزتوا بالطرنيب!' : 'Your team wins!'} score={sum(us)} subline={end} onReplay={() => ask('NEW')} replayLabel={ar ? 'لعبة جديدة' : 'New game'} />}
      {f.over && !f.won && <Defeat gameId="tarneeb" headline={ar ? 'راحت عليكم هالمرة' : 'Not this time'} subline={end} onReplay={() => ask('NEW')} />}
    </>
  );
};
