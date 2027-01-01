#!/bin/sh
# WGSL → GLSL ES 3.00 con naga (cargo install naga-cli), para el respaldo WebGL2.
set -e
cd "$(dirname "$0")/../web/shaders"
NAGA=${NAGA:-naga}
tmp=$(mktemp -d)
cat common.wgsl scene.wgsl > "$tmp/scene.wgsl"
cat common.wgsl clouds.wgsl > "$tmp/clouds.wgsl"
cp display.wgsl "$tmp/"
for s in scene clouds display; do
  "$NAGA" --profile es300 --entry-point vs --shader-stage vert --keep-coordinate-space "$tmp/$s.wgsl" $s.vert
  "$NAGA" --profile es300 --entry-point fs --shader-stage frag --keep-coordinate-space "$tmp/$s.wgsl" $s.frag
done
rm -r "$tmp"
