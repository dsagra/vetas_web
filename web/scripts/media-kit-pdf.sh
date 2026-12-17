#!/bin/bash
# Regenera los PDF descargables del Media Kit (uno por idioma) imprimiendo la página con Chrome.
# Necesita el servidor local andando: npm run dev -- --port 4400
set -euo pipefail
cd "$(dirname "$0")/.."

BASE="${1:-http://localhost:4400}"
CHROME="${CHROME:-/Applications/Google Chrome.app/Contents/MacOS/Google Chrome}"

for par in "es:/media-kit" "en:/en/media-kit" "br:/br/media-kit"; do
  idioma="${par%%:*}"
  salida="src/assets/media-kit/vetas-mk2027-$idioma.pdf"
  "$CHROME" --headless=new --disable-gpu --no-pdf-header-footer --virtual-time-budget=8000 \
    --print-to-pdf="$salida" "$BASE${par#*:}" 2>/dev/null
  echo "OK -> $salida"
done
