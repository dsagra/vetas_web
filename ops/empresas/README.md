# Páginas de empresas: puesta en marcha y verificación

Las fichas de cliente (`empresa.cgi`) pasan a `/empresas/ID-nombre`, `/en/companies/...` y `/br/empresas/...`.
Como de estas páginas salen las estadísticas que ven los anunciantes y las consultas de contacto, la activación
se hace en dos etapas: primero las páginas nuevas conviven con las viejas; recién cuando se verifican los
números se redirigen los enlaces viejos.

## Etapa 1: publicar sin redirigir nada

1. **Backend**: subir `vetas-backend.zip`, extraer, **Run NPM Install** (hay una dependencia nueva, `sanitize-html`;
   si faltara, la API arranca igual pero no muestra los campos extra del formulario) y agregar en
   *Setup Node.js App* la variable de entorno **`RECAPTCHA_SECRET`** con la clave secreta de reCAPTCHA (la que
   hoy está en `empresa.cgi`, línea de `->verify(`). Sin esa variable el formulario responde "no disponible".
   Reiniciar.
2. **Comprobar la IP real**: `curl -s https://www.vetas.com/api/health/cliente`. Tiene que mostrar tu IP pública
   (no `127.0.0.1` ni una IP del servidor) y `"origen":"x-forwarded-for"` o `"x-real-ip"`. Si muestra la IP del
   servidor, avisar antes de seguir: las estadísticas guardarían esa IP en vez de la del visitante.
3. **Web**: subir `vetas-web.zip`, extraer, reiniciar. En el `.htaccess` agregar la regla de empresas (la de
   `empresa.cgi` queda comentada por ahora).
4. Abrir `https://www.vetas.com/empresas/ID` con un cliente de prueba.

## Verificar que las estadísticas se cuentan igual

Anotá antes los contadores de un cliente de prueba (`ID`), abrí su página nueva con `?c=BUSCADOR_CLICKS`,
esperá unos segundos y volvé a consultar:

```sql
SELECT * FROM CONTA_CLIENTES WHERE ID_CLIENTE = ID AND FECHA = CURDATE();
SELECT * FROM CLIENTES_CONTADOR WHERE ID_CLIENTE = ID ORDER BY ID DESC LIMIT 5;
SELECT * FROM CLIENTES_ESTADISTICAS WHERE CLIENTE = ID ORDER BY ID DESC LIMIT 3;
SELECT * FROM CONTA_CLIENTES_HTTP_REFERER WHERE CLIENTE = ID ORDER BY ID DESC LIMIT 3;
```

Tiene que haber sumado 1 en `VISITAS` y 1 en `BUSCADOR_CLICKS` (y una fila por cada acción en
`CLIENTES_CONTADOR`). Revisá también que `REMOTE_ADDR` sea tu IP. Si abrís la misma página con un bot
(por ejemplo con `curl`), **no** debe sumar.

Clic al sitio web del cliente: al apretar "Sitio web" debe abrir el sitio y sumar 1 en `WEB`.

## Probar el formulario

Enviá un mensaje de prueba desde una ficha. Tiene que aparecer una fila nueva en `EMAILSCLI` con `ENVIO = 'n'`
y sumar 1 en `EMAIL`. **Confirmá que el mail le llega al cliente**, porque lo manda otro proceso de VETAS que lee
esa tabla: si no llega, no activar la redirección.

## Etapa 2: redirigir los enlaces viejos

Recién con lo anterior verificado, descomentar en el `.htaccess`:

```apache
RewriteRule ^empresa\.cgi$ /web/legacy/empresa [L,QSA]
```

Desde ese momento `empresa.cgi?cliente=...` redirige a la ficha nueva conservando `c`, `p`, `inf`, `email`,
`emailemp`, `v`, `nomenu` y los `utm_*`. Los enlaces de las revistas, banners, buscador y newsletters siguen
contando porque el conteo ahora ocurre en la ficha nueva. `empresa.cgi?web=1&sitio=...` pasa a ir por
`/api/empresas/ID/ir/web`, que toma el sitio de la base (ya no se puede redirigir a cualquier sitio).

**Marcha atrás**: volver a poner el `#` delante de esa regla. Los navegadores que ya guardaron la redirección
(301) seguirán yendo a la ficha nueva, que sigue funcionando y contando.

## Qué cambia respecto de empresa.cgi

- Un robot ya no suma visitas (antes solo se filtraban algunos).
- La vista previa del administrador (`v=1`) no cuenta.
- Si falla reCAPTCHA se avisa en pantalla (antes el mensaje se perdía y se mostraba "enviado").
- Máximo 5 mensajes por hora desde una misma IP.
