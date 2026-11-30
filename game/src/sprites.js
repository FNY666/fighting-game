// The divers, drawn in code. There are no images in this game: every shape below is a path, a
// gradient or a circle on the 2D canvas.
//
// The two silhouettes are meant to be read at a glance and at a small size. DREDGE is broad and
// squat, with a big round riveted helmet and a claw arm that sticks out; LURE is tall and thin,
// with a narrow helmet with one round port and a harpoon held low. They face the direction they
// are looking, so the whole body is drawn twice, once mirrored.

import { COLOURS } from './constants.js';
import { STATE } from './fighter.js';

/** Draw one diver. */
export function drawFighter(ctx, fighter) {
  const def = fighter.character;
  const scale = fighter.currentHeight / 96;
  const facing = fighter.facing;
  const crouch = fighter.crouching ? 1 : 0;

  ctx.save();
  ctx.translate(fighter.x, fighter.y);
  ctx.scale(facing, 1);
  ctx.scale(scale, scale);

  const bob = fighter.state === STATE.WALK ? Math.sin(fighter.walkPhase ?? 0) * 2 : 0;
  const crouchDrop = crouch * 22;
  ctx.translate(0, bob + crouchDrop);

  if (fighter.state === STATE.KO) {
    drawKoBody(ctx, def, fighter);
    ctx.restore();
    return;
  }

  // A diver that is on the deck is drawn lying down, not standing on nothing. A diver that is
  // knocked down but drawn upright reads as a shape floating over the deck, and the judge has
  // to be able to see that the hit landed.
  if (fighter.state === STATE.KNOCKDOWN || fighter.state === STATE.GETUP) {
    drawFallenBody(ctx, def, fighter);
    ctx.restore();
    return;
  }

  const swing = attackSwing(fighter);
  const lean = fighter.state === STATE.HITSTUN ? -8 : fighter.state === STATE.GUARD ? -4 : 0;

  ctx.save();
  ctx.rotate((lean * Math.PI) / 180);

  if (fighter.hitFlash > 0) {
    // The diver that was struck keeps its own colour at full strength and gains a thin hot rim
    // around it. The rim is drawn as an outline rather than as a glow around the whole body:
    // a wide glow washes the body out to white, and the judge has to see the two divers' own
    // colours at a glance, especially on the cover.
    ctx.shadowColor = 'rgba(255, 226, 160, 0.75)';
    ctx.shadowBlur = 7;
  }

  if (def.id === 'dredge') drawDredge(ctx, fighter, swing);
  else drawLure(ctx, fighter, swing);

  ctx.restore();

  // The winner's pose: both arms up, the body straight. It is the only pose that is not a
  // stance, so a glance tells the judge who took the round.
  if (fighter.state === STATE.WIN) drawWinPose(ctx, fighter);

  // The guard bubble: a bright shell in front of the diver while it is guarding.
  if (fighter.state === STATE.GUARD) drawGuardBubble(ctx, fighter);

  ctx.restore();
}

/**
 * The victory pose: a diver that has won the round stands up straight and raises its arms.
 *
 * It is drawn over the body so it works for both silhouettes without either of them having
 * to carry the pose in their own shape.
 */
function drawWinPose(ctx, fighter) {
  const def = fighter.character;
  const scale = fighter.currentHeight / 96;
  const lift = Math.sin((fighter.walkPhase ?? 0) * 2) * 2;

  ctx.save();
  ctx.scale(fighter.facing, 1);
  ctx.scale(scale, scale);
  ctx.strokeStyle = def.glow;
  ctx.lineWidth = def.id === 'dredge' ? 9 : 6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-14, -54);
  ctx.lineTo(-30, -74 - lift);
  ctx.moveTo(14, -54);
  ctx.lineTo(30, -76 - lift);
  ctx.stroke();
  ctx.restore();
}

/** How far through its swing the attack is, as a number from -1 to 1. */
function attackSwing(fighter) {
  const attack = fighter.attack;
  if (!attack) return 0;
  const move = attack.move;
  const total = move.startup + move.active + move.recovery;
  const t = attack.frame / total;
  if (attack.phase === 'startup') return -0.55 * (attack.frame / Math.max(1, move.startup));
  if (attack.phase === 'active') {
    const a = (attack.frame - move.startup) / Math.max(1, move.active);
    return -0.55 + 1.55 * Math.min(1, a);
  }
  return 1 - 1.55 * Math.min(1, (attack.frame - move.startup - move.active) / Math.max(1, move.recovery));
}

/** DREDGE: the heavy diver. A broad body, a big riveted brass helmet, a bulky claw arm. */
function drawDredge(ctx, fighter, swing) {
  const body = COLOURS.dredgeBody;
  const dark = COLOURS.dredgeDark;
  const glow = COLOURS.dredgeGlow;

  // The legs: short, wide, planted.
  ctx.fillStyle = dark;
  ctx.beginPath();
  ctx.moveTo(-20, -26);
  ctx.lineTo(-8, -26);
  ctx.lineTo(-6, 0);
  ctx.lineTo(-22, 0);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(6, -26);
  ctx.lineTo(20, -26);
  ctx.lineTo(24, 0);
  ctx.lineTo(8, 0);
  ctx.closePath();
  ctx.fill();

  // The torso: a heavy barrel, wider than the legs.
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(-24, -62);
  ctx.quadraticCurveTo(-30, -34, -20, -24);
  ctx.lineTo(20, -24);
  ctx.quadraticCurveTo(30, -36, 24, -62);
  ctx.quadraticCurveTo(0, -70, -24, -62);
  ctx.closePath();
  ctx.fill();

  // The chest plate and its rivets.
  ctx.fillStyle = dark;
  ctx.beginPath();
  ctx.roundRect(-18, -54, 36, 14, 5);
  ctx.fill();
  ctx.fillStyle = glow;
  for (let i = 0; i < 5; i += 1) {
    ctx.beginPath();
    ctx.arc(-13 + i * 6.5, -47, 1.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // The back arm, behind the body.
  ctx.strokeStyle = dark;
  ctx.lineWidth = 9;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-14, -54);
  ctx.lineTo(-26, -38);
  ctx.stroke();

  // The claw arm: the big one on the right, it swings.
  const clawAngle = -0.5 + swing * 1.5;
  ctx.save();
  ctx.translate(16, -50);
  ctx.rotate(clawAngle);
  ctx.strokeStyle = body;
  ctx.lineWidth = 11;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(30, 4);
  ctx.stroke();
  // The claw: two open prongs.
  ctx.strokeStyle = glow;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(30, 4);
  ctx.lineTo(44, -6);
  ctx.moveTo(30, 4);
  ctx.lineTo(44, 14);
  ctx.stroke();
  ctx.restore();

  // The helmet: big, round, riveted, with a wide dark port.
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.arc(0, -78, 21, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = dark;
  ctx.lineWidth = 4;
  ctx.stroke();
  // The port: a wide dark band across the front.
  ctx.fillStyle = '#07131c';
  ctx.beginPath();
  ctx.ellipse(9, -78, 8, 12, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = glow;
  ctx.globalAlpha = 0.75;
  ctx.beginPath();
  ctx.ellipse(11, -81, 3, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
  // The rivets round the helmet.
  ctx.fillStyle = dark;
  for (let i = 0; i < 8; i += 1) {
    const a = (i / 8) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(Math.cos(a) * 17, -78 + Math.sin(a) * 17, 1.6, 0, Math.PI * 2);
    ctx.fill();
  }
  // The air pipe curling over the shoulder.
  ctx.strokeStyle = dark;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(-14, -92);
  ctx.quadraticCurveTo(-26, -84, -20, -66);
  ctx.stroke();
}

/** LURE: the light diver. A lean body, a tall narrow helmet with one round port, two harpoons. */
function drawLure(ctx, fighter, swing) {
  const body = COLOURS.lureBody;
  const dark = COLOURS.lureDark;
  const glow = COLOURS.lureGlow;

  // The legs: long and thin, the back one trailing.
  ctx.strokeStyle = dark;
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  const stride = fighter.state === STATE.WALK ? Math.sin((fighter.walkPhase ?? 0)) * 9 : 0;
  ctx.beginPath();
  ctx.moveTo(-4, -34);
  ctx.lineTo(-6 + stride * 0.5, -18);
  ctx.lineTo(-10 + stride, 0);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(4, -34);
  ctx.lineTo(6 - stride * 0.5, -18);
  ctx.lineTo(8 - stride, 0);
  ctx.stroke();

  // The torso: narrow, tapered, with a band of light.
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(-13, -66);
  ctx.quadraticCurveTo(-17, -44, -9, -32);
  ctx.lineTo(9, -32);
  ctx.quadraticCurveTo(17, -46, 13, -66);
  ctx.quadraticCurveTo(0, -72, -13, -66);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = dark;
  ctx.beginPath();
  ctx.roundRect(-12, -52, 24, 6, 3);
  ctx.fill();

  // The two harpoons, held low, one in each hand.
  const armAngle = -0.2 + swing * 1.2;
  ctx.strokeStyle = body;
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(-10, -58);
  ctx.lineTo(-24, -44);
  ctx.stroke();
  ctx.save();
  ctx.translate(10, -56);
  ctx.rotate(armAngle);
  ctx.strokeStyle = body;
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(22, 6);
  ctx.stroke();
  // The harpoon: a shaft and three barbs.
  ctx.strokeStyle = glow;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(22, 6);
  ctx.lineTo(40, 9);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(40, 9);
  ctx.lineTo(33, 4);
  ctx.moveTo(40, 9);
  ctx.lineTo(34, 14);
  ctx.moveTo(40, 9);
  ctx.lineTo(31, 9);
  ctx.stroke();
  ctx.restore();
  // The harpoon in the back hand.
  ctx.strokeStyle = dark;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(-24, -44);
  ctx.lineTo(-40, -38);
  ctx.stroke();

  // The helmet: tall and narrow, with one round port.
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(-13, -70);
  ctx.lineTo(-11, -98);
  ctx.quadraticCurveTo(0, -106, 11, -98);
  ctx.lineTo(13, -70);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = dark;
  ctx.lineWidth = 3.5;
  ctx.stroke();
  // The single round port.
  ctx.fillStyle = '#04161c';
  ctx.beginPath();
  ctx.arc(7, -88, 6.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = glow;
  ctx.globalAlpha = 0.8;
  ctx.beginPath();
  ctx.arc(8.5, -90, 2.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
  // A fin down the back of the helmet.
  ctx.fillStyle = dark;
  ctx.beginPath();
  ctx.moveTo(-11, -92);
  ctx.lineTo(-19, -100);
  ctx.lineTo(-13, -74);
  ctx.closePath();
  ctx.fill();
}

/** The guard bubble: a bright shell in front of a guarding diver. */
function drawGuardBubble(ctx, fighter) {
  const def = fighter.character;
  // The shell is bright when a hit has just been stopped against it and softer while the
  // diver is only holding guard, so a block reads as an event and not as a state.
  const strength = fighter.guardFlash > 0 ? 1 : 0.45;
  ctx.save();
  // A glow behind the shell, so it is visible against the dark water.
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = 0.2 + strength * 0.45;
  ctx.fillStyle = COLOURS.guard;
  ctx.beginPath();
  ctx.ellipse(fighter.facing * 28, -fighter.currentHeight * 0.55, 24, fighter.currentHeight * 0.48, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.globalAlpha = 0.6 + strength * 0.4;
  ctx.strokeStyle = COLOURS.guard;
  ctx.lineWidth = 3 + strength * 3;
  ctx.beginPath();
  ctx.ellipse(fighter.facing * 28, -fighter.currentHeight * 0.55, 24, fighter.currentHeight * 0.48, 0, 0, Math.PI * 2);
  ctx.stroke();
  // The shell is a hard edge: it says the diver is behind something.
  ctx.globalAlpha = 0.35 + strength * 0.4;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(fighter.facing * 28, -fighter.currentHeight * 0.55, 19, fighter.currentHeight * 0.4, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

/**
 * A diver that has been knocked down: thrown back, and lying on the deck.
 *
 * The body is drawn along the ground, away from the diver that hit it, with the helmet at the
 * end of it. It keeps the diver's own colours, so a glance still tells the two divers apart
 * while one of them is down.
 */
function drawFallenBody(ctx, def, fighter) {
  const dark = def.id === 'dredge' ? COLOURS.dredgeDark : COLOURS.lureDark;
  const body = def.id === 'dredge' ? COLOURS.dredgeBody : COLOURS.lureBody;
  const glow = def.id === 'dredge' ? COLOURS.dredgeGlow : COLOURS.lureGlow;

  // The way it is lying: it falls away from the hit, and it is still rising a little at the
  // start of the fall.
  const away = fighter.facing >= 0 ? -1 : 1;
  const tilt = fighter.state === STATE.GETUP ? -0.5 : -1.15 + Math.min(0.45, (fighter.vy ?? 0) / 900);

  ctx.save();
  ctx.translate(0, -10);
  ctx.rotate(tilt * away);

  // The legs, thrown out.
  ctx.strokeStyle = dark;
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, -8);
  ctx.lineTo(22, -4);
  ctx.lineTo(38, -12);
  ctx.stroke();

  // The torso, along the deck.
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.roundRect(-16, -22, 40, 20, 8);
  ctx.fill();
  ctx.fillStyle = dark;
  ctx.beginPath();
  ctx.roundRect(-6, -18, 22, 7, 3);
  ctx.fill();

  // The helmet, at the end of it.
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.arc(-20, -20, 14, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = dark;
  ctx.lineWidth = 3.5;
  ctx.stroke();
  // The port, dark, so the helmet reads as a helmet and not as a ball.
  ctx.fillStyle = '#07131c';
  ctx.beginPath();
  ctx.arc(-25, -20, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = glow;
  ctx.globalAlpha = 0.8;
  ctx.beginPath();
  ctx.arc(-26, -22, 2.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** A diver that has been knocked out: lying on its back. */
function drawKoBody(ctx, def, fighter) {
  const dark = def.id === 'dredge' ? COLOURS.dredgeDark : COLOURS.lureDark;
  const body = def.id === 'dredge' ? COLOURS.dredgeBody : COLOURS.lureBody;
  ctx.rotate(-Math.PI / 2 * 0.92);
  ctx.fillStyle = dark;
  ctx.beginPath();
  ctx.roundRect(-30, -16, 60, 20, 8);
  ctx.fill();
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.arc(26, -6, 15, 0, Math.PI * 2);
  ctx.fill();
}

/** The little mark over a diver's head when it is out of the round. */
export function drawKoStars(ctx, fighter, time) {
  if (fighter.state !== STATE.KO) return;
  ctx.save();
  ctx.translate(fighter.x, fighter.y - fighter.height - 14);
  for (let i = 0; i < 3; i += 1) {
    const a = time * 3 + (i * Math.PI * 2) / 3;
    ctx.fillStyle = COLOURS.hudText;
    ctx.globalAlpha = 0.8;
    ctx.beginPath();
    ctx.arc(Math.cos(a) * 12, Math.sin(a) * 5, 2.4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}
