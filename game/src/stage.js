// The flooded hold of the Kestrel. The stage is painted behind the fighters and must never fight
// them: it is dark, low-contrast and desaturated, while the divers are bright and saturated.
//
// Everything here is drawn in code: the gradient of the water, the shafts of light from above,
// the broken hull ribs and the snapped mast in silhouette, the kelp and the swaying chains, the
// plank deck, the marine snow that drifts up and the bubbles that rise.

import { VIEW_W, VIEW_H, GROUND_Y, COLOURS } from './constants.js';

/** A bubble that rises through the water. */
class Bubble {
  constructor(rng) {
    this.x = rng.range(0, VIEW_W);
    this.y = rng.range(GROUND_Y, VIEW_H + 40);
    this.r = rng.range(1.5, 5);
    this.speed = rng.range(14, 42);
    this.wobble = rng.range(0, Math.PI * 2);
    this.wobbleSpeed = rng.range(1.4, 3.2);
  }

  step(dt, time) {
    this.y -= this.speed * dt;
    this.wobble += this.wobbleSpeed * dt;
    if (this.y < -10) {
      this.y = VIEW_H + 12;
      this.x = (this.x + 137) % VIEW_W;
    }
  }

  get drawX() {
    return this.x + Math.sin(this.wobble) * 5;
  }
}

/** A flake of marine snow that drifts up slowly. */
class Snow {
  constructor(rng) {
    this.x = rng.range(0, VIEW_W);
    this.y = rng.range(0, VIEW_H);
    this.r = rng.range(0.6, 2.1);
    this.speed = rng.range(3, 11);
    this.drift = rng.range(-7, 7);
    this.phase = rng.range(0, Math.PI * 2);
  }

  step(dt, time) {
    this.y -= this.speed * dt;
    this.phase += dt * 0.6;
    if (this.y < -6) {
      this.y = VIEW_H + 8;
      this.x = (this.x + 251) % VIEW_W;
    }
  }

  get drawX() {
    return this.x + Math.sin(this.phase) * this.drift;
  }
}

/** A strand of kelp that sways with the water. */
class Kelp {
  constructor(x, height, rng, dark) {
    this.x = x;
    this.height = height;
    this.phase = rng.range(0, Math.PI * 2);
    this.sway = rng.range(0.5, 1.2);
    this.dark = dark;
    this.segments = 7;
  }

  draw(ctx, time) {
    ctx.strokeStyle = this.dark;
    ctx.lineCap = 'round';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(this.x, GROUND_Y + 6);
    let x = this.x;
    let y = GROUND_Y + 6;
    for (let i = 1; i <= this.segments; i += 1) {
      const t = i / this.segments;
      const sway = Math.sin(time * this.sway + this.phase + t * 2.2) * (12 + t * 16);
      const nx = this.x + sway;
      const ny = GROUND_Y + 6 - this.height * t;
      ctx.quadraticCurveTo(x + sway * 0.4, (y + ny) / 2, nx, ny);
      x = nx;
      y = ny;
    }
    ctx.stroke();
    // The blades.
    ctx.lineWidth = 3.5;
    for (let i = 2; i <= this.segments; i += 2) {
      const t = i / this.segments;
      const sway = Math.sin(time * this.sway + this.phase + t * 2.2) * (12 + t * 16);
      const bx = this.x + sway;
      const by = GROUND_Y + 6 - this.height * t;
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.quadraticCurveTo(bx + 14, by - 6, bx + 20, by - 18);
      ctx.stroke();
    }
  }
}

/** A chain that hangs from the ribs and sways a little. */
class Chain {
  constructor(x, length, rng) {
    this.x = x;
    this.length = length;
    this.phase = rng.range(0, Math.PI * 2);
    this.sway = rng.range(0.4, 0.9);
    this.links = Math.floor(length / 16);
  }

  draw(ctx, time) {
    ctx.strokeStyle = COLOURS.hullEdge;
    ctx.lineWidth = 3;
    ctx.globalAlpha = 0.55;
    for (let i = 0; i < this.links; i += 1) {
      const t = i / this.links;
      const sway = Math.sin(time * this.sway + this.phase + t * 1.4) * (4 + t * 10);
      const x = this.x + sway;
      const y = t * this.length;
      ctx.beginPath();
      ctx.ellipse(x, y, 4, 8, sway * 0.02, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
}

export class Stage {
  constructor(rng) {
    this.rng = rng;
    this.time = 0;
    this.bubbles = [];
    this.snow = [];
    this.kelp = [];
    this.chains = [];
    for (let i = 0; i < 26; i += 1) this.bubbles.push(new Bubble(rng));
    for (let i = 0; i < 70; i += 1) this.snow.push(new Snow(rng));
    this.kelp.push(new Kelp(58, 150, rng, '#0d2b2a'));
    this.kelp.push(new Kelp(96, 96, rng, '#0a2426'));
    this.kelp.push(new Kelp(1206, 140, rng, '#0d2b2a'));
    this.kelp.push(new Kelp(1168, 104, rng, '#0a2426'));
    this.chains.push(new Chain(300, 150, rng));
    this.chains.push(new Chain(980, 190, rng));
    this.chains.push(new Chain(560, 110, rng));
    this.chains.push(new Chain(760, 128, rng));
  }

  /** Advance the drifting things. */
  update(dt) {
    this.time += dt;
    for (const bubble of this.bubbles) bubble.step(dt, this.time);
    for (const flake of this.snow) flake.step(dt, this.time);
  }

  /** Paint the whole stage. */
  draw(ctx) {
    this.drawWater(ctx);
    this.drawLightShafts(ctx);
    this.drawHull(ctx);
    this.drawSnow(ctx);
    this.drawDeck(ctx);
    for (const kelp of this.kelp) kelp.draw(ctx, this.time);
    for (const chain of this.chains) chain.draw(ctx, this.time);
    this.drawBubbles(ctx);
    this.drawVignette(ctx);
  }

  /** The water: a dark gradient from navy at the top to a deeper teal at the deck. */
  drawWater(ctx) {
    const gradient = ctx.createLinearGradient(0, 0, 0, VIEW_H);
    gradient.addColorStop(0, COLOURS.stageDeep);
    gradient.addColorStop(0.45, COLOURS.stageMid);
    gradient.addColorStop(1, COLOURS.stageHigh);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  }

  /** The pale shafts of light coming down from the surface. */
  drawLightShafts(ctx) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const shafts = [
      { x: 300, w: 120, a: 0.05 },
      { x: 640, w: 190, a: 0.075 },
      { x: 950, w: 140, a: 0.05 },
    ];
    for (const shaft of shafts) {
      const g = ctx.createLinearGradient(shaft.x, 0, shaft.x + 60, GROUND_Y);
      g.addColorStop(0, `rgba(150, 220, 235, ${shaft.a})`);
      g.addColorStop(1, 'rgba(150, 220, 235, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(shaft.x - shaft.w * 0.35, 0);
      ctx.lineTo(shaft.x + shaft.w * 0.35, 0);
      ctx.lineTo(shaft.x + shaft.w * 0.75, GROUND_Y);
      ctx.lineTo(shaft.x - shaft.w * 0.75, GROUND_Y);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  /** The broken hull: ribs and a snapped mast, all in silhouette. */
  drawHull(ctx) {
    ctx.save();
    ctx.fillStyle = COLOURS.hull;
    ctx.strokeStyle = COLOURS.hull;
    ctx.globalAlpha = 0.92;

    // The ribs of the hold, curving up out of the water on both sides.
    for (let i = 0; i < 7; i += 1) {
      const x = 30 + i * 200;
      const flip = i % 2 === 0 ? 1 : -1;
      ctx.lineWidth = 13;
      ctx.beginPath();
      ctx.moveTo(x, GROUND_Y + 10);
      ctx.quadraticCurveTo(x + flip * 70, GROUND_Y - 140, x + flip * 120, -20);
      ctx.stroke();
    }

    // The snapped mast, leaning across the right of the hold.
    ctx.lineWidth = 22;
    ctx.beginPath();
    ctx.moveTo(1090, GROUND_Y + 10);
    ctx.lineTo(1010, 90);
    ctx.stroke();
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(1010, 130);
    ctx.lineTo(880, 40);
    ctx.moveTo(1035, 210);
    ctx.lineTo(940, 165);
    ctx.stroke();

    // The torn plate of the hull on the left, with a hole through it.
    ctx.beginPath();
    ctx.moveTo(-10, 150);
    ctx.lineTo(150, 190);
    ctx.lineTo(120, 300);
    ctx.lineTo(-10, 270);
    ctx.closePath();
    ctx.fill();
    ctx.globalCompositeOperation = 'destination-out';
    ctx.beginPath();
    ctx.ellipse(70, 225, 34, 22, 0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalCompositeOperation = 'source-over';

    ctx.restore();
  }

  /** The marine snow drifting up. */
  drawSnow(ctx) {
    ctx.save();
    ctx.fillStyle = 'rgba(190, 225, 235, 0.30)';
    for (const flake of this.snow) {
      ctx.globalAlpha = 0.14 + flake.r * 0.09;
      ctx.beginPath();
      ctx.arc(flake.drawX, flake.y, flake.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  /** The plank deck the divers stand on. */
  drawDeck(ctx) {
    ctx.save();
    ctx.fillStyle = COLOURS.deck;
    ctx.fillRect(0, GROUND_Y, VIEW_W, VIEW_H - GROUND_Y);
    ctx.fillStyle = COLOURS.deckEdge;
    ctx.fillRect(0, GROUND_Y, VIEW_W, 5);
    // The planks, receding into the dark.
    ctx.strokeStyle = 'rgba(6, 14, 20, 0.6)';
    ctx.lineWidth = 2;
    for (let x = 0; x < VIEW_W; x += 74) {
      ctx.beginPath();
      ctx.moveTo(x, GROUND_Y + 5);
      ctx.lineTo(x - 12, VIEW_H);
      ctx.stroke();
    }
    // A few scattered pieces of the wreck.
    ctx.fillStyle = 'rgba(10, 22, 28, 0.9)';
    ctx.fillRect(214, GROUND_Y + 44, 76, 12);
    ctx.fillRect(980, GROUND_Y + 70, 104, 14);
    ctx.fillRect(560, GROUND_Y + 110, 62, 10);
    ctx.restore();
  }

  /** The bubbles rising through the water. */
  drawBubbles(ctx) {
    ctx.save();
    ctx.strokeStyle = 'rgba(200, 240, 250, 0.45)';
    ctx.lineWidth = 1.2;
    for (const bubble of this.bubbles) {
      ctx.beginPath();
      ctx.arc(bubble.drawX, bubble.y, bubble.r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  /** A darkening at the edges, so the fighters in the middle stay the brightest thing. */
  drawVignette(ctx) {
    const g = ctx.createRadialGradient(VIEW_W / 2, VIEW_H * 0.52, 200, VIEW_W / 2, VIEW_H * 0.52, 780);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(0,0,0,0.55)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  }
}
