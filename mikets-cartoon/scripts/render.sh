#!/usr/bin/env bash
# Rend une scène dans les deux formats (HD) puis fabrique les versions 720p légères pour WhatsApp.
# Usage : npm run render -- S01        (défaut : S01)
# CHROME=/chemin/vers/chrome-headless-shell pour imposer un navigateur déjà installé.
set -euo pipefail
cd "$(dirname "$0")/.."
SCENE="${1:-S01}"
EXTRA=()
[ -n "${CHROME:-}" ] && EXTRA+=(--browser-executable="$CHROME")
mkdir -p out
for FMT in 16x9 9x16; do
  HD="out/${SCENE}-${FMT}-HD.mp4"
  npx remotion render src/index.ts "${SCENE}-${FMT}" "$HD" --codec=h264 --crf=18 "${EXTRA[@]}"
  if [ "$FMT" = 16x9 ]; then SCALE="1280:720"; else SCALE="720:1280"; fi
  ffmpeg -y -loglevel error -i "$HD" -vf "scale=${SCALE}:flags=lanczos" \
    -c:v libx264 -preset slow -crf 26 -pix_fmt yuv420p -profile:v main \
    -c:a aac -b:a 96k -movflags +faststart "out/${SCENE}-${FMT}-720p-WhatsApp.mp4"
done
ls -la out
