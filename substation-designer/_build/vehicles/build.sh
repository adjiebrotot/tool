#!/bin/bash
# The vehicles of the 3D view's walk, made from scratch: builder/models/{car,truck,container-truck}.glb and grime.webp
#   WORK=<an empty folder> bash substation-designer/_build/vehicles/build.sh [car truck ctruck grime]
# Needs python3 (numpy, scipy, scikit-image, embreex, trimesh, pillow; PYTHON names another) and node. About two minutes.
# Then: node substation-designer/_audit/drive.mjs, which holds the models to drive.js and to the symbols on the plan.
set -e
: "${WORK:?an empty folder to work in}"
HERE=$(cd "$(dirname "$0")" && pwd); M=$HERE/../../builder/models; PY=${PYTHON:-python3}; export WORK PYTHONDONTWRITEBYTECODE=1
cp "$HERE"/*.mjs "$WORK"
[ -d "$WORK/node_modules/meshoptimizer" ] || (cd "$WORK" && npm i --silent --ignore-scripts @gltf-transform/core@4.5.1 @gltf-transform/extensions@4.5.1 @gltf-transform/functions@4.5.1 meshoptimizer@1.2.0)
one() {
  case $1 in
    grime) "$PY" "$HERE/grime.py" "$M/grime.webp"; return;;
    car) "$PY" "$HERE/car.py" "$WORK/car.raw"; n=car;;
    truck) "$PY" "$HERE/truck.py" truck "$WORK/truck.raw"; n=truck;;
    ctruck) "$PY" "$HERE/truck.py" ctruck "$WORK/ctruck.raw"; n=container-truck;;
  esac
  "$PY" "$HERE/finish.py" "$1" "$WORK/$1.raw" "$WORK/$1.glb" && node "$WORK/pack.mjs" "$WORK/$1.glb" "$M/$n.glb"
}
[ $# -gt 0 ] || set -- car truck ctruck grime
for k in "$@"; do one "$k" & done
for j in $(jobs -p); do wait "$j"; done
