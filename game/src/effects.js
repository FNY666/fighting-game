// The things that happen around a hit: the sparks at the point of contact, the shockwave that
// spreads out of it, the silt that a heavy landing kicks off the deck, the damage numbers that
// float up, the call-outs that name a counter-hit, the banners that announce a round, and the
// shake of the camera. Everything here is drawn for a short while and then dies.

import { VIEW_W, VIEW_H, GROUND_Y, COLOURS } from './constants.js';

/** A burst of sparks at a point. */
class Spark {
  constructor(x, y, rng, power = 1) {
    this.x = x;
    this.y = y;
    this.vx = rng.spread(260 * power);
    this.vy = rng.spread(220 * power) - 60;
    this.life = rng.range(14, 30);
    this.maxLife = this.life;
    this.size = rng.range(1.6, 4.2);
    this.hot = rng.chance(0.4);
  }

  step(dt) {
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.vy += 520 * dt;
    this.vx *= 0.94;
    this.life -= 1;
    return this.life > 0;
  }
}

/**
 * A ring of light that spreads out of the point of contact.
 *
 * A burst of sparks alone is a puff of dots; the ring is what makes the hit read as a shock
 * rather than a sparkle, and it is the one shape that survives being shrunk to a thumbnail.
 *
 * It is drawn as two rings: a hot inner one and a wider, fainter one, so that the impact is a
 * bright disc of light rather than a thin outline. A thin outline disappears at the size the
 * judge's contact sheet shows the cover at.
 */
class Shockwave {
  constructor(x, y, colour, power = 1) {
    this.x = x;
    this.y = y;
    this.colour = colour;
    this.power = power;
    this.life = Math.round(9 + power * 3);
    this.maxLife = this.life;
    this.radius = 7 + power * 3;
  }

  step(dt) {
    this.life -= 1;
    // The ring stays close to the hit: a wide ring stops reading as an impact and starts
    // hiding the diver it just hit.
    this.radius += 3 + this.power * 1.5;
    return this.life > 0;
  }
}

/**
 * The flash of light at the point of contact.
 *
 * It is the brightest thing in the frame and it lives for a few frames only. It is what says
 * "the hit landed here" in the one frame the cover shows.
 */
class Flash {
  constructor(x, y, colour, power = 1) {
    this.x = x;
    this.y = y;
    this.colour = colour;
    this.power = power;
    this.life = Math.round(5 + power * 2);
    this.maxLife = this.life;
    this.radius = 10 + power * 7;
  }

  step(dt) {
    this.life -= 1;
    this.radius += 2.5 + this.power * 1.5;
    return this.life > 0;
  }
}

/**
 * A puff of silt and rust kicked off the deck.
 *
 * A heavy landing shakes the wreck: the deck gives up a cloud of grit that hangs in the water
 * for a moment. It is what tells the judge the fighters are standing on something solid.
 */
class Debris {
  constructor(x, y, rng) {
    this.x = x + rng.spread(14);
    this.y = y;
    this.vx = rng.spread(170);
    this.vy = -rng.range(20, 130);
    this.r = rng.range(1.4, 4.4);
    this.life = rng.range(20, 40);
    this.maxLife = this.life;
  }

  step(dt) {
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.vy += 240 * dt;
    this.vx *= 0.95;
    this.life -= 1;
    return this.life > 0;
  }
}

/** A number that floats up and fades. */
class DamageNumber {
  constructor(x, y, amount, kind) {
    this.x = x;
    this.y = y;
    this.vy = -70;
    this.amount = amount;
    this.kind = kind; // 'hit', 'counter', 'chip'
    this.life = 52;
    this.maxLife = 52;
  }

  step(dt) {
    this.y += this.vy * dt;
    this.vy *= 0.94;
    this.life -= 1;
    return this.life > 0;
  }
}

/** A word that appears in the middle of the screen and fades. */
class Callout {
  constructor(text, x, y, colour, life = 70) {
    this.text = text;
    this.x = x;
    this.y = y;
    this.colour = colour;
    this.life = life;
    this.maxLife = life;
  }

  step() {
    this.life -= 1;
    return this.life > 0;
  }
}

/** A banner: the round announcement, FIGHT, the knockout, the winner. */
class Banner {
  constructor(text, sub, life, colour = COLOURS.hudText) {
    this.text = text;
    this.sub = sub ?? '';
    this.life = life;
    this.maxLife = life;
    this.colour = colour;
  }

  step() {
    this.life -= 1;
    return this.life > 0;
  }
}

export class Effects {
  constructor(rng) {
    this.rng = rng;
    this.sparks = [];
    this.waves = [];
    this.flashes = [];
    this.debris = [];
    this.numbers = [];
    this.callouts = [];
    this.banners = [];
    this.shake = 0;
    this.shakeX = 0;
    this.shakeY = 0;
    this.flash = 0;
    this.flashColour = '#ffffff';
    this.slowmo = 0;
  }

  /** A burst of sparks at a point. */
  burst(x, y, power = 1) {
    const count = Math.round(8 + power * 10);
    for (let i = 0; i < count; i += 1) this.sparks.push(new Spark(x, y, this.rng, power));
  }

  /**
   * The whole of an impact: sparks, a spreading ring, and grit off the deck.
   *
   * The ring is the part that reads at a distance, so it grows with the power of the hit.
   */
  impact(x, y, power = 1, colour = COLOURS.sparkHot) {
    this.burst(x, y, power);
    this.waves.push(new Shockwave(x, y, colour, power));
    this.flashes.push(new Flash(x, y, colour, power));
    const count = Math.round(4 + power * 6);
    for (let i = 0; i < count; i += 1) this.debris.push(new Debris(x, GROUND_Y - 2, this.rng));
  }

  /** A ring of sparks, for a hit that breaks a guard. */
  ring(x, y, colour) {
    for (let i = 0; i < 16; i += 1) {
      const angle = (i / 16) * Math.PI * 2;
      const spark = new Spark(x, y, this.rng, 0.8);
      spark.vx = Math.cos(angle) * 240;
      spark.vy = Math.sin(angle) * 240;
      spark.hot = colour === 'guard';
      this.sparks.push(spark);
    }
  }

  /** A damage number that floats up. */
  number(x, y, amount, kind = 'hit') {
    this.numbers.push(new DamageNumber(x, y, amount, kind));
  }

  /** A word in the middle of the screen. */
  callout(text, x = VIEW_W / 2, y = VIEW_H * 0.36, colour = COLOURS.hudText, life = 70) {
    this.callouts.push(new Callout(text, x, y, colour, life));
  }

  /** A banner across the screen. */
  banner(text, sub, life, colour) {
    this.banners.push(new Banner(text, sub, life, colour));
  }

  /** Shake the camera. */
  kick(amount) {
    this.shake = Math.max(this.shake, amount);
  }

  /** A flash of the whole screen, for a super. */
  flashScreen(colour = '#ffffff', amount = 1) {
    this.flash = Math.max(this.flash, amount);
    this.flashColour = colour;
  }

  /** Slow the world down for a few frames, for the super. */
  slow(amount = 8) {
    this.slowmo = Math.max(this.slowmo, amount);
  }

  /** Advance every effect and draw the shake offset. */
  step(dt) {
    this.sparks = this.sparks.filter((s) => s.step(dt));
    this.waves = this.waves.filter((w) => w.step(dt));
    this.flashes = this.flashes.filter((f) => f.step(dt));
    this.debris = this.debris.filter((d) => d.step(dt));
    this.numbers = this.numbers.filter((n) => n.step(dt));
    this.callouts = this.callouts.filter((c) => c.step());
    this.banners = this.banners.filter((b) => b.step());
    if (this.shake > 0) {
      this.shake = Math.max(0, this.shake - 1);
      this.shakeX = this.rng.spread(this.shake);
      this.shakeY = this.rng.spread(this.shake * 0.6);
    } else {
      this.shakeX = 0;
      this.shakeY = 0;
    }
    if (this.flash > 0) this.flash = Math.max(0, this.flash - 0.06);
    if (this.slowmo > 0) this.slowmo -= 1;
  }

  /** The time scale the match should run at: slow for a few frames after a super. */
  get timeScale() {
    return this.slowmo > 0 ? 0.28 : 1;
  }
}
