import React, { useEffect, useRef, useState } from 'react';
import { Lightbulb, Play, RotateCcw, Trophy, Undo2 } from 'lucide-react';
import type { Language } from '../types/arcade';
import { soundFx } from '../utils/audio';
import { loadGameState, recordGameStats, saveGameState } from '../utils/storage';
import { SuitIcon } from '../components/CardRenderer';
import { CardTable, type Laid, type Spot } from '../components/CardTable';
import { DeckPicker } from '../components/DeckPicker';
import { SUITS } from './cards';
import { bestPlace, deal, draw, find, finishOne, fits, hint, isOpen, lifted, move, type Klondike } from './klondike';

const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
/** From column to column; closer together on a phone, so the cards are bigger */
const pitch = (w: number) => Math.min(1.14, (w - 1) / 6);

/** Semitones from C5 to a tone; null is a rest */
const tone = (n: number | null) => (n === null ? 0 : 523.25 * 2 ** (n / 12));
// C, G, A minor, F: every card that goes home plays the next note
const CHORDS = [[0, 4, 7, 12], [-5, -1, 2, 7], [-3, 0, 4, 9], [-7, -3, 0, 5]], RUN = [0, 1, 2, 3, 2, 3, 1, 2];
function homeNote(k: number) {
  const c = CHORDS[(k >> 3) % 4];
  soundFx.tune([tone(c[RUN[k % 8]])], 0.16, 'marimba', 0.17);
  if (k % 4 === 0) soundFx.tune([tone(c[0] - 12)], 0.3, 'pluck', 0.16);
  if (k % 8 === 0) soundFx.tune([tone(c[2] + 12)], 0.3, 'bell', 0.08);
}
/** The song of the finale: four bars and a last chord, in time with the cards. */
function finaleSong() {
  const _ = null, B = 1.2, bars = [[4, 7, 12, _, 16, 14, 12, 7], [9, 12, 17, _, 16, 14, 12, 9], [11, 14, 19, _, 17, 16, 14, 11], [12, 16, 19, 16, 19, 24, _, _]], bass = [0, 5, 7, 0];
  bars.forEach((b, i) => {
    soundFx.tune(b.map(tone), B / 8, 'piano', 0.2, i * B);
    soundFx.tune(b.map((n) => tone(n && n + 12)), B / 8, 'bell', 0.06, i * B);
    soundFx.tune([-24, -12, -17, -12].map((n) => tone(n + bass[i])), B / 4, 'pluck', 0.17, i * B);
  });
  soundFx.tune([-12, -5, 0, 4, 7, 12, 16, 24].map(tone), 0.05, 'pluck', 0.18, 4 * B);
  soundFx.tune([0, 7, 12, 16].map(tone), 0.02, 'bell', 0.14, 4 * B + 0.4);
}
// The finale: 1 four ribbons, 2 they turn over like a wave, 3 and back, 4 a peacock's tail, 5 a wave through it now and then
const ACTS = [650, 2450, 3650, 4900], CARD = 6300;

export const SolitaireGame: React.FC<{ lang: Language }> = ({ lang }) => {
  const ar = lang === 'ar';
  const [game, setGame] = useState<Klondike>(() => {
    const s = loadGameState<Klondike>('solitaire');
    return s?.tableau?.length === 7 && !s.isWon ? s : deal();
  });
  const [past, setPast] = useState<Klondike[]>([]);
  const [time, setTime] = useState(game.elapsedSeconds);
  /** All cards are first in one pack, then they are dealt */
  const [packed, setPacked] = useState(true);
  const [dealing, setDealing] = useState(true);
  const [tip, setTip] = useState<string[]>([]);
  const [stuck, setStuck] = useState(false);
  const [act, setAct] = useState(0), [won, setWon] = useState(false);
  const calm = useRef(false), note = useRef(0), seconds = useRef(time);
  seconds.current = time;

  useEffect(() => saveGameState('solitaire', { ...game, elapsedSeconds: seconds.current }), [game]);
  useEffect(() => {
    if (game.isWon) return;
    const t = window.setInterval(() => setTime((s) => s + 1), 1000);
    return () => window.clearInterval(t);
  }, [game.isWon]);

  useEffect(() => {
    if (!packed) return;
    const t = window.setTimeout(() => {
      setPacked(false);
      setDealing(true);
      for (let i = 0; i < 8; i++) window.setTimeout(() => soundFx.playCardFlip(), i * 85);
    }, 380);
    return () => window.clearTimeout(t);
  }, [packed]);
  useEffect(() => {
    if (packed || !dealing) return;
    const t = window.setTimeout(() => setDealing(false), 1300);
    return () => window.clearTimeout(t);
  }, [packed, dealing]);

  useEffect(() => {
    if (!game.isWon) return;
    const jobs = ACTS.map((ms, i) => window.setTimeout(() => setAct(i + 1), ms));
    jobs.push(window.setTimeout(finaleSong, ACTS[0]), window.setTimeout(() => { setAct(4); setWon(true); }, CARD));
    const wave = window.setInterval(() => {
      setAct((a) => (a === 4 ? 5 : a));
      jobs.push(window.setTimeout(() => setAct((a) => (a === 5 ? 4 : a)), 1500));
    }, 9000);
    return () => {
      jobs.forEach(clearTimeout);
      clearInterval(wave);
      setAct(0);
      setWon(false);
    };
  }, [game.isWon]);

  const play = (next: Klondike) => {
    setPast((p) => [...p.slice(-199), game]);
    setTip([]);
    setStuck(false);
    calm.current = false;
    setGame(next);
  };
  const go = (id: string, to: string) => {
    if (to[0] === 'f') soundFx.tune([523 * 2 ** (lifted(game, id)![0].value / 12)], 0.1, 'marimba', 0.14);
    soundFx.playCardPlace();
    play(move(game, id, to));
  };
  const turnStock = () => {
    if (!game.stock.length && !game.waste.length) return;
    soundFx.playCardFlip();
    play(draw(game));
  };
  const tap = (id: string) => {
    if (dealing) return;
    if (find(game, id)[0] === 's') return turnStock();
    const to = bestPlace(game, id);
    if (to) return go(id, to);
    soundFx.playBeep(220, 0.06);
    return false;
  };
  const drop = (ids: string[], spot: string) => {
    if (!fits(game, lifted(game, ids[0])!, spot) || find(game, ids[0])[0] === spot) return false;
    go(ids[0], spot);
    return true;
  };
  const undo = () => {
    if (!past.length) return;
    soundFx.playCardFlip();
    calm.current = true;
    setGame({ ...past.at(-1)!, moves: game.moves + 1 });
    setPast((p) => p.slice(0, -1));
    setTip([]);
    setStuck(false);
  };
  const again = () => {
    soundFx.playCardFlip();
    setPast([]);
    setTip([]);
    setStuck(false);
    setTime(0);
    note.current = 0;
    setPacked(true);
    setGame(deal());
  };
  const help = () => {
    const h = hint(game);
    soundFx.playBeep(h ? 660 : 240, 0.07, 'triangle');
    setStuck(!h);
    setTip(!h ? [] : h === 'draw' ? [game.stock.at(-1)?.id || 's'] : [h[0], game[h[1][0] === 'f' ? 'foundations' : 'tableau'][+h[1][1]].at(-1)?.id || h[1]]);
  };

  // Nothing hidden any more: the rest flies home by itself
  const open = !dealing && !calm.current && isOpen(game);
  useEffect(() => {
    if (!open) return;
    const t = window.setTimeout(() => {
      const next = finishOne(game), done = next.foundations.every((f) => f.length === 13);
      if (next === game) return;
      homeNote(note.current++);
      if (done) {
        // Quick games are worth a little more
        next.score += 500 + Math.round(Math.max(0, 900 - time) * 0.28);
        recordGameStats('solitaire', next.score, true);
      }
      setGame({ ...next, elapsedSeconds: time, isWon: done });
    }, note.current ? 135 : 420);
    return () => window.clearTimeout(t);
  }, [open, game]);

  const lay = (w: number, h: number): Laid[] => {
    const STEP = pitch(w), left = (w - 6 * STEP - 1) / 2, out: Laid[] = [];
    const add = (l: Laid) => out.push({ ...l, glow: tip.includes(l.card.id) });
    if (packed) {
      const x = left + 3 * STEP, y = Math.min(2, h / 3);
      [...game.tableau.flat(), ...game.waste, ...game.foundations.flat(), ...game.stock].forEach((card, i) => add({ card: { ...card, faceUp: false }, x: x + i * 0.002, y: y - i * 0.004, z: i, tilt: ((i * 37) % 7) - 3 }));
      return out;
    }
    if (act) {
      const step = Math.min(0.95, (w - 1) / 12), gap = Math.min(1.5, (h - 1.36) / 3), tall = h > w, r = Math.min(w / 2 - 0.85, h - 1.2, 4.4), cy = tall ? h * 0.45 : h - 0.45;
      game.foundations.forEach((pile, f) => pile.forEach((c, i) => {
        const card = { ...c, faceUp: act !== 2 && act !== 5 }, z = f * 20 + i;
        if (act < 4) return add({ card, x: (w - 1 - 12 * step) / 2 + i * step, y: (h - 1.36 - 3 * gap) / 2 + f * gap, z, slow: 620, delay: act === 1 ? i * 70 + f * 50 : (act === 2 ? i : 12 - i) * 45 + f * 60 });
        const a = (i / 6 - 1) * 1.32, d = r - f * Math.min(0.8, r / 5);
        add({ card, x: w / 2 - 0.5 + d * Math.sin(a), y: cy - 0.68 - d * Math.cos(a), z, tilt: (a * 180) / Math.PI, slow: 800, delay: i * 40 + f * 70 });
      }));
      return out;
    }
    game.stock.forEach((card, i) => add({ card, x: left + i * 0.0025, y: (game.stock.length - 1 - i) * 0.0035, z: i, can: true }));
    game.waste.forEach((card, i) => {
      const n = Math.max(0, i - Math.max(0, game.waste.length - 3)), top = i === game.waste.length - 1;
      add({ card, x: left + STEP + n * 0.27, y: 0, z: 60 + i, can: top });
    });
    game.foundations.forEach((pile, f) => pile.forEach((card, i) => add({ card, x: left + (3 + f) * STEP, y: 0, z: 100 + i, can: i === pile.length - 1, slow: open || game.isWon ? 620 : undefined })));
    let order = 0;
    game.tableau.forEach((pile, t) => {
      const room = h - 1.62 - 1.36, want = pile.slice(0, -1).reduce((s, c) => s + (c.faceUp ? 0.34 : 0.13), 0), tight = Math.min(h > 8 ? 1.4 : 1, room / (want || 1));
      let y = 1.62;
      pile.forEach((card, i) => {
        add({ card, x: left + t * STEP, y, z: 200 + i, can: card.faceUp, delay: dealing ? 26 * (i * 7 + t - (i * (i + 1)) / 2) : 0 });
        y += (card.faceUp ? 0.34 : 0.13) * tight;
        order++;
      });
    });
    return out;
  };
  const spots = (w: number): Spot[] => {
    if (act) return [];
    const STEP = pitch(w), left = (w - 6 * STEP - 1) / 2;
    return [
      { id: 's', x: left, y: 0, label: <RotateCcw className={`w-1/2 h-1/2 ${tip.includes('s') ? 'text-amber-300' : ''}`} /> },
      ...SUITS.map((suit, f) => ({ id: 'f' + f, x: left + (3 + f) * STEP, y: 0, label: <SuitIcon suit={suit} className="w-1/2 h-1/2" /> })),
      ...game.tableau.map((_, t) => ({ id: 't' + t, x: left + t * STEP, y: 1.62, tall: true, label: tip.includes('t' + t) ? '★' : '' })),
    ];
  };

  const btn = 'arcade-btn flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold disabled:opacity-40';
  return (
    <div className="pp-fill pp-cards flex flex-col gap-2 p-1.5" dir={ar ? 'rtl' : 'ltr'}>
      <div className="flex flex-wrap items-center gap-1.5">
        <button type="button" onClick={again} className="arcade-btn-primary flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold"><Play className="w-3.5 h-3.5" />{ar ? 'توزيعة جديدة' : 'New deal'}</button>
        <button type="button" onClick={undo} disabled={!past.length} className={btn} aria-label={ar ? 'تراجع' : 'Undo'}><Undo2 className="w-3.5 h-3.5" /><span className="hidden sm:inline">{ar ? 'تراجع' : 'Undo'}</span></button>
        <button type="button" onClick={help} className={btn} aria-label={ar ? 'مساعدة' : 'Hint'}><Lightbulb className="w-3.5 h-3.5" /><span className="hidden sm:inline">{ar ? 'دلّني' : 'Hint'}</span></button>
        <DeckPicker ar={ar} />
        <div className="ms-auto flex items-center gap-3 text-sm font-num font-bold">
          <span className="arcade-accent" data-score>{game.score}</span>
          <span dir="ltr">{clock(time)}</span>
        </div>
      </div>
      <CardTable need={[7.32, 4.7]} lay={lay} spots={spots} onTap={tap} onSpot={(id) => id === 's' && turnStock()} grab={(id) => (dealing ? null : lifted(game, id)?.map((c) => c.id) || null)} drop={drop}>
        {stuck && (
          <div className="absolute inset-x-0 bottom-4 flex justify-center pointer-events-none" dir={ar ? 'rtl' : 'ltr'}>
            <div className="bg-black/75 text-white rounded-2xl px-4 py-2.5 text-sm font-bold text-center">{ar ? 'ما عاد في حركة مفيدة. تراجع شوي أو وزّع من جديد' : 'No useful move left. Undo a little or deal again'}</div>
          </div>
        )}
        {won && (
          <div className="absolute inset-x-0 bottom-3 max-sm:bottom-[14%] flex justify-center px-3 pointer-events-none" style={{ zIndex: 1300 }}>
            <div className="arcade-mother-board rounded-2xl px-4 py-3 flex max-sm:flex-col items-center gap-3 sm:gap-5 pointer-events-auto border-2" style={{ borderColor: 'var(--arcade-primary)', color: 'var(--arcade-text)', animation: 'victory-pop 420ms both' }} data-win>
              <h3 className="text-xl font-extrabold flex items-center gap-2"><Trophy className="w-6 h-6 arcade-accent" />{ar ? 'مبروك! فزت' : 'You win!'}</h3>
              <div className="flex gap-4 text-center text-sm">
                {([[ar ? 'النقاط' : 'Score', game.score], [ar ? 'الحركات' : 'Moves', game.moves], [ar ? 'الوقت' : 'Time', clock(time)]] as const).map(([k, v]) => <div key={k}><div className="text-[11px] arcade-muted">{k}</div><b className="font-num" dir="ltr">{v}</b></div>)}
              </div>
              <button type="button" onClick={again} className="arcade-btn-primary px-5 py-2.5 rounded-xl text-sm font-extrabold flex items-center gap-2 cursor-pointer"><Play className="w-4 h-4 fill-current" />{ar ? 'لعبة جديدة' : 'New game'}</button>
            </div>
          </div>
        )}
      </CardTable>
    </div>
  );
};
