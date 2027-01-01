#!/bin/sh
# WGSL → GLSL ES 3.00 con naga (cargo install naga-cli), para el respaldo WebGL2.
set -e
cd "$(dirname "$0")/../web/shaders"
NAGA=${NAGA:-naga}
tmp=$(mktemp -d)
cat common.wgsl scene.wgsl > "$tmp/scene.wgsl"
cat common.wgsl clouds.wgsl > "$tmp/clouds.wgsl"
cat common.wgsl mesh.wgsl > "$tmp/mesh.wgsl"
cp display.wgsl "$tmp/"
conv() { "$NAGA" --profile es300 --entry-point "$2" --shader-stage "$3" --keep-coordinate-space "$tmp/$1.wgsl" "$1.$3"; }
for s in scene clouds display; do conv $s vs vert; conv $s fs frag; done
conv mesh vsMesh vert; conv mesh fsMesh frag
rm -r "$tmp"
