// The contact sheet the judge actually reads.
//
// The kit composes one JPEG from the screenshots: the cover fitted inside 768x480 on top, and
// the rest in a row beneath it in cells of 253x158. The judge sees that sheet and nothing else,
// so it is what the screenshots have to work in.
//
// This tool builds the same sheet with the same geometry, so the entry can be looked at the
// way it will be judged.
//
//   node tools/contact-sheet.mjs [out.jpg]

import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const here = fileURLToPath(new URL('.', import.meta.url));
const repoRoot = resolve(here, '..');
const shotsDir = join(repoRoot, 'screenshots');
const outPath = process.argv[2] ?? join(repoRoot, 'out', 'contact-sheet.jpg');

// The kit's geometry, measured from cli/makefun.mjs: SHEET_WIDTH 768, GAP 4, COVER_BOX
// 768x480, and the rest in cells of (768 - 3 * 4) / 4 wide, five-eighths as high.
const SHEET_WIDTH = 768;
const GAP = 4;
const COVER = { width: 768, height: 480 };
const names = readdirSync(shotsDir).filter((n) => /\.(jpg|jpeg|png)$/i.test(n)).sort();
if (names.length === 0) {
  console.error('contact-sheet: no screenshots');
  process.exit(1);
}

const columns = Math.min(Math.max(names.length - 1, 2), 4);
const cellWidth = Math.floor((SHEET_WIDTH - (columns - 1) * GAP) / columns);
const cellHeight = Math.floor((cellWidth * 5) / 8);

console.log(`cover cell  ${COVER.width}x${COVER.height}`);
console.log(`rest cells  ${cellWidth}x${cellHeight}  (${columns} in a row)`);

// The compositing is done with the browser's canvas, which is already a dependency of the
// play-test harness, so nothing new is installed.
const cells = names.map((name, i) => {
  const box = i === 0 ? COVER : { width: cellWidth, height: cellHeight };
  const bytes = readFileSync(join(shotsDir, name));
  return { name, box, base64: bytes.toString('base64') };
});

const script = `
(async () => {
  const cells = ${JSON.stringify(cells)};
  const GAP = ${GAP};
  const rows = [[cells[0]]];
  const rest = cells.slice(1);
  for (let i = 0; i < rest.length; i += ${columns}) rows.push(rest.slice(i, i + ${columns}));
  const rowWidth = (row) => row.reduce((n, c) => n + c.box.width, 0) + (row.length - 1) * GAP;
  const width = Math.max(...rows.map(rowWidth));
  const height = rows.reduce((sum, row) => sum + Math.max(...row.map((c) => c.box.height)) + GAP, GAP);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, width, height);
  const load = (src) => new Promise((done) => {
    const img = new Image();
    img.onload = () => done(img);
    img.src = 'data:image/jpeg;base64,' + src;
  });
  let top = GAP;
  for (const row of rows) {
    const rowH = Math.max(...row.map((c) => c.box.height));
    let left = Math.floor((width - rowWidth(row)) / 2);
    for (const cell of row) {
      const img = await load(cell.base64);
      // The kit's fit: inside the box, never enlarged.
      const scale = Math.min(cell.box.width / img.width, cell.box.height / img.height, 1);
      const w = Math.round(img.width * scale);
      const h = Math.round(img.height * scale);
      ctx.drawImage(img, left + Math.floor((cell.box.width - w) / 2), top + Math.floor((rowH - h) / 2), w, h);
      left += cell.box.width + GAP;
    }
    top += rowH + GAP;
  }
  return canvas.toDataURL('image/jpeg', 0.9);
})()
`;

const chrome = '/home/muse-newapi/.cache/ms-playwright/chromium-1255/chrome-linux-arm64/chrome';
const { spawn } = await import('node:child_process');
const port = 9400 + Math.floor(Math.random() * 300);
const child = spawn(chrome, [
  '--headless=new',
  '--no-sandbox',
  '--disable-gpu',
  `--remote-debugging-port=${port}`,
  '--remote-allow-origins=*',
  'about:blank',
], { stdio: ['ignore', 'ignore', 'pipe'] });
child.stderr.on('data', () => {});

let version;
for (let attempt = 0; attempt < 100; attempt += 1) {
  await new Promise((r) => setTimeout(r, 100));
  try {
    const response = await fetch(`http://127.0.0.1:${port}/json/version`);
    if (response.ok) {
      version = await response.json();
      break;
    }
  } catch {
    // Not up yet.
  }
}
if (!version) {
  console.error('contact-sheet: Chromium did not open its debugging port');
  child.kill();
  process.exit(1);
}

const socket = new WebSocket(version.webSocketDebuggerUrl);
let nextId = 1;
const pending = new Map();
socket.addEventListener('message', (event) => {
  const message = JSON.parse(event.data);
  if (message.id && pending.has(message.id)) {
    const { resolve: done, reject } = pending.get(message.id);
    pending.delete(message.id);
    if (message.error) reject(new Error(message.error.message));
    else done(message.result);
  }
});
await new Promise((done) => socket.addEventListener('open', done));

const send = (method, params = {}, sessionId) => {
  const id = nextId++;
  socket.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
  return new Promise((done, reject) => {
    pending.set(id, { resolve: done, reject });
    setTimeout(() => {
      if (pending.has(id)) {
        pending.delete(id);
        reject(new Error(`timeout on ${method}`));
      }
    }, 30000);
  });
};

const { targetInfos } = await send('Target.getTargets');
const targetId = targetInfos.find((t) => t.type === 'page')?.targetId;
await send('Target.activateTarget', { targetId });
const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
await send('Runtime.enable', {}, sessionId);
await send('Page.enable', {}, sessionId);
await send('Page.navigate', { url: 'about:blank' }, sessionId);
await new Promise((r) => setTimeout(r, 500));

const result = await send('Runtime.evaluate', {
  expression: script,
  returnByValue: true,
  awaitPromise: true,
}, sessionId);

if (result.exceptionDetails) {
  console.error(`contact-sheet: the page threw: ${result.exceptionDetails.exception?.description}`);
  socket.close();
  child.kill();
  process.exit(1);
}

const dataUrl = result.result.value;
writeFileSync(outPath, Buffer.from(dataUrl.split(',')[1], 'base64'));
console.log(`wrote ${outPath} (${readFileSync(outPath).length} bytes)`);

socket.close();
child.kill();
