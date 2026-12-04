import type { MetadataRoute } from "next";
import {
  getPublicSettingsData,
  getTrustedSiteUrl,
  isSiteEffectivelyIndexable,
} from "@/lib/server/public-api";

export const revalidate = 300;

export default async function robots(): Promise<MetadataRoute.Robots> {
  const settings = await getPublicSettingsData().catch(() => null);
  const siteUrl = getTrustedSiteUrl();
  const indexable = Boolean(siteUrl && isSiteEffectivelyIndexable(settings));

  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/admin", "/admin/", "/api/v1/admin/", "/api/internal/"],
      },
      {
        userAgent: "GPTBot",
        disallow: "/",
      },
      {
        userAgent: "Google-Extended",
        disallow: "/",
      },
    ],
    ...(indexable && siteUrl ? { sitemap: `${siteUrl}/sitemap.xml` } : {}),
  };
}
