# Portal de documentación de proyectos QGIS de Flight7

## Objetivo principal

Una persona encargada de la documentación puede entrar al portal de Flight7, crear un proyecto o editar sus guías y publicar una página con títulos, listas, tablas, capturas y videos usando controles en español. El equipo consulta la versión publicada en Docusaurus y Flight7 conserva cada guía como un archivo `.md` versionado.

## Experiencia de la primera versión

- **Lectura.** Entrar al catálogo, elegir un proyecto QGIS y navegar por sus guías. Cada proyecto tiene una portada y puede incluir requisitos, procedimiento y problemas frecuentes.
- **Edición.** Elegir **Nuevo proyecto**, **Nueva guía** o **Editar guía**. El formulario controla título, resumen y orden. La barra de herramientas ofrece subtítulos, formato, enlaces, listas, tablas, imágenes y video. La persona puede pegar texto, arrastrar capturas y editar celdas con el teclado.
- **Publicación.** El panel guarda automáticamente, muestra **Guardando…**, **Borrador guardado** o un error con opción de reintento, y permite abrir una vista previa privada. **Publicar** inicia la validación y muestra el avance. **Ver página publicada** aparece cuando la revisión está disponible en el portal.
- **Video.** La primera versión incrusta un video al pegar un enlace de un proveedor aprobado con acceso para la audiencia del portal. Flight7 puede decidir en el piloto si necesita cargar MP4 directamente y quién alojaría esos archivos.

## Arquitectura propuesta

| Componente | Responsabilidad |
| --- | --- |
| Docusaurus | Generar el sitio estático a partir de `.md`, con navegación por proyecto. La lectura usa la versión desplegada. |
| Panel en `/admin/` | Aplicación React y TypeScript compilada con Vite. MDXEditor proporciona la edición visual y el panel consume la API desde el navegador. |
| API en `/api/` | Servidor Node.js, Express y TypeScript. Autentica y autoriza las solicitudes, y gestiona proyectos, borradores, capturas y publicaciones. |
| Identidad | Inicio de sesión local por correo y contraseña. Se crea la primera cuenta administradora mediante `ADMIN_EMAIL` y `ADMIN_PASSWORD` del entorno. La persona administradora crea cuentas individuales y decide cuándo activarlas. Los roles de administración y lectura se comprueban en servidor. |
| PostgreSQL | Guardar borradores, revisiones de autosave, solicitudes de publicación y eventos de auditoría. El contenido del borrador se guarda en Markdown. |
| Almacenamiento privado | Recibir las capturas de borradores. Las imágenes optimizadas que se publican se versionan junto a la guía. El proveedor de video gestiona la reproducción y sus permisos. |
| Git y entrega continua | Conservar el Markdown publicado y sus imágenes en Git. El repositorio comienza localmente. Para habilitar la publicación automatizada al VPS se configura un remoto privado de GitHub, una GitHub App y GitHub Actions. |

El portal ofrece un mismo dominio con rutas separadas para lectura y administración. La propuesta parte de **lectura interna por defecto** hasta que Flight7 confirme la audiencia. El acceso de lectura cubre HTML, paquetes JavaScript, imágenes, índices de búsqueda si se incorporan, vistas previas desplegadas y accesos directos al origen. La vista previa de borrador exige permiso de edición.

### Producción en el VPS Ubuntu

- El VPS Ubuntu de Flight7 es el destino de producción. El proxy del VPS termina HTTPS, sirve Docusaurus en `/` y el panel compilado en `/admin/`, y reenvía `/api/` a Express. Se propone Nginx si el VPS necesita un proxy para este dominio. [Despliegue de Docusaurus](https://docusaurus.io/docs/deployment) · [Archivos estáticos y proxy en Nginx](https://nginx.org/en/docs/beginners_guide.html)
- Express escucha en la interfaz local y se propone gestionarlo con systemd usando una cuenta de servicio. El proceso de publicación tendrá su propia unidad cuando se implemente. En modo interno, el acceso de lectura se comprueba antes de servir los archivos estáticos.
- La automatización construye un artefacto de Docusaurus identificado por el commit y lo transfiere al VPS. Activa la nueva versión tras comprobar sus archivos, verifica la URL HTTPS de la guía y registra el resultado. La versión anterior queda disponible para restauración. Una publicación editorial actualiza el sitio de lectura y sus imágenes. El panel y la API tienen su propio despliegue de código.

```mermaid
flowchart LR
    admin["Persona administradora"] --> panel["Panel en /admin"]
    panel --> api["API en Node.js y Express"]
    api --> borradores["Borradores en PostgreSQL"]
    api --> imagenes["Capturas privadas"]
    borradores --> publicador
    imagenes --> publicador
    publicador --> git["Markdown e imágenes en Git"]
    git --> compilacion["Compilación de Docusaurus"]
    compilacion --> portal["Portal de lectura"]
    lector["Equipo Flight7"] --> portal
```

### Estructura prevista del repositorio

```text
doc_flight7/
├── apps/
│   ├── docs/               # Docusaurus y guías Markdown
│   ├── admin/              # Panel React + Vite
│   └── api/                # Node.js + Express, migraciones y publicación
├── packages/
│   └── content/            # Contrato Markdown compartido
├── .github/
│   └── workflows/
├── plans/
└── README.md
```

El [plan de estructura de archivos](02-estructura-de-archivos.md) detalla los módulos, sus dependencias, los puntos de entrada y el orden de implementación de la fase 1.

Las carpetas de proyecto organizan la navegación. Cada guía recibe un identificador y una ruta estable, por ejemplo `/proyectos/inventario-vial/actualizar-capas`. Cambiar el título mantiene sus enlaces. Al crear un proyecto, el panel genera la portada y su categoría en la primera publicación. Su plantilla puede pedir la versión de QGIS, complementos, insumos y pasos de trabajo. Los proyectos QGIS, capas y otros archivos pesados se referencian mediante enlaces a ubicaciones autorizadas por Flight7. [Navegación autogenerada](https://docusaurus.io/docs/sidebar/autogenerated) · [Metadatos para documentos](https://docusaurus.io/docs/api/plugins/@docusaurus/plugin-content-docs#markdown-front-matter) · [Manual de QGIS](https://docs.qgis.org/3.44/en/docs/user_manual/introduction/browser.html)

### Contrato de contenido

La interfaz edita el cuerpo Markdown y gestiona por separado el encabezado YAML con campos como `title`, `description`, `slug` y `sidebar_position`. Al abrir una guía existente, el servidor conserva los campos ajenos al formulario y valida que el cuerpo pertenezca al conjunto de bloques que el editor puede recuperar sin pérdida. Si encuentra un bloque incompatible, muestra el motivo y mantiene la fuente original.

El formato administrado admite párrafos, encabezados, énfasis, listas, enlaces, tablas GFM, imágenes y una directiva de video con proveedor, identificador y título validados. La directiva se convierte en un reproductor mediante código del equipo de desarrollo. Antes de guardar o publicar, el servidor analiza el árbol sintáctico y acepta únicamente los nodos y valores previstos. El HTML libre, JSX y protocolos de enlace inseguros quedan fuera de ese contrato. [Markdown de Docusaurus](https://docusaurus.io/docs/markdown-features#mdx-vs-commonmark) · [Directivas de MDXEditor](https://mdxeditor.dev/editor/docs/custom-directive-editors) · [Plugins de Docusaurus](https://docusaurus.io/docs/markdown-features/plugins)

### Ciclo de publicación y recuperación

1. **Guardar.** El panel conserva el Markdown del borrador, su número de revisión y el identificador Git de la última versión conocida del documento. El servidor usa el número de revisión para detectar cambios desde otra pestaña y permitir recargar o recuperar el texto de la sesión.
2. **Preparar.** Publicar congela la revisión elegida y crea una solicitud con identificador único. Un proceso separado del servidor HTTP, dentro del mismo paquete de la API, consume las solicitudes pendientes en PostgreSQL y puede retomarlas tras un reinicio. El publicador serializa las promociones del sitio y verifica si el documento cambió en Git desde que se abrió el borrador. Si cambió, mantiene el borrador e indica que se debe reconciliar el contenido.
3. **Validar.** El backend escribe el Markdown, los metadatos y las imágenes referenciadas en un único commit de una rama asociada a la solicitud. Abre un pull request y espera la compilación y las comprobaciones de enlaces y rutas. El proceso integra esa revisión automáticamente al pasar los controles, según las reglas de Flight7. Las credenciales de despliegue viven en el entorno de producción.
4. **Desplegar.** La automatización compila la revisión integrada, promueve el artefacto como unidad y verifica la URL y los recursos de la guía. El estado **Publicado** requiere una promoción confirmada de esa revisión. La solicitud registra el commit y el despliegue. Cambios guardados después de pulsar **Publicar** siguen como borrador.
5. **Recuperar.** Si falla la compilación, se conserva el borrador. Si falla la verificación tras una promoción, se restaura el artefacto anterior. Al reintentar tras un corte, el trabajo busca primero su rama, pull request y despliegue para continuar desde el último estado confirmado. Una reversión editorial recupera la última versión útil mediante un nuevo commit auditable.

## Fase 0 · Decisiones y prueba de viabilidad

Esta fase comprueba que el equipo pueda editar una guía representativa y que el portal pueda protegerla de extremo a extremo.

- **Trabajo.** Configurar el acceso local por correo, iniciar Git y confirmar audiencia y proveedor de video. Para producción, verificar la versión de Ubuntu, el dominio y DNS, el proxy existente y el acceso de despliegue al VPS. Pedir una guía piloto apta para pruebas con una tabla, una captura y un video. Probar `markdown.format: 'detect'` y la edición visual en cliente.
- **Referencias.** Usar la configuración Markdown y los ejemplos de integración en React, tablas y directivas. [Docusaurus](https://docusaurus.io/docs/markdown-features#mdx-vs-commonmark) · [Integración del editor](https://mdxeditor.dev/editor/docs/getting-started#basic-usage) · [Tablas](https://mdxeditor.dev/editor/docs/tables) · [Directivas](https://mdxeditor.dev/editor/docs/custom-directive-editors)
- **Cierre.** Aprobar las decisiones de acceso e infraestructura. Abrir, editar, guardar, reabrir y compilar la guía de prueba conservando su jerarquía, enlaces, tabla, pie o texto alternativo de la captura y referencia de video. Verificar la reproducción desde una cuenta lectora de prueba.

## Fase 1 · Estructura de archivos y base del portal

Esta fase organiza las tres aplicaciones y entrega una biblioteca navegable para que el equipo valide cómo encontrará sus guías.

- **Trabajo.** Ejecutar el [plan de estructura de archivos](02-estructura-de-archivos.md) para iniciar el monorepo TypeScript con npm workspaces y un lockfile, el panel React con Vite, la API Express y Docusaurus. Configurar la navegación autogenerada, rutas estables y una guía de ejemplo en español con datos de prueba.
- **Referencias.** Seguir el ejemplo `{ type: 'autogenerated', dirName: '.' }`. Configurar `onBrokenLinks`, `markdown.hooks.onBrokenMarkdownLinks` y rutas duplicadas según la versión fijada. Las imágenes versionadas se enlazan de forma relativa al documento. [Navegación](https://docusaurus.io/docs/sidebar/autogenerated) · [Configuración](https://docusaurus.io/docs/api/docusaurus-config) · [Imágenes y enlaces a archivos](https://docusaurus.io/docs/markdown-features/assets)
- **Cierre.** Compilar las tres aplicaciones desde una instalación limpia. Abrir el portal y una guía por navegación y URL directa. Confirmar que el panel y la API funcionan desde sus rutas y que una referencia local rota o un enlace interno roto bloquea la entrega.

## Fase 2 · Acceso al portal y administración

Esta fase permite que la persona responsable entre al panel y gestione el acceso del equipo.

- **Trabajo.** Crear una cuenta administradora inicial a partir del entorno y guardar las contraseñas con hash y sal. Proteger las sesiones y comprobar el rol en cada operación. Añadir alta, activación y baja de cuentas desde el panel. Configurar la protección del sitio estático según la audiencia acordada. Proteger las escrituras frente a solicitudes de otros orígenes.
- **Referencias.** Montar el módulo de identidad y aplicar middleware de sesión y autorización a los routers protegidos. [Middleware de Express](https://expressjs.com/en/guide/using-middleware/) · [Seguridad en producción](https://expressjs.com/en/advanced/best-practice-security.html)
- **Cierre.** El administrador inicial entra, crea una cuenta lectora y la activa. Esa cuenta puede visitar el catálogo y recibe denegación en edición y publicación. Al desactivarla se revoca su sesión. Una sesión anónima carece de acceso a recursos internos aunque conozca sus URLs.

## Fase 3 · Editor visual y borradores

Esta fase permite crear y editar guías con controles de escritura familiares y recuperar el trabajo al volver al portal.

- **Trabajo.** Implementar el listado de proyectos, creación de proyecto y guía, y edición de guías existentes. Añadir barra de herramientas en español, metadatos, autosave persistente y vista previa privada. Usar el mismo contrato de contenido para validar el borrador y preparar la salida de Docusaurus. Avisar si una modificación local todavía está pendiente de guardarse.
- **Referencias.** Cargar MDXEditor y sus plugins en cliente. Usar `onChange` para capturar el texto y el método `setMarkdown()` cuando se cambia de documento. Activar plugins de encabezados, listas, enlaces y tablas. [Integración y API básica](https://mdxeditor.dev/editor/docs/getting-started#basic-usage) · [Tablas](https://mdxeditor.dev/editor/docs/tables)
- **Cierre.** Crear un proyecto y una guía desde el formulario, aplicar formato y editar una tabla con teclado. Recargar y verificar texto y metadatos. Simular red interrumpida y edición en dos pestañas, comprobando que un borrador reciente queda recuperable.

## Fase 4 · Capturas y videos

Esta fase permite ilustrar un procedimiento de QGIS con capturas visibles y un video reproducible.

- **Trabajo.** Integrar carga de imágenes por selección, pegado y arrastre. Requerir texto alternativo y validar formato real, tamaño y dimensiones. Guardar imágenes de borrador con un ID estable y servirlas tras comprobar la sesión; el publicador las convierte en referencias relativas a los archivos versionados. Mantener el formato de imagen Markdown y limitar controles que generen HTML. Para video, ofrecer un diálogo con enlace y título que genere la directiva validada, con reproductor y enlace alternativo. Acordar disponibilidad de subtítulos con la persona responsable del contenido.
- **Referencias.** Conectar `imagePlugin({ imageUploadHandler })` con la carga autenticada. Usar `directivesPlugin` y el ejemplo de inserción de directivas desde la barra. Configurar el plugin de Docusaurus mediante `remarkPlugins`. [Imágenes en MDXEditor](https://mdxeditor.dev/editor/docs/images) · [Botón de directiva](https://mdxeditor.dev/editor/docs/custom-directive-editors#adding-custom-directive-buttons-to-the-toolbar) · [Plugins de Docusaurus](https://docusaurus.io/docs/markdown-features/plugins)
- **Cierre.** Una captura y un video sobreviven a la reapertura del borrador y aparecen en la vista previa y el sitio de prueba. Una sesión lectora carece de acceso a una captura inédita. Los archivos inválidos y los proveedores de video fuera de la lista tienen mensajes claros.

## Fase 5 · Publicación, historial y recuperación

Esta fase permite publicar desde el panel y comprobar qué versión está viendo el equipo.

- **Trabajo.** Implementar el flujo de publicación con una GitHub App instalada en el repositorio de documentación. Validar rutas y archivos en el backend. Crear el commit de la solicitud con `expectedHeadOid` y usar el pull request para ejecutar los controles. Registrar usuario, revisión de borrador, commit, despliegue y resultado. Exponer estados y reintentos en el panel y verificar la disponibilidad de un artefacto anterior para recuperación.
- **Referencias.** Usar token de instalación desde servidor, `POST /repos/{owner}/{repo}/git/refs`, `createCommitOnBranch` y `POST /repos/{owner}/{repo}/pulls`. Si el alojamiento informa el despliegue a GitHub, consultar el estado asociado a la revisión integrada. [Token de instalación](https://docs.github.com/en/apps/creating-github-apps/authenticating-with-a-github-app/generating-an-installation-access-token-for-a-github-app) · [Crear rama](https://docs.github.com/en/rest/git/refs#create-a-reference) · [Commit por lote](https://docs.github.com/en/graphql/reference/commits#createcommitonbranch) · [Crear pull request](https://docs.github.com/en/rest/pulls/pulls#create-a-pull-request) · [Estados de despliegue](https://docs.github.com/en/rest/deployments/statuses#list-deployment-statuses)
- **Cierre.** Publicar y actualizar la guía piloto desde el panel. Forzar una compilación fallida, un intento repetido y una interrupción de despliegue. Verificar en un entorno de prueba que reproduce el reparto de rutas del VPS que cada solicitud se recupera sin duplicados, que el lector recibe un sitio completo y que se puede restaurar una publicación anterior.

## Fase 6 · Piloto con Flight7

Esta fase comprueba con la persona encargada que el portal sirve para su trabajo cotidiano.

- **Trabajo.** Pedir a la persona administradora que documente un procedimiento QGIS real sin asistencia técnica. Verificar lectura con una segunda cuenta. Revisar accesibilidad básica, respaldo de borradores y medios inéditos, recuperación del sitio y pasos de alta y baja de cuentas. Entregar una guía breve de uso y un procedimiento de soporte.
- **Referencias.** Reutilizar los controles de las fases anteriores y los procedimientos de despliegue y recuperación del VPS.
- **Cierre.** La persona crea y edita una página con subtítulos, listas, una tabla, una imagen y un video, guarda su avance, previsualiza y publica. La segunda cuenta encuentra la guía por el catálogo y abre su enlace directo. El equipo verifica el Markdown en Git, ensaya una restauración en pruebas y aprueba el lanzamiento.

### Alcance posterior al piloto

Carga directa de MP4 y transcodificación, edición simultánea en tiempo real, mapas interactivos y permisos por proyecto se evaluarán con los casos de uso que surjan en Flight7.
