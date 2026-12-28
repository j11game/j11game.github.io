/**
 * Real Offline P2P & Bluetooth Connector
 * Mode 1: BroadcastChannel — instant zero-setup sync between two open browser tabs/windows offline.
 * Mode 2: Serverless WebRTC DataChannel — direct two-device connection over hotspot / local Wi-Fi / Bluetooth PAN
 *         using manual copy/paste Offer & Answer codes (zero server, zero internet required).
 * Mode 3: Web Bluetooth API — optional pairing with nearby Bluetooth devices where supported.
 */

export type ConnectionMode = 'none' | 'tabs' | 'webrtc' | 'bluetooth';
export type PlayerRole = 'host' | 'guest' | null;

export interface P2PMessage {
  game: string;
  type: string;
  payload?: unknown;
  from?: string;
}

type MessageListener = (msg: P2PMessage) => void;
type StatusListener = (status: P2PStatus) => void;

export interface P2PStatus {
  mode: ConnectionMode;
  connected: boolean;
  role: PlayerRole;
  peerLabel: string;
}

class OfflineP2PManager {
  private channel: BroadcastChannel | null = null;
  private pc: RTCPeerConnection | null = null;
  private dc: RTCDataChannel | null = null;
  private peerId = Math.random().toString(36).slice(2, 8);
  private msgListeners = new Set<MessageListener>();
  private statusListeners = new Set<StatusListener>();

  public status: P2PStatus = {
    mode: 'none',
    connected: false,
    role: null,
    peerLabel: '',
  };

  private updateStatus(partial: Partial<P2PStatus>) {
    this.status = { ...this.status, ...partial };
    this.statusListeners.forEach((fn) => fn(this.status));
  }

  private emitMessage(msg: P2PMessage) {
    if (msg.from === this.peerId) return;
    this.msgListeners.forEach((fn) => fn(msg));
  }

  public onMessage(fn: MessageListener): () => void {
    this.msgListeners.add(fn);
    return () => this.msgListeners.delete(fn);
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
        peerLabel: 'Waiting for other tab...',
      });
      this.send({ game: 'system', type: 'HELLO' });
    } catch {
      this.updateStatus({ mode: 'none', connected: false, role: null, peerLabel: 'Unavailable' });
    }
  }

  // Mode 2a: Serverless WebRTC — Host creates an Offer code (no STUN/internet needed on local net)
  public async createWebRTCOffer(): Promise<string> {
    this.disconnect();
    const pc = new RTCPeerConnection({ iceServers: [] });
    this.pc = pc;
    const dc = pc.createDataChannel('arcade', { ordered: true });
    this.bindDataChannel(dc);

    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    await this.waitForIceGathering(pc);

    this.updateStatus({ mode: 'webrtc', connected: false, role: 'host', peerLabel: 'Share offer code' });
    return this.encodeSDP(pc.localDescription!);
  }

  // Mode 2b: Guest accepts Offer code and returns Answer code
  public async acceptWebRTCOffer(offerCode: string): Promise<string> {
    this.disconnect();
    const offer = this.decodeSDP(offerCode);
    const pc = new RTCPeerConnection({ iceServers: [] });
    this.pc = pc;

    pc.ondatachannel = (event) => {
      this.bindDataChannel(event.channel);
    };

    await pc.setRemoteDescription(offer);
    const answer = await pc.createAnswer();
    await pc.setLocalDescription(answer);
    await this.waitForIceGathering(pc);

    this.updateStatus({ mode: 'webrtc', connected: false, role: 'guest', peerLabel: 'Send answer code' });
    return this.encodeSDP(pc.localDescription!);
  }

  // Mode 2c: Host finalizes link with Guest's Answer code
  public async finalizeWebRTCAnswer(answerCode: string): Promise<void> {
    if (!this.pc) throw new Error('No active offer');
    const answer = this.decodeSDP(answerCode);
    await this.pc.setRemoteDescription(answer);
  }

  private bindDataChannel(dc: RTCDataChannel) {
    this.dc = dc;
    dc.onopen = () => {
      this.updateStatus({ mode: 'webrtc', connected: true, peerLabel: 'Direct P2P' });
    };
    dc.onclose = () => {
      this.updateStatus({ connected: false, peerLabel: 'Disconnected' });
    };
    dc.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data) as P2PMessage;
        this.emitMessage(msg);
      } catch {
        // ignore malformed packet
      }
    };
  }

  private waitForIceGathering(pc: RTCPeerConnection): Promise<void> {
    if (pc.iceGatheringState === 'complete') return Promise.resolve();
    return new Promise((resolve) => {
      const timeout = setTimeout(resolve, 2500);
      pc.addEventListener('icegatheringstatechange', () => {
        if (pc.iceGatheringState === 'complete') {
          clearTimeout(timeout);
          resolve();
        }
      });
    });
  }

  private encodeSDP(desc: RTCSessionDescriptionInit): string {
    return btoa(JSON.stringify({ type: desc.type, sdp: desc.sdp }));
  }

  private decodeSDP(code: string): RTCSessionDescriptionInit {
    const cleaned = code.trim();
    const parsed = JSON.parse(atob(cleaned));
    if (!parsed.type || !parsed.sdp) throw new Error('Invalid code');
    return parsed;
  }

  // Mode 3: Optional Web Bluetooth scan/pair (supported in Chromium on Android/Desktop)
  public async scanBluetoothDevice(): Promise<{ ok: boolean; name?: string; error?: string }> {
    const nav = navigator as unknown as {
      bluetooth?: {
        requestDevice: (opts: unknown) => Promise<{ name?: string; id?: string }>;
      };
    };
    if (!nav.bluetooth) {
      return { ok: false, error: 'Web Bluetooth not supported in this browser' };
    }
    try {
      const device = await nav.bluetooth.requestDevice({
        acceptAllDevices: true,
      });
      this.updateStatus({
        mode: 'bluetooth',
        connected: true,
        role: 'host',
        peerLabel: device.name || 'Bluetooth Device',
      });
      return { ok: true, name: device.name || 'Bluetooth Device' };
    } catch {
      return { ok: false, error: 'Pairing cancelled' };
    }
  }

  public send(msg: P2PMessage) {
    const packet: P2PMessage = { ...msg, from: this.peerId };
    if (this.status.mode === 'tabs' && this.channel) {
      this.channel.postMessage(packet);
    } else if (this.status.mode === 'webrtc' && this.dc && this.dc.readyState === 'open') {
      this.dc.send(JSON.stringify(packet));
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
    if (this.dc) {
      try {
        this.dc.close();
      } catch {
        // ignore
      }
      this.dc = null;
    }
    if (this.pc) {
      try {
        this.pc.close();
      } catch {
        // ignore
      }
      this.pc = null;
    }
    this.updateStatus({ mode: 'none', connected: false, role: null, peerLabel: '' });
  }
}

export const btManager = new OfflineP2PManager();
