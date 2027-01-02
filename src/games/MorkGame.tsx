import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { Language } from '../types/arcade';
import { soundFx } from '../utils/audio';
import { Board, FourTable, Glass, goOn, Middle, nameOf, placeOf, TEAM, useFour, type FourGame } from '../components/Four';
import type { Laid } from '../components/CardTable';
import { Defeat } from '../components/Defeat';
import { useWide } from '../components/Theater';
import { VictoryOverlay } from '../components/VictoryOverlay';
import { add, adds, ahead, back, barred, draw, fresh, GOAL, half, isDealt, isMork, joins, JOKER, lay, layouts, MORK_BASE, MORK_RULES, kept, limps, mayLay, moved, newMork, nextDealer, nextMork, redeal, shift, spin, spot, standIns, standsIn, suit, take, think, toss, wild, worth, type Meld, type Mork } from './mork';
import { NAMES, SIGN } from './tricks';

/** Some like to follow and count every card: with the slow pace everything takes `n` times as long */
const slowly = (s: Mork, n: number) => (s.rules.pace ? n : 1);
const GAME: FourGame<Mork> = {
  id: 'mork', all: MORK_RULES, base: MORK_BASE,
  fresh: (r) => newMork(r),
  waiting: (s) => (s.turn >= 0 ? [s.turn] : []),
  auto: (s) => (s.phase === 'sum' ? [Infinity, nextMork] : null),
  think,
  mate: 2,
  // The cards are dealt first. Later, people remember what was thrown: time to see it, and more before the whole floor goes away
  pause: (s, next) => (isDealt(s) ? 6300 : slowly(s, 2) * (s.got.length > 10 && s.got.every((c) => s.hands.some((h) => h.includes(c))) ? 2400 : s.phase !== 'draw' ? 900 : next.floor.length ? 1300 : 2300)),
  // More cards, more to think about. The sand waits until the cards are dealt
  time: (s) => [slowly(s, 1.4) * (10 + 0.7 * s.hands[s.turn].length + 0.3 * s.floor.length), isDealt(s) ? 6.3 : 0],
  act: (s, seat, type, p) => (type === 'DRAW' ? draw(s, seat) : type === 'TAKE' ? take(s, seat) : type === 'LAY' ? lay(s, seat, p?.c, p?.k) : type === 'ADD' ? add(s, seat, p?.i, p?.c, p?.k) : type === 'MOVE' ? shift(s, seat, p) : type === 'TOSS' ? toss(s, seat, p) : s),
  winners: (s) => (s.winner === null ? null : [s.winner, s.winner + 2]),
  partners: () => true,
  dealt: isDealt,
  spin,
};
const PLACES = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
const face = (c: number, faceUp: boolean): Laid['card'] =>
  c >= JOKER ? { id: `J${c}`, suit: c > JOKER ? 'S' : 'H', value: 0, faceUp } : { id: `${NAMES[suit(c)]}${(spot(c) % 13) + 1}${c > 51 ? 'b' : ''}`, suit: NAMES[suit(c)] as 'S', value: (spot(c) % 13) + 1, faceUp };
/** Dealt as at a real table: four times three cards to each, starting beside the dealer, then twice one. `k`: the how-maniest of this player. In ms */
const dealtAt = (turn: number, k: number) => (k < 12 ? (Math.floor(k / 3) * 4 + turn) * 150 + (k % 3) * 30 : 2400 + ((k - 12) * 4 + turn) * 110);
const DEALT = 3900;
const NO = new Map(Array.from({ length: 106 }, (_, c) => [face(c, true).id, c]));

/**
 * The table, in widths of a card. Upright: names, their melds, stock and floor, our melds, buttons, hand.
 * Lying: names, stock and floor, both teams side by side, buttons, hand. The frames below use the same numbers.
 */
const PLAN = { tall: { need: [6.2, 8.6] as [number, number], top: 0.95, low: 2.86, mid: 0.62 }, wide: { need: [10.5, 6.35] as [number, number], top: 0.97, low: 2.16, mid: 1.2 } };
const STEP = 0.36, HEAD = 0.3;
/** A mork of 20 is folded as at a real table: the first card lies across, the last one upright on it, like a T. In the height of one row. */
const FOLD = 1.36 / (STEP + 1.36);

/** Melds in rows, as big as the frame allows */
function rows(melds: Meld[], x: number, y: number, w: number, h: number, add: (c: number, at: Omit<Laid, 'card'>) => void, fit: number[], rules: Mork['rules']) {
  const folded = (m: Meld) => worth(m, rules) >= 20;
  for (let k = 0.88; ; k -= 0.04) {
    const at: [number, number][] = [];
    let left = 0, line = 0;
    for (const m of melds) {
      const wide = k * (folded(m) ? 1.36 * FOLD : 1 + (m.cards.length - 1) * STEP);
      if (left && left + wide > w) [left, line] = [0, line + 1];
      at.push([left, line]);
      left += wide + 0.2 * k + 0.05;
    }
    if (k > 0.34 && line * k + k * 1.36 > h) continue;
    // Too many even when small: the rows move closer together
    const pitch = line ? Math.min(k * 1.42, (h - k * 1.36) / line) : 0;
    melds.forEach((m, i) => m.cards.forEach((c, n) => {
      // Five or six cards that can still become a mork of 20 or 10 show it on the last card
      const last = n === m.cards.length - 1, near = 7 - m.cards.length, soon = near === 1 || near === 2 ? [20, 10][standIns(m)] : 0;
      const fold = folded(m), one = fold ? k * FOLD : k;
      add(c, { x: x + at[i][0] + (fold ? 0.18 * one : n * STEP * k), y: y + at[i][1] * pitch + (fold ? (n ? STEP : -0.18) * one : 0), z: 60 + at[i][1] * 20 + n, k: one, tilt: fold && !n ? 90 : 0, can: fit.includes(i), glow: fit.includes(i), tag: m.suit >= 0 && standsIn(m, n) ? PLACES[m.at + n] : undefined, mark: last && (isMork(m) || soon) ? String(soon || worth(m, rules)) : undefined, near: last && soon ? near : undefined });
    }));
    return;
  }
}
/** A run reads without a stumble: the second of two equal cards stands behind its suit */
/** What has been counted of a team so far */
const Tally: React.FC<{ s: Mork; ar: boolean; who: string; done: { t: number; i?: number; c?: number }[] }> = ({ s, ar, who, done }) => {
  const morks = done.flatMap((b) => (b.i === undefined ? [] : [worth(s.melds[b.t][b.i], s.rules)])), held = done.reduce((n, b) => n + (b.c === undefined ? 0 : half(b.c) / 2), 0);
  return (
    <span className="font-num" data-tally>
      {who} · {ar ? 'مروك' : 'morks'} <span dir="ltr">{morks.length ? morks.join(' + ') : 0}{morks.length > 1 && ` = ${morks.reduce((a, b) => a + b)}`}</span>
      {held > 0 && <> · {ar ? 'بإيدهم' : 'held'} <span dir="ltr">−{held}</span></>}
    </span>
  );
};
const inOrder = (hand: number[], byRank: boolean) => {
  const key = (c: number) => (wild(c) ? 900 + c : byRank ? spot(c) * 4 + suit(c) : suit(c) * 40 + spot(c) + (c > 51 && hand.includes(c - 52) ? 20 : 0));
  return [...hand].sort((a, b) => key(a) - key(b));
};
const says = (m: Meld) => m.cards.map((c, i) => (c >= JOKER ? '★' : PLACES[spot(c)] + SIGN[suit(c)]) + (standsIn(m, i) && m.suit >= 0 ? `=${PLACES[m.at + i]}` : '')).join('  ');

/** All four hands, and what everybody threw and took, on one page for a picture. The players wait meanwhile. */
const Look: React.FC<{ s: Mork; ar: boolean; name: (i: number) => string; close: () => void }> = ({ s, ar, name, close }) => {
  const line = (cards: number[] = [], sort = false) => (sort ? inOrder(cards, false) : cards).map((c, k) => <span key={k} className="inline-block px-0.5" style={{ color: c >= JOKER ? '#7c3aed' : suit(c) % 2 ? '#c81e1e' : '#111' }}>{c >= JOKER ? '★' : PLACES[spot(c)] + SIGN[suit(c)]}</span>);
  const row = (title: string, body: React.ReactNode) => <div className="flex gap-1.5"><small className="w-11 shrink-0 opacity-60">{title}</small><div dir="ltr" className="flex-1 text-left">{body}</div></div>;
  return (
    <div className="fixed inset-0 z-[45] overflow-y-auto bg-white text-black p-2 text-[13px] leading-snug font-bold font-num" dir={ar ? 'rtl' : 'ltr'} data-all>
      <div className="flex gap-2 mb-1">
        <button type="button" data-close onClick={close} className="arcade-btn-primary flex-1 py-1.5 rounded-lg">{ar ? 'رجوع للعبة' : 'Back'}</button>
        <button type="button" data-copy onClick={() => void navigator.clipboard?.writeText(JSON.stringify(s)).then(() => soundFx.playBeep(880, 0.08, 'sine'), () => {})} className="arcade-btn flex-1 py-1.5 rounded-lg">{ar ? 'انسخ الوضع' : 'Copy'}</button>
      </div>
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="border-t border-black/25 py-1">
          <div>{name(i)}{s.turn === i && ' ◀'}</div>
          {row(ar ? 'بإيده' : 'Hand', line(s.hands[i], true))}
          {row(ar ? 'زت' : 'Threw', line(s.threw?.[i]))}
          {row(ar ? 'لمّ' : 'Took', line(s.took?.[i]))}
        </div>
      ))}
      <div className="border-t border-black/25 py-1">
        {row(ar ? 'الأرض' : 'Floor', line(s.floor))}
        {[0, 1].map((t) => <div key={t}>{row(name(t), s.melds[t].map((m, k) => <span key={k} className="inline-block me-2 rounded bg-black/5">{line(m.cards)}</span>))}</div>)}
        <small className="opacity-60" dir="ltr">L{s.rules.level} · {s.phase} · {s.turns} · {s.stock.length} · {s.open.join(':')}</small>
      </div>
    </div>
  );
};

export const MorkGame: React.FC<{ lang: Language }> = ({ lang }) => {
  const ar = lang === 'ar', f = useFour(GAME), { state: s, mine, ask, dealt } = f, us = mine % 2, hand = s.hands[mine];
  const wide = useWide('(min-aspect-ratio: 1/1)'), plan = wide ? PLAN.wide : PLAN.tall;
  const [picked, setPicked] = useState<number[]>([]), [byRank, setByRank] = useState(false), [ways, setWays] = useState<{ list: Meld[]; i?: number } | null>(null);
  const [note, setNote] = useState(''), taught = useRef(false), [grab, setGrab] = useState<{ who: number; t: number; quick: boolean } | null>(null), [slap, setSlap] = useState<number[]>([]);
  const sel = picked.filter((c) => hand.includes(c)), [serve, setServe] = useState(0), serving = dealt && serve < 2 && isDealt(s), my = s.turn === mine && dealt && !serving, drawing = my && s.phase === 'draw', playing = my && s.phase === 'play', free = dealt && !serving && mayLay(s, mine);
  const adding = (i: number) => adds(s.melds[us][i], sel, s.rules.swap !== 0), fit = free && sel.length ? s.melds[us].flatMap((_, i) => (adding(i).length ? [i] : [])) : [], can = free ? layouts(sel) : [];
  const tell = (a: string, e: string) => setNote(ar ? a : e);
  // The last card is opened in the middle for everybody to see, then the one who starts gets it
  useEffect(() => {
    if (!dealt) return setServe(0);
    if (!isDealt(s)) return;
    const later = [0, 1, 2, 3].flatMap((i) => [0, 3, 6, 9, 12, 13].map((k) => window.setTimeout(() => soundFx.playCardFlip(), dealtAt(i, k))));
    later.push(window.setTimeout(() => (setServe(1), soundFx.tune([659, 988], 0.1, 'marimba', 0.2)), DEALT), window.setTimeout(() => setServe(2), DEALT + 1700));
    return () => later.forEach((t) => window.clearTimeout(t));
  }, [dealt]);

  useEffect(() => {
    if (!note) return;
    const t = window.setTimeout(() => setNote(''), 3200 * slowly(s, 1.6));
    return () => window.clearTimeout(t);
  }, [note]);
  useEffect(() => {
    if (!grab) return;
    const t = window.setTimeout(() => setGrab(null), 2700 * slowly(s, 1.6));
    return () => window.clearTimeout(t);
  }, [grab]);
  // Somebody made a mork of 20: as at a real table, a hand comes down on it
  useEffect(() => {
    if (!slap.length) return;
    const hit = window.setTimeout(() => {
      soundFx.slap();
      soundFx.swoop(170, 42, 0.24, 0.5);
      navigator.vibrate?.(45);
      document.querySelector('[data-bar]')?.parentElement?.animate([{ translate: '0 0' }, { translate: '0 7px' }, { translate: '0 -4px' }, { translate: '0 0' }], 240);
    }, 670), end = window.setTimeout(() => setSlap([]), 1700);
    return () => [hit, end].forEach((t) => window.clearTimeout(t));
  }, [slap]);
  // The deal is over. Before anybody believes the result it is counted in front of all: the morks of a team, then its hands card by card, first theirs and then ours, and at last the cards nobody drew, in their order.
  // Then comes the board, and when it was read the winners mess up all the cards and leave them to the loser
  const won = dealt && s.phase === 'sum' && !redeal(s) ? s.winner ?? ahead(s) : -2, [mess, setMess] = useState(0), [beat, setBeat] = useState(0), [peek, setPeek] = useState(false);
  const beats = useMemo<{ t: number; i?: number; c?: number }[]>(() => (won < -1 ? [] : [
    ...[1 - us, us].flatMap((t) => [...s.melds[t].flatMap((m, i) => (worth(m, s.rules) ? [{ t, i }] : [])), ...[...s.hands[t], ...s.hands[t + 2]].map((c) => ({ t, c }))]),
    ...s.stock.map((c) => ({ t: -1, c })),
  ]), [won, us]), counting = won > -2 && beat <= beats.length, now = counting && beat ? beats[beat - 1] : undefined;
  useEffect(() => {
    if (!counting) return;
    const next = beats[beat], t = window.setTimeout(() => {
      if (next?.i !== undefined) soundFx.tune(next.t === us ? [587, 784] : [440, 523], 0.08, 'marimba', 0.2);
      else if (next) soundFx.playCardFlip();
      setBeat(beat + 1);
      // A look at what was just finished, longer at the cards nobody drew
    }, slowly(s, 1.6) * (!next ? 3000 : !beat ? 1600 : now!.t !== next.t ? 2300 : next.i !== undefined || now!.i !== undefined ? 1800 : next.t < 0 ? Math.min(650, 17000 / s.stock.length) : 650));
    return () => window.clearTimeout(t);
  }, [counting, beat]);
  // The last deal of a game is counted in front of everybody too, before the cheering
  const [read, setRead] = useState(false);
  useEffect(() => setRead(false), [s.winner]);
  const loser = s.winner === null ? nextDealer(s) : won === us ? (mine + 1) % 4 : mine;
  useEffect(() => {
    setMess(0);
    setBeat(0);
    setPeek(false);
  }, [won]);
  useEffect(() => {
    if (!mess) return;
    if (mess < 5) [0, 90, 180, 300].forEach((ms) => window.setTimeout(() => soundFx.playCardFlip(), ms));
    if (mess === 2) soundFx.tune(won === us ? [784, 659, 784, 659, 1047] : [392, 330, 392, 330, 262], 0.11, 'brass', 0.16);
    if (mess > 4) return s.winner === null ? goOn(f) : setRead(true);
    const t = window.setTimeout(() => setMess(mess + 1), 560);
    return () => window.clearTimeout(t);
  }, [mess]);
  useEffect(() => setWays(null), [s]);
  // What is worth hearing: a pack is taken, a mork is made
  const total = [0, 1].map((t) => s.melds[t].reduce((n, m) => n + worth(m, s.rules), 0)), twenties = s.melds.flatMap((list, t) => list.flatMap((m, i) => (worth(m, s.rules) >= 20 ? [`${t},${i},${worth(m, s.rules)}`] : []))), before = useRef({ twenties, open: s.open, total, floor: s.floor.length, pack: s.packs[0]?.[0] });
  useEffect(() => {
    const old = before.current;
    [0, 1].forEach((t) => {
      if (s.open[t] > old.open[t]) {
        // The pack rises from under the stock, opens like a fan and flies to whoever took it
        setGrab({ who: s.hands.findIndex((h) => h.includes(old.pack!)), t, quick: s.floor.length <= old.floor });
        soundFx.swoop(180, 620, 0.4, 0.16);
        for (let k = 0; k < 6; k++) window.setTimeout(() => soundFx.playCardFlip(), 380 + k * 65);
        soundFx.tune(t === us ? [523, 659, 784, 1047, 1319] : [440, 415, 349, 294], 0.13, 'brass', 0.2, 0.8);
        soundFx.swoop(700, 240, 0.4, 0.12, 0, 2);
      } else if (total[t] > old.total[t]) soundFx.tune(t === us ? [587, 784, 988] : [440, 392], 0.08, 'marimba', 0.18);
    });
    const made = twenties.find((k) => !old.twenties.includes(k))?.split(',');
    if (made) setSlap(s.melds[+made[0]][+made[1]].cards);
    // Somebody else took the whole floor
    if (s.phase === 'play' && s.turn !== mine && old.floor > 0 && !s.floor.length && !isDealt(s)) tell(`${nameOf(f, s.turn, ar)} شال من الأرض: ${old.floor}`, `${nameOf(f, s.turn, ar)} took the floor: ${old.floor}`);
    before.current = { twenties, open: s.open, total, floor: s.floor.length, pack: s.packs[0]?.[0] };
  }, [s]);
  useEffect(() => {
    if (s.phase === 'play' && s.got.length) soundFx.playCardFlip();
  }, [s.stock.length, s.phase]);
  useEffect(() => {
    if (dealt && !s.stock.length && s.phase !== 'sum') tell('هي آخر ورقة بالسحب! بيخلص هالدور وبينعدّ الورق', 'That was the last card of the stock! After this turn the cards are counted');
  }, [dealt && !s.stock.length]);

  const pickUp = () => (take(s, mine) === s ? tell('معك بس أختها، وما بترجع تنزت. اسحب', 'You hold only its twin, and that may not go back. Draw') : ask('TAKE'));
  /** Sends it, or says why it cannot be. The rules are the same on every device. */
  const go = (type: 'LAY' | 'ADD' | 'TOSS', payload: any) => {
    if (GAME.act(s, mine, type, payload) === s) {
      soundFx.playBeep(180, 0.09, 'triangle');
      const left = s.hands[mine].filter((c) => type !== 'TOSS' && !payload.c.includes(c));
      if (type === 'TOSS' && back(s, payload)) tell('نفس الورقة اللي لمّيتها ما بترجع تنزت، ولا أختها. زت غيرها', 'The card you just took does not go back, and neither does its twin. Throw another');
      else if (left.length && left.every((c) => back(s, c))) tell('خلّي معك ورقة غير اللي لمّيتها لتزتها', 'Keep another card than the one you took, to throw it');
      else if (type === 'TOSS' && kept(s, mine, payload)) tell('الجوكر والـ 2 ما بينزتّوا إلا إذا ما ضل بإيدك غيرهن', 'Jokers and twos are only thrown when you hold nothing else');
      else if (barred(s, mine) === 'draw') tell('اسحب أو لمّ من الأرض أول، وبعدها بتفتح', 'Draw or take the floor first, then you may open');
      else if (barred(s, mine) === 'three') tell('حسب الشروط، الفتوح الأخير بدو 3 ورقات بإيدك عالأقل', 'By your rules you need at least 3 cards in the hand to go out');
      else if (s.open[us]) tell('لتخلّصوا ورقكم لازم مروك بـ 40، منهن مرك نضيف بـ 20', 'To finish you need morks for 40, one of them clean (20)');
      else if (s.rules.first === 20) tell('حسب الشروط، الفتوح لازم مرك نضيف بـ 20', 'By your rules you open with a clean mork of 20');
      else tell('لتفضّي إيدك لازم مرك بـ 10 أو 20', 'To empty your hand you need a mork of 10 or 20');
      return false;
    }
    setPicked([]);
    ask(type, payload);
  };
  // A stand-in that may move needs no question: it lies down, and a tap puts it at the other end
  const put = (list: Meld[], i?: number) => {
    if (list.length > 1 && s.rules.swap === 0) return setWays({ list, i });
    if (go(i === undefined ? 'LAY' : 'ADD', { c: sel, k: 0, i }) !== false && s.rules.swap !== 0 && !taught.current && standIns(list[0]) && moved(list[0]).length) {
      taught.current = true;
      tell('بدك الجوكر عالطرف التاني؟ اكبس عليه بينتقل ↔️', 'Want the stand-in at the other end? Tap it ↔️');
    }
  };
  const slide = (i: number, c: number) => {
    const m = s.melds[us][i];
    if (m.suit < 0 || !(standIns(m) || (wild(c) && moved(m).length))) return false;
    if (moved(m).length && s.rules.swap !== 0) return soundFx.playCardFlip(), ask('MOVE', i);
    tell(s.rules.swap === 0 ? 'حسب شروطكم، الجوكر النازل ما بيتحرك' : 'هون ما بيتحرك: بينتقل بس لما يكون عالطرف، أو لما تنزل ورقته', s.rules.swap === 0 ? 'By your rules a stand-in stays where it lies' : 'It can only move from an end, or when its real card comes');
    return false;
  };
  const onTap = (id: string) => {
    const c = NO.get(id)!;
    if (hand.includes(c)) {
      soundFx.playBeep(sel.includes(c) ? 420 : 560, 0.03, 'triangle');
      setNote('');
      return setPicked(sel.includes(c) ? sel.filter((x) => x !== c) : [...sel, c]);
    }
    if (drawing) return s.stock.includes(c) ? ask('DRAW') : s.floor.includes(c) ? pickUp() : tapMeld(c);
    if (!free) return;
    if (playing && s.floor.includes(c)) return sel.length === 1 ? go('TOSS', sel[0]) : false;
    return tapMeld(c);
  };
  const tapMeld = (c: number) => {
    const i = s.melds[us].findIndex((m) => m.cards.includes(c));
    if (i >= 0) return fit.includes(i) ? put(adding(i), i) : sel.length ? false : slide(i, c);
  };
  // The cards that fit or make a new meld shine, but never what to throw: that is for the player to decide
  const [shiny, blue] = useMemo(() => (free ? [joins(s, mine, byRank), fresh(hand, byRank)] : [[], []]), [s, free, mine, byRank]);

  // The card somebody just drew travels slowly, and the name of who drew it is there to read
  const drew = s.phase === 'play' && s.got.length === 1 && s.ban < 0 && s.hands[s.turn].includes(s.got[0]) ? s.got[0] : -1;
  const table = (w: number, h: number): Laid[] => {
    const out: Laid[] = [], put = (c: number, up: boolean, at: Omit<Laid, 'card'>) => void out.push({ card: face(c, up), ...at, ...(s.rules.pace && !serving && { slow: (at.slow || 470) * 1.7 }), ...(slap.includes(c) && { slap: c === slap.at(-1) ? 2 : 1, z: 560 + at.z }) });
    if (!dealt) return Array.from({ length: 106 }, (_, c) => ({ card: face(c, false), x: w / 2 - 0.5 + (c % 13) * 0.004, y: h * 0.36 - c * 0.004, z: c }));
    const extra = serving ? s.hands[s.turn][14] : -1, { top, low, mid } = plan, middle = h - top - low, half = middle / 2 - mid, deck = 0.82, left = wide ? 2.1 : 0, floorAt = wide ? top - 0.05 : top + middle / 2 - mid + 0.07;
    // Stock, the two packs under it, and the floor: all of it can be seen, because all of it is taken
    s.packs.forEach((p, k) => p.forEach((c, i) => put(c, false, { x: left + 0.12 + k * 0.05, y: floorAt + 0.05 + i * 0.003, z: k * 11 + i, k: deck, tilt: k ? 5 : -5, delay: serving ? DEALT - 300 : 0 })));
    s.stock.forEach((c, i) => put(c, false, { x: left + 0.05, y: floorAt - i * 0.003, z: 30 + s.stock.length - i, k: deck, can: drawing, glow: drawing && !i, tag: i ? undefined : String(s.stock.length), delay: serving ? DEALT - 300 : 0 }));
    if (extra >= 0) put(extra, serve > 0, serve ? { x: w / 2 - 0.5, y: h * 0.36, z: 580, k: 1.25, glow: true, slow: 600 } : { x: w / 2 - 0.5 + (extra % 13) * 0.004, y: h * 0.36 - extra * 0.004, z: 0 });
    const room = w - left * 2 - 1.2 - deck, gap = Math.min(0.5, room / Math.max(1, s.floor.length - 1));
    s.floor.forEach((c, i) => put(c, true, { x: left + 1.2 + i * gap, y: floorAt, z: 60 + i, k: deck, tilt: (c % 5) - 2, can: my, glow: drawing || i === s.floor.length - 1 }));
    const side = w / 2 - 0.12;
    rows(s.melds[1 - us], 0.1, top + (wide ? mid : 0) + HEAD, (wide ? side : w) - 0.2, (wide ? middle - mid : half) - HEAD - 0.06, (c, at) => put(c, true, { ...at, can: false, glow: false }), [], s.rules);
    rows(s.melds[us], (wide ? w / 2 + 0.12 : 0) + 0.1, top + (wide ? mid : middle / 2 + mid) + HEAD, (wide ? side : w) - 0.2, (wide ? middle - mid : half) - HEAD - 0.06, (c, at) => put(c, true, at), fit, s.rules);
    s.hands.forEach((all, i) => {
      const at = placeOf(i, mine), cards = all.filter((c) => c !== extra), n = cards.length, late = (k: number) => (serving ? dealtAt((i - s.turn + 4) % 4, k) : 0);
      // The others hold an open fan: how wide it is tells how much is left, as at a real table
      if (at) {
        const one = 0.42, step = Math.min(0.085, ((wide ? left : w / 3) - 0.2 - one) / Math.max(1, n - 1)), long = one + (n - 1) * step;
        return cards.forEach((c, k) => {
          const bend = (k - (n - 1) / 2) * Math.min(1, 14 / n);
          put(c, false, { x: [0, w - 0.08 - long, (w - long) / 2, 0.08][at] + k * step, y: 0.3 + (bend / 7) ** 2 * 0.07, z: 2 + k, k: one, tilt: bend * 1.3, delay: late(k), slow: c === drew ? 850 : undefined });
        });
      }
      const lines = wide ? 1 : n > 24 ? 3 : n > 8 ? 2 : 1, per = Math.ceil(n / lines), rise = lines > 2 ? 0.42 : 0.74;
      inOrder(cards, byRank).forEach((c, k) => {
        const line = Math.floor(k / per), many = Math.min(per, n - line * per), step = Math.min(0.78, (w - 1) / Math.max(1, many - 1)), j = (k % per) - (many - 1) / 2, on = sel.includes(c);
        put(c, true, { x: w / 2 - 0.5 + j * step, y: h - 1.36 - (lines - 1 - line) * rise - (on ? 0.14 : 0), z: 300 + k, delay: late(k), slow: c === drew ? 650 : undefined, can: true, glow: on, fit: blue.includes(c) ? 2 : shiny.includes(c) ? 1 : 0, tilt: j * 0.3, tag: my && s.got.length === 1 && s.got[0] === c ? (ar ? 'جديد' : 'New') : undefined });
      });
    });
    if (won < -1) return out;
    const any = (n: number) => Math.abs(Math.sin(n * 127.1) * 43758.5) % 1;
    if (!mess) {
      // A counted mork is lifted and spread. The hands lie at the bottom, each team on its own side as its melds do, and above them the cards nobody drew, the next one first
      const fell = new Map(beats.slice(0, beat).flatMap((b, n) => (b.c === undefined ? [] : [[b.c, n] as const]))), one = wide ? 0.74 : 0.62, tall = one * 1.36, half = w / 2 - 0.1;
      const sides = [0, 1].map((t) => [...s.hands[t], ...s.hands[t + 2]]), perHand = Math.floor((half - one) / (0.3 * one)) + 1, lines = Math.max(1, ...sides.map((l) => Math.ceil(l.length / perHand)));
      const per = Math.floor((w - one) / (0.36 * one)) + 1, rows = Math.ceil(s.stock.length / per), under = h - tall - (lines - 1) * 0.45 * one - 0.06, high = rows < 2 ? 0 : Math.max(0.4 * one, Math.min(tall + 0.04, (under - tall - (h - low)) / (rows - 1)));
      const point = now?.i === undefined ? undefined : s.melds[now.t][now.i].cards, own = out.filter((l) => point?.includes(NO.get(l.card.id)!)), n = own.length, step = Math.min(0.42, (w - 1.3) / Math.max(1, n - 1)), long = 1.1 + (n - 1) * step;
      const from = Math.min(Math.max(0, own.reduce((x, l) => x + l.x, 0) / n + 0.5 - long / 2), w - long), lift = Math.max(0.3, Math.min(...own.map((l) => l.y)) - 0.3);
      return out.map((l): Laid => {
        const c = NO.get(l.card.id)!, k = point ? point.indexOf(c) : -1;
        if (k >= 0) return { ...l, x: from + k * step, y: lift, z: 800 + k, k: 1.1, tilt: 0, glow: true, can: false, near: undefined, slow: 420 };
        const t = sides.findIndex((x) => x.includes(c)), j = t < 0 ? -1 : sides[t].indexOf(c), i = s.stock.indexOf(c);
        // The own hand is no secret to its owner: it lies there from the start and lights up card by card
        if (j >= 0 && (fell.has(c) || hand.includes(c))) return { card: face(c, true), x: (t === us ? w - half : 0) + (j % perHand) * 0.3 * one, y: h - tall - (lines - 1 - Math.floor(j / perHand)) * 0.45 * one, z: 600 + j, k: one, dim: !fell.has(c), glow: now?.c === c, slow: 600 };
        if (i >= 0 && fell.has(c)) return { card: face(c, true), x: (w - one - (Math.min(per, s.stock.length) - 1) * 0.36 * one) / 2 + (i % per) * 0.36 * one, y: under - tall - (rows - 1 - Math.floor(i / per)) * high, z: 560 + i, k: one, glow: now?.c === c, slow: 480 };
        return { ...l, glow: false, can: false, tag: undefined };
      });
    }
    // Two hands stir the heap: every card turns around the middle, each at its own distance
    return out.map(({ card }, i) => {
      const turn = any(i + 1) * 6.28 + mess * 1.9, far = Math.sqrt(any(i * 3 + mess * 7 + 2));
      return { card, x: w / 2 - 0.5 + Math.cos(turn) * far * Math.min(w / 2 - 0.9, 2.7), y: h * 0.42 - 0.68 + Math.sin(turn) * far * h * 0.24, z: i, k: 0.85, tilt: (any(i + 9) - 0.5) * 300 + mess * 70, slow: 560 };
    });
  };

  const px = (n: number) => `calc(var(--pad) + var(--u) * ${n})`, shift = (plan.top - plan.low) / 2;
  const frame = (ours: boolean): React.CSSProperties => (wide
    ? { top: px(plan.top + plan.mid), bottom: px(plan.low), left: ours ? 'calc(50% + var(--u) * 0.1)' : 'var(--pad)', right: ours ? 'var(--pad)' : 'calc(50% + var(--u) * 0.1)' }
    : { left: 'var(--pad)', right: 'var(--pad)', ...(ours ? { top: `calc(50% + var(--u) * ${shift + plan.mid})`, bottom: px(plan.low) } : { top: px(plan.top), bottom: `calc(50% - var(--u) * ${shift - plan.mid})` }) });
  // The row of the stock and the floor, between the two teams
  const between = wide ? px(plan.top + plan.mid / 2) : `calc(50% + var(--u) * ${shift})`;
  // Who went out, if the deal did not end for lack of cards
  const out = s.phase === 'sum' ? s.hands.findIndex((h) => !h.length) : -1;
  const teams = ar ? ['نحنا', 'هنّن'] : ['Us', 'Them'];
  const bar = (
    <div className="ms-auto flex items-center gap-1.5 text-sm font-extrabold font-num">
      {/* shortcut: every hand open, only while the computer players are being taught; take it out before the game goes to other people */}
      {!f.linked && <button type="button" data-look onClick={() => f.setSheet('look')} aria-label={ar ? 'اكشف الورق' : 'Show all cards'} className="arcade-btn px-2 py-1 rounded-lg">👁️</button>}
      {[us, 1 - us].map((t, i) => (
        <span key={t} className="rounded-lg px-2 py-1 text-xs" style={{ background: `${TEAM[i]}33`, border: `1.5px solid ${TEAM[i]}` }}>{teams[i]} <b className="text-base leading-none" data-team={i} dir="ltr">{s.scores[t] - (counting ? s.gain[t] : 0)}</b></span>
      ))}
      <span className="text-xs opacity-70">{ar ? `للـ ${GOAL}` : `to ${GOAL}`}</span>
    </div>
  );
  const names = ar ? ['المروك', 'ورق منزّل', 'باقي بالإيد', 'ما فتح المرك', 'الفتوح الأخير'] : ['Morks', 'Cards laid', 'Cards held', 'No pack opened', 'Went out'];
  const sums = (t: number) => s.melds[t].map((m) => worth(m, s.rules)).filter(Boolean).sort((a, b) => b - a);
  // Each button lights up in its own colour (index.css)
  const lit = (on: unknown) => (on ? 'arcade-btn-primary' : 'arcade-btn');
  const btn = 'min-w-0 px-0 h-10 rounded-xl font-extrabold text-[13px] sm:text-base whitespace-nowrap flex items-center justify-center disabled:opacity-40 shadow-lg', end = `${teams[0]} ${s.scores[us]} : ${s.scores[1 - us]} ${teams[1]}${s.slam && Math.max(...s.scores) < GOAL ? (ar ? ' · 80 لصفر مرتين ورا بعض' : ' · 80 to 0 twice running') : ''}`;
  return (
    <>
      <FourTable
        f={f} ar={ar} lay={table} need={plan.need} bar={bar} turn={s.turn >= 0 ? [s.turn] : []} onTap={onTap}
        spots={[{ display: 'none' }, { right: 4, top: 3 }, { left: '50%', top: 3, translate: '-50% 0' }, { left: 4, top: 3 }]}
        chip={(i) => <i hidden data-held={s.hands[i].length} />}
      >
        {dealt && [1 - us, us].map((t, i) => (
          <div key={t} data-frame={i} className="absolute rounded-xl pointer-events-none px-2 text-[11px] font-extrabold leading-tight" style={{ ...frame(t === us), border: `1.5px dashed ${TEAM[1 - i]}77`, background: `${TEAM[1 - i]}12`, color: TEAM[1 - i], fontSize: 'max(10px, calc(var(--u) * 0.17))' }}>
            {teams[1 - i]} · {ar ? 'مروك' : 'Morks'} <span className="font-num">{total[t]}</span> · {s.open[t] && s.shut?.[t]?.length ? (ar ? '📦 لسا ما انلعب فيه' : '📦 not played yet') : s.open[t] ? (ar ? (i ? 'فتحنا ✓' : 'فتحوا ✓') : 'Opened ✓') : '📦'}
          </div>
        ))}
        {/* Stuck with a card or two and nothing to open with. Who keeps throwing the card just drawn holds on to a joker, as everybody at the table can see. */}
        {dealt && s.hands.map((_, i) => limps(s, i) && (
          <b key={i} data-limp={i} dir="auto" className="limp" style={{ borderColor: TEAM[Number(i % 2 !== us)], ...[{ insetInline: 0, bottom: px(0.06) }, { right: 4, top: px(0.44) }, { insetInline: 0, top: px(0.44) }, { left: 4, top: px(0.44) }][placeOf(i, mine)] }}>
            {(s.same?.[i] ?? 0) > 1 ? (ar ? 'مقطّش 🃏' : 'Stuck with a joker 🃏') : ar ? 'معرررج 🤕' : 'Limping 🤕'}
          </b>
        ))}
        {drew >= 0 && s.turn !== mine && <b key={s.turns} data-drew={s.turn} dir="auto" className="drew" style={{ borderColor: TEAM[Number(s.turn % 2 !== us)], top: px(0.72), ...[{}, { right: 4 }, { insetInline: 0 }, { left: 4 }][placeOf(s.turn, mine)] }}>{ar ? 'سحب 👇' : 'Draws 👇'}</b>}
        {/* Every button keeps its place and goes dark while it cannot be used: a hand learns where it is. */}
        <div data-bar className={`${won > -2 ? 'hidden' : 'grid'} absolute inset-x-0.5 z-[700] mx-auto max-w-[34rem] grid-cols-[.85fr_repeat(5,1fr)] gap-1 sm:gap-2 pointer-events-none [&>*]:pointer-events-auto`} style={{ bottom: `calc(var(--pad) + var(--u) * ${wide ? 1.54 : 2.24})` }}>
          {/* Shows how the hand is sorted now, in an example and a word, and shines softly when a deal begins */}
          <button type="button" data-sort aria-label={ar ? 'غيّر ترتيب الورق' : 'Sort the other way'} onClick={() => setByRank(!byRank)} className={`arcade-btn ${btn} flex-col leading-none gap-0.5 ${isDealt(s) ? 'hint' : ''}`}>
            <span dir="ltr" className="font-num text-[12px] sm:text-sm">{byRank ? '7 7 7' : '5 6 7'}</span>
            <span className="text-[10px] sm:text-xs">{ar ? (byRank ? 'تكسير' : 'ترتيب') : byRank ? 'Sets' : 'Runs'}</span>
          </button>
          <button type="button" data-draw disabled={!drawing} onClick={() => ask('DRAW')} className={`${lit(drawing)} ${btn}`}>{ar ? 'اسحب' : 'Draw'}</button>
          <button type="button" data-take disabled={!drawing || !s.floor.length} aria-label={ar ? 'لمّ الأرض' : 'Take the floor'} onClick={pickUp} className={`${lit(drawing && s.floor.length)} ${btn}`}>{ar ? 'لمّ' : 'Take'} {s.floor.length || ''}</button>
          <button type="button" data-lay disabled={!can.length} onClick={() => put(can)} className={`${lit(can.length)} ${btn}`}>{ar ? 'نزّل' : 'Lay'}</button>
          <button type="button" data-add disabled={!fit.length} onClick={() => (fit.length > 1 ? tell('اكبس عالتنزيلة اللي بدك ياها ✨', 'Tap the meld you want ✨') : put(adding(fit[0]), fit[0]))} className={`${lit(fit.length)} ${btn}`}>{ar ? 'ركّب' : 'Add'}</button>
          {/* Throwing a card is what ends a turn, so this one always answers */}
          <button type="button" data-toss disabled={!playing} aria-label={ar ? 'زت ورقة وخلّص دورك' : 'Throw a card, end your turn'} onClick={() => (sel.length === 1 ? go('TOSS', sel[0]) : tell(sel.length ? 'لتعطي الدور زت ورقة وحدة بس 👇' : 'اكبس على ورقة من إيدك، وبعدها «زت» 👇', sel.length ? 'To end your turn throw just one card 👇' : 'Tap a card in your hand, then “Throw” 👇'))} className={`${lit(playing)} ${btn}`}>{ar ? 'زت' : 'Throw'}</button>
          {s.turn === mine && <Glass f={f} ar={ar} style={wide ? { left: 'calc(100% + 8px)', bottom: 0 } : { right: 2, bottom: 'calc(100% + 4px)' }} />}
        </div>
        {counting && (
          <div data-rite={beat} className="absolute inset-0 z-[1090] cursor-pointer" onClick={() => setBeat(beats.length + 1)}>
            <div className="absolute left-1/2 -translate-x-1/2 -translate-y-1/2 w-max max-w-[94%] rounded-2xl px-4 py-1.5 text-center text-base sm:text-lg font-extrabold text-white shadow-2xl" style={{ top: between, background: '#10141ff2', border: `2px solid ${now && now.t >= 0 ? TEAM[Number(now.t !== us)] : '#ffd76a'}` }}>
              {!now ? (ar ? 'خلص الدور، تعال نعدّ 🧮' : 'The deal is over, let us count 🧮') : now.t < 0 ? (ar ? 'هيك كان ورق السحب، من الشمال 👀' : 'This is how the stock lay, from the left 👀') : <Tally s={s} ar={ar} who={teams[Number(now.t !== us)]} done={beats.slice(0, beat).filter((b) => b.t === now.t)} />}
              <small className="block text-[11px] font-bold opacity-60">{ar ? 'اكبس لتشوف النتيجة فوراً' : 'Tap for the result'}</small>
            </div>
          </div>
        )}
        {mess > 0 && mess < 5 && (
          <div data-mess className="mess" onClick={() => setMess(5)}>
            <i>🖐️</i><i>🖐️</i>
            <b dir="auto" className="shout" style={{ top: 'calc(42% + var(--u) * 1.7)' }}>{loser === mine ? (ar ? 'نممش يا خسران! 😜' : 'Yours to tidy up, loser! 😜') : ar ? `نممش يا ${nameOf(f, loser, ar)}! 😜` : `Yours to tidy up, ${nameOf(f, loser, ar)}! 😜`}</b>
          </div>
        )}
        {note && s.phase !== 'sum' && <div data-note className="absolute left-1/2 top-[38%] -translate-x-1/2 z-[1150] w-max max-w-[92%] rounded-2xl px-4 py-2 text-center text-sm sm:text-base font-extrabold text-white pointer-events-none shadow-2xl" style={{ background: '#10141fee', border: '1.5px solid #ffd76a', animation: 'victory-pop 260ms both' }}>{note}</div>}
        {grab && (
          <div data-grab={grab.who} className="pack-gone" style={{ '--c': TEAM[Number(grab.t !== us)], '--x': ['50%', '90%', '50%', '10%'][placeOf(grab.who, mine)], '--y': placeOf(grab.who, mine) ? '6%' : '90%' } as React.CSSProperties}>
            <i /><i />
            <div>{[-2, -1, 0, 1, 2].map((k) => <span key={k} className="card-back-pattern" style={{ '--r': `${k * 15}deg` } as React.CSSProperties} />)}</div>
            <b dir="auto">{grab.who === mine ? (ar ? 'المرك صار معك! 🎉' : 'You took the pack! 🎉') : ar ? `المرك صار مع ${nameOf(f, grab.who, ar)}` : `${nameOf(f, grab.who, ar)} took the pack`}<small>{grab.quick && (ar ? 'فتوح سريع ⚡ ' : 'Quick opening ⚡ ')}{grab.who === mine && s.turn === mine ? (ar ? 'الدور لسا معك، كمّل لعب' : 'Still your turn, play on') : <>{teams[Number(grab.t !== us)]} · {ar ? '11 ورقة 📦' : '11 cards 📦'}</>}</small></b>
          </div>
        )}
        {ways && (
          <Middle title={ar ? 'كيف بدك ياها؟' : 'Which way?'}>
            {ways.list.slice(0, 5).map((m, k) => <button key={k} type="button" data-way={k} dir="ltr" onClick={() => go(ways.i === undefined ? 'LAY' : 'ADD', { c: sel, k, i: ways.i })} className="arcade-btn w-full py-2 rounded-xl font-num font-extrabold">{says(m)}</button>)}
            <button type="button" onClick={() => setWays(null)} className="text-xs font-bold opacity-70">{ar ? 'رجوع' : 'Back'}</button>
          </Middle>
        )}
        {s.phase === 'sum' && !(s.winner !== null && read) && !counting && !mess && (peek ? (
          <button type="button" data-back onClick={() => setPeek(false)} className="arcade-btn-primary absolute left-1/2 -translate-x-1/2 -translate-y-1/2 z-[1100] px-4 py-2 rounded-xl text-sm font-extrabold shadow-2xl" style={{ top: px(0.42) }}>{ar ? 'رجّع النتيجة 📋' : 'Back to the result 📋'}</button>
        ) : (
          <Board f={f} ar={ar} onNext={won < 0 && s.winner === null ? undefined : () => setMess(1)} rows={[]} note={
            <>
              <div className="mb-1.5">{redeal(s) ? (ar ? 'ما حدا فتح المرك ولعب فيه: ما بينحسب شي، وبينخلط الورق من جديد 🔀' : 'Nobody opened and played the pack: nothing is counted and the cards are dealt again 🔀') : s.slam ? (ar ? '💥 خبطة! 80 لصفر' : '💥 Slam! 80 to 0') + (s.rules.slam === 1 ? '' : ar ? '. مرة تانية ورا بعض وبتخلص البرتية' : '. Once more in a row wins the game') : out >= 0 ? (ar ? (out === mine ? 'إنت سكّرت الجولة!' : `الجولة تسكّرت مع ${nameOf(f, out, ar)}`) : `${nameOf(f, out, ar)} went out!`) : ar ? 'خلص ورق السحب' : 'The stock is empty'}{out >= 0 && !s.slam && <small className="block text-xs opacity-80" data-out={out}>{ar ? `${out % 2 === us ? 'معنا' : 'معهم'} مروك بـ ${s.parts[out % 2][0]}، منهن مرك نضيف بـ 20` : `${teams[Number(out % 2 !== us)]}: morks for ${s.parts[out % 2][0]}, one of them clean`}</small>}</div>
              {['', ...names].map((n, k) => (!k || (!s.slam && !redeal(s) && (k < 5 || out >= 0))) && (
                <div key={n} data-part={k} className="grid grid-cols-3 items-center text-xs sm:text-sm leading-relaxed font-num" dir={ar ? 'rtl' : 'ltr'}><span className="text-start opacity-80">{n}</span>{[us, 1 - us].map((t, i) => {
                  const p = s.parts[t][k - 1], list = sums(t);
                  return <span key={t} dir={k ? 'ltr' : undefined} style={{ color: TEAM[i] }}>{!k ? teams[i] : <>{p > 0 && '+'}{p}{k === 1 && list.length > 1 && <small className="block opacity-80 leading-tight">{list.join('+')}</small>}</>}</span>;
                })}</div>
              ))}
              {/* Under the column of each team: this deal, what they had before it, and both together */}
              <div data-totals className="mt-1.5 pt-1.5 space-y-0.5 font-num font-extrabold border-t-2 border-current/30" dir={ar ? 'rtl' : 'ltr'}>
                {(s.round > 1 ? [[ar ? 'هالدور' : 'This deal', s.gain], [ar ? 'قبل هالدور' : 'Before', s.scores.map((n, t) => n - s.gain[t])], [ar ? 'المجموع العام' : 'Total', s.scores]] as [string, number[]][] : [[ar ? 'المجموع' : 'Total', s.scores]] as [string, number[]][]).map(([n, of], k, all) => (
                  <div key={n} className={`grid grid-cols-3 items-center ${k === all.length - 1 ? 'text-lg leading-tight' : 'text-sm opacity-90'}`}><span className="text-start text-sm">{n}</span>{[us, 1 - us].map((t, i) => <span key={t} dir="ltr" style={{ color: TEAM[i] }}>{of[t]}</span>)}</div>
                ))}
              </div>
              {won > -2 && <button type="button" data-peek onClick={() => setPeek(true)} className="arcade-btn mt-2 px-4 py-1.5 rounded-xl text-sm font-extrabold">{ar ? 'خبّي اللوحة وشوف الورق 👀' : 'Hide this and see the cards 👀'}</button>}
            </>
          } />
        ))}
      </FourTable>
      {f.sheet === 'look' && !f.linked && <Look s={s} ar={ar} name={(i) => nameOf(f, i, ar)} close={() => f.setSheet(null)} />}
      {f.over && read && f.won && <VictoryOverlay gameId="mork" headline={ar ? 'فزتوا بالمورك!' : 'Your team wins!'} score={s.scores[us]} subline={end} onReplay={() => ask('NEW')} replayLabel={ar ? 'لعبة جديدة' : 'New game'} />}
      {f.over && read && !f.won && <Defeat gameId="mork" headline={ar ? 'راحت عليكم هالمرة' : 'Not this time'} subline={end} onReplay={() => ask('NEW')} />}
    </>
  );
};
