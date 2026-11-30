// The judge's view of any dossier, measured with the kit's own code.
//
// The judge sees one contact sheet of the screenshots and an outline of the source, cut to a
// budget of 1536 input tokens an entry. This tool runs the kit's own module that builds that
// view, so the outline it prints is the outline the judge gets.
//
//   node tools/kit-judge-view.mjs [dossier.json]

import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));
const repoRoot = resolve(here, '..');
const out = join(repoRoot, 'out');
mkdirSync(out, { recursive: true });

const dossierPath = process.argv[2] ?? join(out, 'dossier.json');
const dossier = JSON.parse(readFileSync(dossierPath, 'utf8'));

// The kit's module, lifted out of its bundle.
const KIT_CLI =
  '/home/muse-newapi/makefun-fighting-game/kit-latest/kit/best-two-player-fighting-game-20261129-1200-kit/cli/makefun.mjs';
const bundle = readFileSync(KIT_CLI, 'utf8');

function sliceModule(marker) {
  const start = bundle.indexOf(marker);
  if (start < 0) throw new Error(`the kit has no ${marker}`);
  const end = bundle.indexOf('\n// server/', start + 10);
  if (end < 0) throw new Error(`${marker} has no end`);
  return bundle.slice(start, end);
}

const standIns = [
  'globalThis.dist_default = () => { throw new Error("the kit\'s image library is not loaded here"); };',
  'var init_dist = () => {};',
  'var init_dossier = () => {};',
  'var init_policy = () => {};',
  'var init_judge_call = () => {};',
].join('\n');

const wrapped = [
  'const BYTES_PER_INPUT_TOKEN = 3;',
  'var __esm = (fn4, res, err2) => function __init() { if (err2) throw err2[0]; try { return fn4 && (res = (0, fn4[__getOwnPropNames(fn4)[0]])(fn4 = 0)), res; } catch (e13) { throw err2 = [e13], e13; } };',
  'var __getOwnPropNames = (o) => Object.getOwnPropertyNames(o);',
  'var __export = (target, all) => { for (const name in all) Object.defineProperty(target, name, { get: all[name], enumerable: true }); };',
  standIns,
  sliceModule('// server/judging/dossier-view-budget.ts'),
  sliceModule('// server/judging/dossier-view.ts'),
  'init_dossier_view();',
  'export { viewText, DOSSIER_VIEW_ENTRY_TOKENS, BYTES_PER_INPUT_TOKEN, SHEET_WIDTH, COVER_BOX, GAP2 };',
].join('\n\n');

const lifted = join(out, 'kit-dossier-view.mjs');
writeFileSync(lifted, wrapped);
const module = await import(`file://${lifted}`);

/** Read a JPEG's size from its own header, so nothing has to be decoded. */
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

/** Fit an image inside a box the way the kit does: inside, never enlarged. */
function fit(image, box) {
  const scale = Math.min(box.width / image.width, box.height / image.height, 1);
  return {
    width: Math.max(1, Math.floor(image.width * scale)),
    height: Math.max(1, Math.floor(image.height * scale)),
  };
}

const images = dossier.images.map((image) => ({
  name: image.name,
  ...jpegSize(Buffer.from(image.base64, 'base64')),
}));
const cover = images[0];
const rest = images.slice(1);
const columns = Math.min(Math.max(rest.length, 2), 4);
const cellWidth = Math.floor((module.SHEET_WIDTH - (columns - 1) * module.GAP2) / columns);
const cellHeight = Math.floor((cellWidth * 5) / 8);
const top = fit(cover, module.COVER_BOX);
const cells = rest.map((image) => fit(image, { width: cellWidth, height: cellHeight }));
const sheetWidth = module.SHEET_WIDTH;
const sheetHeight = top.height + module.GAP2 + Math.max(...cells.map((c) => c.height));

/** The kit's own token prices, the dearest image family winning. */
function imageTokens(width, height) {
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
  return Math.max(anthropic, openai, google);
}

const pictureTokens = imageTokens(sheetWidth, sheetHeight);
const entryTokens = module.DOSSIER_VIEW_ENTRY_TOKENS;
const budget = (entryTokens - pictureTokens) * module.BYTES_PER_INPUT_TOKEN;

console.log(`dossier: ${dossierPath}`);
console.log(`the sheet is ${sheetWidth}x${sheetHeight} and costs ${pictureTokens} tokens`);
console.log(`the text gets ${entryTokens - pictureTokens} tokens, about ${budget} bytes`);

const view = module.viewText(dossier.text, budget, dossier.images.length, false);
console.log(`the view's form is "${view.form}", ${view.decls} declarations, ${view.bodies} bodies`);
console.log(`the view is ${Buffer.byteLength(view.text, 'utf8')} bytes`);
console.log('\n--- the judge reads this ---');
console.log(view.text);
writeFileSync(join(out, 'judge-view.txt'), view.text);
