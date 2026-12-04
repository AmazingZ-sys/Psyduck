import type { MetadataRoute } from "next";
import {
  getPublicSettingsData,
  getPublicSitemapEntries,
  getTrustedSiteUrl,
  isSiteEffectivelyIndexable,
} from "@/lib/server/public-api";

export const revalidate = 300;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const settings = await getPublicSettingsData().catch(() => null);
  const siteUrl = getTrustedSiteUrl();

  // Per docs/SEO-GEO.md: keep sitemap empty unless production & published siteIndexable is enabled.
  if (!siteUrl || !isSiteEffectivelyIndexable(settings)) {
    return [];
  }

  const now = new Date();
  const staticRoutes: MetadataRoute.Sitemap = [
    { url: `${siteUrl}/`, lastModified: now, changeFrequency: "weekly", priority: 1 },
    { url: `${siteUrl}/about`, lastModified: now, changeFrequency: "monthly", priority: 0.8 },
    { url: `${siteUrl}/projects`, lastModified: now, changeFrequency: "weekly", priority: 0.9 },
    { url: `${siteUrl}/blog`, lastModified: now, changeFrequency: "weekly", priority: 0.9 },
    { url: `${siteUrl}/resume`, lastModified: now, changeFrequency: "monthly", priority: 0.8 },
    { url: `${siteUrl}/contact`, lastModified: now, changeFrequency: "monthly", priority: 0.6 },
  ];

  const dynamicItems = await getPublicSitemapEntries().catch(() => []);
  const contentRoutes: MetadataRoute.Sitemap = dynamicItems.map((item) => ({
    url:
      item.kind === "project" ? `${siteUrl}/projects/${item.slug}` : `${siteUrl}/blog/${item.slug}`,
    lastModified: new Date(item.lastModified),
    changeFrequency: "weekly",
    priority: item.kind === "project" ? 0.85 : 0.8,
  }));

  return [...staticRoutes, ...contentRoutes];
}
