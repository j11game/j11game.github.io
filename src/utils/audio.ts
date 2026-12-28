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

  public playVictory(gameId?: string) {
    if (!this.enabled) return;
    if (gameId) {
      this.playGameFanfare(gameId);
      return;
    }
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

  public playGameFanfare(gameId: string) {
    if (!this.enabled) return;
    const seq = (notes: [number, number, OscillatorType?, number?, number?][]) => {
      notes.forEach(([freq, delay, type = 'triangle', dur = 0.22, vol = 0.16]) => {
        setTimeout(() => this.playTone(freq, dur, type, vol), delay);
      });
    };

    switch (gameId) {
      case 'solitaire':
        // Sparkling cascading harpsichord run
        seq([
          [523, 0, 'triangle', 0.25, 0.15],
          [659, 65, 'triangle', 0.25, 0.15],
          [784, 130, 'triangle', 0.25, 0.15],
          [1046, 195, 'triangle', 0.32, 0.16],
          [1318, 260, 'sine', 0.38, 0.15],
          [1568, 330, 'sine', 0.52, 0.16],
          [1046, 330, 'triangle', 0.5, 0.1],
        ]);
        break;
      case 'hearts':
        // Warm soaring waltz bell chord
        seq([
          [440, 0, 'sine', 0.35, 0.14],
          [554, 110, 'sine', 0.35, 0.14],
          [659, 220, 'sine', 0.4, 0.15],
          [880, 340, 'triangle', 0.65, 0.16],
          [1108, 340, 'sine', 0.65, 0.11],
          [1318, 420, 'sine', 0.7, 0.12],
        ]);
        break;
      case 'chess':
        // Royal coronation brass chord progression
        seq([
          [293.66, 0, 'sawtooth', 0.28, 0.1],
          [440, 0, 'triangle', 0.28, 0.13],
          [392, 220, 'sawtooth', 0.24, 0.1],
          [587.33, 220, 'triangle', 0.26, 0.13],
          [440, 420, 'sawtooth', 0.6, 0.11],
          [554.37, 420, 'triangle', 0.6, 0.13],
          [659.25, 420, 'triangle', 0.6, 0.13],
          [880, 480, 'triangle', 0.65, 0.16],
        ]);
        break;
      case 'checkers':
        // Snappy marching brass double-jump fanfare
        seq([
          [392, 0, 'square', 0.11, 0.11],
          [523, 110, 'square', 0.11, 0.11],
          [659, 210, 'square', 0.11, 0.12],
          [784, 320, 'triangle', 0.18, 0.16],
          [659, 440, 'square', 0.1, 0.11],
          [1046, 540, 'triangle', 0.55, 0.17],
        ]);
        break;
      case 'connect4':
        // Cheerful bouncy disc-drop pop chime
        seq([
          [523, 0, 'sine', 0.12, 0.16],
          [587, 90, 'sine', 0.12, 0.16],
          [659, 180, 'sine', 0.14, 0.16],
          [784, 270, 'sine', 0.18, 0.17],
          [1046, 380, 'triangle', 0.5, 0.18],
          [1318, 430, 'sine', 0.45, 0.12],
        ]);
        break;
      case 'air_hockey':
        // Stadium goal horn + crowd shimmer
        this.playExplosion();
        seq([
          [220, 0, 'sawtooth', 0.48, 0.14],
          [277, 0, 'sawtooth', 0.48, 0.12],
          [330, 0, 'sawtooth', 0.48, 0.11],
          [523, 280, 'triangle', 0.25, 0.16],
          [659, 380, 'triangle', 0.25, 0.16],
          [880, 480, 'triangle', 0.55, 0.18],
        ]);
        break;
      case 'breakout':
        // Bass boom + sparkling electric synth run
        this.playExplosion();
        seq([
          [330, 60, 'square', 0.12, 0.12],
          [440, 120, 'square', 0.12, 0.12],
          [554, 180, 'square', 0.12, 0.13],
          [659, 240, 'triangle', 0.22, 0.16],
          [880, 310, 'triangle', 0.35, 0.16],
          [1318, 390, 'sine', 0.55, 0.15],
        ]);
        break;
      case 'stack':
        // Ascending crystal skyscraper scale
        [523, 587, 659, 784, 880, 1046, 1174, 1318].forEach((f, i) => {
          setTimeout(() => this.playTone(f, 0.28, 'sine', 0.14), i * 55);
        });
        break;
      case 'game2048':
        // Euphoric golden major-9th shimmering chime
        seq([
          [523, 0, 'triangle', 0.55, 0.14],
          [659, 70, 'sine', 0.55, 0.14],
          [784, 140, 'sine', 0.55, 0.14],
          [987, 210, 'sine', 0.6, 0.13],
          [1174, 280, 'triangle', 0.72, 0.15],
          [1568, 360, 'sine', 0.78, 0.13],
        ]);
        break;
      case 'sudoku':
        // Peaceful Zen pentatonic kalimba chimes
        seq([
          [392, 0, 'sine', 0.45, 0.14],
          [440, 130, 'sine', 0.45, 0.14],
          [523, 260, 'sine', 0.5, 0.14],
          [659, 390, 'sine', 0.55, 0.15],
          [784, 520, 'sine', 0.75, 0.15],
        ]);
        break;
      case 'flow':
        // Liquid glowing bubble synth arpeggio
        seq([
          [493, 0, 'sine', 0.2, 0.15],
          [659, 80, 'sine', 0.2, 0.15],
          [784, 160, 'sine', 0.22, 0.15],
          [987, 240, 'triangle', 0.35, 0.16],
          [1318, 330, 'sine', 0.55, 0.14],
        ]);
        break;
      case 'minesweeper':
        // Crisp triumphant relief sting
        seq([
          [440, 0, 'triangle', 0.1, 0.14],
          [440, 90, 'triangle', 0.1, 0.14],
          [587, 190, 'square', 0.16, 0.12],
          [740, 310, 'square', 0.16, 0.13],
          [880, 430, 'triangle', 0.55, 0.17],
        ]);
        break;
      case 'memory':
        // Playful twinkling music-box glockenspiel
        seq([
          [784, 0, 'sine', 0.24, 0.14],
          [659, 95, 'sine', 0.22, 0.13],
          [784, 190, 'sine', 0.24, 0.14],
          [1046, 290, 'sine', 0.36, 0.15],
          [1318, 390, 'sine', 0.55, 0.14],
        ]);
        break;
      case 'tetris':
        // Upbeat folk synth celebration run
        seq([
          [659, 0, 'square', 0.11, 0.1],
          [493, 100, 'square', 0.08, 0.1],
          [523, 175, 'square', 0.08, 0.1],
          [587, 250, 'square', 0.12, 0.11],
          [659, 360, 'square', 0.1, 0.11],
          [880, 460, 'triangle', 0.48, 0.16],
        ]);
        break;
      case 'plane_shooter':
        // Heroic fighter-jet power fanfare
        seq([
          [330, 0, 'sawtooth', 0.14, 0.1],
          [440, 120, 'sawtooth', 0.14, 0.11],
          [659, 240, 'sawtooth', 0.22, 0.12],
          [880, 360, 'triangle', 0.62, 0.17],
          [1318, 410, 'triangle', 0.58, 0.12],
        ]);
        break;
      case 'snake':
        // Funky chiptune arcade record jingle
        seq([
          [523, 0, 'square', 0.08, 0.11],
          [659, 75, 'square', 0.08, 0.11],
          [784, 150, 'square', 0.08, 0.11],
          [659, 225, 'square', 0.08, 0.11],
          [1046, 310, 'square', 0.36, 0.14],
          [1318, 420, 'triangle', 0.4, 0.14],
        ]);
        break;
      case 'xo':
        // Crisp playful 3-in-a-row chime pop
        seq([
          [587, 0, 'triangle', 0.14, 0.16],
          [740, 95, 'triangle', 0.14, 0.16],
          [880, 190, 'triangle', 0.18, 0.17],
          [1175, 290, 'sine', 0.5, 0.18],
          [880, 320, 'triangle', 0.45, 0.11],
        ]);
        break;
      case 'uno':
        // Festive lively brass-like fiesta run
        seq([
          [523, 0, 'sawtooth', 0.11, 0.1],
          [659, 80, 'triangle', 0.12, 0.16],
          [784, 160, 'triangle', 0.12, 0.16],
          [659, 240, 'triangle', 0.1, 0.14],
          [1046, 330, 'triangle', 0.45, 0.18],
          [1318, 360, 'sine', 0.48, 0.14],
        ]);
        break;
      case 'crowd_rush':
        // Victorious squad rush boss takedown fanfare
        this.playExplosion();
        seq([
          [392, 0, 'sawtooth', 0.12, 0.1],
          [523, 85, 'triangle', 0.14, 0.16],
          [659, 170, 'triangle', 0.14, 0.16],
          [784, 255, 'sawtooth', 0.18, 0.11],
          [1046, 345, 'triangle', 0.55, 0.18],
          [1568, 410, 'sine', 0.5, 0.13],
        ]);
        break;
      case 'oracle_runes':
        // Ancient temple discovery harp & brass fanfare
        seq([
          [392, 0, 'triangle', 0.25, 0.14],
          [493.88, 95, 'triangle', 0.25, 0.14],
          [587.33, 190, 'triangle', 0.28, 0.15],
          [783.99, 290, 'sine', 0.45, 0.16],
          [987.77, 390, 'triangle', 0.55, 0.16],
          [1174.66, 480, 'sine', 0.65, 0.15],
        ]);
        break;
      default:
        this.playVictory();
    }
  }
}

export const soundFx = new SoundSynthesizer();
