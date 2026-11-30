// The outline, laid out.
//
// The judge sees a short outline: the head of each source file and, if there is room, the
// declarations of each file in turn. The room is what is left of 1536 input tokens after the
// contact sheet has taken its share, so a game with many files spends its whole outline on
// their names and shows almost no code.
//
// This tool lays out the outline for a set of file counts, so the trade can be measured: more
// files means more names and fewer declarations, fewer files means fewer names and more
// declarations.
//
//   node tools/outline-layout.mjs

import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));
const repoRoot = resolve(here, '..');

const ENTRY_TOKENS = 1536;
const BYTES_PER_TOKEN = 3;
const DECL_MAX_BYTES = 96;
const SHEET_TOKENS = 1120;
const budget = (ENTRY_TOKENS - SHEET_TOKENS) * BYTES_PER_TOKEN;
const jsonBytes = (s) => Buffer.byteLength(JSON.stringify(s), 'utf8') - 2;

const dossier = JSON.parse(readFileSync(join(repoRoot, 'out', 'dossier.json'), 'utf8'));
const text = dossier.text;

const sections = [];
{
  const lines = text.split('\n');
  let current = null;
  let inFence = false;
  for (const line of lines) {
    if (line.startsWith('### ')) {
      current = { heading: line, body: [] };
      sections.push(current);
      continue;
    }
    if (current === null) continue;
    if (line.startsWith('```')) {
      inFence = !inFence;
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

function declarationsOf(body) {
  const out = [];
  for (const raw of body) {
    const t = raw.trim();
    if (t === '' || t.startsWith('//') || t.startsWith('*')) continue;
    const top = raw.length > 0 && raw[0] !== ' ' && raw[0] !== '\t';
    if (jsDeclares(t, top)) out.push(t.length > DECL_MAX_BYTES ? `${t.slice(0, DECL_MAX_BYTES - 1)}…` : t);
  }
  return out;
}

const HEAD_KEPT = /^(#{1,6}\s|(Source files|Files|Scripts|Instances|Totals):\s)/;
const headText = text.slice(0, text.indexOf('### '));
const head = headText.split('\n').filter((l) => HEAD_KEPT.test(l)).map((l) => l.trimEnd());
const before = head.length === 0 ? [] : [...head, ''];

const outlineFirst =
  "[An outline of the entry's source: each file's heading and its declarations, bodies and comments left out. The image: its 4 screenshots on one sheet, the cover on top, the rest below in order.]";

/**
 * Lay out the outline for a given set of files, and report what the judge would read.
 *
 * @param {object[]} chosen  the sections to show, in order
 */
function layout(chosen) {
  const headings = chosen.map((s) => s.heading);
  const decls = chosen.map((s) => declarationsOf(s.body));
  const totalDecls = decls.reduce((n, d) => n + d.length, 0);
  const cutLine = `[Cut at ${budget} bytes: ${chosen.length} file headings, ${totalDecls} declaration lines and 0 bytes of source left out.]`;
  const reserve = jsonBytes(cutLine);
  const fixedCost = jsonBytes([outlineFirst, ...before, ...headings, cutLine].join('\n'));
  if (fixedCost + reserve > budget) {
    return { fits: false, fixedCost, reserve };
  }
  let room = budget - fixedCost - reserve;
  const kept = decls.map(() => 0);
  const open = decls.map((d) => d.length > 0);
  while (open.some(Boolean)) {
    for (let f = 0; f < decls.length; f += 1) {
      if (!open[f]) continue;
      const cost = jsonBytes(`${decls[f][kept[f]]}\n`);
      if (cost > room) {
        open[f] = false;
        continue;
      }
      room -= cost;
      kept[f] += 1;
      if (kept[f] === decls[f].length) open[f] = false;
    }
  }
  const shown = kept.reduce((n, k) => n + k, 0);
  const filesWithDecls = kept.filter((k) => k > 0).length;
  return { fits: true, fixedCost, reserve, room: budget - fixedCost - reserve, names: chosen.length, decls: shown, filesWithDecls };
}

const all = sections;

console.log(`the budget is ${budget} bytes for the text`);
console.log(`the head costs ${jsonBytes([...before].join('\n'))} bytes and cannot be changed`);
console.log('');
console.log('layout                             fixed  room   names  decls  files-with-code');
const report = (label, chosen) => {
  const r = layout(chosen);
  if (!r.fits) {
    console.log(`${label.padEnd(33)} ${String(r.fixedCost).padStart(5)}  ----  does not fit`);
    return;
  }
  console.log(
    `${label.padEnd(33)} ${String(r.fixedCost).padStart(5)}  ${String(r.room).padStart(4)}  ${String(r.names).padStart(5)}  ${String(r.decls).padStart(5)}  ${String(r.filesWithDecls).padStart(5)}`,
  );
};

const drop = (pattern) => all.filter((s) => !pattern.test(s.heading));

report('every file (19)', all);
report('17 files (no css, no rng)', drop(/style\.css|rng\.js/));
report('16 files (no css, rng, projectile)', drop(/style\.css|rng\.js|projectile/));
report('15 files', drop(/style\.css|rng\.js|projectile|audio/));
report('14 files', drop(/style\.css|rng\.js|projectile|audio|fighters/));
report('13 files', drop(/style\.css|rng\.js|projectile|audio|fighters|index\.html/));
report('12 files', drop(/style\.css|rng\.js|projectile|audio|fighters|index\.html|shots/));
report('10 files', drop(/style\.css|rng\.js|projectile|audio|fighters|index\.html|shots|stage|input|moves/));
report('8 files', drop(/style\.css|rng\.js|projectile|audio|fighters|index\.html|shots|stage|input|moves|hitbox|sprites/));

// What a heading costs, so the file names can be kept short.
console.log('');
console.log('what a heading costs:');
for (const s of all) {
  console.log(`  ${String(jsonBytes(s.heading)).padStart(3)}  ${s.heading}`);
}
