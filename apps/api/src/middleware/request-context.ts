import { randomUUID } from "node:crypto";
import type { MiddlewareHandler } from "hono";
import { routePath } from "hono/route";
import type { AppBindings } from "../context.js";

export type RequestLogEntry = {
  timestamp: string;
  level: "info" | "warn" | "error";
  requestId: string;
  method: string;
  route: string;
  status: number;
  durationMs: number;
  serviceVersion: string;
  securityEvent?: string;
};

export type RequestLogSink = (entry: RequestLogEntry) => void;

const SAFE_REQUEST_ID = /^[A-Za-z0-9._-]{8,64}$/;

export function defaultLogSink(entry: RequestLogEntry): void {
  const line = JSON.stringify(entry);
  if (entry.level === "error") {
    console.error(line);
  } else if (entry.level === "warn") {
    console.warn(line);
  } else {
    console.info(line);
  }
}

export function createRequestContextMiddleware(options: {
  serviceVersion: string;
  logSink?: RequestLogSink;
}): MiddlewareHandler<AppBindings> {
  const sink = options.logSink ?? defaultLogSink;

  return async (c, next) => {
    const startedAt = performance.now();
    const incomingId = c.req.header("x-request-id")?.trim();
    const requestId = incomingId && SAFE_REQUEST_ID.test(incomingId) ? incomingId : randomUUID();

    c.set("requestId", requestId);
    c.header("X-Request-Id", requestId);
    c.header("X-Service-Version", options.serviceVersion);
    c.header("X-Content-Type-Options", "nosniff");
    c.header("Referrer-Policy", "strict-origin-when-cross-origin");
    c.header("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
    c.header("X-Frame-Options", "DENY");

    await next();

    c.header("X-Request-Id", requestId);
    c.header("X-Service-Version", options.serviceVersion);
    if (!c.res.headers.has("Cache-Control")) {
      c.header("Cache-Control", "no-store");
    }

    const durationMs = Math.round((performance.now() - startedAt) * 100) / 100;
    const status = c.res.status;
    const matchedRoute = routePath(c) || "unmatched";
    const securityEvent = c.get("securityEvent");

    const level: RequestLogEntry["level"] =
      status >= 500 ? "error" : status >= 400 ? "warn" : "info";

    sink({
      timestamp: new Date().toISOString(),
      level,
      requestId,
      method: c.req.method,
      route: matchedRoute,
      status,
      durationMs,
      serviceVersion: options.serviceVersion,
      ...(securityEvent ? { securityEvent } : {}),
    });
  };
}
