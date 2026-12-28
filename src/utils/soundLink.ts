import type { GGWave } from 'ggwave-js';

export type SoundProtocolMode = 'audible' | 'ultrasound';

type GGWaveModule = typeof import('ggwave-js');

/**
 * Pure-browser acoustic modem powered by ggwave-js (zero WASM, zero internet, zero camera).
 * Lazily imports ggwave-js on first sound handshake so the initial lobby stays feather-light.
 */
class SoundLinkEngine {
  private ctx: AudioContext | null = null;
  private ggMod: GGWaveModule | null = null;
  private ggTx: GGWave | null = null;
  private ggRx: GGWave | null = null;
  private stream: MediaStream | null = null;
  private source: MediaStreamAudioSourceNode | null = null;
  private processor: ScriptProcessorNode | null = null;
  private silentGain: GainNode | null = null;
  private mutedUntil = 0;
  private activeSource: AudioBufferSourceNode | null = null;

  private async ensureContext(): Promise<{ ctx: AudioContext; mod: GGWaveModule }> {
    if (!this.ggMod) {
      this.ggMod = await import('ggwave-js');
    }
    const mod = this.ggMod;

    if (!this.ctx || this.ctx.state === 'closed') {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new Ctx({ sampleRate: 48000 });
    }
    const sr = this.ctx.sampleRate;
    if (!this.ggTx) {
      const txParams = mod.getDefaultParameters();
      txParams.sampleRateInp = sr;
      txParams.sampleRateOut = sr;
      txParams.sampleRate = sr;
      txParams.operatingMode = mod.GGWAVE_OPERATING_MODE_TX | mod.GGWAVE_OPERATING_MODE_USE_DSS;
      this.ggTx = new mod.GGWave(txParams);
    }
    if (!this.ggRx) {
      const rxParams = mod.getDefaultParameters();
      rxParams.sampleRateInp = sr;
      rxParams.sampleRateOut = sr;
      rxParams.sampleRate = sr;
      rxParams.operatingMode = mod.GGWAVE_OPERATING_MODE_RX | mod.GGWAVE_OPERATING_MODE_USE_DSS;
      this.ggRx = new mod.GGWave(rxParams);
    }
    return { ctx: this.ctx, mod };
  }

  public isSupported(): boolean {
    return typeof window !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia);
  }

  public async playBytes(
    payload: Uint8Array,
    mode: SoundProtocolMode = 'audible',
    volume = 45
  ): Promise<void> {
    const { ctx, mod } = await this.ensureContext();
    if (ctx.state === 'suspended') await ctx.resume();

    if (this.activeSource) {
      try {
        this.activeSource.stop();
      } catch {
        // ignore
      }
      this.activeSource = null;
    }

    const protoId =
      mode === 'ultrasound'
        ? mod.ProtocolId.GGWAVE_PROTOCOL_ULTRASOUND_FAST
        : mod.ProtocolId.GGWAVE_PROTOCOL_AUDIBLE_FAST;

    // Mute our own mic decoder while transmitting so we never decode our own echo
    this.mutedUntil = performance.now() + 15000;

    const ok = this.ggTx!.initTx(payload, protoId, volume);
    if (!ok) {
      this.mutedUntil = 0;
      throw new Error('Payload too large for audio frame');
    }

    const waveform = this.ggTx!.encode();
    if (!waveform || waveform.length === 0) {
      this.mutedUntil = 0;
      throw new Error('Audio encoding failed');
    }

    const buffer = ctx.createBuffer(1, waveform.length, ctx.sampleRate);
    buffer.getChannelData(0).set(waveform);

    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.connect(ctx.destination);
    this.activeSource = src;

    await new Promise<void>((resolve) => {
      src.onended = () => {
        if (this.activeSource === src) this.activeSource = null;
        // 350ms room-reverb tail before reopening the mic decoder
        this.mutedUntil = performance.now() + 350;
        resolve();
      };
      src.start();
    });
  }

  public async startListening(
    onPacket: (bytes: Uint8Array) => void,
    onLevel?: (level: number) => void
  ): Promise<void> {
    this.stopListening();
    const { ctx } = await this.ensureContext();
    if (ctx.state === 'suspended') await ctx.resume();

    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        channelCount: 1,
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
      },
      video: false,
    });
    this.stream = stream;

    const source = ctx.createMediaStreamSource(stream);
    const processor = ctx.createScriptProcessor(4096, 1, 1);
    const silentGain = ctx.createGain();
    silentGain.gain.value = 0; // Prevent speaker feedback squeal while keeping processor alive

    processor.onaudioprocess = (event) => {
      const input = event.inputBuffer.getChannelData(0);

      // Compute gentle live RMS meter for visual feedback
      if (onLevel) {
        let sum = 0;
        for (let i = 0; i < input.length; i += 8) {
          sum += input[i] * input[i];
        }
        const rms = Math.sqrt(sum / (input.length / 8));
        onLevel(Math.min(1, rms * 5.5));
      }

      if (!this.ggRx) return;
      if (performance.now() < this.mutedUntil) return;

      this.ggRx.decode(input);
      const decoded = this.ggRx.rxTakeData();
      if (decoded && decoded.length > 0) {
        onPacket(decoded);
      }
    };

    source.connect(processor);
    processor.connect(silentGain);
    silentGain.connect(ctx.destination);

    this.source = source;
    this.processor = processor;
    this.silentGain = silentGain;
  }

  public stopListening() {
    if (this.processor) {
      try {
        this.processor.disconnect();
      } catch {
        // ignore
      }
      this.processor.onaudioprocess = null;
      this.processor = null;
    }
    if (this.silentGain) {
      try {
        this.silentGain.disconnect();
      } catch {
        // ignore
      }
      this.silentGain = null;
    }
    if (this.source) {
      try {
        this.source.disconnect();
      } catch {
        // ignore
      }
      this.source = null;
    }
    if (this.stream) {
      this.stream.getTracks().forEach((t) => t.stop());
      this.stream = null;
    }
  }

  public stopAll() {
    if (this.activeSource) {
      try {
        this.activeSource.stop();
      } catch {
        // ignore
      }
      this.activeSource = null;
    }
    this.stopListening();
    this.mutedUntil = 0;
  }
}

export const soundLink = new SoundLinkEngine();
