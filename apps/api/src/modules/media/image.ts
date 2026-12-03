import { spawn } from "node:child_process";
import { HttpError } from "../../http/errors.ts";

const limits = [
  "-limit", "memory", "96MiB", "-limit", "map", "96MiB", "-limit", "disk", "0",
  "-limit", "thread", "1", "-limit", "width", "8000", "-limit", "height", "8000",
];
let active = 0;

function rasterType(input: Buffer): string | undefined {
  if (input.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return "png";
  if (input[0] === 0xff && input[1] === 0xd8 && input[2] === 0xff) return "jpeg";
  if (input.subarray(0, 4).toString("ascii") === "RIFF" &&
      input.subarray(8, 12).toString("ascii") === "WEBP") return "webp";
  return undefined;
}

function convert(bin: string, args: string[], input: Buffer, maxBytes: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const child = spawn(bin, [...limits, ...args], {
      signal: AbortSignal.timeout(12_000), stdio: ["pipe", "pipe", "ignore"],
      env: { PATH: process.env.PATH, LANG: "C" },
    });
    const chunks: Buffer[] = [];
    let total = 0;
    child.stdout.on("data", (chunk: Buffer) => {
      total += chunk.length;
      if (total > maxBytes) {
        child.kill("SIGKILL");
        reject(new HttpError(422, "image_too_large", "The processed screenshot exceeds the size limit."));
      } else {
        chunks.push(chunk);
      }
    });
    child.on("error", (error: NodeJS.ErrnoException) => {
      if (error.code === "ENOENT") reject(new HttpError(503, "image_service_unavailable", "The image service is unavailable."));
      else reject(new HttpError(422, "invalid_image", "Could not process the image."));
    });
    child.on("close", (code) => {
      if (code === 0 && total > 0 && total <= maxBytes) resolve(Buffer.concat(chunks, total));
      else reject(new HttpError(422, "invalid_image", "Use a readable image with dimensions of at most 8,000 pixels per side."));
    });
    // A corrupt input can close stdin before all bytes are written.
    child.stdin.on("error", () => {});
    child.stdin.end(input);
  });
}

export async function optimizeImage(bin: string, input: Buffer, mime: string): Promise<Buffer> {
  const type = rasterType(input);
  if (!type || mime !== `image/${type}`) {
    throw new HttpError(415, "unsupported_image", "The file must be a valid JPEG, PNG, or WebP image.");
  }
  if (active >= 2) throw new HttpError(429, "image_service_busy", "Screenshots are being processed. Try again in a moment.");
  active++;
  try {
    const source = `${type.toUpperCase()}:-[0]`;
    const info = await convert(bin, ["-ping", source, "-format", "%w %h", "info:-"], input, 64);
    const [width, height] = info.toString("ascii").split(" ").map(Number);
    if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1 ||
        width > 8000 || height > 8000 || width * height > 16_000_000) {
      throw new HttpError(422, "image_dimensions", "Use a screenshot of up to 16 megapixels.");
    }
    return await convert(
      bin, [source, "-auto-orient", "-strip", "-resize", "1800x1800>", "-quality", "84", "WEBP:-"],
      input, 4 * 1024 * 1024,
    );
  } finally {
    active--;
  }
}
