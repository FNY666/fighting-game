// The scene inspector.
//
// It runs each screenshot scene headlessly, with no canvas, and prints the state of the match
// at the frame the scene stops on: where the divers are, what they are doing, where the weapon
// is, and how many sparks are in the air. It is how the scenes are timed: a scene is only
// right when this says so.
//
//   node tools/inspect-scenes.mjs

import { Match, PHASE } from '../game/src/match.js';
import { stageShot, SCENE_NAMES } from '../game/src/shots.js';

const seed = Number.parseInt(process.argv[2] ?? '', 10) || 7;

for (const name of SCENE_NAMES) {
  const match = new Match(seed);
  const staged = stageShot(match, name, seed);
  if (!staged) {
    console.log(`${name}: no such scene`);
    continue;
  }
  const [a, b] = match.fighters;
  const shots = match.projectiles
    .map((s) => `${s.def.kind}@${Math.round(s.x)},${Math.round(s.y)}`)
    .join(' ');
  console.log(
    [
      `scene ${name}`,
      `  clock ${match.clock.toFixed(1)}s  round ${match.round}  wins ${match.wins.join('-')}`,
      `  p1 ${a.name} x=${Math.round(a.x)} hp=${a.health} state=${a.state} attack=${a.attack ? `${a.attack.name}/${a.attack.phase}/f${a.attack.frame}` : 'none'}`,
      `  p2 ${b.name} x=${Math.round(b.x)} hp=${b.health} state=${b.state} attack=${b.attack ? `${b.attack.name}/${b.attack.phase}/f${b.attack.frame}` : 'none'}`,
      `  gap ${Math.round(Math.abs(b.x - a.x) - a.halfWidth - b.halfWidth)}px`,
      `  weapons: ${shots || 'none'}`,
      `  sparks ${match.effects.sparks.length}  waves ${match.effects.waves.length}  debris ${match.effects.debris.length}  numbers ${match.effects.numbers.length}`,
      `  callouts ${match.effects.callouts.map((c) => c.text).join(',') || 'none'}`,
      `  banners ${match.effects.banners.map((c) => c.text).join(',') || 'none'}`,
      `  phase ${match.phase}`,
    ].join('\n'),
  );
}
