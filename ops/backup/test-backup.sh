#!/bin/bash
# Prueba backup-db.sh con un mysqldump/mysql simulados (no toca ninguna base real).
# Uso: bash ops/backup/test-backup.sh
set -u
AQUI="$(cd "$(dirname "$0")" && pwd)"
T="$(mktemp -d)"; trap 'rm -rf "$T"' EXIT
mkdir -p "$T/bin" "$T/home"

# --- mysqldump simulado (se comporta según FAKE_MODE)
cat > "$T/bin/mysqldump" <<'FAKE'
#!/bin/bash
case "$FAKE_MODE" in
  fail) echo "mysqldump: Got error: 1045: Access denied for user 'x'@'localhost'" >&2; exit 2;;
  lockdenied) if [[ " $* " == *" --lock-tables "* ]]; then echo "mysqldump: Got error: 1044: Access denied for user when doing LOCK TABLES" >&2; exit 2; fi;;
esac
for i in $(seq 1 12); do echo "CREATE TABLE \`T$i\` (id int);"; done
[ "$FAKE_MODE" = "mismatch" ] && sed -i.bak '$d' /dev/null 2>/dev/null
for i in $(seq 1 400); do echo "INSERT INTO T1 VALUES ($i,'relleno relleno relleno relleno relleno relleno');"; done
[ "$FAKE_MODE" = "truncated" ] && exit 0
[ "$FAKE_MODE" = "tiny" ] && exit 0
echo "-- Dump completed on 2026-09-26 03:15:00"
FAKE
# --- mysql simulado: devuelve la cantidad de tablas de la base
cat > "$T/bin/mysql" <<'FAKE'
#!/bin/bash
if [ "$FAKE_MODE" = "mismatch" ]; then echo 13; else echo 12; fi
FAKE
# --- date simulado para probar el backup mensual (día 01)
cat > "$T/bin/date" <<'FAKE'
#!/bin/bash
if [ "$1" = "+%d" ] && [ -n "${FAKE_DAY:-}" ]; then echo "$FAKE_DAY"; else exec /bin/date "$@"; fi
FAKE
chmod +x "$T/bin/"*

echo "clave-de-prueba" > /dev/null
printf '[client]\nuser=u\npassword=p\nhost=localhost\n' > "$T/cnf"; chmod 600 "$T/cnf"

PASS=0; FAILS=0
run() { # nombre, FAKE_MODE, esperado(0|1), texto esperado en stderr, [extra env...]
  local nombre="$1" mode="$2" esperado="$3" texto="$4"; shift 4
  rm -rf "$T/dest"; local out rc
  out="$(env PATH="$T/bin:$PATH" HOME="$T/home" CNF="$T/cnf" DEST="$T/dest" DB_NAME=vetas_TEST MIN_BYTES=500 FAKE_MODE="$mode" "$@" bash "$AQUI/backup-db.sh" 2>&1 >/dev/null)"; rc=$?
  local ok=1
  [ "$rc" -eq "$esperado" ] || ok=0
  [ -z "$texto" ] || echo "$out" | grep -q "$texto" || ok=0
  if [ $ok -eq 1 ]; then PASS=$((PASS+1)); echo "  ok    $nombre"; else FAILS=$((FAILS+1)); echo "  FALLA $nombre (código $rc, salida: $out)"; fi
}

echo "Casos:"
run "backup correcto no imprime nada"            ok 0 ""
[ "$(ls "$T/dest/daily" | wc -l | tr -d ' ')" = "1" ] && { PASS=$((PASS+1)); echo "  ok    deja 1 archivo en daily/"; } || { FAILS=$((FAILS+1)); echo "  FALLA no dejó el archivo"; }
gzip -dc "$T/dest/daily/"*.sql.gz | grep -q "Dump completed" && { PASS=$((PASS+1)); echo "  ok    el archivo se puede descomprimir y está completo"; } || { FAILS=$((FAILS+1)); echo "  FALLA archivo inválido"; }
[ "$(stat -c '%a' "$T/dest/daily/"*.sql.gz 2>/dev/null || stat -f '%Lp' "$T/dest/daily/"*.sql.gz)" = "600" ] && { PASS=$((PASS+1)); echo "  ok    el archivo queda con permisos 600"; } || { FAILS=$((FAILS+1)); echo "  FALLA permisos del archivo"; }
run "mysqldump falla -> avisa"                   fail 1 "Access denied"
run "dump cortado -> avisa"                      truncated 1 "quedó cortado"
run "backup muy chico -> avisa"                  tiny 1 "pesa solo"      MIN_BYTES=999999
run "faltan tablas -> avisa"                     mismatch 1 "tiene 12 tablas y la base tiene 13"
run "sin permiso LOCK TABLES -> reintenta y sigue" lockdenied 0 ""
grep -q "sin permiso LOCK TABLES" "$T/dest/backup.log" && { PASS=$((PASS+1)); echo "  ok    deja aviso en el log"; } || { FAILS=$((FAILS+1)); echo "  FALLA sin aviso en el log"; }
run "el día 01 guarda copia mensual"             ok 0 ""                 FAKE_DAY=01
[ "$(ls "$T/dest/monthly" 2>/dev/null | wc -l | tr -d ' ')" = "1" ] && { PASS=$((PASS+1)); echo "  ok    copia mensual creada"; } || { FAILS=$((FAILS+1)); echo "  FALLA sin copia mensual"; }

# HOME inválido (relativo) y ejecución desde otra carpeta: debe usar la carpeta del usuario y no crear nada afuera
rm -rf "$T/usr"; mkdir -p "$T/usr/bin" "$T/otra"; cp "$AQUI/backup-db.sh" "$T/usr/bin/"; cp "$T/cnf" "$T/usr/.vetas_backup.cnf"; chmod 600 "$T/usr/.vetas_backup.cnf"
out="$(cd "$T/otra" && env PATH="$T/bin:$PATH" HOME=".." DB_NAME=vetas_TEST MIN_BYTES=500 FAKE_MODE=ok bash "$T/usr/bin/backup-db.sh" 2>&1)"; rc=$?
{ [ $rc -eq 0 ] && [ -z "$out" ] && ls "$T/usr/backups/db/daily/"*.sql.gz >/dev/null 2>&1; } && { PASS=$((PASS+1)); echo "  ok    con HOME inválido usa la carpeta del usuario, sin importar desde dónde se ejecute"; } || { FAILS=$((FAILS+1)); echo "  FALLA HOME inválido (código $rc): $out"; }
[ ! -e "$T/backups" ] && [ ! -e "$T/otra/backups" ] || { FAILS=$((FAILS+1)); echo "  FALLA creó carpetas fuera del usuario"; }

# permisos de la clave demasiado abiertos
chmod 644 "$T/cnf"
run "clave con permisos abiertos -> avisa"       ok 1 "tiene permisos 644"
chmod 600 "$T/cnf"
run "clave inexistente -> avisa"                 ok 1 "no se puede leer" CNF="$T/no-existe"

# retención: los archivos viejos se borran, los recientes quedan
rm -rf "$T/dest"; mkdir -p "$T/dest/daily"
touch -t 202601010000 "$T/dest/daily/vieja.sql.gz"; touch "$T/dest/daily/reciente.sql.gz"
env PATH="$T/bin:$PATH" HOME="$T/home" CNF="$T/cnf" DEST="$T/dest" DB_NAME=vetas_TEST MIN_BYTES=500 FAKE_MODE=ok bash "$AQUI/backup-db.sh" 2>/dev/null
{ [ ! -e "$T/dest/daily/vieja.sql.gz" ] && [ -e "$T/dest/daily/reciente.sql.gz" ]; } && { PASS=$((PASS+1)); echo "  ok    borra backups de más de 14 días y conserva los recientes"; } || { FAILS=$((FAILS+1)); echo "  FALLA retención"; }

# --status
ESTADO="$(env PATH="$T/bin:$PATH" HOME="$T/home" DEST="$T/dest" bash "$AQUI/backup-db.sh" --status)"; echo "$ESTADO" | grep -q "daily: 2 archivos" && { PASS=$((PASS+1)); echo "  ok    --status informa lo guardado"; } || { FAILS=$((FAILS+1)); echo "  FALLA --status"; }

echo; echo "Resultado: $PASS ok, $FAILS con falla"; [ $FAILS -eq 0 ]
