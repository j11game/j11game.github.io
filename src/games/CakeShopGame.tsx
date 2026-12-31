import React, { useEffect, useReducer, useRef } from 'react';
import { ChevronsRight, Coins, Hammer, Home, Pause, Play, RotateCcw, Star, Users } from 'lucide-react';
import { Language } from '../types/arcade';
import { soundFx } from '../utils/audio';
import { btManager } from '../utils/bluetooth';
import { useLink } from '../hooks/useLink';
import { loadGameState, saveGameState, recordGameStats, sandbox } from '../utils/storage';
import { BALL, BOX, CONE, Sparks, TUBE, hex, type Look, type Vec3 } from '../engine/stage';
import { LevelPicker, StageBanner, useStage } from '../engine/useStage';
import {
  BIN, CAT, COOKS, CREAM, DAYS, DECOR, ENTER, GOODS, GUEST, KETTLE, OVEN, OVENS, PEOPLE, DARK, RICH, ROBOT, SHELF, SIZE, TEA, TOP, TV, advise, ask, bakeTime, chainFor, eventOf, glide, goalsOf, kindOf, menuOf, newShop, offers, oldProg, owed, pet, placeOf, planOf, priceOf, prizeOf, seatsOf, small, solved, step, stray, taskOf, type Prog, type Shop,
} from '../engine/bakery';
import { CREAMS, PLACES, catAt, drawBar, drawBin, drawCake, drawCup, drawDecor, drawJar, drawKettle, drawOven, drawPot, drawRoom, drawShelf, styleOf } from '../engine/bakeryArt';
import { drawCat, drawPerson, warm } from '../engine/people';

const ID = 'cake_shop', GOLD = hex('#ffc22e'), RED = hex('#ff3b30'), GREEN = hex('#3ee07a'), PINK = hex('#ff6fa8'), BLUE = hex('#43b5ff');
/** Keys of a computer, in the order the things stand there */
const KEYS: Record<number, string> = { [OVEN]: '1234', [CREAM]: 'QWER', [TOP]: 'ASDF', [GUEST]: 'ZXCVB', [SHELF]: 'NMHJ', [TEA]: 'T', [BIN]: 'G' };

/** The cooks to choose from, and why something did not work, as in the rules */
const FACES = [['👩‍🍳', 'لولو', 'Lulu'], ['🧔', 'أبو العبد', 'Abu Abed'], ['👵', 'تيتا', 'Teta'], ['👦', 'سامي', 'Sami'], ['👳‍♂️', 'بو سعود', 'Bu Saud']];
/** How high the cooks speak */
const TALK = [380, 110, 270, 460, 140];
const WHY = [['', ''], ['استنى الفرن ⏳', 'Wait for the oven ⏳'], ['خود كيكة من الفرن أول', 'Take a cake first'], ['الكريمة أول', 'Cream first'], ['لسا ناقصها شي', 'Not finished yet'], ['إيديك مليانين', 'Hands are full'], ['لسا عم يغلي', 'Still brewing']];
const COACH: Record<string, [string, string]> = {
  bake: ['👇 اكبس الفرن أبو نفس الشكل لتخبز', '👇 Tap the oven with the same shape to bake'],
  wait: ['⏳ استنى شوي… بس تصير الدائرة خضرا بتكون جاهزة', '⏳ Wait… it is ready when the ring turns green'],
  take: ['✅ جاهزة! اكبس الفرن مرة تانية وخدها', '✅ Ready! Tap the oven again and take it'],
  [CREAM]: ['🍦 حط لون الكريمة اللي بالصورة', '🍦 Add the cream from the picture'],
  [TOP]: ['🍒 وهلأ الزينة اللي بالصورة', '🍒 Now the topping from the picture'],
  [GUEST]: ['🤲 سلّمها للزبون', '🤲 Give it to the guest'],
  [SHELF]: ['⏸ ما حدا طالبها؟ لا تكبها! حطها عالصينية', '⏸ Nobody wants it? Keep it on a tray'],
  [BIN]: ['🗑 الصواني مليانة، كبّها', '🗑 The trays are full, throw it away'],
};

/** Special days and little tasks, as in the rules */
const EVENTS = [['', ''], ['👑 ضيوف الشرف', '👑 Guests of honour'], ['🏃 ساعة زحمة', '🏃 Rush hour'], ['🕯 انقطعت الكهربا', '🕯 Lights out'], ['💝 يوم الكرم', '💝 Generous day']];
const taskText = (day: number, ar: boolean) => {
  const n = chainFor(day);
  return [[`ولا زبون يزعل`, 'Nobody leaves angry'], [`${n} زباين ورا بعض`, `${n} happy guests in a row`], ['ولا كيكة بالزبالة', 'Nothing in the bin'], ['دلّل القطة 3 مرات', 'Pet the cat 3 times']][taskOf(day)]?.[ar ? 0 : 1];
};

interface Save { v: 1; solo: Prog; duo: Prog; look: number }
interface Word { text: string; x: number; y: number; z: number; t: number; color: string; size: number }
const PIH = Math.PI / 2, smooth = (k: number) => k * k * (3 - 2 * k);

/** Between two guests */
const gapOf = (s: Shop, tall: boolean) => (tall ? Math.min(2.6, 9.3 / seatsOf(s)) : Math.min(3, 11.2 / seatsOf(s)));
/** On tall screens the trays stand in the last row, right under the thumb */
const lastRow = (m: { tops: number[] }) => (m.tops.length ? 8.3 : 5.8);
/** Where a thing stands, and where the cook stands to use it. Tall screens have rows, wide ones a line. */
function spotAt(s: Shop, spot: number, tall: boolean): { x: number; z: number; cx: number; cz: number } {
  const kind = kindOf(spot), i = spot % 10, m = menuOf(s.day);
  if (kind === GUEST) {
    const x = (i - (seatsOf(s) - 1) / 2) * gapOf(s, tall);
    return { x, z: -3.8, cx: x, cz: -1.55 };
  }
  const shelves = s.shelf.length, tea = s.p.up[KETTLE] ? 1 : 0;
  if (kind >= SHELF) {
    if (!tall) {
      const x = kind === SHELF ? -6.35 - i * 1.26 : kind === TEA ? 6.4 : 6.4 + tea * 1.5;
      return { x, z: -2.6, cx: x, cz: -1.45 };
    }
    const n = shelves + tea + 1, at = kind === SHELF ? i : kind === TEA ? shelves : n - 1, x = (at - (n - 1) / 2) * Math.min(1.9, 9 / n), z = lastRow(m);
    return { x, z, cx: x, cz: z - 1.1 };
  }
  const list = [m.shapes, m.creams, m.tops], row = kind - OVEN;
  if (tall) {
    const n = list[row].length, x = (i - (n - 1) / 2) * Math.min(2.9, 8.8 / n), z = 0.8 + row * 2.5;
    return { x, z, cx: x, cz: z - 1.15 };
  }
  const all = list.reduce((a, l) => a + l.length, 0), gap = 0.3, wide = Math.min(2, 18.1 / all), before = list.slice(0, row).reduce((a, l) => a + l.length, 0) + i;
  const x = (before - (all - 1) / 2) * wide + (row - (m.tops.length ? 1 : 0.5)) * gap;
  return { x, z: 2.7, cx: x, cz: 1.5 };
}
const allSpots = (s: Shop) => {
  const m = menuOf(s.day), of = (kind: number, n: number) => Array.from({ length: n }, (_, i) => kind * 10 + i);
  return [...of(OVEN, m.shapes.length), ...of(CREAM, m.creams.length), ...of(TOP, m.tops.length), ...of(SHELF, s.shelf.length), ...of(TEA, s.p.up[KETTLE] ? 1 : 0), ...of(BIN, 1)];
};

export const CakeShopGame: React.FC<{ lang: Language }> = ({ lang }) => {
  const ar = lang === 'ar', link = useLink(), linked = link.connected && !sandbox.play, host = !linked || link.me === 1, me = host ? 0 : 1;
  const [, draw] = useReducer((x: number) => x + 1, 0);
  const save = useRef<Save>(null as unknown as Save);
  if (!save.current) {
    const s = loadGameState<Partial<Save>>(ID);
    save.current = { v: 1, solo: oldProg(s?.solo), duo: oldProg(s?.duo), look: s?.look || 0 };
  }
  const shop = useRef<Shop>(null as unknown as Shop), cookX = useRef(0), chat = useRef(new Map<number, [number, number]>()), chosen = useRef(0);
  /** A shop with the cooks both players chose */
  const fresh = (p: Prog, duo = false, phase: Shop['phase'] = 'ready') => {
    chat.current.clear();
    const now = newShop(p, duo, phase), was = shop.current?.looks[1];
    now.looks = [save.current.look, was ?? (save.current.look + 1) % COOKS];
    return now;
  };
  if (!shop.current) shop.current = fresh(save.current.solo);
  const heard = useRef(-1), shown = useRef(''), sent = useRef({ t: 0, count: -1, phase: '' }), banner = useRef(0), total = useRef(0);
  const sparks = useRef(new Sparks()), words = useRef<Word[]>([]), marks = useRef<[number, number, number, number][]>([]), over = useRef(-1), zoom = useRef(1), tick = useRef(0), coach = useRef(''), idle = useRef(0), market = useRef(false);
  const role = useRef({ linked, host, me });
  role.current = { linked, host, me };

  const share = () => {
    if (!role.current.linked || !role.current.host) return;
    sent.current = { t: 0, count: shop.current.count, phase: shop.current.phase };
    btManager.send({ game: ID, type: 'SHOP', payload: shop.current });
  };
  const keep = () => role.current.host && saveGameState(ID, save.current);

  /** All that can be asked for. It happens on the host's device, whoever asks. */
  const run = (type: string, v: number, who: number) => {
    const s = shop.current, { p } = s, open = (phase: Shop['phase']) => {
      shop.current = fresh(p, s.duo, phase);
      market.current = false;
      shop.current.count = s.count;
      if (phase === 'play') banner.current++;
    };
    if (type === 'ask') ask(s, who, v);
    else if (type === 'pet') pet(s, who);
    else if (type === 'look') {
      s.looks[who] = v;
      if (!who) save.current.look = v;
    } else if (type === 'gift') {
      if (!owed(p) || !offers(p).includes(v)) return;
      p.decor[v]++;
      soundFx.tune([659, 880, 1109, 1319, 1760], 0.07, 'bell', 0.2);
    }
    else if (type === 'pause') s.phase = s.phase === 'play' ? 'pause' : s.phase === 'pause' ? 'play' : s.phase;
    else if (type === 'buy') {
      const cost = priceOf(v, p.up[v]);
      if (s.phase === 'play' || s.phase === 'pause' || p.coins < cost || p.up[v] >= GOODS[v].most) return;
      p.coins -= cost;
      p.up[v]++;
      soundFx.tune([784, 1047, 1319, 1568], 0.06, 'bell', 0.2);
      if (s.phase === 'ready') {
        open('ready');
        market.current = true;
      }
    } else {
      if (type === 'pick') p.day = Math.max(1, Math.min(p.reached, v));
      if (type === 'next') p.day = Math.min(p.reached, s.day + 1);
      open(type === 'go' || type === 'next' ? 'play' : 'ready');
      if (type === 'go' || type === 'next') soundFx.playMatch();
    }
    if (type !== 'ask' && type !== 'pet') {
      keep();
      share();
    }
    draw();
  };
  const doing = useRef(run);
  doing.current = run;
  const please = (type: string, v = 0) => {
    if (role.current.host) return run(type, v, 0);
    btManager.send({ game: ID, type, payload: v });
    // Seen at once here too; the host's answer comes a moment later
    if (type === 'ask') ask(shop.current, 1, v);
    if (type === 'look') {
      save.current.look = shop.current.looks[1] = v;
      saveGameState(ID, save.current);
    }
  };

  // Two linked devices share one shop: the host's phone runs it
  useEffect(() => {
    if (!linked) {
      if (shop.current.duo) {
        shop.current = fresh(save.current.solo);
        heard.current = 0;
        draw();
      }
      return;
    }
    shop.current = fresh(save.current.duo, true);
    heard.current = host ? 0 : -1;
    draw();
    const off = btManager.listen(ID, ({ type, payload }) => {
      if (type === 'SHOP') {
        if (role.current.host) return;
        const was = shop.current, now = payload as Shop;
        if (was.phase !== 'play' && now.phase === 'play' && was.phase !== 'pause') banner.current++;
        if (heard.current < 0 || now.count < heard.current) heard.current = now.count;
        shop.current = now;
      } else if (type === 'HELLO') share();
      else if (role.current.host) doing.current(type, Number(payload) || 0, 1);
    });
    if (host) share();
    else {
      btManager.send({ game: ID, type: 'HELLO' });
      please('look', save.current.look);
    }
    return off;
  }, [linked, host]);

  const s = shop.current;
  useEffect(() => {
    soundFx.cafe(s.phase === 'play' ? placeOf(s.day) : -1);
    if (s.phase !== 'play') soundFx.oven(0);
    if (s.phase !== 'end') return;
    keep();
    if (sandbox.play) {
      // Against a friend or in a demo the next day opens by itself
      const id = window.setTimeout(() => {
        total.current += shop.current.money;
        shop.current.p.reached = Math.max(shop.current.p.reached, Math.min(DAYS, shop.current.day + 1));
        run('next', 0, 0);
      }, 2200);
      return () => window.clearTimeout(id);
    }
    recordGameStats(ID, s.duo ? 0 : s.money, s.got > 0);
    if (s.got) {
      soundFx.playGameFanfare(ID);
      for (let i = 0; i < s.got; i++) soundFx.tune([1047 * (1 + i * 0.25), 1568 * (1 + i * 0.25)], 0.06, 'bell', 0.22, 0.5 + i * 0.35);
    } else soundFx.playGameOver();
  }, [s.phase, s.day, s.duo]);
  useEffect(() => () => {
    soundFx.cafe(-1);
    soundFx.oven(0);
  }, []);

  /** What just happened, to hear and to see */
  const tell = (k: string, at: { x: number; z: number }, v: number, who: number, spot: number) => {
    const y = spot < 10 ? 2.6 : 1.7, burst = (n: number, c: Vec3, speed = 5) => sparks.current.burst(at.x, y, at.z, n, speed, 0.26, c, 0.7);
    const word = (text: string, color: string, size = 0.7) => words.current.push({ text, x: at.x, y: y + 0.6, z: at.z, t: 0, color, size });
    const mine = who === me, by = spot < 10 ? shop.current.guests.find((b) => b.seat === spot % 10) : null, voice = by ? PEOPLE[by.who].voice * (0.93 + (by.id % 5) * 0.04) : 200;
    if (k === 'in') {
      soundFx.tune([1319, 1047], 0.09, 'bell', 0.07);
      soundFx.voice(voice, 0, ENTER);
    }
    if (k === 'bake' || k === 'take') soundFx.door(k === 'bake');
    if (k === 'ding') {
      soundFx.ding();
      burst(16, GREEN);
      word(ar ? 'جاهزة!' : 'Ready!', '#9dffbe', 0.85);
    }
    if (k === 'put') soundFx.playMove();
    if (k === 'cat') {
      soundFx.meow();
      if (v) {
        burst(12, PINK);
        word('❤', '#ff8fb0', 0.9);
      }
    }
    if (k === 'cream') {
      burst(14, CREAMS[v]);
      soundFx.whip();
      soundFx.tune([[523, 659, 784], [392, 494, 587], [587, 740, 880], [440, 554, 659], [494, 622, 740]][v] || [523], 0.06, 'marimba', 0.1, 0.1);
    }
    if (k === 'top') {
      burst(12, GOLD);
      soundFx.tune([1047, 1319, 1568], 0.045, 'marimba', 0.2);
    }
    if (k === 'pay') {
      burst(34, GOLD, 8);
      word(`+${v}`, '#ffe27a', 1);
      soundFx.cash();
      soundFx.voice(voice, 1, 0.25);
    }
    if (k === 'tea') {
      burst(10, GREEN);
      word('❤', '#ff8fb0');
      soundFx.tune([659, 784, 988], 0.07, 'marimba', 0.18);
    }
    if (k === 'cup') soundFx.pour();
    if (k === 'bin') soundFx.playDrop();
    if (k === 'no' && mine) {
      soundFx.playBeep(170, 0.07, 'square');
      if (v) word(WHY[v][ar ? 0 : 1], '#ffe9a8', 0.62);
    }
    if (k === 'wrong') {
      word(ar ? 'مو طلبي!' : 'Not mine!', '#ff9d95');
      soundFx.voice(voice, -1);
    }
    if (k === 'flip') {
      word(ar ? 'غيّرت رأيي!' : 'I changed my mind!', '#9be8ff', 0.75);
      soundFx.voice(voice, 1);
    }
    if (k === 'gone') {
      burst(16, RED);
      word('💢', '#ff6a60', 1);
      soundFx.voice(voice * 0.9, -1);
      soundFx.tune([330, 277, 220], 0.13, 'pluck', 0.14, 0.4);
    }
  };

  const { ref, pen, ok } = useStage((g, dt) => {
    const s = shop.current, r = role.current, tall = g.aspect < 1.15, W = tall ? 4.75 : 9.35, m = menuOf(s.day), P = styleOf(s.day), { up, decor } = s.p, seats = seatsOf(s), gap = gapOf(s, tall), few = Math.min(1, gap / (tall ? 2.36 : 2.75)), ready = s.phase === 'ready';
    if (r.host) step(s, dt);
    else glide(s, dt);
    if (r.linked && r.host && s.phase === 'play' && ((sent.current.t += dt) > 0.2 || sent.current.count !== s.count)) share();
    if (r.linked && r.host && sent.current.phase !== s.phase) share();

    const cats = Array.from({ length: 1 + decor[10] }, (_, i) => catAt(g.time, i, tall, W));
    for (const x of s.news) if (x.n > heard.current) {
      heard.current = x.n;
      tell(x.k, x.at === CAT * 10 ? { x: cats[0].x, z: cats[0].z } : spotAt(s, x.at, tall), x.v, x.who, x.at);
    }
    // The oven hums and its clock ticks, faster when it is nearly done
    const left = s.ovens.map((o) => Math.min(99, ...o.filter((x) => x >= 0 && x < 1).map((x) => (1 - x) * bakeTime(up, s.day)))), soon = Math.min(...left);
    if (s.phase === 'play') {
      soundFx.oven(left.filter((x) => x < 99).length);
      if (soon < 99 && (tick.current -= dt) <= 0) {
        tick.current = soon < 1.2 ? 0.25 : 0.5;
        soundFx.tick(soon < 1.2);
      }
    }

    const front = tall ? lastRow(m) + 0.8 : 3.4, back = -6, top = 5.8, dark = P.dark || eventOf(s.day) === DARK, night = eventOf(s.day) === DARK ? 0.4 : 1;
    const edge: Vec3[] = [-W, W].flatMap((x) => [[x, top, -4], [x, 0, front], [x, 1.9, front - 0.7]] as Vec3[]);
    const dir: Vec3 = tall ? [0, 1.25, 1] : [0, 0.95, 1], lean = Math.atan2(dir[1], 1), shopView = g.frame(edge, dir, 0.42, tall ? [0.004, 0.075, 0.012] : [0.01, 0.075, 0.015]);
    // Before the day begins the cook is seen from close by
    zoom.current += ((ready ? 1 : 0) - zoom.current) * Math.min(1, dt * 5);
    const near: Vec3[] = tall ? [[-2.1, 3.3, -1.5], [2.1, 3.3, -1.5], [0, -4.5, -1.5]] : [[-4.6, 3.4, -1.5], [4.6, 3.4, -1.5], [0, -0.9, -1.5]], close = g.frame(near, [0, 0.42, 1], 0.42), [eye, at] = shopView.map((v, i) => v.map((x, j) => x + (close[i][j] - x) * smooth(zoom.current)) as Vec3);
    const look: Look = { top: dark ? hex('#5a6aa8').map((v) => v * night) as Vec3 : hex('#a9cdf0'), fog: P.wall, ground: hex('#8a6f5c'), sun: [-0.45, 0.9, 0.6], light: dark ? [0.95 * night, 0.88 * night, 0.95 * night] : [1.1, 1.02, 0.92], far: 400, shadow: [0, 0, (back + front) / 2, tall ? 10 : 12] };
    g.fine = 0.52;
    g.begin(eye, at, 0.42, look);

    // Things to work with. What is asked for glows and carries its number.
    const list = allSpots(s), todo = s.cooks[r.me]?.todo || [], rest = s.phase === 'play' && s.cooks[r.me].at === s.cooks[r.me].to && !todo.length, lone = rest ? stray(s, r.me) : -1;
    // The arrow helps in the first days, with a cake nobody wants, and when nothing was touched for a while
    idle.current = rest ? idle.current + dt : 0;
    const tip = !rest || r.linked ? -1 : s.day < 4 || sandbox.play?.demo || idle.current > 3.5 ? advise(s) : idle.current > 0.6 ? lone : -1;
    // The first days say in words what comes next
    if (s.phase !== 'play' || r.linked || (s.day > 3 && (lone < 0 || s.day > 15 || tip !== lone)) || s.t < 2.4 || sandbox.play) coach.current = '';
    else if (tip >= 0) coach.current = kindOf(tip) !== OVEN ? String(kindOf(tip)) : s.ovens[tip % 10].some((x) => x >= 1) ? 'take' : 'bake';
    else if (soon < 99 && !s.cooks[0].hand && s.cooks[0].at === s.cooks[0].to) coach.current = 'wait';
    else if (!s.guests.length) coach.current = '';
    marks.current.length = 0;
    const mark = (spot: number, x: number, y: number, z: number, size: number) => {
      const [u, v, k] = g.project(x, y, z);
      marks.current.push([spot, u, v, k * size]);
    };
    for (const spot of list) {
      const { x, z } = spotAt(s, spot, tall), i = spot % 10, kind = kindOf(spot);
      if (kind === OVEN) drawOven(g, m.shapes[i], s.ovens[i] || [], x, z, lean * 0.75, left[i], up[OVENS]);
      else if (kind === CREAM) drawPot(g, m.creams[i], x, z, P.trim);
      else if (kind === TOP) drawJar(g, m.tops[i], x, z, P.trim);
      else if (kind === SHELF) drawShelf(g, s.shelf[i], x, z, P.trim, lone >= 0 && !s.shelf[i] ? 0.55 + 0.45 * Math.sin(g.time * 7) : 0);
      else if (kind === TEA) drawKettle(g, s.tea, x, z, P.trim);
      else drawBin(g, x, z);
      if (kind === SHELF && !i && s.phase === 'play' && s.day < 16) g.say(ar ? 'صواني الانتظار' : 'Waiting trays', x + 0.62, 0.36, z + 0.6, tall ? 0.4 : 0.32, '#fff', 0.9);
      mark(spot, x, 1.1, z, tall ? 1.3 : 1.05);
      const q = todo.indexOf(spot), mine = r.me ? BLUE : PINK;
      if (q >= 0 || over.current === spot) g.add(BOX, x, 0.03, z, 1.75, 0.08, 1.6, q >= 0 ? mine : GOLD, 0.9);
      if (q >= 0) g.say(String(q + 1), x + 0.55, 1.75, z + 0.4, 0.5, '#fff');
    }

    // Guests with what they want over their heads
    for (const b of s.guests) {
      const { x: sx, z: sz } = spotAt(s, b.seat, tall), come = Math.min(1, b.t / ENTER), go = b.out ? Math.max(0, Math.min(1, (b.t - (b.out === 1 ? 0.45 : 0.15)) / 1.7)) : 0;
      const x = b.out ? sx + (W + 3 - sx) * go * go : -W - 2.5 + (sx + W + 2.5) * smooth(come), moving = (!b.out && come < 1) || go > 0, angry = b.out === 2 ? 1 : b.out ? 0 : Math.max(0, 1 - b.mood * 2.6);
      const z = sz - (moving ? 0.9 * (b.out ? Math.min(1, go * 6) : 1 - come * come) : 0), jump = b.out === 1 && b.t < 0.5 ? Math.abs(Math.sin(b.t * 12)) * 0.4 : small(b.who) && !moving ? 0.55 : 0;
      if (small(b.who) && !moving && !b.out) g.add(BOX, x, 0.27, z, 0.9, 0.54, 0.8, P.trim);
      drawPerson(g, b.who, b.id + s.day * 5, x + (angry > 0.55 && !b.out ? Math.sin(g.time * 34) * 0.03 : 0), jump, z, moving ? PIH : Math.sin(g.time * 0.8 + b.id) * 0.12, moving ? g.time * 9 + b.id : 0, {
        act: b.got ? 1 : b.out === 2 ? 5 : moving ? 0 : b.t < ENTER + 1.3 ? 2 : angry > 0.3 ? 5 : 4,
        big: 1.2, up: moving ? 0 : tall ? 0.5 : 0.32, talk: b.out ? b.t < 1.3 : (come >= 1 && b.t < ENTER + 1.1) || g.time < (chat.current.get(b.id)?.[1] ?? 0), mood: b.out === 2 ? 1 : b.out ? 0 : 1 - b.mood, look: moving ? 0 : Math.max(-0.6, Math.min(0.6, (cookX.current - x) * 0.13)),
      });
      // Those who wait too long begin to grumble
      const level = b.mood < 0.22 ? 2 : b.mood < 0.5 ? 1 : 0, said = chat.current.get(b.id);
      if (!b.out && s.phase === 'play' && level !== (said?.[0] ?? 0)) {
        chat.current.set(b.id, [level, g.time + 0.9]);
        if (level > (said?.[0] ?? 0)) soundFx.voice(PEOPLE[b.who].voice, level > 1 ? -1 : 0);
      }
      if (b.got) drawCake(g, b.got, x + (moving ? 0.75 : 0), 1.12 + jump, z + (moving ? 0 : 0.8), 0.8);
      if (b.out || come < 1) continue;
      const y = 4.5, pop = Math.min(1, (b.t - ENTER) * 5), layers = b.order.tiers.length, zz = z - 0.35;
      g.body(x, y, zz, -lean * 0.75, 0, 0, 1, () => {
        g.add(BALL, 0, 0.05, 0, (tall ? 2.12 : 2.35) * few * pop, 2.35 * pop, 0.16, b.gold ? GOLD : hex('#e4effa'), 0.12);
        g.add(CONE, 0, -1.18, 0, 0.5, 0.4, 0.12, b.gold ? GOLD : hex('#e4effa'), 0.12, Math.PI);
      });
      drawCake(g, b.order, x, y - (layers > 1 ? 0.78 : 0.55), zz + 0.62, (layers > 2 ? 0.95 : layers > 1 ? 1.08 : 1.3) * (0.3 + 0.7 * few) * pop, Math.sin(g.time * 0.7 + b.id) * 0.25);
      if (b.gold) {
        g.say('👑×3', x, y + 0.98, zz + 0.3, 0.46, '#fff');
        g.glow(x, y, zz + 0.3, 2.6 + 0.3 * Math.sin(g.time * 5), GOLD, 0.12);
      }
      drawBar(g, x, y - 1, zz + 0.95, 1.5 * few, b.mood, b.mood > 0.6 ? GREEN : b.mood > 0.3 ? GOLD : RED, 0.17);
      mark(b.seat, x, 4.4, z, (tall ? 1.25 : 1.45) * few);
      mark(b.seat, x, 1.7, z, (tall ? 1.15 : 1.4) * few);
      const q = todo.indexOf(b.seat);
      if (q >= 0 || over.current === b.seat) g.add(BOX, x, 1.12, -2.6, gap * 0.85, 0.06, 1.2, q >= 0 ? (r.me ? BLUE : PINK) : GOLD, 0.9);
      if (q >= 0) g.say(String(q + 1), x + 0.95, y + 1.05, zz + 0.4, 0.55, '#fff');
    }

    if (up[ROBOT] && !ready) drawPerson(g, -6, 9, tall ? W - 0.75 : 8.7, 0, tall ? -1.5 : -1.1, -0.5, 0, { act: s.t - s.robot < 0.9 && s.robot ? 6 : 3, mood: 0.1, big: 0.8 + up[ROBOT] * 0.06 });
    s.cooks.forEach((c, i) => {
      const a = spotAt(s, c.at, tall), b = spotAt(s, c.to, tall), k = smooth(Math.min(1, c.k)), side = s.duo ? (i - 0.5) * 0.7 : 0, moving = c.at !== c.to;
      const x = ready ? (s.duo ? i * 1.7 - 0.85 : 0) - (tall ? 0 : 3.3) : a.cx + (b.cx - a.cx) * k + side, z = ready ? -1.5 : a.cz + (b.cz - a.cz) * k, far = Math.abs(b.cz - a.cz) > 1.3, y = moving && tall && far ? Math.sin(Math.PI * k) * 0.9 : 0;
      const waits = !moving && c.todo[0] === c.at && kindOf(c.at) === OVEN && c.busy <= 0;
      const turn = ready ? Math.sin(g.time * 0.9) * 0.45 : moving ? Math.atan2(b.cx - a.cx, b.cz - a.cz) : kindOf(c.at) === GUEST || (!tall && kindOf(c.at) >= SHELF) ? Math.PI : 0, load = c.hand || c.cup;
      if (waits) g.say('⏳', x, y + 3.1, z, 0.6);
      drawPerson(g, -1 - (s.looks[i] || 0), i, x, y, z, turn, moving ? g.time * 14 : 0, { act: ready ? (Math.sin(g.time * 1.1 + i) > 0 ? 2 : 0) : load ? 1 : c.busy > 0 ? 3 : 0, mood: ready ? 0.03 : 0.12, talk: ready && performance.now() < chosen.current });
      if (!i) cookX.current = x;
      // What is carried is always held where it can be seen
      if (c.hand) drawCake(g, c.hand, x + Math.sin(turn) * 0.85, y + 1.04, z + (turn === Math.PI ? 0.1 : Math.cos(turn) * 0.85), 0.95);
      if (c.hand && turn === Math.PI) drawCake(g, c.hand, x, y + 2.75, z, 0.95);
      if (c.cup) drawCup(g, x + Math.sin(turn) * 0.8, y + 1.06, z + Math.cos(turn) * 0.8, 1.1);
      if (s.duo) g.say(i === r.me ? (ar ? 'إنت' : 'You') : ar ? 'صاحبك' : 'Friend', x, y + 3.1, z, 0.42, i ? '#9fd6ff' : '#ffc0d9');
    });
    if (tip >= 0) {
      const { x, z } = spotAt(s, tip, tall), y = (tip < 10 ? 5.9 : kindOf(tip) === OVEN ? 3.3 : 2.9) + Math.abs(Math.sin(g.time * 4)) * 0.35;
      g.add(CONE, x, y, z + 0.2, 0.7, 0.9, 0.7, GOLD, 0.45, Math.PI);
      g.glow(x, y, z + 0.4, 1, GOLD, 0.08);
    }
    // The room comes last, so what stands in front of it is not painted twice
    cats.forEach((c, i) => {
      drawCat(g, i, c.x, 0, c.z, c.turn, g.time * 11, c.sit);
      if (s.phase === 'play') mark(CAT * 10, c.x, 0.5, c.z, 0.55);
    });
    warm(g);
    // Candles when the lights are out
    if (night < 1) for (const k of [-1, 0, 1]) {
      const cx = k * seats * gap * 0.3, f = 0.9 + 0.1 * Math.sin(g.time * 17 + k * 2);
      g.add(TUBE, cx, 1.36, -2.2, 0.12, 0.42, 0.12, hex('#fff3d6'));
      g.add(BALL, cx, 1.66, -2.2, 0.1, 0.2 * f, 0.1, GOLD, 1);
      g.glow(cx, 1.7, -2.1, 3 * f, hex('#ff9a3c'), 0.24 - zoom.current * 0.18);
    }
    drawDecor(g, decor, tall, back, -2.6, seats, gap, s.day);
    drawRoom(g, s.day, W, back, front, -2.6, (seats * gap) / 2 + 0.2, up[TV], up[SIZE]);
    sparks.current.draw(g, dt, 9);
    g.end(0.09);

    words.current = words.current.filter((x) => (x.t += dt) < 1.4);
    for (const x of words.current) g.say(x.text, Math.max(1.6 - W, Math.min(W - 1.6, x.x)), x.y + x.t * 0.9, x.z + 0.4, x.size * Math.min(1, 0.4 + x.t * 6), x.color, 2.6 - x.t * 1.8);
    if (sandbox.play) {
      const next = tip >= 0 ? marks.current.find((x) => x[0] === tip) : null;
      sandbox.play.eye = next ? [next[1], next[2]] : undefined;
    }
    const key = `${s.phase}${s.money}|${s.day}|${s.p.coins}|${s.p.up}|${s.served}|${s.lost}|${s.next}|${s.p.reached}|${decor}|${s.looks}|${coach.current}`;
    if (key !== shown.current) {
      shown.current = key;
      draw();
    }
  });
  if (import.meta.env.VITE_TEST) (window as any).__cake = { soundFx, shop, please, advise, marks, save, sandbox };

  /** Which thing is under the finger */
  const under = (e: React.PointerEvent) => {
    const box = e.currentTarget.getBoundingClientRect(), x = e.clientX - box.left, y = e.clientY - box.top;
    let best = -1, near = e.pointerType === 'touch' ? 1.3 : 1;
    for (const [spot, u, v, k] of marks.current) {
      const d = Math.hypot(x - u * box.width, y - v * box.height) / (k * box.width);
      // The cats never take a touch from something else
      if (d < near && (spot !== CAT * 10 || best < 0)) [best, near] = [spot, d];
    }
    return best;
  };

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT' || e.ctrlKey || e.metaKey || e.repeat) return;
      const c = e.code.replace(/^(Key|Digit)/, ''), s = shop.current;
      if (c === 'P') return please('pause');
      if (s.phase !== 'play') return;
      for (const kind in KEYS) {
        const i = KEYS[kind].indexOf(c), spot = Number(kind) * 10 + i;
        if (c.length === 1 && i >= 0 && (Number(kind) === GUEST || allSpots(s).includes(spot))) please('ask', spot);
      }
    };
    const hide = () => document.hidden && shop.current.phase === 'play' && please('pause');
    window.addEventListener('keydown', down);
    document.addEventListener('visibilitychange', hide);
    return () => {
      window.removeEventListener('keydown', down);
      document.removeEventListener('visibilitychange', hide);
    };
  }, []);

  const goals = goalsOf(s.day, s.duo), world = PLACES[placeOf(s.day)], stars = [...s.p.stars].reduce((a, x) => a + Number(x), 0), playing = s.phase === 'play', people = planOf(s.day, s.duo, s.p.up[SIZE]).length, event = EVENTS[eventOf(s.day)][ar ? 0 : 1], task = taskText(s.day, ar), gifts = sandbox.play ? 0 : owed(s.p);
  const Stars = ({ n, big }: { n: number; big?: boolean }) => (
    <div className={`flex justify-center ${big ? 'gap-2' : 'gap-1'}`} dir="ltr" data-stars={n}>
      {[0, 1, 2].map((i) => <Star key={i} className={`${big ? 'w-12 h-12' : 'w-5 h-5'} ${i < n ? 'fill-amber-300 text-amber-400' : 'fill-white/10 text-white/35'}`} strokeWidth={1.5} style={big && i < n ? { animation: `victory-pop 420ms ${500 + i * 350}ms both`, filter: 'drop-shadow(0 0 12px #ffb300aa)' } : undefined} />)}
    </div>
  );
  const shopping = (
    <div className="w-full max-w-lg" data-market>
      <div className="flex items-center justify-between text-sm font-bold mb-1.5"><span>{ar ? 'طوّر محلك' : 'Improve your shop'}</span><span className="font-num text-lg flex items-center gap-1 text-amber-300"><Coins className="w-5 h-5" />{s.p.coins}</span></div>
      <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5">
        {GOODS.map((x, i) => {
          const have = s.p.up[i], cost = priceOf(i, have), done = have >= x.most, can = !done && s.p.coins >= cost;
          return (
            <button key={x.en} type="button" data-buy={i} disabled={!can} onClick={() => please('buy', i)} className={`rounded-xl px-1 py-1.5 border text-center leading-tight ${can ? 'bg-emerald-600/80 border-emerald-300/60 cursor-pointer' : 'bg-white/10 border-white/15'} ${!can && !done ? 'opacity-65' : ''}`}>
              <div className="text-xl leading-none">{x.icon}</div>
              <div className="text-[11px] font-bold mt-1">{ar ? x.ar : x.en}</div>
              <div className="flex justify-center gap-0.5 my-1" dir="ltr">{Array.from({ length: x.most }, (_, k) => <i key={k} className={`w-2 h-1 rounded-full ${k < have ? 'bg-amber-300' : 'bg-white/25'}`} />)}</div>
              <div className="text-xs font-extrabold font-num">{done ? '✓' : cost}</div>
            </button>
          );
        })}
      </div>
    </div>
  );
  const present = (
    <div className="w-full max-w-lg rounded-2xl bg-amber-300/15 border border-amber-300/50 p-2.5" data-gifts={gifts}>
      <p className="font-extrabold text-amber-200 mb-2">{ar ? '🎁 اختار هدية لمحلك' : '🎁 Choose a present for your shop'}{gifts > 1 && <span className="font-num text-sm opacity-80"> × {gifts}</span>}</p>
      <div className="grid grid-cols-3 gap-2">
        {offers(s.p).map((i) => (
          <button key={i} type="button" data-gift={i} onClick={() => please('gift', i)} className="rounded-xl px-1 py-2.5 border-2 border-amber-300/70 bg-black/45 hover:bg-amber-300/25 cursor-pointer leading-tight">
            <div className="text-3xl leading-none">{DECOR[i].icon}</div>
            <div className="text-xs font-bold mt-1.5">{ar ? DECOR[i].ar : DECOR[i].en}</div>
            <div className="text-amber-300 text-xs my-0.5" dir="ltr">{'★'.repeat(s.p.decor[i] + 1)}<span className="opacity-40">{'★'.repeat(RICH - 1 - s.p.decor[i])}</span></div>
            <div className="text-[11px] text-emerald-200">{i % 2 ? (ar ? '+ بقشيش' : '+ tips') : ar ? '+ صبر الزباين' : '+ patience'}</div>
          </button>
        ))}
      </div>
    </div>
  );
  const cooks = (
    <div className="flex justify-center gap-1.5" data-cooks={s.looks[me]}>
      {FACES.map(([face, a, b], i) => (
        <button key={b} type="button" data-cook={i} onClick={() => { please('look', i); chosen.current = performance.now() + 1100; soundFx.voice(TALK[i], 1); }} className={`w-[3.9rem] rounded-xl py-1 border-2 cursor-pointer leading-tight ${s.looks[me] === i ? 'bg-pink-500/60 border-pink-200' : 'bg-black/45 border-white/20'}`}>
          <div className="text-2xl leading-none">{face}</div>
          <div className="text-[11px] font-bold mt-0.5 whitespace-nowrap">{ar ? a : b}</div>
        </button>
      ))}
    </div>
  );
  const facts: [string, React.ReactNode][] = [[ar ? 'زباين مبسوطين' : 'Happy guests', `${s.served} / ${people}`], [ar ? 'بقشيش' : 'Tips', s.tips], [ar ? 'أطول سلسلة' : 'Best chain', `${s.most}×`]];
  const more = 'arcade-btn px-4 py-2 rounded-xl text-sm font-bold flex items-center gap-2 cursor-pointer';

  return (
    <div className="pp-fill select-none" dir={ar ? 'rtl' : 'ltr'}>
      <div
        className="relative w-full h-full overflow-hidden touch-none bg-black"
        onPointerDown={(e) => {
          if (!playing) return;
          const spot = under(e);
          if (spot === CAT * 10) return please('pet');
          idle.current = 0;
          please('ask', spot);
          if (spot >= 0) soundFx.playBeep(660, 0.03, 'triangle');
        }}
        onPointerMove={(e) => {
          if (e.pointerType === 'touch') return;
          over.current = playing ? under(e) : -1;
          e.currentTarget.style.cursor = over.current >= 0 ? 'pointer' : '';
        }}
        onPointerLeave={() => { over.current = -1; }}
      >
        <canvas ref={ref} className="absolute inset-0 w-full h-full block" />
        <canvas ref={pen} className="absolute inset-0 w-full h-full block pointer-events-none" />
        {!ok && <p className="absolute inset-0 flex items-center justify-center p-8 text-center text-white">{ar ? 'هالمتصفح ما بيدعم الرسم الثلاثي الأبعاد. جرب Chrome.' : 'This browser cannot draw 3D. Try Chrome.'}</p>}

        {s.phase !== 'ready' && (
          <div className="absolute inset-x-0 top-0 p-2 flex items-center gap-2.5 text-white pointer-events-none" dir="ltr" style={{ textShadow: '0 1px 4px #000c' }}>
            <button type="button" className="w-10 h-10 rounded-2xl flex items-center justify-center bg-black/45 border border-white/20 pointer-events-auto cursor-pointer shrink-0" aria-label={ar ? 'وقفة' : 'Pause'} onPointerDown={(e) => e.stopPropagation()} onClick={() => playing && please('pause')}><Pause className="w-5 h-5" /></button>
            <div className="flex-1 max-w-md rounded-2xl bg-black/45 border border-white/15 px-3 py-1">
              <div className="flex items-center gap-1.5 font-num font-extrabold text-xl leading-none"><Coins className="w-4 h-4 text-amber-300" /><span data-score>{total.current + s.money}</span>
                <span className="ms-auto flex items-center gap-1 text-sm font-bold opacity-90"><Users className="w-4 h-4" />{people - s.served - s.lost}</span></div>
              <div className="relative h-2 mt-1.5 rounded-full bg-white/20">
                <div className="h-full rounded-full bg-amber-300 transition-[width] duration-300" style={{ width: `${Math.min(100, (s.money / goals[2]) * 100)}%` }} />
                {goals.map((x) => <Star key={x} className={`absolute -top-1 w-4 h-4 -ml-3 ${s.money >= x ? 'fill-amber-300 text-amber-500' : 'fill-slate-500 text-slate-300'}`} style={{ left: `${(x / goals[2]) * 100}%` }} />)}
              </div>
            </div>
            <span className="text-sm font-bold font-num whitespace-nowrap rounded-xl bg-black/45 px-2.5 py-1">{ar ? 'يوم' : 'Day'} {s.day}</span>
          </div>
        )}
        {playing && coach.current && (
          <div className="absolute inset-x-0 top-[4.4rem] flex justify-center px-3 pointer-events-none">
            <p data-coach={coach.current} aria-live="polite" className={`rounded-2xl px-4 py-2 text-base sm:text-lg font-extrabold text-white text-center border-2 ${coach.current === 'wait' ? 'bg-orange-600/90 border-amber-200' : coach.current === 'take' ? 'bg-emerald-600/90 border-emerald-200' : 'bg-black/75 border-white/40'}`}>{COACH[coach.current]?.[ar ? 0 : 1]}</p>
          </div>
        )}
        <StageBanner n={banner.current} title={event || (ar ? `اليوم ${s.day}` : `Day ${s.day}`)} sub={`${task ? `🎯 ${task}` : ar ? world.ar : world.en} · ${ar ? 'الهدف' : 'Goal'} ${goals[0]}`} />

        {!playing && ok && (
          <div className="absolute inset-0 overflow-y-auto text-white text-center" style={{ background: s.phase === 'ready' ? innerWidth > innerHeight ? 'linear-gradient(90deg, #0000 20%, #000c 38%, #000c 62%, #0000 80%)' : 'linear-gradient(#0000 12%, #000d 52%)' : 'radial-gradient(circle at 50% 35%, #2a1020d9, #000d)' }} onPointerDown={(e) => e.stopPropagation()}>
            <div className={`min-h-full flex flex-col items-center gap-2.5 p-4 ${s.phase === 'ready' ? 'justify-end sm:pb-8' : 'justify-center'}`} data-end={s.phase === 'end' ? s.got : undefined}>
              <h3 className="text-2xl sm:text-4xl font-extrabold">{s.phase === 'pause' ? (ar ? 'استراحة' : 'Break') : s.phase === 'end' ? (s.got ? (ar ? `سكّرنا اليوم ${s.day}!` : `Day ${s.day} is done!`) : ar ? 'ما وصلنا الهدف' : 'Goal missed') : ar ? 'حلويات الحارة' : 'Sweet Street'}</h3>
              {s.phase === 'end' && (
                <>
                  {Stars({ n: s.got, big: true })}
                  <div className="font-num text-2xl font-extrabold flex items-center gap-2"><Coins className="w-6 h-6 text-amber-300" />{s.money}<span className="text-sm opacity-65"> / {goals.find((x) => x > s.money) ?? goals[2]}</span></div>
                  {task && <p data-task={solved(s) ? 1 : 0} className={`text-sm font-bold rounded-xl px-3 py-1 ${solved(s) ? 'bg-emerald-600/80' : 'bg-white/10 opacity-75'}`}>🎯 {task} {solved(s) ? `✓ +${prizeOf(s.day)}` : '✗'}</p>}
                  {!s.got && <p className="text-sm opacity-85">{ar ? 'اشتري شي يساعدك وجرب مرة تانية، بتوصل!' : 'Buy something that helps and try again!'}</p>}
                  <div className="grid grid-cols-3 gap-1.5 w-full max-w-lg" data-facts>
                    {facts.map(([name, v]) => <div key={name} className="rounded-xl bg-white/10 border border-white/15 py-1.5"><div className="text-lg font-extrabold font-num leading-tight" dir="ltr">{v}</div><div className="text-[11px] opacity-75">{name}</div></div>)}
                  </div>
                </>
              )}
              {s.phase === 'ready' && (
                <>
                  {s.duo && <p className="text-sm font-bold text-sky-200">{ar ? 'المحل لإلكم إنتو التنين: قسّموا الشغل، والرف بينكم' : 'One shop for both of you: share the work, the shelf is for passing'}</p>}
                  <div className="flex items-center gap-3">{Stars({ n: Number(s.p.stars[s.day - 1]) || 0 })}{stars > 0 && <span className="font-num text-sm font-bold opacity-85" dir="ltr">⭐ {stars} / {s.p.reached * 3}</span>}</div>
                  <LevelPicker level={s.day} reached={s.p.reached} last={DAYS} onPick={(x) => please('pick', x)} label={ar ? world.ar : world.en} />
                </>
              )}
              {s.phase === 'ready' && (event || task) && <p data-event className="text-sm font-bold rounded-xl bg-white/12 border border-white/20 px-3 py-1">{event && <span className="text-amber-300">{event}{task && ' · '}</span>}{task && `🎯 ${task} (+${prizeOf(s.day)})`}</p>}
              {s.phase === 'ready' && cooks}
              {s.phase !== 'pause' && gifts > 0 ? present : s.phase === 'end' || (s.phase === 'ready' && market.current) ? shopping : s.phase === 'ready' && s.p.coins > 0 && (
                <button type="button" data-shopping className={more} onClick={() => { market.current = true; draw(); }}><Hammer className="w-4 h-4" />{ar ? 'طوّر محلك' : 'Improve your shop'}<span className="font-num text-amber-300">{s.p.coins}</span></button>
              )}
              {s.phase === 'ready' && s.p.reached === 1 && <p className="text-sm opacity-90 max-w-md">{ar ? 'اخبز، استنى الدائرة تخضرّ، خود الكيكة، كريمة، زينة، وسلّم. بعد كل يوم بتختار هدية لمحلك!' : 'Bake, wait for the green ring, take the cake, cream, topping, serve. After every day you choose a present for your shop!'}</p>}
              {s.phase === 'end' && s.got > 0 && s.day < DAYS ? (
                <button type="button" data-next autoFocus className="arcade-btn-primary px-10 py-3 rounded-2xl text-base font-extrabold flex items-center gap-2 cursor-pointer" onClick={() => please('next')}>{ar ? 'اليوم التالي' : 'Next day'}<ChevronsRight className={`w-5 h-5 ${ar ? 'rotate-180' : ''}`} /></button>
              ) : (
                <button type="button" data-start className="arcade-btn-primary px-10 py-3 rounded-2xl text-base font-extrabold flex items-center gap-2 cursor-pointer" onClick={() => please(s.phase === 'pause' ? 'pause' : 'go')}>
                  {s.phase === 'end' ? <RotateCcw className="w-5 h-5" /> : <Play className="w-5 h-5" />}{s.phase === 'pause' ? (ar ? 'كمّل' : 'Resume') : s.phase === 'end' ? (ar ? 'مرة ثانية' : 'Try again') : ar ? 'افتح المحل' : 'Open the shop'}
                </button>
              )}
              {s.phase !== 'ready' && (
                <div className="flex gap-2">
                  {s.phase === 'end' && s.got > 0 && <button type="button" className={more} onClick={() => please('go')}><RotateCcw className="w-4 h-4" />{ar ? 'عيدها' : 'Replay'}</button>}
                  <button type="button" data-home className={more} onClick={() => please('home')}><Home className="w-4 h-4" />{ar ? 'كل الأيام' : 'All days'}</button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
