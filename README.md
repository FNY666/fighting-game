# DEADWEIGHT

*a duel in the flooded hold of the Kestrel*

A two-player fighting game for one keyboard, in a desktop browser, with no network and no build
step. Two salvage divers fight over the wreck of a sunken freighter, underwater, in the dark.

- **DREDGE** (Player 1) — the heavy diver. A broad silhouette, a big riveted brass helmet, a bulky
  salvage claw. Slow, heavy-hitting, long reach, and hard to shove around.
- **LURE** (Player 2) — the light diver. A lean silhouette, a tall narrow helmet with one round
  port, two barbed harpoons. Fast, sharp, quick to recover, but easy to knock back.

They share one move vocabulary and not one number, so the match-up is learnable: DREDGE's claw
out-ranges LURE's harpoons, but LURE moves faster, hits more often and moves further when hit.

## Running it

The game is plain static files under `game/`. Serve that directory with any static HTTP server and
open `index.html` in a desktop browser:

```sh
node serve.ts          # the kit's small server, on http://localhost:8080
```

Or point any static server at `game/`. No install, no dependencies, no network request: every pixel
and every sound is generated in code at run time.

## Controls

Both players share one keyboard.

| | Player 1 — DREDGE | Player 2 — LURE |
|---|---|---|
| Walk | `A` / `D` | `←` / `→` |
| Jump | `W` | `↑` |
| Crouch | `S` | `↓` |
| Light | `F` | `,` |
| Heavy | `G` | `.` |
| Special | `H` | `/` |
| Super | `Left Shift` | `Right Shift` |

`Enter` starts and restarts the match, `M` mutes. **Dash** is a double-tap of your walk key.

Holding *away* from your opponent guards; crouching while guarding guards low. Crouch + light is
a low sweep that has to be blocked low; jumping and attacking overhead has to be blocked high.
Heavy attacks chip through a guard and knock down. A super breaks a guard — and a super can be
reversed by a super.

## The match

Best of three rounds, 60 seconds a round. A round ends on a knockout, or on the higher health when
the clock runs out. The match end screen names the winner and the score.

## The repository

```
main.ts          the hand-in: copies game/ and screenshots/ to /output and writes dossier.json
serve.ts         a small static server for game/
game/            the game itself: index.html, src/style.css and the ES modules under src/
screenshots/     the four screenshots of the game
test/            headless tests for the parts that need no canvas
tools/           the play-test harness (development only, not part of the entry)
vendor/          the make.fun library, unchanged
```

The game's source is split so each file has one job: `constants.js` holds the tuning numbers,
`fighters.js` the two characters, `moves.js` the move tables, `fighter.js` the state machine,
`hitbox.js` the collision, `projectile.js` the thrown weapons, `effects.js` the sparks and the
call-outs, `sprites.js` the drawn fighters, `stage.js` the flooded hold, `hud.js` the health bars
and the clock, `match.js` the rounds, `render.js` the painter, `audio.js` the sound, `input.js` the
keyboard, `rng.js` a seeded random, `shots.js` the deterministic screenshot scenes and `main.js`
the loop.
