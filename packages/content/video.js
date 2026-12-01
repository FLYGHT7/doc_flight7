export class ContentError extends Error {}

const ids = { youtube: /^[A-Za-z0-9_-]{11}$/, vimeo: /^[0-9]{1,12}$/ };

function videoId(provider, id) {
  if (!Object.hasOwn(ids, provider) || typeof id !== "string" || !ids[provider].test(id)) {
    throw new ContentError("El identificador o proveedor de video no es válido.");
  }
  return { provider, id };
}

export function parseVideoUrl(input) {
  let url;
  try {
    url = new URL(input);
  } catch {
    throw new ContentError("Pega un enlace HTTPS de YouTube o Vimeo.");
  }
  if (url.protocol !== "https:" || url.username || url.password || url.port) {
    throw new ContentError("Pega un enlace HTTPS de YouTube o Vimeo.");
  }
  const path = url.pathname.split("/").filter(Boolean);
  switch (url.hostname) {
    case "youtu.be":
      if (path.length === 1) return videoId("youtube", path[0]);
      break;
    case "youtube.com":
    case "www.youtube.com":
    case "m.youtube.com":
      if (url.pathname === "/watch") return videoId("youtube", url.searchParams.get("v"));
      if (path.length === 2 && ["shorts", "embed"].includes(path[0])) return videoId("youtube", path[1]);
      break;
    case "vimeo.com":
    case "www.vimeo.com":
      if (path.length === 1) return videoId("vimeo", path[0]);
      break;
    case "player.vimeo.com":
      if (path.length === 2 && path[0] === "video") return videoId("vimeo", path[1]);
      break;
  }
  throw new ContentError("Ese enlace de video no es compatible.");
}

export function validateVideo(attributes) {
  if (!attributes || Object.keys(attributes).some((key) => !["provider", "id", "title"].includes(key))) {
    throw new ContentError("El bloque de video contiene campos no admitidos.");
  }
  const video = videoId(attributes.provider, attributes.id);
  const title = typeof attributes.title === "string" ? attributes.title.trim() : "";
  if (!title || title.length > 160 || /[\u0000-\u001f\u007f]/.test(title)) {
    throw new ContentError("Escribe un título de video de hasta 160 caracteres.");
  }
  return { ...video, title };
}

export function embedVideoUrl({ provider, id }) {
  videoId(provider, id);
  return provider === "youtube" ? `https://www.youtube-nocookie.com/embed/${id}` : `https://player.vimeo.com/video/${id}`;
}

export function watchVideoUrl({ provider, id }) {
  videoId(provider, id);
  return provider === "youtube" ? `https://www.youtube.com/watch?v=${id}` : `https://vimeo.com/${id}`;
}
