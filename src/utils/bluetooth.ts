/**
 * Direct link between two to four devices on one Wi-Fi or hotspot; the host is in the middle.
 * - The WebRTC handshake is squeezed into about 130 characters, small enough for a QR code or a tone
 * - BroadcastChannel links two tabs of the same browser
 */

import { getGlobalRankState } from './globalRank';

export type ConnectionMode = 'none' | 'tabs' | 'webrtc';
export type PlayerRole = 'host' | 'guest' | null;

/**
 * The language the devices speak. Messages may get new fields at any time, whoever does not know them ignores them. Raise this by one
 * only when a version can no longer play with the one before: then they do not see each other's open tables, and whoever is behind
 * updates at the first word from a newer one.
 */
export const TALK: number = 1;

export interface P2PMessage {
  /** TALK of the sender, from 2 on */
  talk?: number;
  game: string;
  type: string;
  payload?: unknown;
  from?: string;
  /** Who sent it: 0 is the host, guests are 1 to 3 */
  seat?: number;
}

/** One device at the other end, whatever way the messages take. */
export interface Link {
  send(text: string): void;
  close(): void;
  seat?: number;
  /** At a table for four: the chairs this player would like, best first, and who it is (near.ts) */
  sit?: number[];
  who?: string;
}
export const MOST = 4;
export const myName = () => {
  const { profile } = getGlobalRankState();
  return profile.namedByUser ? profile.name : '';
};

type MessageListener = (msg: P2PMessage) => void;
type StatusListener = (status: P2PStatus) => void;

export interface P2PStatus {
  mode: ConnectionMode;
  connected: boolean;
  role: PlayerRole;
  peerLabel: string;
  /** My place, the places that are taken, and the names at them */
  me: number;
  here: number[];
  names: string[];
  /** Who came in at an open table: the chair of each place, and the player */
  sits: number[];
  whos: string[];
  /** At an open table: who lets the others take their time, and the places of those who fell asleep */
  calm: boolean[];
  off: number[];
  /** Linked with somebody from the list of the whole world */
  abroad?: boolean;
  /** The way over the server is broken for a moment, on my side or on theirs */
  lost?: '' | 'me' | 'them';
}
const ALONE = { me: 0, here: [0], names: [] as string[], sits: [] as number[], whos: [] as string[], calm: [] as boolean[], off: [] as number[], abroad: false, lost: '' as const };

/** Whether I let the others take their time */
const CALM = 'pp_calm';
export const isCalm = () => localStorage.getItem(CALM) === '1';

interface CompactSDP {
  t: 'o' | 'a'; // offer | answer
  u: string; // ice-ufrag
  p: string; // ice-pwd
  f: string; // sha-256 fingerprint
  c: string[]; // compact UDP candidate lines
  s?: string; // setup attribute
  m?: string; // mid
}

export interface CandidateInfo {
  hasDirectIp: boolean;
  onlyMdns: boolean;
  count: number;
}

class OfflineP2PManager {
  private channel: BroadcastChannel | null = null;
  private pc: RTCPeerConnection | null = null;
  private links: Link[] = [];
  private peerId = Math.random().toString(36).slice(2, 8);
  private msgListeners = new Set<MessageListener>();
  private players = new Map<string, MessageListener>();
  /** Messages for a game that is still opening on this phone wait here, so none is ever lost. */
  private boxes = new Map<string, P2PMessage[]>();
  private statusListeners = new Set<StatusListener>();
  private lastCandidateInfo: CandidateInfo = { hasDirectIp: false, onlyMdns: false, count: 0 };

  public getLastCandidateInfo(): CandidateInfo {
    return this.lastCandidateInfo;
  }

  private recordCandidates(ips: string[]) {
    const hasDirectIp = ips.some((ip) => /^\d+\.\d+\.\d+\.\d+$/.test(ip) || ip.includes(':'));
    const hasMdns = ips.some((ip) => ip.toLowerCase().endsWith('.local'));
    this.lastCandidateInfo = {
      hasDirectIp,
      onlyMdns: !hasDirectIp && hasMdns,
      count: ips.length,
    };
  }

  public status: P2PStatus = {
    mode: 'none',
    connected: false,
    role: null,
    peerLabel: '',
    ...ALONE,
  };

  private wake: { release(): Promise<void> } | null = null;
  private knock = 0;

  /** A phone that falls asleep drops the link, so the screen stays on while linking and playing. */
  private async keepAwake(on: boolean) {
    try {
      if (on && !this.wake) this.wake = await (navigator as any).wakeLock?.request('screen');
      if (!on) {
        await this.wake?.release();
        this.wake = null;
      }
    } catch {
      this.wake = null;
    }
  }

  /**
   * The guest answers first and then waits for the host to scan. Browsers give up after some
   * seconds, so the guest keeps knocking on the host's address until the door opens.
   */
  private keepKnocking(pc: RTCPeerConnection, sdp: string) {
    const lines = sdp.split('\r\n').filter((l) => l.startsWith('a=candidate:')).map((l) => l.slice(2));
    clearInterval(this.knock);
    this.knock = window.setInterval(() => {
      if (this.pc !== pc || this.status.connected || pc.signalingState === 'closed') {
        clearInterval(this.knock);
        return;
      }
      for (const candidate of lines) pc.addIceCandidate({ candidate, sdpMid: '0', sdpMLineIndex: 0 }).catch(() => {});
    }, 3000);
  }

  private updateStatus(partial: Partial<P2PStatus>) {
    if (partial.connected && !this.status.connected) this.boxes.clear();
    this.status = { ...this.status, ...partial };
    void this.keepAwake(this.status.mode === 'webrtc');
    this.statusListeners.forEach((fn) => fn(this.status));
  }

  /** A device is there. The host gives it the first free place and tells everybody who sits where. */
  public join(link: Link, role: 'host' | 'guest') {
    if (role === 'guest') {
      this.links = [link];
      this.updateStatus({ mode: 'webrtc', connected: true, role, peerLabel: 'Wi-Fi', me: 1, here: [0, 1], names: [] });
      return this.send({ game: 'system', type: 'HELLO', payload: myName() });
    }
    link.seat ||= [1, 2, 3].find((s) => !this.links.some((l) => l.seat === s));
    if (!link.seat) return link.close();
    if (link.sit) {
      const sits = [...this.status.sits], whos = [...this.status.whos], used = this.links.map((l) => sits[l.seat!]);
      sits[link.seat] = [...link.sit, 2, 1, 3].find((c) => !used.includes(c))!;
      whos[link.seat] = link.who || '';
      Object.assign(this.status, { sits, whos });
    }
    this.links.push(link);
    const names = [...this.status.names];
    names[0] = myName();
    names[link.seat] = '';
    this.status.calm = Object.assign([...this.status.calm], { [link.seat]: false });
    this.places(names);
  }

  private places(names: string[]) {
    const here = [0, ...this.links.map((l) => l.seat!)].sort(), calm = [isCalm(), ...[1, 2, 3].map((p) => Boolean(this.status.calm[p]))], off = this.status.off.filter((p) => here.includes(p));
    this.updateStatus({ mode: 'webrtc', connected: true, role: 'host', peerLabel: 'Wi-Fi', me: 0, here, names, calm, off });
    for (const l of this.links) l.send(JSON.stringify({ game: 'system', type: 'PLACES', payload: { me: l.seat, here, names, sits: this.status.sits, whos: this.status.whos, calm, off }, from: this.peerId, talk: TALK > 1 ? TALK : undefined }));
  }

  /** The host's device says who fell asleep and who is back */
  public rest(place: number, asleep: boolean) {
    const { off, names } = this.status;
    if (!this.links.length || off.includes(place) === asleep) return;
    this.status.off = asleep ? [...off, place] : off.filter((p) => p !== place);
    this.places(names);
  }

  public setCalm(on: boolean) {
    localStorage.setItem(CALM, on ? '1' : '0');
    if (!this.status.connected) return;
    if (this.status.role === 'host') this.places(this.status.names);
    else this.send({ game: 'system', type: 'CALM', payload: on });
  }

  public meet() {
    this.updateStatus({ abroad: true });
  }

  public miss(lost: P2PStatus['lost']) {
    this.updateStatus({ lost });
  }

  /** A device is gone; the others play on. */
  public leave(link: Link) {
    if (!this.links.includes(link)) return;
    this.links = this.links.filter((l) => l !== link);
    link.close();
    if (this.links.length) this.places(this.status.names);
    else this.updateStatus({ connected: false, peerLabel: 'Disconnected', ...ALONE });
  }

  public take(link: Link, text: string) {
    try {
      const msg = JSON.parse(text) as P2PMessage;
      msg.seat = link.seat || 0;
      if (msg.talk! > TALK) return void window.dispatchEvent(new Event('pocketplay:old'));
      if (msg.game === 'system' && msg.type === 'HELLO' && link.seat) {
        const names = [...this.status.names];
        names[link.seat] = String(msg.payload || '').slice(0, 14);
        this.places(names);
      } else if (msg.game === 'system' && msg.type === 'CALM' && link.seat) {
        this.status.calm = Object.assign([...this.status.calm], { [link.seat]: msg.payload === true });
        this.places(this.status.names);
      } else if (msg.game === 'system' && msg.type === 'PLACES' && !link.seat) {
        const now = msg.payload as P2PStatus;
        this.updateStatus(now);
        // A host that came back after a reload no longer knows my name
        if ((now.names[now.me] || '') !== myName().slice(0, 14)) this.send({ game: 'system', type: 'HELLO', payload: myName() });
        if (Boolean(now.calm?.[now.me]) !== isCalm()) this.send({ game: 'system', type: 'CALM', payload: isCalm() });
      } else this.emitMessage(msg);
    } catch {
      // ignore malformed packet
    }
  }

  private emitMessage(msg: P2PMessage) {
    if (msg.from === this.peerId) return;
    this.msgListeners.forEach((fn) => fn(msg));
    const game = this.players.get(msg.game);
    if (game) game(msg);
    else if (msg.game !== 'system') this.boxes.set(msg.game, [...(this.boxes.get(msg.game) || []), msg].slice(-60));
  }

  public onMessage(fn: MessageListener): () => void {
    this.msgListeners.add(fn);
    return () => this.msgListeners.delete(fn);
  }

  /** Listens for one game, starting with whatever arrived before it was ready. */
  public listen(game: string, fn: MessageListener): () => void {
    const t = setTimeout(() => {
      this.players.set(game, fn);
      const waiting = this.boxes.get(game) || [];
      this.boxes.delete(game);
      waiting.forEach(fn);
    });
    return () => {
      clearTimeout(t);
      if (this.players.get(game) === fn) this.players.delete(game);
    };
  }

  public onStatus(fn: StatusListener): () => void {
    this.statusListeners.add(fn);
    fn(this.status);
    return () => this.statusListeners.delete(fn);
  }

  // Mode 1: Connect two browser tabs/windows on the same device (offline)
  public connectTabs(role: 'host' | 'guest') {
    this.disconnect();
    try {
      this.channel = new BroadcastChannel('retro_arcade_offline_p2p');
      this.channel.onmessage = (event) => {
        const msg = event.data as P2PMessage;
        if (msg.type === 'HELLO' && msg.from !== this.peerId) {
          this.updateStatus({ connected: true, peerLabel: 'Browser Tab' });
          this.send({ game: 'system', type: 'ACK' });
          return;
        }
        if (msg.type === 'ACK' && msg.from !== this.peerId) {
          this.updateStatus({ connected: true, peerLabel: 'Browser Tab' });
          return;
        }
        if (msg.type === 'BYE' && msg.from !== this.peerId) {
          this.updateStatus({ connected: false, peerLabel: '' });
          return;
        }
        this.emitMessage(msg);
      };
      this.updateStatus({
        mode: 'tabs',
        connected: false,
        role,
        me: role === 'host' ? 0 : 1,
        here: [0, 1],
        names: [],
        peerLabel: 'Waiting for other tab...',
      });
      this.send({ game: 'system', type: 'HELLO' });
    } catch {
      this.updateStatus({ mode: 'none', connected: false, role: null, peerLabel: 'Unavailable' });
    }
  }

  // Mode 2a: Direct Wi-Fi Hotspot / LAN WebRTC — Host creates compact Offer code for QR
  public async createWebRTCOffer(): Promise<string> {
    const more = this.status.connected && this.status.role === 'host' && this.status.mode === 'webrtc';
    if (!more) this.disconnect();
    const pc = new RTCPeerConnection({ iceServers: [], bundlePolicy: 'max-bundle' });
    this.pc = pc;
    const dc = pc.createDataChannel('arcade', { ordered: true });
    this.bindDataChannel(dc, pc, 'host');

    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    await this.waitForIceGathering(pc);

    if (!more) this.updateStatus({ mode: 'webrtc', connected: false, role: 'host', peerLabel: 'Waiting for scan' });
    return this.encodeSDP(pc.localDescription!);
  }

  // Mode 2b: Guest scans Host's QR/code and creates compact Answer QR
  public async acceptWebRTCOffer(offerCode: string): Promise<string> {
    this.disconnect();
    const offer = this.decodeSDP(offerCode);
    const pc = new RTCPeerConnection({ iceServers: [], bundlePolicy: 'max-bundle' });
    this.pc = pc;

    pc.ondatachannel = (event) => {
      this.bindDataChannel(event.channel, pc, 'guest');
    };

    await pc.setRemoteDescription(offer);
    const answer = await pc.createAnswer();
    await pc.setLocalDescription(answer);
    await this.waitForIceGathering(pc);

    this.keepKnocking(pc, offer.sdp || '');
    this.updateStatus({ mode: 'webrtc', connected: false, role: 'guest', peerLabel: 'Show QR to Host' });
    return this.encodeSDP(pc.localDescription!);
  }

  // Mode 2c: Host scans Guest's Answer QR to instantly link over local Wi-Fi
  public async finalizeWebRTCAnswer(answerCode: string): Promise<void> {
    if (!this.pc) throw new Error('No active offer');
    const answer = this.decodeSDP(answerCode);
    await this.pc.setRemoteDescription(answer);
  }

  public bindDataChannel(dc: RTCDataChannel, pc: RTCPeerConnection, role: 'host' | 'guest', opened?: () => void) {
    const link: Link = { send: (t) => dc.readyState === 'open' && dc.send(t), close: () => pc.close() };
    dc.onopen = () => {
      if (this.pc === pc) this.pc = null;
      opened?.();
      this.join(link, role);
    };
    dc.onclose = () => this.leave(link);
    pc.onconnectionstatechange = () => pc.connectionState === 'failed' && this.leave(link);
    dc.onmessage = (event) => this.take(link, event.data);
  }

  public waitForIceGathering(pc: RTCPeerConnection, most = 1400): Promise<void> {
    if (pc.iceGatheringState === 'complete') return Promise.resolve();
    return new Promise((resolve) => {
      const timeout = setTimeout(resolve, most);
      pc.addEventListener('icegatheringstatechange', () => {
        if (pc.iceGatheringState === 'complete') {
          clearTimeout(timeout);
          resolve();
        }
      });
    });
  }

  private parseIPv4ToBytes(ip: string): Uint8Array | null {
    const parts = ip.split('.');
    if (parts.length !== 4) return null;
    const out = new Uint8Array(4);
    for (let i = 0; i < 4; i++) {
      const n = Number(parts[i]);
      if (!Number.isInteger(n) || n < 0 || n > 255) return null;
      out[i] = n;
    }
    return out;
  }

  private parseIPv6ToBytes(ipRaw: string): Uint8Array | null {
    const ip = ipRaw.replace(/^\[|\]$/g, '').split('%')[0];
    if (!ip.includes(':')) return null;
    const halves = ip.split('::');
    if (halves.length > 2) return null;
    const left = halves[0] ? halves[0].split(':') : [];
    const right = halves.length === 2 && halves[1] ? halves[1].split(':') : [];
    const missing = 8 - (left.length + right.length);
    if (missing < 0) return null;
    const groups = halves.length === 2 ? [...left, ...Array(missing).fill('0'), ...right] : left;
    if (groups.length !== 8) return null;
    const out = new Uint8Array(16);
    for (let i = 0; i < 8; i++) {
      const v = parseInt(groups[i] || '0', 16);
      if (Number.isNaN(v) || v < 0 || v > 0xffff) return null;
      out[i * 2] = (v >> 8) & 0xff;
      out[i * 2 + 1] = v & 0xff;
    }
    return out;
  }

  private formatBytesToIPv6(bytes: Uint8Array): string {
    const groups: string[] = [];
    for (let i = 0; i < 16; i += 2) {
      groups.push(((bytes[i] << 8) | bytes[i + 1]).toString(16));
    }
    return groups.join(':');
  }

  private candidatePriorityScore(ip: string): number {
    if (/^\d+\.\d+\.\d+\.\d+$/.test(ip)) return 0; // IPv4 LAN/hotspot first
    const low = ip.toLowerCase();
    if (low.startsWith('2') || low.startsWith('3')) return 1; // Global IPv6 (phone hotspot!)
    if (low.startsWith('fc') || low.startsWith('fd')) return 2; // IPv6 ULA
    if (low.startsWith('fe80:')) return 3; // Link-local IPv6
    return 4; // mDNS .local fallback
  }

  // Pack WebRTC SDP into ~68-105 raw bytes (supports IPv4, IPv6 hotspot, and .local mDNS!)
  public encodeBinarySDP(desc: RTCSessionDescriptionInit): Uint8Array {
    const sdp = desc.sdp || '';
    const lines = sdp.split(/\r?\n/);
    let u = '';
    let p = '';
    let f = '';
    const rawCands: Array<{ ip: string; port: number; score: number }> = [];
    const seen = new Set<string>();

    for (const ln of lines) {
      if (ln.startsWith('a=ice-ufrag:')) u = ln.slice(12).trim();
      else if (ln.startsWith('a=ice-pwd:')) p = ln.slice(10).trim();
      else if (ln.startsWith('a=fingerprint:sha-256 ')) f = ln.slice(22).trim();
      else if (ln.startsWith('a=candidate:') && / udp /i.test(ln) && / typ host/i.test(ln)) {
        const tokens = ln.slice(12).trim().split(/\s+/);
        const ip = tokens[4];
        const port = Number(tokens[5]);
        if (!ip || !port || port < 1 || port > 65535 || ip === '0.0.0.0' || ip === '::') continue;
        const key = `${ip}:${port}`;
        if (!seen.has(key)) {
          seen.add(key);
          rawCands.push({ ip, port, score: this.candidatePriorityScore(ip) });
        }
      }
    }

    if (!u || !p || !f) throw new Error('Incomplete WebRTC SDP');
    rawCands.sort((a, b) => a.score - b.score);
    this.recordCandidates(rawCands.map((c) => c.ip));

    const enc = new TextEncoder();
    const uBytes = enc.encode(u);
    const pBytes = enc.encode(p);
    const fpHex = f.split(':');
    const fpBytes = new Uint8Array(fpHex.map((h) => parseInt(h, 16)));

    const candBlobs: Uint8Array[] = [];
    let totalLen = 1 + 1 + 1 + uBytes.length + 1 + pBytes.length + 32 + 1;

    for (const cand of rawCands) {
      if (candBlobs.length >= 2) break;
      let blob: Uint8Array | null = null;
      const v4 = this.parseIPv4ToBytes(cand.ip);
      if (v4) {
        blob = new Uint8Array(7);
        blob[0] = 4;
        blob.set(v4, 1);
        blob[5] = (cand.port >> 8) & 0xff;
        blob[6] = cand.port & 0xff;
      } else {
        const v6 = this.parseIPv6ToBytes(cand.ip);
        if (v6) {
          blob = new Uint8Array(19);
          blob[0] = 6;
          blob.set(v6, 1);
          blob[17] = (cand.port >> 8) & 0xff;
          blob[18] = cand.port & 0xff;
        } else {
          const hostBytes = enc.encode(cand.ip);
          if (hostBytes.length <= 48) {
            blob = new Uint8Array(4 + hostBytes.length);
            blob[0] = 3;
            blob[1] = hostBytes.length;
            blob.set(hostBytes, 2);
            blob[2 + hostBytes.length] = (cand.port >> 8) & 0xff;
            blob[3 + hostBytes.length] = cand.port & 0xff;
          }
        }
      }
      // Keep packet comfortably inside ggwave-js single-frame 140-byte limit
      if (blob && totalLen + blob.length <= 132) {
        candBlobs.push(blob);
        totalLen += blob.length;
      }
    }

    const out = new Uint8Array(totalLen);
    let off = 0;
    out[off++] = 0x50; // 'P' magic
    out[off++] = desc.type === 'answer' ? 1 : 0;
    out[off++] = uBytes.length;
    out.set(uBytes, off);
    off += uBytes.length;
    out[off++] = pBytes.length;
    out.set(pBytes, off);
    off += pBytes.length;
    out.set(fpBytes, off);
    off += 32;
    out[off++] = candBlobs.length;
    for (const b of candBlobs) {
      out.set(b, off);
      off += b.length;
    }
    return out;
  }

  public decodeBinarySDP(bytes: Uint8Array): RTCSessionDescriptionInit {
    if (bytes.length < 40 || bytes[0] !== 0x50) {
      throw new Error('Invalid sound packet');
    }
    const dec = new TextDecoder();
    let off = 1;
    const isAnswer = (bytes[off++] & 1) === 1;
    const uLen = bytes[off++];
    const u = dec.decode(bytes.subarray(off, off + uLen));
    off += uLen;
    const pLen = bytes[off++];
    const p = dec.decode(bytes.subarray(off, off + pLen));
    off += pLen;
    const fpHex: string[] = [];
    for (let i = 0; i < 32; i++) {
      fpHex.push(bytes[off++].toString(16).toUpperCase().padStart(2, '0'));
    }
    const f = fpHex.join(':');
    const candCount = bytes[off++] || 0;
    const candLines: string[] = [];

    for (let i = 0; i < candCount && off < bytes.length; i++) {
      const kind = bytes[off++];
      let ip = '';
      let port = 0;
      if (kind === 4 && off + 6 <= bytes.length) {
        ip = `${bytes[off]}.${bytes[off + 1]}.${bytes[off + 2]}.${bytes[off + 3]}`;
        port = (bytes[off + 4] << 8) | bytes[off + 5];
        off += 6;
      } else if (kind === 6 && off + 18 <= bytes.length) {
        ip = this.formatBytesToIPv6(bytes.subarray(off, off + 16));
        port = (bytes[off + 16] << 8) | bytes[off + 17];
        off += 18;
      } else if (kind === 3 && off + 1 <= bytes.length) {
        const hLen = bytes[off++];
        ip = dec.decode(bytes.subarray(off, off + hLen));
        port = (bytes[off + hLen] << 8) | bytes[off + hLen + 1];
        off += hLen + 2;
      } else {
        break;
      }
      const isV6 = ip.includes(':');
      const foundation = isV6 ? `200${i}` : `100${i}`;
      const priority = isV6 ? 2122262783 - i : 2122260223 - i;
      candLines.push(`a=candidate:${foundation} 1 udp ${priority} ${ip} ${port} typ host generation 0`);
    }

    const setup = isAnswer ? 'active' : 'actpass';
    const sdp = [
      'v=0',
      'o=- 0 0 IN IP4 127.0.0.1',
      's=-',
      't=0 0',
      'a=group:BUNDLE 0',
      'm=application 9 UDP/DTLS/SCTP webrtc-datachannel',
      'c=IN IP4 0.0.0.0',
      `a=ice-ufrag:${u}`,
      `a=ice-pwd:${p}`,
      'a=ice-options:trickle',
      `a=fingerprint:sha-256 ${f}`,
      `a=setup:${setup}`,
      'a=mid:0',
      'a=sctp-port:5000',
      'a=max-message-size:262144',
      ...candLines,
      '',
    ].join('\r\n');
    return { type: isAnswer ? 'answer' : 'offer', sdp };
  }

  public isBinaryPacket(bytes: Uint8Array): boolean {
    return bytes.length >= 40 && bytes[0] === 0x50;
  }

  public isBinaryOffer(bytes: Uint8Array): boolean {
    return this.isBinaryPacket(bytes) && (bytes[1] & 1) === 0;
  }

  public async createBinaryOffer(): Promise<Uint8Array> {
    this.disconnect();
    const pc = new RTCPeerConnection({ iceServers: [], bundlePolicy: 'max-bundle' });
    this.pc = pc;
    const dc = pc.createDataChannel('arcade', { ordered: true });
    this.bindDataChannel(dc, pc, 'host');
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    await this.waitForIceGathering(pc);
    this.updateStatus({ mode: 'webrtc', connected: false, role: 'host', peerLabel: 'Broadcasting sound...' });
    return this.encodeBinarySDP(pc.localDescription!);
  }

  public async acceptBinaryOffer(offerBytes: Uint8Array): Promise<Uint8Array> {
    this.disconnect();
    const offer = this.decodeBinarySDP(offerBytes);
    const pc = new RTCPeerConnection({ iceServers: [], bundlePolicy: 'max-bundle' });
    this.pc = pc;
    pc.ondatachannel = (event) => {
      this.bindDataChannel(event.channel, pc, 'guest');
    };
    await pc.setRemoteDescription(offer);
    const answer = await pc.createAnswer();
    await pc.setLocalDescription(answer);
    await this.waitForIceGathering(pc);
    this.keepKnocking(pc, offer.sdp || '');
    this.updateStatus({ mode: 'webrtc', connected: false, role: 'guest', peerLabel: 'Replying by sound...' });
    return this.encodeBinarySDP(pc.localDescription!);
  }

  public async finalizeBinaryAnswer(answerBytes: Uint8Array): Promise<void> {
    if (!this.pc) throw new Error('No active offer');
    const answer = this.decodeBinarySDP(answerBytes);
    await this.pc.setRemoteDescription(answer);
  }

  private hexFpToB64Url(hexColon: string): string {
    const parts = hexColon.split(':');
    let bin = '';
    for (const h of parts) {
      bin += String.fromCharCode(parseInt(h, 16));
    }
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  private b64UrlToHexFp(b64u: string): string {
    const b64 = b64u.replace(/-/g, '+').replace(/_/g, '/');
    const padded = b64 + '==='.slice((b64.length + 3) % 4);
    const bin = atob(padded);
    const out: string[] = [];
    for (let i = 0; i < bin.length; i++) {
      out.push(bin.charCodeAt(i).toString(16).toUpperCase().padStart(2, '0'));
    }
    return out.join(':');
  }

  // Extract a valid PP2/PP1/base64 code even if wrapped in a full URL or chat message
  public extractCodeFromText(raw: string): string {
    const text = raw.trim();
    if (!text) return '';
    // Check for #pp=... invite link
    const hashMatch = text.match(/#pp=([^\s&#]+)/);
    if (hashMatch) {
      try {
        return decodeURIComponent(hashMatch[1]).trim();
      } catch {
        return hashMatch[1].trim();
      }
    }
    // Check for embedded PP2: or PP1: token
    const pp2Match = text.match(/PP2:[^\s]+/);
    if (pp2Match) return pp2Match[0];
    const pp1Match = text.match(/PP1:\{[^\n\r]+\}/);
    if (pp1Match) return pp1Match[0];
    return text;
  }

  public buildInviteLink(code: string): string | null {
    if (typeof window === 'undefined') return null;
    if (!window.location.protocol.startsWith('http')) return null;
    return `${window.location.origin}${window.location.pathname}#pp=${encodeURIComponent(code)}`;
  }

  // Shrink verbose WebRTC SDP into an ultra-compact ~100-char string (PP2) for easy PC copy/paste & giant QR codes
  private encodeSDP(desc: RTCSessionDescriptionInit): string {
    const sdp = desc.sdp || '';
    const lines = sdp.split(/\r?\n/);
    let u = '';
    let p = '';
    let f = '';
    const rawCands: Array<{ ip: string; port: string; score: number }> = [];
    const seen = new Set<string>();

    for (const ln of lines) {
      if (ln.startsWith('a=ice-ufrag:')) u = ln.slice(12).trim();
      else if (ln.startsWith('a=ice-pwd:')) p = ln.slice(10).trim();
      else if (ln.startsWith('a=fingerprint:sha-256 ')) f = ln.slice(22).trim();
      else if (ln.startsWith('a=candidate:') && / udp /i.test(ln) && / typ host/i.test(ln)) {
        const tokens = ln.slice(12).trim().split(/\s+/);
        const ip = tokens[4];
        const port = tokens[5];
        if (!ip || !port || ip === '0.0.0.0' || ip === '::') continue;
        const pair = `${ip}:${port}`;
        if (!seen.has(pair)) {
          seen.add(pair);
          rawCands.push({ ip, port, score: this.candidatePriorityScore(ip) });
        }
      }
    }

    rawCands.sort((a, b) => a.score - b.score);
    this.recordCandidates(rawCands.map((c) => c.ip));
    const cands = rawCands.slice(0, 3).map((c) => `${c.ip}:${c.port}`);

    if (u && p && f) {
      const roleChar = desc.type === 'answer' ? 'a' : 'o';
      const b64Fp = this.hexFpToB64Url(f);
      return `PP2:${roleChar}|${u}|${p}|${b64Fp}|${cands.join(',')}`;
    }

    return btoa(JSON.stringify({ type: desc.type, sdp }));
  }

  private decodeSDP(rawCode: string): RTCSessionDescriptionInit {
    const cleaned = this.extractCodeFromText(rawCode);

    if (cleaned.startsWith('PP2:')) {
      const body = cleaned.slice(4);
      const parts = body.split('|');
      if (parts.length < 4) throw new Error('Invalid PP2 code');
      const [roleChar, u, p, b64Fp, candStr = ''] = parts;
      if (!u || !p || !b64Fp) throw new Error('Incomplete PP2 code');
      const f = this.b64UrlToHexFp(b64Fp);
      const isAnswer = roleChar === 'a';
      const setup = isAnswer ? 'active' : 'actpass';
      const candLines = candStr
        .split(',')
        .map((x) => x.trim())
        .filter(Boolean)
        .map((pair, i) => {
          const lastColon = pair.lastIndexOf(':');
          if (lastColon <= 0) return '';
          const ip = pair.slice(0, lastColon);
          const port = pair.slice(lastColon + 1);
          const isV6 = ip.includes(':');
          const foundation = isV6 ? `200${i}` : `100${i}`;
          const priority = isV6 ? 2122262783 - i : 2122260223 - i;
          return `a=candidate:${foundation} 1 udp ${priority} ${ip} ${port} typ host generation 0`;
        })
        .filter(Boolean);

      const sdp = [
        'v=0',
        'o=- 0 0 IN IP4 127.0.0.1',
        's=-',
        't=0 0',
        'a=group:BUNDLE 0',
        'm=application 9 UDP/DTLS/SCTP webrtc-datachannel',
        'c=IN IP4 0.0.0.0',
        `a=ice-ufrag:${u}`,
        `a=ice-pwd:${p}`,
        'a=ice-options:trickle',
        `a=fingerprint:sha-256 ${f}`,
        `a=setup:${setup}`,
        'a=mid:0',
        'a=sctp-port:5000',
        'a=max-message-size:262144',
        ...candLines,
        '',
      ].join('\r\n');
      return { type: isAnswer ? 'answer' : 'offer', sdp };
    }

    if (cleaned.startsWith('PP1:')) {
      const d = JSON.parse(cleaned.slice(4)) as CompactSDP;
      if (!d.u || !d.p || !d.f) throw new Error('Invalid compact code');
      const mid = d.m || '0';
      const setup = d.s || (d.t === 'a' ? 'active' : 'actpass');
      const candLines = (d.c || []).map((x) => `a=candidate:${x}`);
      const sdp = [
        'v=0',
        'o=- 0 0 IN IP4 127.0.0.1',
        's=-',
        't=0 0',
        `a=group:BUNDLE ${mid}`,
        'm=application 9 UDP/DTLS/SCTP webrtc-datachannel',
        'c=IN IP4 0.0.0.0',
        `a=ice-ufrag:${d.u}`,
        `a=ice-pwd:${d.p}`,
        'a=ice-options:trickle',
        `a=fingerprint:sha-256 ${d.f}`,
        `a=setup:${setup}`,
        `a=mid:${mid}`,
        'a=sctp-port:5000',
        'a=max-message-size:262144',
        ...candLines,
        '',
      ].join('\r\n');
      return { type: d.t === 'a' ? 'answer' : 'offer', sdp };
    }

    // Legacy raw base64 fallback
    const parsed = JSON.parse(atob(cleaned));
    if (!parsed.type || !parsed.sdp) throw new Error('Invalid code');
    return parsed;
  }

  public isOfferCode(rawCode: string): boolean {
    const c = this.extractCodeFromText(rawCode);
    if (c.startsWith('PP2:')) {
      return c.startsWith('PP2:o|');
    }
    if (c.startsWith('PP1:')) {
      return c.includes('"t":"o"');
    }
    try {
      const p = JSON.parse(atob(c));
      return p.type === 'offer';
    } catch {
      return false;
    }
  }

  public send(msg: P2PMessage) {
    const packet: P2PMessage = { ...msg, from: this.peerId, talk: TALK > 1 ? TALK : undefined };
    if (this.status.mode === 'tabs' && this.channel) {
      this.channel.postMessage(packet);
    } else if (this.links.length) {
      const text = JSON.stringify(packet);
      this.links.forEach((l) => l.send(text));
    }
  }

  public disconnect() {
    if (this.channel) {
      try {
        this.channel.postMessage({ game: 'system', type: 'BYE', from: this.peerId });
        this.channel.close();
      } catch {
        // ignore
      }
      this.channel = null;
    }
    const links = this.links;
    this.links = [];
    links.forEach((l) => l.close());
    if (this.pc) {
      try {
        this.pc.close();
      } catch {
        // ignore
      }
      this.pc = null;
    }
    this.updateStatus({ mode: 'none', connected: false, role: null, peerLabel: '', ...ALONE });
  }
}

export const btManager = new OfflineP2PManager();
