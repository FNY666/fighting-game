// Build the entry's dossier locally, exactly as the hand-in program does.
//
// It runs main.ts with MAKEFUN_OUTPUT_DIR set to a directory of its own, then reports what the
// dossier holds: its size, the cover it names and the source outline the judge reads.
//
//   node tools/build-dossier.mjs

import { execFileSync } from 'node:child_process';
import { readFileSync, rmSync, mkdirSync, statSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));
const repoRoot = resolve(here, '..');
const out = join(repoRoot, 'out');

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

try {
  execFileSync('node', [join(repoRoot, 'main.ts')], {
    env: { ...process.env, MAKEFUN_OUTPUT_DIR: out },
    stdio: 'inherit',
  });
} catch (error) {
  console.error(`build-dossier: main.ts exited ${error.status}`);
  process.exit(1);
}

const dossierPath = join(out, 'dossier.json');
const bytes = statSync(dossierPath).size;
console.log(`dossier.json  ${bytes} bytes (cap 1.5 MiB)`);

const dossier = JSON.parse(readFileSync(dossierPath, 'utf8'));
console.log(`entries       ${Object.keys(dossier).join(', ')}`);
if (dossier.images) {
  console.log('images:');
  for (const image of dossier.images) {
    console.log(`  ${image.name ?? image.path}  ${image.bytes ?? ''} bytes`);
  }
}
if (dossier.text) {
  // The outline the judge reads: the first lines of the text, and where it was cut.
  const lines = dossier.text.split('\n');
  console.log(`text          ${lines.length} lines`);
  console.log('--- the outline, as the judge reads it ---');
  console.log(lines.slice(0, 40).join('\n'));
}
console.log('--- output tree ---');
for (const name of readdirSync(out)) console.log(`  ${name}`);
