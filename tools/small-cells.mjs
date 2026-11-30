// The contact sheet's small cells, cut out and blown up.
//
// The judge sees the cover at 768 pixels and the other screenshots at 253. A message carried by
// text in one of those small cells is a smudge, so each cell has to be looked at the way it is
// read.
//
//   node tools/small-cells.mjs

import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const here = fileURLToPath(new URL('.', import.meta.url));
const repoRoot = resolve(here, '..');
const sheetPath = join(repoRoot, 'out', 'contact-sheet.jpg');
const bytes = readFileSync(sheetPath);

// The kit's geometry: the cover fitted inside 768x480, then a gap of 4, then a row of cells
// 253 wide and 158 high.
const SHEET_WIDTH = 768;
const GAP = 4;
const COLUMNS = 3;
const CELL_W = Math.floor((SHEET_WIDTH - (COLUMNS - 1) * GAP) / COLUMNS);
const CELL_H = Math.floor((CELL_W * 5) / 8);
// The cover is fitted inside 768x480, so its height on the sheet follows from its shape.
const COVER_H = Math.floor((SHEET_WIDTH * 480) / 768);
const ROW_TOP = COVER_H + GAP;

const names = ['distance', 'controls', 'ko'];

// One browser, one pass: the three cells are cut in the same page, so the tool costs one
// launch rather than three.
const script = `
(async () => {
  const img = new Image();
  img.src = 'data:image/jpeg;base64,' + ${JSON.stringify(bytes.toString('base64'))};
  await img.decode();
  const out = [];
  for (let i = 0; i < ${COLUMNS}; i += 1) {
    const canvas = document.createElement('canvas');
    canvas.width = ${CELL_W} * 3;
    canvas.height = ${CELL_H} * 3;
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(img, i * (${CELL_W} + ${GAP}), ${ROW_TOP}, ${CELL_W}, ${CELL_H}, 0, 0, ${CELL_W} * 3, ${CELL_H} * 3);
    out.push(canvas.toDataURL('image/jpeg', 0.95));
  }
  return out.join('|');
})()
`;

const scriptFile = join(repoRoot, 'out', 'cut-cells.js');
writeFileSync(scriptFile, script);
const result = execFileSync('node', [join(here, 'render-once.mjs'), scriptFile], {
  encoding: 'utf8',
  maxBuffer: 64 * 1024 * 1024,
});
result
  .replace(/\s+/g, '')
  .split('|')
  .forEach((part, i) => {
    const path = join(repoRoot, 'out', `cell-${names[i]}.jpg`);
    writeFileSync(path, Buffer.from(part.split(',').pop(), 'base64'));
    console.log(`wrote ${path}`);
  });
