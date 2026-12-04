import { OpenAPIHono } from "@hono/zod-openapi";
import { registerAuthRoutes } from "./auth/better-auth.js";
import type { AppBindings } from "./context.js";
import { Errors, openapiValidationHook, sendErrorResponse } from "./lib/errors.js";
import { createRequestContextMiddleware } from "./middleware/request-context.js";
import { createAdminRoutes } from "./routes/admin.js";
import { createPublicRoutes } from "./routes/public.js";
import type { ApiRuntimeHandle } from "./runtime-handle.js";
import { unwrapRuntime } from "./runtime.js";

export function buildApp(handle: ApiRuntimeHandle) {
  const runtime = unwrapRuntime(handle);

  const app = new OpenAPIHono<AppBindings>({ defaultHook: openapiValidationHook });

  app.use(
    "*",
    createRequestContextMiddleware({
      serviceVersion: runtime.serviceVersion,
      logSink: runtime.logSink,
    }),
  );

  app.onError((err, c) => sendErrorResponse(c, err));
  app.notFound((c) => sendErrorResponse(c, Errors.notFound()));

  if (runtime.auth && runtime.rateLimiter) {
    registerAuthRoutes(app, {
      auth: runtime.auth,
      appOrigin: runtime.appOrigin,
      rateLimiter: runtime.rateLimiter,
    });
  } else {
    app.all("/api/auth/*", () => {
      throw Errors.serviceUnavailable("Authentication service requires PostgreSQL");
    });
  }

  const publicRoutes = createPublicRoutes(handle);
  const adminRoutes = createAdminRoutes(handle);

  return app
    .get("/healthz", (c) => c.json({ status: "ok" }, 200))
    .get("/readyz", async (c) => {
      if (!runtime.checkDatabase) {
        return c.json({ status: "ready", database: "disabled" }, 200);
      }

      try {
        await runtime.checkDatabase();
        return c.json({ status: "ready", database: "connected" }, 200);
      } catch {
        return c.json({ status: "unavailable", database: "unreachable" }, 503);
      }
    })
    .get("/api/v1/public/openapi.json", (c) => {
      const doc = publicRoutes.getOpenAPI31Document({
        openapi: "3.1.0",
        info: { title: "Psyduck Public API", version: runtime.serviceVersion },
      });
      return c.json(doc as unknown as Record<string, unknown>, 200);
    })
    .route("/", publicRoutes)
    .route("/", adminRoutes);
}
