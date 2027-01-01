import React, { useEffect, useState } from 'react';
import type { Language } from '../types/arcade';
import { soundFx } from '../utils/audio';
import { ALONE, Board, FourTable, layFour, Middle, nameOf, placeOf, TEAM, useFour, type FourGame } from '../components/Four';
import type { Laid } from '../components/CardTable';
import { Defeat } from '../components/Defeat';
import { VictoryOverlay } from '../components/VictoryOverlay';
import { canDouble, cardsFor, double, isDiamond, isQueen, KOH, newTrix, nextHand, pass, pick, play, settle, tally, think, trickTo, TRIX, TRIX_BASE, TRIX_RULES, type Trix } from './trix';
import { face, NAMES, SIGN, suitOf } from './tricks';

const GAME: FourGame<Trix> = {
  id: 'trix', all: TRIX_RULES, base: TRIX_BASE,
  fresh: (r) => newTrix(r),
  waiting: (s) => (s.phase === 'double' ? [0, 1, 2, 3].filter((i) => !((s.asked >> i) & 1)) : s.phase === 'pick' || (s.phase === 'play' && s.turn >= 0 && cardsFor(s, s.turn).length) ? [s.turn] : []),
  auto: (s) => (s.trick.length === 4 ? [1000, settle] : s.phase === 'sum' ? [Infinity, nextHand] : s.phase === 'play' && s.turn >= 0 && !cardsFor(s, s.turn).length ? [900, pass] : null),
  think,
  act: (s, seat, type, p) => (type === 'PICK' ? pick(s, seat, p) : type === 'DOUBLE' ? double(s, seat, Array.isArray(p) ? p : []) : type === 'PLAY' ? play(s, seat, p) : s),
  winners: (s) => s.winners,
  partners: (r) => Boolean(r.team),
};
const NAME = [['شيخ الكبة', 'King ♥'], ['البنات', 'Queens'], ['الديناري', 'Diamonds'], ['اللطوش', 'Slaps'], ['تركس', 'Trix'], ['كومبلكس', 'Complex']];
const HINT = [['−75', '−75'], ['−25 للبنت', '−25 each'], ['−10 للورقة', '−10 each'], ['−15 للأكلة', '−15 a trick'], ['+200 للأول', '+200 first'], ['الأربعة سوا', 'All four']];
const ICON = ['K♥', 'Q', '♦', '✋', 'J', '✦'];

export const TrixGame: React.FC<{ lang: Language }> = ({ lang }) => {
  const ar = lang === 'ar', a = ar ? 0 : 1, f = useFour(GAME), { state: s, mine, ask } = f, team = f.partners;
  const can = cardsFor(s, mine), by = trickTo(s), ask2 = s.phase === 'double' && !((s.asked >> mine) & 1), mayDouble = ask2 ? canDouble(s, mine) : [];
  const [chosen, setChosen] = useState<number[]>([]);
  useEffect(() => setChosen([]), [ask2]);
  // A trick with something bad in it falls heavily, home in trix rings
  useEffect(() => {
    if (s.game !== TRIX && s.pts[mine] < 0) soundFx.tune([233, 174], 0.1, 'pluck', 0.2);
    if (s.game === TRIX && s.pts[mine] > 0) soundFx.tune([523, 659, 784, 1047], 0.09, 'bell', 0.2);
  }, [s.pts[mine]]);
  useEffect(() => {
    if (s.open.length) soundFx.tune([311, 415, 622], 0.08, 'pluck', 0.22);
  }, [s.open.length]);

  const all = tally(s, s.scores), hand = tally(s, s.pts);
  const chip = (i: number) => {
    const bad = s.bad[i], q = bad.filter(isQueen).length, d = bad.filter(isDiamond).length;
    const got = [bad.includes(KOH) && 'K♥', (s.game === 1 || s.game === 5) && q && `Q×${q}`, (s.game === 2 || s.game === 5) && d && `♦×${d}`, s.game === 3 && s.took[i] && `✋×${s.took[i]}`].filter(Boolean).join(' ');
    return (
      <div className="font-num" dir="ltr">
        {s.phase === 'play' && s.passed === i ? <span className="text-amber-300">{ar ? 'باص' : 'Pass'}</span> : s.pts[i] ? <span className={s.pts[i] < 0 ? 'text-rose-300' : 'text-emerald-300'}>{s.pts[i] > 0 ? '+' : ''}{s.pts[i]}</span> : <span className="opacity-70">{s.scores[i]}</span>}
        {i === s.king && <span className="ms-1">👑</span>}
        {got && <div className="text-[10px] text-rose-200">{got}</div>}
      </div>
    );
  };
  const people = team ? [mine, (mine + 1) % 4] : [0, 1, 2, 3].map((k) => (k + mine) % 4);
  const label = (i: number) => (team ? (ar ? ['نحنا', 'هنّن'] : ['Us', 'Them'])[(i - mine + 4) % 2] : nameOf(f, i, ar)), color = (i: number) => (team ? TEAM[(i - mine + 4) % 2] : ALONE[placeOf(i, mine)]);
  const bar = (
    <div className="ms-auto flex items-center gap-1.5 text-xs font-extrabold font-num">
      {s.game >= 0 && <span data-game={s.game} className="rounded-lg px-2 py-1 arcade-panel text-sm">{NAME[s.game][a]}</span>}
      {people.map((i) => <span key={i} data-total={placeOf(i, mine)} dir="ltr" className="rounded-lg px-1.5 py-1" style={{ background: `${color(i)}33`, border: `1.5px solid ${color(i)}` }}>{all[i]}</span>)}
      <span className="opacity-70">👑 {Math.min(s.over + 1, s.rules.kings)}/{s.rules.kings}</span>
    </div>
  );
  const lay = (w: number, h: number): Laid[] => {
    const out = layFour(f, w, h, { can, by, open: s.open, lift: chosen });
    if (s.game !== TRIX || !f.dealt) return out;
    // Four columns, from the ace down to the two, around the jacks
    const top = 0.62, room = h - 2.25 - top, step = Math.min(0.4, (room - 1.36) / 12), wide = Math.min(1.12, (w - 1.9) / 3.0), y0 = top + Math.max(0, room - 1.36 - step * 12) / 2;
    if (w > 12) {
      // A wide screen has room to lay them sideways, two suits in a row
      const each = Math.min(5.6, (w - 3.6) / 2), gap = (each - 1.25) / 12, down = Math.min(1.44, room - 1.36);
      s.rows.forEach(([lo, hi], suit) => {
        for (let r = lo; lo >= 0 && r <= hi; r++) out.push({ card: face(suit * 13 + r), x: w / 2 + ((suit % 2) - 1) * each + 0.12 + r * gap, y: top + (room - 1.36 - down) / 2 + (suit > 1 ? down : 0), z: 100 + suit * 20 + r });
      });
      return out;
    }
    s.rows.forEach(([lo, hi], suit) => {
      for (let r = lo; lo >= 0 && r <= hi; r++) out.push({ card: face(suit * 13 + r), x: w / 2 - 0.5 + (suit - 1.5) * Math.min(wide, 1.12), y: y0 + (12 - r) * step, z: 100 + (12 - r) });
    });
    return out;
  };
  const end = people.map((i) => `${label(i)}: ${all[i]}`).join(' · ');
  return (
    <>
      <FourTable f={f} ar={ar} lay={lay} chip={chip} bar={bar} turn={s.turn >= 0 ? [s.turn] : by >= 0 ? [by] : []} onCard={(c) => {
        if (mayDouble.includes(c)) return setChosen((x) => (x.includes(c) ? x.filter((k) => k !== c) : [...x, c]));
        return can.includes(c) ? ask('PLAY', c) : false;
      }}>
        {f.dealt && s.phase === 'pick' && s.king === mine && (
          <Middle title={ar ? 'مملكتك! شو بتختار؟' : 'Your kingdom! What do you choose?'}>
            <div className="grid grid-cols-2 gap-1.5">
              {s.left.map((g) => (
                <button key={g} type="button" data-pick={g} onClick={() => ask('PICK', g)} className="arcade-btn rounded-xl px-2 py-1.5 flex items-center gap-2 text-start">
                  <span dir="ltr" className="w-8 text-center text-xl font-extrabold" style={{ color: g < 3 ? '#f43f5e' : undefined }}>{ICON[g]}</span>
                  <span className="leading-tight"><b className="block text-sm">{NAME[g][a]}</b><span className="text-[11px] opacity-75">{HINT[g][a]}</span></span>
                </button>
              ))}
            </div>
          </Middle>
        )}
        {f.dealt && ask2 && mayDouble.length > 0 && (
          <Middle title={ar ? 'بتدبّل؟ اللي بياكلها بيدفع الضعف' : 'Double? Whoever takes it pays twice'}>
            <div className="flex flex-wrap justify-center gap-1.5">
              {mayDouble.map((c) => <button key={c} type="button" data-double={c} dir="ltr" aria-pressed={chosen.includes(c)} onClick={() => setChosen((x) => (x.includes(c) ? x.filter((k) => k !== c) : [...x, c]))} className={`${chosen.includes(c) ? 'arcade-btn-primary' : 'arcade-btn'} px-4 h-11 rounded-xl font-extrabold text-lg`}>{c === KOH ? 'K' : 'Q'}{SIGN[suitOf(c)]}</button>)}
              <button type="button" data-ok onClick={() => ask('DOUBLE', chosen)} className="arcade-btn-primary px-5 h-11 rounded-xl font-extrabold">{chosen.length ? (ar ? 'دبّل!' : 'Double!') : ar ? 'لأ، كمّل' : 'No, go on'}</button>
            </div>
          </Middle>
        )}
        {s.phase === 'sum' && !s.winners && <Board f={f} ar={ar} note={`${NAME[s.game][a]} · ${ar ? 'مملكة' : 'Kingdom of'} ${nameOf(f, s.king, ar)}`} rows={people.map((i) => [label(i), hand[i], all[i], color(i)])} />}
      </FourTable>
      {f.over && f.won && <VictoryOverlay gameId="trix" headline={ar ? 'ملك التركس!' : 'King of trix!'} score={all[mine]} subline={end} onReplay={() => ask('NEW')} replayLabel={ar ? 'لعبة جديدة' : 'New game'} />}
      {f.over && !f.won && <Defeat gameId="trix" headline={ar ? 'راحت عليك هالمرة' : 'Not this time'} subline={end} onReplay={() => ask('NEW')} />}
    </>
  );
};
