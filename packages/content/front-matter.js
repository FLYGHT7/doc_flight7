import { dump, load, JSON_SCHEMA } from "js-yaml";
import { ContentError } from "./video.js";

export function parseDocument(source) {
  const normalized = source.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n");
  if (!normalized.startsWith("---\n")) return { frontMatter: {}, markdown: normalized };

  const closing = /^---[\t ]*$/m.exec(normalized.slice(4));
  if (!closing) {
    // An isolated Markdown thematic break can start a document.
    return { frontMatter: {}, markdown: normalized };
  }
  const start = 4 + closing.index;
  let frontMatter;
  try {
    frontMatter = load(normalized.slice(4, start), { schema: JSON_SCHEMA }) ?? {};
  } catch (error) {
    throw new ContentError("Could not read the document's YAML metadata.", { cause: error });
  }
  if (typeof frontMatter !== "object" || Array.isArray(frontMatter)) {
    throw new ContentError("YAML metadata must be an object.");
  }
  return { frontMatter, markdown: normalized.slice(start + closing[0].length).replace(/^\n{1,2}/, "") };
}

export function serializeDocument(frontMatter, markdown) {
  const body = markdown.endsWith("\n") ? markdown : `${markdown}\n`;
  return `---\n${dump(frontMatter, { schema: JSON_SCHEMA, noRefs: true, lineWidth: -1 })}---\n\n${body}`;
}
