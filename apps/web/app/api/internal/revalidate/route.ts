import { createHmac, timingSafeEqual } from "node:crypto";
import { revalidatePath, revalidateTag } from "next/cache";
import { NextResponse } from "next/server";
import { slugSchema } from "@psyduck/contracts";
import { z } from "zod";

const revalidatePayloadSchema = z.strictObject({
  eventType: z.enum([
    "profile.updated",
    "settings.updated",
    "experience.updated",
    "skill.updated",
    "project.published",
    "project.archived",
    "post.published",
    "post.archived",
    "taxonomy.updated",
  ]),
  slug: slugSchema.optional(),
});

function verifySignature(rawBody: string, timestamp: string, signature: string, secret: string) {
  const tsNum = Number.parseInt(timestamp, 10);
  if (!Number.isFinite(tsNum)) return false;
  const skewMs = Math.abs(Date.now() - tsNum * 1000);
  if (skewMs > 5 * 60 * 1000) return false;

  const expected = createHmac("sha256", secret).update(`${timestamp}.${rawBody}`).digest("hex");
  const expectedBuf = Buffer.from(expected, "utf8");
  const providedBuf = Buffer.from(signature.trim(), "utf8");
  if (expectedBuf.length !== providedBuf.length) return false;
  return timingSafeEqual(expectedBuf, providedBuf);
}

export async function POST(request: Request) {
  const secret = process.env.REVALIDATE_SECRET;
  if (!secret) {
    return NextResponse.json(
      { error: { code: "NOT_CONFIGURED", message: "Revalidation secret is not configured." } },
      { status: 503 },
    );
  }

  const timestamp = request.headers.get("x-psyduck-timestamp") ?? "";
  const signature = request.headers.get("x-psyduck-signature") ?? "";
  const rawBody = await request.text();

  if (!verifySignature(rawBody, timestamp, signature, secret)) {
    return NextResponse.json(
      { error: { code: "UNAUTHORIZED", message: "Invalid revalidation signature." } },
      { status: 401 },
    );
  }

  let parsedBody: unknown;
  try {
    parsedBody = JSON.parse(rawBody);
  } catch {
    return NextResponse.json(
      { error: { code: "BAD_REQUEST", message: "Invalid JSON payload." } },
      { status: 400 },
    );
  }

  const parsed = revalidatePayloadSchema.safeParse(parsedBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: { code: "VALIDATION_ERROR", message: "Unsupported revalidation event." } },
      { status: 422 },
    );
  }

  const { eventType, slug } = parsed.data;
  const tags = new Set<string>();
  const paths = new Set<string>();

  switch (eventType) {
    case "profile.updated":
      tags.add("profile");
      paths.add("/");
      paths.add("/about");
      paths.add("/resume");
      paths.add("/contact");
      paths.add("/blog");
      break;
    case "experience.updated":
      tags.add("experiences");
      paths.add("/");
      paths.add("/about");
      paths.add("/resume");
      break;
    case "skill.updated":
      tags.add("skills");
      paths.add("/");
      paths.add("/about");
      paths.add("/resume");
      break;
    case "project.published":
    case "project.archived":
      tags.add("projects");
      tags.add("sitemap");
      paths.add("/");
      paths.add("/projects");
      paths.add("/about");
      paths.add("/resume");
      paths.add("/sitemap.xml");
      if (slug) {
        tags.add(`project:${slug}`);
        paths.add(`/projects/${slug}`);
      }
      break;
    case "post.published":
    case "post.archived":
      tags.add("posts");
      tags.add("sitemap");
      paths.add("/");
      paths.add("/blog");
      paths.add("/sitemap.xml");
      if (slug) {
        tags.add(`post:${slug}`);
        paths.add(`/blog/${slug}`);
      }
      break;
    case "taxonomy.updated":
      tags.add("taxonomy");
      tags.add("projects");
      tags.add("posts");
      paths.add("/projects");
      paths.add("/blog");
      break;
    case "settings.updated":
      tags.add("settings");
      tags.add("sitemap");
      paths.add("/");
      paths.add("/about");
      paths.add("/projects");
      paths.add("/blog");
      paths.add("/resume");
      paths.add("/contact");
      paths.add("/sitemap.xml");
      paths.add("/robots.txt");
      break;
  }

  for (const tag of tags) {
    revalidateTag(tag, { expire: 0 });
  }
  for (const path of paths) {
    revalidatePath(path);
  }

  return NextResponse.json(
    { data: { revalidated: true, tags: [...tags], paths: [...paths] } },
    { status: 200 },
  );
}
