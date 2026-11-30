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
      // The trail.
      ctx.strokeStyle = 'rgba(190, 235, 245, 0.35)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      shot.trail.forEach((point, i) => {
        if (i === 0) ctx.moveTo(point.x, point.y);
        else ctx.lineTo(point.x, point.y);
      });
      ctx.stroke();

      const isGrapple = shot.def.kind === 'grapple';
      ctx.translate(shot.x, shot.y);
      ctx.rotate(Math.atan2(shot.vy, shot.vx));
      if (isGrapple) {
        // The weighted grapple hook: a heavy head on a short chain.
        ctx.strokeStyle = '#9fb3bd';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-22, 0);
        ctx.lineTo(-6, 0);
        ctx.stroke();
        ctx.fillStyle = '#c9d6de';
        ctx.beginPath();
        ctx.moveTo(10, 0);
        ctx.lineTo(-2, -8);
        ctx.lineTo(-2, 8);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#e8f0f4';
        ctx.beginPath();
        ctx.arc(-4, 0, 5, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // The barbed harpoon bolt.
        ctx.strokeStyle = '#d8f6ff';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(-20, 0);
        ctx.lineTo(6, 0);
        ctx.stroke();
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(6, 0);
        ctx.lineTo(-2, -6);
        ctx.moveTo(6, 0);
        ctx.lineTo(-2, 6);
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(12, 0);
        ctx.lineTo(2, -4);
        ctx.lineTo(2, 4);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }
  }

  /** The sparks, the damage numbers and the flashes of light. */
  drawEffects(ctx, match) {
    const effects = match.effects;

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
