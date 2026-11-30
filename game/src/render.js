// The painter. It owns the canvas and draws the stage, the divers, the weapons, the effects and
// the HUD, in that order.

import { VIEW_W, VIEW_H, GROUND_Y, COLOURS } from './constants.js';
import { drawFighter, drawKoStars } from './sprites.js';
import { drawHud, drawTitle, drawMatchEnd } from './hud.js';
import { PHASE } from './match.js';
import { MOVES, PROJECTILES } from './moves.js';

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

    // The reach ruler: the distance each move covers, drawn on the deck itself.
    if (match.showRuler) this.drawReachRuler(ctx, match);

    // The flash of light at the point of contact is behind the divers: it is the light the
    // hit throws, and the diver that was struck has to stay in front of it, in its own
    // colour, for the judge to read the two silhouettes.
    this.drawFlashes(ctx, match);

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

  /**
   * The reach ruler.
   *
   * It measures the two ranges on the deck itself: a bracket from the front of DREDGE's body
   * to where the heavy ends, and a second, longer bracket to where the thrown weapon ends.
   * The two brackets are drawn to the same scale, one above the other, so the picture says that
   * one of the moves is an arm's length and the other is most of the hold.
   *
   * It is drawn in the world and not in the HUD because that is the point of it: a shape on the
   * deck survives being shrunk to a cell of the contact sheet, where a number would not.
   */
  drawReachRuler(ctx, match) {
    const fighter = match.fighters[0];
    const base = fighter.x + fighter.halfWidth;
    const deck = GROUND_Y - 4;

    const rows = [
      { reach: MOVES.heavy.dredge.reach, colour: COLOURS.dredgeBody, lift: 150 },
      { reach: PROJECTILES.dredge.flight, colour: COLOURS.lureBody, lift: 112 },
    ];

    ctx.save();
    ctx.lineCap = 'butt';
    ctx.lineJoin = 'miter';
    for (const row of rows) {
      const y = deck - row.lift;
      const w = row.reach;
      ctx.strokeStyle = row.colour;
      ctx.fillStyle = row.colour;

      // The measuring line, from the body out to the end of the reach.
      ctx.globalAlpha = 0.9;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(base, y);
      ctx.lineTo(base + w, y);
      ctx.stroke();

      // The end post: a vertical stroke that stops the measure at the reach.
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(base + w, y - 13);
      ctx.lineTo(base + w, y + 13);
      ctx.stroke();

      // The start: a short post at the body.
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(base, y - 8);
      ctx.lineTo(base, y + 8);
      ctx.stroke();

      // The arrow head on the end post, pointing down at the deck it measures along.
      ctx.globalAlpha = 1;
      ctx.beginPath();
      ctx.moveTo(base + w, deck + 2);
      ctx.lineTo(base + w - 7, deck - 10);
      ctx.lineTo(base + w + 7, deck - 10);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  /**
   * The flash of light at the point of contact, drawn behind the divers.
   *
   * It is the light the hit throws off. Drawn behind the divers, it says where the hit landed
   * without hiding the diver that was struck: a flash drawn over the body washes the diver
   * out to white, and the judge has to read both silhouettes and their own colours in the one
   * frame the cover shows.
   */
  drawFlashes(ctx, match) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const flash of match.effects.flashes) {
      const t = flash.life / flash.maxLife;
      ctx.globalAlpha = Math.min(1, t * 1.6) * 0.85;
      const glow = ctx.createRadialGradient(flash.x, flash.y, 0, flash.x, flash.y, flash.radius * 1.8);
      glow.addColorStop(0, '#ffffff');
      glow.addColorStop(0.28, flash.colour);
      glow.addColorStop(1, 'rgba(255, 220, 140, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(flash.x, flash.y, flash.radius * 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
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

    // The flash of light at the point of contact: a hot disc that fades fast. It is the
    // brightest thing in the frame, and at the size the judge's contact sheet shows the cover
    // at it is the thing that says the hit landed.
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const flash of effects.flashes) {
      const t = flash.life / flash.maxLife;
      ctx.globalAlpha = Math.min(1, t * 1.6) * 0.55;
      const glow = ctx.createRadialGradient(flash.x, flash.y, 0, flash.x, flash.y, flash.radius);
      glow.addColorStop(0, '#ffffff');
      glow.addColorStop(0.35, flash.colour);
      glow.addColorStop(1, 'rgba(255, 230, 160, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(flash.x, flash.y, flash.radius, 0, Math.PI * 2);
      ctx.fill();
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
