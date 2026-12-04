#!/usr/bin/env node
import { createHmac } from "node:crypto";

function parseArgs(argv) {
  const args = {
    webUrl: "",
    eventType: "settings.updated",
    slug: "",
    bypassToken: process.env.VERCEL_PROTECTION_BYPASS ?? "",
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--web-url" && argv[i + 1]) {
      args.webUrl = argv[i + 1];
      i += 1;
    } else if (arg === "--event" && argv[i + 1]) {
      args.eventType = argv[i + 1];
      i += 1;
    } else if (arg === "--slug" && argv[i + 1]) {
      args.slug = argv[i + 1];
      i += 1;
    } else if (arg === "--bypass-token" && argv[i + 1]) {
      args.bypassToken = argv[i + 1];
      i += 1;
    }
  }
  return args;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const secret = process.env.REVALIDATE_SECRET ?? "";
  if (!args.webUrl) {
    console.error(
      "Usage: REVALIDATE_SECRET=... trigger-revalidate.mjs --web-url <url> [--event settings.updated] [--slug <slug>]",
    );
    process.exit(1);
  }
  if (!secret) {
    console.error("REVALIDATE_SECRET environment variable is required.");
    process.exit(1);
  }

  const payload = args.slug
    ? { eventType: args.eventType, slug: args.slug }
    : { eventType: args.eventType };
  const rawBody = JSON.stringify(payload);
  const timestamp = String(Math.floor(Date.now() / 1000));
  const signature = createHmac("sha256", secret).update(`${timestamp}.${rawBody}`).digest("hex");

  const target = new URL(
    "/api/internal/revalidate",
    args.webUrl.endsWith("/") ? args.webUrl : `${args.webUrl}/`,
  ).href;

  const headers = {
    "content-type": "application/json",
    "x-psyduck-timestamp": timestamp,
    "x-psyduck-signature": signature,
  };
  if (args.bypassToken) {
    headers["x-vercel-protection-bypass"] = args.bypassToken;
  }

  const res = await fetch(target, {
    method: "POST",
    headers,
    body: rawBody,
  });

  const text = await res.text();
  if (!res.ok) {
    console.error(`Revalidation failed (${res.status}): ${text}`);
    process.exit(1);
  }

  console.info(
    JSON.stringify({ ok: true, target, status: res.status, response: JSON.parse(text) }),
  );
}

main().catch((error) => {
  console.error(
    "Revalidation request error:",
    error instanceof Error ? error.message : String(error),
  );
  process.exit(1);
});
