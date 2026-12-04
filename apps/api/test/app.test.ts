import { testClient } from "hono/testing";
import { describe, expect, it, vi } from "vitest";
import { apiErrorResponseSchema, serviceStatusSchema } from "@psyduck/contracts";
import { createApp } from "../src/app.js";
import type { RequestLogEntry } from "../src/middleware/request-context.js";

describe("service health, logging, errors, and public OpenAPI", () => {
  it("reports liveness without depending on PostgreSQL", async () => {
    const checkDatabase = vi.fn(async () => {
      throw new Error("Database unavailable");
    });
    const logs: RequestLogEntry[] = [];
    const client = testClient(createApp({ checkDatabase, logSink: (entry) => logs.push(entry) }));
    const response = await client.healthz.$get();

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("x-request-id")).toBeTruthy();
    expect(response.headers.get("x-service-version")).toBe("1.0.0");
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
    expect(await response.json()).toEqual({ status: "ok" });
    expect(checkDatabase).not.toHaveBeenCalled();
    expect(logs).toHaveLength(1);
    expect(logs[0]).toMatchObject({
      level: "info",
      method: "GET",
      route: "/healthz",
      status: 200,
    });
  });

  it("is ready when PostgreSQL is disabled in scaffold mode", async () => {
    const client = testClient(createApp({ logSink: () => {} }));
    const response = await client.readyz.$get();

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: "ready", database: "disabled" });
  });

  it("is ready when the configured PostgreSQL check succeeds", async () => {
    const checkDatabase = vi.fn().mockResolvedValue(undefined);
    const client = testClient(createApp({ checkDatabase, logSink: () => {} }));
    const response = await client.readyz.$get();

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: "ready", database: "connected" });
    expect(checkDatabase).toHaveBeenCalledOnce();
  });

  it("reports database unavailability without exposing connection details", async () => {
    const checkDatabase = vi.fn(async () => {
      throw new Error("postgresql://secret:pass@db/psyduck failed");
    });
    const client = testClient(createApp({ checkDatabase, logSink: () => {} }));
    const response = await client.readyz.$get();

    expect(response.status).toBe(503);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toEqual({ status: "unavailable", database: "unreachable" });
  });

  it("returns unified JSON error envelope on 404 with matching X-Request-Id", async () => {
    const app = createApp({ logSink: () => {} });
    const response = await app.request("/api/v1/public/does-not-exist", {
      headers: { "X-Request-Id": "req-test-123456" },
    });
    expect(response.status).toBe(404);
    expect(response.headers.get("x-request-id")).toBe("req-test-123456");
    const body = await response.json();
    expect(apiErrorResponseSchema.safeParse(body).success).toBe(true);
    expect(body).toMatchObject({
      error: {
        code: "NOT_FOUND",
        requestId: "req-test-123456",
      },
    });
  });

  it("serves public status and complete public-only OpenAPI 3.1 contract", async () => {
    const app = createApp({ logSink: () => {} });
    const client = testClient(app);
    const response = await client.api.v1.public.status.$get();
    const openApiResponse = await app.request("/api/v1/public/openapi.json");

    expect(response.status).toBe(200);
    expect(serviceStatusSchema.safeParse(await response.json()).success).toBe(true);
    expect(openApiResponse.status).toBe(200);

    const doc = (await openApiResponse.json()) as {
      openapi: string;
      paths: Record<string, Record<string, { operationId?: string }>>;
    };
    expect(doc.openapi).toBe("3.1.0");
    expect(doc.paths["/api/v1/public/status"]?.get?.operationId).toBe("getPublicServiceStatus");
    expect(doc.paths["/api/v1/public/profile"]?.get?.operationId).toBe("getPublicProfile");
    expect(doc.paths["/api/v1/public/projects/{slug}"]?.get?.operationId).toBe("getPublicProject");
    expect(doc.paths["/api/v1/public/posts/{slug}/related"]?.get?.operationId).toBe(
      "getPublicRelatedPosts",
    );
    expect(doc.paths["/api/v1/public/sitemap"]?.get?.operationId).toBe("getPublicSitemap");
    expect(doc.paths["/api/v1/public/contact-messages"]?.post?.operationId).toBe(
      "submitPublicContactMessage",
    );
    // Ensure zero admin paths leak into the public OpenAPI document
    const adminLeaks = Object.keys(doc.paths).filter((path) => path.includes("/admin"));
    expect(adminLeaks).toEqual([]);
  });
});
