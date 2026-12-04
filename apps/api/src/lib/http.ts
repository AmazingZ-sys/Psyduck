import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import type { Context } from "hono";
import { Errors } from "./errors.js";

export function formatEtag(version: number): string {
  return `"v${version}"`;
}

export function parseIfMatchVersion(header: string | undefined): number {
  if (!header || header.trim() === "") {
    throw Errors.preconditionRequired("If-Match header with current version ETag is required");
  }
  const trimmed = header.trim();
  const match = /^"v([1-9]\d*)"$/.exec(trimmed);
  if (!match) {
    throw Errors.versionConflict('If-Match must be a strong ETag in the format "v<version>"');
  }
  return Number.parseInt(match[1], 10);
}

export function assertTrustedOrigin(
  c: Context,
  allowedOrigin: string,
  options: { requireOriginHeader?: boolean } = {},
): void {
  const fetchSite = c.req.header("sec-fetch-site");
  if (
    fetchSite &&
    fetchSite !== "same-origin" &&
    fetchSite !== "same-site" &&
    fetchSite !== "none"
  ) {
    throw Errors.forbidden("Cross-site request rejected", "csrf.fetch_site_rejected");
  }

  const origin = c.req.header("origin");
  if (!origin) {
    if (options.requireOriginHeader) {
      throw Errors.forbidden("Missing Origin header", "csrf.origin_missing");
    }
    return;
  }

  if (origin !== allowedOrigin) {
    throw Errors.forbidden("Untrusted request Origin", "csrf.origin_mismatch");
  }
}

export function sha256Hex(value: string | Buffer | Uint8Array): string {
  return createHash("sha256").update(value).digest("hex");
}

export function hmacSha256Hex(secret: string, value: string): string {
  return createHmac("sha256", secret).update(value).digest("hex");
}

export function safeEqualString(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) {
    return false;
  }
  return timingSafeEqual(bufA, bufB);
}

export function encodeSitemapCursor(kind: "project" | "post", slug: string): string {
  return Buffer.from(JSON.stringify({ kind, slug }), "utf8").toString("base64url");
}

export function decodeSitemapCursor(
  cursor: string,
): { kind: "project" | "post"; slug: string } | null {
  try {
    const raw = Buffer.from(cursor, "base64url").toString("utf8");
    const parsed = JSON.parse(raw) as unknown;
    if (
      parsed &&
      typeof parsed === "object" &&
      "kind" in parsed &&
      (parsed.kind === "project" || parsed.kind === "post") &&
      "slug" in parsed &&
      typeof parsed.slug === "string" &&
      parsed.slug.length > 0 &&
      parsed.slug.length <= 80
    ) {
      return { kind: parsed.kind, slug: parsed.slug };
    }
    return null;
  } catch {
    return null;
  }
}

export function escapeLikePattern(input: string): string {
  return input.replace(/[\\%_]/g, "\\$&");
}
