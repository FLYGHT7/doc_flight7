# Flight7 · Documentación de proyectos QGIS

Portal de documentación para el equipo de Flight7. Docusaurus presenta los manuales de cada proyecto QGIS. La persona administradora usa el panel para gestionar cuentas, crear y editar guías y publicar versiones. Cada guía publicada se guarda como un archivo Markdown (`.md`) con historial en Git.

El monorepo reúne Docusaurus en `apps/docs`, el panel React con Vite en `apps/admin` y el servidor Express en `apps/api`. PostgreSQL guarda las cuentas, sesiones, borradores, capturas privadas y solicitudes de publicación.

En desarrollo, los servicios corren en el equipo local. Cuando Flight7 tenga el VPS Ubuntu, ese servidor alojará también PostgreSQL. La [guía del VPS](deploy/README.md) cubre el dominio, Nginx, systemd y la publicación automatizada.

## Desarrollo local

Usa Node.js 26 LTS, npm, PostgreSQL e ImageMagick con soporte WebP. Desde la raíz, instala las dependencias y prepara el archivo de entorno de la API.

```bash
npm ci
cp -n apps/api/.env.example apps/api/.env
```

Configura `DATABASE_URL`, `ADMIN_EMAIL` y `ADMIN_PASSWORD` en `apps/api/.env`. Elige una contraseña de al menos 12 caracteres y hasta 512 bytes. Puedes usar `ADMIN_NAME` para personalizar el nombre visible.

### Arranque completo con Docker Compose

El proyecto incluye PostgreSQL 17 en un volumen local y lo publica en `127.0.0.1:55432`. Asigna una contraseña local a `FLIGHT7_LOCAL_DB_PASSWORD` y usa esa misma contraseña en `DATABASE_URL` con el formato `postgresql://flight7:CONTRASEÑA@127.0.0.1:55432/flight7`. Si necesitas otro puerto, cambia `FLIGHT7_LOCAL_DB_PORT` y actualiza el puerto en `DATABASE_URL`. Con Docker en marcha, ejecuta lo siguiente. [Imagen oficial de PostgreSQL](https://hub.docker.com/_/postgres)

```bash
npm run dev:local
```

El comando levanta PostgreSQL, aplica las migraciones, inicializa el administrador, importa la guía y arranca las tres aplicaciones. Abre `http://127.0.0.1:3000/` para consultar el portal y `http://127.0.0.1:3000/admin/ingresar` para entrar al panel. Al cerrar el comando, PostgreSQL sigue disponible y conserva los datos.

### Arranque con un PostgreSQL existente

Con `DATABASE_URL` apuntando a una instancia disponible, ejecuta las migraciones, crea la cuenta inicial e importa la guía.

```bash
npm run migrate -w apps/api
npm run bootstrap:admin -w apps/api
npm run import:docs -w apps/api
```

`bootstrap:admin` crea la cuenta una vez. Después puedes quitar `ADMIN_PASSWORD` del archivo de entorno. La contraseña se conserva en PostgreSQL como hash. Usa una cuenta PostgreSQL dedicada al proyecto.

Arranca cada aplicación en una terminal.

| Comando | Dirección |
| --- | --- |
| `npm run dev:docs` | `http://127.0.0.1:3000/` |
| `npm run dev:admin` | `http://127.0.0.1:5173/admin/ingresar` |
| `npm run dev:api` | `http://127.0.0.1:3001/api/health` |

Con los servicios en marcha, también puedes abrir el login directamente en `http://127.0.0.1:3000/admin/ingresar` desde el puerto de documentación. El panel consulta la API por medio del proxy de Vite. Para cambiar el puerto de Express, define `PORT` en `apps/api/.env` y arranca Vite con `FLIGHT7_API_TARGET` apuntando al nuevo puerto.

## Uso del panel

1. Entra con la cuenta inicial. En **Usuarios**, crea una cuenta y actívala cuando deba tener acceso. El rol **Lector** permite consultar la documentación interna. El rol **Administrador** habilita edición, publicación y gestión de cuentas.
2. En **Proyectos**, crea un proyecto o abre **Inventario vial**. Crea una guía o abre una que ya exista. Usa la barra del editor para añadir subtítulos, listas, tablas y capturas con texto alternativo. Para insertar un video, pega un enlace de YouTube o Vimeo que tu equipo pueda reproducir.
3. Espera a que el panel confirme el guardado y abre la vista previa. Si otra persona guardó la misma guía, conserva tu texto de trabajo mientras revisas la revisión más reciente.
4. Pulsa **Publicar** cuando el repositorio privado, la GitHub App y el VPS estén configurados. El panel mostrará el vínculo de lectura cuando el proceso confirme la versión activa en el VPS.

## Git y verificación

La primera instalación puede trabajar con borradores sin un remoto. Para iniciar el historial local, ejecuta `git init -b main` desde la raíz si la carpeta aún carece de repositorio. La [guía del VPS](deploy/README.md#conexión-de-github-y-publicación) describe cómo conectar después un repositorio privado.

Comprueba el contenido, los tipos, el proxy de desarrollo y las rutas de producción.

```bash
npm run test:content
npm run typecheck
npm run build
npm run test:access
npm run verify:dev
npm run verify:build
```

Durante el piloto, crea una cuenta lectora y comprueba su acceso a una guía y sus recursos. Desactívala y verifica que pierde la sesión. Publica una guía con una tabla, una captura y un video desde el panel, confirma el archivo Markdown en Git y practica la restauración en el entorno de pruebas.

## Planes

- [Plan general de arquitectura e implementación](plans/01-portal-documentacion-qgis.md)
- [Plan de estructura de archivos y arranque del monorepo](plans/02-estructura-de-archivos.md)
