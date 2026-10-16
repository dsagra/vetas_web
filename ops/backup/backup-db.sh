#!/bin/bash
# Backup diario de la base de VETAS.
#
# Corre EN EL SERVIDOR (cPanel > Cron Jobs). Si todo sale bien no imprime nada; si algo falla imprime el
# motivo por stderr y sale con código 1, y cPanel lo manda por mail a la dirección del cron.
#
# Deja los archivos en ~/backups/db (fuera de public_html, para que nadie pueda descargarlos por la web):
#   daily/    uno por día, se conservan KEEP_DAYS días
#   monthly/  el primero de cada mes, se conservan ~13 meses
#
# Uso:  backup-db.sh            hace el backup
#       backup-db.sh --status   muestra el último backup y el espacio que ocupan
#
# La clave NO va en este archivo: se lee de ~/.vetas_backup.cnf (chmod 600). Ver ops/backup/README.md.

set -u -o pipefail

# Carpeta del usuario. Se busca de forma que no dependa de cómo se ejecute (cron, terminal, File Manager)
# ni desde qué carpeta: 1) $HOME si es una ruta absoluta que existe; 2) la carpeta del usuario según el
# sistema; 3) la que contiene a bin/, o sea la de este script.
carpeta_usuario() {
  case "${HOME:-}" in /*) [ -d "$HOME" ] && { echo "$HOME"; return; } ;; esac
  local h; h="$(getent passwd "$(id -un)" 2>/dev/null | cut -d: -f6)"
  [ -n "$h" ] && [ -d "$h" ] && { echo "$h"; return; }
  (cd "$(dirname "$0")/.." && pwd)
}
BASE="$(carpeta_usuario)"

DB_NAME="${DB_NAME:-vetas_VETAS2}"
CNF="${CNF:-.vetas_backup.cnf}"
DEST="${DEST:-backups/db}"
KEEP_DAYS="${KEEP_DAYS:-14}"
KEEP_MONTHLY_DAYS="${KEEP_MONTHLY_DAYS:-400}"
MIN_BYTES="${MIN_BYTES:-20000}"   # un dump de esta base pesa mucho más; menos que esto es sospechoso

LOG="$DEST/backup.log"
STAMP="$(date '+%Y%m%d_%H%M%S')"
TMP_DUMP="$DEST/.tmp_${STAMP}_$$.sql.gz"
TMP_ERR="$DEST/.tmp_${STAMP}_$$.err"

log() { mkdir -p "$DEST"; echo "$(date '+%F %T') $*" >> "$LOG"; }

cleanup() { rm -f "$TMP_DUMP" "$TMP_ERR"; }
trap cleanup EXIT

fail() {
  echo "BACKUP DE LA BASE $DB_NAME FALLÓ ($(date '+%F %T')): $*" >&2
  log "ERROR: $*"
  exit 1
}

human() { du -sh "$1" 2>/dev/null | cut -f1; }

if [ "${1:-}" = "--status" ]; then
  echo "Carpeta: $DEST ($(human "$DEST"))"
  for d in daily monthly; do
    ultimo="$(ls -1t "$DEST/$d"/*.sql.gz 2>/dev/null | head -1)"
    total="$(ls -1 "$DEST/$d"/*.sql.gz 2>/dev/null | wc -l | tr -d ' ')"
    if [ -n "$ultimo" ]; then
      echo "$d: $total archivos; último: $(basename "$ultimo") ($(du -h "$ultimo" | cut -f1), $(date -r "$ultimo" '+%F %T'))"
    else
      echo "$d: sin archivos"
    fi
  done
  exit 0
fi

# ---------------------------------------------------------------- comprobaciones previas
command -v mysqldump >/dev/null 2>&1 || fail "no se encontró mysqldump en el PATH"
command -v mysql >/dev/null 2>&1 || fail "no se encontró el cliente mysql en el PATH"
[ -r "$CNF" ] || fail "no se puede leer $CNF (ver ops/backup/README.md, paso 1)"
perms="$(stat -c '%a' "$CNF" 2>/dev/null || stat -f '%Lp' "$CNF" 2>/dev/null)"
[ "$perms" = "600" ] || [ "$perms" = "400" ] || fail "$CNF tiene permisos $perms; tiene que ser 600 (chmod 600 $CNF)"

mkdir -p "$DEST/daily" "$DEST/monthly" || fail "no se pudo crear $DEST"
chmod 700 "$DEST" 2>/dev/null

# ---------------------------------------------------------------- dump
# --lock-tables: las tablas son MyISAM, así que hace falta bloquear escrituras unos segundos para que el
# respaldo sea consistente (--single-transaction no sirve con MyISAM). Charset utf8mb4: no pierde caracteres
# ni en las tablas latin1 ni en las nuevas.
dump() {
  mysqldump --defaults-extra-file="$CNF" --default-character-set=utf8mb4 \
    --quick --add-drop-table --create-options "$@" "$DB_NAME" 2>"$TMP_ERR" | gzip -6 > "$TMP_DUMP"
  return "${PIPESTATUS[0]}"
}

if ! dump --lock-tables; then
  if grep -qi "LOCK TABLES" "$TMP_ERR"; then
    # El usuario del hosting no tiene permiso de bloqueo: se sigue sin bloquear (menos consistente, mejor que nada)
    log "AVISO: sin permiso LOCK TABLES, se reintenta sin bloquear"
    dump --skip-lock-tables || fail "mysqldump: $(tr '\n' ' ' < "$TMP_ERR" | cut -c1-300)"
  else
    fail "mysqldump: $(tr '\n' ' ' < "$TMP_ERR" | cut -c1-300)"
  fi
fi

# ---------------------------------------------------------------- verificación
gzip -t "$TMP_DUMP" 2>/dev/null || fail "el archivo comprimido está dañado"

bytes="$(wc -c < "$TMP_DUMP" | tr -d ' ')"
[ "$bytes" -ge "$MIN_BYTES" ] || fail "el backup pesa solo $bytes bytes (mínimo esperado: $MIN_BYTES)"

# mysqldump escribe esta línea solo si terminó completo
gzip -dc "$TMP_DUMP" | tail -n 5 | grep -q "Dump completed" || fail "el dump quedó cortado (no termina con 'Dump completed')"

# Que estén todas las tablas
en_dump="$(gzip -dc "$TMP_DUMP" | grep -c '^CREATE TABLE')"
en_base="$(mysql --defaults-extra-file="$CNF" -N -B -e "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema='$DB_NAME' AND table_type='BASE TABLE'" 2>"$TMP_ERR")" \
  || fail "no se pudo contar las tablas: $(tr '\n' ' ' < "$TMP_ERR" | cut -c1-200)"
[ "$en_dump" = "$en_base" ] || fail "el dump tiene $en_dump tablas y la base tiene $en_base"

# ---------------------------------------------------------------- guardar
FINAL="$DEST/daily/${DB_NAME}_${STAMP}.sql.gz"
mv "$TMP_DUMP" "$FINAL" || fail "no se pudo guardar $FINAL"
chmod 600 "$FINAL"

# El primero de cada mes se guarda además una copia mensual (una por mes)
if [ "$(date +%d)" = "01" ] && ! ls "$DEST/monthly/${DB_NAME}_$(date +%Y%m)"*.sql.gz >/dev/null 2>&1; then
  cp -p "$FINAL" "$DEST/monthly/$(basename "$FINAL")"
fi

# ---------------------------------------------------------------- limpieza
find "$DEST/daily" -name '*.sql.gz' -mtime +"$KEEP_DAYS" -delete
find "$DEST/monthly" -name '*.sql.gz' -mtime +"$KEEP_MONTHLY_DAYS" -delete

log "OK $(basename "$FINAL") $(du -h "$FINAL" | cut -f1), $en_dump tablas; carpeta total $(human "$DEST")"
# Mantiene el log en un tamaño razonable
if [ "$(wc -l < "$LOG")" -gt 1000 ]; then tail -n 500 "$LOG" > "$LOG.tmp" && mv "$LOG.tmp" "$LOG"; fi
exit 0
