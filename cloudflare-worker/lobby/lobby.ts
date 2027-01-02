/**
 * Where players find each other: every device that looks for a game, or plays over the internet, keeps one WebSocket open here.
 * It knows who is there, hands letters from one device to another, and says at once when somebody drops out or comes back.
 * Nothing is stored: what is known about a device hangs on its socket, so the object sleeps (and costs nothing) while people wait.
 * An incoming message counts as 1/20 of a request, outgoing ones are free; the free plan has 100,000 requests a day.
 */
import { homeOf, sanitizeCountry, sanitizeName, sha256Hex, tooMany } from '../shared';

interface Env { LOBBY: DurableObjectNamespace }
/**
 * `name` is there while the device wants to be seen, `with` are the devices it plays with. `me` is the same player in every tab and on every day.
 * `open` is a game with free places, like mork:po (a partner and an opponent). `door` are the players who may not come in, or with `only` the only ones who may.
 * `look` is there while the list is on the screen; older versions of the site do not say it.
 */
interface Who { id: string; me: string; net: string; code: string; flag: string; at: number; world?: boolean; name?: string; with?: string[]; look?: boolean; open?: string; only?: boolean; door?: string[] }

/** A device says "ping" every 30 seconds; a phone may sleep through some of them */
const SILENT = 150_000;
const PER_HOME = 60, MOST = 5000, SHOWN = 30;
const who = (ws: WebSocket) => ws.deserializeAttachment() as Who;
const list = (w: Who) => (w.world ? 'world' : w.net);
const looks = (w: Who) => w.look ?? Boolean(w.name);
const welcome = (w: Who, guest: Who) => Boolean(w.door?.includes(guest.me)) === Boolean(w.only);

export class Lobby {
  ctx: DurableObjectState;
  hits = new Map<WebSocket, number>();
  since = 0;

  constructor(ctx: DurableObjectState) {
    this.ctx = ctx;
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }

  open(tag?: string) {
    return this.ctx.getWebSockets(tag).filter((ws) => ws.readyState === 1 && (this.ctx.getWebSocketAutoResponseTimestamp(ws)?.getTime() ?? who(ws).at) > Date.now() - SILENT);
  }

  async fetch(request: Request): Promise<Response> {
    const q = new URL(request.url).searchParams, id = q.get('id')!, net = q.get('net')!;
    if (this.open(`net ${net}`).length >= PER_HOME || this.ctx.getWebSockets().length >= MOST) return new Response('full', { status: 503 });
    // The same device again: its old line is dead, or it moved to another tab
    for (const old of this.ctx.getWebSockets(id)) old.close(4000, 'moved');
    const taken = new Set(this.open().map((ws) => Number(who(ws).code)));
    let code = 1000 + (parseInt(id.slice(0, 8), 16) % 9000);
    while (taken.has(code)) code = code === 9999 ? 1000 : code + 1;
    const [client, server] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server, [id, `#${code}`, `net ${net}`]);
    server.serializeAttachment({ id, me: q.get('me') || '', net, code: String(code), flag: q.get('flag') || '', at: Date.now() } satisfies Who);
    this.tell([], id, server);
    return new Response(null, { status: 101, webSocket: client });
  }

  /** Shows the lists as they are now to everybody on `lists`, to those who play with `id`, and to `self`. */
  // shortcut: every change goes out to the whole list at once, gather them with an alarm when more than about 1000 people wait together
  tell(lists: string[], id: string, self?: WebSocket) {
    const all = this.open().map((ws) => ({ ws, w: who(ws) })), here = new Set(all.map(({ w }) => w.id));
    const seen = new Map<string, Who[]>();
    for (const { w } of all) {
      if (!w.name) continue;
      if (!seen.has(list(w))) seen.set(list(w), []);
      seen.get(list(w))!.push(w);
    }
    // Whoever came last is the most likely to be still looking at the screen
    for (const l of seen.values()) l.sort((a, b) => b.at - a.at || (a.id < b.id ? 1 : -1));
    for (const { ws, w } of all) {
      if (ws !== self && !w.with?.includes(id) && !(looks(w) && lists.includes(list(w)))) continue;
      const near = [];
      if (looks(w)) for (const x of seen.get(list(w)) || []) {
        if (x.id !== w.id && welcome(x, w)) near.push({ id: x.id, name: x.name, me: x.me, open: x.open });
        if (near.length === SHOWN) break;
      }
      // `lost`: its line broke, which is not the same as closing the table
      this.send(ws, { code: w.code, near, lost: self ? undefined : id, away: w.with?.filter((x) => !here.has(x)) });
    }
  }

  send(ws: WebSocket, data: object) {
    try { ws.send(JSON.stringify(data)); } catch { /* it just left */ }
  }

  webSocketMessage(ws: WebSocket, text: string | ArrayBuffer) {
    if (Date.now() - this.since > 10_000) {
      this.since = Date.now();
      this.hits.clear();
    }
    this.hits.set(ws, (this.hits.get(ws) || 0) + 1);
    if (typeof text !== 'string' || text.length > 120_000 || this.hits.get(ws)! > 300) return ws.close(1008, 'too much');
    const w = who(ws);
    let b: { show?: string; world?: boolean; with?: string[]; look?: boolean; open?: string; only?: boolean; door?: string[]; to?: string; n?: number; body?: { t?: string }; got?: number };
    try { b = JSON.parse(text); } catch { return; }
    if (!b || typeof b !== 'object') return;
    if (b.to !== undefined) {
      const to = String(b.to), n = Number(b.n ?? b.got);
      if (!/^(\d{4}|[0-9a-f]{12})$/.test(to)) return;
      // A number only reaches somebody who wants to be seen
      const line = to.length === 4 ? this.open(`#${to}`).find((x) => who(x).name) : this.open(to)[0];
      if (b.got !== undefined) return line && this.send(line, { got: n });
      if (!line || !b.body) return this.send(ws, { missing: n });
      return this.send(line, { src: w.id, n, body: b.body, me: b.body.t === 'ask' ? w.me : undefined });
    }
    const as = (x: Who) => JSON.stringify([list(x), x.name, x.open, x.only, x.door]), before = list(w), flag = b.world === true && w.flag ? `${w.flag} ` : '';
    const now: Who = { ...w, world: b.world === true, name: typeof b.show === 'string' ? flag + sanitizeName(b.show, 18) : undefined, with: Array.isArray(b.with) ? b.with.map(String).slice(0, 3) : undefined,
      look: typeof b.look === 'boolean' ? b.look : undefined, open: /^[a-z]{2,12}:p?o?$/.test(String(b.open)) ? b.open : undefined, only: b.only === true, door: Array.isArray(b.door) ? b.door.filter((x) => /^[0-9a-f]{12}$/.test(x)).slice(0, 30) : undefined };
    ws.serializeAttachment(now);
    this.tell(as(w) === as(now) ? [] : [before, list(now)], '', ws);
  }

  webSocketClose(ws: WebSocket) {
    const w = who(ws);
    if (!this.open(w.id).some((x) => x !== ws)) this.tell(w.name ? [list(w)] : [], w.id);
  }
  webSocketError(ws: WebSocket) {
    this.webSocketClose(ws);
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (request.headers.get('Upgrade') !== 'websocket') return new Response('pocketplay-lobby');
    const { searchParams } = new URL(request.url), key = searchParams.get('key') || '', me = searchParams.get('me') || '', ip = request.headers.get('CF-Connecting-IP') || '';
    if (!/^[0-9a-f]{24}$/.test(key) || !/^([0-9a-f]{24})?$/.test(me)) return new Response('invalid', { status: 400 });
    if (tooMany(ip, 300)) return new Response('slow down', { status: 429 });
    // The address of a mailbox is public, the key to it stays with its owner. The home is known as a hash only.
    const q = new URLSearchParams({
      id: (await sha256Hex(key)).slice(0, 12),
      me: me && (await sha256Hex(me)).slice(0, 12),
      net: (await sha256Hex(`near ${homeOf(ip)}`)).slice(0, 16),
      flag: sanitizeCountry('', request.cf?.country).replace(/./g, (c) => String.fromCodePoint(c.charCodeAt(0) + 127397)),
    });
    return env.LOBBY.get(env.LOBBY.idFromName('all')).fetch(new Request(`https://lobby/?${q}`, request));
  },
};
