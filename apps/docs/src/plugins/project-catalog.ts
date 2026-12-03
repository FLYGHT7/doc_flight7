import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { LoadContext, Plugin } from '@docusaurus/types';
import { parseDocument } from '@flight7/content';

export type CatalogItem = { title: string; description: string; url: string };

export default function projectCatalog(context: LoadContext): Plugin<CatalogItem[]> {
  const contentDirectory = join(context.siteDir, 'docs', 'proyectos');
  return {
    name: 'flight7-project-catalog',
    getPathsToWatch() {
      return [join(contentDirectory, '*', 'index.md')];
    },
    async loadContent() {
      const directories = await readdir(contentDirectory, { withFileTypes: true });
      const items: CatalogItem[] = [];
      for (const directory of directories) {
        if (!directory.isDirectory()) continue;
        const source = await readFile(join(contentDirectory, directory.name, 'index.md'), 'utf8').catch((error: NodeJS.ErrnoException) => {
          if (error.code === 'ENOENT') return null;
          throw error;
        });
        if (source === null) continue;
        const { frontMatter } = parseDocument(source);
        if (typeof frontMatter.title !== 'string') continue;
        const slug = typeof frontMatter.slug === 'string' ? frontMatter.slug.replace(/^\/+|\/+$/g, '') : directory.name;
        items.push({
          title: frontMatter.title,
          description: typeof frontMatter.description === 'string' ? frontMatter.description : '',
          url: `/proyectos/${slug}/`,
        });
      }
      return items.sort((first, second) => first.title.localeCompare(second.title, 'en'));
    },
    async contentLoaded({ content, actions }) {
      actions.setGlobalData({ projects: content ?? [] });
    },
  };
}
