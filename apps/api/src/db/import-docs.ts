import { parseDocument } from "@flight7/content";
import { createHash } from "node:crypto";
import { readFile, readdir } from "node:fs/promises";
import { docsPath, saveRevision, sourceRoot } from "../modules/documents/editorial.ts";
import type { DocumentRow, Project } from "../modules/documents/editorial.ts";
import { createPool, inTransaction } from "./pool.ts";

const connection = process.env.DATABASE_URL;
if (!connection) throw new Error("DATABASE_URL es obligatorio para importar las guías.");

const directory = new URL(`${docsPath}/`, sourceRoot);
const pool = createPool(connection);
const validSlug = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
try {
  const projects = await readdir(directory, { withFileTypes: true });
  for (const projectFolder of projects) {
    if (!projectFolder.isDirectory() || !validSlug.test(projectFolder.name)) continue;
    const slug = projectFolder.name;
    const source = new URL(`${slug}/`, directory);
    const files = (await readdir(source, { withFileTypes: true }))
      .filter((entry) => entry.isFile() && entry.name.endsWith(".md") && validSlug.test(entry.name.slice(0, -3)));
    if (!files.some((entry) => entry.name === "index.md")) continue;
    const readme = parseDocument(await readFile(new URL("index.md", source), "utf8"));
    const title = typeof readme.frontMatter.title === "string" ? readme.frontMatter.title : slug;
    const summary = typeof readme.frontMatter.description === "string" ? readme.frontMatter.description : "";
    const docs = await Promise.all(files.map(async (file) => {
      const bytes = await readFile(new URL(file.name, source));
      const hash = createHash("sha1").update(`blob ${bytes.length}\0`).update(bytes).digest("hex");
      return { name: file.name, hash, ...parseDocument(bytes.toString("utf8")) };
    }));
    await inTransaction(pool, async (db) => {
      const found = await db.query<Project>(
        `INSERT INTO projects (slug, title, description) VALUES ($1, $2, $3)
         ON CONFLICT (slug) DO NOTHING RETURNING *`,
        [slug, title, summary],
      );
      const project = found.rows[0] ?? (await db.query<Project>("SELECT * FROM projects WHERE slug = $1", [slug])).rows[0];
      for (const doc of docs) {
        const name = doc.name.slice(0, -3);
        const description = doc.frontMatter.description;
        const position = doc.frontMatter.sidebar_position;
        const docTitle = doc.frontMatter.title;
        const result = await db.query<DocumentRow>(
          `INSERT INTO documents
            (project_id, slug, path, base_blob_sha, published_revision, title, description, sidebar_position, markdown, front_matter)
           VALUES ($1, $2, $3, $4, 1, $5, $6, $7, $8, $9)
           ON CONFLICT (project_id, slug) DO NOTHING RETURNING *`,
          [
            project.id, name, `${docsPath}/${slug}/${doc.name}`, doc.hash,
            typeof docTitle === "string" ? docTitle : name,
            typeof description === "string" ? description : "",
            typeof position === "number" && Number.isInteger(position) && position >= 0 && position <= 9999 ? position : 1,
            doc.markdown, doc.frontMatter,
          ],
        );
        if (result.rows[0]) await saveRevision(db, result.rows[0]);
      }
    });
  }
  console.log("Guías iniciales importadas.");
} finally {
  await pool.end();
}
