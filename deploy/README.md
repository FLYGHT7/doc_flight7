# Producción en el VPS Ubuntu de Flight7

El VPS sirve Docusaurus en `/` y el panel en `/admin/`. Nginx envía `/api/` a Express en `127.0.0.1:3001`. El portal de lectura usa la sesión de Flight7 para autorizar páginas y recursos estáticos.

Comparte la URL directa `/admin/ingresar` con las personas autorizadas que necesiten iniciar sesión.

## Preparación del VPS

1. Reserva un dominio y configura HTTPS. Adapta [flight7.nginx.conf](flight7.nginx.conf) con el dominio y el certificado reales. Comprueba que Nginx incluye `http_auth_request_module` y valida la configuración con `nginx -t` antes de recargar.
2. Instala Node 26 e ImageMagick. Ajusta la ruta de Node en las unidades de systemd y `IMAGE_CONVERT_BIN` si el binario de ImageMagick se llama `magick` en el VPS. Crea las cuentas de servicio `flight7` para la API, `flight7-publisher` para publicar y `flight7-deploy` para recibir versiones del portal.
3. Instala y compila la aplicación en `/srv/flight7/app`. Configura `/etc/flight7/api.env` según [el ejemplo de entorno](../apps/api/.env.example). Fija `SITE_ORIGIN` con el dominio HTTPS y sin barra final. Ejecuta las migraciones e inicializa la cuenta administradora según el README principal. Inicia el proceso con [flight7-api.service](flight7-api.service).
4. Compila el panel con `npm run build --workspace apps/admin`. Copia el contenido de `apps/admin/dist/` a `/srv/flight7/panel/current/admin/`. Nginx sólo necesita acceso de lectura a ese directorio.
5. Prepara `/srv/flight7/docs/releases` y `/srv/flight7/docs` para que `flight7-deploy` pueda crear versiones y cambiar los enlaces de activación. Nginx debe poder recorrer esos directorios y leer los artefactos. Instala [receive-docs.py](receive-docs.py) como ejecutable propiedad de root en `/usr/local/libexec/flight7-receive-docs`. El servicio escuchando en `127.0.0.1:8091` se usa para comprobar el contenido activo desde el VPS.

## Conexión de GitHub y publicación

1. Usa un repositorio privado. Configura `main` como rama protegida, exige CI y que la rama editorial esté actualizada, habilita squash y aplica las reglas también a la GitHub App. La App debe estar instalada en este repositorio con acceso de escritura a Contents, Pull requests y Actions. Actions permite reintentar ejecuciones fallidas.
2. Configura los valores `GITHUB_APP_ID`, `GITHUB_APP_INSTALLATION_ID`, `GITHUB_APP_PRIVATE_KEY_FILE` y `GITHUB_REPOSITORY` para la API y el proceso de publicación. La llave privada de instalación permanece en un archivo del VPS accesible sólo por la cuenta de publicación. La unidad [flight7-publisher.service](flight7-publisher.service) carga la configuración común y la del publicador. La URL interna de verificación se puede ajustar mediante `DOCS_VERIFY_ORIGIN`.
3. Autoriza la llave SSH de despliegue de GitHub en la cuenta `flight7-deploy` con el comando forzado indicado abajo. Guarda la llave y la clave pública verificada del host en los secretos de Actions `DOCS_VPS_SSH_KEY` y `DOCS_VPS_KNOWN_HOSTS`. Configura las variables del repositorio `DOCS_VPS_HOST`, `DOCS_SITE_URL` y `DOCS_DEPLOY_ENABLED=true` cuando el destino esté preparado. El flujo se define en [deploy-docs.yml](../.github/workflows/deploy-docs.yml).

```text
restrict,command="/usr/local/libexec/flight7-receive-docs" ssh-ed25519 CLAVE_PUBLICA
```

El publicador sólo confirma una revisión cuando la ejecución de despliegue finaliza y el VPS responde con ese commit y esa página. El instalador conserva la versión activa anterior y la recupera si la comprobación de la revisión nueva falla. La siguiente operación de despliegue repara cualquier activación que haya quedado interrumpida.

## Recuperación y verificación

- Para una reversión técnica, ejecuta localmente `sudo -u flight7-deploy /usr/local/libexec/flight7-receive-docs --rollback`. Conserva el artefacto anterior y comprueba la portada y la URL de la guía desde una sesión lectora.
- Para una reversión editorial, restaura una publicación anterior como borrador desde el historial, revisa el contenido y publica la nueva revisión. Esto deja el cambio registrado en Git.
- Guarda un respaldo de PostgreSQL y de la configuración del VPS en almacenamiento con el acceso aprobado por Flight7. Practica la restauración en pruebas antes del piloto.
- Comprueba que una visita anónima a una guía recibe HTTP 401, que el formulario abre por su URL directa, que una cuenta lectora abre la guía y sus imágenes, y que sólo una cuenta administradora puede editar y publicar. Si una publicación se detiene, consulta el estado del panel y las ejecuciones del commit en GitHub.
