export type VideoSource = { provider: "youtube" | "vimeo"; id: string };
export type Video = VideoSource & { title: string };
export class ContentError extends Error {}
export function parseVideoUrl(input: string): VideoSource;
export function validateVideo(attributes: unknown): Video;
export function embedVideoUrl(video: VideoSource): string;
export function watchVideoUrl(video: VideoSource): string;
