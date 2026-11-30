// A small seeded random generator, so a screenshot scene can be replayed frame for frame and the
// same seed always gives the same picture. It is the mulberry32 generator: 32 bits of state, one
// multiply and one shift per draw, good enough for sparks and drift.

export class Rng {
  constructor(seed = 1) {
    this.state = (seed >>> 0) || 1;
  }

  /** A number in [0, 1). */
  next() {
    this.state = (this.state + 0x6d2b79f5) >>> 0;
    let t = this.state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /** A number in [min, max). */
  range(min, max) {
    return min + this.next() * (max - min);
  }

  /** A number in [-amount, amount). */
  spread(amount) {
    return this.range(-amount, amount);
  }

  /** True with the given probability. */
  chance(probability) {
    return this.next() < probability;
  }

  /** A fresh generator, reseeded from this one, so a scene can branch without disturbing it. */
  fork() {
    return new Rng(Math.floor(this.next() * 0xffffffff));
  }
}
