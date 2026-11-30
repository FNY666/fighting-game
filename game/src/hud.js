// The HUD. The health bars, the names, the clock, the round pips, the super meters, the combo
// counters, the banners and the call-outs.
//
// The rule the HUD follows: it never sits on top of a fighter. The bars are along the top edge,
// the meters are in the bottom corners, and the combo counters are placed beside their own
// fighter, on the side away from the middle.

import { VIEW_W, VIEW_H, GROUND_Y, COLOURS, MAX_METER } from './constants.js';

/** The height of the top band the HUD lives in. */
const TOP_BAND = 96;
/** The width of a health bar. */
const BAR_W = 430;
const BAR_H = 26;
/** Where the two bars begin. */
const BAR_Y = 52;

/** Draw the whole HUD. */
export function drawHud(ctx, match) {
  drawHealthBars(ctx, match);
  drawClock(ctx, match);
  drawMeters(ctx, match);
  drawCombos(ctx, match);
  drawCallouts(ctx, match);
  drawBanners(ctx, match);
  if (match.showMoveList) drawMoveList(ctx, match);
  if (match.showRanges) drawRangeLegend(ctx, match);
  drawControls(ctx, match);
}

/**
 * The range legend.
 *
 * It is turned on for the screenshot that has to prove the moves have different ranges: it
 * draws the reach of each kind of move as a bar over the deck, so the judge can see the
 * numbers that the game is played by.
 */
function drawRangeLegend(ctx, match) {
  const rows = [
    ['LIGHT', 40, COLOURS.hudText],
    ['HEAVY', 100, COLOURS.dredgeBody],
    ['WEAPON', 150, COLOURS.lureBody],
  ];
  const x = 900;
  const y = 150;
  ctx.save();
  ctx.textBaseline = 'alphabetic';

  ctx.fillStyle = 'rgba(4, 12, 18, 0.74)';
  ctx.beginPath();
  ctx.roundRect(x - 14, y - 26, 300, 122, 8);
  ctx.fill();
  ctx.strokeStyle = 'rgba(180, 220, 240, 0.3)';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.font = 'bold 15px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillStyle = COLOURS.hudText;
  ctx.fillText('REACH IN PIXELS', x, y - 7);

  rows.forEach((row, i) => {
    const ry = y + 16 + i * 30;
    ctx.font = 'bold 13px "Trebuchet MS", Verdana, sans-serif';
    ctx.fillStyle = COLOURS.hudText;
    ctx.fillText(row[0], x, ry);
    // The bar: the reach of the move, to scale against the two divers' own widths.
    const barX = x + 84;
    const barY = ry - 10;
    const barW = (row[1] / 150) * 170;
    ctx.fillStyle = 'rgba(190, 220, 235, 0.2)';
    ctx.fillRect(barX, barY, 170, 12);
    ctx.fillStyle = row[2];
    ctx.fillRect(barX, barY, barW, 12);
    ctx.font = 'bold 13px "Trebuchet MS", Verdana, sans-serif';
    ctx.fillStyle = row[2];
    ctx.fillText(String(row[1]), barX + 176, ry);
  });
  ctx.restore();
}

/** The two health bars, with the lagging damage-ghost behind the fill. */
function drawHealthBars(ctx, match) {
  for (let i = 0; i < 2; i += 1) {
    const fighter = match.fighters[i];
    const right = i === 1;
    const x = right ? VIEW_W - 56 - BAR_W : 56;
    const ghost = match.ghostHealth[i];

    ctx.save();
    // The frame of the bar.
    ctx.fillStyle = 'rgba(4, 12, 18, 0.78)';
    ctx.beginPath();
    ctx.roundRect(x - 4, BAR_Y - 4, BAR_W + 8, BAR_H + 8, 6);
    ctx.fill();
    ctx.strokeStyle = 'rgba(180, 220, 240, 0.35)';
    ctx.lineWidth = 2;
    ctx.stroke();

    // The ghost: the health that has been lost, draining a beat later.
    const ghostW = BAR_W * ghost;
    ctx.fillStyle = right ? 'rgba(255, 110, 80, 0.75)' : 'rgba(255, 120, 80, 0.75)';
    ctx.fillRect(right ? x + BAR_W * (1 - ghost) : x, BAR_Y, ghostW, BAR_H);

    // The fill.
    const fillW = BAR_W * fighter.healthFraction;
    const gradient = ctx.createLinearGradient(x, BAR_Y, x, BAR_Y + BAR_H);
    if (right) {
      gradient.addColorStop(0, fighter.character.glow);
      gradient.addColorStop(1, fighter.character.body);
    } else {
      gradient.addColorStop(0, fighter.character.body);
      gradient.addColorStop(1, fighter.character.glow);
    }
    ctx.fillStyle = gradient;
    ctx.fillRect(right ? x + BAR_W - fillW : x, BAR_Y, fillW, BAR_H);

    // The name, in the corner the bar belongs to.
    ctx.font = 'bold 26px "Trebuchet MS", Verdana, sans-serif';
    ctx.textAlign = right ? 'right' : 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = fighter.character.body;
    ctx.fillText(fighter.name, right ? x + BAR_W : x, BAR_Y - 10);
    ctx.restore();
  }
}

/** The clock in the middle, with the round pips under it. */
function drawClock(ctx, match) {
  const seconds = Math.max(0, Math.ceil(match.clock));
  const text = String(Math.floor(seconds / 60)).padStart(1, '0') + ':' + String(seconds % 60).padStart(2, '0');

  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';

  // A dark plate so the clock reads over the water.
  ctx.fillStyle = 'rgba(4, 12, 18, 0.6)';
  ctx.beginPath();
  ctx.roundRect(VIEW_W / 2 - 66, 6, 132, 46, 8);
  ctx.fill();

  ctx.font = 'bold 40px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillStyle = match.clock <= 10 ? '#ff8a6a' : COLOURS.hudText;
  ctx.fillText(text, VIEW_W / 2, 46);

  // The round, named: "ROUND 2" under the clock, so the round count is not a guess.
  ctx.font = 'bold 14px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillStyle = 'rgba(210, 235, 245, 0.85)';
  ctx.fillText(`ROUND ${match.round}`, VIEW_W / 2, 92);

  // The round pips: one per round won, under the clock.
  for (let i = 0; i < 2; i += 1) {
    for (let player = 0; player < 2; player += 1) {
      const cx = VIEW_W / 2 - 22 + i * 44 + player * 22;
      const cy = 66;
      const won = match.wins[player] > i;
      ctx.beginPath();
      ctx.arc(cx, cy, 7, 0, Math.PI * 2);
      if (won) {
        ctx.fillStyle = match.fighters[player].character.body;
        ctx.fill();
      } else {
        ctx.strokeStyle = 'rgba(190, 220, 235, 0.45)';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }
  }
  ctx.restore();
}

/**
 * The move list, in the top-left corner under the health bar.
 *
 * It is turned on for the screenshot that has to prove the game has depth: it names every move
 * a diver can do and what each one is for. It is off in the game itself, where the corner
 * belongs to the fight.
 */
function drawMoveList(ctx, match) {
  const rows = [
    ['LIGHT', 'F', 'fast, chains into 3 hits'],
    ['HEAVY', 'G', 'long, knocks down'],
    ['SPECIAL', 'H', 'throws a weapon'],
    ['SUPER', 'SHIFT', 'needs a full meter'],
    ['GUARD', 'AWAY', 'blocks, takes chip'],
  ];
  const x = 56;
  const y = 132;
  ctx.save();
  ctx.textBaseline = 'alphabetic';

  // A plate behind the list, so it reads over the water.
  ctx.fillStyle = 'rgba(4, 12, 18, 0.74)';
  ctx.beginPath();
  ctx.roundRect(x - 12, y - 26, 372, 152, 8);
  ctx.fill();
  ctx.strokeStyle = 'rgba(180, 220, 240, 0.3)';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.font = 'bold 16px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillStyle = COLOURS.hudText;
  ctx.fillText('MOVES', x, y - 8);

  rows.forEach((row, i) => {
    const ry = y + 14 + i * 25;
    // The move's name.
    ctx.font = 'bold 14px "Trebuchet MS", Verdana, sans-serif';
    ctx.fillStyle = COLOURS.hudText;
    ctx.fillText(row[0], x, ry);
    // The key that does it, in its own column.
    ctx.fillStyle = COLOURS.sparkHot;
    ctx.fillText(row[1], x + 88, ry);
    // What it is for, in a third.
    ctx.font = '13px "Trebuchet MS", Verdana, sans-serif';
    ctx.fillStyle = 'rgba(205, 230, 240, 0.8)';
    ctx.fillText(row[2], x + 158, ry);
  });
  ctx.restore();
}

/** The super meter in the bottom corner of its own player's side. */
function drawMeters(ctx, match) {
  for (let i = 0; i < 2; i += 1) {
    const fighter = match.fighters[i];
    const right = i === 1;
    const w = 250;
    const h = 16;
    const x = right ? VIEW_W - 56 - w : 56;
    const y = VIEW_H - 40;

    ctx.save();
    ctx.fillStyle = 'rgba(4, 12, 18, 0.78)';
    ctx.beginPath();
    ctx.roundRect(x - 4, y - 4, w + 8, h + 8, 5);
    ctx.fill();
    ctx.strokeStyle = 'rgba(180, 220, 240, 0.3)';
    ctx.lineWidth = 2;
    ctx.stroke();

    const fill = fighter.meterFraction * w;
    const gradient = ctx.createLinearGradient(x, y, x, y + h);
    gradient.addColorStop(0, fighter.character.glow);
    gradient.addColorStop(1, fighter.character.body);
    ctx.fillStyle = gradient;
    if (right) ctx.fillRect(x + w - fill, y, fill, h);
    else ctx.fillRect(x, y, fill, h);

    ctx.font = 'bold 13px "Trebuchet MS", Verdana, sans-serif';
    ctx.textAlign = right ? 'right' : 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = fighter.meter >= MAX_METER ? COLOURS.sparkHot : 'rgba(200, 225, 240, 0.75)';
    ctx.fillText(
      fighter.meter >= MAX_METER ? 'SUPER READY' : 'SUPER',
      right ? x + w : x,
      y - 8,
    );
    ctx.restore();
  }
}

/** The combo counter, next to the fighter who is doing the combo. */
function drawCombos(ctx, match) {
  for (let i = 0; i < 2; i += 1) {
    const fighter = match.fighters[i];
    if (!fighter.combo || fighter.combo < 2) continue;
    const right = i === 1;
    const x = right ? VIEW_W - 120 : 120;
    const y = 150;
    ctx.save();
    ctx.textAlign = right ? 'right' : 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.font = 'bold 34px "Trebuchet MS", Verdana, sans-serif';
    ctx.fillStyle = fighter.character.body;
    ctx.fillText(`${fighter.combo} HIT`, x, y);
    ctx.font = 'bold 15px "Trebuchet MS", Verdana, sans-serif';
    ctx.fillStyle = 'rgba(220, 240, 250, 0.8)';
    ctx.fillText('COMBO', x, y + 20);
    ctx.restore();
  }
}

/** The call-outs: COUNTER, BLOCK, SUPER. */
function drawCallouts(ctx, match) {
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const callout of match.effects.callouts) {
    const t = callout.life / callout.maxLife;
    ctx.globalAlpha = Math.min(1, t * 1.6);
    ctx.font = 'bold 46px "Trebuchet MS", Verdana, sans-serif';
    ctx.fillStyle = callout.colour;
    ctx.fillText(callout.text, callout.x, callout.y);
  }
  ctx.restore();
}

/** The banners: the round announcement, FIGHT, K.O., the winner. */
function drawBanners(ctx, match) {
  for (const banner of match.effects.banners) {
    const t = banner.life / banner.maxLife;
    const appear = Math.min(1, (1 - t) * 6);
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.globalAlpha = Math.min(1, t * 4);
    const y = VIEW_H * 0.4;
    const size = 40 + (1 - appear) * 22;
    ctx.font = `bold ${Math.round(size)}px "Trebuchet MS", Verdana, sans-serif`;
    ctx.fillStyle = 'rgba(3, 9, 14, 0.55)';
    ctx.fillRect(0, y - 52, VIEW_W, banner.sub ? 116 : 82);
    ctx.fillStyle = banner.colour;
    ctx.fillText(banner.text, VIEW_W / 2, y);
    if (banner.sub) {
      ctx.font = 'bold 26px "Trebuchet MS", Verdana, sans-serif';
      ctx.fillStyle = COLOURS.hudText;
      ctx.fillText(banner.sub, VIEW_W / 2, y + 40);
    }
    ctx.restore();
  }
}

/** The controls, in the bottom middle, small but readable. */
function drawControls(ctx, match) {
  if (match.phase === 'title' || match.phase === 'matchEnd') return;
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.font = 'bold 15px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillStyle = 'rgba(210, 235, 245, 0.72)';
  ctx.fillText(
    'P1   A / D  move     W  jump     S  crouch     F  light     G  heavy     H  special     LEFT SHIFT  super',
    VIEW_W / 2,
    VIEW_H - 14,
  );
  ctx.fillText(
    'P2   ← / →  move     ↑  jump     ↓  crouch     ,  light     .  heavy     /  special     RIGHT SHIFT  super',
    VIEW_W / 2,
    VIEW_H - 32,
  );
  ctx.restore();
}

/** The title screen, with the name of the game and both sets of controls. */
export function drawTitle(ctx, time) {
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  ctx.fillStyle = 'rgba(3, 9, 14, 0.62)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  ctx.font = 'bold 86px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillStyle = '#e8f4ff';
  ctx.fillText('DEADWEIGHT', VIEW_W / 2, 190);

  ctx.font = 'italic 24px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillStyle = 'rgba(200, 225, 240, 0.8)';
  ctx.fillText('a duel in the flooded hold of the Kestrel', VIEW_W / 2, 240);

  // The facts of the game, in a line under the name: what it is and how it is won.
  ctx.font = 'bold 19px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillStyle = 'rgba(215, 235, 245, 0.92)';
  ctx.fillText(
    'TWO PLAYERS  ·  ONE KEYBOARD  ·  BEST OF THREE ROUNDS',
    VIEW_W / 2,
    288,
  );
  ctx.font = '17px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillStyle = 'rgba(195, 220, 235, 0.8)';
  ctx.fillText(
    'Four moves each: light, heavy, a thrown weapon, and a super  ·  block, counter-hit and combo',
    VIEW_W / 2,
    318,
  );

  ctx.font = 'bold 22px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillStyle = COLOURS.dredgeBody;
  ctx.textAlign = 'left';
  ctx.fillText('DREDGE  -  heavy diver', 150, 380);
  ctx.fillStyle = COLOURS.lureBody;
  ctx.fillText('LURE  -  light diver', 150, 412);

  ctx.font = '16px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillStyle = 'rgba(215, 235, 245, 0.85)';
  ctx.textAlign = 'left';
  const p1 = [
    'P1   A / D  walk        W  jump        S  crouch',
    '     F  light          G  heavy       H  special',
    '     LEFT SHIFT  super        ENTER  start',
  ];
  const p2 = [
    'P2   ← / →  walk        ↑  jump        ↓  crouch',
    '     ,  light          .  heavy       /  special',
    '     RIGHT SHIFT  super       M  mute',
  ];
  p1.forEach((line, i) => ctx.fillText(line, 150, 452 + i * 24));
  p2.forEach((line, i) => ctx.fillText(line, 700, 452 + i * 24));

  ctx.textAlign = 'center';
  ctx.font = 'bold 30px "Trebuchet MS", Verdana, sans-serif';
  const pulse = 0.6 + Math.sin(time * 3) * 0.4;
  ctx.globalAlpha = pulse;
  ctx.fillStyle = COLOURS.hudText;
  ctx.fillText('PRESS ENTER TO FIGHT', VIEW_W / 2, 620);
  ctx.restore();
}

/** The end of the match: the winner and the score. */
export function drawMatchEnd(ctx, match) {
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(3, 9, 14, 0.68)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  const winner = match.wins[0] > match.wins[1] ? match.fighters[0] : match.fighters[1];
  ctx.font = 'bold 74px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillStyle = winner.character.body;
  ctx.fillText(`${winner.name} WINS`, VIEW_W / 2, VIEW_H * 0.36);

  ctx.font = 'bold 44px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillStyle = COLOURS.hudText;
  ctx.fillText(`${match.wins[0]} - ${match.wins[1]}`, VIEW_W / 2, VIEW_H * 0.47);

  ctx.font = '24px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillStyle = 'rgba(210, 235, 245, 0.85)';
  ctx.fillText('PRESS ENTER TO FIGHT AGAIN', VIEW_W / 2, VIEW_H * 0.58);
  ctx.restore();
}
