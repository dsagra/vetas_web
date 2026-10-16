# 🔒 Seguridad del Formulario de Suscripción

## Resumen de Medidas Implementadas

El formulario de suscripción ahora cuenta con **7 capas de seguridad** para proteger contra spam y bots:

---

## 1. 🤖 reCAPTCHA v2 de Google

**¿Qué es?**
Sistema de validación de Google que distingue humanos de bots.

**Configuración:**

### Paso 1: Obtener las claves de reCAPTCHA

1. Ve a [Google reCAPTCHA Admin](https://www.google.com/recaptcha/admin)
2. Crea un nuevo sitio con estas configuraciones:
   - **Tipo**: reCAPTCHA v2 (checkbox "No soy un robot")
   - **Dominios**: Agrega tu dominio (ej: `vetas.com.ar`)
3. Copia las claves generadas:
   - **Site Key** (clave pública)
   - **Secret Key** (clave secreta)

### Paso 2: Configurar el sitio

**En el archivo `suscripcion.cgi`:**
```perl
# Línea 12 - Reemplazar con tu clave secreta
my $RECAPTCHA_SECRET_KEY = 'TU_SECRET_KEY_AQUI';
```

**Las claves públicas ya están configuradas en los formularios:**
- `components/seccion-suscripcion.html`
- `components/seccion-suscripcion-en.html`
- `components/seccion-suscripcion-br.html`

Si necesitas cambiar la site key, busca y reemplaza:
```html
data-sitekey="6LcI1FIsAAAAAL4Q92H_tU_NbIuX98WzbEIM-0gJ"
```

---

## 2. 🍯 Honeypot Field

**¿Qué es?**
Campo oculto que solo los bots llenan.

**Cómo funciona:**
- Se agrega un campo invisible `<input name="website">` al formulario
- Los usuarios humanos no lo ven ni lo completan
- Los bots automatizados lo detectan y lo llenan
- Si el campo tiene contenido, se rechaza silenciosamente

**Ventajas:**
- Invisible para usuarios legítimos
- Los bots no saben que fueron detectados
- Sin impacto en usabilidad

---

## 3. 📧 Validación de Email

**Validaciones aplicadas:**

1. **Formato válido**: Verifica estructura de email
2. **Dominios desechables**: Bloquea emails temporales conocidos

**Dominios bloqueados:**
```
mailinator.com, guerrillamail.com, 10minutemail.com,
temp-mail.org, throwaway.email, fakeinbox.com,
trashmail.com, tempail.com, yopmail.com, maildrop.cc,
getairmail.com, getnada.com
```

**Para agregar más dominios:**
Edita el array en `suscripcion.cgi` (línea ~48):
```perl
my @dominios_spam = qw(
    mailinator.com
    tu-dominio-spam.com
);
```

---

## 4. 🌐 Validación de URL

**¿Qué valida?**
Si el usuario proporciona un sitio web, debe ser una URL válida.

**Formato aceptado:**
- `http://ejemplo.com`
- `https://www.ejemplo.com`

**Formato rechazado:**
- `ejemplo.com` (sin protocolo)
- `htp://ejemplo` (protocolo incorrecto)
- Texto aleatorio

---

## 5. 🚫 Filtro de Contenido Spam

**Validaciones de nombre:**

1. **Longitud máxima**: 100 caracteres
2. **Palabras prohibidas**: Detecta patrones comunes de spam

**Palabras bloqueadas:**
- viagra, cialis
- casino, lottery
- bitcoin, crypto, forex

**Para agregar más palabras:**
Edita el regex en `suscripcion.cgi` (línea ~73):
```perl
if ($nombre && $nombre =~ /(viagra|cialis|tu-palabra)/i) {
```

---

## 6. ⏱️ Rate Limiting

**¿Qué es?**
Limita intentos de suscripción por dirección IP.

**Límites configurados:**
- **Máximo**: 5 intentos
- **Período**: 15 minutos
- **Por**: Dirección IP

**Cómo funciona:**
1. Cada intento de suscripción se registra con la IP
2. Si la misma IP intenta más de 5 veces en 15 minutos, se bloquea
3. Después de 15 minutos, el contador se resetea

**Para ajustar los límites:**
Edita en `suscripcion.cgi` (línea ~140):
```perl
# Cambiar 5 intentos por otro número
if ($result->{count} >= 5) {

# Cambiar ventana de 15 minutos
AND FECHA > DATE_SUB(NOW(), INTERVAL 15 MINUTE)
```

---

## 7. 🎭 Respuestas Inteligentes

**Para bots detectados por honeypot:**
- No se muestra error
- Se simula procesamiento (2 segundos de espera)
- Se muestra mensaje de "éxito" falso
- El bot no sabe que fue bloqueado

**Para otros tipos de spam:**
- Mensajes de error claros para usuarios legítimos
- Mensajes genéricos para patrones de spam

---

## 📊 Monitoreo y Estadísticas

### Revisar intentos bloqueados

Puedes consultar la base de datos para ver estadísticas:

```sql
-- Intentos en las últimas 24 horas por IP
SELECT IP, COUNT(*) as intentos, MAX(FECHA) as ultimo_intento
FROM SUSCRIPTORES
WHERE FECHA > DATE_SUB(NOW(), INTERVAL 24 HOUR)
GROUP BY IP
ORDER BY intentos DESC;

-- IPs que excedieron rate limit
SELECT IP, COUNT(*) as intentos
FROM SUSCRIPTORES
WHERE FECHA > DATE_SUB(NOW(), INTERVAL 15 MINUTE)
GROUP BY IP
HAVING intentos >= 5;
```

---

## ✅ Checklist de Implementación

- [ ] Obtener claves de reCAPTCHA de Google
- [ ] Configurar `RECAPTCHA_SECRET_KEY` en `suscripcion.cgi`
- [ ] Verificar que el campo web esté agregado a la base de datos
- [ ] Probar el formulario con un email real
- [ ] Probar que el honeypot rechace bots
- [ ] Verificar que el rate limiting funcione
- [ ] Configurar monitoreo de spam semanal

---

## 🔧 Mantenimiento

### Agregar dominios de email spam

1. Edita `suscripcion.cgi`
2. Agrega dominios al array `@dominios_spam`
3. Guarda y prueba

### Ajustar rate limiting

Si recibes muchos falsos positivos:
- Aumenta el límite de intentos (de 5 a 10)
- Aumenta la ventana de tiempo (de 15 a 30 minutos)

Si recibes mucho spam:
- Reduce el límite de intentos (de 5 a 3)
- Reduce la ventana de tiempo (de 15 a 10 minutos)

---

## 🆘 Solución de Problemas

### "Error de validación reCAPTCHA"

**Posibles causas:**
1. La clave secreta no está configurada correctamente
2. El dominio no está registrado en Google reCAPTCHA
3. Problemas de conexión con los servidores de Google

**Solución:**
- Verifica las claves en Google reCAPTCHA Admin
- Asegúrate de que el dominio esté en la lista de permitidos
- Revisa los logs del servidor

### "Demasiados intentos"

**Causa:** Rate limiting activado por la IP

**Solución:**
- Esperar 15 minutos
- Si eres el administrador, puedes limpiar la tabla manualmente

### El formulario no se envía

**Verifica:**
1. Que el reCAPTCHA esté completo
2. Que el email sea válido
3. Que no estés usando un email temporal
4. Los logs del servidor para errores

---

## 📈 Próximos Pasos (Opcional)

### Mejoras adicionales que puedes implementar:

1. **Tabla de logs de spam**: Registrar intentos bloqueados en tabla separada
2. **Blacklist de IPs**: Bloquear IPs que intenten spam repetidamente
3. **Verificación de email**: Enviar email de confirmación (doble opt-in)
4. **Captcha invisible**: Actualizar a reCAPTCHA v3 (sin interacción)
5. **Análisis de patrones**: Machine learning para detectar spam

---

## 📞 Soporte

Si necesitas ayuda con la configuración:
1. Revisa este documento
2. Consulta los logs del servidor
3. Verifica la configuración de reCAPTCHA en Google

---

**Última actualización:** 1 de Marzo, 2026
