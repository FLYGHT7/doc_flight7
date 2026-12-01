export function readServerConfig(env: NodeJS.ProcessEnv) {
  const host = env.HOST || "127.0.0.1";
  const port = Number(env.PORT ?? "3001");

  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("PORT debe ser un entero entre 1 y 65535.");
  }

  return { host, port };
}

export interface PortalConfig {
  databaseUrl: string;
  siteOrigin: string;
  developmentOrigins?: readonly string[];
  secureCookies: boolean;
  imageConvertBin: string;
}

export function readPortalConfig(env: NodeJS.ProcessEnv): PortalConfig | undefined {
  const operational = env.NODE_ENV === "production";
  if (!operational && !env.DATABASE_URL) return undefined;

  function required(name: string): string {
    const value = env[name]?.trim();
    if (!value) throw new Error(`${name} es obligatorio para habilitar el portal.`);
    return value;
  }

  const site = new URL(env.SITE_ORIGIN || (operational ? required("SITE_ORIGIN") : "http://127.0.0.1:5173"));
  const isLocalHttp = site.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(site.hostname);
  if (site.username || site.password || site.pathname !== "/" || site.search || site.hash ||
      (site.protocol !== "https:" && (operational || !isLocalHttp))) {
    throw new Error("SITE_ORIGIN debe ser el origen HTTPS del portal, sin ruta.");
  }

  return {
    databaseUrl: required("DATABASE_URL"),
    siteOrigin: site.origin,
    developmentOrigins: !operational && isLocalHttp
      ? ["http://127.0.0.1:3000", "http://localhost:3000", "http://127.0.0.1:5173", "http://localhost:5173"]
      : undefined,
    secureCookies: site.protocol === "https:",
    imageConvertBin: env.IMAGE_CONVERT_BIN || "convert",
  };
}
