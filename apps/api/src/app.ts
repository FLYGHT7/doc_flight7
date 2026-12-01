import express, { Router } from "express";
import type { Pool } from "pg";
import type { PortalConfig } from "./config/env.ts";
import { HttpError, sendError } from "./http/errors.ts";
import { createAuthentication, protectWrites, requireAdministrator } from "./modules/auth/routes.ts";
import { createUsersRouter } from "./modules/auth/users.ts";
import { createDocumentsRouter } from "./modules/documents/routes.ts";
import { createMediaRouter } from "./modules/media/routes.ts";
import { createProjectsRouter } from "./modules/projects/routes.ts";
import { createPublishingRouter } from "./modules/publishing/routes.ts";

export function createApp(portal?: { config: PortalConfig; pool: Pool }) {
  const app = express();
  const api = Router();

  app.disable("x-powered-by");

  api.get("/health", (_request, response) => {
    response.set("Cache-Control", "no-store").json({ status: "ok" });
  });

  if (portal) {
    const { config, pool } = portal;
    app.set("trust proxy", "loopback");
    const { router, loadSession } = createAuthentication(pool, config);
    api.use(protectWrites(config.siteOrigin, config.developmentOrigins), loadSession, express.json({ limit: "550kb" }));
    api.use("/auth", router);
    const administration = Router();
    administration.use((_request, response, next) => {
      response.set("Cache-Control", "no-store");
      next();
    });
    administration.use("/projects", requireAdministrator, createProjectsRouter(pool));
    administration.use("/users", requireAdministrator, createUsersRouter(pool));
    administration.use("/documents", requireAdministrator, createDocumentsRouter(pool));
    administration.use("/media", requireAdministrator, createMediaRouter(pool, config.imageConvertBin));
    administration.use("/publications", createPublishingRouter(pool, requireAdministrator));
    api.use(administration);
  } else {
    api.get("/auth/session", (_request, response) => {
      response.set("Cache-Control", "no-store").json({ user: null });
    });
    api.get("/auth/read", (_request, response) => {
      response.set("Cache-Control", "no-store").sendStatus(401);
    });
    api.use(["/auth", "/users", "/projects", "/documents", "/media", "/publications"], (_request, _response, next) => {
      next(new HttpError(503, "portal_not_configured", "Falta configurar la identidad y el almacenamiento del portal."));
    });
  }

  api.use((_request, response) => {
    response.status(404).json({ error: "not_found" });
  });

  app.use("/api", api);
  app.use(sendError);

  return app;
}
