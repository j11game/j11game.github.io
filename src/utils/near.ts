import { LEADERBOARD_API_URL } from './globalRank';
import { btManager, MOST, myName, type Link } from './bluetooth';

/**
 * With internet nobody scans anything: devices behind one router see each other's names through the ranking server and are
 * linked with one tap. The server only passes the greeting on; then they talk directly over the Wi-Fi. Where a router or
 * browser keeps them apart, the messages of the game go through the server too.
 * The list of the whole world works the same way. Whoever closes the window stays on it for a while and plays on until somebody asks.
 */
export interface Near { id: string; name: string; hosts?: boolean }
type Note = { t: 'ask' | 'yes' | 'no' | 'offer' | 'answer' | 'relay' | 'm' | 'bye'; name?: string; code?: string; sdp?: string; d?: string[] };
interface Peer { host: boolean; pc?: RTCPeerConnection; relay?: Link; timer?: number }

const KEY = Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join('');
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

async function call(body: object, keepalive = false) {
  const r = await fetch(`${LEADERBOARD_API_URL}/near`, { method: 'POST', body: JSON.stringify({ key: KEY, ...body }), keepalive });
  if (!r.ok) throw new Error(String(r.status));
  return r.json();
}
const post = (to: string, note: Note, last = false) => call({ to, body: JSON.stringify(note) }, last);
/** How this device is called: a computer or a phone, and the player's name or number */
const label = () => `${matchMedia('(pointer:fine)').matches ? '💻' : '📱'} ${myName() || state.code}`;

function end(id: string) {
  const p = peers.get(id);
  peers.delete(id);
  clearTimeout(p?.timer);
  if (p?.relay) btManager.leave(p.relay);
  else p?.pc?.close();
}

/** The slow way: the server carries the messages, several in one letter. */
function relay(id: string, p: Peer) {
  clearTimeout(p.timer);
  p.pc?.close();
  let box: string[] = [], busy = false;
  const flush = async () => {
    if (busy) return;
    busy = true;
    for (let miss = 0; box.length && peers.get(id) === p; ) {
      const d = box;
      box = [];
      try {
        await post(id, { t: 'm', d });
        miss = 0;
      } catch {
        box = [...d, ...box];
        if (++miss > 5) end(id);
      }
      await new Promise((r) => setTimeout(r, 350 + miss * 800));
    }
    busy = false;
  };
  p.relay = {
    send: (text) => { box.push(text); void flush(); },
    close: () => {
      if (peers.get(id) === p) peers.delete(id);
      post(id, { t: 'bye' }, true).catch(() => {});
    },
  };
  btManager.join(p.relay, p.host ? 'host' : 'guest');
  if (world) btManager.meet();
  set({ wait: null, ask: null });
}

async function connect(id: string, host: boolean, sdp?: string) {
  const p: Peer = peers.get(id) || { host };
  peers.set(id, p);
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
      if (!host) call({ off: true }).catch(() => {});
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
  post(id, { t: 'relay' }).then(() => relay(id, p), () => { end(id); set({ wait: null, say: 'no' }); });
}

/** Who has guests already stays the host, otherwise the one everybody taps on. */
const hosting = () => btManager.status.connected && btManager.status.role === 'host';

function read(from: string, n: Note) {
  const p = peers.get(from), w = state.wait;
  if (n.t === 'm') return void (p?.relay && n.d?.forEach((text) => btManager.take(p.relay!, text)));
  if (n.t === 'bye') return void (p && end(from));
  if (n.t === 'ask') {
    const who = { id: from, name: String(n.name || '').slice(0, 24), hosts: n.sdp === 'host' };
    // Both tapped each other at the same moment: the smaller number asks, the other one says yes
    if (w && (w.id === from || w.id === n.code)) return void (state.code > String(n.code) && answer(who, true));
    if (seen && !state.ask) set({ ask: who });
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
  for (let miss = 0; seen || peers.size; ) {
    if (until && Date.now() > until) {
      until = 0;
      seen = false;
      call({ off: true }).catch(() => {});
      continue;
    }
    // Nobody answers from a screen that is off
    if (until && document.hidden) {
      await new Promise((r) => setTimeout(r, 2000));
      continue;
    }
    try {
      const show = seen && state.code && (hosting() || !btManager.status.connected) ? label() : undefined;
      const r = await call({ show, world, code: state.code, got, has: state.list.map((x) => x.id + x.name).join() });
      miss = 0;
      for (const m of r.mail || []) {
        if (m.n <= got) continue;
        got = m.n;
        try { read(m.src, JSON.parse(m.body)); } catch { /* not for us */ }
      }
      if (r.code !== state.code || r.near) set({ code: r.code, list: r.near || state.list, down: false });
    } catch {
      if (++miss > 1) set({ down: true });
      if (miss > 6) [...peers.keys()].forEach(end);
      await new Promise((r) => setTimeout(r, 700 * miss));
    }
  }
  running = false;
}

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
    call({ off: true }, true).catch(() => {});
  };
}
export const full = () => btManager.status.here.length >= MOST;
window.addEventListener('pagehide', () => peers.forEach((p, id) => p.relay && post(id, { t: 'bye' }, true).catch(() => {})));
if (import.meta.env.VITE_TEST) Object.assign(window, { __near: peers });
