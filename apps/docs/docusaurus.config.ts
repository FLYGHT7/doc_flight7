import type {Config} from '@docusaurus/types';
import type {Options, ThemeConfig} from '@docusaurus/preset-classic';
import { remarkVideo } from '@flight7/content/docusaurus';

const config: Config = {
  title: 'Flight7',
  tagline: 'Documentación de proyectos QGIS',
  url: process.env.DOCS_SITE_URL ?? 'http://localhost:3000',
  baseUrl: '/',
  favicon: 'img/flyght7-logo.png',
  trailingSlash: true,
  noIndex: true,
  plugins: ['./src/plugins/project-catalog.ts', './src/plugins/dev-admin-proxy.ts'],
  onBrokenLinks: 'throw',
  onBrokenAnchors: 'throw',
  onDuplicateRoutes: 'throw',
  i18n: {
    defaultLocale: 'es',
    locales: ['es'],
  },
  markdown: {
    format: 'detect',
    hooks: {
      onBrokenMarkdownLinks: 'throw',
      onBrokenMarkdownImages: 'throw',
    },
  },
  presets: [
    [
      'classic',
      {
        docs: {
          path: 'docs/proyectos',
          routeBasePath: 'proyectos',
          include: ['**/*.md'],
          sidebarPath: './sidebars.ts',
          remarkPlugins: [remarkVideo],
        },
        blog: false,
        sitemap: false,
        theme: {
          customCss: './src/css/custom.css',
        },
      } satisfies Options,
    ],
  ],
  themeConfig: {
    navbar: {
      title: 'Flight7',
      logo: {alt: 'Logo de FLYGHT7', src: 'img/flyght7-logo.png'},
      items: [
        {to: '/', label: 'Catálogo', position: 'left', activeBaseRegex: '^/$'},
        {
          type: 'docSidebar',
          sidebarId: 'projects',
          label: 'Proyectos',
          position: 'left',
        },
      ],
    },
  } satisfies ThemeConfig,
};

export default config;
