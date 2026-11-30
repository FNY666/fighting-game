// Every tuning number the game has, in one place: the canvas, the world, the two characters and
// the rules of a round. Nothing here is read from the environment and nothing is fetched.

/** The canvas is a fixed 1280x720; the browser scales it to fit the window. */
export const VIEW_W = 1280;
export const VIEW_H = 720;

/** The loop runs on a fixed 1/60 s step so the physics never depends on the frame rate. */
export const STEP = 1 / 60;
export const FPS = 60;

/** The plank deck the divers stand on, and the walls of the hold they cannot walk through. */
export const GROUND_Y = 560;
export const WALL_LEFT = 70;
export const WALL_RIGHT = VIEW_W - 70;

/** The fighters' half-widths, in pixels. */
export const DREDGE_HALF_W = 34;
export const LURE_HALF_W = 26;

/** How high a short hop goes and how long it takes. */
export const JUMP_VY = -620;
export const JUMP_GRAVITY = 1750;

/** Health, meter and the meter a hit gives. */
export const MAX_METER = 100;
export const METER_ON_HIT = 9;
export const METER_ON_HIT_TAKEN = 5;

/** A round is a minute; the match is the best of three. */
export const ROUND_SECONDS = 60;
export const ROUNDS_TO_WIN = 2;

/** The banner and the clock get their own frames. */
export const ROUND_INTRO_FRAMES = 96;
export const KO_FREEZE_FRAMES = 110;
export const MATCH_END_FRAMES = 60;

/** A hit freezes both fighters for this many frames and shakes the screen. */
export const HITSTOP_HEAVY = 12;
export const HITSTOP_LIGHT = 7;
export const HITSTOP_COUNTER = 16;
export const SCREEN_SHAKE = 9;

/** A blocked hit takes this much of its damage instead of nothing. */
export const CHIP_FACTOR = 0.12;

/** A counter-hit, a hit that catches the opponent in the middle of a move, does more. */
export const COUNTER_MULTIPLIER = 1.35;

/** The colours of the two divers, and of the world they fight in. */
export const COLOURS = {
  dredgeBody: '#ffb03a',
  dredgeDark: '#b4620f',
  dredgeGlow: '#ffe3a8',
  lureBody: '#46e0d0',
  lureDark: '#0d6d78',
  lureGlow: '#c9fff7',
  spark: '#ffe9b0',
  sparkHot: '#fff6d8',
  guard: '#9fd8ff',
  blood: '#ff6a4d',
  stageDeep: '#050b14',
  stageMid: '#0b2233',
  stageHigh: '#123a45',
  hull: '#071019',
  hullEdge: '#16303d',
  deck: '#1b2b33',
  deckEdge: '#2c4650',
  hudText: '#e8f4ff',
};

/** The text the HUD shows for the two divers. */
export const FIGHTER_NAMES = ['DREDGE', 'LURE'];
