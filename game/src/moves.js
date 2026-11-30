// The move tables. Every move a diver can do is here, with the numbers that make the match-up:
// how far it reaches, how fast it starts, how long it takes to recover, and what it does when it
// lands. Each character has its own row for the same move name.
//
// Frames are 1/60 s. A move runs startup frames before its hitbox appears, active frames while it
// is out, and recovery frames before the diver can act again.

/** The generic part of a move, shared by both divers' versions of it. */
function move(extra) {
  return {
    height: 'mid', // 'mid', 'low' (a sweep) or 'over' (an overhead)
    knockdown: false,
    chip: 0.1, // the share of the damage a blocked move still does
    guardBreak: false,
    hitstun: 12,
    hitstop: 7,
    knockback: 90,
    launch: 0,
    meterGain: 9,
    meterGainTaken: 5,
    meterCost: 0,
    dashCancel: false,
    ...extra,
  };
}

/**
 * The tables, keyed by move name and then by character id.
 *
 *   reach      pixels of reach measured from the front of the diver's body
 *   damage     health removed on a clean hit
 *   startup    frames before the hitbox is out
 *   active     frames the hitbox is out
 *   recovery   frames before the diver can act again
 */
export const MOVES = {
  // The bread and butter: fast, short, and it chains into a three-hit string.
  light1: {
    dredge: move({ reach: 40, damage: 7, startup: 4, active: 3, recovery: 7 }),
    lure: move({ reach: 34, damage: 6, startup: 3, active: 3, recovery: 5 }),
  },
  light2: {
    dredge: move({ reach: 44, damage: 8, startup: 5, active: 3, recovery: 8, knockback: 110 }),
    lure: move({ reach: 38, damage: 7, startup: 4, active: 3, recovery: 6, knockback: 100 }),
  },
  light3: {
    dredge: move({ reach: 50, damage: 10, startup: 7, active: 4, recovery: 12, knockdown: true, knockback: 210, launch: 320, hitstun: 18, hitstop: 10 }),
    lure: move({ reach: 42, damage: 8, startup: 5, active: 3, recovery: 9, knockdown: true, knockback: 190, launch: 300, hitstun: 18, hitstop: 10 }),
  },
  // The long one: slow, heavy, a knockdown, and it chips through a guard.
  heavy: {
    dredge: move({ reach: 100, damage: 16, startup: 13, active: 4, recovery: 22, knockdown: true, knockback: 260, launch: 340, hitstun: 20, hitstop: 12, chip: 0.16, guardBreak: true, meterGain: 14 }),
    lure: move({ reach: 84, damage: 12, startup: 11, active: 4, recovery: 18, knockdown: true, knockback: 230, launch: 300, hitstun: 20, hitstop: 11, chip: 0.14, guardBreak: true, meterGain: 13 }),
  },
  // A crouching sweep: it must be blocked low.
  sweep: {
    dredge: move({ reach: 54, damage: 9, startup: 7, active: 4, recovery: 14, height: 'low', knockdown: true, knockback: 150, launch: 180, hitstun: 16, hitstop: 9 }),
    lure: move({ reach: 48, damage: 8, startup: 6, active: 4, recovery: 12, height: 'low', knockdown: true, knockback: 140, launch: 170, hitstun: 16, hitstop: 9 }),
  },
  // An overhead, done in the air: it must be blocked high.
  airLight: {
    dredge: move({ reach: 46, damage: 8, startup: 5, active: 4, recovery: 9, height: 'over', knockback: 120, hitstun: 14, hitstop: 8 }),
    lure: move({ reach: 40, damage: 7, startup: 4, active: 4, recovery: 7, height: 'over', knockback: 110, hitstun: 14, hitstop: 8 }),
  },
  // The thrown weapon. It costs nothing but the recovery.
  special: {
    dredge: move({ reach: 0, damage: 13, startup: 11, active: 2, recovery: 24, hitstun: 16, hitstop: 9, meterGain: 11, knockback: 180, launch: 200, knockdown: true }),
    lure: move({ reach: 0, damage: 10, startup: 8, active: 2, recovery: 16, hitstun: 14, hitstop: 8, meterGain: 10, knockback: 150, launch: 170, knockdown: true }),
  },
  // The super: a flash, a slow beat, and a pose of its own.
  super: {
    dredge: move({ reach: 76, damage: 40, startup: 12, active: 5, recovery: 30, knockdown: true, knockback: 340, launch: 420, hitstun: 26, hitstop: 20, chip: 0.18, guardBreak: true, meterCost: 100, meterGain: 0 }),
    lure: move({ reach: 150, damage: 38, startup: 10, active: 8, recovery: 26, knockdown: true, knockback: 300, launch: 380, hitstun: 26, hitstop: 20, chip: 0.16, guardBreak: true, meterCost: 100, meterGain: 0 }),
  },
};

/** The move each character throws with their special, and how the weapon flies. */
export const PROJECTILES = {
  dredge: {
    kind: 'grapple',
    speed: 300,
    arc: 150, // how much it falls over its travel
    gravity: 420,
    flight: 240, // the distance it covers before it strikes the deck
    damage: 13,
    reach: 18,
    hitstun: 16,
    hitstop: 9,
    knockdown: true,
    knockback: 180,
    launch: 200,
    chip: 0.1,
    height: 'mid',
  },
  lure: {
    kind: 'harpoon',
    speed: 620,
    arc: 0,
    gravity: 0,
    flight: 620, // the distance it covers before it is spent
    damage: 10,
    reach: 26,
    hitstun: 14,
    hitstop: 8,
    knockdown: true,
    knockback: 150,
    launch: 170,
    chip: 0.08,
    height: 'mid',
  },
};

/** The move a character is doing, given its name and the character id. */
export function moveFor(name, characterId) {
  const table = MOVES[name];
  if (!table) throw new Error(`no such move: ${name}`);
  return table[characterId];
}

/** The names of the moves a character can do, in the order the character does them. */
export const MOVE_NAMES = ['light1', 'light2', 'light3', 'heavy', 'sweep', 'airLight', 'special', 'super'];
