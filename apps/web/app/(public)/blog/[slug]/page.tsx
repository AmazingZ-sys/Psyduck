import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Calendar, Clock, RefreshCw } from "lucide-react";
import { buildArticleJsonLd, buildBreadcrumbJsonLd, createPageMetadata } from "@psyduck/seo";
import {
  getPublicPostDetailData,
  getPublicProfileData,
  getPublicRelatedPostsData,
  getPublicSettingsData,
  getTrustedSiteUrl,
  isSiteEffectivelyIndexable,
} from "@/lib/server/public-api";
import { ArticleToc } from "@/features/public/components/ArticleToc";
import { JsonLdScript } from "@/features/public/components/JsonLdScript";
import { ReadingProgressBar } from "@/features/public/components/MotionPrimitives";
import { BreadcrumbNav, PostShowcaseCard } from "@/features/public/components/PublicPrimitives";
import { PublicTipTapRenderer } from "@/features/public/components/PublicTipTapRenderer";
import {
  DEFAULT_SITE_OG_IMAGE,
  formatIsoDate,
  getInitials,
  resolveSiteName,
} from "@/features/public/lib/format";

export const revalidate = 300;

interface BlogPostPageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: BlogPostPageProps): Promise<Metadata> {
  const { slug } = await params;
  const [post, settings, profile] = await Promise.all([
    getPublicPostDetailData(slug).catch(() => null),
    getPublicSettingsData().catch(() => null),
    getPublicProfileData().catch(() => null),
  ]);

  if (!post) {
    return createPageMetadata({
      title: "未找到文章 · 404",
      description: "该文章不存在或已归档。",
      indexable: false,
      follow: false,
    });
  }

  const siteName = resolveSiteName(settings, profile);
  const authorName = post.author?.displayName || profile?.displayName || siteName;
  const canIndex = isSiteEffectivelyIndexable(settings) && post.seo.indexPolicy === "index";

  return createPageMetadata({
    title: post.seo.metaTitle || `${post.title} · ${siteName}`,
    description: post.seo.metaDescription || post.summary || `${post.title} — 技术专栏文章`,
    siteName,
    path: `/blog/${post.slug}`,
    siteUrl: getTrustedSiteUrl(),
    indexable: canIndex,
    follow: true,
    ogType: "article",
    publishedTime: post.publishedAt,
    modifiedTime: post.updatedAt,
    authors: [authorName],
    ogImage: post.seo.ogImage ?? post.cover ?? settings?.defaultOgMedia ?? DEFAULT_SITE_OG_IMAGE,
  });
}

export default async function BlogPostDetailPage({ params }: BlogPostPageProps) {
  const { slug } = await params;
  const [post, relatedPosts, settings, profile] = await Promise.all([
    getPublicPostDetailData(slug),
    getPublicRelatedPostsData(slug, 3).catch(() => []),
    getPublicSettingsData().catch(() => null),
    getPublicProfileData().catch(() => null),
  ]);

  if (!post) {
    notFound();
  }

  const siteUrl = getTrustedSiteUrl();
  const authorName =
    post.author?.displayName || profile?.displayName || resolveSiteName(settings, profile);
  const authorHeadline = post.author?.headline || profile?.headline || "全栈软件工程师";
  const authorPortrait = post.author?.portrait ?? profile?.portrait ?? null;

  const articleJsonLd = buildArticleJsonLd({
    siteUrl,
    slug: post.slug,
    headline: post.title,
    description: post.summary || post.seo.metaDescription || post.title,
    authorName,
    datePublished: post.publishedAt,
    dateModified: post.updatedAt,
    imageUrl: post.seo.ogImage?.url ?? post.cover?.url ?? null,
    keywords: [...post.categories.map((c) => c.label), ...post.tags.map((t) => t.label)],
  });

  const breadcrumbJsonLd = buildBreadcrumbJsonLd(siteUrl, [
    { name: "首页", path: "/" },
    { name: "技术博客", path: "/blog" },
    { name: post.title, path: `/blog/${post.slug}` },
  ]);

  return (
    <>
      <ReadingProgressBar />
      <JsonLdScript data={articleJsonLd} />
      <JsonLdScript data={breadcrumbJsonLd} />

      <article>
        {/* Editorial Article Masthead */}
        <header className="studio-hero-ambient border-b border-[var(--border-subtle)]">
          <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-20 lg:px-8">
            <BreadcrumbNav
              items={[
                { name: "首页", href: "/" },
                { name: "技术博客", href: "/blog" },
                { name: post.title },
              ]}
            />

            <div className="max-w-4xl space-y-6">
              <div className="flex flex-wrap items-center gap-2">
                {post.categories.map((cat) => (
                  <Link
                    key={cat.slug}
                    href={`/blog?category=${encodeURIComponent(cat.slug)}`}
                    className="rounded-full bg-primary/15 px-3 py-1 text-xs font-medium text-primary transition-colors hover:bg-primary/25"
                  >
                    {cat.label}
                  </Link>
                ))}
                {post.tags.map((tag) => (
                  <Link
                    key={tag.slug}
                    href={`/blog?tag=${encodeURIComponent(tag.slug)}`}
                    className="rounded-full border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-1 font-mono text-xs text-muted-foreground transition-colors hover:border-[var(--border-strong)] hover:text-foreground"
                  >
                    #{tag.label}
                  </Link>
                ))}
              </div>

              <h1 className="text-3xl font-semibold leading-[1.15] tracking-tight text-foreground sm:text-5xl">
                {post.title}
              </h1>

              {post.summary ? (
                <p className="text-lg leading-relaxed text-muted-foreground sm:text-xl">
                  {post.summary}
                </p>
              ) : null}

              {/* Author + Metadata bar */}
              <div className="flex flex-wrap items-center gap-x-6 gap-y-4 border-t border-[var(--border-subtle)] pt-6 text-xs text-muted-foreground">
                <div className="flex items-center gap-3">
                  {authorPortrait ? (
                    <img
                      src={authorPortrait.url}
                      alt={authorName}
                      width={40}
                      height={40}
                      className="h-10 w-10 rounded-full border border-[var(--border-subtle)] object-cover"
                    />
                  ) : (
                    <span
                      aria-hidden="true"
                      className="flex h-10 w-10 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-card font-mono text-xs font-semibold text-primary"
                    >
                      {getInitials(authorName)}
                    </span>
                  )}
                  <div>
                    <p className="text-sm font-semibold text-foreground">{authorName}</p>
                    <p className="text-xs text-muted-foreground">{authorHeadline}</p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-4 font-mono">
                  <span className="inline-flex items-center gap-1.5">
                    <Calendar className="h-3.5 w-3.5 text-primary" />
                    <span>发布于 </span>
                    <time dateTime={post.publishedAt}>{formatIsoDate(post.publishedAt)}</time>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <RefreshCw className="h-3.5 w-3.5 text-primary" />
                    <span>更新于 </span>
                    <time dateTime={post.updatedAt}>{formatIsoDate(post.updatedAt)}</time>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Clock className="h-3.5 w-3.5 text-primary" />
                    <span>约 {post.readingMinutes} 分钟阅读</span>
                  </span>
                </div>
              </div>
            </div>

            {post.cover ? (
              <figure className="mt-10 space-y-3">
                <div className="studio-card overflow-hidden rounded-[2rem]">
                  <img
                    src={post.cover.url}
                    alt={post.cover.altText || `${post.title} 封面`}
                    width={post.cover.width ?? 1440}
                    height={post.cover.height ?? 810}
                    loading="eager"
                    decoding="async"
                    className="max-h-[34rem] w-full object-cover"
                  />
                </div>
                {post.cover.altText ? (
                  <figcaption className="text-center text-xs text-muted-foreground">
                    {post.cover.altText}
                  </figcaption>
                ) : null}
              </figure>
            ) : null}
          </div>
        </header>

        {/* Main Reading Column + Sticky TOC Sidebar */}
        <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:px-8">
          {/* Mobile collapsible native TOC (works with zero JS!) */}
          {post.headings.length > 0 ? (
            <details className="group studio-card mb-10 rounded-2xl p-4 lg:hidden">
              <summary className="flex cursor-pointer list-none items-center justify-between font-mono text-xs font-medium tracking-[0.14em] text-primary uppercase [&::-webkit-details-marker]:hidden">
                <span>
                  <span className="group-open:hidden">
                    展开文章目录（{post.headings.length} 节）
                  </span>
                  <span className="hidden group-open:inline">
                    收起文章目录（{post.headings.length} 节）
                  </span>
                </span>
                <span
                  aria-hidden="true"
                  className="text-[10px] transition-transform duration-200 group-open:rotate-180"
                >
                  ▼
                </span>
              </summary>
              <ul className="mt-3 space-y-2 border-t border-[var(--border-subtle)] pt-3 text-sm">
                {post.headings.map((h) => (
                  <li key={h.id} className={h.level >= 3 ? "pl-4" : ""}>
                    <a href={`#${h.id}`} className="text-muted-foreground hover:text-primary">
                      {h.text}
                    </a>
                  </li>
                ))}
              </ul>
            </details>
          ) : null}

          <div className="grid gap-12 lg:grid-cols-12">
            <div className="min-w-0 lg:col-span-8">
              <div className="max-w-[70ch]">
                <PublicTipTapRenderer body={post.body} />
              </div>

              {/* Footer navigation & author attribution */}
              <div className="mt-14 space-y-6 border-t border-[var(--border-subtle)] pt-10">
                <div className="studio-card flex flex-col gap-4 rounded-3xl p-6 sm:flex-row sm:items-center sm:justify-between">
                  <div className="space-y-1">
                    <p className="font-mono text-[11px] tracking-[0.14em] text-primary uppercase">
                      ABOUT THE AUTHOR
                    </p>
                    <p className="text-base font-semibold text-foreground">{authorName}</p>
                    <p className="text-sm text-muted-foreground">{authorHeadline}</p>
                  </div>
                  <div className="flex flex-wrap gap-2.5">
                    <Link
                      href="/about"
                      className="inline-flex min-h-10 items-center rounded-full border border-[var(--border-strong)] bg-[var(--surface-subtle)] px-4 text-xs font-medium text-foreground hover:bg-accent"
                    >
                      关于作者
                    </Link>
                    <Link
                      href="/contact"
                      className="inline-flex min-h-10 items-center rounded-full bg-primary px-4 text-xs font-semibold text-primary-foreground hover:brightness-105"
                    >
                      交流探讨
                    </Link>
                  </div>
                </div>

                <div>
                  <Link
                    href="/blog"
                    className="inline-flex min-h-11 items-center gap-2 rounded-full border border-[var(--border-strong)] bg-card px-5 py-2.5 text-sm font-medium text-foreground transition-colors hover:bg-accent"
                  >
                    <ArrowLeft className="h-4 w-4" />
                    <span>返回文章列表</span>
                  </Link>
                </div>
              </div>
            </div>

            {post.headings.length > 0 ? (
              <aside className="hidden lg:col-span-4 lg:block">
                <div className="sticky top-24">
                  <ArticleToc headings={post.headings} />
                </div>
              </aside>
            ) : null}
          </div>

          {/* Related Articles */}
          {relatedPosts.length > 0 ? (
            <section className="mt-20 border-t border-[var(--border-subtle)] pt-14">
              <div className="mb-8 flex items-end justify-between gap-4">
                <div>
                  <p className="font-mono text-xs tracking-[0.16em] text-primary uppercase">
                    RELATED READING
                  </p>
                  <h2 className="mt-2 text-2xl font-semibold tracking-tight text-foreground">
                    相关技术文章
                  </h2>
                </div>
                <Link href="/blog" className="text-sm font-medium text-primary hover:underline">
                  查看全部
                </Link>
              </div>
              <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
                {relatedPosts.map((item) => (
                  <PostShowcaseCard key={item.slug} post={item} />
                ))}
              </div>
            </section>
          ) : null}
        </div>
      </article>
    </>
  );
}
