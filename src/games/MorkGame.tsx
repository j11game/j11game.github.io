import React, { useEffect, useMemo, useRef, useState } from 'react';
import { SortAsc } from 'lucide-react';
import type { Language } from '../types/arcade';
import { soundFx } from '../utils/audio';
import { Board, FourTable, Middle, nameOf, placeOf, TEAM, useFour, type FourGame } from '../components/Four';
import type { Laid } from '../components/CardTable';
import { Defeat } from '../components/Defeat';
import { useWide } from '../components/Theater';
import { VictoryOverlay } from '../components/VictoryOverlay';
import { add, adds, ahead, back, barred, draw, fresh, GOAL, isDealt, isMork, joins, JOKER, lay, layouts, MORK_BASE, MORK_RULES, kept, limps, mayLay, moved, newMork, nextDealer, nextMork, redeal, shift, spot, standIns, standsIn, suit, take, think, toss, wild, worth, type Meld, type Mork } from './mork';
import { NAMES, SIGN } from './tricks';

const GAME: FourGame<Mork> = {
  id: 'mork', all: MORK_RULES, base: MORK_BASE,
  fresh: (r) => newMork(r),
  waiting: (s) => (s.turn >= 0 ? [s.turn] : []),
  auto: (s) => (s.phase === 'sum' ? [20000, nextMork] : null),
  think,
  mate: 2,
  // The tin and the last card first. Later, people remember what was thrown: time to see it, and more before the whole floor goes away
  pause: (s, next) => (isDealt(s) ? 7800 : s.got.length > 10 && s.got.every((c) => s.hands.some((h) => h.includes(c))) ? 2400 : s.phase !== 'draw' ? 500 : next.floor.length ? 1300 : 2300),
  act: (s, seat, type, p) => (type === 'DRAW' ? draw(s, seat) : type === 'TAKE' ? take(s, seat) : type === 'LAY' ? lay(s, seat, p?.c, p?.k) : type === 'ADD' ? add(s, seat, p?.i, p?.c, p?.k) : type === 'MOVE' ? shift(s, seat, p) : type === 'TOSS' ? toss(s, seat, p) : s),
  winners: (s) => (s.winner === null ? null : [s.winner, s.winner + 2]),
  partners: () => true,
  dealt: isDealt,
};
const PLACES = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
const face = (c: number, faceUp: boolean): Laid['card'] =>
  c >= JOKER ? { id: `J${c}`, suit: c > JOKER ? 'S' : 'H', value: 0, faceUp } : { id: `${NAMES[suit(c)]}${(spot(c) % 13) + 1}${c > 51 ? 'b' : ''}`, suit: NAMES[suit(c)] as 'S', value: (spot(c) % 13) + 1, faceUp };
const NO = new Map(Array.from({ length: 106 }, (_, c) => [face(c, true).id, c]));

/**
 * The table, in widths of a card. Upright: names, their melds, stock and floor, our melds, buttons, hand.
 * Lying: names, stock and floor, both teams side by side, buttons, hand. The frames below use the same numbers.
 */
const PLAN = { tall: { need: [6.2, 8.6] as [number, number], top: 0.95, low: 2.86, mid: 0.62 }, wide: { need: [10.5, 6.35] as [number, number], top: 0.97, low: 2.16, mid: 1.2 } };
const STEP = 0.36, HEAD = 0.3;

/** Melds in rows, as big as the frame allows */
function rows(melds: Meld[], x: number, y: number, w: number, h: number, add: (c: number, at: Omit<Laid, 'card'>) => void, fit: number[], rules: Mork['rules']) {
  for (let k = 0.88; ; k -= 0.04) {
    const at: [number, number][] = [];
    let left = 0, line = 0;
    for (const m of melds) {
      const wide = k * (1 + (m.cards.length - 1) * STEP);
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
      add(c, { x: x + at[i][0] + n * STEP * k, y: y + at[i][1] * pitch, z: 60 + at[i][1] * 20 + n, k, can: fit.includes(i), glow: fit.includes(i), tag: m.suit >= 0 && standsIn(m, n) ? PLACES[m.at + n] : undefined, mark: last && (isMork(m) || soon) ? String(soon || worth(m, rules)) : undefined, near: last && soon ? near : undefined });
    }));
    return;
  }
}
/** A run reads without a stumble: the second of two equal cards stands behind its suit */
const inOrder = (hand: number[], byRank: boolean) => {
  const key = (c: number) => (wild(c) ? 900 + c : byRank ? spot(c) * 4 + suit(c) : suit(c) * 40 + spot(c) + (c > 51 && hand.includes(c - 52) ? 20 : 0));
  return [...hand].sort((a, b) => key(a) - key(b));
};
const says = (m: Meld) => m.cards.map((c, i) => (c >= JOKER ? '★' : PLACES[spot(c)] + SIGN[suit(c)]) + (standsIn(m, i) && m.suit >= 0 ? `=${PLACES[m.at + i]}` : '')).join('  ');

export const MorkGame: React.FC<{ lang: Language }> = ({ lang }) => {
  const ar = lang === 'ar', f = useFour(GAME), { state: s, mine, ask, dealt } = f, us = mine % 2, hand = s.hands[mine];
  const wide = useWide('(min-aspect-ratio: 1/1)'), plan = wide ? PLAN.wide : PLAN.tall;
  const [picked, setPicked] = useState<number[]>([]), [byRank, setByRank] = useState(false), [ways, setWays] = useState<{ list: Meld[]; i?: number } | null>(null);
  const [note, setNote] = useState(''), taught = useRef(false), [grab, setGrab] = useState<{ who: number; t: number; quick: boolean } | null>(null), [slap, setSlap] = useState<number[]>([]);
  const sel = picked.filter((c) => hand.includes(c)), my = s.turn === mine && dealt, drawing = my && s.phase === 'draw', playing = my && s.phase === 'play', free = dealt && mayLay(s, mine);
  const adding = (i: number) => adds(s.melds[us][i], sel, s.rules.swap !== 0), fit = free && sel.length ? s.melds[us].flatMap((_, i) => (adding(i).length ? [i] : [])) : [], can = free ? layouts(sel) : [];
  const tell = (a: string, e: string) => setNote(ar ? a : e);

  useEffect(() => {
    if (!note) return;
    const t = window.setTimeout(() => setNote(''), 3200);
    return () => window.clearTimeout(t);
  }, [note]);
  useEffect(() => {
    if (!grab) return;
    const t = window.setTimeout(() => setGrab(null), 2700);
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
  // The last card of the deal is turned over for all to see, and then it goes to whoever begins
  const fresh15 = dealt && isDealt(s) && !f.sheet, [shown, setShown] = useState(0), extra = isDealt(s) ? s.hands[s.lead].at(-1)! : -1, last = shown < 2 ? extra : -1;
  useEffect(() => {
    setShown(0);
    if (!fresh15) return;
    const t = [window.setTimeout(() => {
      setShown(1);
      soundFx.playCardFlip();
      soundFx.tune(s.pet ? [659, 784, 1047] : [587, 784], 0.1, 'marimba', 0.2);
    }, 2400), window.setTimeout(() => (setShown(2), soundFx.swoop(600, 260, 0.6, 0.12, 0, 2)), 6600)];
    return () => t.forEach((n) => window.clearTimeout(n));
  }, [fresh15]);
  // Somebody won the deal: a look at the table, then the winners mess up all the cards and leave them to the loser
  const won = dealt && s.phase === 'sum' && !redeal(s) ? s.winner ?? ahead(s) : -1, [mess, setMess] = useState(0), messy = won >= 0 && mess < 5;
  const loser = s.winner === null ? nextDealer(s) : won === us ? (mine + 1) % 4 : mine;
  useEffect(() => {
    setMess(0);
    if (won < 0) return;
    const t = [1, 2, 3, 4, 5].map((k) => window.setTimeout(() => {
      setMess((m) => Math.max(m, k));
      if (k < 5) [0, 90, 180, 300].forEach((ms) => window.setTimeout(() => soundFx.playCardFlip(), ms));
      if (k === 2) soundFx.tune(won === us ? [784, 659, 784, 659, 1047] : [392, 330, 392, 330, 262], 0.11, 'brass', 0.16);
    }, 1400 + (k - 1) * 560));
    return () => t.forEach((n) => window.clearTimeout(n));
  }, [won]);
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
    if (s.phase === 'play' && s.turn !== mine && old.floor > 0 && !s.floor.length) tell(`الأرض صارت مع ${nameOf(f, s.turn, ar)}: ${old.floor}`, `${nameOf(f, s.turn, ar)} took the floor: ${old.floor}`);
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
      else if (s.open[us]) tell('لتخلّصوا ورقكم لازم مروك بـ 40، منهن 20 سيري نضيف', 'To finish you need morks for 40, one of them a clean run (20)');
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

  const table = (w: number, h: number): Laid[] => {
    const out: Laid[] = [], put = (c: number, up: boolean, at: Omit<Laid, 'card'>) => void out.push({ card: face(c, up), ...at, ...(slap.includes(c) && { slap: c === slap.at(-1) ? 2 : 1, z: 560 + at.z }) });
    if (!dealt) return Array.from({ length: 106 }, (_, c) => ({ card: face(c, false), x: w / 2 - 0.5 + (c % 13) * 0.004, y: h * 0.36 - c * 0.004, z: c }));
    const start = isDealt(s), { top, low, mid } = plan, middle = h - top - low, half = middle / 2 - mid, deck = 0.82, left = wide ? 2.1 : 0, floorAt = wide ? top - 0.05 : top + middle / 2 - mid + 0.07;
    // Stock, the two packs under it, and the floor: all of it can be seen, because all of it is taken
    s.packs.forEach((p, k) => p.forEach((c, i) => put(c, false, { x: left + 0.12 + k * 0.05, y: floorAt + 0.05 + i * 0.003, z: k * 11 + i, k: deck, tilt: k ? 5 : -5 })));
    s.stock.forEach((c, i) => put(c, false, { x: left + 0.05, y: floorAt - i * 0.003, z: 30 + s.stock.length - i, k: deck, can: drawing, glow: drawing && !i, tag: i ? undefined : String(s.stock.length) }));
    const room = w - left * 2 - 1.2 - deck, gap = Math.min(0.5, room / Math.max(1, s.floor.length - 1));
    s.floor.forEach((c, i) => put(c, true, { x: left + 1.2 + i * gap, y: floorAt, z: 60 + i, k: deck, tilt: (c % 5) - 2, can: my, glow: drawing || i === s.floor.length - 1 }));
    const side = w / 2 - 0.12;
    rows(s.melds[1 - us], 0.1, top + (wide ? mid : 0) + HEAD, (wide ? side : w) - 0.2, (wide ? middle - mid : half) - HEAD - 0.06, (c, at) => put(c, true, { ...at, can: false, glow: false }), [], s.rules);
    rows(s.melds[us], (wide ? w / 2 + 0.12 : 0) + 0.1, top + (wide ? mid : middle / 2 + mid) + HEAD, (wide ? side : w) - 0.2, (wide ? middle - mid : half) - HEAD - 0.06, (c, at) => put(c, true, at), fit, s.rules);
    if (last >= 0) put(last, shown > 0, { x: w / 2 - (shown ? 0.85 : 0.5), y: h * 0.4 - (shown ? 1.16 : 0.68), z: 580, k: shown ? 1.7 : 1, glow: shown > 0, slow: 620 });
    s.hands.forEach((all, i) => {
      const cards = all.filter((c) => c !== last), at = placeOf(i, mine), n = cards.length;
      // The others hold an open fan: how wide it is tells how much is left, as at a real table
      if (at) {
        const one = 0.42, step = Math.min(0.085, ((wide ? left : w / 3) - 0.2 - one) / Math.max(1, n - 1)), long = one + (n - 1) * step;
        return cards.forEach((c, k) => {
          const bend = (k - (n - 1) / 2) * Math.min(1, 14 / n);
          put(c, false, { x: [0, w - 0.08 - long, (w - long) / 2, 0.08][at] + k * step, y: 0.3 + (bend / 7) ** 2 * 0.07, z: 2 + k, k: one, tilt: bend * 1.3, delay: start && c !== extra ? 60 * at + k * 40 : 0, slow: c === extra ? 900 : undefined });
        });
      }
      const lines = wide ? 1 : n > 24 ? 3 : n > 8 ? 2 : 1, per = Math.ceil(n / lines), rise = lines > 2 ? 0.42 : 0.74;
      inOrder(cards, byRank).forEach((c, k) => {
        const line = Math.floor(k / per), many = Math.min(per, n - line * per), step = Math.min(0.78, (w - 1) / Math.max(1, many - 1)), j = (k % per) - (many - 1) / 2, on = sel.includes(c);
        put(c, true, { x: w / 2 - 0.5 + j * step, y: h - 1.36 - (lines - 1 - line) * rise - (on ? 0.14 : 0), z: 300 + k, delay: start && c !== extra ? k * 40 : 0, slow: c === extra ? 900 : undefined, can: true, glow: on, fit: blue.includes(c) ? 2 : shiny.includes(c) ? 1 : 0, tilt: j * 0.3, tag: c === extra || (my && s.got.length === 1 && s.got[0] === c) ? (ar ? 'جديد' : 'New') : undefined });
      });
    });
    if (won < 0 || !mess) return out;
    // Two hands stir the heap: every card turns around the middle, each at its own distance
    const any = (n: number) => Math.abs(Math.sin(n * 127.1) * 43758.5) % 1;
    return out.map(({ card }, i) => {
      const turn = any(i + 1) * 6.28 + mess * 1.9, far = Math.sqrt(any(i * 3 + mess * 7 + 2));
      return { card, x: w / 2 - 0.5 + Math.cos(turn) * far * Math.min(w / 2 - 0.9, 2.7), y: h * 0.42 - 0.68 + Math.sin(turn) * far * h * 0.24, z: i, k: 0.85, tilt: (any(i + 9) - 0.5) * 300 + mess * 70, slow: 560 };
    });
  };

  const px = (n: number) => `calc(var(--pad) + var(--u) * ${n})`, shift = (plan.top - plan.low) / 2;
  const frame = (ours: boolean): React.CSSProperties => (wide
    ? { top: px(plan.top + plan.mid), bottom: px(plan.low), left: ours ? 'calc(50% + var(--u) * 0.1)' : 'var(--pad)', right: ours ? 'var(--pad)' : 'calc(50% + var(--u) * 0.1)' }
    : { left: 'var(--pad)', right: 'var(--pad)', ...(ours ? { top: `calc(50% + var(--u) * ${shift + plan.mid})`, bottom: px(plan.low) } : { top: px(plan.top), bottom: `calc(50% - var(--u) * ${shift - plan.mid})` }) });
  // Who went out, if the deal did not end for lack of cards
  const out = s.phase === 'sum' ? s.hands.findIndex((h) => !h.length) : -1;
  const teams = ar ? ['نحنا', 'هنّن'] : ['Us', 'Them'];
  const bar = (
    <div className="ms-auto flex items-center gap-1.5 text-sm font-extrabold font-num">
      {[us, 1 - us].map((t, i) => (
        <span key={t} className="rounded-lg px-2 py-1 text-xs" style={{ background: `${TEAM[i]}33`, border: `1.5px solid ${TEAM[i]}` }}>{teams[i]} <b className="text-base leading-none" data-team={i} dir="ltr">{s.scores[t]}</b></span>
      ))}
      <span className="text-xs opacity-70">{ar ? `للـ ${GOAL}` : `to ${GOAL}`}</span>
    </div>
  );
  const names = ar ? ['المروك', 'ورق منزّل', 'باقي بالإيد', 'ما أخد مركه'] : ['Morks', 'Cards laid', 'Cards held', 'No pack taken'];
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
        {/* Every button keeps its place and goes dark while it cannot be used: a hand learns where it is. */}
        <div data-bar className="absolute inset-x-0.5 z-[700] mx-auto max-w-[34rem] grid grid-cols-[.6fr_repeat(5,1fr)] gap-1 sm:gap-2 pointer-events-none [&>*]:pointer-events-auto" style={{ bottom: `calc(var(--pad) + var(--u) * ${wide ? 1.54 : 2.24})` }}>
          <button type="button" data-sort aria-label={ar ? 'رتّب الورق' : 'Sort'} onClick={() => setByRank(!byRank)} className={`arcade-btn ${btn}`}>{byRank ? '7 7' : <SortAsc className="w-4 h-4" />}</button>
          <button type="button" data-draw disabled={!drawing} onClick={() => ask('DRAW')} className={`${lit(drawing)} ${btn}`}>{ar ? 'اسحب' : 'Draw'}</button>
          <button type="button" data-take disabled={!drawing || !s.floor.length} aria-label={ar ? 'لمّ الأرض' : 'Take the floor'} onClick={pickUp} className={`${lit(drawing && s.floor.length)} ${btn}`}>{ar ? 'لمّ' : 'Take'} {s.floor.length || ''}</button>
          <button type="button" data-lay disabled={!can.length} onClick={() => put(can)} className={`${lit(can.length)} ${btn}`}>{ar ? 'نزّل' : 'Lay'}</button>
          <button type="button" data-add disabled={!fit.length} onClick={() => (fit.length > 1 ? tell('اكبس عالتنزيلة اللي بدك ياها ✨', 'Tap the meld you want ✨') : put(adding(fit[0]), fit[0]))} className={`${lit(fit.length)} ${btn}`}>{ar ? 'ركّب' : 'Add'}</button>
          {/* Throwing a card is what ends a turn, so this one always answers */}
          <button type="button" data-toss disabled={!playing} aria-label={ar ? 'زت ورقة وخلّص دورك' : 'Throw a card, end your turn'} onClick={() => (sel.length === 1 ? go('TOSS', sel[0]) : tell(sel.length ? 'لتعطي الدور زت ورقة وحدة بس 👇' : 'اكبس على ورقة من إيدك، وبعدها «زت» 👇', sel.length ? 'To end your turn throw just one card 👇' : 'Tap a card in your hand, then “Throw” 👇'))} className={`${lit(playing)} ${btn}`}>{ar ? 'زت' : 'Throw'}</button>
        </div>
        {/* Whoever deals is told to soften his hands first, with the blue tin everybody knows */}
        {isDealt(s) && !f.sheet && (
          <div key={s.hands[0].join()} data-tin className="tin">
            <i>NIVEA</i>
            <b dir="auto">{s.dealer === mine ? (ar ? 'طرّي إيدك! 🤲' : 'Soften your hands! 🤲') : ar ? `طرّي إيدك يا ${nameOf(f, s.dealer, ar)}! 🤲` : `Soften your hands, ${nameOf(f, s.dealer, ar)}! 🤲`}</b>
          </div>
        )}
        {last >= 0 && shown > 0 && (
          <b data-pet dir="auto" className="shout" style={{ top: 'calc(40% + var(--u) * 1.5)' }}>
            {s.pet ? (s.lead === mine ? (ar ? 'زت يا مدلل! 👑' : 'Throw, you spoiled one! 👑') : ar ? `زت يا مدلل يا ${nameOf(f, s.lead, ar)}! 👑` : `Throw, ${nameOf(f, s.lead, ar)}, you spoiled one! 👑`) : s.lead === mine ? (ar ? 'زت، إنت بتبلّش! 👇' : 'You begin. Throw! 👇') : ar ? `زت يا ${nameOf(f, s.lead, ar)}! 👆` : `Throw, ${nameOf(f, s.lead, ar)}! 👆`}
            {/* Why this one, and what to do now */}
            <small>{s.pet ? (ar ? 'الربحان بالدور الماضي بياخد هالورقة زيادة وبيبلّش' : 'The winner of the last deal gets this extra card and begins') : ar ? 'اللي بياخد هالورقة الزيادة بيبلّش' : 'Whoever gets this extra card begins'}{s.lead === mine && (ar ? '. زت أي ورقة من إيدك 👇' : '. Throw any card of your hand 👇')}</small>
          </b>
        )}
        {messy && mess > 0 && (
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
        {s.phase === 'sum' && s.winner === null && !messy && (
          <Board f={f} ar={ar} rows={[us, 1 - us].map((t, i) => [teams[i], s.gain[t], s.scores[t], TEAM[i]])} note={
            <>
              <div className="mb-1.5">{redeal(s) ? (ar ? 'ما حدا فتح المرك ولعب فيه: ما بينحسب شي، وبينخلط الورق من جديد 🔀' : 'Nobody opened and played the pack: nothing is counted and the cards are dealt again 🔀') : s.slam ? (ar ? '💥 خبطة! 80 لصفر' : '💥 Slam! 80 to 0') + (s.rules.slam === 1 ? '' : ar ? '. مرة تانية ورا بعض وبتخلص البرتية' : '. Once more in a row wins the game') : out >= 0 ? (ar ? (out === mine ? 'إنت سكّرت الجولة!' : `الجولة تسكّرت مع ${nameOf(f, out, ar)}`) : `${nameOf(f, out, ar)} went out!`) : ar ? 'خلص ورق السحب' : 'The stock is empty'}{out >= 0 && !s.slam && <small className="block text-xs opacity-80" data-out={out}>{ar ? `${out % 2 === us ? 'معنا' : 'معهم'} مروك بـ ${s.parts[out % 2][0]}، منهن 20 سيري` : `${teams[Number(out % 2 !== us)]}: morks for ${s.parts[out % 2][0]}, one of them a clean run`}</small>}</div>
              {!s.slam && !redeal(s) && names.map((n, k) => (
                <div key={n} className="grid grid-cols-3 text-xs font-num" dir={ar ? 'rtl' : 'ltr'}><span className="text-start opacity-75">{n}</span>{[us, 1 - us].map((t, i) => <span key={t} dir="ltr" style={{ color: TEAM[i] }}>{s.parts[t][k]}</span>)}</div>
              ))}
            </>
          } />
        )}
      </FourTable>
      {f.over && !messy && f.won && <VictoryOverlay gameId="mork" headline={ar ? 'فزتوا بالمورك!' : 'Your team wins!'} score={s.scores[us]} subline={end} onReplay={() => ask('NEW')} replayLabel={ar ? 'لعبة جديدة' : 'New game'} />}
      {f.over && !messy && !f.won && <Defeat gameId="mork" headline={ar ? 'راحت عليكم هالمرة' : 'Not this time'} subline={end} onReplay={() => ask('NEW')} />}
    </>
  );
};
