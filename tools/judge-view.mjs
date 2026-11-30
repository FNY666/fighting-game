// The judge's view of the entry.
//
// The site does not send the judge the whole dossier. It sends a contact sheet of the
// screenshots and an outline of the source, cut to a budget of 1536 input tokens per entry
// (3 bytes to a token). The outline is built by the kit's own rules: the head of each file,
// then the declarations of each file in turn, until the budget runs out.
//
// This tool reproduces that cut with the kit's own detection rules, so the entry can be read
// the way it will be judged: what the judge sees, and nothing more.
//
//   node tools/judge-view.mjs

import { readFileSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));
const repoRoot = resolve(here, '..');
const out = join(repoRoot, 'out');
mkdirSync(out, { recursive: true });

// The kit's own numbers, read from cli/makefun.mjs.
const ENTRY_TOKENS = 1536;
const BYTES_PER_TOKEN = 3;
const DECL_MAX_BYTES = 96;

/**
 * What the contact sheet costs the judge, in tokens.
 *
 * The kit prices the sheet as the dearest of the three image families: Anthropic's
 * ceil(w / 28) * ceil(h / 28), OpenAI's tiles and Google's 768-pixel grid. The sheet is 768
 * wide and 642 tall: the cover at 480, a gap of 4, and the row of small cells at 158.
 */
function sheetTokens(width, height) {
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

const SHEET_WIDTH = 768;
const SHEET_HEIGHT = 480 + 4 + 158;
const imageTokens = sheetTokens(SHEET_WIDTH, SHEET_HEIGHT);
const budget = (ENTRY_TOKENS - imageTokens) * BYTES_PER_TOKEN;

// The bytes of a string as the kit counts them: the JSON encoding, two quotes and a comma.
const jsonBytes = (s) => Buffer.byteLength(JSON.stringify(s), 'utf8') - 2;

const dossier = JSON.parse(readFileSync(join(out, 'dossier.json'), 'utf8'));
const text = dossier.text;

// The kit reads the dossier's text as sections: a head, then a heading and a fenced body for
// each file. The language of a body comes from the fence's info string.
const headText = text.slice(0, text.indexOf('### '));
const sections = [];
{
  const lines = text.split('\n');
  let current = null;
  let inFence = false;
  let language = 'text';
  for (const line of lines) {
    if (line.startsWith('### ')) {
      current = { heading: line, body: [], language: 'text' };
      sections.push(current);
      continue;
    }
    if (current === null) continue;
    const fence = line.match(/^```(\w*)/);
    if (fence) {
      if (!inFence) {
        inFence = true;
        current.language = fence[1] || 'text';
      } else {
        inFence = false;
      }
      continue;
    }
    if (inFence) current.body.push(line);
  }
}

const JS_KEYWORDS = new Set([
  'if', 'for', 'while', 'switch', 'catch', 'return', 'function', 'class', 'do', 'else',
  'try', 'throw', 'typeof', 'delete', 'void', 'new', 'this', 'super', 'import', 'export',
  'default', 'await', 'yield', 'const', 'let', 'var', 'in', 'of', 'instanceof',
]);

/** The kit's own test for a line that declares something, for a JavaScript file. */
function jsDeclares(t, top) {
  if (/^(export\s+(default\s+)?)?(async\s+)?function\b/.test(t)) return true;
  if (/^(export\s+(default\s+)?)?(abstract\s+)?class\s+[\w$]/.test(t)) return true;
  if (/^export\b/.test(t)) return true;
  if (
    /^(const|let|var)\s+[\w$]+\s*(:[^=]+)?=\s*(async\s+)?(function\b|\([^)]*\)\s*(:[^=]+)?=>|[\w$]+\s*=>)/.test(t)
  ) {
    return true;
  }
  if (/^[\w$]+\s*:\s*(async\s+)?(function\b|\([^)]*\)\s*=>)/.test(t)) return true;
  if (top && /^((const|let|var)\s|(interface|type|enum|declare)\s|[\w$]+(\.[\w$]+)+\s*=[^=])/.test(t)) {
    return true;
  }
  const method =
    /^(static\s+)?(async\s+)?((get|set)\s+)?\*?#?([\w$]+)\s*\([^()]*\)\s*(:\s*[^{]+)?\{\s*\}?\s*$/.exec(t);
  return method !== null && !JS_KEYWORDS.has(method[5]);
}

/** The kit's own test for a line that declares something, for each language it knows. */
function declares(language, t, top) {
  switch (language) {
    case 'js':
      if (t.startsWith('//') || t.startsWith('*')) return false;
      return jsDeclares(t, top);
    case 'html':
      return /<[A-Za-z][^>]*\sid\s*=/.test(t) || /<script\b/i.test(t) || /<link\b/i.test(t);
    case 'css': {
      const brace = t.indexOf('{');
      const selector = brace > 0 ? t.slice(0, brace).trim() : '';
      return selector !== '' && !selector.startsWith('}') && !/^[\w-]+\s*:\s/.test(selector);
    }
    default:
      return false;
  }
}

/** The declarations of a file: the lines that name a function, a class or a method. */
function declarationsOf(section) {
  const out = [];
  for (const raw of section.body) {
    const t = raw.trim();
    if (t === '') continue;
    const top = raw.length > 0 && raw[0] !== ' ' && raw[0] !== '\t';
    if (declares(section.language, t, top)) out.push(capped(t));
  }
  return out;
}

/** The kit caps each declaration line at 96 bytes. */
function capped(line) {
  const bytes = Buffer.byteLength(line, 'utf8');
  if (bytes <= DECL_MAX_BYTES) return { text: line, shown: bytes };
  let shown = 0;
  let text = '';
  for (const ch of line) {
    const n = Buffer.byteLength(ch, 'utf8');
    if (shown + n > DECL_MAX_BYTES - 3) break;
    text += ch;
    shown += n;
  }
  return { text: `${text.trimEnd()}…`, shown };
}

// The kit keeps the head's markdown headings and its own count lines.
const HEAD_KEPT = /^(#{1,6}\s|(Source files|Files|Scripts|Instances|Totals):\s)/;
const head = headText
  .split('\n')
  .filter((line) => HEAD_KEPT.test(line))
  .map((line) => line.trimEnd());

const outlineFirst =
  "[An outline of the entry's source: each file's heading and its declarations, bodies and comments left out. The image: its 4 screenshots on one sheet, the cover on top, the rest below in order.]";
const headings = sections.map((s) => s.heading);
const decls = sections.map((s) => declarationsOf(s));
const totalDecls = decls.reduce((n, d) => n + d.length, 0);
const sourceBytes = sections.reduce(
  (n, s) => n + Buffer.byteLength(s.body.join('\n'), 'utf8'),
  0,
);

const cutLine = `[Cut at ${budget} bytes: ${sections.length} file headings, ${totalDecls} declaration lines and ${sourceBytes} bytes of source left out.]`;
const reserve = jsonBytes(cutLine);

const before = head.length === 0 ? [] : [...head, ''];
const fixedCost = jsonBytes([outlineFirst, ...before, ...headings, cutLine].join('\n'));

console.log(`the contact sheet is ${SHEET_WIDTH}x${SHEET_HEIGHT} and costs ${imageTokens} tokens`);
console.log(`the text gets ${ENTRY_TOKENS - imageTokens} tokens, about ${budget} bytes`);
console.log(`the entry has ${sections.length} files, ${totalDecls} declarations, ${sourceBytes} bytes of source`);
console.log(`the outline's fixed cost is ${fixedCost} bytes, the reserve ${reserve}`);

if (fixedCost + reserve > budget) {
  console.log('\nNOT EVEN THE OUTLINE FITS: the judge would see the headings and nothing else.');
  console.log([outlineFirst, ...before, ...headings, cutLine].join('\n'));
  process.exit(0);
}

// The kit hands out the declarations of each file in turn, round by round, until the room runs
// out. Every file gets its first declaration before any file gets its second.
let room = budget - fixedCost - reserve;
const kept = decls.map(() => 0);
const open = decls.map((d) => d.length > 0);
while (open.some(Boolean)) {
  for (let f = 0; f < decls.length; f += 1) {
    if (!open[f]) continue;
    const cost = jsonBytes(`${decls[f][kept[f]].text}\n`);
    if (cost > room) {
      open[f] = false;
      continue;
    }
    room -= cost;
    kept[f] += 1;
    if (kept[f] === decls[f].length) open[f] = false;
  }
}

const shown = sections.map((s, i) => {
  const lines = [s.heading];
  for (const d of decls[i].slice(0, kept[i])) lines.push(d.text);
  return lines;
});

const view = [outlineFirst, ...before, ...shown.flat(), cutLine].join('\n');
console.log(`\n--- the outline, as the judge reads it (${jsonBytes(view)} bytes of ${budget}) ---`);
console.log(view);
