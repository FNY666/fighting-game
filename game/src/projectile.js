// The thrown weapons. DREDGE throws a weighted grapple hook that arcs and falls slowly; LURE
// fires a barbed harpoon bolt that flies flat and fast. A weapon travels on its own, hits once,
// and is gone.

import { GROUND_Y, WALL_LEFT, WALL_RIGHT } from './constants.js';
import { PROJECTILES } from './moves.js';

/** A weapon in flight. */
export class Projectile {
  constructor(owner, x, y, facing, def) {
    this.owner = owner;
    this.x = x;
    this.y = y;
    this.vx = def.speed * facing;
    this.vy = -def.arc * 0.5;
    this.def = def;
    this.facing = facing;
    this.dead = false;
    this.age = 0;
    this.trail = [];
  }

  /** Move the weapon one step and mark it dead if it has left the hold or hit the deck. */
  step(dt) {
    this.age += dt;
    this.vy += this.def.gravity * dt;
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.trail.push({ x: this.x, y: this.y });
    if (this.trail.length > 10) this.trail.shift();
    if (this.x < WALL_LEFT || this.x > WALL_RIGHT) this.dead = true;
    if (this.y > GROUND_Y) {
      this.y = GROUND_Y;
      this.dead = true;
    }
    if (this.age > 3) this.dead = true;
  }
}

/** The weapon a character throws, built from its projectile table. */
export function makeProjectile(owner, fighter) {
  const def = PROJECTILES[owner.character.id];
  const x = fighter.x + fighter.facing * (fighter.halfWidth + 18);
  const y = fighter.y - fighter.height * 0.62;
  return new Projectile(owner, x, y, fighter.facing, def);
}
