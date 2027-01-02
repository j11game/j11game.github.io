import { btManager, MOST, myName, type Link } from './bluetooth';

/**
 * With internet nobody scans anything: devices behind one router see each other's names through the server and are linked with
 * one tap. On one Wi-Fi the server only passes the greeting on and they talk directly; where a router keeps them apart, and with
 * everybody from the list of the whole world, the messages of the game go through the server. Nothing gets lost on that way: each
 * letter is repeated until the other device says that it came, and whoever drops out, even by closing the page, comes back to the same game.
 * Whoever closes the window of the world stays on the list for a while and plays on until somebody asks.
 */
const LOBBY = 'wss://pocketplay-lobby.j11game.workers.dev';
export interface Near { id: string; name: string; hosts?: boolean }
type Note = { t: 'ask' | 'yes' | 'no' | 'offer' | 'answer' | 'relay' | 'm' | 'bye'; name?: string; code?: string; sdp?: string; d?: object[] };
interface Peer { host: boolean; pc?: RTCPeerConnection; relay?: Link; timer?: number; /** Does not answer since this time; `off`: the server says that the line is closed */ lost?: number; off?: boolean }

/** Games over the server survive a reload: who I was and with whom I played */
const SEATS = 'pp_seats', WAIT = 120_000;
interface Seats { key: string; world: boolean; at: number; peers: Array<{ id: string; host: boolean; seat?: number }> }
const old = ((): Seats | null => {
  try {
    const x = JSON.parse(localStorage.getItem(SEATS) || 'null');
    return Date.now() - x.at < WAIT ? x : null;
  } catch { return null; }
})();
export const resumes = Boolean(old);
const KEY = old?.key || Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join('');
function keepSeats() {
  const list = [...peers].filter(([, p]) => p.relay).map(([id, p]) => ({ id, host: p.host, seat: p.relay!.seat }));
  if (list.length) localStorage.setItem(SEATS, JSON.stringify({ key: KEY, world, at: Date.now(), peers: list } satisfies Seats));
  else localStorage.removeItem(SEATS);
}
/** After this many ms without a direct way the server carries the messages */
const PATIENCE = 5000;
const peers = new Map<string, Peer>();
const fresh = () => ({ code: '', list: [] as Near[], ask: null as Near | null, wait: null as Near | null, say: '' as '' | 'no' | 'missing', down: false });
export type NearState = ReturnType<typeof fresh>;
/** Shows everybody who is looking for a game, not only the same Wi-Fi */
export let world = false;
/** Until when this device stays on the list of the world with the window closed */
let until = 0;
const STAY = 15 * 60_000;
let state = fresh(), seen = false, running = false, got = 0, tell: (s: NearState) => void = () => {};
const set = (p: Partial<NearState>) => tell((state = { ...state, ...p }));

/** The line to the server. `told` is what it knows about this device, `heard` and `pinged` show whether it still lives */
let ws: WebSocket | undefined, told = '', heard = 0, pinged = 0, miss = 0, next = 0, down = 0;
function dial() {
  const w = (ws = new WebSocket(`${LOBBY}/?key=${KEY}`));
  told = '';
  heard = pinged = Date.now();
  w.onmessage = ({ data }) => {
    if (ws !== w) return;
    heard = Date.now();
    miss = down = 0;
    if (data === 'pong') return;
    const m = JSON.parse(data);
    if (m.body) {
      w.send(JSON.stringify({ to: m.src, got: m.n }));
      if (had.has(m.src + m.n)) return;
      had.add(m.src + m.n);
      try { read(m.src, m.body); } catch { /* not for us */ }
    } else if (m.got || m.missing) waiting.get(m.got || m.missing)?.(m);
    else {
      if (m.away) for (const [id, p] of peers) {
        const off = m.away.includes(id);
        if (off !== !!p.off) p.lost = (p.off = off) ? p.lost || Date.now() : 0;
      }
      set({ code: m.code, list: m.near, down: false });
    }
  };
  // Back again: whoever gave me up meanwhile answers with a goodbye
  w.onopen = () => peers.forEach((p, id) => p.relay && post(id, { t: 'm', d: [] }).catch(() => {}));
  w.onclose = (e) => {
    if (ws !== w) return;
    hangUp();
    // The same player went on in another tab
    if (e.code === 4000) {
      seen = false;
      peers.forEach((p, id) => { peers.delete(id); p.relay && btManager.leave(p.relay); });
    }
  };
}
/** No answer to this within eight seconds means that the line is dead */
function ping() {
  if (ws?.readyState !== 1 || pinged > heard) return;
  pinged = Date.now();
  ws.send('ping');
}
/** The line is dead: another one follows, soon at first */
function hangUp() {
  const w = ws;
  ws = undefined;
  w?.close();
  down ||= Date.now();
  next = Date.now() + Math.min(5000, 400 * miss++);
  if (miss > 2) set({ down: true });
}
/** Letters that came already, and those that nobody has confirmed yet. Numbers go on rising after a reload. */
const had = new Set<string>(), waiting = new Map<number, (r: { missing?: number }) => void>();
let last = Date.now();
function post(to: string, note: Note, n = ++last) {
  return new Promise<{ missing?: number }>((ok, fail) => {
    if (ws?.readyState !== 1) return fail(new Error('no line'));
    const at = Date.now(), t = window.setTimeout(() => {
      waiting.delete(n);
      if (heard < at) ping();
      fail(new Error('late'));
    }, 5000);
    waiting.set(n, (r) => { clearTimeout(t); waiting.delete(n); ok(r); });
    ws.send(JSON.stringify({ to, n, body: note }));
  });
}
/** How this device is called: a computer or a phone, and the player's name or number */
const label = () => `${matchMedia('(pointer:fine)').matches ? '💻' : '📱'} ${myName() || state.code}`;

function end(id: string) {
  const p = peers.get(id);
  peers.delete(id);
  clearTimeout(p?.timer);
  if (p?.relay) btManager.leave(p.relay);
  else p?.pc?.close();
}

/** The way over the server: one letter after the other, each until it has come. */
function relay(id: string, p: Peer, seat?: number) {
  clearTimeout(p.timer);
  p.pc?.close();
  let box: string[] = [], busy = false;
  const flush = async () => {
    if (busy) return;
    busy = true;
    while (box.length && peers.get(id) === p)
      for (const d = box.splice(0, 50).map((x) => JSON.parse(x)), n = ++last; peers.get(id) === p; await new Promise((r) => setTimeout(r, 500)))
        if (await post(id, { t: 'm', d }, n).then((r) => !r.missing, () => false)) {
          p.lost = 0;
          break;
        } else if (ws?.readyState === 1) p.lost ||= Date.now();
    busy = false;
  };
  p.relay = {
    seat,
    send: (text) => {
      // A newer picture of the whole table makes the waiting one useless
      if (text.includes('"type":"STATE"')) box = box.filter((x) => !x.includes('"type":"STATE"'));
      box.push(text);
      void flush();
    },
    close: () => {
      if (peers.get(id) === p) peers.delete(id);
      post(id, { t: 'bye' }).catch(() => {});
      keepSeats();
    },
  };
  btManager.join(p.relay, p.host ? 'host' : 'guest');
  if (world) btManager.meet();
  keepSeats();
  set({ wait: null, ask: null });
}

async function connect(id: string, host: boolean, sdp?: string) {
  const p: Peer = peers.get(id) || { host };
  peers.set(id, p);
  // Between two countries the direct way fails too often, and it would show each of them the address of the other
  if (host && world) return detour(id, p);
  if (!host && btManager.status.connected) btManager.disconnect();
  if (!host && !sdp) {
    p.timer = window.setTimeout(() => { end(id); set({ wait: null, say: 'no' }); }, 30000);
    return;
  }
  try {
    const pc = (p.pc = new RTCPeerConnection({ iceServers: [{ urls: 'stun:stun.cloudflare.com:3478' }] }));
    const open = (dc: RTCDataChannel) => btManager.bindDataChannel(dc, pc, host ? 'host' : 'guest', () => {
      clearTimeout(p.timer);
      // The host may have given up at this very moment and switched to the server
      window.setTimeout(() => peers.get(id) === p && !p.relay && peers.delete(id), host ? 0 : 3000);
      if (world) btManager.meet();
      set({ wait: null, ask: null });
    });
    if (host) open(pc.createDataChannel('arcade'));
    else {
      pc.ondatachannel = (e) => open(e.channel);
      await pc.setRemoteDescription({ type: 'offer', sdp });
    }
    await pc.setLocalDescription(host ? await pc.createOffer() : await pc.createAnswer());
    await btManager.waitForIceGathering(pc, 700);
    await post(id, { t: host ? 'offer' : 'answer', sdp: pc.localDescription!.sdp });
    if (host) p.timer = window.setTimeout(() => detour(id, p), PATIENCE);
  } catch {
    if (host) detour(id, p);
    else post(id, { t: 'answer' }).catch(() => {});
  }
}
function detour(id: string, p: Peer) {
  if (peers.get(id) !== p || p.relay) return;
  clearTimeout(p.timer);
  post(id, { t: 'relay' }).then((r) => (r.missing ? Promise.reject() : relay(id, p))).catch(() => { end(id); set({ wait: null, say: 'no' }); });
}

/** Who has guests already stays the host, otherwise the one everybody taps on. */
const hosting = () => btManager.status.connected && btManager.status.role === 'host';

function read(from: string, n: Note) {
  const p = peers.get(from), w = state.wait;
  if (n.t === 'm') return p ? void (p.relay && n.d?.forEach((x) => btManager.take(p.relay!, JSON.stringify(x)))) : void post(from, { t: 'bye' }).catch(() => {});
  if (n.t === 'bye') return void (p && end(from));
  if (n.t === 'ask') {
    const who = { id: from, name: String(n.name || '').slice(0, 24), hosts: n.sdp === 'host' };
    // Both tapped each other at the same moment: the smaller number asks, the other one says yes
    if (w && (w.id === from || w.id === n.code)) return void (state.code > String(n.code) && answer(who, true));
    if (seen && !state.ask) set({ ask: who });
    else if (state.ask?.id !== from) post(from, { t: 'no', code: state.code }).catch(() => {});
    return;
  }
  if (n.t === 'answer') return void (p?.host && p.pc && (n.sdp ? p.pc.setRemoteDescription({ type: 'answer', sdp: n.sdp }) : Promise.reject()).catch(() => detour(from, p)));
  if (n.t === 'offer' && p && !p.host) return void connect(from, false, n.sdp);
  if (n.t === 'relay' && p && !p.host && !p.relay) return relay(from, p);
  if (!w || (w.id !== from && w.id !== n.code)) return;
  if (n.t === 'no') set({ wait: null, say: 'no' });
  if (n.t === 'yes') void connect(from, n.sdp !== 'host');
}

export function answer(who: Near, yes: boolean) {
  set({ ask: null, wait: yes ? who : null });
  const host = !who.hosts || hosting();
  if (yes && !host) void connect(who.id, false);
  post(who.id, { t: yes ? 'yes' : 'no', code: state.code, sdp: host ? 'host' : undefined }).then(() => { if (yes && host) void connect(who.id, true); }).catch(() => set({ wait: null, say: 'no' }));
}

/** Asks a device from the list, or by the number it shows. */
export function ask(who: Near) {
  set({ wait: who, say: '' });
  post(who.id, { t: 'ask', name: label(), code: state.code, sdp: hosting() ? 'host' : undefined })
    .then((r) => r.missing && set({ wait: null, say: 'missing' }))
    .catch(() => set({ wait: null, say: 'no' }));
}
export const stopAsking = () => set({ wait: null });

async function listen() {
  if (running) return;
  running = true;
  for (; seen || peers.size; await new Promise((r) => setTimeout(r, 300))) {
    const now = Date.now();
    if (until && now > until) {
      until = 0;
      seen = false;
      continue;
    }
    if (!ws) {
      if (now >= next) dial();
    } else if (now - (pinged > heard ? pinged : now) > 8000 || (ws.readyState === 0 && now - pinged > 10_000)) hangUp();
    else if (ws.readyState === 1) {
      if (now - pinged > 30_000) {
        ping();
        if (peers.size) keepSeats();
      }
      // Nobody answers from a screen that is off
      const show = seen && state.code && !(until && document.hidden) && (hosting() || !btManager.status.connected) ? label() : undefined;
      const hello = JSON.stringify({ show, world, with: [...peers].filter(([, p]) => p.relay).map(([id]) => id) });
      if (hello !== told) ws.send((told = hello));
    }
    // Who plays over the server: say who dropped out, and give up only after two minutes
    for (const [id, p] of [...peers]) if (p.relay && now - (p.lost || down || now) > WAIT) end(id);
    const far = [...peers.values()].filter((p) => p.relay);
    const lost = !far.length ? '' : down && now - down > 1500 ? 'me' : far.some((p) => p.lost) ? 'them' : '';
    if (lost !== (btManager.status.lost || '')) btManager.miss(lost);
  }
  hangUp();
  miss = down = next = 0;
  running = false;
}
// Back from a sleeping screen or a dead spot: do not wait for the next try
const wake = () => {
  if (document.hidden) return;
  next = 0;
  ping();
};
window.addEventListener('online', wake);
document.addEventListener('visibilitychange', wake);
window.addEventListener('pagehide', () => peers.size && keepSeats());

/** Shows this device to the others as long as the window for linking is open. */
export function watchNear(fn: (s: NearState) => void, all = false): () => void {
  tell = fn;
  seen = true;
  state = { ...fresh(), code: state.code, ask: until ? state.ask : null };
  until = 0;
  world = all;
  set({});
  void listen();
  return () => {
    tell = (s) => s.ask && window.dispatchEvent(new Event('near-ask'));
    if (world && !btManager.status.connected) return void (until = Date.now() + STAY);
    seen = false;
  };
}
export const full = () => btManager.status.here.length >= MOST;
if (old) {
  world = old.world;
  old.peers.sort((a, b) => (a.seat || 0) - (b.seat || 0)).forEach(({ id, host, seat }) => {
    const p: Peer = { host };
    peers.set(id, p);
    relay(id, p, seat);
  });
  void listen();
}
if (import.meta.env.VITE_TEST) Object.assign(window, { __near: peers });
