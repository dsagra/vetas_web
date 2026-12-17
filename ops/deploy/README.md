# Deploy automático a cPanel

Cada push a `main` (o el botón **Run workflow** en la pestaña *Actions*) compila el backend y la web en GitHub,
sube lo compilado por SSH con `rsync` y reinicia las dos apps Node. Si algo no compila, no se sube nada.
Workflow: `.github/workflows/deploy.yml`.

## Qué sube y qué no toca
- `backend/dist/` y `web/dist/` se reemplazan completos (`--delete` solo dentro de `dist/`).
- Más `package.json`, `package-lock.json` y `web/server.cjs`.
- El `.htaccess` de la raíz (antes guarda `.htaccess.bak` en el servidor).
- **No toca**: `.env`, `logs/`, `node_modules/` ni nada fuera de esas carpetas.
- **No instala dependencias.** Si un cambio agrega una dependencia, hay que entrar a *Setup Node.js App* y
  pulsar **Run NPM Install** una vez, como hasta ahora.
- **No corre SQL.** Los cambios de base (`sql/*.sql`) se siguen corriendo a mano en phpMyAdmin.

## Configuración (una sola vez)

### 1. Clave SSH solo para deploy
En tu Mac:

    ssh-keygen -t ed25519 -f ~/.ssh/vetas_deploy -C "deploy-github" -N ""

- cPanel → **Acceso SSH → Administrar claves SSH → Importar clave**: pega la **pública** (`vetas_deploy.pub`),
  y luego **Autorizar** esa clave.
- GitHub → repo → *Settings → Secrets and variables → Actions → Secrets*:
  - `DEPLOY_SSH_KEY`: el contenido de la clave **privada** (`vetas_deploy`).
  - `DEPLOY_KNOWN_HOSTS`: la salida de `ssh-keyscan -p 22 TU_SERVIDOR` (así GitHub verifica que se conecta al
    servidor correcto).

### 2. Variables (pestaña *Variables*, no *Secrets*)
| Variable | Qué es | Ejemplo |
|---|---|---|
| `DEPLOY_HOST` | servidor SSH | `vetas.com` |
| `DEPLOY_USER` | usuario de cPanel | `vetas` |
| `DEPLOY_PORT` | puerto SSH (opcional, 22 por defecto) | `22` |
| `WEB_APP_DIR` | carpeta de la app web (*Application root* en Setup Node.js App) | `/home/vetas/web` |
| `BACKEND_APP_DIR` | carpeta de la app del backend | `/home/vetas/backend` |
| `PUBLIC_HTML_DIR` | carpeta donde está el `.htaccess` | `/home/vetas/public_html` |

Las rutas reales están en cPanel → *Setup Node.js App* (campo **Application root**; es relativa a `/home/USUARIO`).

### 3. Primera vez
Lanzarlo con **Run workflow** y mirar el log. El último paso consulta el sitio y la API y falla si no
responden 200.

## Si algo sale mal
- **El deploy falla en compilar:** no se subió nada; el sitio sigue como estaba.
- **El sitio se rompe después de subir:** restaurar `.htaccess.bak` si el problema es el `.htaccess`; para volver
  al código anterior, revertir el commit en GitHub (`git revert`) y se despliega solo.
- **Reinicio:** el workflow toca `tmp/restart.txt` de cada app (Passenger lo detecta). También se puede hacer
  desde *Setup Node.js App → Restart*.
