#!/bin/bash

# ===========================================================
# Script de Configuración de Seguridad - Formulario Suscripción
# ===========================================================

echo "🔒 Configuración de Seguridad - Formulario de Suscripción VETAS"
echo "==============================================================="
echo ""

# Colores para output
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# ===========================================================
# Paso 1: Verificar archivos
# ===========================================================

echo -e "${BLUE}📋 Verificando archivos necesarios...${NC}"
echo ""

archivos=(
    "suscripcion.cgi"
    "components/seccion-suscripcion.html"
    "components/seccion-suscripcion-en.html"
    "components/seccion-suscripcion-br.html"
    "sql/alter_suscriptores_add_web.sql"
)

faltantes=0
for archivo in "${archivos[@]}"; do
    if [ -f "$archivo" ]; then
        echo -e "  ${GREEN}✓${NC} $archivo"
    else
        echo -e "  ${RED}✗${NC} $archivo ${RED}(NO ENCONTRADO)${NC}"
        faltantes=$((faltantes + 1))
    fi
done

echo ""

if [ $faltantes -gt 0 ]; then
    echo -e "${RED}⚠️  Faltan $faltantes archivo(s). Verifica la instalación.${NC}"
    exit 1
fi

echo -e "${GREEN}✓ Todos los archivos están presentes${NC}"
echo ""

# ===========================================================
# Paso 2: Configurar base de datos
# ===========================================================

echo -e "${BLUE}📊 Configuración de Base de Datos${NC}"
echo ""

read -p "¿Deseas agregar el campo WEB a la tabla SUSCRIPTORES? (s/n): " agregar_campo

if [ "$agregar_campo" = "s" ] || [ "$agregar_campo" = "S" ]; then
    echo ""
    echo "Ejecuta este comando en MySQL:"
    echo ""
    echo -e "${YELLOW}mysql -u vetas_user -p vetas_VETAS2 < sql/alter_suscriptores_add_web.sql${NC}"
    echo ""
    read -p "Presiona ENTER cuando hayas ejecutado el comando..."
    echo -e "${GREEN}✓ Campo agregado${NC}"
else
    echo -e "${YELLOW}⊘ Saltando configuración de base de datos${NC}"
fi

echo ""

# ===========================================================
# Paso 3: Configurar reCAPTCHA
# ===========================================================

echo -e "${BLUE}🤖 Configuración de reCAPTCHA${NC}"
echo ""

echo "Para obtener tus claves de reCAPTCHA:"
echo "  1. Ve a: https://www.google.com/recaptcha/admin"
echo "  2. Crea un nuevo sitio (reCAPTCHA v2)"
echo "  3. Agrega tu dominio"
echo ""

read -p "¿Ya tienes tus claves de reCAPTCHA? (s/n): " tiene_claves

if [ "$tiene_claves" = "s" ] || [ "$tiene_claves" = "S" ]; then
    echo ""
    read -p "Ingresa tu Secret Key de reCAPTCHA: " secret_key
    
    if [ ! -z "$secret_key" ]; then
        # Hacer backup del archivo original
        cp suscripcion.cgi suscripcion.cgi.backup
        
        # Reemplazar la clave en el archivo
        if [[ "$OSTYPE" == "darwin"* ]]; then
            # macOS
            sed -i '' "s/my \$RECAPTCHA_SECRET_KEY = 'TU_SECRET_KEY_AQUI';/my \$RECAPTCHA_SECRET_KEY = '$secret_key';/" suscripcion.cgi
        else
            # Linux
            sed -i "s/my \$RECAPTCHA_SECRET_KEY = 'TU_SECRET_KEY_AQUI';/my \$RECAPTCHA_SECRET_KEY = '$secret_key';/" suscripcion.cgi
        fi
        
        echo -e "${GREEN}✓ Secret Key configurada en suscripcion.cgi${NC}"
        echo -e "${GREEN}✓ Backup creado: suscripcion.cgi.backup${NC}"
    else
        echo -e "${RED}✗ No ingresaste una clave válida${NC}"
    fi
    
    echo ""
    read -p "Ingresa tu Site Key de reCAPTCHA: " site_key
    
    if [ ! -z "$site_key" ]; then
        echo ""
        echo "Debes actualizar manualmente la Site Key en estos archivos:"
        echo "  - components/seccion-suscripcion.html"
        echo "  - components/seccion-suscripcion-en.html"
        echo "  - components/seccion-suscripcion-br.html"
        echo ""
        echo "Busca: data-sitekey=\"6LcI1FIsAAAAAL4Q92H_tU_NbIuX98WzbEIM-0gJ\""
        echo -e "Reemplaza con: ${YELLOW}data-sitekey=\"$site_key\"${NC}"
        echo ""
        read -p "Presiona ENTER cuando hayas actualizado los archivos..."
        echo -e "${GREEN}✓ Site Key configurada${NC}"
    fi
else
    echo -e "${YELLOW}⊘ Saltando configuración de reCAPTCHA${NC}"
    echo ""
    echo -e "${YELLOW}⚠️  IMPORTANTE: Sin reCAPTCHA, el formulario es vulnerable a spam.${NC}"
    echo "   Configúralo más tarde siguiendo el archivo SEGURIDAD_SUSCRIPCION.md"
fi

echo ""

# ===========================================================
# Paso 4: Verificar permisos
# ===========================================================

echo -e "${BLUE}🔑 Verificando permisos de archivos${NC}"
echo ""

if [ -f "suscripcion.cgi" ]; then
    chmod 755 suscripcion.cgi
    echo -e "${GREEN}✓ Permisos configurados en suscripcion.cgi (755)${NC}"
fi

echo ""

# ===========================================================
# Paso 5: Resumen y próximos pasos
# ===========================================================

echo -e "${GREEN}════════════════════════════════════════════${NC}"
echo -e "${GREEN}✓ Configuración de Seguridad Completada${NC}"
echo -e "${GREEN}════════════════════════════════════════════${NC}"
echo ""

echo "Medidas de seguridad activas:"
echo ""
echo -e "  ${GREEN}✓${NC} Honeypot field (anti-bots)"
echo -e "  ${GREEN}✓${NC} Validación de email"
echo -e "  ${GREEN}✓${NC} Bloqueo de dominios temporales"
echo -e "  ${GREEN}✓${NC} Validación de URLs"
echo -e "  ${GREEN}✓${NC} Filtro de contenido spam"
echo -e "  ${GREEN}✓${NC} Rate limiting (5 intentos / 15 min)"

if [ "$tiene_claves" = "s" ] || [ "$tiene_claves" = "S" ]; then
    echo -e "  ${GREEN}✓${NC} reCAPTCHA v2 configurado"
else
    echo -e "  ${YELLOW}⊘${NC} reCAPTCHA ${YELLOW}(pendiente configuración)${NC}"
fi

echo ""
echo "📖 Documentación completa en: ${BLUE}SEGURIDAD_SUSCRIPCION.md${NC}"
echo ""

echo "Próximos pasos:"
echo "  1. Prueba el formulario con tu email"
echo "  2. Verifica que el reCAPTCHA funcione"
echo "  3. Intenta enviar el formulario 6 veces para probar rate limiting"
echo "  4. Monitorea la base de datos para detectar spam"
echo ""

echo -e "${YELLOW}⚠️  Recuerda:${NC}"
echo "  - Las claves de reCAPTCHA son específicas por dominio"
echo "  - Debes actualizar las claves si cambias de dominio"
echo "  - Revisa regularmente los logs de spam"
echo ""

echo -e "${GREEN}¡Configuración exitosa! 🎉${NC}"
echo ""
