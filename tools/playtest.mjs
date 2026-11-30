// The play-test harness: it serves game/ over HTTP, drives the real Chromium over the DevTools
// protocol, sends real key events, watches the console and the network, and takes screenshots.
//
// This is a development instrument. It lives outside game/ and is not part of the entry.
//
//   node tools/playtest.mjs                 the whole check: boot, movement, attacks, guard, KO
//   node tools/playtest.mjs --shot          take the four screenshots into screenshots/
//
// The Chromium it drives is the one in the local Playwright cache; no package is installed and
// nothing is fetched from the network.

import { createReadStream, existsSync, mkdirSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));
const repoRoot = resolve(here, '..');
const gameRoot = join(repoRoot, 'game');
const CHROME = '/home/muse-newapi/.cache/ms-playwright/chromium-1255/chrome-linux-arm64/chrome';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
};

/** Serve game/ on a free port. Nothing outside game/ is served. */
function serveGame() {
  const server = createServer((request, response) => {
    const url = new URL(request.url ?? '/', 'http://localhost');
    let pathname = decodeURIComponent(url.pathname);
    if (pathname.endsWith('/')) pathname += 'index.html';
    const file = resolve(join(gameRoot, normalize(pathname)));
    if (file !== gameRoot && !file.startsWith(gameRoot + sep)) {
      response.writeHead(403).end('forbidden');
      return;
    }
    if (!existsSync(file) || !statSync(file).isFile()) {
      response.writeHead(404).end('not found');
      return;
    }
    response.writeHead(200, {
      'content-type': MIME[extname(file).toLowerCase()] ?? 'application/octet-stream',
      'cache-control': 'no-store',
    });
    createReadStream(file).pipe(response);
  });
  return new Promise((resolvePort) => {
    server.listen(0, '127.0.0.1', () => resolvePort({ server, port: server.address().port }));
  });
}

/** Start the Chromium with the DevTools port open and no sandbox. */
async function startChrome() {
  const port = 9333 + Math.floor(Math.random() * 400);
  const child = spawn(
    CHROME,
    [
      '--headless=new',
      '--no-sandbox',
      '--disable-gpu',
      '--disable-dev-shm-usage',
      '--hide-scrollbars',
      '--window-size=1280,720',
      `--remote-debugging-port=${port}`,
      '--remote-allow-origins=*',
      'about:blank',
    ],
    { stdio: ['ignore', 'ignore', 'pipe'] },
  );
  child.stderr.on('data', () => {});
  for (let attempt = 0; attempt < 100; attempt += 1) {
    await new Promise((r) => setTimeout(r, 100));
    try {
      const response = await fetch(`http://127.0.0.1:${port}/json/version`);
      if (response.ok) return { child, port };
    } catch {
      // Not up yet.
    }
  }
  throw new Error('Chromium did not open its debugging port');
}

/** A DevTools protocol client over the browser's WebSocket. */
class DevTools {
  constructor(url) {
    this.socket = new WebSocket(url);
    this.nextId = 1;
    this.pending = new Map();
    this.listeners = [];
    this.ready = new Promise((resolveOpen, rejectOpen) => {
      this.socket.addEventListener('open', () => resolveOpen());
      this.socket.addEventListener('error', (event) => rejectOpen(new Error(`socket error: ${event.message ?? 'unknown'}`)));
    });
    this.socket.addEventListener('message', (event) => {
      const message = JSON.parse(event.data);
      if (message.id && this.pending.has(message.id)) {
        const { resolve: done, reject } = this.pending.get(message.id);
        this.pending.delete(message.id);
        if (message.error) reject(new Error(`${message.error.message} (${JSON.stringify(message.error.data ?? '')})`));
        else done(message.result);
        return;
      }
      for (const listener of this.listeners) listener(message);
    });
  }

  /** Send a command and wait for its answer. */
  async send(method, params = {}, sessionId) {
    await this.ready;
    const id = this.nextId++;
    const payload = { id, method, params };
    if (sessionId) payload.sessionId = sessionId;
    this.socket.send(JSON.stringify(payload));
    return new Promise((done, reject) => {
      this.pending.set(id, { resolve: done, reject });
      setTimeout(() => {
        if (this.pending.has(id)) {
          this.pending.delete(id);
          reject(new Error(`timeout on ${method}`));
        }
      }, 20000);
    });
  }

  on(listener) {
    this.listeners.push(listener);
  }

  close() {
    this.socket.close();
  }
}

/** One page: a target in the browser, its console messages and its network requests. */
class Page {
  constructor(devtools, targetId) {
    this.devtools = devtools;
    this.targetId = targetId;
    this.console = [];
    this.errors = [];
    this.requests = [];
    this.sessionId = null;
  }

  static async open(devtools, url) {
    // The page must be the FOREGROUND target: a background target never runs
    // requestAnimationFrame, so the game's loop never starts and no state appears.
    // The browser already opens one page, so that one is used and brought forward.
    const { targetInfos } = await devtools.send('Target.getTargets');
    let targetId = targetInfos.find((t) => t.type === 'page')?.targetId;
    if (!targetId) {
      ({ targetId } = await devtools.send('Target.createTarget', { url: 'about:blank' }));
    }
    await devtools.send('Target.activateTarget', { targetId });
    const page = new Page(devtools, targetId);
    const { sessionId } = await devtools.send('Target.attachToTarget', { targetId, flatten: true });
    page.sessionId = sessionId;
    devtools.on((message) => {
      if (message.sessionId !== sessionId) return;
      if (message.method === 'Runtime.consoleAPICalled') {
        const text = (message.params.args ?? [])
          .map((arg) => arg.value ?? arg.description ?? arg.type)
          .join(' ');
        page.console.push({ level: message.params.type, text });
        if (message.params.type === 'error') console.log(`PAGE ERROR  ${text}`);
      }
      if (message.method === 'Runtime.exceptionThrown') {
        const text = message.params.exceptionDetails?.exception?.description ?? 'unknown error';
        page.errors.push(text);
        console.log(`PAGE ERROR  ${text}`);
      }
      if (message.method === 'Network.requestWillBeSent') {
        page.requests.push(message.params.request.url);
      }
    });
    await page.send('Runtime.enable');
    await page.send('Network.enable');
    await page.send('Page.enable');
    // The headless browser throttles requestAnimationFrame in a page that is not focused, and
    // the game's loop is driven by requestAnimationFrame, so without these two the loop stalls
    // and every check fails at random. Focus the page and turn the throttling off.
    await page.send('Emulation.setFocusEmulationEnabled', { enabled: true });
    await page.send('Page.setWebLifecycleState', { state: 'active' });
    await page.send('Page.navigate', { url });
    // Wait for the game's own boot: the module attaches its key listener when it runs, and a
    // key pressed before that is lost.
    for (let attempt = 0; attempt < 100; attempt += 1) {
      const up = await page.evaluate('typeof window.__deadweight');
      if (up === 'object') break;
      await page.wait(50);
    }
    return page;
  }

  send(method, params = {}) {
    return this.devtools.send(method, params, this.sessionId);
  }

  /**
   * Make the viewport exactly the canvas's own size.
   *
   * The page centres the canvas in the window and leaves black bars where the window is wider
   * than the canvas is tall. A screenshot with those bars in it shows the fight smaller than it
   * is, and the judge's contact sheet shrinks the picture again. The viewport is set to the
   * canvas's own 1280x720, so the canvas fills the frame edge to edge.
   */
  async fitViewport(width = 1280, height = 720) {
    await this.send('Emulation.setDeviceMetricsOverride', {
      width,
      height,
      deviceScaleFactor: 1,
      mobile: false,
    });
  }

  /** Wait a while, in real milliseconds. */
  wait(ms) {
    return new Promise((done) => setTimeout(done, ms));
  }

  /** Press and release a key, with the real key codes the browser expects. */
  async key(code, key, keyCode, downTime = 40) {
    const common = { code, key, windowsVirtualKeyCode: keyCode, nativeVirtualKeyCode: keyCode };
    await this.send('Input.dispatchKeyEvent', { type: 'keyDown', ...common });
    await this.wait(downTime);
    await this.send('Input.dispatchKeyEvent', { type: 'keyUp', ...common });
  }

  /** Hold a key down for a while. */
  async hold(code, key, keyCode, ms) {
    const common = { code, key, windowsVirtualKeyCode: keyCode, nativeVirtualKeyCode: keyCode };
    await this.send('Input.dispatchKeyEvent', { type: 'keyDown', ...common });
    await this.wait(ms);
    await this.send('Input.dispatchKeyEvent', { type: 'keyUp', ...common });
  }

  /** Press a key down and leave it down. */
  async down(code, key, keyCode) {
    const common = { code, key, windowsVirtualKeyCode: keyCode, nativeVirtualKeyCode: keyCode };
    await this.send('Input.dispatchKeyEvent', { type: 'keyDown', ...common });
  }

  /** Let a key up. */
  async up(code, key, keyCode) {
    const common = { code, key, windowsVirtualKeyCode: keyCode, nativeVirtualKeyCode: keyCode };
    await this.send('Input.dispatchKeyEvent', { type: 'keyUp', ...common });
  }

  /** Read a value out of the page. */
  async evaluate(expression) {
    const result = await this.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (result.exceptionDetails) {
      throw new Error(`page threw: ${result.exceptionDetails.exception?.description ?? 'unknown'}`);
    }
    return result.result.value;
  }

  /** A screenshot of the page, as JPEG bytes. */
  async screenshot(quality = 88) {
    const { data } = await this.send('Page.captureScreenshot', { format: 'jpeg', quality, captureBeyondViewport: false });
    return Buffer.from(data, 'base64');
  }
}

/** The key codes the harness uses. */
const KEYS = {
  Enter: { key: 'Enter', keyCode: 13 },
  KeyA: { key: 'a', keyCode: 65 },
  KeyD: { key: 'd', keyCode: 68 },
  KeyW: { key: 'w', keyCode: 87 },
  KeyS: { key: 's', keyCode: 83 },
  KeyF: { key: 'f', keyCode: 70 },
  KeyG: { key: 'g', keyCode: 71 },
  KeyH: { key: 'h', keyCode: 72 },
  ArrowLeft: { key: 'ArrowLeft', keyCode: 37 },
  ArrowRight: { key: 'ArrowRight', keyCode: 39 },
  ArrowUp: { key: 'ArrowUp', keyCode: 38 },
  ArrowDown: { key: 'ArrowDown', keyCode: 40 },
  Comma: { key: ',', keyCode: 188 },
  Period: { key: '.', keyCode: 190 },
  Slash: { key: '/', keyCode: 191 },
  ShiftLeft: { key: 'Shift', keyCode: 16 },
};

/** Read the game's own state out of the page, for the checks. */
const READ_STATE = `(() => {
  const g = window.__deadweight;
  if (!g) return null;
  const m = g.match;
  return {
    phase: m.phase,
    round: m.round,
    wins: m.wins.slice(),
    clock: Math.round(m.clock * 10) / 10,
    p1: { x: Math.round(m.fighters[0].x), y: Math.round(m.fighters[0].y), hp: m.fighters[0].health, meter: m.fighters[0].meter, state: m.fighters[0].state, facing: m.fighters[0].facing, combo: m.fighters[0].combo },
    p2: { x: Math.round(m.fighters[1].x), y: Math.round(m.fighters[1].y), hp: m.fighters[1].health, meter: m.fighters[1].meter, state: m.fighters[1].state, facing: m.fighters[1].facing, combo: m.fighters[1].combo },
    sparks: m.effects.sparks.length,
    numbers: m.effects.numbers.length,
    callouts: m.effects.callouts.map((c) => c.text),
    banners: m.effects.banners.map((b) => b.text),
    projectiles: m.projectiles.length,
    shotReady: window.__shotReady === true,
  };
})()`;

/**
 * The recorder of the peaks.
 *
 * The sparks, the damage numbers and the weapons in flight are gone a few frames after they
 * happen, so a check that samples the state can miss them. This recorder watches the game on
 * every frame and keeps the highest value each one reached, so a check can ask what the
 * highest was and be sure it saw the whole event.
 */
const START_RECORDER = `(() => {
  window.__peak = { sparks: 0, numbers: 0, projectiles: 0, p2states: [], p1states: [] };
  const step = () => {
    const g = window.__deadweight;
    if (g) {
      const m = g.match;
      const peak = window.__peak;
      peak.sparks = Math.max(peak.sparks, m.effects.sparks.length);
      peak.numbers = Math.max(peak.numbers, m.effects.numbers.length);
      peak.projectiles = Math.max(peak.projectiles, m.projectiles.length);
      peak.p2states.push(m.fighters[1].state);
      peak.p1states.push(m.fighters[0].state);
      if (peak.p2states.length > 600) peak.p2states.shift();
      if (peak.p1states.length > 600) peak.p1states.shift();
    }
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
})()`;

/** Put the peaks back to zero, so each check reads its own event. */
const RESET_PEAK = `(() => {
  const peak = window.__peak;
  peak.sparks = 0;
  peak.numbers = 0;
  peak.projectiles = 0;
  peak.p2states = [];
  peak.p1states = [];
})()`;

/** Read the peaks. */
const READ_PEAK = `(() => JSON.stringify(window.__peak))()`;

/** Put the two divers where the check needs them. */
const PLACE = (x1, x2) =>
  `(() => { const m = window.__deadweight.match; m.fighters[0].x = ${x1}; m.fighters[1].x = ${x2}; m.fighters[0].state = 'idle'; m.fighters[1].state = 'idle'; m.fighters[0].attack = null; m.fighters[1].attack = null; m.fighters[0].vx = 0; m.fighters[1].vx = 0; })()`;

/** Wait until the match reaches a phase, or give up after a few seconds. */
async function waitForPhase(page, phase, timeout = 6000) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    const current = await page.evaluate('window.__deadweight ? window.__deadweight.match.phase : null');
    if (current === phase) return phase;
    await page.wait(80);
  }
  const current = await page.evaluate('window.__deadweight ? window.__deadweight.match.phase : null');
  console.log(`WARN  waited for the phase ${phase}, the match is in ${current}`);
  return current;
}

/**
 * Poll the game's own state until a condition holds.
 *
 * The game runs on requestAnimationFrame, and the headless browser throttles that in a page
 * that is not focused, so a fixed sleep is a guess about how much of the loop ran. Polling
 * the state the check is about makes the check true whatever the frame rate does.
 *
 * @param {object} page     the page
 * @param {string} expr     a JavaScript expression, run in the page, that must be truthy
 * @param {number} timeout  how long to wait, in milliseconds
 */
async function waitFor(page, expr, timeout = 6000) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    const value = await page.evaluate(`(() => { try { return !!(${expr}); } catch (e) { return false; } })()`);
    if (value) return true;
    await page.wait(50);
  }
  return false;
}

/** The peaks the recorder has seen. */
async function peak(page) {
  return JSON.parse(await page.evaluate(READ_PEAK));
}

/**
 * Wait until a diver is free to act again.
 *
 * A diver in the middle of a move ignores the keyboard, so a press that lands during a move's
 * recovery is swallowed. A player waits for the move to end; the harness has to wait too, or
 * the press it sends is thrown away before the check ever sees it.
 */
async function waitReady(page, index = 0) {
  await waitFor(
    page,
    `window.__deadweight.match.fighters[${index}].state === 'idle' && !window.__deadweight.match.fighters[${index}].attack`,
  );
}

/** The checks the play-test makes. Each one prints PASS or FAIL. */
async function runChecks(page) {  const results = [];
  const check = (name, ok, detail) => {
    results.push({ name, ok, detail });
    console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
  };

  // The game must be up: it paints once and puts its state on the window.
  await waitFor(page, 'window.__deadweight');
  await page.evaluate(START_RECORDER);
  let state = await page.evaluate(READ_STATE);
  check('the game boots and reports its state', Boolean(state), state ? `phase ${state.phase}` : 'no state');

  // Enter starts the match.
  await page.key('Enter', KEYS.Enter.key, KEYS.Enter.keyCode);
  await waitFor(page, "window.__deadweight.match.phase === 'roundStart' || window.__deadweight.match.phase === 'fight'");
  state = await page.evaluate(READ_STATE);
  check('Enter starts the match', state.phase === 'roundStart' || state.phase === 'fight', `phase ${state.phase}`);

  // Wait for the round to begin.
  await waitForPhase(page, 'fight');
  state = await page.evaluate(READ_STATE);
  check('the round starts', state.phase === 'fight', `phase ${state.phase}`);
  const startX1 = state.p1.x;
  const startX2 = state.p2.x;

  // Player 1 walks right, player 2 walks left.
  await Promise.all([
    page.hold('KeyD', 'd', 68, 500),
    page.hold('ArrowLeft', 'ArrowLeft', 37, 500),
  ]);
  await waitFor(page, `window.__deadweight.match.fighters[0].x > ${startX1 + 20}`);
  state = await page.evaluate(READ_STATE);
  check('player 1 walks right', state.p1.x > startX1 + 20, `x ${startX1} -> ${state.p1.x}`);
  check('player 2 walks left', state.p2.x < startX2 - 20, `x ${startX2} -> ${state.p2.x}`);

  // Player 1 jumps.
  await page.evaluate(RESET_PEAK);
  await page.key('KeyW', 'w', 87);
  await waitFor(page, 'window.__deadweight.match.fighters[0].y < 540');
  state = await page.evaluate(READ_STATE);
  const jumpPeak = await peak(page);
  check(
    'player 1 jumps',
    jumpPeak.p1states.includes('jump'),
    `state ${state.p1.state}, y ${state.p1.y}, states ${[...new Set(jumpPeak.p1states)].join(',')}`,
  );
  await waitFor(page, 'window.__deadweight.match.fighters[0].y >= 540');

  // Put them close, then have player 1 hit player 2 with a light.
  await page.evaluate(PLACE(640, 706));
  await page.evaluate(RESET_PEAK);
  await waitReady(page, 0);
  const hpBefore = (await page.evaluate(READ_STATE)).p2.hp;
  await page.key('KeyF', 'f', 70);
  await waitFor(page, `window.__deadweight.match.fighters[1].health < ${hpBefore}`);
  await waitFor(page, 'window.__peak.sparks > 0 || window.__peak.numbers > 0');
  state = await page.evaluate(READ_STATE);
  const lightPeak = await peak(page);
  check('a light attack damages the opponent', state.p2.hp < hpBefore, `hp ${hpBefore} -> ${state.p2.hp}`);
  check(
    'the hit makes sparks and a number',
    lightPeak.sparks > 0 || lightPeak.numbers > 0,
    `sparks ${lightPeak.sparks}, numbers ${lightPeak.numbers}`,
  );
  check('landing a hit fills the super meter', state.p1.meter > 0, `meter ${state.p1.meter}`);

  // A heavy knocks down and hurts more.
  await page.evaluate(PLACE(600, 668));
  await page.evaluate(RESET_PEAK);
  await waitReady(page, 0);
  const hpBeforeHeavy = (await page.evaluate(READ_STATE)).p2.hp;
  await page.key('KeyG', 'g', 71);
  await waitFor(page, `window.__deadweight.match.fighters[1].health < ${hpBeforeHeavy}`);
  await waitFor(page, 'window.__peak.p2states.includes("knockdown") || window.__peak.p2states.includes("getup")');
  state = await page.evaluate(READ_STATE);
  const heavyPeak = await peak(page);
  check('a heavy attack hurts more than a light', hpBeforeHeavy - state.p2.hp >= 12, `lost ${hpBeforeHeavy - state.p2.hp}`);
  check(
    'a heavy knocks the opponent down',
    heavyPeak.p2states.includes('knockdown') || heavyPeak.p2states.includes('getup'),
    `states ${[...new Set(heavyPeak.p2states)].join(',')}`,
  );

  // A block: player 2 holds away while player 1 attacks.
  await page.evaluate(PLACE(640, 706));
  await page.evaluate(RESET_PEAK);
  await waitReady(page, 0);
  const hpBeforeBlock = (await page.evaluate(READ_STATE)).p2.hp;
  await page.down('ArrowRight', 'ArrowRight', 39);
  await waitFor(page, "window.__deadweight.match.fighters[1].state === 'guard'");
  await page.key('KeyF', 'f', 70);
  await waitFor(page, `window.__deadweight.match.fighters[1].health < ${hpBeforeBlock}`);
  state = await page.evaluate(READ_STATE);
  const blockPeak = await peak(page);
  await page.up('ArrowRight', 'ArrowRight', 39);
  const blockedLoss = hpBeforeBlock - state.p2.hp;
  check('a blocked hit only chips', blockedLoss > 0 && blockedLoss <= 3, `lost ${blockedLoss}`);
  check('the guard bubble is up while blocking', state.p2.state === 'guard', `state ${state.p2.state}`);
  check('a blocked hit does not knock the diver down', !blockPeak.p2states.includes('knockdown'), `states ${[...new Set(blockPeak.p2states)].join(',')}`);

  // A special throws a projectile.
  await page.evaluate(PLACE(500, 900));
  await page.evaluate(RESET_PEAK);
  await waitReady(page, 0);
  await page.key('KeyH', 'h', 72);
  // The weapon is thrown on the frame the move starts and is gone a moment later, so the
  // recorder keeps the highest number of weapons in flight.
  await waitFor(page, 'window.__peak.projectiles > 0');
  const specialPeak = await peak(page);
  check('a special throws a projectile', specialPeak.projectiles > 0, `projectiles ${specialPeak.projectiles}`);
  await waitFor(page, 'window.__deadweight.match.projectiles.length === 0');

  // Player 2 attacks with their own keys.
  await page.evaluate(PLACE(700, 766));
  await waitReady(page, 1);
  const hpBeforeP2 = (await page.evaluate(READ_STATE)).p1.hp;
  await page.key('Comma', ',', 188);
  await waitFor(page, `window.__deadweight.match.fighters[0].health < ${hpBeforeP2}`);
  state = await page.evaluate(READ_STATE);
  check('player 2 can attack too', state.p1.hp < hpBeforeP2, `hp ${hpBeforeP2} -> ${state.p1.hp}`);

  // A super: it needs a full meter and it costs the meter.
  await page.evaluate(`(() => { window.__deadweight.match.fighters[0].meter = 100; })()`);
  await page.evaluate(PLACE(600, 664));
  await waitReady(page, 0);
  await page.key('ShiftLeft', 'Shift', 16);
  await waitFor(page, 'window.__deadweight.match.fighters[0].meter < 100');
  state = await page.evaluate(READ_STATE);
  check('a super comes out at a full meter', state.p1.meter < 100, `meter ${state.p1.meter}`);

  // A knockout: drain player 2 and land a heavy.
  await page.evaluate(`(() => { const m = window.__deadweight.match; m.p1 = null; })()`).catch(() => {});
  await page.evaluate(PLACE(600, 668));
  await page.evaluate(`(() => { window.__deadweight.match.fighters[1].health = 5; })()`);
  await page.key('KeyG', 'g', 71);
  await waitForPhase(page, 'roundEnd');
  state = await page.evaluate(READ_STATE);
  check('a knockout ends the round', state.phase === 'roundEnd', `phase ${state.phase}`);
  check('the knockout banner names the winner', state.banners.some((b) => b.includes('WINS')), state.banners.join('|'));

  // The match ends after two rounds and can be restarted.
  // The round must be running again before the next knockout can land: endRound() ignores a
  // hit while the round is already over.
  await waitForPhase(page, 'fight');
  await page.evaluate(`(() => { const m = window.__deadweight.match; m.wins = [1, 1]; m.fighters[0].health = 140; m.fighters[1].health = 5; })()`);
  await page.evaluate(PLACE(600, 668));
  // The super that came out a moment ago is still recovering, and a diver in the middle of a
  // move ignores the keyboard, so the press waits until the diver is free again.
  await waitReady(page, 0);
  await page.key('KeyG', 'g', 71);
  await waitForPhase(page, 'matchEnd');
  state = await page.evaluate(READ_STATE);
  check('the match ends with a winner', state.phase === 'matchEnd', `phase ${state.phase}, wins ${state.wins.join('-')}, round ${state.round}`);
  await page.key('Enter', 'Enter', 13);
  await waitFor(page, 'window.__deadweight.match.round === 1 && window.__deadweight.match.wins[0] === 0 && window.__deadweight.match.wins[1] === 0');
  state = await page.evaluate(READ_STATE);
  check('Enter restarts the match', state.round === 1 && state.wins[0] === 0 && state.wins[1] === 0, `round ${state.round}, wins ${state.wins}`);

  // Nothing may leave the machine.
  const external = page.requests.filter((url) => !url.startsWith(`http://127.0.0.1:`) && !url.startsWith('data:') && !url.startsWith('about:'));
  check('no request goes out to the network', external.length === 0, external.join(', '));

  const errors = page.errors.concat(page.console.filter((c) => c.level === 'error').map((c) => c.text));
  check('no console errors', errors.length === 0, errors.join(' | '));

  return results;
}

/** Take the four screenshots, each from its own scene. */
async function takeShots(page, port) {
  const shots = [
    { name: '1-cover.jpg', query: '?shot=cover&seed=7' },
    { name: '2-distance.jpg', query: '?shot=distance&seed=7' },
    { name: '3-controls.jpg', query: '?shot=controls&seed=7' },
    { name: '4-ko.jpg', query: '?shot=ko&seed=7' },
  ];
  const dir = join(repoRoot, 'screenshots');
  mkdirSync(dir, { recursive: true });
  for (const shot of shots) {
    await page.send('Page.navigate', { url: `http://127.0.0.1:${port}/index.html${shot.query}` });
    await page.wait(900);
    const ready = await page.evaluate('window.__shotReady === true');
    if (!ready) console.log(`WARN  ${shot.name}: the scene did not report ready`);
    // The viewport is the canvas's own size, so the screenshot has no black bars in it.
    await page.fitViewport(1280, 720);
    await page.wait(150);
    const bytes = await page.screenshot(86);
    writeFileSync(join(dir, shot.name), bytes);
    console.log(`SHOT  ${shot.name}  ${bytes.length} bytes`);
  }
}

/** Run the harness. */
async function main() {
  const args = process.argv.slice(2);
  const onlyShots = args.includes('--shot');
  const { server, port } = await serveGame();
  const { child, port: debugPort } = await startChrome();
  const version = await (await fetch(`http://127.0.0.1:${debugPort}/json/version`)).json();
  const devtools = new DevTools(version.webSocketDebuggerUrl);
  let page;
  try {
    page = await Page.open(devtools, `http://127.0.0.1:${port}/index.html`);
    if (onlyShots) {
      await takeShots(page, port);
    } else {
      const results = await runChecks(page);
      const failed = results.filter((r) => !r.ok);
      console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
      if (failed.length) process.exitCode = 1;
    }
  } finally {
    devtools.close();
    child.kill();
    server.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
