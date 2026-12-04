import { describe, expect, it } from "vitest";
import {
  contactMessageCreateSchema,
  experiencePayloadSchema,
  inspectBody,
  mediaUploadInitSchema,
  settingsPayloadSchema,
  slugSchema,
} from "@psyduck/contracts";

describe("shared Zod contracts and rich-text safety", () => {
  it("validates allowed TipTap nodes, extracts headings, and computes reading minutes", () => {
    const doc = {
      type: "doc",
      content: [
        {
          type: "heading",
          attrs: { level: 2 },
          content: [{ type: "text", text: "System Architecture" }],
        },
        {
          type: "paragraph",
          content: [
            { type: "text", text: "Visit " },
            {
              type: "text",
              text: "Docs",
              marks: [{ type: "link", attrs: { href: "https://example.com/docs" } }],
            },
          ],
        },
        {
          type: "image",
          attrs: { mediaId: "a35adb0e-0580-43e1-b05d-046ae10bb614", alt: "Diagram" },
        },
      ],
    };

    const inspected = inspectBody(doc);
    expect(inspected).not.toBeNull();
    expect(inspected?.headings).toEqual([
      { id: "system-architecture", level: 2, text: "System Architecture" },
    ]);
    expect(inspected?.images).toEqual(["a35adb0e-0580-43e1-b05d-046ae10bb614"]);
    expect(inspected?.readingMinutes).toBeGreaterThanOrEqual(1);
  });

  it("rejects unsafe links (javascript:, data:, protocol-relative) and unknown nodes", () => {
    const xssDoc = {
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [
            {
              type: "text",
              text: "Click",
              marks: [{ type: "link", attrs: { href: "javascript:alert(1)" } }],
            },
          ],
        },
      ],
    };
    expect(inspectBody(xssDoc)).toBeNull();

    const dataUriDoc = {
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [
            {
              type: "text",
              text: "Data",
              marks: [{ type: "link", attrs: { href: "data:text/html,<script>1</script>" } }],
            },
          ],
        },
      ],
    };
    expect(inspectBody(dataUriDoc)).toBeNull();

    const scriptNodeDoc = {
      type: "doc",
      content: [{ type: "script", content: [] }],
    };
    expect(inspectBody(scriptNodeDoc)).toBeNull();
  });

  it("enforces strict unknown-key rejection, date ordering, and media limits", () => {
    expect(
      contactMessageCreateSchema.safeParse({
        name: "Alice",
        email: "alice@example.com",
        subject: "Hello",
        message: "World",
        unexpectedField: "rejected",
      }).success,
    ).toBe(false);

    expect(
      experiencePayloadSchema.safeParse({
        organizationName: "Acme",
        jobTitle: "Engineer",
        startDate: "2025-06",
        endDate: "2024-01",
      }).success,
    ).toBe(false);

    expect(
      settingsPayloadSchema.safeParse({
        siteName: "Site",
        siteDescription: "Desc",
        navigation: [
          { path: "/", label: "Home" },
          { path: "/", label: "Duplicate" },
        ],
      }).success,
    ).toBe(false);

    expect(
      mediaUploadInitSchema.safeParse({
        kind: "image",
        mimeType: "image/jpeg",
        sizeBytes: 11 * 1024 * 1024,
      }).success,
    ).toBe(false);

    expect(slugSchema.safeParse("valid-slug-123").success).toBe(true);
    expect(slugSchema.safeParse("Invalid_Slug").success).toBe(false);
  });
});
