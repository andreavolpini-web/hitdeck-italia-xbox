// Web Audio synthesizer for game SFX and offline Demo Mode playback.
// Ensures the prototype feels responsive and fun even before connecting Spotify Premium.

export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.demoTimer = null;
    this.isDemoPlaying = false;
    this.muted = false;
  }

  ensureContext() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  playTone(freq, duration = 0.12, type = "triangle", gainVal = 0.14, delay = 0) {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(gainVal, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  sfxMove() {
    this.playTone(420, 0.055, "sine", 0.09);
  }

  sfxConfirm() {
    this.playTone(523.25, 0.09, "triangle", 0.14, 0);
    this.playTone(659.25, 0.12, "triangle", 0.14, 0.06);
  }

  sfxCorrect() {
    this.playTone(523.25, 0.14, "triangle", 0.16, 0);
    this.playTone(659.25, 0.14, "triangle", 0.16, 0.09);
    this.playTone(783.99, 0.22, "triangle", 0.18, 0.18);
    this.playTone(1046.5, 0.35, "sine", 0.15, 0.28);
  }

  sfxWrong() {
    this.playTone(230, 0.18, "sawtooth", 0.11, 0);
    this.playTone(175, 0.32, "sawtooth", 0.12, 0.14);
  }

  sfxSteal() {
    this.playTone(587.3, 0.09, "square", 0.09, 0);
    this.playTone(880.0, 0.16, "square", 0.1, 0.08);
  }

  sfxWin() {
    const notes = [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5];
    const times = [0, 0.11, 0.22, 0.34, 0.5, 0.62];
    notes.forEach((n, i) => this.playTone(n, 0.28, "triangle", 0.17, times[i]));
  }

  // Loops a cozy vinyl-style synth motif during Demo Mode so the player gets audio feedback without Spotify
  startDemoLoop(song) {
    this.stopDemoLoop();
    if (this.muted) return;
    const notes = song?.melody || [261.6, 329.6, 392.0, 329.6];
    this.isDemoPlaying = true;
    let step = 0;

    const tick = () => {
      if (!this.isDemoPlaying) return;
      const freq = notes[step % notes.length];
      this.playTone(freq, 0.34, "triangle", 0.085, 0);
      if (step % 2 === 0) {
        this.playTone(freq / 2, 0.38, "sine", 0.07, 0);
      }
      step++;
      this.demoTimer = setTimeout(tick, 410);
    };
    tick();
  }

  stopDemoLoop() {
    this.isDemoPlaying = false;
    if (this.demoTimer) {
      clearTimeout(this.demoTimer);
      this.demoTimer = null;
    }
  }
}
