import React, { Fragment, useEffect, useReducer, useRef } from 'react';
import { RotateCcw, Timer, Wifi } from 'lucide-react';
import type { ArcadeGameId, Language } from '../types/arcade';
import { btManager } from '../utils/bluetooth';
import { sandbox } from '../utils/storage';
import { soundFx } from '../utils/audio';
import { SadFace } from './Defeat';

/**
 * Every game made for one player becomes a match between two linked phones: both start the same
 * board at the same moment and see each other's score. `race` games are won by finishing first,
 * the others by the higher score when the time is over. Nobody's own progress is touched.
 */
const at = (n: number) => 1 + (n % 8);
export const DUELS: Partial<Record<ArcadeGameId, { race?: true; start?: (n: number) => unknown }>> = {
  stack: {},
  game2048: {},
  snake: {},
  tetris: { start: () => ({ stage: 0, reached: 1, isGameOver: true }) },
  plane_shooter: { start: (n) => ({ v: 3, reached: at(n), best: 0 }) },
  breakout: { start: (n) => ({ v: 2, reached: at(n), best: 0 }) },
  crowd_rush: { start: (n) => ({ bestStage: at(n), bestScore: 0, resumeStage: at(n) }) },
  cake_shop: { start: (n) => ({ v: 1, solo: { day: at(n) + 4, reached: at(n) + 4, up: [1, 0, 1, 0, 1, 0] } }) },
  minesweeper: { race: true },
  memory: { race: true },
  sudoku: { race: true },
  solitaire: { race: true },
  tripeaks: { race: true, start: (n) => ({ v: 1, n: 1 + (n % 60), reached: 1 + (n % 60), best: 0 }) },
  flow: { race: true, start: (n) => ({ v: 2, level: 8 + (n % 60), reached: 8 + (n % 60), stars: {}, paths: [] }) },
  oracle_runes: { race: true, start: (n) => ({ v: 3, done: 3 + (n % 22), n: 4 + (n % 22), stars: '', tries: {} }) },
};
const POP = 'victory-pop 0.4s cubic-bezier(0.34, 1.56, 0.64, 1) both';
const LIMIT = { race: 600, score: 180 };

interface End { score: number; win: boolean; out: boolean; ms: number }
const fresh = () => ({
  phase: 'wait' as 'wait' | 'count' | 'play', round: 0, t0: 0, beep: 0, left: 0, mine: null as End | null, his: null as End | null,
  score: 0, hisScore: 0, gone: false, results: {} as Record<number, number>,
});

export const Duel: React.FC<{ game: ArcadeGameId; on: boolean; lang: Language; children: () => React.ReactNode }> = ({ game, on, lang, children }) => {
  const ar = lang === 'ar', race = Boolean(DUELS[game]?.race), topic = `duel_${game}`;
  const ref = useRef(fresh()), [, draw] = useReducer((x: number) => x + 1, 0), s = ref.current;
  if (!on) sandbox.play = null;

  const result = (): number | null => {
    const a = s.mine, b = s.his;
    if (race) {
      if (a?.win || b?.win) return a?.win && b?.win ? Math.sign(b.ms - a.ms) : a?.win ? 1 : -1;
      if (a?.out || b?.out) return a?.out && b?.out ? Math.sign(a.ms - b.ms) : a?.out ? -1 : 1;
    }
    return a && b ? Math.sign(a.score - b.score) : null;
  };
  const settle = () => {
    const r = result();
    if (r !== null && s.results[s.round] === undefined) {
      soundFx.music(0);
      if (r > 0) soundFx.playGameFanfare(game);
      else if (!r) soundFx.tune([523, 659, 523], 0.14, 'marimba', 0.2);
    }
    if (r !== null) s.results[s.round] = r;
    draw();
  };
  const finish = (score: number, win: boolean, out: boolean) => {
    if (s.mine || s.phase === 'wait' || s.results[s.round] !== undefined) return;
    s.mine = { score, win, out, ms: Date.now() - s.t0 };
    btManager.send({ game: topic, type: 'END', payload: { round: s.round, end: s.mine } });
    settle();
  };
  const begin = (seed: number) => {
    Object.assign(s, { ...fresh(), phase: 'count', round: seed, t0: Date.now(), results: s.results });
    sandbox.play = {
      game, seed, start: DUELS[game]?.start?.(seed) ?? null,
      // Games that go on after a stage only end when they are lost
      done: (score, win) => window.setTimeout(() => (race || !win) && finish(score, win, !win)),
    };
    draw();
  };
  /** Only the host deals, so both phones always play the same board. */
  const deal = () => {
    const seed = 1 + Math.floor(Math.random() * 1e6);
    btManager.send({ game: topic, type: 'START', payload: seed });
    begin(seed);
  };
  const again = () => (btManager.status.role === 'host' ? deal() : btManager.send({ game: topic, type: 'HI' }));

  useEffect(() => {
    if (!on) return;
    const host = btManager.status.role === 'host';
    Object.assign(s, fresh());
    const off = btManager.listen(topic, ({ type, payload }) => {
      const p = payload as any;
      if (type === 'HI') {
        if (!host) btManager.send({ game: topic, type: 'HI' });
        else if (s.phase === 'wait' || s.results[s.round] !== undefined) deal();
        else if (Date.now() - s.t0 > 2500) deal(); // the friend left in the middle and came back
      } else if (type === 'START') begin(p);
      else if (type === 'SCORE') s.hisScore = p;
      else if (type === 'END' && p.round === s.round) {
        s.his = p.end;
        s.hisScore = p.end.score;
        settle();
      } else if (type === 'BYE') Object.assign(s, { phase: 'wait', gone: true });
      draw();
    });
    btManager.send({ game: topic, type: 'HI' });
    const clock = window.setInterval(() => {
      const ms = Date.now() - s.t0;
      if (s.phase === 'count') {
        const n = 3 - Math.floor(ms / 800);
        if (n !== s.beep) soundFx.playBeep(n ? 440 : 880, n ? 0.1 : 0.3, 'triangle');
        s.beep = n;
        if (n <= 0) Object.assign(s, { phase: 'play', t0: Date.now() });
        draw();
      } else if (s.phase === 'play' && !s.mine && s.results[s.round] === undefined) {
        // Both games are started by the same clock, not by whoever presses first
        if (ms < 4000) {
          const go = document.querySelector<HTMLElement>('main [data-start]');
          go?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
          go?.click();
        }
        const score = Number((document.querySelector('main [data-score]')?.textContent || '0').replace(/\D/g, ''));
        if (score !== s.score) btManager.send({ game: topic, type: 'SCORE', payload: score });
        s.score = score;
        const left = Math.ceil(LIMIT[race ? 'race' : 'score'] - ms / 1000);
        if (left !== s.left) draw();
        s.left = left;
        if (left <= 0 || (!race && s.his && score > s.his.score)) finish(score, false, false);
      }
    }, 200);
    return () => {
      off();
      clearInterval(clock);
      btManager.send({ game: topic, type: 'BYE' });
      sandbox.play = null;
    };
  }, [on, game]);

  if (!on) return <Fragment key="solo">{children()}</Fragment>;

  const r = result(), all = Object.values(s.results), wins = all.filter((x) => x > 0).length, his = all.filter((x) => x < 0).length;
  const me = ar ? 'إنت' : 'You', friend = ar ? 'صاحبك' : 'Friend', showScore = !race || s.score + s.hisScore > 0;
  const side = (name: string, score: number, n: number, color: string) => (
    <div className="flex-1 min-w-0 flex items-center gap-2 px-3 py-1 rounded-xl" style={{ background: `${color}26`, border: `1px solid ${color}88` }}>
      <span className="font-extrabold truncate">{name}</span>
      {showScore && <b className="font-num text-base ms-auto">{score}</b>}
      <span className={`font-num opacity-70 ${showScore ? '' : 'ms-auto'}`}>🏆{n}</span>
    </div>
  );
  const card = r !== null || s.mine || s.phase === 'wait';
  return (
    <Fragment key="duel">
      <div className="arcade-panel flex items-center gap-2 p-1.5 rounded-xl text-xs shrink-0" data-duel={s.phase}>
        {side(me, s.mine?.score ?? s.score, wins, '#38bdf8')}
        <span className="font-num font-extrabold flex items-center gap-1 px-1" dir="ltr"><Timer className="w-3.5 h-3.5" />{s.phase === 'play' && !card ? `${Math.floor(s.left / 60)}:${String(Math.max(0, s.left) % 60).padStart(2, '0')}` : 'VS'}</span>
        {side(friend, s.hisScore, his, '#fb7185')}
      </div>
      {card ? (
        <div className="flex-1 flex items-center justify-center arcade-mother-board rounded-3xl p-5">
          <div className="max-w-sm w-full text-center space-y-4" data-result={r ?? ''}>
            {r === null ? <Wifi className="w-14 h-14 mx-auto arcade-accent animate-pulse" /> : r < 0 ? <SadFace key={s.round} /> : <div className="text-7xl" style={{ animation: POP }}>{r ? '🏆' : '🤝'}</div>}
            <h3 className="text-2xl font-extrabold">
              {r === null
                ? s.mine
                  ? ar ? `خلصت بـ ${s.mine.score}! صاحبك لسا عم يلعب` : `You got ${s.mine.score}! Your friend is still playing`
                  : s.gone ? (ar ? 'صاحبك طلع من اللعبة' : 'Your friend left the game') : ar ? 'عم نستنى صاحبك...' : 'Waiting for your friend...'
                : r > 0 ? (ar ? 'فزت عليه!' : 'You win!') : r < 0 ? (ar ? 'صاحبك فاز هالمرة' : 'Your friend wins this time') : ar ? 'تعادل!' : 'A draw!'}
            </h3>
            {showScore && s.round > 0 && <div className="text-3xl font-extrabold font-num" dir="ltr">{s.mine?.score ?? s.score} <span className="opacity-50">:</span> {s.hisScore}</div>}
            {r !== null && (
              <button type="button" data-again onClick={again} className="arcade-btn-primary w-full py-3 rounded-2xl flex items-center justify-center gap-2 font-extrabold cursor-pointer">
                <RotateCcw className="w-5 h-5" />{ar ? 'جولة تانية' : 'Another round'}
              </button>
            )}
          </div>
        </div>
      ) : (
        <Fragment key={s.round}>{children()}</Fragment>
      )}
      {s.phase === 'count' && !card && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-3 bg-black/65 text-white text-center p-6">
          <div key={s.beep} className="text-8xl font-extrabold font-num" style={{ animation: POP }}>{Math.max(1, s.beep)}</div>
          <p className="text-lg font-bold">{race ? (ar ? 'اللي بيخلّص أول بيربح!' : 'The first to finish wins!') : ar ? 'اللي بيجيب نقاط أكتر بـ 3 دقايق بيربح!' : 'The higher score in 3 minutes wins!'}</p>
        </div>
      )}
    </Fragment>
  );
};
