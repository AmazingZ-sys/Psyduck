export interface SeoImageInput {
  url: string;
  alt?: string | null;
  width?: number | null;
  height?: number | null;
}

export interface PageMetadataOptions {
  title: string;
  description: string;
  indexable: boolean;
  follow?: boolean;
  siteName?: string;
  path?: string;
  siteUrl?: string | null;
  ogImage?: SeoImageInput | null;
  ogType?: "website" | "article" | "profile";
  publishedTime?: string;
  modifiedTime?: string;
  authors?: string[];
}

export interface BreadcrumbInput {
  name: string;
  path: string;
}

export function normalizeSiteUrl(raw?: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim().replace(/\/+$/, "");
  if (!trimmed) return null;
  const match = /^(https?):\/\/([^/?#@\s]+)(?:\/.*)?$/i.exec(trimmed);
  if (!match) return null;
  const protocol = match[1].toLowerCase();
  const host = match[2];
  if (!host || host.includes("@")) return null;
  return `${protocol}://${host}`;
}

export function toAbsoluteUrl(pathOrUrl: string, siteUrl?: string | null): string | undefined {
  if (!pathOrUrl) return undefined;
  if (pathOrUrl.startsWith("https://") || pathOrUrl.startsWith("http://")) {
    return pathOrUrl;
  }
  const base = normalizeSiteUrl(siteUrl);
  if (!base) return undefined;
  const normalizedPath = pathOrUrl.startsWith("/") ? pathOrUrl : `/${pathOrUrl}`;
  return `${base}${normalizedPath}`;
}

export function buildCanonicalPath(basePath: string, params?: { page?: number | null }): string {
  const cleanBase = basePath === "/" ? "/" : basePath.replace(/\/+$/, "");
  if (params?.page && params.page > 1) {
    return `${cleanBase}?page=${params.page}`;
  }
  return cleanBase;
}

export function createPageMetadata({
  title,
  description,
  indexable,
  follow = true,
  siteName,
  path,
  siteUrl,
  ogImage,
  ogType = "website",
  publishedTime,
  modifiedTime,
  authors,
}: PageMetadataOptions) {
  const canonical = path ? toAbsoluteUrl(path, siteUrl) : undefined;
  const imageAbsoluteUrl = ogImage?.url ? toAbsoluteUrl(ogImage.url, siteUrl) : undefined;
  const ogImages = imageAbsoluteUrl
    ? [
        {
          url: imageAbsoluteUrl,
          alt: ogImage?.alt || title,
          ...(ogImage?.width ? { width: ogImage.width } : {}),
          ...(ogImage?.height ? { height: ogImage.height } : {}),
        },
      ]
    : undefined;

  return {
    title,
    description,
    ...(canonical ? { alternates: { canonical } } : {}),
    robots: {
      index: indexable,
      follow,
    },
    openGraph: {
      title,
      description,
      type: ogType,
      locale: "zh_CN",
      ...(siteName ? { siteName } : {}),
      ...(canonical ? { url: canonical } : {}),
      ...(ogImages ? { images: ogImages } : {}),
      ...(ogType === "article" && publishedTime ? { publishedTime } : {}),
      ...(ogType === "article" && modifiedTime ? { modifiedTime } : {}),
      ...(ogType === "article" && authors?.length ? { authors } : {}),
    },
    twitter: {
      card: ogImages ? ("summary_large_image" as const) : ("summary" as const),
      title,
      description,
      ...(ogImages ? { images: [ogImages[0].url] } : {}),
    },
  };
}

export function serializeJsonLd(data: Record<string, unknown>): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

function resolveEntityBase(siteUrl?: string | null): string {
  return normalizeSiteUrl(siteUrl) ?? "https://localhost";
}

export function buildWebsiteAndPersonJsonLd(input: {
  siteUrl?: string | null;
  siteName: string;
  siteDescription: string;
  personName: string;
  jobTitle?: string | null;
  sameAs?: string[];
  portraitUrl?: string | null;
}) {
  const base = resolveEntityBase(input.siteUrl);
  const websiteId = `${base}/#website`;
  const personId = `${base}/#person`;
  const sameAs = (input.sameAs ?? []).filter((url) => url.startsWith("https://"));
  const portraitAbs = input.portraitUrl ? toAbsoluteUrl(input.portraitUrl, base) : undefined;

  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebSite",
        "@id": websiteId,
        name: input.siteName,
        description: input.siteDescription,
        url: base,
        publisher: { "@id": personId },
      },
      {
        "@type": "Person",
        "@id": personId,
        name: input.personName,
        url: base,
        ...(input.jobTitle ? { jobTitle: input.jobTitle } : {}),
        ...(portraitAbs ? { image: portraitAbs } : {}),
        ...(sameAs.length > 0 ? { sameAs } : {}),
      },
    ],
  };
}

export function buildProfilePageJsonLd(input: {
  siteUrl?: string | null;
  pagePath: string;
  pageName: string;
  personName: string;
  jobTitle?: string | null;
  description?: string | null;
  sameAs?: string[];
  portraitUrl?: string | null;
}) {
  const base = resolveEntityBase(input.siteUrl);
  const personId = `${base}/#person`;
  const url = `${base}${input.pagePath}`;
  const sameAs = (input.sameAs ?? []).filter((link) => link.startsWith("https://"));
  const portraitAbs = input.portraitUrl ? toAbsoluteUrl(input.portraitUrl, base) : undefined;

  return {
    "@context": "https://schema.org",
    "@type": "ProfilePage",
    name: input.pageName,
    url,
    ...(input.description ? { description: input.description } : {}),
    mainEntity: {
      "@type": "Person",
      "@id": personId,
      name: input.personName,
      url: base,
      ...(input.jobTitle ? { jobTitle: input.jobTitle } : {}),
      ...(portraitAbs ? { image: portraitAbs } : {}),
      ...(sameAs.length > 0 ? { sameAs } : {}),
    },
  };
}

export function buildProjectCreativeWorkJsonLd(input: {
  siteUrl?: string | null;
  slug: string;
  name: string;
  description: string;
  authorName: string;
  datePublished: string;
  dateModified: string;
  imageUrl?: string | null;
  keywords?: string[];
}) {
  const base = resolveEntityBase(input.siteUrl);
  const url = `${base}/projects/${input.slug}`;
  const imageAbs = input.imageUrl ? toAbsoluteUrl(input.imageUrl, base) : undefined;

  return {
    "@context": "https://schema.org",
    "@type": "CreativeWork",
    name: input.name,
    description: input.description,
    url,
    datePublished: input.datePublished,
    dateModified: input.dateModified,
    author: {
      "@type": "Person",
      "@id": `${base}/#person`,
      name: input.authorName,
    },
    ...(imageAbs ? { image: imageAbs } : {}),
    ...(input.keywords?.length ? { keywords: input.keywords.join(", ") } : {}),
  };
}

export function buildArticleJsonLd(input: {
  siteUrl?: string | null;
  slug: string;
  headline: string;
  description: string;
  authorName: string;
  datePublished: string;
  dateModified: string;
  imageUrl?: string | null;
  keywords?: string[];
}) {
  const base = resolveEntityBase(input.siteUrl);
  const url = `${base}/blog/${input.slug}`;
  const imageAbs = input.imageUrl ? toAbsoluteUrl(input.imageUrl, base) : undefined;

  return {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: input.headline,
    description: input.description,
    url,
    mainEntityOfPage: {
      "@type": "WebPage",
      "@id": url,
    },
    datePublished: input.datePublished,
    dateModified: input.dateModified,
    author: {
      "@type": "Person",
      "@id": `${base}/#person`,
      name: input.authorName,
    },
    ...(imageAbs ? { image: imageAbs } : {}),
    ...(input.keywords?.length ? { keywords: input.keywords.join(", ") } : {}),
  };
}

export function buildBreadcrumbJsonLd(
  siteUrl: string | null | undefined,
  items: BreadcrumbInput[],
) {
  const base = resolveEntityBase(siteUrl);
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      item: item.path === "/" ? base : `${base}${item.path}`,
    })),
  };
}
