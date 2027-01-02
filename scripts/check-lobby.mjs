// The lobby without a network: node scripts/check-lobby.mjs [people]
import assert from 'node:assert/strict';
import { createServer } from 'vite';

/** One socket and its other end; what the server sends lands in `got` */
export class Line {
  readyState = 1; got = []; data = null; tags = [];
  send(x) { if (this.readyState !== 1) throw new Error('closed'); this.got.push(JSON.parse(x)); this.onsend?.(x); }
  close(code) { if (this.readyState !== 1) return; this.readyState = 3; this.onclose?.(code); }
  serializeAttachment(x) { this.data = JSON.stringify(x); }
  deserializeAttachment() { return JSON.parse(this.data); }
}
Object.assign(globalThis, {
  WebSocketPair: class { 0 = {}; 1 = new Line(); },
  WebSocketRequestResponsePair: class {},
  Response: class { constructor(body, o = {}) { Object.assign(this, { body, status: 200, ...o }); } },
});
export function room(Lobby) {
  const lines = [], ctx = { setWebSocketAutoResponse() {}, getWebSocketAutoResponseTimestamp: (w) => w.ping || null, getWebSockets: (t) => lines.filter((l) => l.readyState === 1 && (!t || l.tags.includes(t))), acceptWebSocket: (w, tags) => { w.tags = tags; lines.push(w); } };
  // A new object for every event: whatever it remembers by itself is lost when it sleeps
  return {
    lines,
    async join(id, net = 'home', flag = '', me = '') { const r = await new Lobby(ctx).fetch({ url: `https://x/?${new URLSearchParams({ id, net, flag, me })}` }); return r.status === 101 ? lines.at(-1) : r.status; },
    say: (l, x) => new Lobby(ctx).webSocketMessage(l, typeof x === 'string' ? x : JSON.stringify(x)),
    drop(l) { l.close(); new Lobby(ctx).webSocketClose(l); },
  };
}

if (process.argv[1]?.endsWith('check-lobby.mjs')) {
  const vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true, include: [] } });
  const { Lobby } = await vite.ssrLoadModule('/cloudflare-worker/lobby/lobby.ts'), r = room(Lobby);
  const id = (n) => n.toString(16).padStart(12, '0'), last = (l) => l.got.at(-1), names = (l) => last(l).near.map((x) => x.name);

  const a = await r.join(id(1), 'h1', '🇯🇴'), b = await r.join(id(2), 'h2', '🇰🇼'), c = await r.join(id(3), 'h1', '🇯🇴');
  for (const [l, n, world] of [[a, 'Ali', true], [b, 'Sara', true], [c, 'Omar', false]]) r.say(l, { show: n, world });
  assert.deepEqual(names(a), ['🇰🇼 Sara'], 'the world sees the world, not one home');
  assert.deepEqual(names(c), [], 'a home does not see the world');

  r.say(a, { to: id(2), n: 7, body: 'hi' });
  assert.deepEqual(last(b), { src: id(1), n: 7, body: 'hi' });
  r.say(b, { to: id(1), got: 7 });
  assert.deepEqual(last(a), { got: 7 }, 'the letter is confirmed by who got it');
  r.say(a, { to: id(9), n: 8, body: 'x' });
  assert.deepEqual(last(a), { missing: 8 }, 'nobody there');
  r.say(b, { to: last(c).code, n: 9, body: 'by number' });
  assert.equal(last(c).body, 'by number');

  // Open tables: seen by whoever looks, except by those who may not come in; who only plays is not bothered with lists
  const d = await r.join(id(20), 'h5', '🇸🇾', id(70)), e = await r.join(id(21), 'h6', '', id(71));
  r.say(d, { show: 'Dana', world: true, look: false, open: 'mork:po', door: [] });
  assert.deepEqual(last(d).near, [], 'no list for who does not look');
  r.say(e, { world: true, look: true });
  assert.deepEqual(last(e).near.find((x) => x.name.includes('Dana')), { id: id(20), name: '🇸🇾 Dana', me: id(70), open: 'mork:po' });
  const quiet = d.got.length;
  for (const [door, only, sees] of [[[id(71)], false, false], [[], true, false], [[id(71)], true, true]]) {
    r.say(d, { show: 'Dana', world: true, look: false, open: 'mork:o', only, door });
    assert.equal(last(e).near.some((x) => x.id === id(20)), sees, `door ${door} only ${only}`);
  }
  r.say(e, { to: id(20), n: 1, body: { t: 'ask' } });
  assert.equal(last(d).me, id(71), 'the server says who asks');
  assert.equal(d.got.length, quiet + 4);
  r.drop(d);
  assert.equal(last(e).lost, id(20), 'a broken line is told apart from a closed table');
  r.drop(e);

  // They play: both leave the list, one drops out and comes back
  r.say(a, { world: true, with: [id(2)] });
  assert.deepEqual(names(b), [], 'who plays is not on the list');
  r.say(b, { world: true, with: [id(1)] });
  r.drop(b);
  assert.deepEqual(last(a).away, [id(2)], 'told at once who dropped out');
  const b2 = await r.join(id(2), 'h2');
  assert.deepEqual(last(a).away, [], 'and who came back');
  const b3 = await r.join(id(2), 'h2');
  assert(b2.readyState === 3 && b3.readyState === 1 && !last(a).away.length, 'the newest line of a device counts');
  b3.ping = new Date(Date.now() - 200_000);
  r.say(a, { to: id(2), n: 10, body: 'x' });
  assert.deepEqual(last(a), { missing: 10 }, 'a line that is silent for minutes is dead');

  for (const bad of ['{', '5', 'null', '{"to":{}}', '{"to":"x","n":1,"body":"y"}', JSON.stringify({ show: {}, with: 'z', world: 3 })]) r.say(c, bad);
  const many = [];
  for (let i = 0; i < 70; i++) many.push(await r.join(id(1000 + i), 'school'));
  assert(many[59].got && many[60] === 503, 'not more than sixty lines from one house');

  const crowd = room(Lobby), people = Number(process.argv[2]) || 300, t = performance.now();
  for (let i = 0; i < people; i++) crowd.say(await crowd.join(id(i + 1), `n${i}`, '🇸🇾'), { show: `P${i}`, world: true });
  assert.equal(last(crowd.lines[0]).near.length, 30);
  assert.equal(new Set(crowd.lines.map((l) => l.deserializeAttachment().code)).size, people, 'every number only once');
  console.log(`PASS, ${people} people came one after the other in ${Math.round(performance.now() - t)} ms, a list has ${JSON.stringify(last(crowd.lines[0])).length} bytes`);
  await vite.close();
}
