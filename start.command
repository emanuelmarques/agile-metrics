#!/bin/bash
# Double-click in Finder to start agile-metrics on macOS.
cd "$(dirname "$0")" || exit 1
# Where Node is usually installed, in case the shell has not added it.
PATH="$PATH:/opt/homebrew/bin:/usr/local/bin"

fail() {
  echo
  echo "agile-metrics could not start. The messages above say why."
  read -r -p "Press Return to close."
  exit 1
}

if ! command -v node >/dev/null 2>&1; then
  echo "Node.js 24 or newer is required: https://nodejs.org"
  fail
fi

if [ ! -d node_modules ]; then
  echo "Installing, this happens once..."
  npm ci || fail
fi

# Rebuilding takes a moment and keeps the screens in step with the code.
npx --no-install vite build packages/web --logLevel warn || fail

node packages/server/src/index.ts --open || fail
