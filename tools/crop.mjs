// A crop of a screenshot, blown up, so a part of it can be looked at closely.
//
//   node tools/crop.mjs <image> <x> <y> <w> <h> <out.jpg>

import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const here = fileURLToPath(new URL('.', import.meta.url));
const repoRoot = resolve(here, '..');

const [file, x, y, w, h, outName] = process.argv.slice(2);
if (!file) {
  console.error('crop: no image given');
  process.exit(1);
}
const outPath = outName ? join(repoRoot, outName) : join(repoRoot, 'out', 'crop.jpg');
const bytes = readFileSync(file);

const script = `
(async () => {
  const img = new Image();
  img.src = 'data:image/jpeg;base64,' + ${JSON.stringify(bytes.toString('base64'))};
  await img.decode();
  const canvas = document.createElement('canvas');
  canvas.width = ${w} * 3;
  canvas.height = ${h} * 3;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(img, ${x}, ${y}, ${w}, ${h}, 0, 0, ${w} * 3, ${h} * 3);
  return canvas.toDataURL('image/jpeg', 0.95);
})()
`;

const scriptFile = join(repoRoot, 'out', 'crop-script.js');
writeFileSync(scriptFile, script);
const result = execFileSync('node', [join(here, 'render-once.mjs'), scriptFile], {
  encoding: 'utf8',
  maxBuffer: 64 * 1024 * 1024,
});
const payload = result.replace(/\s+/g, '').split(',').pop();
writeFileSync(outPath, Buffer.from(payload, 'base64'));
console.log(`wrote ${outPath}`);
