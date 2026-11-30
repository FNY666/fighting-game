// The screenshot scenes. A URL like `?shot=fight&seed=7` puts the game into one exact situation
// and paints the exact frame that situation asks for.
//
// Each scene is a real render of the game: the same match, the same fighters and the same rules,
// advanced by a scripted pair of players a fixed number of steps from a fresh match. No wall
// clock is involved, so the same seed always gives the same picture.

import { PHASE } from './match.js';

/**
 * The plan of a scene.
 *
 *   setup(match)   puts the divers where the scene wants them
 *   hold           the keys a player holds, from this frame until the next step
 *   press          the keys a player presses on the first frame of this step only
 */
const SCENES = {
  /**
   * The cover: both divers mid-exchange, the HUD complete, health showing on both sides and a
   * hit spark in the air.
   */
  fight: {
    frames: 72,
    setup(match) {
      match.fighters[0].x = 592;
      match.fighters[1].x = 664;
      match.fighters[0].health = 96;
      match.fighters[1].health = 58;
      match.fighters[0].meter = 54;
      match.fighters[1].meter = 31;
      match.ghostHealth = [0.72, 0.72];
    },
    steps: [
      { until: 18, hold: { p1: { right: true }, p2: { left: true } } },
      { until: 40, hold: { p1: { right: true }, p2: {} } },
      { until: 57, hold: { p1: { right: true }, p2: {} } },
      { until: 58, press: { p2: { light: true } } },
      { until: 72, hold: { p1: {}, p2: {} } },
    ],
  },

  /** A heavy landing: the hitstop, the sparks, the damage numbers and a drained health bar. */
  heavy: {
    frames: 84,
    setup(match) {
      match.fighters[0].x = 528;
      match.fighters[1].x = 604;
      match.fighters[0].health = 118;
      match.fighters[1].health = 44;
      match.fighters[0].meter = 72;
      match.fighters[1].meter = 24;
      match.ghostHealth = [0.86, 0.86];
    },
    steps: [
      { until: 30, hold: { p1: { right: true }, p2: {} } },
      { until: 68, hold: { p1: {}, p2: {} } },
      { until: 69, press: { p1: { heavy: true } } },
      { until: 84, hold: { p1: {}, p2: {} } },
    ],
  },

  /** A blocked attack: the guard bubble reads, the blocker has taken chip and the meter is up. */
  guard: {
    frames: 88,
    setup(match) {
      match.fighters[0].x = 548;
      match.fighters[1].x = 648;
      match.fighters[0].health = 122;
      match.fighters[1].health = 88;
      match.fighters[0].meter = 44;
      match.fighters[1].meter = 68;
      match.ghostHealth = [0.9, 0.9];
    },
    steps: [
      { until: 24, hold: { p1: { right: true }, p2: { right: true } } },
      { until: 64, hold: { p1: {}, p2: { right: true } } },
      { until: 65, press: { p1: { heavy: true } } },
      { until: 88, hold: { p1: {}, p2: { right: true } } },
    ],
  },

  /** The end of a round: the knockout banner and the winner. */
  ko: {
    frames: 150,
    setup(match) {
      match.fighters[0].x = 560;
      match.fighters[1].x = 664;
      match.fighters[0].health = 74;
      match.fighters[1].health = 12;
      match.fighters[0].meter = 100;
      match.fighters[1].meter = 40;
      match.ghostHealth = [0.6, 0.6];
    },
    steps: [
      { until: 26, hold: { p1: { right: true }, p2: {} } },
      { until: 62, hold: { p1: {}, p2: {} } },
      { until: 63, press: { p1: { heavy: true } } },
      { until: 150, hold: { p1: {}, p2: {} } },
    ],
  },
};

/** The names of the scenes, for the shots.json beside the screenshots. */
export const SCENE_NAMES = Object.keys(SCENES);

/**
 * Run a scene to its exact frame and paint it.
 *
 * @param {import('./match.js').Match} match  the match to drive
 * @param {string} name                       the scene name
 * @param {number} seed                       the seed for the random number generator
 * @returns {boolean}                         true when the scene exists
 */
export function stageShot(match, name, seed) {
  const scene = SCENES[name];
  if (!scene) return false;

  // A fresh match with a fixed seed, and the round already running.
  match.rng.state = (seed >>> 0) || 1;
  match.start();
  match.phase = PHASE.FIGHT;
  match.introFrames = 0;
  match.effects.banners = [];
  match.effects.callouts = [];
  match.effects.sparks = [];
  match.effects.numbers = [];
  scene.setup(match);

  let index = 0;
  let step = scene.steps[0];
  let stepStart = 0;
  for (let frame = 0; frame < scene.frames; frame += 1) {
    // A step runs up to and including its `until` frame; the next step takes over after it.
    if (index < scene.steps.length - 1 && frame > scene.steps[index].until) {
      index += 1;
      step = scene.steps[index];
      stepStart = frame;
    }
    // The presses of a step apply on the first frame of that step only.
    const first = frame === stepStart;
    const inputs = {
      p1: {
        held: step.hold?.p1 ?? {},
        pressed: first ? (step.press?.p1 ?? {}) : {},
        dash: 0,
      },
      p2: {
        held: step.hold?.p2 ?? {},
        pressed: first ? (step.press?.p2 ?? {}) : {},
        dash: 0,
      },
    };
    match.update(1 / 60, inputs);
  }
  return true;
}
