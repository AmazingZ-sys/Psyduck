import type { Metadata } from "next";
import Link from "next/link";
import { slugSchema } from "@psyduck/contracts";
import { buildBreadcrumbJsonLd, buildCanonicalPath, createPageMetadata } from "@psyduck/seo";
import {
  getPublicProfileData,
  getPublicProjectsData,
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
  ProjectShowcaseCard,
} from "@/features/public/components/PublicPrimitives";
import {
  DEFAULT_SITE_OG_IMAGE,
  parsePositivePage,
  parseSingleQuery,
  resolveSiteName,
} from "@/features/public/lib/format";

export const revalidate = 300;

interface ProjectsPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

function parseProjectFilters(raw: Record<string, string | string[] | undefined>) {
  const categoryRaw = parseSingleQuery(raw.category);
  const category =
    categoryRaw && slugSchema.safeParse(categoryRaw).success ? categoryRaw : undefined;
  const featuredRaw = parseSingleQuery(raw.featured);
  const featured = featuredRaw === "true" ? true : undefined;
  const page = parsePositivePage(raw.page);
  return { category, featured, page };
}

function buildProjectsHref(params: { category?: string; featured?: boolean; page?: number }) {
  const query = new URLSearchParams();
  if (params.category) query.set("category", params.category);
  if (params.featured) query.set("featured", "true");
  if (params.page && params.page > 1) query.set("page", String(params.page));
  const qs = query.toString();
  return qs ? `/projects?${qs}` : "/projects";
}

export async function generateMetadata({ searchParams }: ProjectsPageProps): Promise<Metadata> {
  const rawParams = await searchParams;
  const { category, featured, page } = parseProjectFilters(rawParams);
  const [settings, profile, categories] = await Promise.all([
    getPublicSettingsData().catch(() => null),
    getPublicProfileData().catch(() => null),
    getPublicTaxonomiesData("categories", "project").catch(() => []),
  ]);

  const siteName = resolveSiteName(settings, profile);
  const activeCat = category ? categories.find((c) => c.slug === category) : undefined;
  const hasFilter = Boolean(category || featured);

  const title = activeCat
    ? `${activeCat.label} · 项目案例 · ${siteName}`
    : featured
      ? `精选项目 · ${siteName}`
      : `项目作品集 · ${siteName}`;

  const description = activeCat?.description
    ? activeCat.description
    : `浏览 ${siteName} 的精选工程案例、系统架构设计与真实项目交付复盘。`;

  return createPageMetadata({
    title,
    description,
    siteName,
    path: hasFilter ? "/projects" : buildCanonicalPath("/projects", { page }),
    siteUrl: getTrustedSiteUrl(),
    // Per docs/SEO-GEO.md: filtered category/featured lists use noindex, follow
    indexable: hasFilter ? false : isSiteEffectivelyIndexable(settings),
    follow: true,
    ogImage: settings?.defaultOgMedia ?? DEFAULT_SITE_OG_IMAGE,
  });
}

export default async function ProjectsPage({ searchParams }: ProjectsPageProps) {
  const rawParams = await searchParams;
  const { category, featured, page } = parseProjectFilters(rawParams);
  const hasFilter = Boolean(category || featured);

  const [projectsResult, categories] = await Promise.all([
    getPublicProjectsData({
      page,
      pageSize: 12,
      category,
      featured,
    }),
    getPublicTaxonomiesData("categories", "project"),
  ]);

  const siteUrl = getTrustedSiteUrl();
  const breadcrumbJsonLd = buildBreadcrumbJsonLd(siteUrl, [
    { name: "首页", path: "/" },
    { name: "项目作品集", path: "/projects" },
  ]);

  const activeCategory = category ? categories.find((c) => c.slug === category) : null;

  return (
    <>
      <JsonLdScript data={breadcrumbJsonLd} />

      <section className="studio-hero-ambient border-b border-[var(--border-subtle)]">
        <GsapHeroEntrance className="mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-20 lg:px-8">
          <BreadcrumbNav items={[{ name: "首页", href: "/" }, { name: "项目作品集" }]} />

          <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-3xl space-y-4">
              <p
                data-hero-item
                className="font-mono text-xs font-medium tracking-[0.18em] text-primary uppercase"
              >
                SELECTED PORTFOLIO
              </p>
              <h1 data-hero-item className="display-hero text-foreground">
                {activeCategory ? activeCategory.label : "项目作品集"}
              </h1>
              <p
                data-hero-item
                className="text-base leading-relaxed text-muted-foreground sm:text-lg"
              >
                {activeCategory?.description ||
                  "收录已核实可公开的工程案例，涵盖产品架构、端到端交付、技术取舍与真实结果。"}
              </p>
            </div>

            <div
              data-hero-item
              className="shrink-0 rounded-2xl border border-[var(--border-subtle)] bg-card/80 px-5 py-3.5 font-mono text-xs text-muted-foreground"
            >
              当前共{" "}
              <span className="text-base font-semibold text-foreground">
                {projectsResult.pagination.total}
              </span>{" "}
              个已发布项目
            </div>
          </div>

          {/* Native crawlable GET-link category & featured filter bar */}
          <nav
            data-hero-item
            aria-label="项目分类筛选"
            className="mt-10 flex flex-wrap items-center gap-2"
          >
            <Link
              href="/projects"
              aria-current={!hasFilter ? "page" : undefined}
              className={
                !hasFilter
                  ? "inline-flex min-h-10 items-center rounded-full bg-foreground px-4 py-2 text-xs font-semibold text-background"
                  : "inline-flex min-h-10 items-center rounded-full border border-[var(--border-subtle)] bg-card/80 px-4 py-2 text-xs font-medium text-muted-foreground transition-colors hover:border-[var(--border-strong)] hover:text-foreground"
              }
            >
              全部项目
            </Link>

            <Link
              href={buildProjectsHref({ featured: true })}
              aria-current={featured && !category ? "page" : undefined}
              className={
                featured && !category
                  ? "inline-flex min-h-10 items-center rounded-full bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground"
                  : "inline-flex min-h-10 items-center rounded-full border border-[var(--border-subtle)] bg-card/80 px-4 py-2 text-xs font-medium text-muted-foreground transition-colors hover:border-[var(--border-strong)] hover:text-foreground"
              }
            >
              精选案例
            </Link>

            {categories.map((cat) => {
              const isSelected = category === cat.slug;
              return (
                <Link
                  key={cat.slug}
                  href={buildProjectsHref({ category: cat.slug })}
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
        </GsapHeroEntrance>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-16 lg:px-8">
        {projectsResult.data.length > 0 ? (
          <>
            <GsapCardStagger className="space-y-8">
              {page === 1 && !hasFilter && projectsResult.data[0] ? (
                <div data-gsap-card>
                  <ProjectShowcaseCard project={projectsResult.data[0]} featuredLayout priority />
                </div>
              ) : null}

              <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
                {(page === 1 && !hasFilter
                  ? projectsResult.data.slice(1)
                  : projectsResult.data
                ).map((project) => (
                  <div key={project.slug} data-gsap-card>
                    <ProjectShowcaseCard project={project} />
                  </div>
                ))}
              </div>
            </GsapCardStagger>

            <PaginationNav
              pagination={projectsResult.pagination}
              buildHref={(nextPage) => buildProjectsHref({ category, featured, page: nextPage })}
            />
          </>
        ) : hasFilter ? (
          <EmptyStateCard
            eyebrow="NO MATCHING PROJECTS"
            title="当前筛选条件下暂无匹配项目"
            description="该分类或精选筛选下还没有已发布案例，可以重置筛选查看全部公开作品。"
            action={
              <Link
                href="/projects"
                className="inline-flex min-h-11 items-center rounded-full bg-primary px-6 py-2.5 text-sm font-semibold text-primary-foreground"
              >
                清除筛选条件
              </Link>
            }
          />
        ) : (
          <EmptyStateCard
            eyebrow="EMPTY PORTFOLIO"
            title="暂未公开发布项目案例"
            description="作品集条目需要经过后台审核发布后才会对外展示，欢迎稍后再来或直接联系交流。"
            action={
              <Link
                href="/contact"
                className="inline-flex min-h-11 items-center rounded-full bg-primary px-6 py-2.5 text-sm font-semibold text-primary-foreground"
              >
                联系作者
              </Link>
            }
          />
        )}
      </section>
    </>
  );
}
