import { btManager, MOST, myName, TALK, type Link } from './bluetooth';

/**
 * With internet nobody scans anything: devices behind one router see each other's names through the server and are linked with
 * one tap. On one Wi-Fi the server only passes the greeting on and they talk directly; where a router keeps them apart, and with
 * everybody from the list of the whole world, the messages of the game go through the server. Nothing gets lost on that way: each
 * letter is repeated until the other device says that it came, and whoever drops out, even by closing the page, comes back to the same game.
 * A game against the computer may be open as well (openTable): whoever finds it in the list takes the chair of a computer player at once.
 * Whoever closes the window of the world stays on the list for a while and plays on until somebody asks.
 */
const LOBBY = 'wss://pocketplay-lobby.j11game.workers.dev';
export interface Near { id: string; name: string; hosts?: boolean; /** The player behind it, and the free chairs of an open table: mork:po */ me?: string; open?: string }
export type Sit = 'p' | 'o';
type Note = { t: 'ask' | 'yes' | 'no' | 'offer' | 'answer' | 'relay' | 'm' | 'bye'; name?: string; code?: string; sdp?: string; d?: object[]; sit?: Sit };
interface Peer { host: boolean; /** From the world, not from this home */ far: boolean; sit?: number[]; who?: string; name?: string; pc?: RTCPeerConnection; relay?: Link; timer?: number; /** Does not answer since this time; `off`: the server says that the line is closed */ lost?: number; off?: boolean }

/** Games over the server survive a reload: who I was and with whom I played */
const SEATS = 'pp_seats', WAIT = 120_000;
interface Seats { key: string; world: boolean; at: number; peers: Array<{ id: string; host: boolean; seat?: number; sit?: number; who?: string }> }
const old = ((): Seats | null => {
  try {
    const x = JSON.parse(localStorage.getItem(SEATS) || 'null');
    return Date.now() - x.at < WAIT ? x : null;
  } catch { return null; }
})();
export const resumes = Boolean(old);
const secret = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join('');
/** The mailbox of this tab, and the player in all tabs: others only see what the server makes of them */
const KEY = old?.key || secret(), ME = localStorage.getItem('pp_me') || secret();
localStorage.setItem('pp_me', ME);

/** The players met at open tables, those with a mark first: 1 a friend, -1 never again */
export interface Mate { id: string; name: string; k: number }
const MATES = 'pp_mates';
export const mates = (): Mate[] => {
  try { return JSON.parse(localStorage.getItem(MATES) || '[]'); } catch { return []; }
};
export function know(id = '', name = '', k?: number) {
  if (!id) return;
  const all = mates(), m = all.find((x) => x.id === id);
  localStorage.setItem(MATES, JSON.stringify([{ id, name: name || m?.name || '', k: k ?? m?.k ?? 0 }, ...all.filter((x) => x.id !== id)].sort((a, b) => Math.abs(b.k) - Math.abs(a.k)).slice(0, 30)));
}
const marked = (k: number) => mates().filter((m) => m.k === k).map((m) => m.id);
function keepSeats() {
  const list = [...peers].filter(([, p]) => p.relay).map(([id, p]) => ({ id, host: p.host, seat: p.relay!.seat, sit: btManager.status.sits[p.relay!.seat!], who: p.who }));
  if (list.length) localStorage.setItem(SEATS, JSON.stringify({ key: KEY, world: [...peers.values()].some((p) => p.far), at: Date.now(), peers: list } satisfies Seats));
  else localStorage.removeItem(SEATS);
}
/** After this many ms without a direct way the server carries the messages */
const PATIENCE = 5000;
const peers = new Map<string, Peer>();
const fresh = () => ({ code: '', list: [] as Near[], ask: null as Near | null, wait: null as Near | null, say: '' as '' | 'no' | 'missing', down: false });
export type NearState = ReturnType<typeof fresh>;
/** Shows everybody who is looking for a game, not only the same Wi-Fi */
export let world = false;
/** The open table as the others see it, '' when there is none, and whether only friends may come in */
let table = '', only = false;
/** Who looks at the open tables */
const eyes = new Set<(s: NearState) => void>();
const far = () => !seen || world;
/** Until when this device stays on the list of the world with the window closed */
let until = 0;
const STAY = 15 * 60_000;
let state = fresh(), seen = false, running = false, got = 0, tell: (s: NearState) => void = () => {};
const set = (p: Partial<NearState>) => {
  tell((state = { ...state, ...p }));
  eyes.forEach((fn) => fn(state));
};

/** The line to the server. `told` is what it knows about this device, `heard` and `pinged` show whether it still lives */
let ws: WebSocket | undefined, told = '', heard = 0, pinged = 0, miss = 0, next = 0, down = 0;
/** The last list. The server does not repeat it when a window is closed and opened again in no time */
let latest = { all: false, list: [] as Near[] };
/** Whose line broke, not who closed the table */
const broke = new Set<string>();
function dial() {
  const w = (ws = new WebSocket(`${LOBBY}/?key=${KEY}&me=${ME}`));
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
      try { read(m.src, m.body, m.me); } catch { /* not for us */ }
    } else if (m.got || m.missing) waiting.get(m.got || m.missing)?.(m);
    else {
      if (m.away) for (const [id, p] of peers) {
        const off = m.away.includes(id);
        if (off !== !!p.off) p.lost = (p.off = off) ? p.lost || Date.now() : 0;
      }
      if (m.lost) broke.add(m.lost);
      (m.near as Near[]).forEach((d) => broke.delete(d.id));
      // The first answer on a new line comes before the server knows what I look at: no reason to empty the screen
      if (told) latest = { all: told.includes('"world":true'), list: m.near };
      set({ code: m.code, list: told ? m.near : state.list, down: false });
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
      table = '';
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
    sit: p.far ? p.sit || [] : undefined,
    who: p.who,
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
  if (p.far) btManager.meet();
  know(p.who, p.name);
  keepSeats();
  set({ wait: null, ask: null });
}

async function connect(id: string, host: boolean, sdp?: string) {
  const w = state.wait, p: Peer = peers.get(id) || { host, far: far() || !!w?.open, who: w?.me, name: w?.name };
  peers.set(id, p);
  // Between two countries the direct way fails too often, and it would show each of them the address of the other
  if (host && p.far) return detour(id, p);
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
      if (p.far) btManager.meet();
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

/** Somebody takes a chair at the open table: nobody has to say yes. Two may ask for the partner's chair before the list has changed */
function enter(who: Near, sit: Sit | undefined) {
  const free = table.split(':')[1], gone = sit === 'p' && [...peers.values()].some((p) => p.sit?.includes(2)), ok = !state.wait && sit && free.includes(sit) && !gone && (only ? marked(1).includes(who.me!) : !marked(-1).includes(who.me!));
  if (!ok) return void post(who.id, { t: 'no', code: state.code }).catch(() => {});
  peers.set(who.id, { host: true, far: true, sit: sit === 'o' ? [1, 3] : [2], who: who.me, name: who.name });
  answer(who, true);
}

function read(from: string, n: Note, me = '') {
  const p = peers.get(from), w = state.wait;
  if (n.t === 'm') return p ? void (p.relay && n.d?.forEach((x) => btManager.take(p.relay!, JSON.stringify(x)))) : void post(from, { t: 'bye' }).catch(() => {});
  if (n.t === 'bye') return void (p && end(from));
  if (n.t === 'ask') {
    const who = { id: from, name: String(n.name || '').slice(0, 24), hosts: n.sdp === 'host', me: String(me) };
    // Both tapped each other at the same moment: the smaller number asks, the other one says yes
    if (w && (w.id === from || w.id === n.code)) return void (state.code > String(n.code) && answer(who, true));
    if (table && (n.sit || !seen)) return enter(who, n.sit);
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
  post(who.id, { t: yes ? 'yes' : 'no', code: state.code, sdp: host ? 'host' : undefined }).then(() => { if (yes && host) void connect(who.id, true); }).catch(() => { end(who.id); set({ wait: null, say: 'no' }); });
}

/** Asks a device from the list, or by the number it shows. */
export function ask(who: Near, sit = who.open?.split(':')[1][0] as Sit | undefined) {
  set({ wait: who, say: '' });
  const end = Date.now() + 9000;
  // An open table whose line just broke is back in a moment
  const again = (say: 'no' | 'missing') => state.wait === who && (who.open && Date.now() < end ? void setTimeout(go, 700) : set({ wait: null, say }));
  const go = () => void (state.wait === who && post(who.id, { t: 'ask', name: label(), code: state.code, sdp: hosting() ? 'host' : undefined, sit }).then((r) => r.missing && again('missing')).catch(() => again('no')));
  go();
}
export const stopAsking = () => set({ wait: null });

async function listen() {
  if (running) return;
  running = true;
  for (; seen || table || eyes.size || peers.size; await new Promise((r) => setTimeout(r, 300))) {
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
      if (now - pinged > (seen || peers.size ? 30_000 : 60_000)) {
        ping();
        if (peers.size) keepSeats();
      }
      // Nobody answers from a screen that is off
      const here = state.code && (hosting() || !btManager.status.connected), open = here && table && far() && !(away && now - away > AWAY) ? table : undefined;
      const show = here && ((seen && !(until && document.hidden)) || open) ? label() : undefined;
      const hello = JSON.stringify({ show, world: far(), look: seen || eyes.size > 0, open, ...(open && { only, door: marked(only ? 1 : -1) }), with: [...peers].filter(([, p]) => p.relay).map(([id]) => id) });
      if (hello !== told) ws.send((told = hello));
    }
    // Who plays over the server: say who dropped out, and give up only after two minutes
    for (const [id, p] of [...peers]) if (p.relay && now - (p.lost || down || now) > WAIT) end(id);
    const over = [...peers.values()].filter((p) => p.relay);
    const lost = !over.length ? '' : down && now - down > 1500 ? 'me' : over.some((p) => p.lost) ? 'them' : '';
    if (lost !== (btManager.status.lost || '')) btManager.miss(lost);
  }
  hangUp();
  miss = down = next = 0;
  running = false;
}
/** Since when nobody sees this page. An open table needs nobody to say yes, so it stays open for a while behind another window; after five minutes browsers slow a hidden page down too much */
const AWAY = 4.5 * 60_000;
let away = document.hidden ? Date.now() : 0;
// Back from a sleeping screen or a dead spot: do not wait for the next try
const wake = () => {
  away = document.hidden ? away || Date.now() : 0;
  if (away) return;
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
  state = { ...fresh(), code: state.code, list: told && latest.all === all ? latest.list : [], ask: until ? state.ask : null };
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
/** Part of the name of an open table, so that only versions that understand each other see it: mork:po, later morkb:po, morkbc:po */
const KIND = 'bcdefgh'.slice(0, TALK - 1) + ':';
/** A game against the computer that others may come into: '' closes it */
export function openTable(show: string, friends: boolean) {
  [table, only] = [show.replace(':', KIND), friends];
  if (show) void listen();
}
const KEEP = 15_000;
/** Shows the open tables of a game as long as somebody looks */
export function watchTables(game: string, fn: (list: Near[], s: NearState) => void) {
  // Lines break and come back. A name keeps its row for a while, so that there is time to tap on it
  const rows = new Map<string, { d: Near; gone: number }>();
  const eye = (s: NearState) => {
    const no = marked(-1), now = Date.now(), here = s.list.filter((d) => d.open?.startsWith(game + KIND)).map((d) => [d.me || d.id, d] as const);
    rows.forEach((row, k) => (!broke.has(row.d.id) || now - (row.gone ||= now) > KEEP) && rows.delete(k));
    here.forEach(([k, d]) => rows.set(k, { d, gone: 0 }));
    fn([...rows].filter(([k]) => !no.includes(k)).map(([, { d }]) => d), s);
  }, tick = window.setInterval(() => eye(state), 1000);
  eyes.add(eye);
  eye(state);
  void listen();
  return () => (window.clearInterval(tick), void eyes.delete(eye));
}
/** The player at a place, and sending somebody away */
export const whoIs = (place: number) => btManager.status.whos[place] || (place ? '' : [...peers.values()].find((p) => !p.host)?.who || '');
export const sendAway = (place: number) => peers.forEach((p, id) => p.relay?.seat === place && end(id));
export const full = () => btManager.status.here.length >= MOST;
if (old) {
  world = old.world;
  old.peers.sort((a, b) => (a.seat || 0) - (b.seat || 0)).forEach(({ id, host, seat, sit, who }) => {
    const p: Peer = { host, far: world, sit: sit ? [sit] : undefined, who };
    peers.set(id, p);
    relay(id, p, seat);
  });
  void listen();
}
if (import.meta.env.VITE_TEST) Object.assign(window, { __near: peers });
