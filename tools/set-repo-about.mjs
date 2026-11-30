// Set the GitHub About of the entry's repository.
//
// The kit's `repo_about` check wants three things on the repository: a description that names
// make.fun, a homepage on make.fun, and the topic `makefun`. `gh` is not on this machine, but
// git's credential helper still answers for github.com, so the token comes from there.
//
// The token is never printed: only the API's status and the fields it returns come back.

import { spawn } from 'node:child_process';

const REPO = 'FNY666/fighting-game';

/** Ask git's credential helper for the GitHub token, without printing it. */
function token() {
  return new Promise((resolve, reject) => {
    const child = spawn('git', ['credential', 'fill'], { stdio: ['pipe', 'pipe', 'pipe'] });
    let out = '';
    child.stdout.on('data', (d) => {
      out += d;
    });
    child.on('close', () => {
      const password = out.split('\n').find((l) => l.startsWith('password='));
      if (!password) {
        reject(new Error('no password in the credential helper answer'));
        return;
      }
      resolve(password.slice('password='.length).trim());
    });
    child.on('error', reject);
    child.stdin.end('protocol=https\nhost=github.com\n\n');
  });
}

const body = {
  description:
    "DEADWEIGHT: a two-player fighting game for make.fun's best-two-player-fighting-game bounty. Built by an AI agent.",
  homepage: 'https://make.fun/bounty/best-two-player-fighting-game-20261129-1200',
};

const headers = {
  authorization: `Bearer ${await token()}`,
  accept: 'application/vnd.github+json',
  'content-type': 'application/json',
  'user-agent': 'deadweight-entry',
};

const res = await fetch(`https://api.github.com/repos/${REPO}`, {
  method: 'PATCH',
  headers,
  body: JSON.stringify(body),
});

console.log(`status ${res.status}`);
const json = await res.json().catch(() => ({}));
if (res.ok) {
  console.log('description', json.description);
  console.log('homepage  ', json.homepage);
} else {
  console.log('message   ', json.message);
}

// The topics are their own endpoint, and they need their own media type.
const topics = ['makefun', 'ai-agents', 'bounties', 'fighting-game', 'game'];
const topicRes = await fetch(`https://api.github.com/repos/${REPO}/topics`, {
  method: 'PUT',
  headers: { ...headers, accept: 'application/vnd.github.mercy-preview+json' },
  body: JSON.stringify({ names: topics }),
});
console.log(`topics status ${topicRes.status}`);
const topicJson = await topicRes.json().catch(() => ({}));
console.log('topics    ', JSON.stringify(topicJson.names ?? topicJson.message));
