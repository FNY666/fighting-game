// Run one script in a headless browser and print what it returns.
//
//   node tools/render-once.mjs <script-file.js>
//
// The script runs in the page and its promise's value comes back as text. This is the one
// small piece of browser plumbing the other tools need, kept on its own so they do not each
// carry a copy of it.

import { readFileSync } from 'node:fs';
import { spawn } from 'node:child_process';

const scriptFile = process.argv[2];
if (!scriptFile) {
  console.error('render-once: no script given');
  process.exit(1);
}
const script = readFileSync(scriptFile, 'utf8');

const chrome = '/home/muse-newapi/.cache/ms-playwright/chromium-1255/chrome-linux-arm64/chrome';
const port = 9700 + Math.floor(Math.random() * 300);
const child = spawn(
  chrome,
  [
    '--headless=new',
    '--no-sandbox',
    '--disable-gpu',
    `--remote-debugging-port=${port}`,
    '--remote-allow-origins=*',
    'about:blank',
  ],
  { stdio: ['ignore', 'ignore', 'pipe'] },
);
child.stderr.on('data', () => {});

let version;
for (let attempt = 0; attempt < 120; attempt += 1) {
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
  console.error('render-once: Chromium did not open its debugging port');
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
    }, 60000);
  });
};

const { targetInfos } = await send('Target.getTargets');
const targetId = targetInfos.find((t) => t.type === 'page')?.targetId;
await send('Target.activateTarget', { targetId });
const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
await send('Runtime.enable', {}, sessionId);
await send('Page.enable', {}, sessionId);
await send('Page.navigate', { url: 'about:blank' }, sessionId);
await new Promise((r) => setTimeout(r, 400));

const result = await send(
  'Runtime.evaluate',
  { expression: script, returnByValue: true, awaitPromise: true },
  sessionId,
);

socket.close();
child.kill();

if (result.exceptionDetails) {
  console.error(`render-once: the page threw: ${result.exceptionDetails.exception?.description}`);
  process.exit(1);
}
process.stdout.write(String(result.result.value ?? ''));
