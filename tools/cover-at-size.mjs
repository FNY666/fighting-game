// The cover, at the size the judge reads it.
//
// The judge sees the contact sheet, and its cover cell is 768 pixels wide. A screenshot that
// only reads at its own 1280 pixels does not read at 768, so the cover has to be looked at at
// the size it is judged at.
//
//   node tools/cover-at-size.mjs

import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const here = fileURLToPath(new URL('.', import.meta.url));
const repoRoot = resolve(here, '..');
const sheetPath = join(repoRoot, 'out', 'contact-sheet.jpg');
const outPath = join(repoRoot, 'out', 'cover-as-read.jpg');

const bytes = readFileSync(sheetPath);

// The sheet is a JPEG: cut the cover out of it with the browser's canvas, so no image library
// has to be installed.
const script = `
(async () => {
  const img = new Image();
  img.src = 'data:image/jpeg;base64,' + ${JSON.stringify(bytes.toString('base64'))};
  await img.decode();
  const canvas = document.createElement('canvas');
  canvas.width = 768;
  canvas.height = 432;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(img, 0, 0, 768, 432, 0, 0, 768, 432);
  return canvas.toDataURL('image/jpeg', 0.92);
})()
`;

const scriptFile = join(repoRoot, 'out', 'cover-cut.js');
writeFileSync(scriptFile, script);

const result = execFileSync('node', [join(here, 'render-once.mjs'), scriptFile], {
  encoding: 'utf8',
  maxBuffer: 64 * 1024 * 1024,
});
// The script answers with a data URL: the bytes are what is after its comma.
const payload = result.replace(/\s+/g, '').split(',').pop();
writeFileSync(outPath, Buffer.from(payload, 'base64'));
console.log(`wrote ${outPath}`);
