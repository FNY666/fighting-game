// The two divers. Each one is a set of numbers and a colour: how fast they walk, how much health
// they have, how far they move when they are hit, how big they are on screen.

/**
 * @typedef {object} CharacterDef
 * @property {string} id            'dredge' or 'lure'
 * @property {string} name          the name the HUD shows
 * @property {number} health        health at the start of a round
 * @property {number} walkSpeed     pixels a second
 * @property {number} backSpeed     pixels a second when walking away
 * @property {number} jumpSpeed     the upward speed of the hop
 * @property {number} halfWidth     half the width of the body, for the collision and the push
 * @property {number} height        the height of the standing body
 * @property {number} weight        how much the diver is shoved by a hit; more means less movement
 * @property {string} body          the main colour
 * @property {string} dark          the shadow colour
 * @property {string} glow          the highlight colour
 */

/** @type {CharacterDef} */
export const DREDGE = {
  id: 'dredge',
  name: 'DREDGE',
  health: 140,
  walkSpeed: 130,
  backSpeed: 96,
  jumpSpeed: -600,
  halfWidth: 34,
  height: 96,
  weight: 1.45,
  body: '#ffb03a',
  dark: '#b4620f',
  glow: '#ffe3a8',
};

/** @type {CharacterDef} */
export const LURE = {
  id: 'lure',
  name: 'LURE',
  health: 100,
  walkSpeed: 175,
  backSpeed: 150,
  jumpSpeed: -650,
  halfWidth: 26,
  height: 92,
  weight: 0.95,
  body: '#46e0d0',
  dark: '#0d6d78',
  glow: '#c9fff7',
};

/** The two characters, in player order. */
export const CHARACTERS = [DREDGE, LURE];

/** The character with this id. */
export function characterById(id) {
  const found = CHARACTERS.find((c) => c.id === id);
  if (!found) throw new Error(`no such character: ${id}`);
  return found;
}
