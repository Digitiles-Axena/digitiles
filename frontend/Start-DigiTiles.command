#!/usr/bin/env bash
# macOS / Linux launcher: installs dependencies on first run, starts the dev server and opens the browser.
set -e
cd "$(dirname "$0")"
command -v node >/dev/null || { echo "Node.js 18.18+ is required: https://nodejs.org"; exit 1; }
[ -f .env.local ] || cp .env.example .env.local
[ -d node_modules ] || npm install
URL="http://localhost:3000/bn"
( for i in $(seq 1 120); do if curl -s -o /dev/null "$URL"; then (command -v open >/dev/null && open "$URL") || (command -v xdg-open >/dev/null && xdg-open "$URL"); break; fi; sleep 1; done ) &
npm run dev
