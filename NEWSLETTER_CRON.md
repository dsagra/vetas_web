# Newsletter propio — cron de envío

Sistema propio (sin Brevo ni otro proveedor): se genera solo todos los días (revista vigente del mes +
últimas noticias) y se manda por el mismo SMTP que ya usan el contacto y la consulta de empresa, de a
tandas chicas y frecuentes — así nunca se dispara el límite de envío del hosting ni se ve como un pico de
spam para Gmail/Yahoo.

Todo lo de abajo usa la misma `ADMIN_API_KEY` que ya protege `/api/analytics/reports`.

## Antes de arrancar: correr el SQL

Dos tablas nuevas, una sola vez (si ya las habías creado antes de alguna de estas mejoras, basta con el
`alter_*` correspondiente):
- `sql/create_newsletter_campanias_table.sql` — o, si ya existía: `alter_newsletter_campanias_add_tipo.sql`
  (generación automática) y `alter_newsletter_campanias_add_idioma.sql` (newsletter por idioma).
- `sql/create_newsletter_eventos_table.sql` (aperturas y clicks).
- `sql/alter_newsletter_anunciantes.sql` (aviso a los anunciantes de la revista nueva).

## Cómo funciona el día a día (no hace falta tocar nada)

Hay **3 rotaciones independientes, una por idioma** (es/en/br): cada suscriptor recibe el newsletter en el
idioma que eligió al suscribirse, no siempre en español. Cada vez que el cron le pega a `/tanda`, para cada
uno de los 3 idiomas:

1. Si no existe todavía una edición de ese idioma generada **hoy**, la arma sola: trae la revista vigente
   (la misma que muestra la home) y las últimas 5 noticias, arma el HTML en ese idioma y la guarda como
   campaña nueva.
2. Si la edición de ayer (de ese idioma) no había terminado de llegarle a toda su lista, se cierra igual
   (ese contenido ya quedó viejo) y la de hoy **continúa la rotación donde había quedado** — nadie recibe
   la misma edición dos veces, y nadie se queda afuera para siempre.
3. Cuando la rotación de ese idioma ya le dio la vuelta a toda su lista de suscriptores activos, arranca de
   nuevo desde el principio — es un newsletter continuo, no una campaña con un final.
4. Si cambió la revista del mes o salieron noticias nuevas, la próxima generación (al otro día, en los 3
   idiomas) ya las trae solas — no hace falta ningún paso manual.

Una tanda manda hasta `lote` mails de **cada idioma** (si tienen pendientes) — con `lote=2`, hasta 6 mails
por tick si los 3 idiomas tienen cola, bajando a menos a medida que las listas más chicas (en/br,
normalmente) se van poniendo al día.

## Cuando sale una revista nueva: aviso a los anunciantes

Si el newsletter diario detecta que **cambió la revista vigente** (ayer promocionaba la 529 y hoy la 530),
ese mismo día arma además un envío a las **empresas que anunciaron en la nueva** — las de
`USUARIOS.ACTIVO_REVISTA = 530`, a su `USUARIOS.EMAIL` (si hay varias direcciones separadas por `,` o `;`
manda a todas). Detalles:

- Mismo contenido que el newsletter de ese día, con una línea inicial ("Tu empresa anunció en esta edición")
  y un pie propio. Cada empresa lo recibe en el idioma de `USUARIOS.IDIOMA` (`es` si no hay).
- Se manda **antes** que la rotación de suscriptores y con un lote mínimo de 5 por corrida (30/hora con el
  cron cada 10 min), para que llegue el mismo día. Una dirección repetida entre empresas recibe un solo mail.
- Quien se había dado de baja del newsletter (`SUSCRIPTORES.ACTIVO = 0`) con esa misma dirección **no** lo
  recibe. Los anunciantes no están en SUSCRIPTORES, así que "no recibir más" es un pedido por mail a
  info@vetas.com.
- Es idempotente: hay un solo envío por revista, aunque se regenere la diaria.
- Si un anunciante además es suscriptor, puede recibir también la edición normal de la rotación el mismo día.
- Requiere correr una vez `sql/alter_newsletter_anunciantes.sql`.

Para armarlo a mano (por ejemplo si la revista ya cambió antes de subir esta función):

```bash
curl -X POST "https://www.vetas.com/api/admin/newsletter/anunciantes?revista=530" -H "x-admin-key: TU_ADMIN_API_KEY"
```

Y para ver cómo les llega, un preview a una dirección tuya:
`POST /api/admin/newsletter/preview?idioma=es&anunciante=1&to=vos@mail.com`.

## El cron

**cPanel → Cron Jobs → Add New Cron Job:**

- **Minute:** `*/10`
- **Hour / Day / Month / Weekday:** `*`
- **Command:**
  ```
  curl -s -X POST -H "x-admin-key: TU_ADMIN_API_KEY" "https://www.vetas.com/api/admin/newsletter/tanda?lote=2" >/dev/null 2>&1
  ```

Con `lote=2` cada 10 minutos: 6 corridas por hora, hasta 2 mails por idioma por corrida → **tope** de 36
mails/hora si los 3 idiomas tienen cola llena (en la práctica bastante menos, en cuanto en/br se ponen al
día) — igual muy por debajo de cualquier límite del hosting. Para ajustar el ritmo, cambiá `lote` (mails por
idioma por corrida) o la frecuencia del cron (`*/10` → cada 10 min).

## Ver el progreso y la analítica

```bash
curl https://www.vetas.com/api/admin/newsletter/campanias -H "x-admin-key: TU_ADMIN_API_KEY"
```

Devuelve cada edición (`tipo: "diario"`) con `enviados`, `cursorId`, `estado` (`pendiente` / `enviando` /
`completa`), y ahora también `aperturasUnicas` y `clicksUnicos`.

### Cómo se mide

- **Apertura**: cada mail lleva un píxel invisible de 1x1 al final. Cuando el cliente de mail lo carga, se
  loguea como apertura. Es aproximado, no exacto: Apple Mail (con "Protección de privacidad del correo")
  precarga igual todas las imágenes aunque la persona nunca haya abierto el mail — tiende a sobreestimar
  un poco. Sirve más para comparar entre ediciones que como número absoluto.
- **Click**: todos los links del mail (salvo el de baja) pasan por un redirector propio
  (`/api/newsletter/click`) que loguea el clic y manda al destino real. Ese endpoint nunca redirige a un
  dominio ajeno a vetas.com, aunque alguien manipulara el link (protección contra que se use como
  open redirect para phishing).
- **Etiquetas de Google Analytics**: los links propios del mail llevan `utm_source=newsletter`,
  `utm_medium=email`, `utm_campaign` (`diario_AAAA-MM-DD`, `anunciantes_revista_N` o `manual_ID`) y
  `utm_content` (el idioma). Así en GA el tráfico del newsletter aparece como `newsletter / email` en vez de
  "Direct". Solo aplica al HTML (el texto plano no se toca) y no a los previews ni a la copia de control.
- Ninguno de los dos pide login — los pega el propio cliente de mail de quien recibe el newsletter.

## Si alguna vez hace falta mandar algo puntual (no el día a día)

```bash
curl -X POST https://www.vetas.com/api/admin/newsletter/campanias \
  -H "x-admin-key: TU_ADMIN_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "asunto": "VETAS — Aviso especial",
    "html": "<p>{{SALUDO}}</p><p>... contenido ...</p><p><a href=\"{{BAJA}}\">Darme de baja</a></p>",
    "texto": "{{SALUDO}}\n\n... contenido ...\n\nDarme de baja: {{BAJA}}"
  }'
```

- `{{SALUDO}}` → "Hola Juan," (o "¡Hola!" si no cargó nombre). `{{NOMBRE}}` → el nombre solo, por si lo
  necesitás aparte. `{{BAJA}}` → el link de baja de esa persona, en su idioma.
- Queda en cola y **se manda antes que la edición diaria** (una vez que termina, la diaria sigue donde
  estaba, sin perder su lugar en la rotación).

## Antes de la primera edición real

- Confirmá que el DMARC (`_dmarc.vetas.com`) siga en `p=none` y que estén llegando reportes a
  `dmarc@vetas.com` — después de unas semanas limpias se puede subir a `p=quarantine`.
- Un suscriptor sin `TOKEN` (de antes del trigger que lo generaba) se salta automáticamente — no recibe
  mail sin link de baja, pero cuenta para el cursor.
