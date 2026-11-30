// Unpack the kit archive that was downloaded from make.fun.
//
// The kit comes as a gzipped tar; this unpacks it with Node's own zlib and tar reader, so no
// external tool is needed and nothing is run from the archive.
//
//   node tools/untar.mjs <archive.tar.gz> <directory>

import { gunzipSync } from 'node:zlib';
import { mkdirSync, writeFileSync, existsSync, chmodSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

const archive = process.argv[2];
const dest = resolve(process.argv[3] ?? '.');
if (!archive) {
  console.error('usage: untar.mjs <archive.tar.gz> <directory>');
  process.exit(1);
}

const data = gunzipSync(readFileSync(archive));

// A tar header is 512 bytes: the name is the first 100, the size the octal number at 124.
let offset = 0;
let count = 0;
while (offset + 512 <= data.length) {
  const header = data.subarray(offset, offset + 512);
  if (header.every((byte) => byte === 0)) break;
  const name = header.subarray(0, 100).toString('utf8').replace(/\0.*$/, '');
  const sizeField = header.subarray(124, 136).toString('ascii').replace(/\0.*$/, '').trim();
  const size = parseInt(sizeField || '0', 8) || 0;
  const type = String.fromCharCode(header[156]);
  const prefix = header.subarray(345, 500).toString('utf8').replace(/\0.*$/, '');
  const path = prefix ? join(prefix, name) : name;
  offset += 512;

  if (type === '0' || type === '\0' || type === '') {
    const target = join(dest, path);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, data.subarray(offset, offset + size));
    try {
      chmodSync(target, 0o755);
    } catch {
      // The permissions are a nicety, not a requirement.
    }
    count += 1;
  } else if (type === '5') {
    mkdirSync(join(dest, path), { recursive: true });
  } else if (type === '2') {
    // A symbolic link: it is written as its target, so nothing points outside the tree.
    const linkTarget = data.subarray(offset, offset + size).toString('utf8').replace(/\0.*$/, '');
    const target = join(dest, path);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(`${target}.link`, linkTarget);
    count += 1;
  }

  offset += Math.ceil(size / 512) * 512;
}

console.log(`untar: wrote ${count} files into ${dest}`);
console.log(`untar: ${existsSync(join(dest, 'kit.json')) ? 'the kit is here' : 'no kit.json found'}`);
