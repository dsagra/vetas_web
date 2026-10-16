# Backup de la base de datos de VETAS

La base (`vetas_VETAS2`) está en el hosting, así que el backup corre **en el servidor** con un cron de cPanel.
Además se trae una copia a tu computadora, porque un backup guardado en el mismo servidor no protege si el
servidor se pierde.

| Archivo | Dónde corre | Para qué |
|---|---|---|
| `backup-db.sh` | servidor | Hace el backup diario, lo verifica y borra los viejos |
| `pull-backups.sh` | tu computadora | Baja los backups fuera del servidor y verifica que no estén dañados |
| `test-backup.sh` | tu computadora | Prueba el script con una base simulada (`bash ops/backup/test-backup.sh`) |
| `vetas_backup.cnf.example` | — | Modelo del archivo de credenciales |

## Qué hace `backup-db.sh`

- Guarda en `~/backups/db/` (**fuera de `public_html`**, así no se puede bajar por la web): `daily/` (14 días) y
  `monthly/` (el primer backup de cada mes, ~13 meses).
- Bloquea las escrituras unos segundos mientras copia, porque las tablas son MyISAM (sin eso la copia podría
  quedar inconsistente).
- **Verifica antes de guardar**: que el archivo no esté dañado, que no sea sospechosamente chico, que el dump
  termine completo y que tenga **todas las tablas** de la base. Si algo falla, no guarda nada y avisa.
- Si sale bien **no imprime nada**. Si falla imprime el motivo y cPanel te lo manda por mail.

## Puesta en marcha (una sola vez)

**1. Credenciales.** En el servidor (Terminal de cPanel, SSH o File Manager) creá `~/.vetas_backup.cnf` a partir
de `vetas_backup.cnf.example`, con el usuario y la clave de la base (los de `ConectarDB.pm`), y dejalo en
permisos `600`:

```
chmod 600 ~/.vetas_backup.cnf
```

**2. Script.** Subí `backup-db.sh` a `~/bin/` (creá la carpeta si no existe; **no** dentro de `public_html`):

```
chmod 700 ~/bin/backup-db.sh
```

**3. Prueba manual.** Corrélo una vez a mano y mirá el resultado:

```
~/bin/backup-db.sh && ~/bin/backup-db.sh --status
```

Si no imprime nada y `--status` muestra un archivo en `daily`, funciona. Si falla, el mensaje dice por qué
(clave incorrecta, permisos del archivo, falta `mysqldump`, etc.).

**4. Programarlo.** En cPanel > **Cron Jobs**:
- En *Cron Email* poné una dirección que leas: ahí llegarán los avisos de falla.
- Agregá un cron diario, por ejemplo a las 3:15 (hora de poco tráfico):

```
15 3 * * * /home/USUARIO/bin/backup-db.sh
```

(reemplazá `USUARIO` por tu usuario de cPanel).

**5. Comprobar al día siguiente:** `~/bin/backup-db.sh --status` y `~/backups/db/backup.log`.

## Copia fuera del servidor

Desde tu computadora (necesita acceso SSH con clave al hosting):

```
ops/backup/pull-backups.sh usuario@tu-servidor
```

Baja los backups a `~/Backups/vetas-db`, comprueba que cada uno se pueda descomprimir y avisa (código 2) si el
más reciente tiene más de 3 días, señal de que el cron del servidor dejó de andar. Conviene programarlo una vez
por día, por ejemplo con `crontab -e`:

```
30 9 * * * /ruta/al/proyecto/ops/backup/pull-backups.sh usuario@tu-servidor
```

Si tu hosting no da SSH, la alternativa es bajar a mano `~/backups/db/daily/` desde el File Manager de cPanel
una vez por semana.

## Restaurar

Un backup que nunca se probó no es un backup. **Probalo una vez** en una base vacía distinta (cPanel > MySQL
Databases, creá por ejemplo `vetas_PRUEBA` y dale permisos a tu usuario):

```
gunzip -c ~/backups/db/daily/ARCHIVO.sql.gz | mysql --defaults-extra-file=~/.vetas_backup.cnf vetas_PRUEBA
```

y revisá que estén las tablas y datos (`SHOW TABLES;`, `SELECT COUNT(*) FROM NOTAS;`).

Para restaurar de verdad, es el mismo comando apuntando a `vetas_VETAS2`. **Ojo:** el dump borra y recrea cada
tabla (`DROP TABLE IF EXISTS`), o sea que pisa lo que haya. Antes hacé un backup nuevo por si te arrepentís.

phpMyAdmin también sirve, pero suele tener un límite de tamaño de archivo; por línea de comandos no hay límite.

## Qué NO cubre

- **Los archivos**, solo la base de datos: las imágenes de las notas (`notas/fotos`), logos de clientes,
  banners y las ediciones de la revista (`revista/`) no están en este backup. Para eso usá el respaldo de
  cuenta de cPanel / JetBackup si tu plan lo tiene, o bajalas de forma periódica.
- **Cuando rotes la clave de MySQL**, actualizá también `~/.vetas_backup.cnf`; si no, el backup empieza a
  fallar (y te va a avisar por mail).
