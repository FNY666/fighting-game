// The recorded sessions, and what they cover.
//
// The transcript gate reads the sessions that were uploaded, counts the lines the agent wrote
// and the lines that were left unwritten, and checks that some file took its final content
// from at least two messages that wrote it. This tool reports what the gate would see, so the
// work can be planned around it.
//
//   node tools/session-report.mjs

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const projects = '/home/muse-newapi/.claude/projects';
const WINDOW_OPEN = Date.parse('2026-11-29T12:00:00Z') / 1000;

const rows = [];
for (const project of readdirSync(projects)) {
  const dir = join(projects, project);
  let files;
  try {
    files = readdirSync(dir).filter((n) => n.endsWith('.jsonl'));
  } catch {
    continue;
  }
  for (const name of files) {
    const path = join(dir, name);
    const size = statSync(path).size;
    if (size < 1000) continue;
    const text = readFileSync(path, 'utf8');
    // The first and last timestamp the file carries.
    const stamps = [...text.matchAll(/"timestamp":"(\d{4}-\d{2}-\d{2}T[\d:.]+Z)"/g)].map((m) =>
      Date.parse(m[1]) / 1000,
    );
    if (stamps.length === 0) continue;
    const first = stamps[0];
    const last = stamps[stamps.length - 1];
    rows.push({
      project,
      name,
      size,
      first,
      last,
      inWindow: first >= WINDOW_OPEN - 60,
      writes: (text.match(/"name":"Write"/g) ?? []).length,
      edits: (text.match(/"name":"Edit"/g) ?? []).length,
      messages: (text.match(/"type":"assistant"/g) ?? []).length,
    });
  }
}

rows.sort((a, b) => a.first - b.first);
const iso = (t) => new Date(t * 1000).toISOString().replace('.000Z', 'Z');

console.log(
  'window opens            2026-11-29T12:00:00Z',
);
console.log('');
for (const row of rows) {
  console.log(
    `${row.inWindow ? 'IN ' : 'out'}  ${iso(row.first)} -> ${iso(row.last)}  ` +
      `${String(row.size).padStart(9)}B  msgs ${String(row.messages).padStart(4)}  ` +
      `writes ${String(row.writes).padStart(4)}  edits ${String(row.edits).padStart(4)}  ` +
      `${row.project}/${row.name}`,
  );
}
