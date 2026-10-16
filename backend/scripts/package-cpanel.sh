#!/bin/bash
# Genera vetas-backend.zip listo para subir a cPanel (Setup Node.js App).
# Compila localmente y empaqueta solo lo necesario; el .env se crea en el servidor.
set -euo pipefail
cd "$(dirname "$0")/.."

npm run build
rm -f vetas-backend.zip
zip -r vetas-backend.zip dist package.json package-lock.json -x "*.map" "*.d.ts"
echo "OK -> $(pwd)/vetas-backend.zip"
