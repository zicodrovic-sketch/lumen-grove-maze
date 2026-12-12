// Tiny WebAudio synth: footsteps are silent, but keys chime, thorns sting,
// moon gates hum and the exit gate lands with a small fanfare. No audio files.

export class SoundBank {
  constructor() {
    this.context = null;
    this.muted = false;
  }

  wake() {
    if (!this.context) {
      try { this.context = new (window.AudioContext || window.webkitAudioContext)(); } catch { this.context = null; }
    }
    if (this.context && this.context.state === 'suspended') this.context.resume();
  }

  tone(freq, seconds, type = 'sine', gain = 0.12, when = 0, slideTo = null) {
    if (!this.context || this.muted) return;
    const t0 = this.context.currentTime + when;
    const osc = this.context.createOscillator();
    const amp = this.context.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + seconds);
    amp.gain.setValueAtTime(gain, t0);
    amp.gain.exponentialRampToValueAtTime(0.0001, t0 + seconds);
    osc.connect(amp).connect(this.context.destination);
    osc.start(t0);
    osc.stop(t0 + seconds + 0.02);
  }

  key() { this.tone(880, 0.18, 'triangle', 0.14); this.tone(1318, 0.28, 'triangle', 0.12, 0.09); }
  oil() { this.tone(392, 0.16, 'sine', 0.1, 0, 587); }
  thorn() { this.tone(220, 0.22, 'sawtooth', 0.08, 0, 110); }
  portal() { this.tone(523, 0.4, 'sine', 0.1, 0, 1046); this.tone(784, 0.4, 'sine', 0.07, 0.08, 1568); }
  flare() { this.tone(660, 0.3, 'triangle', 0.08, 0, 990); }
  chalk() { this.tone(1200, 0.06, 'square', 0.03); }
  bump() { this.tone(90, 0.09, 'sine', 0.07); }
  locked() { this.tone(196, 0.2, 'square', 0.05); this.tone(185, 0.26, 'square', 0.05, 0.14); }
  clear() { [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.42, 'triangle', 0.13, i * 0.13)); }
  flameOut() { this.tone(440, 0.9, 'sine', 0.1, 0, 110); }
}
