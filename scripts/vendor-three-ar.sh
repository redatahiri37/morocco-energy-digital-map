#!/usr/bin/env bash
# Rebuilds solar/vendor/three-<V>/three-ar.js: the parts of three.js the AR
# view uses (solar/ar.js), as one classic script exposing window.THREE_AR.
# three.js ships ES modules only, which cannot carry an integrity hash from
# our loader, hence this bundle. Pinned versions: the same bytes each time.
# Prints the hash to put in CONFIG.THREE_AR (solar/engine.js).
#   bash scripts/vendor-three-ar.sh
set -euo pipefail
V=0.180.0
ESBUILD=0.25.9
ROOT=$(cd "$(dirname "$0")/.." && pwd)
OUT="$ROOT/solar/vendor/three-$V"
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
cd "$T"
npm init -y >/dev/null
npm install --silent --ignore-scripts --no-audit --no-fund "three@$V" "esbuild@$ESBUILD"
cat > entry.js <<'JS'
export {
  BufferAttribute, BufferGeometry, Color, DirectionalLight, Group, HemisphereLight,
  Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, PerspectiveCamera,
  RingGeometry, Scene, ShapeUtils, Vector2, WebGLRenderer,
} from "three";
export { USDZExporter } from "three/examples/jsm/exporters/USDZExporter.js";
JS
mkdir -p "$OUT"
# --ignore-scripts skips esbuild's own install step; its binary still runs.
node node_modules/esbuild/bin/esbuild entry.js --bundle --minify --format=iife \
  --global-name=THREE_AR --target=es2020 --legal-comments=inline --outfile="$OUT/three-ar.js"
cp node_modules/three/LICENSE "$OUT/LICENSE"
echo "sha384-$(openssl dgst -sha384 -binary "$OUT/three-ar.js" | openssl base64 -A)"
