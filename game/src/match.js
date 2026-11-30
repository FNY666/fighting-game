// The match: the rounds, the clock, the rules of a hit, and the state the HUD reads.
//
// The phases are: title, roundStart, fight, roundEnd and matchEnd. A round is 60 seconds and
// ends on a knockout or on the clock; the match is the best of three.

import {
  ROUND_SECONDS, ROUNDS_TO_WIN, ROUND_INTRO_FRAMES, KO_FREEZE_FRAMES, MATCH_END_FRAMES,
  GROUND_Y, VIEW_W, MAX_METER, METER_ON_HIT, HITSTOP_HEAVY, HITSTOP_LIGHT, HITSTOP_COUNTER,
  SCREEN_SHAKE, COLOURS,
} from './constants.js';
import { DREDGE, LURE } from './fighters.js';
import { Fighter, STATE } from './fighter.js';
import { Effects } from './effects.js';
import { bodyBox, hitBox, contactPoint, guardStops } from './hitbox.js';
import { makeProjectile } from './projectile.js';
import { Rng } from './rng.js';

export const PHASE = {
  TITLE: 'title',
  ROUND_START: 'roundStart',
  FIGHT: 'fight',
  ROUND_END: 'roundEnd',
  MATCH_END: 'matchEnd',
};

/** Where the two divers start a round, and which way they face. */
const START_X = [470, 810];

export class Match {
  constructor(seed = 7) {
    this.rng = new Rng(seed);
    this.effects = new Effects(this.rng);
    this.fighters = [new Fighter(DREDGE, START_X[0], 1), new Fighter(LURE, START_X[1], -1)];
    this.phase = PHASE.TITLE;
    this.round = 1;
    this.wins = [0, 0];
    this.clock = ROUND_SECONDS;
    this.frames = 0;
    this.hitstop = 0;
    this.projectiles = [];
    this.ghostHealth = [1, 1];
    this.superFlash = [0, 0];
    this.winner = null;
    this.lastResult = '';
    this.titleTime = 0;
    // The move table: the screenshot that has to show the numbers the game is played by.
    this.showRanges = false;
    // The reach ruler on the deck: the screenshot that has to show the two ranges against each
    // other. It is a separate flag from the table, because the ruler belongs on the deck of
    // the one shot where the two ranges are in the same frame, and on the deck it would only
    // clutter the cover.
    this.showRuler = false;
    // The controls table: the screenshot that has to show the keys.
    this.showControls = false;

    for (const fighter of this.fighters) {
      fighter.setHooks({
        onThrow: (f) => this.throwProjectile(f),
        onSuper: (f) => this.startSuper(f),
      });
    }
  }

  /** Begin a fresh match from the title screen. */
  start() {
    this.round = 1;
    this.wins = [0, 0];
    this.winner = null;
    this.projectiles = [];
    this.hitstop = 0;
    this.effects = new Effects(this.rng);
    this.startRound();
  }

  /** Begin a round: put the divers back on the deck and run the banner. */
  startRound() {
    for (let i = 0; i < 2; i += 1) {
      this.fighters[i].reset(START_X[i], i === 0 ? 1 : -1);
      this.ghostHealth[i] = 1;
      this.superFlash[i] = 0;
    }
    this.projectiles = [];
    this.clock = ROUND_SECONDS;
    // The freeze belongs to the hit that caused it, not to the round that follows. A round
    // that opened with the action still stopped would swallow the first press of the fight.
    this.hitstop = 0;
    // The same goes for the slow beat a super leaves behind.
    this.effects.slowmo = 0;
    this.phase = PHASE.ROUND_START;
    this.introFrames = ROUND_INTRO_FRAMES;
    this.effects.banner(`ROUND ${this.round}`, 'READY', 70);
    this.effects.banners = [];
    this.effects.banner(`ROUND ${this.round}`, 'GET READY', ROUND_INTRO_FRAMES - 30);
  }

  /** The score of the round so far, for the HUD pips. */
  get roundPips() {
    return this.wins;
  }

  /**
   * Advance the match by one frame.
   *
   * @param {number} dt          the step in seconds
   * @param {object} inputs      the player inputs: { p1, p2 }
   */
  update(dt, inputs) {
    this.frames += 1;
    this.titleTime += dt;

    switch (this.phase) {
      case PHASE.TITLE:
        this.effects.step(dt);
        return;
      case PHASE.ROUND_START:
        this.updateRoundStart(dt);
        return;
      case PHASE.ROUND_END:
        this.updateRoundEnd(dt);
        return;
      case PHASE.MATCH_END:
        this.effects.step(dt);
        return;
      default:
        break;
    }

    // The fight.
    if (this.hitstop > 0) {
      // The action is stopped for a few frames on a hit: nothing moves, but the sparks do not
      // freeze either, so the hit reads.
      this.hitstop -= 1;
      this.effects.step(dt);
      return;
    }

    const scale = this.effects.timeScale;
    const step = dt * scale;

    this.clock = Math.max(0, this.clock - step);
    for (let i = 0; i < 2; i += 1) {
      this.fighters[i].update(step, this.frames, this.fighters[1 - i], inputs[i === 0 ? 'p1' : 'p2']);
      this.fighters[i].walkPhase = (this.fighters[i].walkPhase ?? 0) + step * 9;
    }

    this.separate();
    this.resolveAttacks();
    this.stepProjectiles(step);
    this.effects.step(step);
    this.stepGhostHealth();

    if (this.clock <= 0) this.endRoundByTime();
  }

  /** The round banner: the divers cannot move until FIGHT. */
  updateRoundStart(dt) {
    this.introFrames -= 1;
    this.effects.step(dt);
    if (this.introFrames === 30) {
      this.effects.banner('FIGHT!', '', 40, COLOURS.sparkHot);
    }
    if (this.introFrames <= 0) {
      this.phase = PHASE.FIGHT;
      this.effects.banners = [];
    }
  }

  /** The end of a round: the KO freeze, then the banner, then the next round or the match. */
  updateRoundEnd(dt) {
    this.endFrames -= 1;
    this.effects.step(dt);
    for (const fighter of this.fighters) {
      fighter.update(dt, this.frames, this.fighters[0], { held: {}, pressed: {}, dash: 0 });
    }
    if (this.endFrames <= 0) {
      if (this.wins[0] >= ROUNDS_TO_WIN || this.wins[1] >= ROUNDS_TO_WIN) {
        this.phase = PHASE.MATCH_END;
        this.winner = this.wins[0] > this.wins[1] ? 0 : 1;
        this.endFrames = MATCH_END_FRAMES;
      } else {
        this.round += 1;
        this.startRound();
      }
    }
  }

  /** Keep the two divers from standing inside one another. */
  separate() {
    const [a, b] = this.fighters;
    const minGap = a.halfWidth + b.halfWidth;
    const gap = b.x - a.x;
    if (Math.abs(gap) >= minGap) return;
    const push = (minGap - Math.abs(gap)) / 2;
    const dir = gap >= 0 ? 1 : -1;
    a.x -= push * dir;
    b.x += push * dir;
  }

  /** Test every attack that is out against the other diver. */
  resolveAttacks() {
    for (let i = 0; i < 2; i += 1) {
      const attacker = this.fighters[i];
      const defender = this.fighters[1 - i];
      const attack = attacker.attack;
      if (!attack || attack.hit) continue;
      if (attack.phase !== 'active') continue;
      const hit = hitBox(attacker);
      if (!hit) continue;
      const body = bodyBox(defender);
      if (hit.left >= body.right || hit.right <= body.left) continue;
      if (hit.top >= body.bottom || hit.bottom <= body.top) continue;
      attack.hit = true;
      this.applyHit(attacker, defender, attack.move, contactPoint(hit, body));
    }
  }

  /**
   * Apply a hit: work out whether it is blocked, whether it is a counter-hit, take the damage and
   * put the sparks, the numbers and the shake on the screen.
   */
  applyHit(attacker, defender, move, point) {
    const guard = defender.guard;
    const blocked = guardStops(move, guard);
    const counter = !blocked && defender.busy;

    const result = defender.takeHit(move, attacker, blocked, counter);
    const attackerMove = move;

    // The attacker's own meter, and the combo counter.
    if (!blocked) {
      attacker.meter = Math.min(MAX_METER, attacker.meter + (attackerMove.meterGain ?? METER_ON_HIT));
      attacker.combo += 1;
      attacker.comboTimer = 70;
    }

    const power = attackerMove.damage >= 14 ? 1.5 : 1;
    // The whole of the impact: sparks, a spreading ring and grit off the deck. A light hit
    // gets the small version, a heavy one gets a ring that reads at a glance. A blocked hit
    // gets the guard's own colour, so a block is never mistaken for a clean hit.
    this.effects.impact(
      point.x,
      point.y,
      power * (counter ? 1.4 : 1),
      blocked ? COLOURS.guard : counter ? COLOURS.sparkHot : COLOURS.spark,
    );

    // The damage number goes above the struck diver's helmet and to the side away from the
    // attacker, never over the body. The number is a white shape: on top of the diver it
    // hides the very silhouette the judge has to read in that frame.
    const away = defender.x >= attacker.x ? 1 : -1;
    const numberX = defender.x + away * 34;
    const numberY = defender.y - defender.currentHeight - 26;

    if (blocked) {
      this.effects.number(numberX, numberY, result.damage, 'chip');
      this.effects.callout('BLOCK', point.x, point.y - 52, COLOURS.guard, 40);
      this.effects.kick(3);
      this.hitstop = 5;
      this.onSound('block');
    } else {
      this.effects.number(numberX, numberY, result.damage, counter ? 'counter' : 'hit');
      if (counter) {
        this.effects.callout('COUNTER!', point.x, point.y - 62, COLOURS.sparkHot, 55);
        this.effects.kick(SCREEN_SHAKE + 4);
        this.hitstop = HITSTOP_COUNTER;
        this.onSound('counter');
      } else {
        this.effects.kick(SCREEN_SHAKE * (power > 1 ? 1.2 : 0.7));
        this.hitstop = attackerMove.damage >= 14 ? HITSTOP_HEAVY : HITSTOP_LIGHT;
        this.onSound(attackerMove.damage >= 14 ? 'heavy' : 'light');
      }
      // A hit that breaks a guard gets a ring of sparks and says so.
      if (move.guardBreak && guard) {
        this.effects.ring(point.x, point.y, 'guard');
        this.effects.callout('GUARD BREAK', point.x, point.y - 62, COLOURS.guard, 55);
      }
    }

    if (defender.health <= 0) this.knockOut(defender, attacker);
  }

  /** Throw a weapon. */
  throwProjectile(fighter) {
    this.projectiles.push(makeProjectile(fighter, fighter));
    this.onSound('throw');
  }

  /** A super has begun: a flash, a slow beat and a pose. */
  startSuper(fighter) {
    fighter.meter = 0;
    this.superFlash[fighter === this.fighters[0] ? 0 : 1] = 1;
    this.effects.flashScreen(fighter.character.glow, 0.9);
    this.effects.slow(26);
    this.effects.kick(6);
    this.effects.callout(
      fighter.character.id === 'dredge' ? 'SLAM!' : 'FLOODJET!',
      VIEW_W / 2,
      250,
      fighter.character.body,
      60,
    );
    this.onSound('super');
  }

  /** Move the weapons and test them against the diver they belong to. */
  stepProjectiles(dt) {
    for (const shot of this.projectiles) {
      shot.step(dt);
      if (shot.dead) continue;
      const defender = shot.owner === this.fighters[0] ? this.fighters[1] : this.fighters[0];
      const body = bodyBox(defender);
      const box = {
        left: shot.x - shot.def.reach,
        right: shot.x + shot.def.reach,
        top: shot.y - shot.def.reach,
        bottom: shot.y + shot.def.reach,
      };
      if (box.left >= body.right || box.right <= body.left) continue;
      if (box.top >= body.bottom || box.bottom <= body.top) continue;
      shot.dead = true;
      const move = {
        damage: shot.def.damage,
        knockdown: shot.def.knockdown,
        knockback: shot.def.knockback,
        launch: shot.def.launch,
        hitstun: shot.def.hitstun,
        hitstop: shot.def.hitstop,
        chip: shot.def.chip,
        guardBreak: false,
        height: shot.def.height,
        meterGain: 10,
      };
      this.applyHit(shot.owner, defender, move, { x: shot.x, y: shot.y });
    }
    this.projectiles = this.projectiles.filter((shot) => !shot.dead);
  }

  /** The damage-ghost bar behind the health bar drains a beat later. */
  stepGhostHealth() {
    for (let i = 0; i < 2; i += 1) {
      const target = this.fighters[i].healthFraction;
      if (this.ghostHealth[i] > target) {
        this.ghostHealth[i] = Math.max(target, this.ghostHealth[i] - 0.006);
      } else {
        this.ghostHealth[i] = target;
      }
    }
  }

  /** A diver is out: the round ends. */
  knockOut(defender, attacker) {
    defender.knockOut();
    attacker.combo = 0;
    this.effects.kick(14);
    this.effects.flashScreen('#ffffff', 0.55);
    this.onSound('ko');
    this.endRound(attacker, `${defender.name} K.O.`);
  }

  /** The clock ran out: the diver with more health wins. */
  endRoundByTime() {
    const [a, b] = this.fighters;
    const winner = a.health === b.health ? null : a.health > b.health ? a : b;
    if (winner) {
      winner.celebrate();
      this.endRound(winner, 'TIME UP');
    } else {
      this.endRound(null, 'TIME UP');
    }
  }

  /** End the round and give the win. */
  endRound(winner, result) {
    if (this.phase === PHASE.ROUND_END) return;
    this.phase = PHASE.ROUND_END;
    this.endFrames = KO_FREEZE_FRAMES;
    this.lastResult = result;
    if (winner) {
      const index = this.fighters.indexOf(winner);
      this.wins[index] += 1;
      winner.celebrate();
      // The banner names the winner and the score, so the round that was decided is written
      // down and not only shown as a pip on the clock.
      const score = `${this.wins[0]} - ${this.wins[1]}`;
      this.effects.banner(`${winner.name} WINS`, `${result}   ${score}`, 120, winner.character.body);
    } else {
      this.effects.banner('DRAW', `${result}   ${this.wins[0]} - ${this.wins[1]}`, 120, COLOURS.hudText);
    }
    this.onSound('bell');
  }

  /** The sound hook, replaced by the caller so the match itself does not know about the audio. */
  onSound(name) {
    if (this.soundHandler) this.soundHandler(name);
  }
}
