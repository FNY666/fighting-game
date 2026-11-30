// The painter. It owns the canvas and draws the stage, the divers, the weapons, the effects and
// the HUD, in that order.

import { VIEW_W, VIEW_H, COLOURS } from './constants.js';
import { drawFighter, drawKoStars } from './sprites.js';
import { drawHud, drawTitle, drawMatchEnd } from './hud.js';
import { PHASE } from './match.js';

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.ctx.imageSmoothingEnabled = true;
  }

  /** Draw one frame of the match. */
  draw(match, time) {
    const ctx = this.ctx;
    const effects = match.effects;

    ctx.save();
    // The camera shake.
    ctx.translate(effects.shakeX, effects.shakeY);

    match.stage.draw(ctx);

    // The weapons in flight.
    this.drawProjectiles(ctx, match);

    // The divers, the one behind first.
    const order = match.fighters[1].x > match.fighters[0].x ? [0, 1] : [1, 0];
    for (const index of order) drawFighter(ctx, match.fighters[index]);
    for (const fighter of match.fighters) drawKoStars(ctx, fighter, time);

    this.drawEffects(ctx, match);
    ctx.restore();

    // The HUD is not shaken: it has to stay readable.
    if (match.phase === PHASE.TITLE) {
      drawTitle(ctx, time);
    } else if (match.phase === PHASE.MATCH_END) {
      drawMatchEnd(ctx, match);
    } else {
      drawHud(ctx, match);
    }

    // The flash of a super.
    if (effects.flash > 0) {
      ctx.save();
      ctx.globalAlpha = Math.min(0.85, effects.flash);
      ctx.fillStyle = effects.flashColour;
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      ctx.restore();
    }
  }

  /** The weapons in flight, with a short trail behind them. */
  drawProjectiles(ctx, match) {
    for (const shot of match.projectiles) {
      ctx.save();

      // The trail: a bright streak that fades along its length, so the weapon's path reads.
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';
      for (let i = 1; i < shot.trail.length; i += 1) {
        const t = i / shot.trail.length;
        ctx.strokeStyle = `rgba(150, 235, 250, ${(t * 0.5).toFixed(3)})`;
        ctx.lineWidth = 2 + t * 6;
        ctx.beginPath();
        ctx.moveTo(shot.trail[i - 1].x, shot.trail[i - 1].y);
        ctx.lineTo(shot.trail[i].x, shot.trail[i].y);
        ctx.stroke();
      }
      ctx.restore();

      // The glow around the weapon: it is what makes it read at a thumbnail's size.
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const glow = ctx.createRadialGradient(shot.x, shot.y, 2, shot.x, shot.y, 34);
      glow.addColorStop(0, 'rgba(220, 250, 255, 0.85)');
      glow.addColorStop(0.4, 'rgba(120, 220, 240, 0.35)');
      glow.addColorStop(1, 'rgba(90, 200, 230, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(shot.x, shot.y, 34, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.translate(shot.x, shot.y);
      ctx.rotate(Math.atan2(shot.vy, shot.vx));
      if (shot.def.kind === 'grapple') {
        // The weighted grapple hook: a heavy head on a short chain.
        ctx.strokeStyle = '#9fb3bd';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(-30, 0);
        ctx.lineTo(-8, 0);
        ctx.stroke();
        ctx.fillStyle = '#c9d6de';
        ctx.beginPath();
        ctx.moveTo(16, 0);
        ctx.lineTo(-2, -12);
        ctx.lineTo(-2, 12);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#e8f0f4';
        ctx.beginPath();
        ctx.arc(-6, 0, 7, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // The barbed harpoon bolt: a shaft, three barbs and a bright head.
        ctx.strokeStyle = '#d8f6ff';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(-28, 0);
        ctx.lineTo(8, 0);
        ctx.stroke();
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.moveTo(8, 0);
        ctx.lineTo(-4, -11);
        ctx.moveTo(8, 0);
        ctx.lineTo(-4, 11);
        ctx.moveTo(8, 0);
        ctx.lineTo(-6, 0);
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(20, 0);
        ctx.lineTo(4, -7);
        ctx.lineTo(4, 7);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }
  }

  /** The sparks, the shockwaves, the silt, the damage numbers and the flashes of light. */
  drawEffects(ctx, match) {
    const effects = match.effects;

    // The silt and the rust kicked off the deck, behind everything else.
    ctx.save();
    for (const grain of effects.debris) {
      const t = grain.life / grain.maxLife;
      ctx.globalAlpha = Math.min(0.75, t * 0.9);
      ctx.fillStyle = grain.r > 3 ? '#6d5a3c' : '#93a6a2';
      ctx.beginPath();
      ctx.arc(grain.x, grain.y, grain.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // The shockwave: a ring of light spreading out of the point of contact. It stays small
    // and tight around the hit, so it reads as an impact and not as a ring around the fight.
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const wave of effects.waves) {
      const t = wave.life / wave.maxLife;
      ctx.globalAlpha = Math.min(1, t * 1.3) * 0.55;
      ctx.strokeStyle = wave.colour;
      ctx.lineWidth = 2 + (1 - t) * 3;
      ctx.beginPath();
      ctx.arc(wave.x, wave.y, wave.radius, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();

    // The sparks.
    ctx.save();
    for (const spark of effects.sparks) {
      const t = spark.life / spark.maxLife;
      ctx.globalAlpha = Math.min(1, t * 1.4);
      ctx.fillStyle = spark.hot ? COLOURS.sparkHot : COLOURS.spark;
      ctx.beginPath();
      ctx.arc(spark.x, spark.y, spark.size * (0.4 + t * 0.6), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // The glow at the contact point.
    if (effects.sparks.length) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const spark of effects.sparks) {
        if (!spark.hot) continue;
        ctx.globalAlpha = 0.10;
        ctx.fillStyle = COLOURS.sparkHot;
        ctx.beginPath();
        ctx.arc(spark.x, spark.y, 18, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // The damage numbers.
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const number of effects.numbers) {
      const t = number.life / number.maxLife;
      ctx.globalAlpha = Math.min(1, t * 2);
      const size = number.kind === 'counter' ? 40 : number.kind === 'chip' ? 22 : 30;
      ctx.font = `bold ${size}px "Trebuchet MS", Verdana, sans-serif`;
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(3, 9, 14, 0.85)';
      ctx.strokeText(String(number.amount), number.x, number.y);
      ctx.fillStyle =
        number.kind === 'counter' ? COLOURS.sparkHot : number.kind === 'chip' ? COLOURS.guard : '#ffffff';
      ctx.fillText(String(number.amount), number.x, number.y);
    }
    ctx.restore();
  }
}
