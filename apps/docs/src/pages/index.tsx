import Link from '@docusaurus/Link';
import { usePluginData } from '@docusaurus/useGlobalData';
import Layout from '@theme/Layout';
import type { CatalogItem } from '../plugins/project-catalog';

export default function Catalog() {
  const { projects } = usePluginData('flight7-project-catalog') as { projects: CatalogItem[] };

  return (
    <Layout
      title="Documentación de proyectos QGIS"
      description="Catálogo de guías y procedimientos de QGIS de Flight7"
    >
      <main className="catalog">
        <header className="catalog__intro">
          <div className="catalog__container catalog__intro-content">
            <h1>Guías de proyectos QGIS</h1>
            <p>Documentación de las herramientas aeronáuticas de código abierto de Flight7. Consulta guías de cartografía, superficies de obstáculos y diseño de procedimientos.</p>
          </div>
        </header>
        <section className="catalog__container catalog__projects" aria-labelledby="catalog-projects">
          <h2 id="catalog-projects">Proyectos</h2>
          {projects.length === 0 ? (
            <p className="catalog__project-summary">Todavía no hay guías en el catálogo.</p>
          ) : (
            <ul className="catalog__list">
              {projects.map((project) => (
                <li className="catalog__project" key={project.url}>
                  <Link className="catalog__project-link" to={project.url}>
                    <div>
                      <h3 className="catalog__project-name">{project.title}</h3>
                      {project.description && <p className="catalog__project-summary">{project.description}</p>}
                    </div>
                    <span className="catalog__project-arrow" aria-hidden="true" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </main>
    </Layout>
  );
}
