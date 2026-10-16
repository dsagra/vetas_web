#!/bin/bash
# Trae a ESTA computadora los backups del servidor: una copia fuera del hosting, por si el servidor se pierde.
# No borra nada acá: guarda todo el historial aunque el servidor ya haya eliminado los archivos viejos.
#
# Uso:  ops/backup/pull-backups.sh usuario@servidor [carpeta_local]
# Variables opcionales: SSH_PORT (22), REMOTE_DIR (backups/db, relativo al home del servidor), MAX_EDAD_DIAS (3)
#
# Requiere SSH con clave al hosting y rsync en ambos lados. Se puede programar con cron/launchd (ver README.md).

set -euo pipefail

REMOTE="${1:?Uso: pull-backups.sh usuario@servidor [carpeta_local]}"
LOCAL="${2:-$HOME/Backups/vetas-db}"
REMOTE_DIR="${REMOTE_DIR:-backups/db}"
SSH_PORT="${SSH_PORT:-22}"
MAX_EDAD_DIAS="${MAX_EDAD_DIAS:-3}"

command -v rsync >/dev/null 2>&1 || { echo "Falta rsync en esta computadora" >&2; exit 1; }
mkdir -p "$LOCAL"

echo "Trayendo backups de $REMOTE:$REMOTE_DIR a $LOCAL ..."
rsync -av --ignore-existing --exclude 'backup.log' --exclude '.tmp_*' \
  -e "ssh -p $SSH_PORT -o BatchMode=yes" "$REMOTE:$REMOTE_DIR/" "$LOCAL/"

# Verifica que cada archivo se pueda descomprimir (un backup dañado no sirve)
malos=0
while IFS= read -r f; do
  if ! gzip -t "$f" 2>/dev/null; then echo "DAÑADO: $f" >&2; malos=$((malos+1)); fi
done < <(find "$LOCAL" -name '*.sql.gz')

total="$(find "$LOCAL" -name '*.sql.gz' | wc -l | tr -d ' ')"
ultimo="$(find "$LOCAL" -name '*.sql.gz' -exec stat -f '%m %N' {} \; 2>/dev/null | sort -n | tail -1 | cut -d' ' -f2-)"
[ -n "$ultimo" ] || ultimo="$(find "$LOCAL" -name '*.sql.gz' -printf '%T@ %p\n' 2>/dev/null | sort -n | tail -1 | cut -d' ' -f2-)"

echo "Local: $total backups ($(du -sh "$LOCAL" | cut -f1)); último: $(basename "${ultimo:-ninguno}")"

if [ -z "$ultimo" ] || [ -n "$(find "$ultimo" -mtime +"$MAX_EDAD_DIAS" 2>/dev/null)" ]; then
  echo "AVISO: el backup más reciente tiene más de $MAX_EDAD_DIAS días. Revisá el cron en el servidor." >&2
  exit 2
fi
[ "$malos" -eq 0 ] || exit 1
