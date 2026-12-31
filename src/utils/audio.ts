/**
 * PocketPlay Modern Procedural DSP Audio Synthesizer (Demoscene / Studio WebAudio)
 *
 * ZERO external audio files (0 KB MP3/WAV), 100% offline, ultra-low latency:
 *   - Master DynamicsCompressor + Warm Air Shelf Bus (clean, punchy, zero clipping)
 *   - Mathematically generated Stereo Concert Hall Convolution Reverb (ConvolverNode)
 *   - Sample-accurate Web Audio hardware clock scheduling (zero setTimeout jitter)
 *   - Physical/Musical DSP Instruments: FM Marimba, Electric Piano/Celesta,
 *     Detuned Analog Brass/Strings, Harp Pluck, Sub-Bass Impact, & Filtered Stereo Foley
 *   - Realistic foley FX (linen card flick, felt thud, water splash, 3-layer stereo explosion)
 *   - Multi-voiced stereo mini-symphonies for every game's Victory fanfare
 */

type InstrumentVoice = 'marimba' | 'piano' | 'brass' | 'pluck' | 'bell' | 'pad';

interface ScoreNote {
  f: number;              // frequency in Hz
  t: number;              // delay in seconds
  d: number;              // duration in seconds
  v?: number;             // velocity (0..1)
  voice?: InstrumentVoice;
  pan?: number;           // stereo pan (-1..1)
}

class SoundSynthesizer {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private dryBus: GainNode | null = null;
  private reverbBus: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  public enabled: boolean = true;

  constructor() {
    try {
      const saved = localStorage.getItem('retro_arcade_sound_enabled');
      if (saved !== null) {
        this.enabled = saved === 'true';
      }
    } catch {
      // ignore storage errors
    }
  }

  /** Lazily initializes AudioContext + Master Compressor + Procedural Stereo Concert Reverb */
  private initCtx(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      const ctx = new AudioCtx();
      this.ctx = ctx;

      // Master Bus -> Soft-knee Compressor -> Output
      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.setValueAtTime(-14, ctx.currentTime);
      compressor.knee.setValueAtTime(18, ctx.currentTime);
      compressor.ratio.setValueAtTime(4, ctx.currentTime);
      compressor.attack.setValueAtTime(0.004, ctx.currentTime);
      compressor.release.setValueAtTime(0.16, ctx.currentTime);

      const master = ctx.createGain();
      master.gain.setValueAtTime(0.9, ctx.currentTime);

      const dry = ctx.createGain();
      dry.gain.setValueAtTime(1.0, ctx.currentTime);

      // Procedural 1.35s Stereo Concert Hall Impulse Response (pure math!)
      const convolver = ctx.createConvolver();
      convolver.buffer = this.buildConcertReverbIR(ctx, 1.35, 3.2);

      const wetFilter = ctx.createBiquadFilter();
      wetFilter.type = 'lowpass';
      wetFilter.frequency.setValueAtTime(4200, ctx.currentTime);

      const wetReturn = ctx.createGain();
      wetReturn.gain.setValueAtTime(0.36, ctx.currentTime);

      const reverbSend = ctx.createGain();
      reverbSend.gain.setValueAtTime(1.0, ctx.currentTime);

      dry.connect(master);
      reverbSend.connect(convolver);
      convolver.connect(wetFilter);
      wetFilter.connect(wetReturn);
      wetReturn.connect(master);

      master.connect(compressor);
      compressor.connect(ctx.destination);

      this.masterGain = master;
      this.dryBus = dry;
      this.reverbBus = reverbSend;
      this.noiseBuffer = this.buildStereoNoiseBuffer(ctx, 1.6);
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  /** Synthesizes a lush, warm stereo concert hall impulse response mathematically */
  private buildConcertReverbIR(ctx: AudioContext, durationSec: number, decay: number): AudioBuffer {
    const rate = ctx.sampleRate;
    const len = Math.floor(rate * durationSec);
    const buf = ctx.createBuffer(2, len, rate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buf.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < len; i++) {
        const t = i / len;
        // Early reflection shimmer + smooth exponential tail
        const env = Math.pow(1 - t, decay);
        const white = Math.random() * 2 - 1;
        // Progressive high-frequency air absorption
        const damp = 0.25 + (1 - t) * 0.55;
        lp = lp + damp * (white - lp);
        data[i] = lp * env * (i < rate * 0.018 ? 0.45 : 1.0);
      }
    }
    return buf;
  }

  /** Pre-generates a reusable stereo pink-tinted noise buffer (zero GC during gameplay!) */
  private buildStereoNoiseBuffer(ctx: AudioContext, durationSec: number): AudioBuffer {
    const len = Math.floor(ctx.sampleRate * durationSec);
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const out = buf.getChannelData(ch);
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + w * 0.029;
        b1 = 0.985 * b1 + w * 0.032;
        b2 = 0.950 * b2 + w * 0.048;
        out[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + w * 0.18) * 1.4));
      }
    }
    return buf;
  }

  /** Connects a source node to dry + optional reverb send with safe stereo panning */
  private routeOut(ctx: AudioContext, node: AudioNode, reverbAmount = 0.18, pan = 0): void {
    if (!this.dryBus || !this.reverbBus) return;
    let out: AudioNode = node;
    if (typeof ctx.createStereoPanner === 'function' && Math.abs(pan) > 0.01) {
      const panner = ctx.createStereoPanner();
      panner.pan.setValueAtTime(Math.max(-1, Math.min(1, pan)), ctx.currentTime);
      node.connect(panner);
      out = panner;
    }
    out.connect(this.dryBus);
    if (reverbAmount > 0.005) {
      const send = ctx.createGain();
      send.gain.setValueAtTime(reverbAmount, ctx.currentTime);
      out.connect(send);
      send.connect(this.reverbBus);
    }
  }

  public toggleSound(): boolean {
    this.enabled = !this.enabled;
    try {
      localStorage.setItem('retro_arcade_sound_enabled', String(this.enabled));
    } catch {
      // ignore
    }
    if (this.enabled) {
      this.playMatch();
    }
    return this.enabled;
  }

  // =========================================================================
  // PHYSICAL & MUSICAL DSP INSTRUMENT VOICES
  // =========================================================================

  /** Warm wooden/crystal FM Marimba voice (replaces harsh 80s beeps everywhere!) */
  private playMarimbaVoice(
    ctx: AudioContext,
    freq: number,
    dur: number,
    vol: number,
    startTime: number,
    pan = 0,
    reverb = 0.16
  ): void {
    const safeFreq = Math.max(55, Math.min(4200, freq));
    const end = startTime + Math.max(0.035, dur);

    // Carrier (warm sine) + FM Mallet Strike Modulator (ratio 3.98:1 decaying in 28ms!)
    const carrier = ctx.createOscillator();
    carrier.type = 'sine';
    carrier.frequency.setValueAtTime(safeFreq, startTime);

    const mod = ctx.createOscillator();
    mod.type = 'sine';
    mod.frequency.setValueAtTime(safeFreq * 3.98, startTime);

    const modGain = ctx.createGain();
    modGain.gain.setValueAtTime(safeFreq * 1.15, startTime);
    modGain.gain.exponentialRampToValueAtTime(0.01, startTime + Math.min(0.038, dur * 0.55));
    mod.connect(modGain);
    modGain.connect(carrier.frequency);

    // Subtle 2nd harmonic warmth
    const subHarm = ctx.createOscillator();
    subHarm.type = 'triangle';
    subHarm.frequency.setValueAtTime(safeFreq * 2, startTime);
    const harmGain = ctx.createGain();
    harmGain.gain.setValueAtTime(vol * 0.18, startTime);
    harmGain.gain.exponentialRampToValueAtTime(0.0008, startTime + Math.min(0.09, dur));

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0005, startTime);
    env.gain.linearRampToValueAtTime(vol, startTime + 0.004);
    env.gain.exponentialRampToValueAtTime(0.0008, end);

    carrier.connect(env);
    subHarm.connect(harmGain);
    harmGain.connect(env);
    this.routeOut(ctx, env, reverb, pan);

    carrier.start(startTime);
    mod.start(startTime);
    subHarm.start(startTime);
    carrier.stop(end + 0.01);
    mod.stop(end + 0.01);
    subHarm.stop(end + 0.01);
  }

  /** Shimmering Electric Piano / Celesta Bell with detuned stereo pair & warm filter sweep */
  private playPianoVoice(
    ctx: AudioContext,
    freq: number,
    dur: number,
    vol: number,
    startTime: number,
    pan = 0,
    reverb = 0.36
  ): void {
    const safeFreq = Math.max(65, Math.min(4800, freq));
    const end = startTime + Math.max(0.08, dur);

    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    osc1.type = 'triangle';
    osc2.type = 'sine';
    osc1.frequency.setValueAtTime(safeFreq, startTime);
    osc2.frequency.setValueAtTime(safeFreq * 2, startTime);
    osc1.detune.setValueAtTime(-3.5, startTime);
    osc2.detune.setValueAtTime(3.5, startTime);

    const g2 = ctx.createGain();
    g2.gain.setValueAtTime(0.32, startTime);
    g2.gain.exponentialRampToValueAtTime(0.02, startTime + dur * 0.6);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(Math.min(9000, safeFreq * 7), startTime);
    filter.frequency.exponentialRampToValueAtTime(Math.max(400, safeFreq * 1.8), end);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0005, startTime);
    env.gain.linearRampToValueAtTime(vol, startTime + 0.006);
    env.gain.exponentialRampToValueAtTime(0.0008, end);

    osc1.connect(filter);
    osc2.connect(g2);
    g2.connect(filter);
    filter.connect(env);
    this.routeOut(ctx, env, reverb, pan);

    osc1.start(startTime);
    osc2.start(startTime);
    osc1.stop(end + 0.02);
    osc2.stop(end + 0.02);
  }

  /** Rich Cinematic Analog Brass / Strings Pad (dual detuned saws + sub + resonant filter swell) */
  private playBrassVoice(
    ctx: AudioContext,
    freq: number,
    dur: number,
    vol: number,
    startTime: number,
    pan = 0,
    reverb = 0.42
  ): void {
    const safeFreq = Math.max(55, Math.min(2600, freq));
    const end = startTime + Math.max(0.12, dur);

    const sawL = ctx.createOscillator();
    const sawR = ctx.createOscillator();
    const sub = ctx.createOscillator();
    sawL.type = 'sawtooth';
    sawR.type = 'sawtooth';
    sub.type = 'sine';
    sawL.frequency.setValueAtTime(safeFreq, startTime);
    sawR.frequency.setValueAtTime(safeFreq, startTime);
    sawL.detune.setValueAtTime(-8, startTime);
    sawR.detune.setValueAtTime(8, startTime);
    sub.frequency.setValueAtTime(safeFreq * 0.5, startTime);

    const subG = ctx.createGain();
    subG.gain.setValueAtTime(0.35, startTime);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.setValueAtTime(1.8, startTime);
    filter.frequency.setValueAtTime(Math.max(260, safeFreq * 0.9), startTime);
    filter.frequency.exponentialRampToValueAtTime(Math.min(5200, safeFreq * 5.2), startTime + Math.min(0.08, dur * 0.3));
    filter.frequency.exponentialRampToValueAtTime(Math.max(420, safeFreq * 2.1), end);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0005, startTime);
    env.gain.linearRampToValueAtTime(vol * 0.55, startTime + Math.min(0.045, dur * 0.2));
    env.gain.setValueAtTime(vol * 0.48, Math.max(startTime + 0.05, end - 0.09));
    env.gain.exponentialRampToValueAtTime(0.0008, end);

    sawL.connect(filter);
    sawR.connect(filter);
    sub.connect(subG);
    subG.connect(filter);
    filter.connect(env);
    this.routeOut(ctx, env, reverb, pan);

    sawL.start(startTime);
    sawR.start(startTime);
    sub.start(startTime);
    sawL.stop(end + 0.02);
    sawR.stop(end + 0.02);
    sub.stop(end + 0.02);
  }

  /** Plucked Concert Harp / Kalimba String */
  private playPluckVoice(
    ctx: AudioContext,
    freq: number,
    dur: number,
    vol: number,
    startTime: number,
    pan = 0,
    reverb = 0.40
  ): void {
    const safeFreq = Math.max(80, Math.min(4800, freq));
    const end = startTime + Math.max(0.12, dur);

    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(safeFreq, startTime);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.setValueAtTime(2.4, startTime);
    filter.frequency.setValueAtTime(Math.min(9500, safeFreq * 8), startTime);
    filter.frequency.exponentialRampToValueAtTime(Math.max(250, safeFreq * 1.15), end);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0005, startTime);
    env.gain.linearRampToValueAtTime(vol * 0.72, startTime + 0.003);
    env.gain.exponentialRampToValueAtTime(0.0008, end);

    osc.connect(filter);
    filter.connect(env);
    this.routeOut(ctx, env, reverb, pan);

    osc.start(startTime);
    osc.stop(end + 0.02);
  }

  /** Crystalline Bell / Glockenspiel Harmonics */
  private playBellVoice(
    ctx: AudioContext,
    freq: number,
    dur: number,
    vol: number,
    startTime: number,
    pan = 0,
    reverb = 0.48
  ): void {
    const safeFreq = Math.max(120, Math.min(5200, freq));
    const end = startTime + Math.max(0.14, dur);

    const ratios = [1, 2.756, 5.404];
    const weights = [1.0, 0.28, 0.09];
    ratios.forEach((ratio, idx) => {
      const f = safeFreq * ratio;
      if (f > 14000) return;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, startTime);

      const env = ctx.createGain();
      const partialEnd = startTime + dur / (idx + 1);
      env.gain.setValueAtTime(0.0004, startTime);
      env.gain.linearRampToValueAtTime(vol * weights[idx] * 0.65, startTime + 0.003);
      env.gain.exponentialRampToValueAtTime(0.0006, Math.max(startTime + 0.04, partialEnd));

      osc.connect(env);
      this.routeOut(ctx, env, reverb, pan);
      osc.start(startTime);
      osc.stop(end + 0.02);
    });
  }

  /** Filtered Stereo Noise Burst for realistic foley (paper, water, explosions, impacts) */
  private playNoiseBurst(
    ctx: AudioContext,
    opts: {
      startTime: number;
      dur: number;
      vol: number;
      filterType: BiquadFilterType;
      startFreq: number;
      endFreq: number;
      Q?: number;
      reverb?: number;
      pan?: number;
    }
  ): void {
    if (!this.noiseBuffer) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = opts.filterType;
    filter.Q.setValueAtTime(opts.Q ?? 1.2, opts.startTime);
    filter.frequency.setValueAtTime(Math.max(30, opts.startFreq), opts.startTime);
    filter.frequency.exponentialRampToValueAtTime(
      Math.max(30, opts.endFreq),
      opts.startTime + opts.dur
    );

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0005, opts.startTime);
    env.gain.linearRampToValueAtTime(opts.vol, opts.startTime + Math.min(0.012, opts.dur * 0.2));
    env.gain.exponentialRampToValueAtTime(0.0008, opts.startTime + opts.dur);

    src.connect(filter);
    filter.connect(env);
    this.routeOut(ctx, env, opts.reverb ?? 0.2, opts.pan ?? 0);

    const maxOffset = Math.max(0, this.noiseBuffer.duration - opts.dur - 0.02);
    const offset = Math.random() * maxOffset;
    src.start(opts.startTime, offset, opts.dur + 0.02);
  }

  /** Deep Sub-Bass Kinetic Thump (808 / cinematic punch) */
  private playSubPunch(
    ctx: AudioContext,
    startFreq: number,
    endFreq: number,
    dur: number,
    vol: number,
    startTime: number,
    reverb = 0.14
  ): void {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(startFreq, startTime);
    osc.frequency.exponentialRampToValueAtTime(Math.max(24, endFreq), startTime + dur);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.001, startTime);
    env.gain.linearRampToValueAtTime(vol, startTime + 0.005);
    env.gain.exponentialRampToValueAtTime(0.0008, startTime + dur);

    osc.connect(env);
    this.routeOut(ctx, env, reverb, 0);
    osc.start(startTime);
    osc.stop(startTime + dur + 0.02);
  }

  /** Schedules a multi-voice stereo score cleanly on the hardware AudioContext clock */
  private playScore(notes: ScoreNote[]): void {
    if (!this.enabled) return;
    try {
      const ctx = this.initCtx();
      if (!ctx) return;
      const base = ctx.currentTime + 0.01;
      for (const n of notes) {
        const at = base + n.t;
        const vol = n.v ?? 0.2;
        const pan = n.pan ?? 0;
        switch (n.voice ?? 'piano') {
          case 'marimba':
            this.playMarimbaVoice(ctx, n.f, n.d, vol, at, pan, 0.28);
            break;
          case 'brass':
            this.playBrassVoice(ctx, n.f, n.d, vol, at, pan, 0.44);
            break;
          case 'pluck':
            this.playPluckVoice(ctx, n.f, n.d, vol, at, pan, 0.42);
            break;
          case 'bell':
            this.playBellVoice(ctx, n.f, n.d, vol, at, pan, 0.5);
            break;
          case 'pad':
            this.playBrassVoice(ctx, n.f, n.d, vol * 0.72, at, pan, 0.56);
            break;
          default:
            this.playPianoVoice(ctx, n.f, n.d, vol, at, pan, 0.38);
        }
      }
    } catch {
      // ignore audio gesture errors
    }
  }

  // =========================================================================
  // PUBLIC GAMEPLAY & FOLEY SFX API for all games
  // =========================================================================

  /** Ultra-subtle carved wooden chess piece touch (ZERO mosquito/fly beep!) */
  public playChessSelect() {
    if (!this.enabled) return;
    try {
      const ctx = this.initCtx();
      if (!ctx) return;
      const now = ctx.currentTime;
      this.playNoiseBurst(ctx, {
        startTime: now,
        dur: 0.022,
        vol: 0.14,
        filterType: 'bandpass',
        startFreq: 1350,
        endFreq: 900,
        Q: 2.8,
        reverb: 0.08,
      });
      this.playSubPunch(ctx, 280, 140, 0.028, 0.09, now, 0.05);
    } catch {}
  }

  /** Rich weighted wooden/marble chess piece landing clack on a felt board */
  public playChessSlide() {
    if (!this.enabled) return;
    try {
      const ctx = this.initCtx();
      if (!ctx) return;
      const now = ctx.currentTime;
      // Soft felt slide brush
      this.playNoiseBurst(ctx, {
        startTime: now,
        dur: 0.04,
        vol: 0.09,
        filterType: 'bandpass',
        startFreq: 1200,
        endFreq: 680,
        Q: 1.5,
        reverb: 0.1,
      });
      // Solid mahogany wood-on-wood knock
      this.playSubPunch(ctx, 195, 72, 0.078, 0.30, now + 0.015, 0.14);
      this.playNoiseBurst(ctx, {
        startTime: now + 0.015,
        dur: 0.032,
        vol: 0.24,
        filterType: 'bandpass',
        startFreq: 1100,
        endFreq: 520,
        Q: 2.6,
        reverb: 0.14,
      });
    } catch {}
  }

  /** Heavy piece-on-piece wooden smash + flying toss tumble clatter */
  public playChessCapture() {
    if (!this.enabled) return;
    try {
      const ctx = this.initCtx();
      if (!ctx) return;
      const now = ctx.currentTime;
      // Primary heavy collision
      this.playSubPunch(ctx, 225, 58, 0.13, 0.36, now, 0.2);
      this.playNoiseBurst(ctx, {
        startTime: now,
        dur: 0.055,
        vol: 0.30,
        filterType: 'bandpass',
        startFreq: 1650,
        endFreq: 620,
        Q: 2.0,
        reverb: 0.22,
      });
      // Secondary flying piece knock-off swoosh + bounce clack
      this.playNoiseBurst(ctx, {
        startTime: now + 0.06,
        dur: 0.12,
        vol: 0.12,
        filterType: 'bandpass',
        startFreq: 900,
        endFreq: 2100,
        Q: 1.3,
        reverb: 0.2,
        pan: 0.35,
      });
      this.playSubPunch(ctx, 290, 110, 0.05, 0.16, now + 0.17, 0.18);
    } catch {}
  }

  /** Dramatic cinematic Checkmate strike & shattering golden crown cascade */
  public playChessShatter() {
    if (!this.enabled) return;
    try {
      const ctx = this.initCtx();
      if (!ctx) return;
      const now = ctx.currentTime;
      // Deep timpani / royal impact boom
      this.playSubPunch(ctx, 145, 32, 0.55, 0.46, now, 0.42);
      // Crystalline marble/crown shatter burst
      this.playNoiseBurst(ctx, {
        startTime: now + 0.02,
        dur: 0.36,
        vol: 0.30,
        filterType: 'highpass',
        startFreq: 2400,
        endFreq: 1200,
        Q: 1.1,
        reverb: 0.5,
      });
      // Sparkling tumbling metallic crown shards across stereo field
      [1568, 2093, 1318, 2637, 1760, 1175].forEach((f, idx) => {
        this.playBellVoice(
          ctx,
          f,
          0.32 + idx * 0.05,
          0.16 - idx * 0.015,
          now + 0.04 + idx * 0.055,
          (idx % 2 === 0 ? -1 : 1) * (0.25 + idx * 0.1),
          0.52
        );
      });
    } catch {}
  }

  /** A few notes in a row: the short way to give any event its own sound. */
  public tune(notes: number[], step = 0.07, voice: InstrumentVoice = 'bell', v = 0.16, wait = 0) {
    this.playScore(notes.map((f, i) => ({ f, t: wait + i * step, d: step * 2.6, v, voice, pan: (i / notes.length - 0.4) * 0.5 })).filter((n) => n.f));
  }

  /** Filtered noise that fades out: the grain of every stone sound. */
  private grit(ctx: AudioContext, at: number, dur: number, vol: number, freq: number, q: number, wet: number, curve?: Float32Array) {
    if (!this.noiseBuffer) return;
    const src = ctx.createBufferSource(), band = ctx.createBiquadFilter(), amp = ctx.createGain();
    src.buffer = this.noiseBuffer;
    src.playbackRate.value = 0.8 + Math.random() * 0.4;
    band.type = 'bandpass';
    band.frequency.value = freq;
    band.Q.value = q;
    if (curve) amp.gain.setValueCurveAtTime(curve.map((v) => v * vol), at, dur);
    else {
      amp.gain.setValueAtTime(vol, at);
      amp.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    }
    src.connect(band);
    band.connect(amp);
    this.routeOut(ctx, amp, wet);
    src.start(at, Math.random() * 0.6, dur + 0.02);
  }

  /** A block of stone hits stone: a click, the short dull tones of a heavy body, and a thump. All of it is sums. */
  public stone(force = 0.6, later = 0) {
    const ctx = this.enabled ? this.initCtx() : null;
    if (!ctx) return;
    const at = ctx.currentTime + later + 0.005, size = 0.92 + Math.random() * 0.16;
    this.grit(ctx, at, 0.035, force * 0.9, 2300, 0.7, 0.2);
    this.grit(ctx, at + 0.004, 0.13, force * 1.1, 520, 1.1, 0.3);
    // The tones of a slab do not fit together like a string's, that is why it sounds like rock
    for (const [f, d, v] of [[171, 0.13, 0.5], [293, 0.09, 0.34], [467, 0.06, 0.24], [811, 0.035, 0.16]]) {
      const osc = ctx.createOscillator(), amp = ctx.createGain();
      osc.frequency.setValueAtTime(f * size * 1.06, at);
      osc.frequency.exponentialRampToValueAtTime(f * size, at + 0.03);
      amp.gain.setValueAtTime(v * force, at);
      amp.gain.exponentialRampToValueAtTime(0.0001, at + d);
      osc.connect(amp);
      this.routeOut(ctx, amp, 0.3);
      osc.start(at);
      osc.stop(at + d + 0.02);
    }
    if (force > 0.3) this.playSubPunch(ctx, 88, 38, 0.17, force * 0.55, at, 0.12);
  }

  /** Stone dragged over stone: it sticks and slips all the time. */
  public scrape(dur = 0.3) {
    const ctx = this.enabled ? this.initCtx() : null;
    if (!ctx) return;
    const n = Math.max(8, Math.round(dur * 90)), slip = new Float32Array(n);
    let v = 0.4;
    for (let i = 0; i < n; i++) {
      v = Math.random() < 0.3 ? Math.random() : v * 0.8;
      slip[i] = (0.25 + v * 0.75) * Math.sin((Math.PI * (i + 0.5)) / n);
    }
    slip[n - 1] = 0;
    this.grit(ctx, ctx.currentTime + 0.005, dur, 0.55, 380, 1.4, 0.25, slip);
    this.grit(ctx, ctx.currentTime + 0.005, dur, 0.22, 1500, 0.9, 0.2, slip);
  }

  public sandStep() {
    const ctx = this.enabled ? this.initCtx() : null;
    if (ctx) this.grit(ctx, ctx.currentTime, 0.05, 0.22, 700 + Math.random() * 300, 0.8, 0.12);
  }

  /** Walled in: stones close around him, a low note sinks, and it echoes. */
  public trapped() {
    this.scrape(0.7);
    [0.55, 0.78, 1.0].forEach((t, i) => this.stone(0.55 + i * 0.2, t));
    this.playScore([
      { f: 233.08, t: 1.15, d: 0.5, v: 0.2, voice: 'brass' },
      { f: 220, t: 1.55, d: 0.5, v: 0.19, voice: 'brass' },
      { f: 207.65, t: 1.95, d: 1.1, v: 0.2, voice: 'brass' },
      { f: 69.3, t: 1.95, d: 1.3, v: 0.2, voice: 'pad' },
    ]);
  }

  private band = 0;
  /** Quiet background music, composed on the spot from a number. No argument stops it. */
  public music(seed = 0) {
    window.clearInterval(this.band);
    this.band = 0;
    if (!seed) return;
    const roots = [[0, -4, 3, -2], [0, 3, -4, -2], [0, 5, -4, 7], [0, -2, -4, -5]][seed % 4], key = 110 * Math.pow(2, (seed % 5) / 12), beat = 0.135;
    const note = (n: number) => key * Math.pow(2, n / 12);
    let step = 0, at = 0;
    this.band = window.setInterval(() => {
      const ctx = this.enabled && !document.hidden ? this.initCtx() : null;
      if (!ctx || ctx.state !== 'running') return void (at = 0);
      if (at < ctx.currentTime) at = ctx.currentTime + 0.06;
      for (; at < ctx.currentTime + 0.3; at += beat, step++) {
        const root = roots[Math.floor(step / 16) % 4], s = step % 16, up = [0, 7, 12, 15, 19, 15, 12, 7][(step * (1 + (seed % 3))) % 8];
        if (s % 4 === 0) this.playSubPunch(ctx, 110, 42, 0.09, 0.1, at, 0.02);
        if (s % 4 !== 3) this.playPluckVoice(ctx, note(root) / 2, 0.16, 0.07, at, 0, 0.05);
        if (step >= 32 && s % 2 === 0) this.playMarimbaVoice(ctx, note(root + up + 12), 0.13, 0.035, at, s % 4 ? 0.4 : -0.4, 0.3);
      }
    }, 90);
  }

  // ---- the cake shop ----

  private fire: { noise: AudioBufferSourceNode; hum: OscillatorNode; amp: GainNode } | null = null;
  private heat = 0;
  /** The fan of an oven that is on: air in a metal box and a low hum. 0 lets it fade away. */
  public oven(n: number) {
    if (!this.enabled) n = 0;
    if (n === this.heat) return;
    const ctx = n || this.fire ? this.initCtx() : null;
    if (!ctx || !this.noiseBuffer) return;
    this.heat = n;
    if (!this.fire) {
      const noise = ctx.createBufferSource(), low = ctx.createBiquadFilter(), box = ctx.createBiquadFilter(), hum = ctx.createOscillator(), soft = ctx.createGain(), amp = ctx.createGain();
      noise.buffer = this.noiseBuffer;
      noise.loop = true;
      low.type = 'lowpass';
      low.frequency.value = 520;
      box.type = 'peaking';
      box.frequency.value = 190;
      box.Q.value = 3;
      box.gain.value = 9;
      hum.type = 'triangle';
      hum.frequency.value = 100;
      soft.gain.value = 0.1;
      amp.gain.value = 0;
      noise.connect(low);
      low.connect(box);
      box.connect(amp);
      hum.connect(soft);
      soft.connect(amp);
      this.routeOut(ctx, amp, 0.05);
      noise.start();
      hum.start();
      this.fire = { noise, hum, amp };
    }
    this.fire.amp.gain.setTargetAtTime(n ? 0.02 + 0.006 * n : 0, ctx.currentTime, 0.25);
    if (!n) {
      this.fire.noise.stop(ctx.currentTime + 1.5);
      this.fire.hum.stop(ctx.currentTime + 1.5);
      this.fire = null;
    }
  }

  /** Metal that was hit: tones that do not fit together, each fading at its own speed. */
  private metal(ctx: AudioContext, at: number, base: number, vol: number, dur: number, tones = [1, 2.76, 5.4, 8.93]) {
    tones.forEach((k, i) => {
      const osc = ctx.createOscillator(), amp = ctx.createGain(), d = dur / (1 + i * 0.9);
      osc.frequency.value = base * k;
      amp.gain.setValueAtTime(0.0001, at);
      amp.gain.linearRampToValueAtTime(vol / (1 + i * 1.3), at + 0.002);
      amp.gain.exponentialRampToValueAtTime(0.0001, at + d);
      osc.connect(amp);
      this.routeOut(ctx, amp, 0.18);
      osc.start(at);
      osc.stop(at + d + 0.02);
    });
  }
  /** The oven door: a squeak of the hinge, the clack of the tray and the heavy door */
  public door(shut: boolean) {
    const ctx = this.enabled ? this.initCtx() : null;
    if (!ctx) return;
    const at = ctx.currentTime + 0.005, clap = shut ? at + 0.13 : at;
    this.grit(ctx, at + (shut ? 0 : 0.05), 0.11, 0.16, shut ? 2600 : 3300, 5, 0.1);
    this.metal(ctx, shut ? at + 0.03 : at + 0.12, 640, 0.05, 0.16, [1, 1.52, 2.31, 3.9]);
    this.playSubPunch(ctx, 135, 52, 0.12, 0.26, clap, 0.12);
    this.grit(ctx, clap, 0.06, 0.4, 750, 1.2, 0.15);
    this.metal(ctx, clap, 223, 0.06, 0.2, [1, 1.73, 2.9]);
  }
  /** The bell of a kitchen clock: a little hammer on a real bell, two of them a hair apart */
  public ding() {
    const ctx = this.enabled ? this.initCtx() : null;
    if (!ctx) return;
    const at = ctx.currentTime + 0.005;
    this.grit(ctx, at, 0.012, 0.25, 5200, 1, 0.1);
    this.metal(ctx, at, 1976, 0.1, 1.5);
    this.metal(ctx, at, 1984, 0.09, 1.3, [1, 2.76]);
  }
  public tick(soon: boolean) {
    const ctx = this.enabled ? this.initCtx() : null;
    if (ctx) this.grit(ctx, ctx.currentTime, 0.022, soon ? 0.9 : 0.55, soon ? 3600 : 2500, 7, 0.06);
  }
  /** Cream out of the bag: air and butter, in little pushes */
  public whip() {
    const ctx = this.enabled ? this.initCtx() : null;
    if (!ctx) return;
    const push = Float32Array.from({ length: 40 }, (_, i) => Math.abs(Math.sin(i * 0.42)) * Math.sin((Math.PI * i) / 39));
    this.grit(ctx, ctx.currentTime + 0.005, 0.4, 0.42, 1150, 1.6, 0.08, push);
    this.grit(ctx, ctx.currentTime + 0.005, 0.4, 0.3, 420, 2.2, 0.05, push);
  }
  /** Cha-ching */
  public cash() {
    const ctx = this.enabled ? this.initCtx() : null;
    if (!ctx) return;
    const at = ctx.currentTime + 0.005;
    this.grit(ctx, at, 0.04, 0.35, 2900, 1.5, 0.1);
    this.grit(ctx, at + 0.07, 0.05, 0.3, 1700, 1.5, 0.1);
    [0.13, 0.21].forEach((t, i) => this.metal(ctx, at + t, 2349 + i * 440, 0.09, 0.7));
    for (let i = 0; i < 4; i++) this.metal(ctx, at + 0.3 + i * 0.05 + Math.random() * 0.02, 3300 + Math.random() * 1500, 0.025, 0.14, [1, 1.6]);
  }
  /** Tea into a glass: the fuller it is, the higher it sings */
  public pour() {
    const ctx = this.enabled ? this.initCtx() : null;
    if (!ctx) return;
    const at = ctx.currentTime + 0.005;
    this.playNoiseBurst(ctx, { startTime: at, dur: 0.6, vol: 0.26, filterType: 'bandpass', startFreq: 700, endFreq: 2300, Q: 3, reverb: 0.08 });
    for (let i = 0; i < 9; i++) {
      const osc = ctx.createOscillator(), amp = ctx.createGain(), t = at + i * 0.06, f = 420 + i * 75 + Math.random() * 90;
      osc.frequency.setValueAtTime(f, t);
      osc.frequency.exponentialRampToValueAtTime(f * 1.5, t + 0.04);
      amp.gain.setValueAtTime(0.09, t);
      amp.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
      osc.connect(amp);
      this.routeOut(ctx, amp, 0.08);
      osc.start(t);
      osc.stop(t + 0.06);
    }
  }

  /** A throat: a buzz through two hollows that move. All voices, also the cat's, are made of it. */
  private throat(ctx: AudioContext, at: number, dur: number, vol: number, pitch: number[], one: number[], two: number[]) {
    const osc = ctx.createOscillator(), amp = ctx.createGain(), slide = (p: AudioParam, l: number[]) => l.forEach((v, i) => (i ? p.linearRampToValueAtTime(v, at + (dur * i) / (l.length - 1)) : p.setValueAtTime(v, at)));
    osc.type = 'sawtooth';
    slide(osc.frequency, pitch);
    [one, two].forEach((l, i) => {
      const f = ctx.createBiquadFilter(), g = ctx.createGain();
      f.type = 'bandpass';
      f.Q.value = 6;
      slide(f.frequency, l);
      g.gain.value = i ? 0.6 : 1;
      osc.connect(f);
      f.connect(g);
      g.connect(amp);
    });
    amp.gain.setValueAtTime(0.0001, at);
    amp.gain.linearRampToValueAtTime(vol, at + dur * 0.25);
    amp.gain.setValueAtTime(vol, at + dur * 0.6);
    amp.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    this.routeOut(ctx, amp, 0.12);
    osc.start(at);
    osc.stop(at + dur + 0.02);
  }
  /** Somebody small says something nobody understands, high and quick. `mood`: 1 glad (and giggles), 0 asking, -1 cross (and blows a raspberry). */
  public voice(pitch: number, mood: number, wait = 0) {
    const ctx = this.enabled ? this.initCtx() : null;
    if (!ctx) return;
    const VOWELS = [[750, 1250], [450, 1900], [330, 2300], [500, 900], [360, 800]], n = mood < 0 ? 4 : 3 + Math.floor(Math.random() * 3), size = 1.18 + pitch / 1500, tone = 190 + pitch * 0.85;
    let at = ctx.currentTime + wait + 0.01;
    for (let i = 0; i < n; i++) {
      const [a, b] = VOWELS[Math.floor(Math.random() * 5)], [c, d] = VOWELS[Math.floor(Math.random() * 5)], k = i / (n - 1), p = tone * (mood > 0 ? 1 + k * 0.3 + (i % 2) * 0.22 : mood < 0 ? 1.2 - k * 0.45 : 1 + (k > 0.9 ? 0.5 : (i % 2) * 0.16)), dur = 0.085 + Math.random() * 0.05 + (k > 0.9 ? 0.06 : 0), lips = i % 2 || Math.random() < 0.5 ? 260 : a * size;
      this.throat(ctx, at, dur, pitch < 150 ? 0.27 : 0.21, [p * 0.86, p * 1.06, p * (mood < 0 ? 0.8 : k > 0.9 && !mood ? 1.35 : 0.97)], [lips, a * size, c * size], [lips * 3, b * size, d * size]);
      at += dur * 0.95;
    }
    if (mood > 0 && Math.random() < 0.6) for (let i = 0; i < 5; i++, at += 0.075) this.throat(ctx, at + 0.04, 0.055, 0.16, [tone * (1.75 - i * 0.1), tone * (1.5 - i * 0.1)], [420 * size, 380 * size], [2200 * size, 2100 * size]);
    if (mood < 0) {
      // Pfffrrt
      const osc = ctx.createOscillator(), beat = ctx.createOscillator(), low = ctx.createBiquadFilter(), amp = ctx.createGain(), flap = ctx.createGain(), end = at + 0.42;
      osc.type = beat.type = 'sawtooth';
      osc.frequency.setValueAtTime(150, at);
      osc.frequency.linearRampToValueAtTime(75, end);
      beat.frequency.value = 27;
      low.frequency.value = 900;
      flap.gain.value = 0.09;
      amp.gain.setValueAtTime(0.0001, at);
      amp.gain.linearRampToValueAtTime(0.11, at + 0.04);
      amp.gain.linearRampToValueAtTime(0.0001, end);
      beat.connect(flap);
      flap.connect(amp.gain);
      osc.connect(low);
      low.connect(amp);
      this.routeOut(ctx, amp, 0.05);
      for (const o of [osc, beat]) {
        o.start(at);
        o.stop(end);
      }
    }
  }
  public meow() {
    const ctx = this.enabled ? this.initCtx() : null;
    if (!ctx) return;
    const p = 520 + Math.random() * 160;
    this.throat(ctx, ctx.currentTime + 0.005, 0.5, 0.24, [p * 0.8, p * 1.25, p * 1.15, p * 0.72], [500, 1100, 1000, 480], [2300, 2000, 1600, 1000]);
  }

  /** A tone that slides: springs, slide whistles, the power going off. `wob`: how much it shakes. */
  public swoop(from: number, to: number, dur: number, vol = 0.16, wob = 0, wait = 0, type: OscillatorType = 'triangle') {
    const ctx = this.enabled ? this.initCtx() : null;
    if (!ctx) return;
    const at = ctx.currentTime + 0.005 + wait, osc = ctx.createOscillator(), amp = ctx.createGain();
    osc.type = type;
    for (let i = 0; i <= 24; i++) {
      const k = i / 24;
      osc.frequency.linearRampToValueAtTime(from * (to / from) ** k * (1 + wob * Math.sin(k * 40) * (1 - k)), at + dur * k);
    }
    amp.gain.setValueAtTime(vol, at);
    amp.gain.setValueAtTime(vol, at + dur * 0.5);
    amp.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    this.routeOut(ctx, amp, 0.12);
    osc.connect(amp);
    osc.start(at);
    osc.stop(at + dur);
  }
  /** A slap out of a cartoon, or something soft and wet */
  public slap(wait = 0, wet = false) {
    const ctx = this.enabled ? this.initCtx() : null;
    if (!ctx) return;
    const at = ctx.currentTime + 0.005 + wait;
    this.grit(ctx, at, wet ? 0.16 : 0.05, wet ? 0.3 : 0.4, wet ? 600 : 1500, 0.9, 0.1);
    this.playSubPunch(ctx, wet ? 240 : 190, 60, 0.12, 0.26, at, 0.05);
  }

  /** A held voice: the mijwiz, the double reed pipe of the dabke, or with `bow` a few violins that begin to tremble */
  private reed(ctx: AudioContext, freq: number, above: number, dur: number, vol: number, at: number, bow = false) {
    const amp = ctx.createGain(), body = ctx.createBiquadFilter(), rise = bow ? Math.min(0.07, dur / 3) : 0.012, end = at + dur;
    body.type = bow ? 'lowpass' : 'bandpass';
    body.frequency.value = bow ? 2600 : 1500;
    body.Q.value = 0.6;
    amp.gain.setValueAtTime(0.0001, at);
    amp.gain.linearRampToValueAtTime(vol, at + rise);
    amp.gain.setValueAtTime(vol * 0.8, at + dur * 0.8);
    amp.gain.linearRampToValueAtTime(0.0001, end);
    const shake = bow && dur > 0.5 ? ctx.createOscillator() : null, deep = ctx.createGain();
    if (shake) {
      shake.frequency.value = 5.6;
      deep.gain.setValueAtTime(0, at + 0.2);
      deep.gain.linearRampToValueAtTime(freq * 0.009, at + 0.5);
      shake.connect(deep);
      shake.start(at);
      shake.stop(end + 0.02);
    }
    for (const k of [0.996, 1.005]) {
      const osc = ctx.createOscillator();
      osc.type = bow ? 'sawtooth' : 'square';
      osc.frequency.setValueAtTime(above * k, at);
      if (bow) osc.frequency.linearRampToValueAtTime(freq * k, at + 0.05);
      else osc.frequency.setValueAtTime(freq * k, at + 0.035);
      if (shake) deep.connect(osc.frequency);
      osc.connect(body);
      osc.start(at);
      osc.stop(end + 0.02);
    }
    body.connect(amp);
    this.routeOut(ctx, amp, bow ? 0.35 : 0.16, bow ? -0.1 : 0.1);
  }

  /**
   * The band of the cake shop. By turns it plays a long song with violins and oud (an intro, two verses, a chorus and a bridge, written
   * for this game) and a fast dabke with mijwiz, buzuq and brass, put together from other phrases every time. Both build up and change
   * key, maqam, speed and voices, so it takes many minutes until anything sounds familiar.
   */
  public cafe(n: number) {
    window.clearInterval(this.band);
    this.band = 0;
    if (n < 0) return;
    // Steps of the scale in half tones; the .5 are the quarter tones that no piano has. Nahawand, Bayati, Hijaz, Rast, Kurd
    const MAQAM = [[0, 2, 3, 5, 7, 8, 11], [0, 1.5, 3, 5, 7, 8, 10], [0, 1, 4, 5, 7, 8, 10], [0, 2, 3.5, 5, 7, 9, 10.5], [0, 1, 3, 5, 7, 8, 10]];
    // The long song, eight steps to a bar: numbers are steps of the scale, - holds. In front of it the chord of every bar
    const SONG: Record<string, [string, string]> = {
      i: ['0350', ''],
      w: ['03405340', '0-2-4--35-4-3-2-1-3-6--54-------5-4-5--77-6-5-4-3-2-1-3-2-1-0---'],
      x: ['03405340', '4-4-5-4-3--23-5-4-3-4-6-7-----4-7-8-9--87--65-7-6-5-6-8-7-------'],
      Y: ['03405340', '9--8-7--8--7-5--7--6-4--5-4-3-4-9--8-7-87--65-3-4-6-8-6-7---0---'],
      z: ['50345344', '2--.2-1-5-4-----3---4-3-2-1-----5---6-7-8-7-5-4-6-6-5-6-8-7-6-8-'],
    };
    // Dabke, sixteen steps to a bar. D dum, T tak, t a light finger
    const IQA = ['D.TtttD.D.ttT.tt', 'D.T.ttT.D.ttT.tt', 'D..TD.T.D..TD.Tt', 'D..D..T.D.tD..Tt'], BASS = ['0..0..0.0..0..4.', '..0...0...0...4.', '0.00..0.4.0...0.'];
    // Phrases of one bar, a is one below the root. A beginning, an end that asks and one that comes home
    const START = ['4.445.4.3.334.3.', '0.2.4.4-5.4.3.2.', '7-7.6.5.6-6.5.4.', '4..4..4.5.4.3.4.', '2.3.4-4.4.5.4-..', '0.0.4.4.3.3.2-2.', '4.3.4.5.4-..4.5.', '7.7.7-6.5.6.7-..'];
    const ASK = ['3.332.3.4---..4.', '3.4.3.2.1-1.2...', '5.4.3.2.4---....', '3..3..2.1---..1.', '6.5.4.5.4---4.4.'], HOME = ['3.2.1.2.0---....', '2.3.2.1.0-0.0...', '3..2..1.0---..0.', '4.3.2.1.0.0.0-..', '1.2.1.a.0---..0.'];
    const any = <T>(l: ArrayLike<T>) => l[Math.floor(Math.random() * l.length)];
    // d drums, small letters one voice, capitals everybody, / a break that winds up
    let song = 0, slow = true, form = '', at = 0, slot = 0, bar = 0, part = 0, beat = 0.12, root = 50, scale = MAQAM[0], drums = '', bass = '', tunes: Record<string, string[]> = {};
    const hz = (deg: number, up = 0) => 440 * 2 ** ((root + up + scale[((deg % 7) + 7) % 7] + 12 * Math.floor(deg / 7) - 69) / 12);
    const compose = () => {
      const free = [...START], turn = song >> 1, tune = () => {
        const a = free.splice(Math.floor(Math.random() * free.length), 1)[0];
        return [a, any(ASK), a, any(HOME)];
      };
      slow = song % 2 === 0;
      root = 48 + ((song * 5 + n * 2) % 6);
      if (slow) {
        form = ['iwxYzwxYY', 'izwxYzxYY', 'iwwYxzxYY'][(turn + n) % 3];
        scale = MAQAM[0];
        drums = 'D.T.t.T.D.t.T.tt';
        beat = 15 / (106 + ((turn + n) % 3) * 5);
        // Every step is held into the next one
        tunes = Object.fromEntries(Object.entries(SONG).map(([k, [, s]]) => [k, (s.replace(/./g, (c) => c + (c === '.' ? c : '-')).match(/.{16}/g) || []) as string[]]));
      } else {
        form = 'daAbB/AcC/BA';
        scale = MAQAM[1 + ((turn + n) % 4)];
        drums = IQA[(turn + n) % 4];
        bass = BASS[turn % 3];
        beat = 15 / ([124, 130, 134, 122, 128, 120, 136, 126][n % 8] + (turn % 3) * 3);
        tunes = { a: tune(), b: tune(), c: tune() };
      }
      song++;
    };
    compose();
    this.band = window.setInterval(() => {
      const ctx = this.enabled && !document.hidden ? this.initCtx() : null;
      if (!ctx || ctx.state !== 'running') return void (at = 0);
      if (at < ctx.currentTime) at = ctx.currentTime + 0.08;
      for (; at < ctx.currentTime + 0.35; at += beat) {
        const kind = form[part], all = kind !== '/' && kind < 'a', bars = slow && kind !== 'i' ? 8 : 4, wind = kind === '/' && bar > 1, hit = drums[slot], roll = bar === bars - 1 && slot > 11;
        // Feet, claps and the little cymbals of the tambourine
        if (slot % 4 === 0 && !wind && (!slow || all)) this.playSubPunch(ctx, 140, 46, 0.15, slow ? 0.17 : 0.24, at, 0.03);
        if (slot % 8 === 4 && (slow ? all : kind !== 'a')) for (const k of [0, 0.011, 0.022]) this.grit(ctx, at + k, 0.06, 0.12, 1300, 1.2, 0.15);
        if (slot % 4 === 2 && kind !== 'i') this.grit(ctx, at, 0.05, all ? 0.07 : 0.045, 7600, 1.5, 0.05);
        // Darbuka; before something new comes it rolls faster and louder
        if (wind || roll) this.grit(ctx, at, 0.035, wind ? 0.05 + (bar * 16 + slot - 32) * 0.004 : 0.13, 2300, 3, 0.1);
        else if (kind === 'i') this.grit(ctx, at, 0.03, 0.02 + (slot % 4 ? 0 : 0.03), 2600, 3, 0.1);
        else if (hit === 'D') this.playSubPunch(ctx, 190, 85, 0.13, 0.14, at, 0.08);
        else if (hit !== '.') this.grit(ctx, at, 0.04, hit === 'T' ? 0.2 : 0.07, hit === 'T' ? 1900 : 2600, 3, 0.1);
        if (slow) {
          // Violins hold the chord, the oud walks through it, the bass answers the drum
          const c = +SONG[kind][0][bar], low = c > 3 ? c - 7 : c;
          if (!slot) for (const d of [c, c + 2, c + 4]) this.reed(ctx, hz(d % 7), hz(d % 7), beat * 16, all ? 0.022 : 0.016, at, true);
          if (slot % 2 === 0) this.playPluckVoice(ctx, hz(c + [0, 2, 4, 7, 4, 2, 4, 2][slot / 2]), beat * 4, kind === 'i' ? 0.09 : 0.045, at, 0.25, 0.2);
          if (kind !== 'i' && '0 6 8 12'.split(' ').includes(String(slot))) this.playPluckVoice(ctx, hz(slot === 12 ? low + 4 : low), beat * 3, 0.15, at, 0, 0.02);
        } else if (bass[slot] !== '.' && kind !== 'd' && !wind) this.playPluckVoice(ctx, hz(+bass[slot] + (bar === 1 ? 3 : 0)), beat * 2.2, 0.17, at, 0, 0.02);
        // The joy cry of a wedding just before everybody comes in
        if (slot === 4 && (slow ? bar === 7 && form[part + 1] === 'Y' : wind && bar === 3)) this.swoop(880, 1180, beat * 11, 0.05, 0.1, at - ctx.currentTime);
        const line = tunes[slow ? kind : kind.toLowerCase()]?.[bar], c = line?.[slot];
        if (line && c && c !== '.' && c !== '-') {
          let hold = 1;
          while (line[slot + hold] === '-') hold++;
          const d = c === 'a' ? -1 : +c, f = hz(d, 12), long = beat * hold * (hold > 1 ? 1 : 1.5), who = slow ? 3 + ((part + (kind === 'z' ? bar >> 1 : 0)) % 2) : (song + part) % 3;
          if (!slow && (all || who === 0)) this.reed(ctx, f, hz(d + 1, 12), long, 0.075, at);
          // The violins sing and slide into every tone
          if (slow && (all || who === 3)) this.reed(ctx, f, hz(hold > 5 ? d + 1 : d, 12) * (hold > 5 ? 1 : 0.97), long * 1.04, 0.07, at, true);
          // Buzuq and oud: struck twice, long tones tremble
          if (all || who === 1 || who === 4) for (let k = 0; k < Math.max(2, hold * (slow ? 1 : 2)); k++) this.playPluckVoice(ctx, f * (all ? 2 : 1), beat * (slow ? 2 : 1), (all ? 0.05 : 0.11) * (k ? 0.6 : 1), at + k * beat * (slow ? 1 : 0.5), -0.2, 0.12);
          if (who === 2) this.playBrassVoice(ctx, f, long, 0.09, at, 0.2, 0.12);
        }
        // Everybody shouts the first beat with brass
        if (all && !slow && slot === 0 && bar % 2 === 0) for (const d of [0, 4, 7]) this.playBrassVoice(ctx, hz(d), beat * 2, 0.05, at, -0.2, 0.2);
        if (++slot < 16) continue;
        slot = 0;
        if (++bar < bars) continue;
        bar = 0;
        if (++part < form.length) continue;
        part = 0;
        compose();
      }
    }, 90);
  }

  /** Modern tactile UI/gameplay chime (replaces raw 8-bit square beeps!) */
  public playBeep(freq = 600, duration = 0.06, type: OscillatorType = 'triangle') {
    if (!this.enabled) return;
    try {
      const ctx = this.initCtx();
      if (!ctx) return;
      const now = ctx.currentTime;
      const pan = (Math.random() - 0.5) * 0.16;

      if (type === 'sawtooth') {
        // Warm muted wood-brass warning instead of harsh buzz
        this.playBrassVoice(ctx, Math.min(340, freq), Math.max(0.08, duration), 0.16, now, pan, 0.12);
      } else if (type === 'sine') {
        // Pure crystalline glass chime
        this.playPianoVoice(ctx, freq, Math.max(0.09, duration * 1.4), 0.17, now, pan, 0.26);
      } else {
        // Tactile warm marimba / crystal pop
        this.playMarimbaVoice(ctx, freq, Math.max(0.065, duration * 1.35), 0.18, now, pan, 0.16);
      }
    } catch {}
  }

  /** Crisp wooden/glass tactile step or piece slide */
  public playMove() {
    if (!this.enabled) return;
    try {
      const ctx = this.initCtx();
      if (!ctx) return;
      const now = ctx.currentTime;
      this.playMarimbaVoice(ctx, 510 + Math.random() * 45, 0.055, 0.14, now, (Math.random() - 0.5) * 0.2, 0.1);
      this.playNoiseBurst(ctx, {
        startTime: now,
        dur: 0.025,
        vol: 0.06,
        filterType: 'bandpass',
        startFreq: 2200,
        endFreq: 1400,
        Q: 2.2,
        reverb: 0.06,
      });
    } catch {}
  }

  /** Realistic linen playing-card flick / tile lift */
  public playCardFlip() {
    if (!this.enabled) return;
    try {
      const ctx = this.initCtx();
      if (!ctx) return;
      const now = ctx.currentTime;
      this.playNoiseBurst(ctx, {
        startTime: now,
        dur: 0.062,
        vol: 0.22,
        filterType: 'bandpass',
        startFreq: 1600,
        endFreq: 4200,
        Q: 1.5,
        reverb: 0.12,
        pan: (Math.random() - 0.5) * 0.25,
      });
      this.playMarimbaVoice(ctx, 640, 0.04, 0.08, now + 0.01, 0, 0.08);
    } catch {}
  }

  /** Warm felt-table card placement / stone thud */
  public playCardPlace() {
    if (!this.enabled) return;
    try {
      const ctx = this.initCtx();
      if (!ctx) return;
      const now = ctx.currentTime;
      this.playSubPunch(ctx, 165, 62, 0.085, 0.26, now, 0.12);
      this.playNoiseBurst(ctx, {
        startTime: now,
        dur: 0.045,
        vol: 0.14,
        filterType: 'lowpass',
        startFreq: 1100,
        endFreq: 320,
        reverb: 0.1,
      });
    } catch {}
  }

  /** Silky crystalline rising rotation shimmer */
  public playRotate() {
    if (!this.enabled) return;
    try {
      const ctx = this.initCtx();
      if (!ctx) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(420, now);
      osc.frequency.exponentialRampToValueAtTime(760, now + 0.075);

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.001, now);
      env.gain.linearRampToValueAtTime(0.15, now + 0.008);
      env.gain.exponentialRampToValueAtTime(0.001, now + 0.085);

      osc.connect(env);
      this.routeOut(ctx, env, 0.22, 0.12);
      osc.start(now);
      osc.stop(now + 0.09);
    } catch {}
  }

  /** Weighted tactile drop impact */
  public playDrop() {
    if (!this.enabled) return;
    try {
      const ctx = this.initCtx();
      if (!ctx) return;
      const now = ctx.currentTime;
      this.playSubPunch(ctx, 190, 50, 0.11, 0.30, now, 0.16);
      this.playMarimbaVoice(ctx, 220, 0.07, 0.12, now, 0, 0.1);
    } catch {}
  }

  /** Lush ascending stereo crystal-harp line clear chord */
  public playLineClear() {
    this.playScore([
      { f: 523.25, t: 0.0, d: 0.26, v: 0.22, voice: 'pluck', pan: -0.4 },
      { f: 659.25, t: 0.05, d: 0.28, v: 0.22, voice: 'pluck', pan: -0.15 },
      { f: 783.99, t: 0.10, d: 0.30, v: 0.23, voice: 'piano', pan: 0.15 },
      { f: 1046.5, t: 0.15, d: 0.42, v: 0.24, voice: 'bell', pan: 0.4 },
    ]);
  }

  /** Modern kinetic cannon / plasma launch (punchy crack + sub recoil + whistle) */
  public playShoot() {
    if (!this.enabled) return;
    try {
      const ctx = this.initCtx();
      if (!ctx) return;
      const now = ctx.currentTime;

      // Punchy muzzle transient
      this.playSubPunch(ctx, 260, 58, 0.11, 0.26, now, 0.18);
      this.playNoiseBurst(ctx, {
        startTime: now,
        dur: 0.09,
        vol: 0.22,
        filterType: 'bandpass',
        startFreq: 2400,
        endFreq: 480,
        Q: 1.4,
        reverb: 0.2,
      });

      // Subtle aerodynamic shell whistle
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(920, now + 0.01);
      osc.frequency.exponentialRampToValueAtTime(340, now + 0.14);
      const env = ctx.createGain();
      env.gain.setValueAtTime(0.06, now + 0.01);
      env.gain.exponentialRampToValueAtTime(0.0008, now + 0.14);
      osc.connect(env);
      this.routeOut(ctx, env, 0.22, 0);
      osc.start(now + 0.01);
      osc.stop(now + 0.15);
    } catch {}
  }

  /** Realistic 3D Ocean Water Geyser Splash (for Battleship misses & water impacts!) */
  public playSplash() {
    if (!this.enabled) return;
    try {
      const ctx = this.initCtx();
      if (!ctx) return;
      const now = ctx.currentTime;
      // Plunge thump
      this.playSubPunch(ctx, 130, 48, 0.12, 0.18, now, 0.18);
      // Upward-then-falling spray cascade
      this.playNoiseBurst(ctx, {
        startTime: now,
        dur: 0.28,
        vol: 0.26,
        filterType: 'bandpass',
        startFreq: 650,
        endFreq: 2100,
        Q: 0.9,
        reverb: 0.34,
      });
      this.playNoiseBurst(ctx, {
        startTime: now + 0.08,
        dur: 0.32,
        vol: 0.16,
        filterType: 'lowpass',
        startFreq: 1800,
        endFreq: 380,
        reverb: 0.35,
      });
      // Sparkling water droplets
      [620, 880, 1140].forEach((f, i) => {
        const t = now + 0.07 + i * 0.045;
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(f, t);
        osc.frequency.exponentialRampToValueAtTime(f * 1.5, t + 0.05);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.055, t);
        g.gain.exponentialRampToValueAtTime(0.0008, t + 0.055);
        osc.connect(g);
        this.routeOut(ctx, g, 0.3, (i - 1) * 0.3);
        osc.start(t);
        osc.stop(t + 0.06);
      });
    } catch {}
  }

  /** Cinematic 3-layer stereo explosion (sub shockwave + crackling debris + hall rumble) */
  public playExplosion() {
    if (!this.enabled) return;
    try {
      const ctx = this.initCtx();
      if (!ctx) return;
      const now = ctx.currentTime;

      // Layer 1: Deep Sub-Bass Shockwave
      this.playSubPunch(ctx, 125, 28, 0.44, 0.42, now, 0.32);

      // Layer 2: Mid-range fiery blast crackle
      this.playNoiseBurst(ctx, {
        startTime: now,
        dur: 0.32,
        vol: 0.34,
        filterType: 'bandpass',
        startFreq: 1500,
        endFreq: 160,
        Q: 0.8,
        reverb: 0.35,
      });

      // Layer 3: Low rolling thunder tail
      this.playNoiseBurst(ctx, {
        startTime: now + 0.02,
        dur: 0.55,
        vol: 0.30,
        filterType: 'lowpass',
        startFreq: 520,
        endFreq: 65,
        reverb: 0.48,
      });
    } catch {}
  }

  /** Uplifting modern harmonic confirmation chime */
  public playMatch() {
    this.playScore([
      { f: 523.25, t: 0.0, d: 0.18, v: 0.22, voice: 'marimba', pan: -0.18 },
      { f: 659.25, t: 0.065, d: 0.24, v: 0.22, voice: 'piano', pan: 0.18 },
      { f: 1046.5, t: 0.12, d: 0.30, v: 0.16, voice: 'bell', pan: 0.0 },
    ]);
  }

  /** Dramatic orchestral brass-string warning stinger (Chess check / alert) */
  public playCheck() {
    this.playScore([
      { f: 493.88, t: 0.0, d: 0.24, v: 0.22, voice: 'brass', pan: -0.25 },
      { f: 369.99, t: 0.11, d: 0.36, v: 0.24, voice: 'brass', pan: 0.25 },
      { f: 246.94, t: 0.11, d: 0.38, v: 0.18, voice: 'pad', pan: 0 },
    ]);
  }

  /** Crisp wooden/stone capture knock + resonant punch */
  public playCapture() {
    if (!this.enabled) return;
    try {
      const ctx = this.initCtx();
      if (!ctx) return;
      const now = ctx.currentTime;
      this.playSubPunch(ctx, 210, 68, 0.11, 0.28, now, 0.14);
      this.playMarimbaVoice(ctx, 370, 0.09, 0.20, now, -0.15, 0.14);
      this.playMarimbaVoice(ctx, 277, 0.12, 0.18, now + 0.045, 0.15, 0.18);
    } catch {}
  }

  /** Juicy bubbling marimba pop for Snake apple pickup */
  public playSnakeEat() {
    this.playScore([
      { f: 587.33, t: 0.0, d: 0.09, v: 0.22, voice: 'marimba', pan: -0.12 },
      { f: 880.0, t: 0.045, d: 0.15, v: 0.22, voice: 'piano', pan: 0.12 },
    ]);
  }

  /** Crisp metallic flag pin placement */
  public playFlag() {
    this.playScore([
      { f: 783.99, t: 0.0, d: 0.09, v: 0.18, voice: 'bell', pan: 0.1 },
      { f: 1174.66, t: 0.04, d: 0.13, v: 0.14, voice: 'bell', pan: -0.1 },
    ]);
  }

  private wept = 0;
  /** Losing: a slow, quiet melody in a minor key that sinks down and stays there. */
  public playGameOver() {
    if (Date.now() - this.wept < 5000) return;
    this.wept = Date.now();
    this.playScore([
      { f: 220, t: 0.1, d: 1.5, v: 0.1, voice: 'pad', pan: -0.2 },
      { f: 261.63, t: 0.1, d: 1.5, v: 0.08, voice: 'pad', pan: 0.2 },
      { f: 659.25, t: 0.1, d: 0.6, v: 0.17, voice: 'piano', pan: -0.1 },
      { f: 587.33, t: 0.6, d: 0.6, v: 0.16, voice: 'piano', pan: 0.1 },
      { f: 523.25, t: 1.1, d: 0.8, v: 0.16, voice: 'piano', pan: -0.1 },
      { f: 174.61, t: 1.6, d: 1.3, v: 0.1, voice: 'pad', pan: 0 },
      { f: 440, t: 1.75, d: 0.7, v: 0.15, voice: 'piano', pan: 0.1 },
      { f: 415.3, t: 2.3, d: 0.8, v: 0.14, voice: 'piano', pan: 0 },
      { f: 110, t: 2.95, d: 1.8, v: 0.13, voice: 'pad', pan: 0 },
      { f: 329.63, t: 2.95, d: 1.6, v: 0.13, voice: 'piano', pan: 0 },
    ]);
  }

  public playVictory(gameId?: string) {
    if (!this.enabled) return;
    if (gameId) {
      this.playGameFanfare(gameId);
      return;
    }
    this.playScore([
      { f: 261.63, t: 0.0, d: 0.75, v: 0.18, voice: 'pad', pan: -0.2 },
      { f: 523.25, t: 0.0, d: 0.22, v: 0.22, voice: 'piano', pan: -0.3 },
      { f: 659.25, t: 0.11, d: 0.24, v: 0.22, voice: 'piano', pan: -0.1 },
      { f: 783.99, t: 0.22, d: 0.28, v: 0.23, voice: 'piano', pan: 0.15 },
      { f: 1046.5, t: 0.34, d: 0.75, v: 0.26, voice: 'bell', pan: 0.3 },
      { f: 523.25, t: 0.34, d: 0.72, v: 0.22, voice: 'brass', pan: 0 },
    ]);
  }

  /** Bespoke Multi-Voiced Stereo Mini-Symphonies (Zero external files!) */
  public playGameFanfare(gameId: string) {
    if (!this.enabled) return;

    switch (gameId) {
      case 'battleship':
        // Epic Naval Admiral Brass & Timpani Triumph
        this.playExplosion();
        this.playScore([
          { f: 196.0, t: 0.05, d: 0.45, v: 0.24, voice: 'brass', pan: -0.35 },
          { f: 293.66, t: 0.05, d: 0.45, v: 0.22, voice: 'brass', pan: 0.35 },
          { f: 392.0, t: 0.18, d: 0.28, v: 0.24, voice: 'brass', pan: -0.2 },
          { f: 493.88, t: 0.34, d: 0.30, v: 0.24, voice: 'brass', pan: 0.2 },
          { f: 587.33, t: 0.50, d: 0.85, v: 0.28, voice: 'brass', pan: 0 },
          { f: 293.66, t: 0.50, d: 0.88, v: 0.22, voice: 'pad', pan: -0.3 },
          { f: 1174.66, t: 0.54, d: 0.80, v: 0.18, voice: 'bell', pan: 0.35 },
        ]);
        break;

      case 'chess':
        // Royal Coronation Symphony (French Horn + Strings + Bright Triad)
        this.playScore([
          { f: 146.83, t: 0.0, d: 0.95, v: 0.22, voice: 'pad', pan: -0.3 },
          { f: 293.66, t: 0.0, d: 0.35, v: 0.22, voice: 'brass', pan: -0.2 },
          { f: 440.0, t: 0.0, d: 0.35, v: 0.22, voice: 'piano', pan: 0.2 },
          { f: 392.0, t: 0.22, d: 0.28, v: 0.22, voice: 'brass', pan: -0.15 },
          { f: 587.33, t: 0.22, d: 0.30, v: 0.22, voice: 'piano', pan: 0.25 },
          { f: 440.0, t: 0.44, d: 0.85, v: 0.24, voice: 'brass', pan: -0.35 },
          { f: 554.37, t: 0.44, d: 0.85, v: 0.22, voice: 'brass', pan: 0.35 },
          { f: 659.25, t: 0.48, d: 0.85, v: 0.22, voice: 'piano', pan: 0 },
          { f: 880.0, t: 0.52, d: 0.95, v: 0.24, voice: 'bell', pan: 0.15 },
        ]);
        break;

      case 'oracle_runes':
        // Mystical Ancient Roman Temple Harp & Choir Resonance
        this.playScore([
          { f: 196.0, t: 0.0, d: 1.05, v: 0.20, voice: 'pad', pan: 0 },
          { f: 392.0, t: 0.0, d: 0.42, v: 0.22, voice: 'pluck', pan: -0.5 },
          { f: 493.88, t: 0.09, d: 0.44, v: 0.22, voice: 'pluck', pan: -0.25 },
          { f: 587.33, t: 0.18, d: 0.46, v: 0.23, voice: 'pluck', pan: 0.0 },
          { f: 783.99, t: 0.28, d: 0.58, v: 0.23, voice: 'piano', pan: 0.25 },
          { f: 987.77, t: 0.38, d: 0.72, v: 0.22, voice: 'bell', pan: 0.45 },
          { f: 1174.66, t: 0.48, d: 0.90, v: 0.20, voice: 'bell', pan: 0 },
        ]);
        break;

      case 'solitaire':
      case 'basra':
      case 'tarneeb':
      case 'trix':
      case 'mork':
        // Sparkling Concert Harp & Celesta Cascade
        this.playScore([
          { f: 523.25, t: 0.0, d: 0.35, v: 0.20, voice: 'pluck', pan: -0.5 },
          { f: 659.25, t: 0.06, d: 0.35, v: 0.20, voice: 'pluck', pan: -0.3 },
          { f: 783.99, t: 0.12, d: 0.38, v: 0.21, voice: 'pluck', pan: -0.1 },
          { f: 1046.5, t: 0.18, d: 0.45, v: 0.22, voice: 'piano', pan: 0.15 },
          { f: 1318.5, t: 0.25, d: 0.55, v: 0.22, voice: 'bell', pan: 0.35 },
          { f: 1567.98, t: 0.32, d: 0.75, v: 0.22, voice: 'bell', pan: 0.5 },
          { f: 523.25, t: 0.32, d: 0.78, v: 0.18, voice: 'pad', pan: 0 },
        ]);
        break;

      case 'hearts':
        // Warm Soaring Waltz Strings & Celesta
        this.playScore([
          { f: 220.0, t: 0.0, d: 0.95, v: 0.18, voice: 'pad', pan: -0.25 },
          { f: 440.0, t: 0.0, d: 0.40, v: 0.20, voice: 'piano', pan: -0.3 },
          { f: 554.37, t: 0.11, d: 0.42, v: 0.20, voice: 'piano', pan: 0 },
          { f: 659.25, t: 0.22, d: 0.46, v: 0.22, voice: 'piano', pan: 0.3 },
          { f: 880.0, t: 0.34, d: 0.78, v: 0.24, voice: 'bell', pan: -0.15 },
          { f: 1108.73, t: 0.38, d: 0.78, v: 0.18, voice: 'bell', pan: 0.25 },
          { f: 1318.5, t: 0.44, d: 0.85, v: 0.18, voice: 'bell', pan: 0 },
        ]);
        break;

      case 'game2048':
      case 'stack':
        // Euphoric Shimmering Major-9th Crystal Synth Bloom
        this.playScore([
          { f: 261.63, t: 0.0, d: 1.0, v: 0.20, voice: 'pad', pan: 0 },
          { f: 523.25, t: 0.0, d: 0.65, v: 0.20, voice: 'piano', pan: -0.45 },
          { f: 659.25, t: 0.07, d: 0.65, v: 0.20, voice: 'piano', pan: -0.2 },
          { f: 783.99, t: 0.14, d: 0.68, v: 0.21, voice: 'piano', pan: 0.05 },
          { f: 987.77, t: 0.21, d: 0.72, v: 0.20, voice: 'bell', pan: 0.28 },
          { f: 1174.66, t: 0.28, d: 0.85, v: 0.22, voice: 'bell', pan: 0.48 },
          { f: 1567.98, t: 0.36, d: 0.95, v: 0.19, voice: 'bell', pan: 0 },
        ]);
        break;

      case 'sudoku':
      case 'flow':
      case 'memory':
        // Lush Zen Pentatonic Kalimba & Glass Harmonica
        this.playScore([
          { f: 392.0, t: 0.0, d: 0.55, v: 0.20, voice: 'marimba', pan: -0.4 },
          { f: 440.0, t: 0.11, d: 0.55, v: 0.20, voice: 'marimba', pan: -0.2 },
          { f: 523.25, t: 0.22, d: 0.60, v: 0.21, voice: 'piano', pan: 0.0 },
          { f: 659.25, t: 0.33, d: 0.68, v: 0.22, voice: 'piano', pan: 0.25 },
          { f: 783.99, t: 0.44, d: 0.88, v: 0.22, voice: 'bell', pan: 0.45 },
          { f: 1046.5, t: 0.52, d: 0.90, v: 0.17, voice: 'bell', pan: 0 },
        ]);
        break;

      case 'breakout':
      case 'plane_shooter':
      case 'crowd_rush':
        // Heroic Stadium / Synthwave Orchestral Power Fanfare
        this.playExplosion();
        this.playScore([
          { f: 220.0, t: 0.0, d: 0.55, v: 0.22, voice: 'brass', pan: -0.4 },
          { f: 277.18, t: 0.0, d: 0.55, v: 0.18, voice: 'brass', pan: 0.4 },
          { f: 329.63, t: 0.08, d: 0.22, v: 0.22, voice: 'brass', pan: -0.2 },
          { f: 440.0, t: 0.18, d: 0.22, v: 0.22, voice: 'brass', pan: 0.2 },
          { f: 659.25, t: 0.28, d: 0.28, v: 0.24, voice: 'piano', pan: -0.15 },
          { f: 880.0, t: 0.40, d: 0.80, v: 0.26, voice: 'brass', pan: 0 },
          { f: 1318.5, t: 0.44, d: 0.80, v: 0.20, voice: 'bell', pan: 0.3 },
        ]);
        break;

      case 'uno':
      case 'connect4':
      case 'checkers':
      case 'xo':
      case 'minesweeper':
      case 'tetris':
      case 'snake':
      default:
        // Festive Joyful Marimba + Brass Fiesta Fanfare
        this.playScore([
          { f: 523.25, t: 0.0, d: 0.18, v: 0.22, voice: 'marimba', pan: -0.35 },
          { f: 659.25, t: 0.085, d: 0.18, v: 0.22, voice: 'marimba', pan: -0.1 },
          { f: 783.99, t: 0.17, d: 0.22, v: 0.23, voice: 'marimba', pan: 0.15 },
          { f: 659.25, t: 0.26, d: 0.16, v: 0.19, voice: 'marimba', pan: -0.1 },
          { f: 1046.5, t: 0.35, d: 0.72, v: 0.25, voice: 'brass', pan: 0 },
          { f: 1318.5, t: 0.38, d: 0.75, v: 0.20, voice: 'bell', pan: 0.35 },
          { f: 261.63, t: 0.35, d: 0.78, v: 0.20, voice: 'pad', pan: -0.3 },
        ]);
        break;
    }
  }
}

export const soundFx = new SoundSynthesizer();
