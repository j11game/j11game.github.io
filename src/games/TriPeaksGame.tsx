import React, { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, RotateCcw, Undo2 } from 'lucide-react';
import type { Language } from '../types/arcade';
import { soundFx } from '../utils/audio';
import { loadGameState, recordGameStats, saveGameState } from '../utils/storage';
import { CardTable, type Laid } from '../components/CardTable';
import { DeckPicker } from '../components/DeckPicker';
import { Defeat } from '../components/Defeat';
import { StageBanner } from '../engine/useStage';
import { buildLevel, canGo, isFree, LAST, near, next, take, total, type Climb } from './tripeaks';

interface Save { v: 1; n: number; reached: number; best: number; game?: Climb }
const NOTES = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];

export const TriPeaksGame: React.FC<{ lang: Language }> = ({ lang }) => {
  const ar = lang === 'ar';
  const [save, setSave] = useState<Save>(() => {
    const s = loadGameState<Save>('tripeaks');
    return s?.v === 1 ? s : { v: 1, n: 1, reached: 1, best: 0 };
  });
  const [game, setGame] = useState<Climb>(() => (save.game?.n === save.n ? save.game : buildLevel(save.n)));
  const [past, setPast] = useState<Climb[]>([]);
  const [lost, setLost] = useState(false);
  const [banner, setBanner] = useState(0);
  const [packed, setPacked] = useState(true);
  const deal = useRef(0);

  useEffect(() => saveGameState('tripeaks', { ...save, game }), [save, game]);
  // The pack is seen for a moment, then every card goes to its place
  useEffect(() => {
    if (!packed) return;
    const t = window.setTimeout(() => {
      deal.current = Date.now() + 1200;
      setPacked(false);
      for (let i = 0; i < 7; i++) window.setTimeout(() => soundFx.playCardFlip(), i * 95);
    }, 420);
    return () => window.clearTimeout(t);
  }, [packed]);

  const open = (n: number) => {
    soundFx.playCardFlip();
    setPast([]);
    setLost(false);
    setSave((s) => ({ ...s, n, reached: Math.max(s.reached, n) }));
    setGame(buildLevel(n));
    setPacked(true);
  };
  const step = (to: Climb) => {
    setPast((p) => [...p, game]);
    setGame(to);
    if (!to.cards.length) {
      // Straight on to the next one, nothing to press
      const score = total(to), on = Math.min(LAST, to.n + 1);
      recordGameStats('tripeaks', score, true);
      soundFx.tune([523, 659, 784, 1047], 0.1, 'marimba', 0.2);
      setSave((s) => ({ ...s, best: Math.max(s.best, score), reached: Math.max(s.reached, on) }));
      window.setTimeout(() => {
        setBanner(on);
        open(on);
      }, 850);
    } else if (!canGo(to)) {
      recordGameStats('tripeaks', total(to), false);
      window.setTimeout(() => setLost(true), 800);
    }
  };
  const tap = (id: string) => {
    if (packed || !game.cards.length || lost) return;
    if (game.stock.some((c) => c.id === id)) {
      soundFx.playCardFlip();
      return step(next(game));
    }
    if (game.waste.some((c) => c.id === id)) return;
    const to = take(game, id);
    if (!to) {
      soundFx.playBeep(210, 0.06);
      return false;
    }
    soundFx.playCardPlace();
    soundFx.tune([392 * 2 ** (NOTES[Math.min(10, to.run - 1)] / 12)], 0.12, 'marimba', 0.18);
    step(to);
  };
  const undo = () => {
    soundFx.playCardFlip();
    setGame(past.at(-1)!);
    setPast((p) => p.slice(0, -1));
    setLost(false);
  };

  const dealing = Date.now() < deal.current, top = game.waste.at(-1)!;
  const lay = (w: number, h: number): Laid[] => {
    const out: Laid[] = [], left = (w - 7) / 2, y0 = h - 1.36, mid = w / 2;
    if (packed) {
      [...game.cards.map((p) => p.card), ...game.waste, ...game.stock].forEach((card, i) => out.push({ card: { ...card, faceUp: false }, x: mid - 1.3 + i * 0.003, y: y0 - i * 0.004, z: i }));
      return out;
    }
    const low = Math.max(...game.cards.map((p) => p.y), 1.5), room = y0 - 0.25 - 1.36, spread = Math.min(1.3, Math.max(0.6, room / low)), down = Math.max(0, room - low * spread) * 0.45;
    game.cards.forEach((p, i) => {
      const free = isFree(p, game.cards);
      out.push({ card: { ...p.card, faceUp: free }, x: left + p.x, y: down + p.y * spread, z: 10 + p.row * 20 + i, delay: dealing ? i * 32 : 0, can: free, glow: free && game.n < 4 && near(p.card, top) });
    });
    game.stock.forEach((card, i) => out.push({ card, x: mid - 1.3 + i * 0.045 - game.stock.length * 0.045, y: y0, z: 300 + i, can: true }));
    game.waste.forEach((card, i) => out.push({ card, x: mid + 0.3, y: y0, z: 400 + i, tilt: ((i * 5) % 7) - 3 }));
    return out;
  };

  const icon = 'arcade-btn w-9 h-8 rounded-lg flex items-center justify-center disabled:opacity-30';
  return (
    <div className="pp-fill pp-cards flex flex-col gap-2 p-1.5" dir={ar ? 'rtl' : 'ltr'}>
      <div className="flex items-center gap-1.5">
        <div className="flex items-center gap-1" dir="ltr">
          <button type="button" className={icon} disabled={game.n < 2} onClick={() => open(game.n - 1)} aria-label="-1"><ChevronLeft className="w-4 h-4" /></button>
          <span className="font-num font-extrabold text-sm min-w-14 text-center">{game.n}<span className="opacity-50 text-xs"> / {LAST}</span></span>
          <button type="button" className={icon} disabled={game.n >= save.reached} onClick={() => open(game.n + 1)} aria-label="+1"><ChevronRight className="w-4 h-4" /></button>
        </div>
        <button type="button" className={icon} disabled={!past.length || !game.cards.length} onClick={undo} aria-label={ar ? 'تراجع' : 'Undo'}><Undo2 className="w-4 h-4" /></button>
        <button type="button" className={icon} onClick={() => open(game.n)} aria-label={ar ? 'من الأول' : 'Restart'}><RotateCcw className="w-4 h-4" /></button>
        <DeckPicker ar={ar} />
        <span className="ms-auto arcade-accent font-num font-extrabold text-lg" data-score>{game.score}</span>
      </div>
      <CardTable need={[7.05, 5.7]} lay={lay} onTap={tap}>
        {!packed && game.stock.length > 0 && <span className="absolute bottom-4 left-4 text-white/80 font-num text-sm font-bold">{game.stock.length}</span>}
        {game.run > 1 && <span key={game.run} className="absolute bottom-7 right-5 text-amber-300 font-num text-3xl font-extrabold" style={{ animation: 'victory-pop 0.3s both' }}>×{game.run}</span>}
        {game.n < 4 && !past.length && !packed && <div className="absolute inset-x-0 bottom-[30%] text-center text-white text-sm font-bold pointer-events-none px-6" dir={ar ? 'rtl' : 'ltr'}>{ar ? `فوق أو تحت بواحد: ورقتك ${top.value === 1 ? 'A' : top.value > 10 ? 'JQK'[top.value - 11] : top.value}، اكبس اللي قبلها أو بعدها` : 'One up or one down: tap a card next to yours'}</div>}
        <StageBanner n={banner} title={ar ? `مرحلة ${banner}` : `Stage ${banner}`} sub={ar ? 'كمّل!' : 'Keep going!'} />
      </CardTable>
      {lost && <Defeat gameId="tripeaks" headline={ar ? 'خلص الورق' : 'No cards left'} score={total(game)} subline={`${ar ? 'باقي' : 'Left'}: ${game.cards.length}`} onReplay={() => open(game.n)} />}
    </div>
  );
};
