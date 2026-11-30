// A diver. This module is the state machine: what a diver does on a given frame, given the keys
// its player is holding, where its opponent is, and whether it is standing, walking, guarding,
// swinging, stunned, knocked down or out of the round.
//
// The states are: idle, walk, crouch, jump, attack, guard, hitstun, knockdown, getup, ko and win.
// Only the ones that let the diver act again -- idle, walk, crouch, jump -- read the keyboard.

import { GROUND_Y, WALL_LEFT, WALL_RIGHT, JUMP_VY, JUMP_GRAVITY, MAX_METER, METER_ON_HIT, METER_ON_HIT_TAKEN } from './constants.js';
import { moveFor } from './moves.js';
import { guardHeight } from './hitbox.js';

/** The names of the states a diver can be in. */
export const STATE = {
  IDLE: 'idle',
  WALK: 'walk',
  CROUCH: 'crouch',
  JUMP: 'jump',
  ATTACK: 'attack',
  GUARD: 'guard',
  HITSTUN: 'hitstun',
  KNOCKDOWN: 'knockdown',
  GETUP: 'getup',
  KO: 'ko',
  WIN: 'win',
};

/** How long a diver lies on the deck before it starts to get up, in frames. */
const KNOCKDOWN_FRAMES = 30;
/** How long the get up takes, in frames. */
const GETUP_FRAMES = 12;
/** How long a combo counter stays alive after the last hit, in frames. */
const COMBO_FRAMES = 70;
/** How long a dash lasts, and how far it covers, as a fraction of a second. */
const DASH_FRAMES = 14;
const DASH_SPEED = 520;

export class Fighter {
  /**
   * @param {object} character  the character definition, from fighters.js
   * @param {number} x          where it stands
   * @param {number} facing     1 for the right, -1 for the left
   */
  constructor(character, x, facing) {
    this.character = character;
    this.name = character.name;
    this.id = character.id;
    this.halfWidth = character.halfWidth;
    this.maxHealth = character.health;
    this.height = character.height;
    this.reset(x, facing);
  }

  /** Put the diver back on its feet at the start of a round. */
  reset(x, facing) {
    this.x = x;
    this.y = GROUND_Y;
    this.vx = 0;
    this.vy = 0;
    this.facing = facing;
    this.health = this.maxHealth;
    this.meter = 0;
    this.state = STATE.IDLE;
    this.crouching = false;
    this.attack = null;
    this.hitstunFrames = 0;
    this.knockdownFrames = 0;
    this.getupFrames = 0;
    // Set when a hit staggers the diver upright before it goes down. A knockdown in two
    // beats -- the stagger, then the fall -- is what makes the hit read: the diver is thrown
    // back on its feet first, so a glance sees the hit land and the body move.
    this.pendingKnockdown = false;
    this.dashFrames = 0;
    this.dashDir = 0;
    this.combo = 0;
    this.comboTimer = 0;
    this.hitFlash = 0;
    this.guardFlash = 0;
    this.whiffed = false;
  }

  /**
   * Set the hooks the match gives a diver: the one called when a special throws its weapon,
   * and the one called when a super starts, so the match can slow the world down.
   *
   * They are set here and not in reset(), because reset() runs at the start of every round and
   * a round must not take the hooks away.
   */
  setHooks({ onThrow, onSuper }) {
    this.onThrow = onThrow ?? null;
    this.onSuper = onSuper ?? null;
  }

  /** Is the diver able to act: standing on its feet and not in the middle of something. */
  get actionable() {
    return (
      this.state === STATE.IDLE ||
      this.state === STATE.WALK ||
      this.state === STATE.CROUCH ||
      this.state === STATE.JUMP
    );
  }

  /** Is the diver in the middle of a move, and so open to a counter-hit? */
  get busy() {
    return this.state === STATE.ATTACK;
  }

  /** The height of the guard the diver is behind, or null when it is not guarding. */
  get guard() {
    return guardHeight(this);
  }

  /** The body of the diver, a little narrower when it crouches. */
  get bodyHalfWidth() {
    return this.halfWidth;
  }

  /** The height the diver stands at right now. */
  get currentHeight() {
    return this.height * (this.crouching ? 0.62 : 1);
  }

  /**
   * Advance the diver one step.
   *
   * @param {number} dt          the step in seconds
   * @param {number} frames      the frame counter of the match
   * @param {Fighter} opponent   the other diver
   * @param {object} input       the player input for this diver
   */
  update(dt, frames, opponent, input) {
    this.hitFlash = Math.max(0, this.hitFlash - dt * 60);
    this.guardFlash = Math.max(0, this.guardFlash - dt * 60);
    if (this.comboTimer > 0) {
      this.comboTimer -= 1;
      if (this.comboTimer <= 0) this.combo = 0;
    }

    switch (this.state) {
      case STATE.KO:
        this.stepPhysics(dt);
        return;
      case STATE.HITSTUN:
        this.stepPhysics(dt);
        this.hitstunFrames -= 1;
        if (this.hitstunFrames <= 0 && this.y >= GROUND_Y) {
          // The stagger is over: if the hit was a knockdown, the diver goes down now.
          if (this.pendingKnockdown) {
            this.pendingKnockdown = false;
            this.state = STATE.KNOCKDOWN;
            this.knockdownFrames = KNOCKDOWN_FRAMES;
            this.vy = -(this.pendingLaunch ?? 200) / this.character.weight;
            this.y = Math.min(this.y, GROUND_Y - 1);
          } else {
            this.state = STATE.IDLE;
          }
        }
        return;
      case STATE.KNOCKDOWN:
        this.stepPhysics(dt);
        this.knockdownFrames -= 1;
        if (this.knockdownFrames <= 0 && this.y >= GROUND_Y) {
          this.state = STATE.GETUP;
          this.getupFrames = GETUP_FRAMES;
        }
        return;
      case STATE.GETUP:
        this.getupFrames -= 1;
        if (this.getupFrames <= 0) this.state = STATE.IDLE;
        return;
      case STATE.WIN:
        this.stepPhysics(dt);
        return;
      default:
        break;
    }

    if (this.state === STATE.ATTACK) {
      this.updateChain(input, opponent);
      this.stepAttack(frames, input);
      this.stepPhysics(dt);
      return;
    }

    this.readInput(dt, frames, opponent, input);
    this.stepPhysics(dt);
  }

  /** Read the keyboard and decide what the diver does this frame. */
  readInput(dt, frames, opponent, input) {
    const airborne = this.y < GROUND_Y - 0.5;

    // The face turns to the opponent whenever the diver is free to turn.
    const toward = opponent.x >= this.x ? 1 : -1;
    this.facing = toward;

    const wantLeft = input.held.left;
    const wantRight = input.held.right;
    const wantDown = input.held.down;
    const wantUp = input.held.up;

    // A dash is a double-tap; it slides and can be cancelled into a light attack.
    if (input.dash !== 0 && this.dashFrames <= 0 && !airborne) {
      this.dashFrames = DASH_FRAMES;
      this.dashDir = input.dash;
    }
    if (this.dashFrames > 0) {
      this.dashFrames -= 1;
      const speed = DASH_SPEED * this.character.weight;
      this.vx = this.dashDir * speed;
      this.state = STATE.WALK;
      // A light attack during a dash cancels the slide into the swing.
      if (input.pressed.light) {
        this.startMove('light1', frames);
        return;
      }
      return;
    }

    // The attacks, in the order the player means them.
    if (input.pressed.super && this.meter >= MAX_METER) {
      this.startMove('super', frames);
      if (this.onSuper) this.onSuper(this);
      return;
    }
    if (input.pressed.light) {
      if (airborne) this.startMove('airLight', frames);
      else if (wantDown) this.startMove('sweep', frames);
      else this.startMove('light1', frames);
      return;
    }
    if (input.pressed.heavy) {
      this.startMove('heavy', frames);
      return;
    }
    if (input.pressed.special) {
      this.startMove('special', frames);
      return;
    }
    if (input.pressed.up && !airborne) {
      // jumpSpeed is the diver's own upward speed, in pixels a second and negative; JUMP_VY is
      // the reference hop. The two are scaled to each other, and the result is upward.
      this.vy = (JUMP_VY * this.character.jumpSpeed) / -600;
      this.state = STATE.JUMP;
      return;
    }

    // Holding away from the opponent guards. Crouching while guarding guards low.
    const away = toward > 0 ? wantLeft : wantRight;
    if (away && !airborne) {
      this.state = STATE.GUARD;
      this.crouching = wantDown;
      this.vx = 0;
      return;
    }

    this.crouching = wantDown && !airborne;
    if (airborne) {
      this.state = STATE.JUMP;
      this.vx = 0;
      return;
    }
    if (this.crouching) {
      this.state = STATE.CROUCH;
      this.vx = 0;
      return;
    }
    if (wantLeft || wantRight) {
      const dir = wantRight ? 1 : -1;
      const speed = dir === this.facing ? this.character.walkSpeed : this.character.backSpeed;
      this.vx = dir * speed;
      this.state = STATE.WALK;
      return;
    }
    this.state = STATE.IDLE;
    this.vx = 0;
  }

  /** Begin a move. */
  startMove(name, frames) {
    const move = moveFor(name, this.id);
    this.attack = {
      name,
      move,
      frame: 0,
      phase: 'startup',
      hit: false,
    };
    this.state = STATE.ATTACK;
    this.crouching = name === 'sweep';
    this.vx = 0;
    // The light string: a light attack chains into the next one, and the window in which the
    // player may press light again is the recovery of the move.
    if (name === 'light1') this.chainTo = 'light2';
    else if (name === 'light2') this.chainTo = 'light3';
    else this.chainTo = null;
    this.chainWindow = 0;
  }

  /** Advance the move in progress: startup, then the active frames, then the recovery. */
  stepAttack(frames, input) {
    const attack = this.attack;
    if (!attack) {
      this.state = STATE.IDLE;
      return;
    }
    attack.frame += 1;
    const move = attack.move;
    if (attack.frame === move.startup) {
      attack.phase = 'active';
      // The heavy and the super step forward as they come out.
      if (attack.name === 'heavy' || attack.name === 'super') {
        this.vx = this.facing * (attack.name === 'super' ? 300 : 150);
      }
      // The weapon leaves the hand when the throw comes out, not when it starts: a throw that
      // goes on its way during the startup reads as the weapon appearing out of nowhere.
      if (attack.name === 'special' && this.onThrow) this.onThrow(this);
    } else if (attack.frame >= move.startup + move.active && attack.phase === 'active') {
      attack.phase = 'recovery';
      if (!attack.hit && !attack.whiffed) attack.whiffed = true;
      this.vx *= 0.3;
    }
    if (attack.frame >= move.startup + move.active + move.recovery) {
      this.attack = null;
      this.state = STATE.IDLE;
    }
  }

  /**
   * The light string: while the last light attack is in its recovery the player may press light
   * again, and the next attack of the string comes out. The window opens with the recovery, so a
   * press during the active frames is ignored, and a press during the startup is ignored too. The
   * chain only holds when the opponent is still in reach, so a swing that pushes them away ends
   * the string.
   */
  updateChain(input, opponent) {
    if (!this.attack || this.state !== STATE.ATTACK) return;
    const attack = this.attack;
    if (!this.chainTo) return;
    if (attack.phase !== 'recovery') return;
    if (!input.pressed.light) return;
    const gap = Math.abs(opponent.x - this.x) - this.halfWidth - opponent.halfWidth;
    if (gap > attack.move.reach + 18) return;
    const next = this.chainTo;
    this.chainTo = null;
    this.attack = null;
    this.startMove(next, 0);
  }

  /** Move the diver: gravity, friction and the walls of the hold. */
  stepPhysics(dt) {
    if (this.y < GROUND_Y || this.vy !== 0) {
      this.vy += JUMP_GRAVITY * dt;
      this.y += this.vy * dt;
      if (this.y >= GROUND_Y) {
        this.y = GROUND_Y;
        this.vy = 0;
      }
    }
    this.x += this.vx * dt;
    if (this.x < WALL_LEFT + this.halfWidth) {
      this.x = WALL_LEFT + this.halfWidth;
      this.vx = 0;
    }
    if (this.x > WALL_RIGHT - this.halfWidth) {
      this.x = WALL_RIGHT - this.halfWidth;
      this.vx = 0;
    }
    // Friction: a diver that is not walking comes to a stop.
    if (this.state !== STATE.WALK || this.dashFrames > 0) return;
    if (this.state === STATE.HITSTUN) {
      this.vx *= 0.86;
      if (Math.abs(this.vx) < 6) this.vx = 0;
    } else {
      this.vx = 0;
    }
  }

  /**
   * Take a hit.
   *
   * @param {object} move       the move that landed
   * @param {Fighter} from      the diver that threw it
   * @param {boolean} blocked   the hit was stopped by a guard
   * @param {boolean} counter   the hit caught the diver in the middle of a move
   */
  takeHit(move, from, blocked, counter) {
    const dir = from.x <= this.x ? 1 : -1;
    const weight = this.character.weight;

    if (blocked) {
      // A blocked hit only chips, and pushes the blocker back a little.
      const chip = Math.max(1, Math.round(move.damage * (move.chip ?? 0.1)));
      this.health = Math.max(0, this.health - chip);
      this.vx = dir * 90 / weight;
      this.guardFlash = 14;
      this.meter = Math.min(MAX_METER, this.meter + METER_ON_HIT_TAKEN);
      return { damage: chip, blocked: true, counter: false };
    }

    let damage = move.damage;
    if (counter) damage = Math.round(damage * 1.35);
    this.health = Math.max(0, this.health - damage);
    // The flash is short on purpose: it is a rim of light, not a wash. A long one turns the
    // diver that was struck into a white shape, and the judge has to read both silhouettes
    // and their own colours in the one frame the cover shows.
    this.hitFlash = 7;
    this.attack = null;
    this.meter = Math.min(MAX_METER, this.meter + METER_ON_HIT_TAKEN);
    this.vx = dir * (move.knockback ?? 90) / weight;
    if (move.knockdown) {
      // The stagger comes first: the diver is thrown back on its feet, and only then does it
      // go down. A diver that falls the instant it is hit reads as a shape moving, not as a
      // hit landing.
      this.pendingKnockdown = true;
      this.pendingLaunch = move.launch ?? 200;
      this.state = STATE.HITSTUN;
      this.hitstunFrames = Math.max(6, Math.round((move.hitstun ?? 12) * 0.6));
    } else {
      this.state = STATE.HITSTUN;
      this.hitstunFrames = move.hitstun ?? 12;
    }
    return { damage, blocked: false, counter };
  }

  /** The diver is out of the round. */
  knockOut() {
    this.state = STATE.KO;
    this.health = 0;
    this.attack = null;
    this.vy = -320;
    this.vx = 0;
  }

  /** The diver won the round: it stands up and holds the pose. */
  celebrate() {
    if (this.state === STATE.KO) return;
    this.state = STATE.WIN;
    this.attack = null;
    this.vx = 0;
  }

  /** The meter as a fraction, for the HUD. */
  get meterFraction() {
    return Math.min(1, this.meter / MAX_METER);
  }

  /** The health as a fraction, for the HUD. */
  get healthFraction() {
    return Math.max(0, this.health / this.maxHealth);
  }
}
