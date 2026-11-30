// The boot and the one loop. The input is read every frame, the match advances in fixed 1/60 s
// steps and the renderer paints what is there.
//
// ?shot=cover|distance|controls|ko&seed=N stages one of the screenshot scenes instead of running
// the loop: the scene plays the real rules forward from a fresh match with a scripted pair of
// players, and paints the exact frame the scene asks for. That makes every screenshot a real
// render of the game, reproducible from its seed.

import { FPS, STEP } from './constants.js';
import { Input } from './input.js';
import { Match, PHASE } from './match.js';
import { Renderer } from './render.js';
import { Stage } from './stage.js';
import { Audio } from './audio.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : 7;

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const input = new Input();
const match = new Match(seed);
const stage = new Stage(match.rng);
const renderer = new Renderer(canvas);
const audio = new Audio();

match.stage = stage;
match.soundHandler = (name) => audio.play(name);

/** Say what just happened, for the screen readers that hear the game. */
function announce(message) {
  status.textContent = message;
}

/** The screen reader text of the current state of the match. */
function describe() {
  const [a, b] = match.fighters;
  if (match.phase === PHASE.TITLE) return 'DEADWEIGHT. Press Enter to fight.';
  if (match.phase === PHASE.MATCH_END) {
    const winner = match.wins[0] > match.wins[1] ? a.name : b.name;
    return `${winner} wins the match, ${match.wins[0]} to ${match.wins[1]}. Press Enter to fight again.`;
  }
  return (
    `Round ${match.round}. ${a.name} ${a.health} health, ${b.name} ${b.health} health. ` +
    `${Math.ceil(match.clock)} seconds on the clock.`
  );
}

/** Draw the canvas and the stage, and put the game's state on the window for the play-test. */
function paint() {
  renderer.draw(match, match.titleTime);
  window.__deadweight = {
    match,
    stage,
    audio,
    input,
    describe,
  };
  window.__shotReady = true;
}

/**
 * The screenshot mode: one scene, one frame, one paint. The scene runs the real rules forward
 * from a fresh match, so the picture is a real render of the game.
 */
if (shotName) {
  const staged = stageShot(match, shotName, seed);
  if (!staged) {
    status.textContent = `no such scene: ${shotName}`;
  }
  paint();
  announce(describe());
} else {
  /** The loop: a fixed step, with the paint once per frame. */
  let last = performance.now();
  let accumulator = 0;

  function frame(now) {
    const elapsed = Math.min(MAX_FRAME, (now - last) / 1000);
    last = now;
    accumulator += elapsed;

    input.now = now / 1000;

    // The title screen and the end of the match are waiting for Enter.
    if (input.startPressed) {
      audio.unlock();
      audio.play('select');
      if (match.phase === PHASE.TITLE || match.phase === PHASE.MATCH_END) match.start();
      else if (match.phase === PHASE.ROUND_END) match.phase = PHASE.FIGHT;
    }
    if (input.mutePressed) {
      audio.unlock();
      audio.toggleMute();
    }

    while (accumulator >= STEP) {
      accumulator -= STEP;
      const inputs = { p1: input.players.p1, p2: input.players.p2 };
      match.update(STEP, inputs);
      stage.update(STEP);
      input.endFrame();
    }

    paint();
    announce(describe());
    requestAnimationFrame(frame);
  }

  requestAnimationFrame(frame);
}
