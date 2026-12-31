import React, { useEffect, useRef, useState } from 'react';
import { Hand, Play, Pointer, RotateCcw } from 'lucide-react';
import type { ArcadeGameId } from '../types/arcade';
import { sandbox } from '../utils/storage';
import { flowLevel } from '../games/flowLevels';

/**
 * A demo costs no pictures and no film: it is the real game, set to a telling moment, and a hand that
 * plays it with real touches while one short line explains. Nothing in it is saved or counted.
 */
type Point = [x: number, y: number];
interface Helper {
  say: (ar: string, en: string) => Promise<void>;
  wait: (ms: number) => Promise<void>;
  $: (sel: string, n?: number) => Element | undefined;
  /** A place on the screen: a part of the n-th element that fits */
  at: (sel: string, n?: number, fx?: number, fy?: number) => Point;
  tap: (sel: string, n?: number, fx?: number, fy?: number) => Promise<void>;
  drag: (way: Point[], ms?: number) => Promise<void>;
  /** Moves without pressing, like a mouse */
  glide: (way: Point[], ms?: number) => Promise<void>;
  /** Follows with its eyes what matters: the ball, the best door, the next enemy */
  chase: (ms: number) => Promise<void>;
  key: (k: string, label: string) => Promise<void>;
}
interface Script { start?: () => unknown; run: (h: Helper) => Promise<void> }

const card = (id: string, faceUp = true) => ({ id, suit: id[0], value: Number(id.slice(1)), faceUp });
const cards = (s: string, up = true) => s.split(' ').filter(Boolean).map((c) => card(c, up));
const grid = <T,>(rows: number, cols: number, f: (r: number, c: number) => T) => Array.from({ length: rows }, (_, r) => Array.from({ length: cols }, (_, c) => f(r, c)));
/** Four hands for the games of four: mine, and the rest shared out fairly */
const four = (mine: number[]) => {
  const rest = Array.from({ length: 52 }, (_, i) => i).filter((c) => !mine.includes(c));
  return [mine, ...[0, 1, 2].map((p) => rest.filter((_, i) => i % 3 === p).sort((a, b) => Math.floor(a / 13) - Math.floor(b / 13) || b - a))];
};
const zero = [0, 0, 0, 0];
const PAINT = ['red', 'blue', 'green', 'yellow'];
const SCENE = '.pp-fill > div';

const SCRIPTS: Record<ArcadeGameId, Script> = {
  xo: {
    start: () => ({ size: 3, board: ['X', 'O', null, null, 'X', null, null, null, 'O'], turn: 'X', winner: null, winLine: [], mode: 'cpu', level: 'easy', scores: { X: 0, O: 0, draw: 0 } }),
    run: async (h) => {
      await h.say('اكبس على أي مربع فاضي', 'Tap any empty square');
      await h.tap('[aria-label^="Cell"]', 3);
      await h.say('هيك صار إلك طريقين للفوز، وهو بيسد واحد بس', 'Now you can win in two ways, and only one can be stopped');
      await h.wait(700);
      await h.tap('[aria-label^="Cell"]', h.$('[aria-label="Cell 6 empty"]') ? 5 : 6);
      await h.say('3 ورا بعض = فوز!', '3 in a row wins!');
    },
  },
  connect4: {
    start: () => ({ board: grid(6, 7, (r, c) => (r === 5 ? [0, 1, 1, 0, 1, 2, 2][c] : r === 4 && c === 1 ? 2 : 0)), turn: 1, winner: null, winLine: [], mode: 'cpu', level: 'easy' }),
    run: async (h) => {
      await h.say('اكبس على أي عمود، والقرص بينزل فيه', 'Press any column and the disc falls into it');
      await h.glide([h.at('[data-board]', 0, 0.42, 0.6), h.at('[data-board]', 0, 0.58, 0.6), h.at('[data-board]', 0, 0.5, 0.6)], 700);
      await h.say('4 ورا بعض بتربح: عرض أو طول أو بالورب', '4 in a row wins: across, up or diagonal');
      await h.tap('[data-board]', 0, 0.5, 0.6);
      await h.wait(1800);
    },
  },
  checkers: {
    start: () => {
      const at: Record<string, number> = { 52: 1, 70: 1, 67: 1, 76: 1, 43: 2, 25: 2, 1: 2, 10: 2 };
      return { board: grid(8, 8, (r, c) => (at[r * 10 + c] ? { player: at[r * 10 + c], king: false } : null)), turn: 1, winner: null, mode: 'cpu', level: 'easy' };
    },
    run: async (h) => {
      const sq = '.grid-cols-8 > button';
      await h.say('اكبس على حجرتك', 'Tap your piece');
      await h.tap(sq, 42);
      await h.say('نط فوق حجرة الخصم وكُلها', 'Jump over the other piece and take it');
      await h.tap(sq, 28);
      await h.wait(500);
      await h.say('وفيك تاكل أكتر من وحدة بنفس الدور', 'You can take more than one in the same turn');
      await h.tap(sq, 14);
      await h.say('وصّل لآخر الرقعة وبتصير ملك', 'Reach the far side and become a king');
    },
  },
  chess: {
    start: () => {
      const at: Record<string, string> = { '0,6': 'bk', '1,5': 'bp', '1,6': 'bp', '1,7': 'bp', '2,1': 'bn', '7,0': 'wr', '7,6': 'wk', '6,5': 'wp', '6,6': 'wp', '6,7': 'wp' };
      return { board: grid(8, 8, (r, c) => (at[`${r},${c}`] ? { color: at[`${r},${c}`][0], type: at[`${r},${c}`][1], hasMoved: true } : null)), turn: 'w', gameMode: 'computer', difficulty: 'easy' };
    },
    run: async (h) => {
      const sq = '.grid-cols-8 > button';
      await h.say('اكبس على حجرتك، وبتشوف وين بتقدر تروح', 'Tap your piece and see where it can go');
      await h.tap(sq, 56);
      await h.say('القلعة بتمشي خط مستقيم. الملك محشور ورا جنوده...', 'The rook goes straight. The king is stuck behind his pawns...');
      await h.tap(sq, 0);
      await h.say('كش مات! ما ضل للملك وين يروح', 'Checkmate! The king has nowhere to go');
      await h.wait(1500);
    },
  },
  sudoku: {
    start: () => {
      const solution = Array.from({ length: 81 }, (_, i) => ((Math.floor(i / 9) * 3 + Math.floor(i / 27) + (i % 9)) % 9) + 1), puzzle = solution.map((v, i) => (i === 40 || i === 43 ? 0 : v));
      return { puzzle, values: [...puzzle], solution, notes: solution.map(() => []), difficulty: 'easy', mistakes: 0, elapsed: 0, isWon: false };
    },
    run: async (h) => {
      const put = async (i: number) => {
        await h.tap('.grid-cols-9.grid-rows-9 > button', i);
        await h.wait(300);
        await h.tap('main button.h-11.font-num', (Math.floor(i / 9) * 3 + Math.floor(i / 27) + (i % 9)) % 9);
      };
      await h.say('كل سطر وعمود ومربع فيه من 1 لـ 9 بدون تكرار', 'Every row, column and box holds 1 to 9, each once');
      await put(40);
      await h.say('اكبس على الخانة، وبعدها على الرقم الناقص', 'Tap a square, then the missing number');
      await put(43);
      await h.wait(1500);
    },
  },
  memory: {
    start: () => {
      const face = [['★', '#d97706'], ['♥', '#dc2626'], ['◆', '#2563eb'], ['♣', '#059669'], ['✿', '#db2777'], ['☾', '#7c3aed'], ['☀', '#ea580c'], ['♫', '#0d9488']];
      const order = [3, 0, 4, 5, 6, 1, 7, 3, 2, 4, 0, 5, 6, 7, 2, 1];
      return { cards: order.map((k, i) => ({ id: i, symbol: face[k][0], color: face[k][1], isFlipped: false, isMatched: k > 2 })), flippedIndices: [], moves: 0, matchedPairs: 5, totalPairs: 8, elapsedSeconds: 0, isWon: false, gridSize: 16, level: 'easy' };
    },
    run: async (h) => {
      const c = 'main .grid-cols-4 > button';
      await h.say('اقلب ورقتين', 'Turn two cards over');
      await h.tap(c, 1); await h.tap(c, 5);
      await h.say('مو متل بعض؟ بيرجعوا. احفظ مكانهم!', 'Not the same? They turn back. Remember them!');
      await h.wait(500);
      await h.tap(c, 1); await h.tap(c, 10);
      await h.say('متل بعض! بيضلوا مفتوحين', 'A pair! They stay open');
      await h.tap(c, 5); await h.tap(c, 15); await h.wait(600); await h.tap(c, 8); await h.tap(c, 14);
      await h.wait(1200);
    },
  },
  minesweeper: {
    start: () => {
      const mines = ['8,1', '8,4', '6,7'];
      const near = (r: number, c: number) => mines.filter((m) => { const [y, x] = m.split(',').map(Number); return Math.max(Math.abs(y - r), Math.abs(x - c)) === 1; }).length;
      return { rows: 9, cols: 9, mineCount: 3, grid: grid(9, 9, (r, c) => ({ r, c, isMine: mines.includes(`${r},${c}`), isRevealed: false, isFlagged: false, neighborMines: near(r, c) })), isFirstClick: false, isGameOver: false, isWon: false, flagMode: false, elapsedSeconds: 0 };
    },
    run: async (h) => {
      const c = 'main .grid > button';
      await h.say('اكبس على أي مربع لتفتحه', 'Tap a square to open it');
      await h.tap(c, 20);
      await h.say('الرقم بيقلك كم لغم حواليه', 'A number tells how many mines touch it');
      await h.wait(600);
      await h.say('حط علم على مكان اللغم', 'Put a flag where a mine hides');
      await h.tap('main .arcade-panel button', 1);
      await h.tap(c, 61);
      await h.say('افتح كل شي إلا الألغام وبتربح', 'Open everything except the mines to win');
    },
  },
  flow: {
    start: () => ({ v: 2, level: 2, reached: 2, stars: {}, paths: [] }),
    run: async (h) => {
      const { answer, size } = flowLevel(2), at = (c: number) => h.at('[data-flow]', 0, ((c % size) + 0.5) / size, (Math.floor(c / size) + 0.5) / size);
      await h.say('اسحب إصبعك من اللون لرفيقه', 'Draw from a colour to its partner');
      await h.drag(answer[0].map(at), 170);
      await h.say('الخطوط ما بتقطع بعض، وعبّي كل المربعات', 'Lines never cross. Fill every tile');
      for (const p of answer.slice(1)) await h.drag(p.map(at), 110);
      await h.wait(1600);
    },
  },
  game2048: {
    start: () => ({ board: [[2, 0, 2, 0], [0, 4, 0, 4], [16, 0, 16, 0], [0, 0, 0, 32]], score: 0, best: 0, isWon: false, keepPlaying: false, isGameOver: false }),
    run: async (h) => {
      const b = 'main .arcade-well.touch-none', swipe = (x: number, y: number) => h.drag([h.at(b, 0, 0.5 - x * 0.3, 0.5 - y * 0.3), h.at(b, 0, 0.5 + x * 0.3, 0.5 + y * 0.3)], 260);
      await h.say('اسحب لأي جهة، وكل المربعات بتتحرك', 'Swipe any way and all tiles move');
      await swipe(-1, 0);
      await h.say('رقمين متل بعض بيصيروا واحد: 2 + 2 = 4', 'Two equal numbers become one: 2 + 2 = 4');
      await swipe(0, 1); await h.wait(500); await swipe(-1, 0); await h.wait(500); await swipe(0, 1);
      await h.say('كمّل لتوصل 2048!', 'Go on until you reach 2048!');
    },
  },
  snake: {
    start: () => ({ snake: [7, 6, 5, 4].map((x) => ({ x, y: 9 })), food: { x: 11, y: 9 }, bonusFood: null, bonusTimer: 0, direction: 'RIGHT', nextDirection: 'RIGHT', score: 0, highScore: 0, speedMode: 'slow', wallMode: true, isGameOver: false, isPaused: true }),
    run: async (h) => {
      await h.say('الحية بتمشي لحالها، وكل لقمة بتطوّلها', 'The snake moves by itself, and every bite makes it longer');
      await h.wait(500);
      await h.key('ArrowDown', '▼'); await h.say('وجّهها بالأسهم', 'Steer with the arrows');
      await h.key('ArrowLeft', '◄'); await h.wait(700); await h.key('ArrowUp', '▲');
      await h.say('لا تخبط بالحيط ولا بحالك!', 'Do not hit the wall or yourself!');
    },
  },
  tetris: {
    start: () => ({ grid: grid(20, 10, (r, c) => (r > 15 && c < 9 ? 1 + ((r * 3 + c) % 7) : 0)), currentPiece: { type: 'I', shape: grid(4, 4, (r) => (r === 1 ? 1 : 0)), x: 3, y: 2 }, nextPieceType: 'T', heldPieceType: null, canHold: true, score: 0, base: 0, lines: 0, level: 1, isGameOver: false, isPaused: true, stage: 0, goal: 0, reached: 1 }),
    run: async (h) => {
      const b = 'main .touch-none.bg-black';
      await h.say('كبسة بتلف القطعة', 'A tap turns the piece');
      await h.tap(b, 0, 0.5, 0.4);
      await h.say('اسحب يمين وشمال لتحركها', 'Drag left and right to move it');
      await h.drag([h.at(b, 0, 0.4, 0.4), h.at(b, 0, 0.9, 0.4)], 900);
      await h.say('ونفضة لتحت بترميها', 'Flick down to drop it');
      await h.drag([h.at(b, 0, 0.7, 0.35), h.at(b, 0, 0.7, 0.75)], 130);
      await h.say('السطر الكامل بيختفي. 4 مع بعض = أحلى نقاط!', 'A full line disappears. 4 at once is the best!');
      await h.wait(800);
    },
  },
  stack: {
    run: async (h) => {
      const b = 'main .touch-none.cursor-pointer';
      h.say('اكبس لما تصير البلاطة فوق اختها بالضبط', 'Press when the slab is right above the other');
      for (let i = 0; i < 8; i++) {
        // One is left to stick out, to show what happens
        for (let k = 0; k < 400; k++) {
          const off = Math.abs(sandbox.play?.eye?.[0] ?? 0);
          if (i === 3 ? off > 0.5 && off < 0.9 : off < 0.13) break;
          await h.wait(8);
        }
        await h.tap(b, 0, 0.5, 0.75);
        await h.wait(300);
        if (i === 3) h.say('الزايد بينقص، والمضبوط بيكبّر برجك', 'What sticks out is cut. A perfect one keeps its size');
      }
    },
  },
  plane_shooter: {
    start: () => ({ v: 3, reached: 1, best: 0 }),
    run: async (h) => {
      h.say('حرّك إصبعك والطيارة بتلحقه، والضرب لحاله', 'Move your finger, the jet follows and shoots by itself');
      await h.chase(5500);
      h.say('جمّع الهدايا لتقوّي سلاحك، وخلّي القنبلة للزنقة', 'Collect gifts for better weapons, keep the bomb for trouble');
      await h.chase(8500);
    },
  },
  cake_shop: {
    start: () => ({ v: 1, solo: { day: 3, reached: 3, up: [3, 0, 1, 0, 0, 0] } }),
    run: async (h) => {
      await h.wait(1900);
      await h.say('شوف شو بده الزبون فوق راسه', 'See what the guest wants over the head');
      const lines = [['اكبس الفرن أبو نفس الشكل', 'Tap the oven with the same shape'], ['طلعت الكيكة! خدها', 'The cake is ready! Take it'], ['حط لون الكريما', 'Add the right cream'], ['وبعدها الزينة', 'Then the topping'], ['وسلّمها قبل ما يزعل!', 'Serve it before he gets upset!']];
      for (let i = 0; i < 9; i++) {
        for (let k = 0; k < 90 && !sandbox.play?.eye; k++) await h.wait(60);
        const at = sandbox.play?.eye;
        if (!at) break;
        if (lines[i]) await h.say(lines[i][0], lines[i][1]);
        await h.tap(SCENE, 0, at[0], at[1]);
        await h.wait(350);
        if (!i) await h.say('استنى الدائرة تصير خضرا ⏳', 'Wait until the ring turns green ⏳');
      }
      await h.wait(900);
    },
  },
  crowd_rush: {
    start: () => ({ bestStage: 1, bestScore: 0, resumeStage: 1 }),
    run: async (h) => {
      h.say('حرّك إصبعك يمين وشمال، والجيش بيلحقه', 'Move left and right and the army follows');
      await h.chase(6500);
      h.say('احسبها بسرعة: أي بوابة بتكبّر جيشك أكتر؟', 'Quick maths: which gate makes your army bigger?');
      await h.chase(11000);
    },
  },
  breakout: {
    start: () => ({ v: 2, reached: 1, best: 0 }),
    run: async (h) => {
      await h.say('حرّك المضرب، واكبس لتطلق الطابة', 'Move the bat and press to launch the ball');
      await h.glide([h.at(SCENE, 0, 0.62, 0.8), h.at(SCENE, 0, 0.5, 0.8)], 500);
      await h.tap(SCENE, 0, 0.5, 0.8);
      h.say('كسّر كل الطوب، والتقط الجوايز النازلة', 'Break all the bricks and catch what falls');
      await h.chase(12000);
    },
  },
  oracle_runes: {
    start: () => ({ v: 3, done: 10, n: 3, stars: '', tries: { 3: 10 } }),
    run: async (h) => {
      await h.say('وصّله لباب النور: بالأسهم أو اكبس وين بدك يروح', 'Bring him to the door of light: arrows, or press where to go');
      await h.tap('[aria-label="R"]'); await h.tap('[aria-label="R"]');
      await h.say('الحيط عالي؟ احمل حجرة وحطها درجة', 'The wall is too high? Use a stone as a step');
      await h.tap('[aria-label="الحل"], [aria-label="Solution"]');
      await h.wait(5200);
      await h.say('انتبه لا تسد الطريق على حالك!', 'Careful, do not lock yourself in!');
    },
  },
  battleship: {
    run: async (h) => {
      await h.say('رتّب سفنك، واكبس جاهز', 'Place your ships and press ready');
      await h.tap('main button.arcade-btn-primary.w-full');
      await h.wait(900);
      for (const [i, [x, y]] of ([[0.5, 0.45], [0.4, 0.55], [0.6, 0.55]] as Point[]).entries()) {
        if (!i) await h.say('اختار مربع وارمي عليه', 'Pick a square and fire');
        await h.tap('main canvas', 0, x, y);
        if (i === 1) h.say('نار = أصبت، ومي = راحت عليك. غرّق أسطوله كله!', 'Fire is a hit, water a miss. Sink the whole fleet!');
        await h.wait(2300);
      }
    },
  },
  solitaire: {
    start: () => ({
      stock: [], waste: [], foundations: ['S', 'H', 'D', 'C'].map((s) => Array.from({ length: 9 }, (_, i) => card(s + (i + 1)))),
      tableau: [cards('S13'), cards('H12'), [card('C10', false), card('D10')], cards('H13 S12 H11 S10'), cards('D13 C12 D11'), cards('C13 D12 C11'), cards('S11 H10')],
      score: 0, moves: 0, elapsedSeconds: 0, isWon: false,
    }),
    run: async (h) => {
      const c = (id: string) => `[data-card="${id}"] .pc-turn`;
      await h.say('رتّب الورق نازل: لون أحمر ولون أسود', 'Build down, red on black and black on red');
      const [x, y] = h.at(c('S13'));
      await h.drag([h.at(c('H12')), [x + 4, y + 26]], 800);
      await h.say('وطلّعهم فوق من الآص للشايب. كبسة بتكفي', 'Send them up from ace to king. One tap is enough');
      await h.tap(c('D10'));
      await h.say('لما ينكشف كل الورق بيترتب لحاله!', 'When nothing is hidden, the rest goes home by itself!');
      await h.wait(7500);
    },
  },
  basra: {
    start: () => ({
      hands: [cards('C7 H11 S2 D5'), cards('C13 S12 H8 D9')], table: cards('S3 H4 D6 C10'), deck: [], taken: [[], []], basras: [0, 0],
      turn: 0, starter: 0, last: 0, scores: [0, 0], round: 1, play: null, sum: null, winner: null, level: 'easy',
    }),
    run: async (h) => {
      const c = (id: string) => `[data-card="${id}"] .pc-turn`;
      await h.say('ورقتك بتاكل متلها، أو ورق مجموعه قدها: 3 + 4 = 7', 'A card takes its twin, or cards that add up to it: 3 + 4 = 7');
      await h.tap(c('C7'));
      await h.wait(2600);
      await h.say('والشب بياكل كل اللي عالطاولة!', 'And the jack takes everything on the table!');
      await h.tap(c('H11'));
      await h.wait(1500);
      await h.say('إذا فضّيت الطاولة بغير الشب، هي باصرة: 10 نقاط', 'Clear the table without a jack and it is a basra: 10 points');
    },
  },
  tarneeb: {
    start: () => ({
      rules: { kind: 0, goal: 41, min: 7, once: 0, force: 0, open: 0, none: 0, kaboot: 1, level: 1, seats: 2 }, phase: 'bid', dealer: 0, turn: 0, bids: [-1, 0, 0, 0], bidder: -1, trump: null,
      hands: four([12, 11, 10, 9, 7, 25, 24, 14, 38, 29, 50, 44, 41]), trick: [], lead: 1, voids: zero, took: zero, scores: [0, 0], gain: [], round: 1, winner: null,
    }),
    run: async (h) => {
      const c = (id: string) => `[data-card="${id}"] .pc-turn`;
      await h.wait(900);
      await h.say('كم أكلة بتقدر تاخد إنت وشريكك؟ ورقك قوي: اطلب 8', 'How many tricks can you and your partner take? Strong cards: bid 8');
      await h.tap('[data-bid="8"]');
      await h.say('طلبك أعلى طلب، فإنت بتسمّي الطرنيب. أكتر شي عندك بستوني', 'Yours is the highest bid, so you name the trumps. Spades are your longest');
      await h.tap('[data-suit="0"]');
      await h.say('الورقة الأعلى بتاكل. ابدا بالأص', 'The highest card takes the trick. Lead the ace');
      await h.tap(c('S1'));
      await h.wait(4300);
      await h.tap(c('H1'));
      await h.say('لازم تلعب من نفس النوع. وإذا ما معك، الطرنيب بياكل كلشي!', 'Follow the suit. If you have none, a trump beats everything!');
      await h.wait(2600);
    },
  },
  mork: {
    start: () => {
      // Spades 5 to 8 and three nines in the hand; the partner's run of hearts waits for its seventh card
      const mine = [3, 4, 5, 6, 20, 33, 46, 21, 104, 48], run = [15, 16, 17, 18, 19], floor = [36, 27], rest = Array.from({ length: 106 }, (_, i) => i).filter((c) => ![...mine, ...run, ...floor].includes(c));
      return {
        rules: { level: 1, seats: 2 }, phase: 'draw', dealer: 3, turn: 0, hands: [mine, ...[0, 1, 2].map((p) => rest.slice(p * 13, p * 13 + 13))], packs: [rest.slice(39, 50), rest.slice(50, 61)], stock: rest.slice(61),
        open: [0, 0], floor, melds: [[{ suit: 1, at: 3, cards: run }], []], got: [], ban: -1, parts: [], slam: false, scores: [0, 0], gain: [], round: 1, winner: null, trick: [], lead: 0, voids: [],
      };
    },
    run: async (h) => {
      const c = (id: string) => `[data-card="${id}"] .pc-turn`, pick = async (...ids: string[]) => { for (const id of ids) await h.tap(c(id)); };
      await h.wait(900);
      await h.say('أول شي اسحب ورقة، أو لمّ كل الأرض', 'First draw a card, or take the whole floor');
      await h.tap('[data-draw]');
      await h.say('متسلسل من نفس النوع: 3 ورقات أو أكتر، ونزّل', 'A run of one suit, three cards or more: lay it');
      await pick('S5', 'S6', 'S7', 'S8');
      await h.tap('[data-lay]');
      await h.wait(700);
      await h.say('وفيك تنزّل متماثل: 9 و 9 و 9', 'Equal cards work too: 9, 9 and 9');
      await pick('H9', 'C9', 'D9');
      await h.tap('[data-lay]');
      await h.wait(700);
      await h.say('ركّب على تنزيلات فريقك. 7 ورقات = مرك!', "Add to your team's melds. Seven cards make a mork!");
      await pick('H10', 'J104');
      await h.tap('[data-add]');
      await h.wait(400);
      if (h.$('[data-way]')) await h.tap('[data-way]');
      await h.say('بلا بديل بـ 20، ومع جوكر أو 2 بـ 10', 'Without a stand-in 20, with one joker or two 10');
      await h.wait(900);
      await h.say('لتعطي الدور للي بعدك: اكبس ورقة وزتها', 'To end your turn: tap a card and throw it');
      await pick('D11');
      await h.tap('[data-toss]');
      await h.wait(500);
      await h.say('اللي بيفضّي إيده بياخد مركه!', 'Empty your hand and take your pack!');
      await h.wait(1200);
    },
  },
  trix: {
    start: () => ({
      rules: { team: 0, mix: 0, kings: 4, dbl: 1, lock: 1, must: 0, level: 1, seats: 2 }, phase: 'pick', king: 0, over: 0, left: [0, 1, 2, 3, 4], game: -1, turn: 0, open: [], asked: 0, took: zero, bad: [[], [], [], []], pts: zero, scores: zero,
      rows: [[-1, -1], [-1, -1], [-1, -1], [-1, -1]], out: [], passed: -1, winners: null, hands: four([12, 11, 10, 9, 8, 22, 21, 20, 35, 34, 48, 49, 47]), trick: [], lead: 0, voids: zero,
    }),
    run: async (h) => {
      const c = (id: string) => `[data-card="${id}"] .pc-turn`;
      await h.wait(900);
      await h.say('هي مملكتك. بأول أربع ألعاب اللي بياكل بيخسر نقاط', 'This is your kingdom. In the first four games, taking cards costs points');
      await h.say('والتركس بيربّح! معك شباب كتير، اختاره', 'And trix pays! You hold many jacks, so choose it');
      await h.tap('[data-pick="4"]');
      await h.say('الشب بيفتح النوع', 'A jack opens its suit');
      await h.tap(c('S11'));
      for (let i = 0; i < 4; i++) {
        for (let k = 0; k < 30 && !h.$('.pc.can'); k++) await h.wait(250);
        if (i === 1) h.say('وبعده بينزل ورقة ورقة: فوق للأص، وتحت للتنين', 'Then card by card: up to the ace and down to the two');
        const next = [...document.querySelectorAll<HTMLElement>('.pc.can')].sort((a, b) => Number(b.dataset.card![0] === 'S') - Number(a.dataset.card![0] === 'S'))[0];
        if (next) await h.tap(c(next.dataset.card!));
        await h.wait(500);
      }
      await h.say('أول واحد بيخلّص ورقه بياخد 200!', 'The first to run out of cards gets 200!');
    },
  },
  tripeaks: {
    start: () => ({ v: 1, n: 1, reached: 1, best: 0 }),
    run: async (h) => {
      await h.say('ورقتك تحت. اكبس ورقة أكبر أو أصغر منها بواحد', 'Your card is below. Tap one that is one up or one down');
      let told = false;
      for (let i = 0; i < 10; i++) {
        const top = document.querySelectorAll('.pc.can');
        if (h.$('.pc.glow')) await h.tap('.pc.glow .pc-turn');
        else if (!told) {
          told = true;
          await h.say('ما في؟ اسحب ورقة جديدة من الرزمة', 'None fits? Take a new card from the pack');
        } else await h.tap(`[data-card="${(top[top.length - 1] as HTMLElement)?.dataset.card}"] .pc-turn`);
        if (i === 6) h.say('ورا بعض بدون سحب = نقاط أكتر', 'One after another without the pack scores more');
        await h.wait(500);
      }
    },
  },
  hearts: {
    run: async (h) => {
      const hand = 'main .arcade-panel .flex-wrap[dir=ltr] [role=button]';
      const mine = async () => {
        for (let i = 0; i < 30 && !/دورك|Your turn/i.test(document.querySelector('main')!.textContent!); i++) await h.wait(250);
        const n = [...document.querySelectorAll(hand)].findIndex((c) => !c.querySelector('.opacity-45'));
        if (n >= 0) await h.tap(hand, n);
        await h.wait(900);
      };
      await h.say('العب ورقة من نفس النوع اللي نزل', 'Play a card of the suit that was led');
      await mine();
      await h.say('اللي بيرمي أكبر ورقة بياخد اللي عالطاولة', 'The highest card takes the trick');
      await mine();
      await h.say('اهرب من الكوبة، ومن بنت البستوني (13 نقطة!)', 'Run from hearts, and from the queen of spades (13 points!)');
      await mine();
      await h.say('الأقل نقاط هو الفايز', 'The lowest score wins');
    },
  },
  uno: {
    start: () => {
      let id = 1;
      const c = (color: string, value: string) => ({ id: id++, color, value });
      return {
        playerCount: 2, hands: [[c('red', '7'), c('red', 'draw2'), c('wild', 'wild'), c('blue', '4')], [c('red', '1'), c('red', '3'), c('red', '9'), c('red', '6')]],
        drawPile: Array.from({ length: 40 }, (_, i) => c(PAINT[i % 4], String(1 + (i % 9)))), discardPile: [c('red', '5')], activeColor: 'red', currentTurn: 0, direction: 1,
        pendingDraw: 0, pendingKind: null, unoCalled: [false, false], winner: null, rules: { stacking: false, unoPenalty: false, randomPeek: false }, lastEvent: '',
      };
    },
    run: async (h) => {
      const mine = '.min-w-max > button', turn = async () => { for (let i = 0; i < 24 && (h.$(mine) as HTMLButtonElement)?.disabled; i++) await h.wait(250); await h.wait(400); };
      await h.say('ارمي ورقة من نفس اللون أو نفس الرقم', 'Play a card of the same colour or number');
      await h.tap(mine); await turn();
      await h.say('+2 بتخلّي خصمك يسحب ورقتين', '+2 makes the other draw two');
      await h.tap(mine); await turn();
      await h.say('والملونة بتغيّر اللون متل ما بدك', 'A wild card changes the colour');
      await h.tap(mine); await h.wait(500);
      await h.tap('.grid-cols-2 > button.h-16', 1); await h.wait(500);
      if (h.$('.animate-bounce')) await h.tap('.animate-bounce');
      await h.say('ضل معك ورقة؟ صيح UNO! وخلّصها لتربح', 'One card left? Call UNO! Then play it to win');
    },
  },
};

const Demo: React.FC<{ game: ArcadeGameId; ar: boolean; onPlay: () => void; children: () => React.ReactNode }> = ({ game, ar, onPlay, children }) => {
  const [round, setRound] = useState(1), [line, setLine] = useState(''), [end, setEnd] = useState(false), [cap, setCap] = useState('');
  const hand = useRef<HTMLDivElement>(null), box = useRef<HTMLDivElement>(null), tell = useRef(0);
  sandbox.play = { game, seed: 11, start: SCRIPTS[game].start?.() ?? null, done: () => {}, demo: true };

  useEffect(() => {
    let on = true, spot: Point = [innerWidth / 2, innerHeight * 0.8], held: Element | null = null;
    const wait = (ms: number) => new Promise<void>((ok, stop) => window.setTimeout(() => (on ? ok() : stop(tell)), Math.max(0, ms)));
    const show = (p: Point, ms = 0) => {
      spot = p;
      const s = hand.current!.style;
      s.transition = ms ? `transform ${ms}ms cubic-bezier(0.4, 0, 0.2, 1), opacity 300ms` : 'opacity 300ms';
      s.transform = `translate(${p[0]}px, ${p[1]}px)`;
      s.opacity = '1';
    };
    const press = (down: boolean) => {
      hand.current!.firstElementChild!.animate([{ scale: down ? '1' : '0.8' }, { scale: down ? '0.8' : '1' }], { duration: 110, fill: 'forwards' });
      if (down) hand.current!.lastElementChild!.animate([{ transform: 'scale(0.2)', opacity: 0.9 }, { transform: 'scale(1.5)', opacity: 0 }], 480);
    };
    const under = () => document.elementsFromPoint(...spot).find((e) => box.current?.contains(e) && !e.closest('[data-veil]')) || null;
    const fire = (type: string, to = held || under()) => {
      const o = { bubbles: true, cancelable: true, clientX: spot[0], clientY: spot[1], pointerId: 77, pointerType: 'mouse', isPrimary: true, buttons: held ? 1 : 0 };
      to?.dispatchEvent(type === 'click' ? new MouseEvent(type, o) : new PointerEvent(type, o));
    };
    const follow = async (way: Point[], ms: number) => {
      for (const p of way) {
        const from = spot, n = Math.max(1, Math.round(ms / 16)), t0 = performance.now();
        for (let k = 0; k < 1; ) {
          await wait(ms < 200 ? ms / Math.min(n, 5) - 4 : 12);
          k = Math.min(1, (performance.now() - t0) / ms);
          const e = held ? k : k * k * (3 - 2 * k);
          show([from[0] + (p[0] - from[0]) * e, from[1] + (p[1] - from[1]) * e]);
          fire('pointermove');
        }
      }
    };
    const $ = (sel: string, n = 0) => (box.current ? [...box.current.querySelectorAll(sel.replace(/(^|, )main /g, '$1'))][n] : undefined);
    const at = (sel: string, n = 0, fx = 0.5, fy = 0.5): Point => {
      const e = $(sel, n);
      e?.scrollIntoView({ block: 'nearest' });
      const r = e?.getBoundingClientRect();
      return r ? [r.x + r.width * fx, r.y + r.height * fy] : spot;
    };
    /** One press, at a place already chosen */
    const poke = async (to: () => Point) => {
      const p = to(), near = Math.hypot(p[0] - spot[0], p[1] - spot[1]) < 6;
      if (!near) {
        show(p, 380);
        await wait(400);
      }
      show(near ? p : to());
      press(true);
      held = under();
      fire('pointermove'); fire('pointerdown');
      await wait(90);
      const target = held;
      fire('pointerup');
      held = null;
      fire('click', target);
      press(false);
      await wait(70);
    };
    const h: Helper = {
      wait, $, at,
      tap: (sel, n, fx, fy) => poke(() => at(sel, n, fx, fy)),
      chase: async (ms) => {
        const t0 = performance.now();
        for (let last = t0, now = t0; now - t0 < ms; last = now, now = performance.now()) {
          const [x, y] = sandbox.play?.eye || [0.5, 0.8], to = at(SCENE, 0, Math.max(0.04, Math.min(0.96, x)), y), k = 1 - Math.exp((last - now) / 95);
          show([spot[0] + (to[0] - spot[0]) * k, spot[1] + (to[1] - spot[1]) * k]);
          fire('pointermove');
          await wait(12);
        }
      },
      say: async (a, b) => {
        setLine(ar ? a : b);
        await wait(800 + a.length * 26);
      },
      drag: async (way, ms = 600) => {
        show(way[0], 380);
        await wait(420);
        show(way[0]);
        press(true);
        held = under();
        fire('pointerdown');
        await wait(ms < 200 && way.length < 3 ? 10 : 160);
        await follow(way.slice(1), ms);
        fire('pointerup');
        held = null;
        press(false);
        await wait(200);
      },
      glide: (way, ms = 700) => follow(way, ms),
      key: async (k, label) => {
        // A phone has arrows on the screen, a computer has its keys
        const pad = [...box.current!.querySelectorAll('button')].find((b) => b.textContent!.trim() === label && b.offsetParent);
        if (pad) {
          const r = pad.getBoundingClientRect();
          return poke(() => [r.x + r.width / 2, r.y + r.height / 2]);
        }
        hand.current!.style.opacity = '0';
        setCap(label);
        window.dispatchEvent(new KeyboardEvent('keydown', { key: k, code: k, bubbles: true }));
        await wait(420);
        window.dispatchEvent(new KeyboardEvent('keyup', { key: k, code: k, bubbles: true }));
        setCap('');
      },
    };
    // The game cannot tell this hand from a real one, except that no real pointer can be captured for it
    const real = Element.prototype.setPointerCapture;
    Element.prototype.setPointerCapture = () => {};
    const quiet = (e: KeyboardEvent) => e.isTrusted && !['Tab', 'Enter', 'Escape'].includes(e.key) && e.stopImmediatePropagation();
    window.addEventListener('keydown', quiet, true);
    void (async () => {
      for (let i = 0; i < 60 && ($('[data-wait]') || !$('button')); i++) await wait(120);
      await wait(1100);
      if ($('[data-start]')) await h.tap('[data-start]');
      await SCRIPTS[game].run(h);
      await wait(900);
      hand.current!.style.opacity = '0';
      setEnd(true);
    })().catch((e) => {
      if (e !== tell) throw e;
    });
    return () => {
      on = false;
      Element.prototype.setPointerCapture = real;
      window.removeEventListener('keydown', quiet, true);
    };
  }, [round]);

  useEffect(
    () => () => {
      const mine = sandbox.play;
      queueMicrotask(() => sandbox.play === mine && (sandbox.play = null));
    },
    [],
  );

  const again = () => {
    setEnd(false);
    setLine('');
    setRound(round + 1);
  };
  return (
    <>
      <div className="arcade-panel flex items-center gap-2 p-1.5 ps-3 rounded-xl shrink-0 min-h-14" data-demo={end ? 'end' : 'on'}>
        <Hand className="w-5 h-5 arcade-accent shrink-0" />
        <p key={line} className="flex-1 text-sm sm:text-base font-extrabold leading-snug" style={{ animation: 'victory-pop 260ms both' }}>{line || (ar ? 'شوف كيف بتنلعب...' : 'See how it is played...')}</p>
        <button type="button" onClick={onPlay} className="arcade-btn-primary shrink-0 px-4 py-2.5 rounded-xl text-sm font-extrabold flex items-center gap-1.5 cursor-pointer"><Play className="w-4 h-4 fill-current" />{ar ? 'العب' : 'Play'}</button>
      </div>
      <div ref={box} className="relative flex-1 min-h-0 flex flex-col" key={round}>
        {children()}
        <div data-veil className="absolute inset-0 z-40 touch-none" />
      </div>
      <div ref={hand} dir="ltr" className="fixed left-0 top-0 pointer-events-none opacity-0" style={{ zIndex: 70 }}>
        <Pointer className="absolute w-14 h-14 -left-6 -top-1.5" fill="#fff" stroke="#10201b" strokeWidth={1.3} style={{ filter: 'drop-shadow(0 4px 6px #000a)' }} />
        <i className="absolute w-14 h-14 -left-7 -top-7 rounded-full border-4 border-amber-300 opacity-0" />
      </div>
      {cap && <div className="fixed left-1/2 bottom-[12%] -translate-x-1/2 w-16 h-16 rounded-2xl bg-white text-slate-900 text-3xl flex items-center justify-center border-b-8 border-slate-400 shadow-2xl pointer-events-none" style={{ zIndex: 70 }}>{cap}</div>}
      {end && (
        <div className="fixed inset-0 flex items-center justify-center bg-black/65 p-4" style={{ zIndex: 80 }}>
          <div className="arcade-mother-board rounded-3xl p-5 w-full max-w-xs text-center space-y-3" style={{ animation: 'victory-pop 380ms both' }}>
            <h3 className="text-2xl font-extrabold">{ar ? 'هيك بتنلعب. دورك!' : 'That is it. Your turn!'}</h3>
            <button type="button" data-play onClick={onPlay} className="arcade-btn-primary w-full py-3.5 rounded-2xl text-lg font-extrabold flex items-center justify-center gap-2 cursor-pointer"><Play className="w-5 h-5 fill-current" />{ar ? 'العب الآن' : 'Play now'}</button>
            <button type="button" onClick={again} className="arcade-btn w-full py-2.5 rounded-2xl text-sm font-bold flex items-center justify-center gap-2 cursor-pointer"><RotateCcw className="w-4 h-4" />{ar ? 'فرجيني مرة تانية' : 'Show me again'}</button>
          </div>
        </div>
      )}
    </>
  );
};
export default Demo;
