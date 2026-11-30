// Emberwood — sound: every effect and the night music are synthesized live
// with WebAudio oscillators. No audio files, no network, nothing to download.
export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.musicNodes = null;
    this.muted = false;
    this.musicOn = false;
  }

  ensure() {
    if (!this.ctx) {
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        this.ctx = new AC();
      } catch {
        this.ctx = null;
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') void this.ctx.resume();
    return this.ctx;
  }

  setMuted(muted) {
    this.muted = muted;
    if (muted) this.stopMusic();
  }

  tone(freq, dur, type, gainValue, slideTo) {
    if (this.muted) return;
    const ctx = this.ensure();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + dur);
    gain.gain.setValueAtTime(gainValue || 0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + dur);
  }

  playPickup() {
    this.tone(660, 0.12, 'triangle', 0.09, 990);
  }

  playChop() {
    this.tone(180, 0.09, 'square', 0.07, 90);
    this.tone(90, 0.12, 'sine', 0.1, 55);
  }

  playCraft() {
    this.tone(523, 0.14, 'triangle', 0.09);
    setTimeout(() => this.tone(784, 0.2, 'triangle', 0.09), 120);
  }

  playHurt() {
    this.tone(220, 0.25, 'sawtooth', 0.1, 110);
  }

  playEat() {
    this.tone(440, 0.1, 'sine', 0.08, 620);
  }

  playWolfHowl() {
    if (this.muted) return;
    const ctx = this.ensure();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    const t = ctx.currentTime;
    osc.frequency.setValueAtTime(620, t);
    osc.frequency.linearRampToValueAtTime(880, t + 0.7);
    osc.frequency.linearRampToValueAtTime(540, t + 1.5);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(0.06, t + 0.3);
    gain.gain.linearRampToValueAtTime(0.0001, t + 1.6);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 1.7);
  }

  playWinChime() {
    [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => this.tone(f, 0.35, 'triangle', 0.09), i * 160));
  }

  // A slow two-note forest pad that drifts under the game; started on first input.
  startMusic() {
    if (this.musicOn || this.muted) return;
    const ctx = this.ensure();
    if (!ctx) return;
    this.musicOn = true;
    const master = ctx.createGain();
    master.gain.value = 0.035;
    master.connect(ctx.destination);
    const notes = [196, 246.9, 293.7, 329.6];
    let step = 0;
    const playNote = () => {
      if (!this.musicOn) return;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = notes[step % notes.length];
      step++;
      const t = ctx.currentTime;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(1, t + 1.2);
      gain.gain.linearRampToValueAtTime(0.0001, t + 3.4);
      osc.connect(gain);
      gain.connect(master);
      osc.start(t);
      osc.stop(t + 3.5);
      this.musicTimer = setTimeout(playNote, 1800);
    };
    playNote();
    this.musicNodes = { master };
  }

  stopMusic() {
    this.musicOn = false;
    if (this.musicTimer) clearTimeout(this.musicTimer);
    if (this.musicNodes) {
      try { this.musicNodes.master.disconnect(); } catch { /* already gone */ }
      this.musicNodes = null;
    }
  }
}
