#!/bin/bash
set -o pipefail

# ----------------------------
# Configuración FTP
# ----------------------------
HOST="185.221.174.187"
PORT="21"
USER="lapenna@pixelmoda.ai"
PASS="L@penna2024"

# Directorio remoto
REMOTE_DIR="/LAPENNA/Rejected"

# Directorio local donde se guardarán los archivos
LOCAL_BASE="/Users/damiansagranichne/dev/vetas_web/rejected_html"

# Archivo de log
LOGFILE="${LOCAL_BASE}/download_log.txt"

# ----------------------------
# Función de log centralizado
# ----------------------------
log() {
    echo "$1" | tee -a "$LOGFILE"
}

# Crear el directorio local base si es necesario
if [ ! -d "$LOCAL_BASE" ]; then
    log "El directorio local base no existe. Creando: $LOCAL_BASE"
    if mkdir -p "$LOCAL_BASE"; then
        log "Directorio local base creado correctamente."
    else
        log "Error al crear el directorio local base"
        exit 1
    fi
fi

# Crear archivo de log si no existe
if [ ! -f "$LOGFILE" ]; then
    touch "$LOGFILE"
fi

log "===== Descargando archivos HTML desde Rejected ====="
log "Fecha de inicio: $(date)"
log "Conectando a FTP: $HOST en puerto $PORT"
log "Directorio remoto: $REMOTE_DIR"
log "Directorio local: $LOCAL_BASE"
log "===================================================="

# ----------------------------
# Obtener la lista de archivos HTML remotos
# ----------------------------
log "Obteniendo listado de archivos HTML en: $REMOTE_DIR"

html_files=$(/opt/homebrew/bin/lftp -u "$USER","$PASS" -p "$PORT" "$HOST" -e "set ftp:ssl-allow no; set ssl:verify-certificate no; cd $REMOTE_DIR; cls -1 *.html; bye" 2>&1)

if [ $? -ne 0 ]; then
    log "Error al obtener el listado de archivos:"
    log "$html_files"
    exit 1
fi

log "Archivos HTML encontrados:"
log "$html_files"

# Contar archivos
file_count=$(echo "$html_files" | grep -c "\.html$" || echo "0")
log ""
log "Total de archivos HTML encontrados: $file_count"
log ""

if [ "$file_count" -eq 0 ]; then
    log "No se encontraron archivos HTML para descargar."
    exit 0
fi

# ----------------------------
# Descargar archivos HTML
# ----------------------------
log "Iniciando descarga de archivos..."
log ""

downloaded=0
failed=0

IFS=$'\n'
for file in $html_files; do
    # Eliminar espacios en blanco
    file=$(echo "$file" | xargs)
    
    # Verificar que sea un archivo .html
    if [[ ! "$file" =~ \.html$ ]]; then
        continue
    fi
    
    log "Descargando: $file"
    
    # Descargar archivo
    /opt/homebrew/bin/lftp -u "$USER","$PASS" -p "$PORT" "$HOST" <<EOF 2>&1 | tee -a "$LOGFILE"
set ftp:ssl-allow no
set ssl:verify-certificate no
cd $REMOTE_DIR
get "$file" -o "$LOCAL_BASE/$file"
quit
EOF

    if [ $? -eq 0 ]; then
        log "✅ Descargado: $file"
        downloaded=$((downloaded + 1))
    else
        log "❌ Error al descargar: $file"
        failed=$((failed + 1))
    fi
    log ""
done

# ----------------------------
# Resumen final
# ----------------------------
log "===================================================="
log "Descarga completada"
log "Total archivos encontrados: $file_count"
log "Descargados exitosamente: $downloaded"
log "Fallidos: $failed"
log "Archivos guardados en: $LOCAL_BASE"
log "Log guardado en: $LOGFILE"
log "===================================================="

# Listar archivos descargados
if [ "$downloaded" -gt 0 ]; then
    log ""
    log "Archivos descargados:"
    ls -lh "$LOCAL_BASE"/*.html 2>/dev/null | while read line; do
        log "$line"
    done
fi
