// Build the transcript bundle for the entry.
//
// The gate reads the sessions that were uploaded, so the bundle has to hold the sessions that
// built the game and nothing that started before the competition opened.
//
//   node tools/bundle-transcripts.mjs

import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));
const repoRoot = resolve(here, '..');

const KIT =
  '/home/muse-newapi/makefun-fighting-game/kit-latest/kit/best-two-player-fighting-game-20261129-1200-kit';
const out = join(repoRoot, 'out');
mkdirSync(out, { recursive: true });

// The session list is read from tools/sessions.txt, so it can be changed without touching
// this command.
const sessions = readFileSync(join(here, 'sessions.txt'), 'utf8')
  .split('\n')
  .map((line) => line.trim())
  .filter((line) => line !== '');

const args = [
  join(KIT, 'cli', 'makefun.mjs'),
  'bundle',
  '--repo',
  repoRoot,
  '--no-discover',
];
for (const session of sessions) args.push('--session', session);
args.push('--out', join(out, 'transcripts.tar.gz'));

console.log(`bundling ${sessions.length} sessions`);
execFileSync('node', args, { stdio: 'inherit' });
