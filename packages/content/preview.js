import { parseMarkdown } from "./markdown-policy.js";
import { embedVideoUrl, validateVideo, watchVideoUrl } from "./video.js";

const escape = (value) => String(value).replace(/[&<>"']/g, (character) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
})[character]);

export function renderPreview(markdown, options = {}) {
  function render(node) {
    const children = () => (node.children ?? []).map(render).join("");
    const wrap = (tag) => `<${tag}>${children()}</${tag}>`;
    const optionalTitle = () => node.title ? ` title="${escape(node.title)}"` : "";
    switch (node.type) {
      case "root": return children();
      case "text": return escape(node.value);
      case "paragraph": return wrap("p");
      case "heading": return wrap(`h${node.depth}`);
      case "strong": return wrap("strong");
      case "emphasis": return wrap("em");
      case "delete": return wrap("del");
      case "blockquote": return wrap("blockquote");
      case "break": return "<br>";
      case "thematicBreak": return "<hr>";
      case "inlineCode": return `<code>${escape(node.value)}</code>`;
      case "code": return `<pre><code>${escape(node.value)}</code></pre>`;
      case "list": {
        if (!node.ordered) return wrap("ul");
        const start = node.start && node.start !== 1 ? ` start="${node.start}"` : "";
        return `<ol${start}>${children()}</ol>`;
      }
      case "listItem": {
        const checkbox = node.checked == null ? "" : `<input type="checkbox" disabled${node.checked ? " checked" : ""}> `;
        return `<li>${checkbox}${children()}</li>`;
      }
      case "link": {
        const url = options.documentUrl ? new URL(node.url, new URL(options.documentUrl, "https://flight7.invalid")) : null;
        const target = url?.hostname === "flight7.invalid" ? `${url.pathname}${url.search}${url.hash}` : node.url;
        return `<a href="${escape(target)}" target="_blank" rel="noopener noreferrer"${optionalTitle()}>${children()}</a>`;
      }
      case "image": {
        const path = options.resolveImage ? options.resolveImage(node.url) : node.url;
        return `<img src="${escape(path)}" alt="${escape(node.alt)}" loading="lazy"${optionalTitle()}>`;
      }
      case "table": {
        const [head, ...rest] = node.children;
        function row(entry, tag) {
          return `<tr>${entry.children.map((cell, column) => {
            const alignment = node.align?.[column];
            const align = ["left", "right", "center"].includes(alignment) ? ` align="${alignment}"` : "";
            return `<${tag}${align}>${render(cell)}</${tag}>`;
          }).join("")}</tr>`;
        }
        return `<table><thead>${row(head, "th")}</thead><tbody>${rest.map((item) => row(item, "td")).join("")}</tbody></table>`;
      }
      case "tableCell": return children();
      case "leafDirective": {
        const video = validateVideo(node.attributes);
        return `<figure><iframe src="${embedVideoUrl(video)}" title="${escape(video.title)}" loading="lazy" referrerpolicy="strict-origin-when-cross-origin" allow="fullscreen; encrypted-media; picture-in-picture" allowfullscreen></iframe><figcaption><a href="${watchVideoUrl(video)}" target="_blank" rel="noopener noreferrer">${escape(video.title)}</a></figcaption></figure>`;
      }
    }
  }
  return render(parseMarkdown(markdown));
}
