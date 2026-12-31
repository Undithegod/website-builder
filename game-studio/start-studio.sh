#!/bin/sh
cd "$(dirname "$0")" || exit 1
[ -d node_modules ] || npm install --no-audit --no-fund
node setup.mjs || exit 1
while :; do
  node server.mjs; [ $? -eq 3 ] && exit 0
  echo "The studio stopped. Starting again in 10 seconds. Press Ctrl+C to stop."; sleep 10
done
