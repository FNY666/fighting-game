// Headless tests for the parts of the game that need no canvas: the move tables, the collision
// rules and the state machine of the match.
//
//   node test/headless.test.mjs
//
// The test imports the game's own modules straight from game/src, so it tests the shipped code.

import assert from 'node:assert/strict';
import { MOVES, PROJECTILES, moveFor } from '../game/src/moves.js';
import { DREDGE, LURE } from '../game/src/fighters.js';
import { Fighter, STATE } from '../game/src/fighter.js';
import { Match, PHASE } from '../game/src/match.js';
import { bodyBox, hitBox, guardStops, overlaps } from '../game/src/hitbox.js';
import { Rng } from '../game/src/rng.js';
import { ROUND_SECONDS, ROUNDS_TO_WIN, MAX_METER } from '../game/src/constants.js';

let passed = 0;
let failed = 0;

function test(name, fn) {
  try {
    fn();
    passed += 1;
    console.log(`PASS  ${name}`);
  } catch (error) {
    failed += 1;
    console.log(`FAIL  ${name}\n      ${error.message}`);
  }
}

/** An input object with nothing held and nothing pressed. */
const idle = { held: {}, pressed: {}, dash: 0 };

/** A match with the stage left out: the tests do not draw anything. */
function makeMatch(seed = 7) {
  const match = new Match(seed);
  match.effects.stage = null;
  return match;
}

test('every move has a table for both divers', () => {
  for (const name of Object.keys(MOVES)) {
    for (const character of [DREDGE, LURE]) {
      const move = moveFor(name, character.id);
      assert.ok(move.reach >= 0, `${name}/${character.id} reach`);
      assert.ok(move.damage > 0, `${name}/${character.id} damage`);
      assert.ok(move.startup >= 1, `${name}/${character.id} startup`);
      assert.ok(move.recovery >= 1, `${name}/${character.id} recovery`);
    }
  }
});

test('the light string is longer and slower for the heavy diver', () => {
  assert.ok(MOVES.light1.dredge.reach > MOVES.light1.lure.reach);
  assert.ok(MOVES.light1.dredge.startup >= MOVES.light1.lure.startup);
  assert.ok(MOVES.light1.dredge.recovery >= MOVES.light1.lure.recovery);
  assert.ok(MOVES.heavy.dredge.reach > MOVES.heavy.lure.reach);
  assert.ok(MOVES.heavy.dredge.damage > MOVES.heavy.lure.damage);
});

test('the heavy reaches further than the light for both divers', () => {
  for (const character of [DREDGE, LURE]) {
    assert.ok(MOVES.heavy[character.id].reach > MOVES.light1[character.id].reach * 2);
  }
});

test('the divers have the numbers the design calls for', () => {
  assert.equal(DREDGE.health, 140);
  assert.equal(LURE.health, 100);
  assert.equal(DREDGE.walkSpeed, 130);
  assert.equal(LURE.walkSpeed, 175);
  assert.ok(DREDGE.weight > LURE.weight);
});

test('the projectile tables give the heavy a slower weapon', () => {
  assert.ok(PROJECTILES.dredge.speed < PROJECTILES.lure.speed);
  assert.ok(PROJECTILES.dredge.gravity > 0);
  assert.equal(PROJECTILES.lure.gravity, 0);
});

test('a guard stops a mid attack, a low guard stops a sweep and a high guard stops an overhead', () => {
  const mid = MOVES.light1.dredge;
  const low = MOVES.sweep.dredge;
  const over = MOVES.airLight.dredge;
  assert.equal(guardStops(mid, 'high'), true);
  assert.equal(guardStops(mid, 'low'), true);
  assert.equal(guardStops(low, 'low'), true);
  assert.equal(guardStops(low, 'high'), false);
  assert.equal(guardStops(over, 'high'), true);
  assert.equal(guardStops(over, 'low'), false);
  assert.equal(guardStops(mid, null), false);
});

test('a guard-breaking move goes through a guard', () => {
  assert.equal(guardStops(MOVES.heavy.dredge, 'high'), false);
  assert.equal(guardStops(MOVES.super.lure, 'low'), false);
});

test('two bodies that overlap are found', () => {
  const a = { left: 0, right: 10, top: 0, bottom: 10 };
  const b = { left: 5, right: 15, top: 5, bottom: 15 };
  const c = { left: 20, right: 30, top: 0, bottom: 10 };
  assert.equal(overlaps(a, b), true);
  assert.equal(overlaps(a, c), false);
});

test('a fighter that is idle has no hitbox and a fighter that is swinging has one', () => {
  const fighter = new Fighter(DREDGE, 400, 1);
  assert.equal(hitBox(fighter), null);
  fighter.startMove('light1', 0);
  fighter.attack.phase = 'active';
  fighter.attack.frame = MOVES.light1.dredge.startup;
  const hit = hitBox(fighter);
  assert.ok(hit, 'a hitbox');
  assert.ok(hit.right > fighter.x, 'the hitbox is in front of the diver');
});

test('a light attack damages the other diver and fills the meter', () => {
  const match = makeMatch();
  match.phase = PHASE.FIGHT;
  match.fighters[0].x = 600;
  match.fighters[1].x = 630;
  match.fighters[0].startMove('light1', 0);
  const before = match.fighters[1].health;
  for (let i = 0; i < 6; i += 1) match.update(1 / 60, { p1: idle, p2: idle });
  assert.ok(match.fighters[1].health < before, 'the health fell');
  assert.ok(match.fighters[0].meter > 0, 'the meter filled');
});

test('a guarded diver only takes chip damage', () => {
  const match = makeMatch();
  match.phase = PHASE.FIGHT;
  match.fighters[0].x = 600;
  match.fighters[1].x = 630;
  // The diver on the right holds away from the one on the left, which is to the right.
  match.fighters[1].state = STATE.GUARD;
  const before = match.fighters[1].health;
  match.fighters[0].startMove('light1', 0);
  for (let i = 0; i < 6; i += 1) {
    match.update(1 / 60, { p1: idle, p2: { held: { right: true }, pressed: {}, dash: 0 } });
  }
  const lost = before - match.fighters[1].health;
  assert.ok(lost > 0 && lost <= 3, `chip damage was ${lost}`);
});

test('a knockout ends the round and gives the win', () => {
  const match = makeMatch();
  match.phase = PHASE.FIGHT;
  match.fighters[0].x = 600;
  match.fighters[1].x = 630;
  match.fighters[1].health = 4;
  match.fighters[0].startMove('heavy', 0);
  for (let i = 0; i < 40; i += 1) match.update(1 / 60, { p1: idle, p2: idle });
  assert.equal(match.phase, PHASE.ROUND_END);
  assert.equal(match.wins[0], 1);
  assert.equal(match.fighters[1].state, STATE.KO);
});

test('the match ends after two rounds won', () => {
  const match = makeMatch();
  match.wins = [1, 1];
  match.phase = PHASE.FIGHT;
  match.fighters[0].x = 600;
  match.fighters[1].x = 630;
  match.fighters[1].health = 4;
  match.fighters[0].startMove('heavy', 0);
  for (let i = 0; i < 200; i += 1) match.update(1 / 60, { p1: idle, p2: idle });
  assert.equal(match.phase, PHASE.MATCH_END);
  assert.equal(match.winner, 0);
});

test('the clock runs down and the round ends on time', () => {
  const match = makeMatch();
  match.phase = PHASE.FIGHT;
  match.clock = 0.5;
  match.fighters[0].health = 100;
  match.fighters[1].health = 40;
  for (let i = 0; i < 60; i += 1) match.update(1 / 60, { p1: idle, p2: idle });
  assert.equal(match.phase, PHASE.ROUND_END);
  assert.equal(match.wins[0], 1);
  assert.equal(match.lastResult, 'TIME UP');
});

test('a round is 60 seconds and the match is the best of three', () => {
  assert.equal(ROUND_SECONDS, 60);
  assert.equal(ROUNDS_TO_WIN, 2);
});

test('the super costs the whole meter and cannot come out without it', () => {
  const match = makeMatch();
  match.phase = PHASE.FIGHT;
  match.fighters[0].x = 600;
  match.fighters[1].x = 630;
  match.fighters[0].meter = 0;
  match.update(1 / 60, { p1: { held: {}, pressed: { super: true }, dash: 0 }, p2: idle });
  assert.equal(match.fighters[0].attack, null, 'no super without meter');
  match.fighters[0].meter = MAX_METER;
  match.update(1 / 60, { p1: { held: {}, pressed: { super: true }, dash: 0 }, p2: idle });
  assert.ok(match.fighters[0].attack, 'the super came out');
  assert.equal(match.fighters[0].meter, 0, 'the meter was spent');
});

test('a special throws a weapon that flies and then dies', () => {
  const match = makeMatch();
  match.phase = PHASE.FIGHT;
  match.fighters[0].x = 400;
  match.fighters[1].x = 900;
  match.fighters[0].startMove('special', 0);
  for (let i = 0; i < 20; i += 1) match.update(1 / 60, { p1: idle, p2: idle });
  assert.ok(match.projectiles.length > 0, 'a weapon is in flight');
  for (let i = 0; i < 200; i += 1) match.update(1 / 60, { p1: idle, p2: idle });
  assert.equal(match.projectiles.length, 0, 'the weapon is gone');
});

test('a counter-hit does more damage than a clean hit', () => {
  const match = makeMatch();
  match.phase = PHASE.FIGHT;
  match.fighters[0].x = 600;
  match.fighters[1].x = 630;
  // The defender is mid-move, so the hit is a counter.
  match.fighters[1].startMove('heavy', 0);
  const before = match.fighters[1].health;
  match.fighters[0].startMove('light1', 0);
  for (let i = 0; i < 8; i += 1) match.update(1 / 60, { p1: idle, p2: idle });
  const lost = before - match.fighters[1].health;
  assert.ok(lost > MOVES.light1.dredge.damage, `the counter did ${lost}`);
});

test('the same seed gives the same random sequence', () => {
  const a = new Rng(42);
  const b = new Rng(42);
  for (let i = 0; i < 50; i += 1) assert.equal(a.next(), b.next());
});

test('a fighter walks at its own speed', () => {
  const fighter = new Fighter(DREDGE, 400, 1);
  const start = fighter.x;
  for (let i = 0; i < 30; i += 1) {
    fighter.update(1 / 60, i, { x: 900, halfWidth: 26, state: STATE.IDLE }, {
      held: { right: true },
      pressed: {},
      dash: 0,
    });
  }
  assert.ok(fighter.x - start > 55 && fighter.x - start < 75, `walked ${fighter.x - start}`);
});

test('the divers cannot walk out of the hold', () => {
  const fighter = new Fighter(DREDGE, 100, -1);
  for (let i = 0; i < 120; i += 1) {
    fighter.update(1 / 60, i, { x: 900, halfWidth: 26, state: STATE.IDLE }, {
      held: { left: true },
      pressed: {},
      dash: 0,
    });
  }
  assert.ok(fighter.x >= 70, `stopped at ${fighter.x}`);
});

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exitCode = 1;
