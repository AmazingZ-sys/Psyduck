import type { Metadata } from "next";
import Link from "next/link";
import { slugSchema } from "@psyduck/contracts";
import { buildBreadcrumbJsonLd, buildCanonicalPath, createPageMetadata } from "@psyduck/seo";
import {
  getPublicPostsData,
  getPublicProfileData,
  getPublicSettingsData,
  getPublicTaxonomiesData,
  getTrustedSiteUrl,
  isSiteEffectivelyIndexable,
} from "@/lib/server/public-api";
import { GsapCardStagger, GsapHeroEntrance } from "@/features/public/components/GsapAnimations";
import { JsonLdScript } from "@/features/public/components/JsonLdScript";
import {
  BreadcrumbNav,
  EmptyStateCard,
  PaginationNav,
  PostShowcaseCard,
} from "@/features/public/components/PublicPrimitives";
import {
  DEFAULT_SITE_OG_IMAGE,
  parsePositivePage,
  parseSingleQuery,
  resolveSiteName,
} from "@/features/public/lib/format";

export const revalidate = 300;

interface BlogPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

function parseBlogFilters(raw: Record<string, string | string[] | undefined>) {
  const categoryRaw = parseSingleQuery(raw.category);
  const tagRaw = parseSingleQuery(raw.tag);
  const category =
    categoryRaw && slugSchema.safeParse(categoryRaw).success ? categoryRaw : undefined;
  const tag = tagRaw && slugSchema.safeParse(tagRaw).success ? tagRaw : undefined;
  const page = parsePositivePage(raw.page);
  return { category, tag, page };
}

function buildBlogHref(params: { category?: string; tag?: string; page?: number }) {
  const query = new URLSearchParams();
  if (params.category) query.set("category", params.category);
  if (params.tag) query.set("tag", params.tag);
  if (params.page && params.page > 1) query.set("page", String(params.page));
  const qs = query.toString();
  return qs ? `/blog?${qs}` : "/blog";
}

export async function generateMetadata({ searchParams }: BlogPageProps): Promise<Metadata> {
  const rawParams = await searchParams;
  const { category, tag, page } = parseBlogFilters(rawParams);
  const [settings, profile, categories, tags] = await Promise.all([
    getPublicSettingsData().catch(() => null),
    getPublicProfileData().catch(() => null),
    getPublicTaxonomiesData("categories", "post").catch(() => []),
    getPublicTaxonomiesData("tags", "post").catch(() => []),
  ]);

  const siteName = resolveSiteName(settings, profile);
  const activeCat = category ? categories.find((c) => c.slug === category) : undefined;
  const activeTag = tag ? tags.find((t) => t.slug === tag) : undefined;
  const hasFilter = Boolean(category || tag);

  const titleParts = [
    activeCat ? activeCat.label : null,
    activeTag ? `#${activeTag.label}` : null,
    "技术博客",
    siteName,
  ].filter(Boolean);

  return createPageMetadata({
    title: titleParts.join(" · "),
    description:
      activeCat?.description ||
      activeTag?.description ||
      `阅读 ${siteName} 的技术专栏、架构深度剖析与工程复盘文章。`,
    siteName,
    path: hasFilter ? "/blog" : buildCanonicalPath("/blog", { page }),
    siteUrl: getTrustedSiteUrl(),
    // Per docs/SEO-GEO.md: category & tag filter views use noindex, follow
    indexable: hasFilter ? false : isSiteEffectivelyIndexable(settings),
    follow: true,
    ogImage: settings?.defaultOgMedia ?? DEFAULT_SITE_OG_IMAGE,
  });
}

export default async function BlogPage({ searchParams }: BlogPageProps) {
  const rawParams = await searchParams;
  const { category, tag, page } = parseBlogFilters(rawParams);
  const hasFilter = Boolean(category || tag);

  const [postsResult, categories, tags] = await Promise.all([
    getPublicPostsData({ page, pageSize: 9, category, tag }),
    getPublicTaxonomiesData("categories", "post"),
    getPublicTaxonomiesData("tags", "post"),
  ]);

  const siteUrl = getTrustedSiteUrl();
  const breadcrumbJsonLd = buildBreadcrumbJsonLd(siteUrl, [
    { name: "首页", path: "/" },
    { name: "技术博客", path: "/blog" },
  ]);

  const activeCategory = category ? categories.find((c) => c.slug === category) : null;
  const activeTag = tag ? tags.find((t) => t.slug === tag) : null;

  return (
    <>
      <JsonLdScript data={breadcrumbJsonLd} />

      <section className="studio-hero-ambient border-b border-[var(--border-subtle)]">
        <GsapHeroEntrance className="mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-20 lg:px-8">
          <BreadcrumbNav items={[{ name: "首页", href: "/" }, { name: "技术博客" }]} />

          <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-3xl space-y-4">
              <p
                data-hero-item
                className="font-mono text-xs font-medium tracking-[0.18em] text-primary uppercase"
              >
                ENGINEERING JOURNAL
              </p>
              <h1 data-hero-item className="display-hero text-foreground">
                {activeCategory
                  ? activeCategory.label
                  : activeTag
                    ? `#${activeTag.label}`
                    : "技术博客"}
              </h1>
              <p
                data-hero-item
                className="text-base leading-relaxed text-muted-foreground sm:text-lg"
              >
                {activeCategory?.description ||
                  activeTag?.description ||
                  "围绕全栈工程、Next.js 渲染架构、API 设计、性能优化与软件工艺的深度记录。"}
              </p>
            </div>

            <div
              data-hero-item
              className="shrink-0 rounded-2xl border border-[var(--border-subtle)] bg-card/80 px-5 py-3.5 font-mono text-xs text-muted-foreground"
            >
              共{" "}
              <span className="text-base font-semibold text-foreground">
                {postsResult.pagination.total}
              </span>{" "}
              篇已发布文章
            </div>
          </div>

          {/* Native crawlable Category + Tag filter bars */}
          <div data-hero-item className="mt-10 space-y-4">
            <nav aria-label="文章分类筛选" className="flex flex-wrap items-center gap-2">
              <Link
                href={buildBlogHref({ tag })}
                aria-current={!category ? "page" : undefined}
                className={
                  !category
                    ? "inline-flex min-h-10 items-center rounded-full bg-foreground px-4 py-2 text-xs font-semibold text-background"
                    : "inline-flex min-h-10 items-center rounded-full border border-[var(--border-subtle)] bg-card/80 px-4 py-2 text-xs font-medium text-muted-foreground transition-colors hover:border-[var(--border-strong)] hover:text-foreground"
                }
              >
                全部分类
              </Link>
              {categories.map((cat) => {
                const isSelected = category === cat.slug;
                return (
                  <Link
                    key={cat.slug}
                    href={buildBlogHref({ category: cat.slug, tag })}
                    aria-current={isSelected ? "page" : undefined}
                    className={
                      isSelected
                        ? "inline-flex min-h-10 items-center rounded-full bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground"
                        : "inline-flex min-h-10 items-center rounded-full border border-[var(--border-subtle)] bg-card/80 px-4 py-2 text-xs font-medium text-muted-foreground transition-colors hover:border-[var(--border-strong)] hover:text-foreground"
                    }
                  >
                    {cat.label}
                  </Link>
                );
              })}
            </nav>

            {tags.length > 0 ? (
              <nav aria-label="文章标签筛选" className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-[11px] text-muted-foreground">标签:</span>
                {tags.map((item) => {
                  const isSelected = tag === item.slug;
                  return (
                    <Link
                      key={item.slug}
                      href={buildBlogHref({
                        category,
                        tag: isSelected ? undefined : item.slug,
                      })}
                      aria-current={isSelected ? "page" : undefined}
                      className={
                        isSelected
                          ? "inline-flex min-h-9 items-center rounded-full bg-primary/20 px-3 py-1 font-mono text-xs font-medium text-primary ring-1 ring-primary/40"
                          : "inline-flex min-h-9 items-center rounded-full border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-1 font-mono text-xs text-muted-foreground transition-colors hover:border-[var(--border-strong)] hover:text-foreground"
                      }
                    >
                      #{item.label}
                    </Link>
                  );
                })}
                {hasFilter ? (
                  <Link
                    href="/blog"
                    className="ml-1 inline-flex min-h-9 items-center rounded-full px-3 py-1 text-xs font-medium text-primary hover:underline"
                  >
                    重置全部筛选
                  </Link>
                ) : null}
              </nav>
            ) : null}
          </div>
        </GsapHeroEntrance>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-16 lg:px-8">
        {postsResult.data.length > 0 ? (
          <>
            <GsapCardStagger className="space-y-8">
              {page === 1 && !hasFilter && postsResult.data[0] ? (
                <div data-gsap-card>
                  <PostShowcaseCard post={postsResult.data[0]} featuredLayout />
                </div>
              ) : null}

              <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
                {(page === 1 && !hasFilter ? postsResult.data.slice(1) : postsResult.data).map(
                  (post) => (
                    <div key={post.slug} data-gsap-card>
                      <PostShowcaseCard post={post} />
                    </div>
                  ),
                )}
              </div>
            </GsapCardStagger>

            <PaginationNav
              pagination={postsResult.pagination}
              buildHref={(nextPage) => buildBlogHref({ category, tag, page: nextPage })}
            />
          </>
        ) : hasFilter ? (
          <EmptyStateCard
            eyebrow="NO MATCHING POSTS"
            title="当前筛选条件下没有找到文章"
            description="该分类或标签组合暂无已发布内容，可以重置筛选浏览全部技术文章。"
            action={
              <Link
                href="/blog"
                className="inline-flex min-h-11 items-center rounded-full bg-primary px-6 py-2.5 text-sm font-semibold text-primary-foreground"
              >
                清除筛选条件
              </Link>
            }
          />
        ) : (
          <EmptyStateCard
            eyebrow="EMPTY JOURNAL"
            title="暂无已发布的技术文章"
            description="博客文章经后台富文本编排并审核发布后，将实时呈现在这里。"
            action={
              <Link
                href="/projects"
                className="inline-flex min-h-11 items-center rounded-full bg-primary px-6 py-2.5 text-sm font-semibold text-primary-foreground"
              >
                先浏览项目作品集
              </Link>
            }
          />
        )}
      </section>
    </>
  );
}
