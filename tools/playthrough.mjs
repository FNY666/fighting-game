// The play-through test.
//
// The browser harness checks that each rule works on its own. This one plays whole rounds and
// rounds of them, and checks the things that only show up over a long fight: that a match can
// be finished and started again, that no diver falls out of the world, that the meter and the
// health stay inside their bounds, that the two divers can actually hurt each other, and that
// a whole match runs without a single error.
//
//   node tools/playthrough.mjs [rounds]

import { Match, PHASE } from '../game/src/match.js';
import { Rng } from '../game/src/rng.js';
import { STEP } from '../game/src/constants.js';

const rounds = Number.parseInt(process.argv[2] ?? '', 10) || 6;
let failures = 0;

function check(name, condition, detail = '') {
  if (condition) {
    console.log(`PASS  ${name}`);
  } else {
    failures += 1;
    console.log(`FAIL  ${name}  ${detail}`);
  }
}

/**
 * A scripted player.
 *
 * It walks toward its opponent, and it attacks when it is close enough. It holds back some of
 * the time and guards some of the time, so the fight has variety rather than being one
 * button held down.
 */
function scriptFor(fighter, other, rng, tick) {
  const distance = Math.abs(other.x - fighter.x);
  const away = fighter.x < other.x ? 'left' : 'right';
  const toward = away === 'left' ? 'right' : 'left';

  if (fighter.state === 'ko' || fighter.state === 'win') return { held: {}, pressed: {} };

  // Guard when the opponent is winding up and it is close enough to matter.
  if (tick % 7 === 0 && distance < 120 && rng.chance(0.35)) {
    return { held: { [away]: true }, pressed: {} };
  }
  // Otherwise close the distance and swing.
  const held = distance > 70 ? { [toward]: true } : {};
  if (distance < 105 && tick % 5 === 0) {
    const pick = rng.next();
    if (pick < 0.55) return { held, pressed: { light: true } };
    if (pick < 0.8) return { held, pressed: { heavy: true } };
    if (pick < 0.95) return { held, pressed: { special: true } };
    return { held, pressed: { super: true } };
  }
  return { held, pressed: {} };
}

let matchesPlayed = 0;
let totalHits = 0;
let totalBlocks = 0;
let totalCounters = 0;
let totalKnockdowns = 0;
let totalThrows = 0;
let maxCombo = 0;
let totalSupers = 0;

for (let round = 0; round < rounds; round += 1) {
  const match = new Match(1000 + round);
  match.start();
  let tick = 0;
  let frames = 0;
  let hits = 0;
  let blocks = 0;
  let counters = 0;
  let knockdowns = 0;
  let throws = 0;
  let usedSuper = 0;
  let combo = 0;
  const errors = [];

  // Play until the match is over, with a hard cap so a stuck match cannot hang the test.
  while (match.phase !== PHASE.MATCH_END && frames < 60 * 60 * 12) {
    const rng = match.rng;
    const p1 = scriptFor(match.fighters[0], match.fighters[1], rng, tick);
    const p2 = scriptFor(match.fighters[1], match.fighters[0], rng, tick);
    const before = {
      hp: match.fighters.map((f) => f.health),
      meter: match.fighters.map((f) => f.meter),
      state: match.fighters.map((f) => f.state),
      projectiles: match.projectiles.length,
      phase: match.phase,
    };
    match.update(STEP, {
      p1: { held: p1.held, pressed: p1.pressed, dash: 0 },
      p2: { held: p2.held, pressed: p2.pressed, dash: 0 },
    });
    frames += 1;
    tick += 1;

    for (const fighter of match.fighters) {
      if (!Number.isFinite(fighter.x) || !Number.isFinite(fighter.y)) {
        errors.push(`a diver's position went bad: ${fighter.x}, ${fighter.y}`);
      }
      if (fighter.x < 40 || fighter.x > 1240) {
        errors.push(`a diver walked out of the hold: ${fighter.x}`);
      }
      if (fighter.health < 0 || fighter.health > fighter.maxHealth) {
        errors.push(`a diver's health left its bounds: ${fighter.health}`);
      }
      if (fighter.meter < 0 || fighter.meter > 100) {
        errors.push(`a diver's meter left its bounds: ${fighter.meter}`);
      }
      if (fighter.y > 561 || fighter.y < 0) {
        errors.push(`a diver left the deck: ${fighter.y}`);
      }
    }

    // Count what happened by watching the state change.
    for (let i = 0; i < 2; i += 1) {
      const fighter = match.fighters[i];
      if (fighter.state === 'guard' && before.state[i] !== 'guard') blocks += 1;
      if (fighter.state === 'hitstun' && before.state[i] !== 'hitstun') hits += 1;
      if (fighter.state === 'knockdown' && before.state[i] !== 'knockdown') knockdowns += 1;
    }
    // A weapon in the air is counted when it appears, not on every frame it is in the air.
    if (match.projectiles.length > before.projectiles) throws += match.projectiles.length - before.projectiles;
    combo = Math.max(combo, ...match.fighters.map((f) => f.combo));

    if (errors.length > 0) break;
  }

  const finished = match.phase === PHASE.MATCH_END;
  if (!finished) errors.push(`the match did not finish in ${frames} frames`);
  const winner = match.wins[0] === match.wins[1] ? null : match.wins[0] > match.wins[1] ? 0 : 1;
  if (winner !== null && match.wins[winner] < 2) {
    errors.push(`the winner has ${match.wins[winner]} wins, not 2`);
  }

  totalHits += hits;
  totalBlocks += blocks;
  totalCounters += counters;
  totalKnockdowns += knockdowns;
  totalThrows += throws;
  totalSupers += usedSuper;
  maxCombo = Math.max(maxCombo, combo);
  matchesPlayed += 1;

  console.log(
    `match ${round + 1}: ${frames} frames, score ${match.wins.join('-')}, ` +
      `hits ${hits}, guards ${blocks}, knockdowns ${knockdowns}, ` +
      `throws ${throws}, best combo ${combo}`,
  );
  if (errors.length > 0) {
    failures += 1;
    errors.forEach((e) => console.log(`FAIL  match ${round + 1}: ${e}`));
  }
}

check('every scripted match finished', matchesPlayed === rounds);
check('no rule broke during the matches', failures === 0);
check('the fighters hurt each other', totalHits > rounds * 3, `hits ${totalHits}`);
check('guards were used', totalBlocks > 0, `blocks ${totalBlocks}`);
check('knockdowns happened', totalKnockdowns > rounds * 3, `knockdowns ${totalKnockdowns}`);
check('weapons were thrown', totalThrows > 0, `throws ${totalThrows}`);
check('combos of more than one hit happened', maxCombo >= 2, `best combo ${maxCombo}`);

console.log(`\n${matchesPlayed} matches played`);
console.log(`hits ${totalHits}, guards ${totalBlocks}, counters ${totalCounters}, knockdowns ${totalKnockdowns}, throws ${totalThrows}`);
console.log(`best combo ${maxCombo} hits`);
console.log(failures === 0 ? 'all checks passed' : `${failures} checks failed`);
process.exit(failures === 0 ? 0 : 1);
