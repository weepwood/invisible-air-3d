#!/bin/sh
# Run from the source checkout. Rebuild if any object or light changes.
set -eu
cd "$(dirname "$0")/.."
node bake/scene.mjs
# Use the validated release default or SAMPLES override recorded for this bake.
samples=$(node -p "require('./cache/scene.json').firstBounce")
sh bake/build.sh
cache/baker "$samples" "${THREADS:-6}"
cwebp -quiet -q 95 -m 5 cache/filtered.ppm -o cache/filtered.webp
cwebp -quiet -q 97 -m 5 cache/day.ppm -o cache/day.webp
cwebp -quiet -lossless -near_lossless 93 -m 4 cache/shade.ppm -o cache/shade.webp
cwebp -quiet -q 95 -m 5 cache/probes.ppm -o cache/probes.webp
cp cache/filtered.webp cache/day.webp cache/shade.webp cache/probes.webp cache/scene.json assets/
