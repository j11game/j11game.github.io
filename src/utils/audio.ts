/**
 * 8-Bit Retro Sound Synthesizer using Web Audio API
 * Generates classic arcade audio waveforms (square, triangle, sawtooth, white noise)
 * Zero external audio files, 100% offline, ultra-low latency
 */

class SoundSynthesizer {
  private ctx: AudioContext | null = null;
  public enabled: boolean = true;

  constructor() {
    // Lazily init AudioContext on first user interaction
    const saved = localStorage.getItem('retro_arcade_sound_enabled');
    if (saved !== null) {
      this.enabled = saved === 'true';
    }
  }

  private initCtx() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
  }

  public toggleSound(): boolean {
    this.enabled = !this.enabled;
    localStorage.setItem('retro_arcade_sound_enabled', String(this.enabled));
    if (this.enabled) {
      this.playBeep(440, 0.08, 'square');
    }
    return this.enabled;
  }

  private playTone(freq: number, duration: number, type: OscillatorType = 'square', gainLevel: number = 0.15) {
    if (!this.enabled) return;
    try {
      this.initCtx();
      if (!this.ctx) return;

      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = type;
      osc.frequency.setValueAtTime(freq, this.ctx.currentTime);

      gain.gain.setValueAtTime(gainLevel, this.ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + duration);

      osc.connect(gain);
      gain.connect(this.ctx.destination);

      osc.start();
      osc.stop(this.ctx.currentTime + duration);
    } catch {
      // Audio context might be restricted before user gesture
    }
  }

  public playBeep(freq = 600, duration = 0.05, type: OscillatorType = 'square') {
    this.playTone(freq, duration, type, 0.12);
  }

  public playMove() {
    this.playTone(520, 0.04, 'square', 0.1);
  }

  public playCardFlip() {
    this.playTone(380, 0.05, 'triangle', 0.15);
  }

  public playCardPlace() {
    this.playTone(260, 0.08, 'triangle', 0.18);
  }

  public playRotate() {
    if (!this.enabled) return;
    try {
      this.initCtx();
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(350, this.ctx.currentTime);
      osc.frequency.linearRampToValueAtTime(600, this.ctx.currentTime + 0.06);

      gain.gain.setValueAtTime(0.12, this.ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.06);

      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start();
      osc.stop(this.ctx.currentTime + 0.06);
    } catch {}
  }

  public playDrop() {
    if (!this.enabled) return;
    try {
      this.initCtx();
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(220, this.ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(80, this.ctx.currentTime + 0.08);

      gain.gain.setValueAtTime(0.2, this.ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.08);

      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start();
      osc.stop(this.ctx.currentTime + 0.08);
    } catch {}
  }

  public playLineClear() {
    if (!this.enabled) return;
    const notes = [440, 554, 659, 880];
    notes.forEach((freq, idx) => {
      setTimeout(() => {
        this.playTone(freq, 0.09, 'square', 0.15);
      }, idx * 60);
    });
  }

  public playShoot() {
    if (!this.enabled) return;
    try {
      this.initCtx();
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(880, this.ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(160, this.ctx.currentTime + 0.1);

      gain.gain.setValueAtTime(0.15, this.ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.1);

      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start();
      osc.stop(this.ctx.currentTime + 0.1);
    } catch {}
  }

  public playExplosion() {
    if (!this.enabled) return;
    try {
      this.initCtx();
      if (!this.ctx) return;
      // White noise buffer for retro explosion
      const bufferSize = this.ctx.sampleRate * 0.25;
      const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
      const output = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        output[i] = Math.random() * 2 - 1;
      }
      const whiteNoise = this.ctx.createBufferSource();
      whiteNoise.buffer = buffer;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(800, this.ctx.currentTime);
      filter.frequency.linearRampToValueAtTime(50, this.ctx.currentTime + 0.25);

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.25, this.ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + 0.25);

      whiteNoise.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);

      whiteNoise.start();
      whiteNoise.stop(this.ctx.currentTime + 0.25);
    } catch {}
  }

  public playMatch() {
    this.playTone(523.25, 0.08, 'triangle', 0.15); // C5
    setTimeout(() => {
      this.playTone(659.25, 0.12, 'triangle', 0.15); // E5
    }, 70);
  }

  public playCheck() {
    this.playTone(493.88, 0.1, 'sawtooth', 0.18); // B4
    setTimeout(() => {
      this.playTone(369.99, 0.15, 'sawtooth', 0.18); // F#4
    }, 100);
  }

  public playCapture() {
    this.playTone(330, 0.06, 'square', 0.15);
    setTimeout(() => {
      this.playTone(220, 0.08, 'sawtooth', 0.2);
    }, 50);
  }

  public playSnakeEat() {
    this.playTone(600, 0.04, 'square', 0.12);
    setTimeout(() => {
      this.playTone(850, 0.06, 'square', 0.15);
    }, 40);
  }

  public playFlag() {
    this.playTone(750, 0.06, 'triangle', 0.12);
  }

  public playGameOver() {
    if (!this.enabled) return;
    const notes = [440, 415, 392, 349, 293];
    notes.forEach((freq, idx) => {
      setTimeout(() => {
        this.playTone(freq, 0.15, 'sawtooth', 0.18);
      }, idx * 120);
    });
  }

  public playVictory() {
    if (!this.enabled) return;
    const fanfare = [
      { f: 523, d: 0.1 },
      { f: 659, d: 0.1 },
      { f: 784, d: 0.1 },
      { f: 1046, d: 0.3 },
    ];
    let time = 0;
    fanfare.forEach((note) => {
      setTimeout(() => {
        this.playTone(note.f, note.d, 'square', 0.18);
      }, time * 1000);
      time += note.d + 0.04;
    });
  }
}

export const soundFx = new SoundSynthesizer();
