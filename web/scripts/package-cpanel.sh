#!/bin/bash
# Genera vetas-web.zip para cPanel (Setup Node.js App). Compila localmente;
# el servidor solo necesita las dependencias de producción (npm install).
set -euo pipefail
cd "$(dirname "$0")/.."

npm run build
rm -f vetas-web.zip
zip -r vetas-web.zip dist server.cjs package.json package-lock.json
echo "OK -> $(pwd)/vetas-web.zip"
