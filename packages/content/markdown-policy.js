import { unified } from "unified";
import remarkParse from "remark-parse";
import remarkGfm from "remark-gfm";
import remarkDirective from "remark-directive";
import { toMarkdown } from "mdast-util-to-markdown";
import { ContentError, validateVideo } from "./video.js";

const parser = unified().use(remarkParse).use(remarkGfm).use(remarkDirective).freeze();
const allowed = new Set([
  "root", "paragraph", "heading", "text", "strong", "emphasis", "delete", "break", "thematicBreak",
  "list", "listItem", "blockquote", "code", "inlineCode", "link", "image", "table", "tableRow", "tableCell", "leafDirective",
]);
const mediaPattern = /^\/api\/media\/([a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})$/i;
const rasterPattern = /\.(?:webp|jpe?g|png|gif|avif)$/i;

export function visit(node, callback) {
  callback(node);
  for (const child of node.children ?? []) visit(child, callback);
}

function checkedLink(link) {
  if (link.length === 0 || /^[\s\u0000-\u001f]|[\\\u0000-\u001f\u007f]/.test(link) || link.startsWith("//")) return false;
  if (!/^[a-z][a-z0-9+.-]*:/i.test(link)) return true;
  try {
    const url = new URL(link);
    return ["https:", "http:", "mailto:"].includes(url.protocol) && !url.username && !url.password;
  } catch {
    return false;
  }
}

function checkedImage(src) {
  return mediaPattern.test(src) || (
    rasterPattern.test(src) && /^(?:\.\/)?[A-Za-z0-9_/-][A-Za-z0-9_./-]*$/.test(src) &&
    !src.startsWith("/") && !src.split("/").includes("..")
  );
}

export function parseMarkdown(markdown) {
  if (typeof markdown !== "string" || Buffer.byteLength(markdown) > 256 * 1024) {
    throw new ContentError("La guía supera el límite de 256 KiB de Markdown.");
  }
  const tree = parser.parse(markdown);
  visit(tree, (node) => {
    const line = node.position?.start.line;
    const fail = (message) => {
      throw new ContentError(line ? `${message} Línea ${line}.` : message);
    };
    if (!allowed.has(node.type)) fail(`Bloque de Markdown no admitido (${node.type}).`);
    if (node.type === "link" && !checkedLink(node.url)) fail("Enlace con un formato o protocolo no permitido.");
    if (node.type === "image" && (!checkedImage(node.url) || !node.alt?.trim())) {
      fail("La imagen requiere texto alternativo y un archivo local o cargado en el editor.");
    }
    if (node.type === "leafDirective") {
      if (node.name !== "video" || node.children.length) fail("El bloque de video no es válido.");
      validateVideo(node.attributes);
    }
  });
  return tree;
}

export function validateMarkdown(markdown) {
  parseMarkdown(markdown);
}

export function draftMediaIds(markdown) {
  const ids = new Set();
  visit(parseMarkdown(markdown), (node) => {
    if (node.type !== "image") return;
    const match = mediaPattern.exec(node.url);
    if (match) ids.add(match[1].toLowerCase());
  });
  return [...ids];
}

export function rewriteDraftImages(markdown, paths) {
  const edits = [];
  visit(parseMarkdown(markdown), (node) => {
    if (node.type !== "image") return;
    const match = mediaPattern.exec(node.url);
    if (!match) return;
    const path = paths.get(match[1].toLowerCase());
    if (!path || !checkedImage(path) || mediaPattern.test(path)) {
      throw new ContentError("Falta un destino para publicar una imagen del borrador.");
    }
    const { start, end } = node.position;
    const replacement = toMarkdown({ ...node, url: path }).trimEnd();
    edits.push({ start: start.offset, end: end.offset, replacement });
  });
  for (const edit of edits.reverse()) {
    markdown = markdown.slice(0, edit.start) + edit.replacement + markdown.slice(edit.end);
  }
  validateMarkdown(markdown);
  return markdown;
}
