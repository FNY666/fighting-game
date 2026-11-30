#!/bin/bash
# Build the transcript bundle for the entry.
#
# The gate reads the sessions that were uploaded, so the bundle has to hold the sessions that
# built the game and nothing that started before the competition opened. The three sessions
# below are the ones whose working directory is this repository and whose first message is
# inside the window.
#
# The session list is read from tools/sessions.txt, so it can be changed without touching the
# command.

set -euo pipefail

KIT=/home/muse-newapi/makefun-fighting-game/kit-latest/kit/best-two-player-fighting-game-20261129-1200-kit
REPO=/home/muse-newapi/makefun-fighting-game/work
OUT=/home/muse-newapi/makefun-fighting-game/work/out/transcripts.tar.gz

SESSIONS=()
while IFS= read -r line; do
  [ -z "$line" ] && continue
  SESSIONS+=(--session "$line")
done < /home/muse-newapi/makefun-fighting-game/work/tools/sessions.txt

mkdir -p /home/muse-newapi/makefun-fighting-game/work/out

node "$KIT/cli/makefun.mjs" bundle \
  --repo "$REPO" \
  --no-discover \
  "${SESSIONS[@]}" \
  --out "$OUT"
