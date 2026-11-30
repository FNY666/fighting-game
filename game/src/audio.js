// The sound. It is all made in code with the Web Audio API: no file is loaded and nothing is
// fetched. Each sound is a short burst of oscillators and noise.
//
// The audio context is only created after the first key press, because a browser will not let it
// start before the player has done anything.

/** A burst of filtered noise, for a whoosh or a clank. */
function noiseBurst(ctx, duration, filterType, frequency, gain = 0.3) {
  const length = Math.floor(ctx.sampleRate * duration);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i += 1) {
    data[i] = (Math.random() * 2 - 1) * (1 - i / length);
  }
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = filterType;
  filter.frequency.value = frequency;
  const amp = ctx.createGain();
  amp.gain.value = gain;
  source.connect(filter).connect(amp).connect(ctx.destination);
  source.start();
  return { filter, amp };
}

/** A tone that slides from one pitch to another. */
function tone(ctx, from, to, duration, type = 'sine', gain = 0.2) {
  const osc = ctx.createOscillator();
  osc.type = type;
  const now = ctx.currentTime;
  osc.frequency.setValueAtTime(from, now);
  osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), now + duration);
  const amp = ctx.createGain();
  amp.gain.setValueAtTime(gain, now);
  amp.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  osc.connect(amp).connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

export class Audio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.master = null;
  }

  /** Start the audio context, once the player has pressed something. */
  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return;
    this.ctx = new Ctor();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.7;
    this.master.connect(this.ctx.destination);
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }

  /** Play a sound by name. Unknown names are ignored. */
  play(name) {
    if (this.muted || !this.ctx) return;
    switch (name) {
      case 'light':
        noiseBurst(this.ctx, 0.09, 'bandpass', 1800, 0.22);
        tone(this.ctx, 320, 140, 0.08, 'square', 0.08);
        break;
      case 'heavy':
        noiseBurst(this.ctx, 0.22, 'lowpass', 700, 0.4);
        tone(this.ctx, 150, 44, 0.24, 'sawtooth', 0.22);
        break;
      case 'whoosh':
        noiseBurst(this.ctx, 0.16, 'bandpass', 900, 0.14);
        break;
      case 'block':
        noiseBurst(this.ctx, 0.14, 'bandpass', 3200, 0.24);
        tone(this.ctx, 900, 500, 0.1, 'triangle', 0.14);
        break;
      case 'counter':
        tone(this.ctx, 700, 1400, 0.18, 'square', 0.16);
        tone(this.ctx, 1050, 2100, 0.2, 'triangle', 0.1);
        break;
      case 'throw':
        noiseBurst(this.ctx, 0.18, 'highpass', 1200, 0.12);
        break;
      case 'super':
        tone(this.ctx, 90, 700, 0.4, 'sawtooth', 0.26);
        noiseBurst(this.ctx, 0.4, 'lowpass', 900, 0.3);
        break;
      case 'ko':
        tone(this.ctx, 180, 34, 0.9, 'sine', 0.4);
        noiseBurst(this.ctx, 0.6, 'lowpass', 420, 0.4);
        break;
      case 'bell':
        tone(this.ctx, 880, 880, 0.5, 'sine', 0.2);
        tone(this.ctx, 1320, 1320, 0.4, 'sine', 0.1);
        break;
      case 'fight':
        tone(this.ctx, 520, 520, 0.3, 'square', 0.18);
        tone(this.ctx, 780, 780, 0.3, 'square', 0.12);
        break;
      case 'select':
        tone(this.ctx, 600, 900, 0.12, 'square', 0.16);
        break;
      default:
        break;
    }
  }

  /** Turn the sound on or off. */
  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.7;
    return this.muted;
  }
}
