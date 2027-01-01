// The rules of Mork, checked without a screen: node scripts/check-mork.mjs [deals]
import assert from 'node:assert/strict';
import { createServer } from 'vite';
const vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true, include: [] } });
const M = await vite.ssrLoadModule('/src/games/mork.ts');
const { adds, layouts, legal, worth, standIns, newMork, mayOpen, draw, take, lay, add, toss, count, nextMork, think, hopeful, redeal, moved, shift, awaits, closes, JOKER } = M;

// 'S5' five of spades, "S5'" the one of the second pack, J and J' the jokers
const id = (n) => (n[0] === 'J' && n.length < 3 && !/\d|K|Q|A/.test(n.slice(1)) ? 104 + (n[1] ? 1 : 0) : 'SHCD'.indexOf(n[0]) * 13 + ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'].indexOf(n.slice(1).replace("'", '')) + (n.endsWith("'") ? 52 : 0));
const c = (s) => s.split(' ').filter(Boolean).map(id), ok = (s) => layouts(c(s)).length > 0;
const run = (at, s) => ({ suit: M.suit(c(s).find((x) => !M.wild(x))), at, cards: c(s) });

// What may be laid
for (const s of ['S5 S6 S7', 'S7 S5 S6', 'SA S2 S3', 'SQ SK SA', 'H9 S9 D9', "H9 H9' D9", 'S5 J S7', 'S5 D2 S7', 'J S5 H2', 'S5 J S7 D2 S9', 'H9 J S9 D2 C9', 'S2 S3 J S5', 'SA S2 S3 S4 S5 S6 S7 S8 S9 S10 SJ SQ SK SA\'']) assert(ok(s), `${s} is allowed`);
for (const s of ['S5 S6', 'S5 S6 H7', 'S5 S6 S8', 'S5 S6 J D2 S9', 'SK SA S3', 'S2 D2 H2', 'J J\' S2', "S5 S5' S6", 'H9 J D2 J\' C2']) assert(!ok(s), `${s} is not allowed`);
assert(!legal(run(2, 'S3 S4 J J\'')), 'two stand-ins side by side');
assert(!legal(run(1, 'S2 J S4')) && !legal(run(1, 'S2 J S4 S5')), 'no stand-in as the three above the two');
assert(legal(run(3, 'J S5 S6')), 'a stand-in as the four is fine');
assert(!legal(run(0, 'J S2 S3')), 'no stand-in below the two');
// 2-3-4-5-6-7-joker: the joker is the eight
const seven = layouts(c('S2 S3 S4 S5 S6 S7 J'))[0];
assert.deepEqual([seven.at, seven.cards.at(-1), worth(seven)], [1, 104, 10]);
assert.equal(layouts(c('S5 S6 S7 J')).length, 2, 'the player chooses the end');

// Worth of a mork
assert.equal(worth(layouts(c('S5 S6 S7 S8 S9 S10'))[0]), 0, 'six are no mork');
assert.equal(worth(layouts(c('S5 S6 S7 S8 S9 S10 SJ'))[0]), 20);
assert.equal(worth(layouts(c('S2 S3 S4 S5 S6 S7 S8'))[0]), 20, 'a two at home is no stand-in');
assert.equal(worth(layouts(c("H9 H9' S9 S9' D9 D9' J"))[0]), 10);
assert.equal(worth(layouts(c("H9 H9' S9 S9' D9 D2 J"))[0]), 0, 'burnt');
// The real card moves the stand-in to an end; the two goes home and the value comes back
let m = adds(run(3, 'S4 S5 J S7'), c('S6'))[0];
assert.deepEqual([m.at, m.cards], [3, c('S4 S5 S6 S7 J')]);
m = adds(run(2, 'S2 S4 S5 S6 S7 S8 D2'), c('S3'))[0];
assert.deepEqual([m.at, m.cards, worth(m)], [1, c('S2 S3 S4 S5 S6 S7 S8 D2'), 10]);
// Behind the king it sits on the ace, and no ace comes there any more
m = adds(run(9, 'S10 J SQ SK'), c('SJ'));
assert(m.some((x) => x.at === 9 && x.cards.at(-1) === 104) && adds({ suit: 0, at: 9, cards: c('S10 SJ SQ SK J') }, c('SA')).length === 0);
assert.equal(adds(run(4, 'S5 S6 S7'), c('S9 S8')).length, 1, 'several at once, in any order');
assert.equal(adds(run(4, 'S5 S6 S7'), c('S9')).length, 0);

// Emptying a hand
const base = (o) => ({ ...newMork(), turn: 0, turns: 20, phase: 'play', ...o }), clean = run(4, 'S5 S6 S7 S8 S9 S10 SJ'), dirty = run(4, 'H5 H6 H7 H8 H9 H10 J');
const hand = (s) => [c(s), c('D3 D4'), c('C3 C4'), c('D8 D9')];
let s = base({ hands: hand('C5'), melds: [[], []] });
assert.equal(toss(s, 0, id('C5')), s, 'no mork: the last card stays');
assert.equal(lay(base({ hands: hand('C5 C6 C7 C8') }), 0, c('C5 C6 C7')).hands[0].length, 4, 'one card alone would be stuck');
s = toss(base({ hands: hand('C5'), melds: [[dirty], []] }), 0, id('C5'));
assert.deepEqual([s.open, s.hands[0].length, s.turn, s.phase], [[1, 0], 11, 1, 'draw'], 'the pack is for the next turn');
s = lay(base({ hands: hand('C5 C6 C7'), melds: [[dirty], []] }), 0, c('C5 C6 C7'));
assert.deepEqual([s.open[0], s.hands[0].length, s.turn, s.phase], [1, 11, 0, 'play'], 'laid: the turn goes on');
for (const [melds, may] of [[[clean, clean], true], [[clean, dirty, dirty], true], [[clean, dirty], false], [[dirty, dirty, dirty, dirty], false]]) assert.equal(mayOpen({ open: [1, 0], melds: [melds, []] }, 0), may);
const same = layouts(c("C8 D8 H8 S8 C8' D8' H8'"))[0]; // seven equal cards are a clean mork too, but the last time a run is needed
assert.equal(worth(same), 20);
for (const [melds, may] of [[[same, same], false], [[same, dirty, dirty], false], [[same, clean], true]]) assert.equal(mayOpen({ open: [1, 0], melds: [melds, []] }, 0), may);
// Taking one single card and throwing the same one back
s = take(base({ phase: 'draw', hands: hand('C5 C6'), floor: c('H4') }), 0);
assert.equal(toss(s, 0, id('H4')), s);
assert.notEqual(toss(s, 0, id('C5')), s);

// The house rules
const taken = base({ melds: [[run(4, 'S5 J S7')], []], hands: [c('S6 H4 D9'), [1], [2], [3]] });
assert.notEqual(add(taken, 0, 0, c('S6')), taken);
// Laying before drawing, never throwing
const first = base({ phase: 'draw', open: [0, 0], floor: c('C9'), melds: [[run(4, 'H5 H6 H7')], []], hands: [c('S5 S6 S7 H8 D9'), [1], [2], [3]] });
let turn = lay(first, 0, c('S5 S6 S7'));
assert.deepEqual([turn.phase, turn.turn, turn.melds[0].length, turn.hands[0].length], ['draw', 0, 2, 2]);
assert.equal(toss(turn, 0, id('D9')), turn, 'no throw before a card is drawn');
assert.equal(lay(first, 1, [1]), first);
turn = add(turn, 0, 0, c('H8'));
assert.equal(turn.hands[0].length, 1, 'one card may stay, another one comes');
for (const next of [draw(turn, 0), take(turn, 0)]) assert.equal(toss(next, 0, id('D9')).turn, 1);
assert.equal(add({ ...first, hands: [c('H8'), [1], [2], [3]] }, 0, 0, c('H8')).hands[0].length, 1, 'no mork, so the hand cannot be emptied');
const opens = add({ ...first, melds: [[clean], []], hands: [c('SQ'), [1], [2], [3]] }, 0, 0, c('SQ'));
assert.deepEqual([opens.open[0], opens.hands[0].length, opens.phase], [1, 11, 'draw'], 'the pack is taken, and a card is still to be drawn');
// A stand-in goes from one end of a run to the other, and back
const wing = base({ melds: [[run(4, 'S5 S6 S2')], []], hands: [c('H9 S3 S8'), [1], [2], [3]] }), over = shift(wing, 0, 0);
assert.deepEqual([over.melds[0][0].at, over.melds[0][0].cards], [3, c('S2 S5 S6')]);
assert.deepEqual(shift(over, 0, 0).melds, wing.melds);
assert.equal(shift(wing, 1, 0), wing, 'only in your own turn');
assert.equal(shift({ ...wing, rules: { ...wing.rules, swap: 0 } }, 0, 0).melds, wing.melds, 'only when the rules allow it');
assert.deepEqual(add(over, 0, 0, c('S8')).melds[0][0].cards, c('S5 S6 S2 S8'), 'it moves by itself when a card needs it');
assert.deepEqual(moved(run(9, 'J SJ SQ SK')), [], 'never onto the ace');
assert.deepEqual([moved(run(4, 'S5 J S7')), moved(run(4, 'J S6 S7 J2')), moved(run(1, 'S2 S3 S4'))], [[], [], []]);
assert.deepEqual(moved(run(2, 'S3 S4 S5 S2'))[0], { suit: 0, at: 1, cards: c('S2 S3 S4 S5') }, 'the two goes home');
const fixed = { ...taken, rules: { ...taken.rules, swap: 0 } };
assert.equal(add(fixed, 0, 0, c('S6')), fixed, 'the joker stays where it lies');
for (const [first, meld, may] of [[10, dirty, true], [20, dirty, false], [20, clean, true]]) assert.equal(mayOpen(base({ rules: { ...M.MORK_BASE, first }, melds: [[meld], []] }), 0), may);

// Counting
const set = layouts(c('HA SA DA'))[0];
s = count(base({ open: [1, 1], hands: [c('S3'), c('DK'), [], c('J')], melds: [[clean, set], [dirty]] }), 0);
assert.deepEqual(s.parts, [[20, 1.5 + 4 + 4.5, -0.5, 0], [10, 1.5 + 3 + 1.5, -2.5, 0]]);
assert.deepEqual(s.gain, [30, 14], 'halves go up');
assert.deepEqual(count(base({ open: [1, 0], melds: [[clean, clean], [clean]] }), 0).gain, [80, 0], 'the slam');
{
  const slam = (rule, last, out = 0) => count(base({ rules: { ...M.MORK_BASE, slam: rule }, open: out ? [0, 1] : [1, 0], last, round: 2, melds: [[clean, clean], [clean]] }), out);
  assert.equal(slam(2, 0).winner, 0, 'two slams in a row win the game');
  for (const [rule, last] of [[2, undefined], [2, 1], [1, 0]]) assert.deepEqual([slam(rule, last).winner, slam(rule, last).gain[1]], [null, 0], 'one slam only counts 80 to 0');
  assert.equal(nextMork(slam(2, undefined)).last, 0);
  assert.equal(nextMork(slam(2, undefined, 1)).last, 1);
  assert.equal(nextMork(count(base({ open: [1, 1], round: 2, melds: [[clean, clean], [clean]] }), 0)).last, undefined, 'they opened: an ordinary deal ends the series');
  assert(!slam(0, 0).slam && slam(0, 0).gain[0] !== 80, 'by agreement it is counted like any other deal');
  // The lamp: what goes on with a clean run, also the second card after the first, and no joker
  const lit = (hand, meld) => M.joins(base({ melds: [[meld], []], hands: [c(hand), [], [], []] }), 0, true);
  assert.deepEqual(lit('S9 S8 H4 J D8', run(4, 'S5 S6 S7')), c('S9 S8'));
  assert.deepEqual(lit('S9 H4', run(4, 'S5 S6 S7')), []);
}
// Out of turn: once the partner has finished a turn, and not while the partner plays
{
  const at = (turn, turns, o = {}) => base({ lead: 0, turn, turns, phase: 'draw', hands: hand('S8 C5 C6 C7 D9'), melds: [[run(4, 'S5 S6 S7')], []], ...o });
  for (const [turn, turns, may] of [[0, 0, true], [1, 1, false], [2, 2, false], [3, 3, true], [0, 4, true], [1, 5, true], [2, 6, false], [3, 7, true], [1, undefined, true]]) {
    const x = at(turn, turns), y = lay(x, 0, c('C5 C6 C7')), z = add(x, 0, 0, c('S8'));
    assert.deepEqual([y !== x, z !== x], [may, may], `turn of ${turn} after ${turns}`);
    if (may) assert.deepEqual([y.turn, y.phase, y.turns, y.hands[0].length], [turn, 'draw', turns, 2], 'whose turn it is does not change');
  }
  // The dealer's partner starts: seat 1 has not played yet when 3 leads
  assert.equal(M.mayLay(at(0, 1, { lead: 3 }), 3), false);
  assert.equal(M.mayLay(at(2, 3, { lead: 3 }), 3), true);
  const x = at(3, 3, { phase: 'play', got: c('H4'), ban: id('H4') });
  assert.equal(toss(x, 0, id('D9')), x, 'nothing is thrown out of turn');
  assert.equal(draw(at(3, 3), 0).stock.length, 76 - 49);
  const p = lay({ ...x, hands: hand('C5 C6 C7'), melds: [[dirty], []] }, 0, c('C5 C6 C7'));
  assert.deepEqual([p.open[0], p.hands[0].length, p.turn, p.got, p.ban], [1, 11, 3, c('H4'), id('H4')], 'the pack comes, and the other goes on as before');
  assert.equal(lay({ ...x, hands: hand('C5 C6 C7 C8') }, 0, c('C5 C6 C7')).hands[0].length, 1, 'out of turn one card may stay: another is drawn first');
  assert.equal(nextMork(count(base({ turns: 9 }), -1)).turns, 0);
}
// What the computer must not do at the table
for (let k = 0; k < 20; k++) for (const level of [1, 2]) {
  const deck = Array(30).fill(0), mate = (h, melds, o = {}) => think(base({ hands: hand(h), melds: [melds, []], stock: deck, ...o }), 0, level);
  // From the eight to the ace it is a 20: the eight is its head, and the nine is the middle of a suit
  assert.deepEqual(mate('S8 D4 C9', [run(9, 'S10 SJ SQ SK')]).floor, c('D4'), 'neither the head nor the middle is thrown');
  assert.equal(mate("H6 D6 C6 S9 SQ D3 D8 C10 HK C3", [dirty]).melds[0].length, 1, 'no three sixes while the hand is full');
  let x = base({ hands: hand("C5 J J'"), melds: [[dirty], []], stock: deck });
  for (let n = 0; n < 4 && !x.open[0]; n++) x = think(x, 0, level);
  assert.equal(x.open[0], 1, 'one card between two jokers, to open');
}
assert.equal(think(base({ hands: hand('S5 S6 S7 D3 DK'), stock: Array(30).fill(0), turns: 3 }), 0, 2).melds[0].length, 0, 'the best ones show nothing in the first two rounds');
assert.equal(think(base({ hands: hand('S5 S6 S7 D3 DK'), stock: Array(30).fill(0), turns: 8 }), 0, 2).melds[0].length, 1);
{
  const x = toss(take(base({ phase: 'draw', hands: hand('C5 C6'), floor: c('H4 H5') }), 0), 0, id('H5'));
  assert.deepEqual([x.took[0], x.threw[0], x.took[1]], [c('H4 H5'), c('H5'), []], 'the table remembers who took and threw what');
}
// What the partner collects is thrown to him, unless the next one collects it too
for (let k = 0; k < 20; k++) for (const [next, gift] of [['', 'H3'], ['H3', 'C4']]) {
  const took = [[], c(next && "H4'"), c('H4 H5'), []], hands = [c('H3 C4'), c("H4' D9"), c('H4 H5 D9'), c('D8 D9')];
  assert.deepEqual(think(base({ hands, took, stock: Array(30).fill(0) }), 0, 2).floor, c(gift));
}
// A card they have in a run already is safe, whatever it is
for (let k = 0; k < 20; k++) assert.deepEqual(think(base({ hands: hand('DJ D5 C9'), melds: [[], [run(10, 'DJ DQ DK DA')]], stock: Array(30).fill(0) }), 0, 1).floor, c('DJ'));
assert.deepEqual(M.fresh(c('H7 H8 HJ C5 C8 C9 C10 CJ D7 DJ'), false).sort((a, b) => a - b), c('C8 C9 C10 CJ'), 'the run shines, not the three jacks');
assert.deepEqual([false, true].map((sets) => M.fresh(c('S3 H3 D3 C8 C9 C10'), sets).length), [3, 3], 'equal cards only for who sorts by them');
assert.deepEqual(M.fresh(c('S3 H3 D3 C8 C9 C10'), true).sort((a, b) => a - b), c('S3 H3 D3').sort((a, b) => a - b));
assert.deepEqual([false, true].map((sets) => M.joins(base({ melds: [[layouts(c('SK HK DK'))[0], run(4, 'S5 S6 S7')], []], hands: [c('CK S8 D4'), [], [], []] }), 0, sets).length), [1, 2], 'and so for what goes on with equal cards');
// Five or six clean cards are not spoiled while there is a stock, unless the needed cards are gone
for (const n of [2, 4, 8]) for (const cards of ['S5 S6 S7 S8 S9', 'S5 S6 S7 S8 S9 S10']) assert(hopeful(base({ stock: Array(n).fill(0) }), run(4, cards)), `${cards} with ${n} left`);
assert.equal(count(base({ round: 2, open: [0, 1], hands: [[], [], [], []], melds: [[], []] }), -1).gain[0], -10);
const none = count(base({ round: 1, dealer: 2, open: [0, 0], melds: [[clean], []] }), -1);
assert.deepEqual([none.scores, redeal(none), nextMork(none).round, nextMork(none).dealer], [none.scores.map(() => 0), true, 1, 2], 'nobody opened: dealt again');
assert.equal(nextMork({ ...none, open: [1, 0] }).round, 2);
assert.equal(count(base({ scores: [201, 201], open: [1, 1], hands: [[], [], [], []] }), -1).winner, null, 'a draw goes on');
assert.equal(count(base({ scores: [195, 203], open: [1, 1], hands: [[], [], [], []], melds: [[clean], []] }), -1).winner, 0, 'the higher one wins');

// How the computer thinks
const six = run(4, 'S5 S6 S7 S8 S9 S10'), early = { turn: 0, open: [0, 0], stock: Array(24).fill(0), floor: [], ban: -1 };
const wait = base({ ...early, melds: [[six], []], hands: [c('J HA H9 D9 C9 H3 DK CJ C5 D7'), [1], [2], [3]] });
assert(hopeful(wait, six), 'the four and the jack may still come');
for (const level of [0, 1, 2]) for (let i = 0; i < 30; i++) {
  const next = think(wait, 0, level);
  assert.equal(next.phase, 'draw', 'no joker on a clean run, and no three nines at the start');
  assert(!M.wild(next.floor[0]));
}
const gone = [layouts(c("S2 S3 S4"))[0], layouts(c("S3' S4' S5'"))[0], layouts(c("SJ SQ SK"))[0], layouts(c("SJ' SQ' SK'"))[0]];
const lost = { ...wait, melds: [[six], gone] };
assert(!hopeful(lost, six), 'both fours and both jacks lie there');
assert.equal(worth(think(lost, 0, 2).melds[0][0]), 10, 'then ten is better than nothing');
assert.equal(think({ ...wait, hands: [c('HK DK CK H7 D5 C9 S3 H9 D7 C4'), [1], [2], [3]] }, 0, 2).melds[0].length, 2, 'three kings may lie down');
const two = think({ ...lost, melds: [[six], gone], hands: [c('J D2 S2 H9 C5 DK'), [1], [2], [3]] }, 0, 2);
assert(two.melds[0][0].cards.includes(id('S2')), 'of all stand-ins the two of the same suit');
const front = adds(run(3, 'S4 S5 S6 S7 S8 S9'), c('S2'))[0];
assert.deepEqual([front.at, worth(front), worth(adds(front, c('S3'))[0])], [2, 10, 20], 'in front, where it goes home when the three comes');
// Jokers and twos are not thrown while there is another card
const joker = base({ hands: [[JOKER, ...c('C2 S9')], [1], [2], [3]] });
for (const x of [JOKER, id('C2')]) assert.equal(toss(joker, 0, x), joker);
assert.equal(toss(joker, 0, id('S9')).turn, 1);
assert.equal(toss({ ...joker, hands: [[JOKER, id('C2')], [1], [2], [3]] }, 0, JOKER).turn, 1, 'nothing but jokers: one may go');
assert.equal(toss({ ...joker, ban: id('S9') }, 0, JOKER).turn, 1, 'the only other card may not go back');
// The last card of the stock: that turn is played to its end, and then it is counted
{
  let x = draw(base({ phase: 'draw', open: [0, 1], stock: c('C9'), hands: hand('D3 D5') }), 0);
  assert.deepEqual([x.phase, x.turn, x.stock.length], ['play', 0, 0], 'the last one goes on');
  x = toss(x, 0, id('C9'));
  assert.deepEqual([x.phase, redeal(x), x.parts.length], ['sum', false, 2]);
  x = toss(draw(base({ phase: 'draw', round: 4, dealer: 2, scores: [30, 50], stock: c('C9'), hands: hand('D3 D5') }), 0), 0, id('C9'));
  assert.deepEqual([x.phase, x.gain, x.scores, nextMork(x).round, nextMork(x).dealer], ['sum', [0, 0], [30, 50], 4, 2], 'nobody opened: nothing counts, in any deal');
  x = toss(base({ open: [0, 1], stock: [], melds: [[dirty], []], hands: hand('D3') }), 0, id('D3'));
  assert.deepEqual([x.phase, x.open[0], x.hands[0].length], ['sum', 0, 11], 'a pack taken with the very last card was not played');
}
// A pack that was taken and not played is not opened
{
  const pack = c('S5 S6 S7 H3 H4 DQ CQ CK D9 C4 DA'), full = { stock: c('C9 C10 D5 D6 D7'), floor: [], packs: [pack], melds: [[dirty], []], hands: hand('D3') };
  let x = toss(base({ ...full, open: [0, 0] }), 0, id('D3'));
  assert.deepEqual([x.open[0], count(x, -1).open[0], count(x, -1).gain, count(x, 0).open[0]], [1, 0, [0, 0], 1], 'taken, not played: nobody opened');
  const y = count({ ...x, open: [1, 1] }, -1);
  assert.deepEqual([y.parts[0][3], y.parts[1][3]], [-10, 0], 'and it costs ten when the others did open');
  assert.equal(count({ ...x, open: [1, 1] }, 1).slam, true, 'so the others can still make 80 to 0');
  x = lay({ ...x, turn: 0, phase: 'play' }, 0, c('S5 S6 S7'));
  assert.equal(count(x, -1).open[0], 1, 'one meld from it and it counts');
}
// The losers deal, the winners begin
for (const [dealer, gain, hands, next] of [[0, [50, 10], [1, 1, 1, 1], 1], [0, [10, 50], [1, 1, 1, 1], 2], [1, [50, 10], [1, 1, 1, 1], 3], [3, [10, 50], [1, 1, 1, 1], 0], [0, [50, 10], [0, 1, 1, 1], 3], [2, [10, 50], [1, 1, 1, 0], 2], [1, [20, 20], [1, 1, 1, 1], 2]]) {
  const x = nextMork({ ...base({ dealer, open: [1, 1], hands: hands.map((n) => Array(n).fill(3)) }), phase: 'sum', gain, winner: null });
  assert.deepEqual([x.dealer, x.turn, x.hands[x.turn].length, x.pet], [next, (next + 1) % 4, 15, gain[0] !== gain[1]], `dealer ${dealer}, ${gain}`);
  if (x.pet) assert(gain[x.turn % 2] > gain[1 - (x.turn % 2)], 'who begins has won');
}
// The user's table: 8 to queen of clubs lies there, the six and the seven are thrown, and a foe holds one card
{
  const at = (turn, floor, more = {}) => ({ ...base({ phase: 'draw', turn, open: [0, 1], turns: 30, stock: Array(11).fill(3), floor: c(floor), melds: [[run(7, 'C8 C9 C10 CJ CQ'), run(3, 'D4 D5 D6 D7 D8')], [run(0, 'HA H2 H3 H4 H5 H6 H7')]] }), hands: [c('S4 S6 S10 SJ'), c("H9 HJ S9 D2 C3 DK SK CA"), c('S3 D10 HQ S8'), c('CK')], ...more });
  for (const level of [0, 1, 2]) for (let k = 0; k < 10; k++) {
    let x = think(at(2, "C6 C7"), 2, level);
    assert.equal(x.floor.length, 0, `a 20 on the floor is taken (level ${level})`);
    for (let i = 0; i < 9 && x.turn === 2 && x.phase === 'play'; i++) x = think(x, 2, level);
    if (level) assert.equal(worth(x.melds[0][0]), 20, 'and laid at once');
    if (level) for (const floor of ['C6', 'C7', 'S5 C6', 'H10 C7']) assert.equal(think(at(2, floor), 2, level).floor.length, 0, `the head of a 20 is taken: ${floor}`);
    if (level) for (const seat of [1, 3]) assert.equal(think(at(seat, "C6 C7 C6'"), seat, level).floor.length, 0, 'a foe does not leave a 20 for the next one');
    if (level) assert.notEqual(think({ ...at(1, 'C6 S5'), phase: 'play', hands: [[1], c('C7 HJ SK'), [2], [3]] }, 1, level).floor.at(-1), id('C7'), 'nor throws the card that ends it');
  }
}
// 10 J Q lies there with a two at its end: the ace would close it in, so it waits, but not when time is short
const free = { ...wait, rules: { ...wait.rules, swap: 1 }, open: [0, 0], floor: [], melds: [[run(9, 'S10 SJ SQ C2')], []], hands: [c('SA D3 H6 C8 D10 H9 CQ C4 HK H3'), [1], [2], [3]] };
assert(closes(free.melds[0][0], adds(free.melds[0][0], c('SA'))[0]));
for (let i = 0; i < 30; i++) assert(think(free, 0, i % 3).hands[0].includes(id('SA')), 'the ace waits');
assert(!think({ ...free, rules: { ...free.rules, swap: 0 } }, 0, 2).hands[0].includes(id('SA')), 'a stand-in that never moves cannot be closed in');
assert(!think({ ...free, stock: Array(5).fill(0) }, 0, 2).hands[0].includes(id('SA')), 'late, everything goes down');
// 7-8-9 lies there and 3-4-5 is in the hand: it waits for the six
const split = { ...wait, melds: [[run(6, 'D7 D8 D9')], []], hands: [c('D3 D4 D5 S9 H10 CQ C2 HK S4 H7'), [1], [2], [3]] };
for (let i = 0; i < 30; i++) for (const level of [0, 1, 2]) {
  const next = think(split, 0, level);
  assert(next.melds[0].length === 1 && c('D3 D4 D5').every((x) => next.hands[0].includes(x)), 'two short runs never become one');
}
let six20 = { ...split, hands: [[...split.hands[0], id('D6')], [1], [2], [3]] };
for (let i = 0; i < 4; i++) six20 = think(six20, 0, 2);
assert.equal(worth(six20.melds[0][0]), 20, 'and then they all go down');
assert(!awaits({ ...split, melds: [split.melds[0], [layouts(c('S6 H6 D6'))[0], layouts(c("C6 H6' D6'"))[0]]] }, 0, c('D3 D4 D5')), 'both sixes are gone: no reason to wait');
assert.equal(think({ ...split, stock: Array(5).fill(0) }, 0, 2).melds[0].length, 2, 'nor when the deal is about to end');
const pick = { ...wait, phase: 'draw', floor: c('SJ H4 D8 CQ') };
assert.equal(think(pick, 0, 0).floor.length, 0, 'it picks up what the team needs');
assert.equal(think({ ...pick, open: [0, 1] }, 0, 0).floor.length, 0, 'a 20 also when the others are about to end');
assert.equal(think({ ...pick, open: [0, 1], floor: c('H4 D8 CQ') }, 0, 0).floor.length, 3, 'but nothing less');

// Whole games of the computer: nothing gets lost, nobody gets stuck
const N = Number(process.argv[2] || 60), sum = { deals: 0, turns: 0, out: 0, slam: 0, open: 0, gain: 0, take: 0, morks: 0 }, wins = [0, 0], times = [];
const levels = (process.argv[3] || '1,0').split(',').map(Number);
const all = (g) => [...g.stock, ...g.packs.flat(), ...g.floor, ...g.hands.flat(), ...g.melds.flat().flatMap((x) => x.cards)];
for (let i = 0; i < N; i++) {
  let g = newMork({ ...M.MORK_BASE, swap: i % 2, first: i % 4 < 2 ? 10 : 20 });
  for (let k = 0; g.winner === null; k++) {
    assert(k < 60000, 'a game must end');
    if (g.phase === 'sum') { g = nextMork(g); continue; }
    const t0 = performance.now(), next = think(g, g.turn, levels[(g.turn + i) % 2]);
    times.push(performance.now() - t0);
    assert.notEqual(next, g, `stuck: ${JSON.stringify(g)}`);
    if (g.phase === 'draw' && !next.floor.length) sum.take++;
    if (g.phase === 'draw') sum.turns++;
    assert.equal(new Set(all(next)).size, 106);
    assert(next.melds.flat().every(legal));
    assert(next.phase === 'sum' || next.hands.every((h) => h.length > 0));
    if (next.phase === 'sum') { sum.deals++; sum.out += Number(next.hands.some((h) => !h.length)); sum.slam += Number(next.slam); sum.open += next.open[0] + next.open[1]; sum.gain += next.gain[0] + next.gain[1]; sum.morks += next.melds.flat().filter(M.isMork).length; }
    g = next;
  }
  wins[(g.winner + i) % 2]++;
}
times.sort((a, b) => a - b);
const per = (n) => (n / sum.deals).toFixed(2);
console.log(`PASS ${N} games, ${(sum.deals / N).toFixed(1)} deals each | in a deal: turns ${per(sum.turns)}, floor taken ${per(sum.take)}, emptied out ${per(sum.out)}, slam ${per(sum.slam)}, packs ${per(sum.open)}, morks ${per(sum.morks)}, points ${per(sum.gain / 2)} | levels ${levels} won ${wins} | slowest step ${times.at(-1).toFixed(1)} ms, state ${JSON.stringify(newMork()).length} bytes`);
await vite.close();
process.exit(0);
