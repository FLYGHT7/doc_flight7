import Link from '@docusaurus/Link';
import { usePluginData } from '@docusaurus/useGlobalData';
import Layout from '@theme/Layout';
import type { CatalogItem } from '../plugins/project-catalog';

export default function Catalog() {
  const { projects } = usePluginData('flight7-project-catalog') as { projects: CatalogItem[] };

  return (
    <Layout
      title="QGIS project documentation"
      description="Flight7 catalog of QGIS guides and procedures"
    >
      <main className="catalog">
        <header className="catalog__intro">
          <div className="catalog__container catalog__intro-content">
            <h1>QGIS project guides</h1>
            <p>Documentation for Flight7’s open-source aviation tools. Browse guides on charting, obstacle limitation surfaces, and procedure design.</p>
          </div>
        </header>
        <section className="catalog__container catalog__projects" aria-labelledby="catalog-projects">
          <h2 id="catalog-projects">Projects</h2>
          {projects.length === 0 ? (
            <p className="catalog__project-summary">There are no guides in the catalog yet.</p>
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
