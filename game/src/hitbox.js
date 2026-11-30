// The collision. Two things are tested here: the body of a diver against the body of the other
// (so they cannot stand inside one another) and the hitbox of an attack against the body of the
// other diver (so a hit lands).
//
// A hitbox is a rectangle in front of the diver. A body is a rectangle standing on the deck.

/** The rectangle a diver's body occupies right now. */
export function bodyBox(fighter) {
  const height = fighter.height * (fighter.crouching ? 0.62 : 1);
  return {
    left: fighter.x - fighter.halfWidth,
    right: fighter.x + fighter.halfWidth,
    top: fighter.y - height,
    bottom: fighter.y,
  };
}

/** The rectangle an attack occupies while it is out, or null when the attack is not out yet. */
export function hitBox(fighter) {
  const attack = fighter.attack;
  if (!attack || !attack.move || attack.phase !== 'active') return null;
  const move = attack.move;
  const reach = move.reach;
  const forward = fighter.facing;
  const left = forward > 0 ? fighter.x + fighter.halfWidth * 0.4 : fighter.x - fighter.halfWidth * 0.4 - reach;
  const right = left + reach;
  let top = fighter.y - fighter.height * 0.72;
  let bottom = fighter.y - fighter.height * 0.16;
  if (move.height === 'low') {
    top = fighter.y - fighter.height * 0.42;
    bottom = fighter.y;
  } else if (move.height === 'over') {
    top = fighter.y - fighter.height * 1.02;
    bottom = fighter.y - fighter.height * 0.6;
  }
  return { left, right, top, bottom };
}

/** Do two rectangles overlap? */
export function overlaps(a, b) {
  return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
}

/**
 * The point where a hit lands, so the spark and the damage number appear where the two bodies
 * meet. It is the middle of the overlap of the hitbox and the body.
 */
export function contactPoint(hit, body) {
  const left = Math.max(hit.left, body.left);
  const right = Math.min(hit.right, body.right);
  const top = Math.max(hit.top, body.top);
  const bottom = Math.min(hit.bottom, body.bottom);
  return {
    x: (left + right) / 2,
    y: (top + bottom) / 2,
  };
}

/**
 * A hitbox only reaches a body if it overlaps it, and the height of the attack has to match the
 * height of the guard: a low sweep is caught by a low guard and a standing guard does not stop it;
 * an overhead is caught by a standing guard and a low guard does not stop it.
 */
export function hitLands(hit, body, move) {
  if (!overlaps(hit, body)) return false;
  return true;
}

/** The guard a body is behind: 'high' when standing, 'low' when crouching, or null when it is not
 *  guarding at all. */
export function guardHeight(fighter) {
  if (fighter.state !== 'guard') return null;
  return fighter.crouching ? 'low' : 'high';
}

/**
 * Whether the guarding fighter stops this attack. A low guard stops a low sweep; a standing guard
 * stops an overhead; either guard stops a mid attack. A move with `guardBreak` goes through a
 * guard, but still chips the guard for a share of its damage.
 */
export function guardStops(move, guard) {
  if (!guard) return false;
  if (move.guardBreak) return false;
  if (move.height === 'low') return guard === 'low';
  if (move.height === 'over') return guard === 'high';
  return true;
}
