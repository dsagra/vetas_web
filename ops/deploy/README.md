# Deploy automático a cPanel

Cada push a `main` (o el botón **Run workflow** en la pestaña *Actions*) compila el backend y la web en GitHub,
sube lo compilado por FTPS (FTP con TLS) con `lftp` y reinicia las dos apps Node. Si algo no compila, no se sube nada.
Workflow: `.github/workflows/deploy.yml`.

## Qué sube y qué no toca
- `backend/dist/` y `web/dist/` se reemplazan completos (`--delete` solo dentro de `dist/`).
- Más `package.json`, `package-lock.json` y `web/server.cjs`.
- El `.htaccess` de la raíz (antes guarda `.htaccess.bak` en el servidor).
- Reinicia las apps subiendo `tmp/restart.txt` (Passenger lo detecta).
- **No toca**: `.env`, `logs/`, `node_modules/` ni nada fuera de esas carpetas.
- **No instala dependencias.** Si un cambio agrega una dependencia, hay que entrar a *Setup Node.js App* y
  pulsar **Run NPM Install** una vez, como hasta ahora.
- **No corre SQL.** Los cambios de base (`sql/*.sql`) se siguen corriendo a mano en phpMyAdmin.

## Por qué FTP y no SSH
El hosting no tiene el puerto SSH abierto (probados 22, 2222, 7822, 21098, 2200). El FTP (21) sí responde.
La clave `vetas_deploy` que se importó en cPanel (*Acceso SSH*) no se usa: se puede **eliminar**.

## Configuración (una sola vez)

### 1. Cuenta FTP solo para deploy
cPanel → **Cuentas FTP → Agregar cuenta FTP**:
- Nombre de usuario: `deploy` (queda `deploy@vetas.com`).
- Contraseña: generá una larga con el botón *Generador de contraseñas* y guardala (se usa en el paso 2).
- **Directorio:** `/home/vetas` (la raíz, así llega a `vetas-web`, `api` y `public_html`). Es amplio: por eso la
  cuenta es exclusiva de este deploy y la contraseña vive solo en los secretos de GitHub.
- Cuota: ilimitada.

### 2. GitHub → repo → *Settings → Secrets and variables → Actions*
**Secrets**
- `FTP_PASSWORD`: la contraseña de la cuenta FTP.

**Variables**
| Variable | Valor |
|---|---|
| `FTP_HOST` | `cra4.toservers.com` (el servidor FTP; **no** `www.vetas.com`: su certificado TLS es de `*.toservers.com` y no coincidiría) |
| `FTP_USER` | `deploy@vetas.com` |

Opcionales (ya tienen valor por defecto): `WEB_APP_DIR` (`/vetas-web`), `BACKEND_APP_DIR` (`/api`),
`PUBLIC_HTML_DIR` (`/public_html`). Son rutas vistas desde la raíz de la cuenta FTP.

### 3. Primera vez
Lanzarlo con **Run workflow** (pestaña *Actions*) y mirar el log. El último paso consulta el sitio y la API y falla
si no responden 200.

## Si algo sale mal
- **Falla al compilar:** no se subió nada; el sitio sigue como estaba.
- **Falla en medio de la subida:** volver a lanzarlo; `mirror` reanuda lo que falte.
- **El sitio se rompe después de subir:** si es el `.htaccess`, restaurar `.htaccess.bak`; para volver al código
  anterior, `git revert` del commit y se despliega solo.
- **Reinicio manual:** *Setup Node.js App → Restart* en cPanel.
- **Dependencia nueva:** *Setup Node.js App → Run NPM Install* (el deploy no instala paquetes).
