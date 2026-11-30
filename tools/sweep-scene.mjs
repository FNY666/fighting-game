// The scene sweep.
//
// It runs one scene forward and reports the state at every frame, so the capture frame of a
// scene is chosen from a measurement rather than guessed. It is how the scenes are timed.
//
//   node tools/sweep-scene.mjs cover
//   node tools/sweep-scene.mjs distance 5 60

import { Match } from '../game/src/match.js';
import { stageShot } from '../game/src/shots.js';

const name = process.argv[2] ?? 'cover';
const from = Number.parseInt(process.argv[3] ?? '', 10) || 1;
const to = Number.parseInt(process.argv[4] ?? '', 10) || 120;

const match = new Match(7);
if (!stageShot(match, name, 7)) {
  console.log(`no such scene: ${name}`);
  process.exit(1);
}

// The scene has already been run to its own end; run it again frame by frame by hand so each
// frame's state can be printed. The scene's own plan is read back out of the module's own
// steps through a fresh run, so the sweep and the scene cannot drift apart.
const { SCENES } = await import('../game/src/shots.js').then((m) => ({ SCENES: m.SCENES ?? null }));
if (!SCENES) {
  console.log('the scene table is not exported; use the inspector instead');
  process.exit(1);
}

for (let frame = from; frame <= to; frame += 1) {
  const m = new Match(7);
  const scene = SCENES[name];
  const original = scene.frames;
  scene.frames = frame;
  stageShot(m, name, 7);
  scene.frames = original;

  const [a, b] = m.fighters;
  const weapon = m.projectiles.map((s) => `${s.def.kind}@${Math.round(s.x)},${Math.round(s.y)}`).join(' ');
  console.log(
    [
      `f${String(frame).padStart(3)}`,
      `gap ${String(Math.round(Math.abs(b.x - a.x) - a.halfWidth - b.halfWidth)).padStart(4)}`,
      `p1 ${a.state}/${a.attack ? `${a.attack.name}:${a.attack.phase}` : '-'}`,
      `p2 ${b.state}/${b.attack ? `${b.attack.name}:${b.attack.phase}` : '-'}`,
      `y ${Math.round(a.y)}/${Math.round(b.y)}`,
      `hp ${a.health}/${b.health}`,
      `sp ${m.effects.sparks.length}`,
      `wv ${m.effects.waves.length}`,
      `db ${m.effects.debris.length}`,
      `nu ${m.effects.numbers.length}`,
      weapon,
    ].join('  '),
  );
}
