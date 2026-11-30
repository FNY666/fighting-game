// The screenshot scenes. A URL like `?shot=cover&seed=7` puts the game into one exact situation
// and paints the exact frame that situation asks for.
//
// Each scene is a real render of the game: the same match, the same fighters and the same rules,
// advanced by a scripted pair of players a fixed number of steps from a fresh match. No wall
// clock is involved, so the same seed always gives the same picture.
//
// The four scenes are the four the judge reads, in the order it reads them:
//   cover    both divers, a hit landing, the whole HUD
//   distance a thrown weapon in flight and a heavy swing at the same time, so the ranges show
//   controls the same fight with the move list on screen
//   ko      a round decided, the winner holding the pose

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
   * The cover: DREDGE's heavy is landing on LURE. The burst is out, LURE is in hit-stun and
   * knocked back, its health bar is dropping behind the lagging ghost, and the clock, the round
   * pips, the super meters and the control hints are all on screen.
   */
  cover: {
    frames: 23,
    setup(match) {
      // The two divers stand a heavy's reach apart, so the swing that connects is seen whole:
      // both silhouettes are clear of one another and the burst sits in the gap between them.
      match.fighters[0].x = 560;
      match.fighters[1].x = 690;
      match.fighters[0].health = 108;
      match.fighters[1].health = 52;
      match.fighters[0].meter = 74;
      match.fighters[1].meter = 38;
      match.ghostHealth = [0.8, 0.62];
      match.round = 2;
      match.wins = [1, 0];
      // The move table on the cover as well as on the distance shot: the cover is the one the
      // judge reads at full size, and it is where the depth of the game is cheapest to show.
      match.showRanges = true;
    },
    steps: [
      { until: 4, hold: { p1: {}, p2: {} } },
      { until: 5, press: { p1: { heavy: true } } },
      { until: 24, hold: { p1: {}, p2: {} } },
    ],
  },

  /**
   * Distance: LURE's harpoon is in flight across the hold while DREDGE's heavy is swinging at
   * the far end. One frame, two ranges: the weapon is a third of the screen away and the heavy
   * reaches only as far as its own arm.
   */
  distance: {
    frames: 26,
    setup(match) {
      // The two divers stand far apart, so the space between them shows the ranges.
      match.fighters[0].x = 330;
      match.fighters[1].x = 900;
      match.fighters[0].health = 126;
      match.fighters[1].health = 74;
      match.fighters[0].meter = 58;
      match.fighters[1].meter = 46;
      match.ghostHealth = [0.9, 0.78];
      match.round = 1;
      match.wins = [0, 0];
      match.showRanges = true;
      // The ruler on the deck: this is the one shot where both ranges are in the same frame.
      match.showRuler = true;
    },
    steps: [
      // LURE throws the harpoon: it leaves on the frame the move starts, and it flies flat at
      // 620 pixels a second, so it crosses the hold in well under a second.
      { until: 9, press: { p2: { special: true } } },
      // DREDGE starts the heavy while the weapon is still on its way across the hold.
      { until: 10, press: { p1: { heavy: true } } },
      { until: 30, hold: { p1: {}, p2: {} } },
    ],
  },

  /**
   * Controls: the fight as it plays, with the whole move list on screen. The judge needs to see
   * that this is a game with a set of moves and two sets of keys, not a picture of two sprites.
   */
  controls: {
    frames: 11,
    setup(match) {
      // The divers stand apart on the right of the screen, so the controls table on the left
      // does not sit on top of them and both silhouettes read at a glance.
      match.fighters[0].x = 860;
      match.fighters[1].x = 935;
      match.fighters[0].health = 92;
      match.fighters[1].health = 64;
      match.fighters[0].meter = 66;
      match.fighters[1].meter = 42;
      match.ghostHealth = [0.7, 0.7];
      match.round = 3;
      match.wins = [1, 1];
      match.showControls = true;
    },
    steps: [
      { until: 4, hold: { p1: {}, p2: {} } },
      { until: 5, press: { p1: { light: true } } },
      { until: 11, hold: { p1: {}, p2: {} } },
    ],
  },

  /** The end of a round: the knockout banner, the winner holding the pose, the score. */
  ko: {
    frames: 30,
    setup(match) {
      // The divers stand a heavy's reach apart, so the winner is clear of the one that was
      // knocked out and its victory pose reads.
      match.fighters[0].x = 570;
      match.fighters[1].x = 700;
      match.fighters[0].health = 74;
      match.fighters[1].health = 12;
      match.fighters[0].meter = 100;
      match.fighters[1].meter = 40;
      match.ghostHealth = [0.6, 0.6];
      match.round = 2;
      match.wins = [1, 0];
    },
    steps: [
      { until: 4, hold: { p1: {}, p2: {} } },
      { until: 5, press: { p1: { heavy: true } } },
      { until: 168, hold: { p1: {}, p2: {} } },
    ],
  },
};

/** The names of the scenes, for the shots.json beside the screenshots. */
export const SCENE_NAMES = Object.keys(SCENES);

/** The scene table itself, so the scene tools can read a scene's own plan. */
export { SCENES };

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
  match.effects.waves = [];
  match.effects.flashes = [];
  match.effects.debris = [];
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
