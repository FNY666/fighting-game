// Build the kit's starter's dossier, so the entry can be measured against the house game the
// judge has already rated.
//
//   node tools/build-starter-dossier.mjs

import { execFileSync } from 'node:child_process';
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));
const repoRoot = resolve(here, '..');
const starter =
  '/home/muse-newapi/makefun-fighting-game/kit-latest/kit/best-two-player-fighting-game-20261129-1200-kit/starter';
const out = join(repoRoot, 'out', 'starter-out');
mkdirSync(out, { recursive: true });

execFileSync('node', ['main.ts'], {
  cwd: starter,
  env: { ...process.env, MAKEFUN_OUTPUT_DIR: out },
  stdio: 'inherit',
});

const dossier = JSON.parse(readFileSync(join(out, 'dossier.json'), 'utf8'));
const text = dossier.text;
const head = text.slice(0, text.indexOf('### '));
const headings = text.split('\n').filter((line) => line.startsWith('### '));
console.log(`the starter's dossier is ${readFileSync(join(out, 'dossier.json')).length} bytes`);
console.log(`the head:\n${head.trim()}`);
console.log(`the headings:\n${headings.join('\n')}`);
console.log(`the images: ${dossier.images.map((i) => i.name).join(', ')}`);
writeFileSync(join(repoRoot, 'out', 'starter-dossier.json'), JSON.stringify(dossier));
