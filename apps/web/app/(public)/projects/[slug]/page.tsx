import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  ArrowUpRight,
  CheckCircle2,
  Cpu,
  ExternalLink,
  Film,
  Layers,
  ShieldCheck,
  Wrench,
} from "lucide-react";
import {
  buildBreadcrumbJsonLd,
  buildProjectCreativeWorkJsonLd,
  createPageMetadata,
} from "@psyduck/seo";
import {
  getPublicProfileData,
  getPublicProjectDetailData,
  getPublicProjectsData,
  getPublicSettingsData,
  getTrustedSiteUrl,
  isSiteEffectivelyIndexable,
} from "@/lib/server/public-api";
import { JsonLdScript } from "@/features/public/components/JsonLdScript";
import {
  ReadingProgressBar,
  ScrollReveal,
  SpotlightCard,
} from "@/features/public/components/MotionPrimitives";
import { ProjectGalleryLightbox } from "@/features/public/components/ProjectGalleryLightbox";
import {
  BreadcrumbNav,
  ProjectShowcaseCard,
  SectionHeader,
} from "@/features/public/components/PublicPrimitives";
import { PublicTipTapRenderer } from "@/features/public/components/PublicTipTapRenderer";
import {
  DEFAULT_SITE_OG_IMAGE,
  isDirectVideoUrl,
  resolveSiteName,
} from "@/features/public/lib/format";

export const revalidate = 300;

interface ProjectDetailPageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: ProjectDetailPageProps): Promise<Metadata> {
  const { slug } = await params;
  const [project, settings, profile] = await Promise.all([
    getPublicProjectDetailData(slug).catch(() => null),
    getPublicSettingsData().catch(() => null),
    getPublicProfileData().catch(() => null),
  ]);

  if (!project) {
    return createPageMetadata({
      title: "未找到项目 · 404",
      description: "该项目不存在或已归档。",
      indexable: false,
      follow: false,
    });
  }

  const siteName = resolveSiteName(settings, profile);
  const metaTitle = project.seo.metaTitle || `${project.title} · ${siteName}`;
  const metaDescription =
    project.seo.metaDescription || project.summary || project.context.slice(0, 160);
  const canIndex = isSiteEffectivelyIndexable(settings) && project.seo.indexPolicy === "index";

  return createPageMetadata({
    title: metaTitle,
    description: metaDescription,
    siteName,
    path: `/projects/${project.slug}`,
    siteUrl: getTrustedSiteUrl(),
    indexable: canIndex,
    follow: true,
    ogImage:
      project.seo.ogImage ?? project.cover ?? settings?.defaultOgMedia ?? DEFAULT_SITE_OG_IMAGE,
  });
}

export default async function ProjectDetailPage({ params }: ProjectDetailPageProps) {
  const { slug } = await params;
  const [project, settings, profile, moreProjectsResult] = await Promise.all([
    getPublicProjectDetailData(slug),
    getPublicSettingsData().catch(() => null),
    getPublicProfileData().catch(() => null),
    getPublicProjectsData({ page: 1, pageSize: 4, noStore: false }).catch(() => ({
      data: [],
      pagination: { page: 1, pageSize: 4, total: 0 },
      degraded: false,
    })),
  ]);

  if (!project) {
    notFound();
  }

  const siteUrl = getTrustedSiteUrl();
  const authorName = profile?.displayName?.trim() || resolveSiteName(settings, profile);
  const moreProjects = moreProjectsResult.data
    .filter((item) => item.slug !== project.slug)
    .slice(0, 2);

  const creativeWorkJsonLd = buildProjectCreativeWorkJsonLd({
    siteUrl,
    slug: project.slug,
    name: project.title,
    description: project.summary || project.context.slice(0, 220),
    authorName,
    datePublished: project.publishedAt,
    dateModified: project.updatedAt,
    imageUrl: project.seo.ogImage?.url ?? project.cover?.url ?? null,
    keywords: [...project.stack, ...project.tags.map((t) => t.label)],
  });

  const breadcrumbJsonLd = buildBreadcrumbJsonLd(siteUrl, [
    { name: "首页", path: "/" },
    { name: "项目作品集", path: "/projects" },
    { name: project.title, path: `/projects/${project.slug}` },
  ]);

  return (
    <>
      <ReadingProgressBar />
      <JsonLdScript data={creativeWorkJsonLd} />
      <JsonLdScript data={breadcrumbJsonLd} />

      {/* Flagship Case Study Header */}
      <article>
        <header className="studio-hero-ambient border-b border-[var(--border-subtle)]">
          <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-20 lg:px-8">
            <BreadcrumbNav
              items={[
                { name: "首页", href: "/" },
                { name: "项目作品集", href: "/projects" },
                { name: project.title },
              ]}
            />

            <div className="space-y-6">
              <div className="flex flex-wrap items-center gap-2">
                {project.featured ? (
                  <span className="rounded-full bg-primary/15 px-3 py-1 font-mono text-xs font-medium text-primary">
                    精选工程案例
                  </span>
                ) : null}
                {project.categories.map((cat) => (
                  <Link
                    key={cat.slug}
                    href={`/projects?category=${encodeURIComponent(cat.slug)}`}
                    className="rounded-full border border-[var(--border-subtle)] bg-card/80 px-3 py-1 text-xs font-medium text-muted-foreground transition-colors hover:border-[var(--border-strong)] hover:text-foreground"
                  >
                    {cat.label}
                  </Link>
                ))}
                {project.tags.map((tag) => (
                  <span
                    key={tag.slug}
                    className="rounded-full border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-1 font-mono text-xs text-muted-foreground"
                  >
                    #{tag.label}
                  </span>
                ))}
              </div>

              <h1 className="display-hero text-foreground">{project.title}</h1>

              {project.summary ? (
                <p className="max-w-3xl text-lg leading-relaxed text-muted-foreground sm:text-xl">
                  {project.summary}
                </p>
              ) : null}

              {/* Apple-style Hardware Spec Sheet Strip */}
              <div className="grid gap-4 rounded-3xl border border-[var(--border-subtle)] bg-card/85 p-6 sm:grid-cols-2 lg:grid-cols-4">
                <div className="space-y-1">
                  <p className="font-mono text-[11px] tracking-[0.14em] text-muted-foreground uppercase">
                    担任角色
                  </p>
                  <p className="text-sm font-semibold text-foreground">{project.role}</p>
                </div>
                <div className="space-y-1">
                  <p className="font-mono text-[11px] tracking-[0.14em] text-muted-foreground uppercase">
                    项目周期
                  </p>
                  <p className="font-mono text-sm font-medium text-foreground">
                    {project.period || "持续迭代"}
                  </p>
                </div>
                <div className="space-y-1">
                  <p className="font-mono text-[11px] tracking-[0.14em] text-muted-foreground uppercase">
                    所属领域
                  </p>
                  <p className="text-sm font-medium text-foreground">
                    {project.categories.map((cat) => cat.label).join(" · ") || "全栈工程"}
                  </p>
                </div>
                <div className="space-y-1">
                  <p className="font-mono text-[11px] tracking-[0.14em] text-muted-foreground uppercase">
                    公开外链
                  </p>
                  {project.links.length > 0 ? (
                    <div className="flex flex-wrap gap-2">
                      {project.links.map((link) => (
                        <a
                          key={link.url}
                          href={link.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
                        >
                          <span>{link.label}</span>
                          <ArrowUpRight className="h-3.5 w-3.5" />
                        </a>
                      ))}
                    </div>
                  ) : (
                    <p className="text-sm text-muted-foreground">暂无公开外链</p>
                  )}
                </div>
              </div>

              {project.stack.length > 0 ? (
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <span className="font-mono text-[11px] tracking-[0.14em] text-muted-foreground uppercase">
                    TECH STACK:
                  </span>
                  {project.stack.map((tech) => (
                    <span
                      key={tech}
                      className="rounded-full border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-1 font-mono text-xs text-foreground/90"
                    >
                      {tech}
                    </span>
                  ))}
                </div>
              ) : null}
            </div>

            {/* Cover Showcase */}
            {project.cover ? (
              <figure className="mt-10 space-y-3">
                <div className="studio-card overflow-hidden rounded-[2rem]">
                  <img
                    src={project.cover.url}
                    alt={project.cover.altText || `${project.title} 主视觉图`}
                    width={project.cover.width ?? 1600}
                    height={project.cover.height ?? 1000}
                    loading="eager"
                    decoding="async"
                    className="max-h-[42rem] w-full object-cover"
                  />
                </div>
                {project.cover.altText ? (
                  <figcaption className="text-center text-xs text-muted-foreground">
                    {project.cover.altText}
                  </figcaption>
                ) : null}
              </figure>
            ) : null}
          </div>
        </header>

        {/* Structured Engineering Case Study Content */}
        <div className="mx-auto max-w-6xl space-y-16 px-4 py-16 sm:px-6 lg:px-8">
          {/* Context & Responsibilities */}
          <div className="grid gap-8 lg:grid-cols-12">
            <ScrollReveal className="lg:col-span-5">
              <div className="space-y-4">
                <p className="inline-flex items-center gap-2 font-mono text-xs tracking-[0.16em] text-primary uppercase">
                  <Layers className="h-3.5 w-3.5" />
                  <span>01 · CONTEXT</span>
                </p>
                <h2 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
                  项目背景与目标
                </h2>
                <div className="space-y-3 text-base leading-[1.8] text-muted-foreground">
                  {project.context.split(/\n+/).map((para, idx) => (
                    <p key={idx}>{para}</p>
                  ))}
                </div>
              </div>
            </ScrollReveal>

            <ScrollReveal className="lg:col-span-7" delayMs={60}>
              <SpotlightCard className="h-full rounded-3xl p-6 sm:p-8">
                <div className="relative z-10 space-y-5">
                  <p className="inline-flex items-center gap-2 font-mono text-xs tracking-[0.16em] text-primary uppercase">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    <span>02 · RESPONSIBILITIES</span>
                  </p>
                  <h2 className="text-2xl font-semibold tracking-tight text-foreground">
                    核心职责与范围
                  </h2>
                  {project.responsibilities.length > 0 ? (
                    <ol className="space-y-3.5">
                      {project.responsibilities.map((item, idx) => (
                        <li
                          key={idx}
                          className="flex gap-3.5 text-sm leading-relaxed text-foreground/90 sm:text-base"
                        >
                          <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary/15 font-mono text-xs font-semibold text-primary">
                            {idx + 1}
                          </span>
                          <span>{item}</span>
                        </li>
                      ))}
                    </ol>
                  ) : (
                    <p className="text-sm text-muted-foreground">
                      担任 {project.role}，负责核心模块设计与实现。
                    </p>
                  )}
                </div>
              </SpotlightCard>
            </ScrollReveal>
          </div>

          {/* Architecture Blueprint */}
          {project.architecture ? (
            <ScrollReveal>
              <SpotlightCard className="rounded-3xl p-6 sm:p-10">
                <div className="relative z-10 space-y-4">
                  <p className="inline-flex items-center gap-2 font-mono text-xs tracking-[0.16em] text-primary uppercase">
                    <Cpu className="h-3.5 w-3.5" />
                    <span>03 · SYSTEM ARCHITECTURE</span>
                  </p>
                  <h2 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
                    系统架构与关键设计
                  </h2>
                  <div className="max-w-4xl space-y-3 text-base leading-[1.82] text-muted-foreground">
                    {project.architecture.split(/\n+/).map((para, idx) => (
                      <p key={idx}>{para}</p>
                    ))}
                  </div>
                </div>
              </SpotlightCard>
            </ScrollReveal>
          ) : null}

          {/* Challenges & Outcomes Split */}
          {project.challenges.length > 0 || project.outcomes.length > 0 ? (
            <div className="grid gap-6 lg:grid-cols-2">
              {project.challenges.length > 0 ? (
                <ScrollReveal>
                  <SpotlightCard className="h-full rounded-3xl p-6 sm:p-8">
                    <div className="relative z-10 space-y-5">
                      <p className="inline-flex items-center gap-2 font-mono text-xs tracking-[0.16em] text-primary uppercase">
                        <Wrench className="h-3.5 w-3.5" />
                        <span>CHALLENGES & TRADE-OFFS</span>
                      </p>
                      <h2 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
                        技术难点与工程取舍
                      </h2>
                      <ul className="space-y-3.5">
                        {project.challenges.map((challenge, idx) => (
                          <li
                            key={idx}
                            className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-4 text-sm leading-relaxed text-foreground/90"
                          >
                            {challenge}
                          </li>
                        ))}
                      </ul>
                    </div>
                  </SpotlightCard>
                </ScrollReveal>
              ) : null}

              {project.outcomes.length > 0 ? (
                <ScrollReveal delayMs={60}>
                  <SpotlightCard className="h-full rounded-3xl p-6 sm:p-8">
                    <div className="relative z-10 space-y-5">
                      <p className="inline-flex items-center gap-2 font-mono text-xs tracking-[0.16em] text-primary uppercase">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>VERIFIED OUTCOMES</span>
                      </p>
                      <h2 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
                        已核实结果与影响
                      </h2>
                      <ul className="space-y-3.5">
                        {project.outcomes.map((outcome, idx) => (
                          <li
                            key={idx}
                            className="flex gap-3 rounded-2xl border border-primary/25 bg-primary/8 p-4 text-sm leading-relaxed text-foreground"
                          >
                            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                            <span>{outcome}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </SpotlightCard>
                </ScrollReveal>
              ) : null}
            </div>
          ) : null}

          {/* Project Multi-Image Gallery */}
          {project.gallery.length > 0 ? (
            <section className="space-y-6">
              <SectionHeader
                eyebrow="VISUAL GALLERY"
                title="界面与系统图集"
                description="点击任意图片可进入全屏高清灯箱浏览，支持键盘左右方向键切换。"
              />
              <ProjectGalleryLightbox images={project.gallery} projectTitle={project.title} />
            </section>
          ) : null}

          {/* Project Videos */}
          {project.videos.length > 0 ? (
            <section className="space-y-6">
              <SectionHeader
                eyebrow="DEMO VIDEOS"
                title="交互视频演示"
                description="展示核心工作流、动效响应与实际产品运行画面。"
              />
              <div className="grid gap-6 md:grid-cols-2">
                {project.videos.map((video, idx) => {
                  const posterUrl = video.posterMediaId
                    ? `/api/v1/public/media/${video.posterMediaId}/display`
                    : undefined;
                  const directVideo = isDirectVideoUrl(video.url);
                  return (
                    <div
                      key={`${video.url}-${idx}`}
                      className="studio-card overflow-hidden rounded-3xl"
                    >
                      {directVideo ? (
                        <video
                          controls
                          preload="metadata"
                          poster={posterUrl}
                          className="aspect-video w-full bg-black object-cover"
                        >
                          <source src={video.url} />
                        </video>
                      ) : (
                        <div className="relative flex aspect-video flex-col items-center justify-center gap-3 bg-[var(--surface-elevated)] p-6 text-center">
                          {posterUrl ? (
                            <img
                              src={posterUrl}
                              alt={video.title}
                              className="absolute inset-0 h-full w-full object-cover opacity-35"
                            />
                          ) : null}
                          <div className="relative z-10 flex flex-col items-center gap-3">
                            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg">
                              <Film className="h-5 w-5" />
                            </span>
                            <a
                              href={video.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 rounded-full bg-card/90 px-4 py-2 text-xs font-semibold text-foreground ring-1 ring-[var(--border-strong)] hover:text-primary"
                            >
                              <span>打开外部演示视频</span>
                              <ExternalLink className="h-3.5 w-3.5" />
                            </a>
                          </div>
                        </div>
                      )}
                      <div className="space-y-1 border-t border-[var(--border-subtle)] p-5">
                        <h3 className="text-base font-semibold text-foreground">{video.title}</h3>
                        {video.caption ? (
                          <p className="text-xs leading-relaxed text-muted-foreground">
                            {video.caption}
                          </p>
                        ) : null}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          ) : null}

          {/* Optional Rich-Text Deep Dive */}
          {project.body ? (
            <section className="mx-auto max-w-3xl border-t border-[var(--border-subtle)] pt-12">
              <p className="mb-6 font-mono text-xs tracking-[0.18em] text-primary uppercase">
                ENGINEERING DEEP DIVE
              </p>
              <PublicTipTapRenderer body={project.body} />
            </section>
          ) : null}

          {/* Back to Projects & More Case Studies */}
          <div className="border-t border-[var(--border-subtle)] pt-12">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <Link
                href="/projects"
                className="inline-flex min-h-11 items-center gap-2 rounded-full border border-[var(--border-strong)] bg-card px-5 py-2.5 text-sm font-medium text-foreground transition-colors hover:bg-accent"
              >
                <ArrowLeft className="h-4 w-4" />
                <span>返回项目列表</span>
              </Link>
              <Link
                href="/contact"
                className="inline-flex min-h-11 items-center gap-2 rounded-full bg-primary px-6 py-2.5 text-sm font-semibold text-primary-foreground transition-all hover:brightness-105"
              >
                <span>讨论类似项目架构</span>
                <ArrowUpRight className="h-4 w-4" />
              </Link>
            </div>

            {moreProjects.length > 0 ? (
              <div className="mt-14 space-y-6">
                <h2 className="text-2xl font-semibold tracking-tight text-foreground">
                  继续探索其他项目
                </h2>
                <div className="grid gap-6 md:grid-cols-2">
                  {moreProjects.map((item) => (
                    <ProjectShowcaseCard key={item.slug} project={item} />
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        </div>
      </article>
    </>
  );
}
