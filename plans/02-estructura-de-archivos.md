# Estructura de archivos y arranque del monorepo

## Objetivo principal

Dejar una base que el equipo de Flight7 pueda instalar y levantar desde el repositorio para abrir el portal Docusaurus y comprobar que el panel administrativo se comunica con la API. La estructura define dónde se implementará cada función de la [arquitectura general](01-portal-documentacion-qgis.md).

## Árbol previsto

```text
doc_flight7/
├── package.json                    # npm workspaces y comandos de las tres apps
├── package-lock.json
├── tsconfig.base.json              # Reglas comunes de TypeScript
├── .gitignore
├── apps/
│   ├── docs/
│   │   ├── package.json
│   │   ├── tsconfig.json
│   │   ├── docusaurus.config.ts
│   │   ├── sidebars.ts
│   │   ├── docs/
│   │   │   └── proyectos/
│   │   │       └── inventario-vial/
│   │   │           ├── _category_.json
│   │   │           ├── index.md
│   │   │           ├── actualizar-capas.md
│   │   │           └── media/       # Capturas publicadas de este proyecto
│   │   ├── src/
│   │   │   ├── pages/index.tsx      # Catálogo
│   │   │   └── plugins/video.ts    # Renderizado de la directiva de video
│   │   └── static/                 # Recursos compartidos del portal
│   ├── admin/
│   │   ├── package.json
│   │   ├── tsconfig.json
│   │   ├── index.html
│   │   ├── vite.config.ts
│   │   └── src/
│   │       ├── main.tsx            # Punto de entrada de React
│   │       ├── app/router.tsx
│   │       ├── lib/api-client.ts   # Peticiones HTTP a /api
│   │       └── features/
│   │           ├── auth/
│   │           ├── projects/
│   │           ├── editor/
│   │           └── publishing/
│   └── api/
│       ├── package.json
│       ├── tsconfig.json
│       ├── .env.example
│       ├── migrations/
│       └── src/
│           ├── app.ts             # Construye Express y monta routers
│           ├── server.ts          # Configuración y escucha HTTP
│           ├── worker.ts          # Entrada del proceso de publicación
│           ├── config/env.ts
│           ├── db/pool.ts
│           ├── http/middleware/
│           └── modules/
│               ├── auth/
│               ├── projects/
│               ├── documents/
│               ├── media/
│               └── publishing/
├── packages/
│   └── content/
│       ├── package.json
│       ├── tsconfig.json
│       └── src/
│           ├── front-matter.ts
│           ├── markdown-policy.ts
│           └── video-directive.ts
├── .github/
│   └── workflows/
│       └── ci.yml
├── plans/
└── README.md
```

El árbol describe la estructura objetivo. La primera entrega crea los puntos de entrada, la configuración común y una guía de prueba. Los módulos de negocio, las migraciones, el proceso de publicación y el paquete compartido se incorporan con su primera función en las fases del plan general.

## Responsabilidad y dependencias

| Área | Qué contiene |
| --- | --- |
| `apps/docs` | Docusaurus, navegación, Markdown publicado y renderizado. El sitio de lectura se puede compilar sin levantar Express. |
| `apps/admin` | Pantallas y estado de la interfaz. Cada función agrupa sus componentes y peticiones. `api-client.ts` centraliza el transporte y los errores comunes. |
| `apps/api` | Sesiones, permisos, validación en servidor, persistencia y servicios de publicación. Cada módulo agrupa sus rutas, operaciones y acceso a datos cuando lo necesita. Por ejemplo, `documents.routes.ts` valida la solicitud y llama a `documents.service.ts`, que guarda mediante `documents.repository.ts`. |
| `packages/content` | Contrato compartido de Markdown, metadatos y video. Se exportan funciones compatibles con el entorno de sus consumidores. El acceso a PostgreSQL, secretos y credenciales de proveedores pertenece a la API. |

El panel se comunica con Express por HTTP. Las aplicaciones importan las funciones compartidas mediante el nombre del paquete y sus exportaciones públicas. En Express, `app.ts` permite crear la aplicación para pruebas sin abrir un puerto fijo. `server.ts` inicia el servidor y `worker.ts` ejecuta las publicaciones pendientes con la misma base de código.

| Ruta de producción | Componente que responde |
| --- | --- |
| `/` y `/proyectos/…` | El proxy del VPS Ubuntu sirve el sitio compilado por Docusaurus. |
| `/admin/` y rutas hijas | El proxy sirve la aplicación React compilada con Vite y devuelve el HTML del panel al abrir directamente una ruta de navegación válida. |
| `/api/…` | El proxy reenvía la solicitud a Express en la interfaz local. Los errores y las rutas desconocidas devuelven JSON con su código HTTP. |

Vite sirve y compila el panel con base `/admin/`. En desarrollo, Docusaurus reenvía `/admin/` y `/api/` a Vite, y Vite reenvía `/api/` a Express. En producción, el proxy del VPS conserva las mismas rutas bajo un dominio. Las variables `VITE_*` se incorporan al cliente, así que el panel sólo usa configuración pública. [Ruta base](https://vite.dev/guide/build#public-base-path) · [Proxy de desarrollo](https://vite.dev/config/server-options#server-proxy) · [Variables de entorno](https://vite.dev/guide/env-and-mode#env-variables)

## Fase 0 · Verificar herramientas y puntos de montaje

Esta fase confirma que las aplicaciones se puedan instalar juntas y que cada una pueda tomar su ruta sin interferir con las demás.

- Elegir una versión LTS de Node.js compatible con las versiones fijadas de Vite, Express y Docusaurus. Usar la misma versión en desarrollo y CI.
- Usar `workspaces` del `package.json` raíz, Vite con plantilla React TypeScript y `express.Router()` para los módulos de la API. [npm workspaces](https://docs.npmjs.com/cli/v11/using-npm/workspaces/) · [Plantillas de Vite](https://vite.dev/guide/#scaffolding-your-first-vite-project) · [Rutas de Express](https://expressjs.com/en/5x/guide/routing/)
- **Cierre.** Quedan registrados la versión de Node, los comandos de arranque y el reparto de rutas de producción.

## Fase 1 · Crear el monorepo y sus puntos de entrada

Esta fase deja las tres aplicaciones ejecutables con una instalación reproducible.

- Crear el manifiesto privado raíz con los tres workspaces y un único `package-lock.json`. Cada aplicación declara sus dependencias y su configuración de TypeScript. Definir comandos de desarrollo, compilación y comprobación de tipos desde la raíz.
- Crear `apps/docs` con una portada y una guía de ejemplo, `apps/admin` con su entrada React y `apps/api` con `app.ts`, `server.ts` y `GET /api/health`. Conectar el panel a esa ruta para verificar el recorrido HTTP. [npm workspaces](https://docs.npmjs.com/cli/v11/using-npm/workspaces/) · [Rutas de Express](https://expressjs.com/en/5x/guide/routing/) · [Navegación de Docusaurus](https://docusaurus.io/docs/sidebar/autogenerated)
- **Cierre.** `npm ci` instala el repositorio desde la raíz. Docusaurus muestra la guía, Vite abre el panel y el panel recibe JSON de Express a través del proxy de desarrollo.

## Fase 2 · Comprobar la estructura compilada

Esta fase comprueba que una guía, el panel y la API funcionen bajo las rutas que Flight7 usará.

- Configurar CI para instalar desde el lockfile, comprobar tipos y compilar las tres aplicaciones. Servir los artefactos compilados en un entorno de prueba con el reparto de rutas indicado arriba. [Compilación de Vite](https://vite.dev/guide/build) · [Despliegue de Docusaurus](https://docusaurus.io/docs/deployment)
- **Cierre.** Abrir directamente la guía de ejemplo y una ruta interna del panel. Confirmar que los recursos de Vite cargan bajo `/admin/`, que `/api/health` responde con JSON y que una ruta de API inexistente conserva su 404 JSON. Los siguientes módulos se incorporan según las fases de acceso, edición, medios y publicación del plan general.
