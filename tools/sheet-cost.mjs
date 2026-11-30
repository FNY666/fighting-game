// The contact sheet, measured.
//
// The judge sees one sheet: the cover fitted inside 768 by 480 on top, and the rest in a row
// beneath it. The sheet's height follows from the images' own shapes, so it has to be measured
// rather than assumed: the sheet's token cost is what decides how much of the source outline
// the judge gets to read.
//
//   node tools/sheet-cost.mjs

import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));
const repoRoot = resolve(here, '..');

const SHEET_WIDTH = 768;
const COVER_BOX = { width: 768, height: 480 };
const GAP2 = 4;
const ENTRY_TOKENS = 1536;
const BYTES_PER_TOKEN = 3;

// Read the size of each JPEG from its own header, so nothing has to be decoded.
function jpegSize(bytes) {
  let i = 2;
  while (i < bytes.length) {
    if (bytes[i] !== 0xff) {
      i += 1;
      continue;
    }
    const marker = bytes[i + 1];
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      return { height: bytes.readUInt16BE(i + 5), width: bytes.readUInt16BE(i + 7) };
    }
    i += 2 + bytes.readUInt16BE(i + 2);
  }
  throw new Error('no JPEG size marker found');
}

/** Fit an image inside a box, the way the kit does: inside, never enlarged. */
function fit(image, box) {
  const scale = Math.min(box.width / image.width, box.height / image.height, 1);
  return {
    width: Math.max(1, Math.floor(image.width * scale)),
    height: Math.max(1, Math.floor(image.height * scale)),
  };
}

/** The kit's own token prices, the dearest family winning. */
function tokens(width, height) {
  const anthropic = Math.min(Math.ceil(width / 28) * Math.ceil(height / 28), 4784);
  const scaled = Math.min(1, 2048 / Math.max(width, height));
  const tiles =
    Math.ceil(Math.ceil(width * scaled) / 512) * Math.ceil(Math.ceil(height * scaled) / 512);
  const openai = Math.max(
    Math.ceil(Math.min(Math.ceil(width / 32) * Math.ceil(height / 32), 3e4) * 1.2),
    85 + 170 * tiles,
  );
  const google = Math.max(
    258 * (width <= 384 && height <= 384 ? 1 : Math.ceil(width / 768) * Math.ceil(height / 768)),
    1120,
  );
  return { tokens: Math.max(anthropic, openai, google), anthropic, openai, google };
}

const dossier = JSON.parse(readFileSync(join(repoRoot, 'out', 'dossier.json'), 'utf8'));
const images = dossier.images.map((image) => ({
  name: image.name,
  ...jpegSize(Buffer.from(image.base64, 'base64')),
}));
console.log('the screenshots:');
for (const image of images) {
  console.log(`  ${image.name}  ${image.width}x${image.height}`);
}

const cover = images[0];
const rest = images.slice(1);
const columns = Math.min(Math.max(rest.length, 2), 4);
const cellWidth = Math.floor((SHEET_WIDTH - (columns - 1) * GAP2) / columns);
const cellHeight = Math.floor((cellWidth * 5) / 8);

const top = fit(cover, COVER_BOX);
const cells = rest.map((image) => fit(image, { width: cellWidth, height: cellHeight }));
const rowHeight = Math.max(...cells.map((c) => c.height));
const sheetHeight = top.height + GAP2 + rowHeight;

console.log(`\nthe cover fits into ${top.width}x${top.height}`);
console.log(`the rest sit in ${columns} cells of ${cellWidth}x${cellHeight}, so the row is ${rowHeight} tall`);
console.log(`the sheet is ${SHEET_WIDTH}x${sheetHeight}`);

const price = tokens(SHEET_WIDTH, sheetHeight);
console.log(
  `the sheet costs ${price.tokens} tokens (anthropic ${price.anthropic}, openai ${price.openai}, google ${price.google})`,
);
const textTokens = ENTRY_TOKENS - price.tokens;
console.log(`the text gets ${textTokens} tokens, about ${textTokens * BYTES_PER_TOKEN} bytes`);
