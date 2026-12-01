export { ContentError } from "./video.js";
export function parseDocument(source: string): { frontMatter: Record<string, unknown>; markdown: string };
export function serializeDocument(frontMatter: Record<string, unknown>, markdown: string): string;
export function validateMarkdown(markdown: string): void;
export function draftMediaIds(markdown: string): string[];
export function rewriteDraftImages(markdown: string, paths: ReadonlyMap<string, string>): string;
export function renderPreview(markdown: string, options?: {
  documentUrl?: string;
  resolveImage?: (path: string) => string;
}): string;
