import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowDown,
  ArrowRight,
  ArrowUpRight,
  Briefcase,
  Code2,
  FileText,
  GitPullRequest,
  GraduationCap,
  MapPin,
  Sparkles,
} from "lucide-react";
import { buildWebsiteAndPersonJsonLd, createPageMetadata } from "@psyduck/seo";
import {
  getPublicExperiencesData,
  getPublicPostsData,
  getPublicProfileData,
  getPublicProjectsData,
  getPublicSettingsData,
  getPublicSkillsData,
  getTrustedSiteUrl,
  isSiteEffectivelyIndexable,
} from "@/lib/server/public-api";
import {
  GsapCardStagger,
  GsapHeroEntrance,
  GsapScrollText,
} from "@/features/public/components/GsapAnimations";
import { JsonLdScript } from "@/features/public/components/JsonLdScript";
import { SpotlightCard } from "@/features/public/components/MotionPrimitives";
import {
  EmptyStateCard,
  PostShowcaseCard,
  ProjectShowcaseCard,
  SectionHeader,
} from "@/features/public/components/PublicPrimitives";
import { DeviceStoryOrchestrator } from "@/features/public/three/DeviceStoryOrchestrator";
import {
  RESUME_EDUCATION,
  RESUME_META,
  RESUME_OPEN_SOURCE,
  RESUME_STRENGTHS,
} from "@/features/public/data/resume-content";
import {
  DEFAULT_SITE_OG_IMAGE,
  FALLBACK_BRAND,
  formatExperiencePeriod,
  mergePublicLinks,
  resolveSiteName,
} from "@/features/public/lib/format";

export const revalidate = 300;

export async function generateMetadata(): Promise<Metadata> {
  const [settings, profile] = await Promise.all([
    getPublicSettingsData().catch(() => null),
    getPublicProfileData().catch(() => null),
  ]);
  const siteName = resolveSiteName(settings, profile);
  const title = profile?.headline ? `${siteName} — ${profile.headline}` : siteName;
  const description =
    settings?.siteDescription?.trim() ||
    profile?.bio?.slice(0, 160) ||
    FALLBACK_BRAND.siteDescription;

  return createPageMetadata({
    title,
    description,
    siteName,
    path: "/",
    siteUrl: getTrustedSiteUrl(),
    indexable: isSiteEffectivelyIndexable(settings),
    ogImage: settings?.defaultOgMedia ?? profile?.portrait ?? DEFAULT_SITE_OG_IMAGE,
  });
}

export default async function HomePage() {
  const [
    settings,
    profile,
    featuredProjectsResult,
    recentProjectsResult,
    skillsResult,
    experiencesResult,
    postsResult,
  ] = await Promise.all([
    getPublicSettingsData().catch(() => null),
    getPublicProfileData().catch(() => null),
    getPublicProjectsData({ featured: true, page: 1, pageSize: 7, noStore: false }),
    getPublicProjectsData({ page: 1, pageSize: 12, noStore: false }),
    getPublicSkillsData({ page: 1, pageSize: 50 }),
    getPublicExperiencesData(1, 4),
    getPublicPostsData({ page: 1, pageSize: 3, noStore: false }),
  ]);

  const siteName = resolveSiteName(settings, profile);
  const displayName = profile?.displayName?.trim() || FALLBACK_BRAND.displayName;
  const headline = profile?.headline?.trim() || FALLBACK_BRAND.headline;
  const bio = profile?.bio?.trim() || FALLBACK_BRAND.bio;
  const publicLinks = mergePublicLinks(profile, settings);

  // Prefer featured projects; fill with latest published projects so showcase is rich and accurate.
  const showcasedProjects =
    featuredProjectsResult.data.length > 0
      ? featuredProjectsResult.data
      : recentProjectsResult.data.slice(0, 7);

  const groupedSkills = new Map<string, typeof skillsResult.data>();
  for (const skill of skillsResult.data) {
    const existing = groupedSkills.get(skill.group) ?? [];
    existing.push(skill);
    groupedSkills.set(skill.group, existing);
  }
  const skillGroups = [...groupedSkills.entries()];

  const jsonLd = buildWebsiteAndPersonJsonLd({
    siteUrl: getTrustedSiteUrl(),
    siteName,
    siteDescription: settings?.siteDescription?.trim() || FALLBACK_BRAND.siteDescription,
    personName: displayName,
    jobTitle: profile?.headline ?? null,
    sameAs: publicLinks.map((l) => l.url),
    portraitUrl: profile?.portrait?.url ?? null,
  });

  const leadProject = showcasedProjects[0] ?? null;
  const secondaryProjects = showcasedProjects.slice(1, 7);
  const isResumeOwner = displayName === "林志";

  return (
    <>
      <JsonLdScript data={jsonLd} />

      {/* Section 1: Apple Keynote Studio Hero with GSAP Staggered Text Entrance */}
      <section className="studio-hero-ambient relative overflow-hidden border-b border-[var(--border-subtle)]">
        <div
          aria-hidden="true"
          className="studio-grid-pattern pointer-events-none absolute inset-0 opacity-60"
        />
        <GsapHeroEntrance className="relative mx-auto max-w-7xl px-4 pb-20 pt-20 sm:px-6 sm:pb-24 sm:pt-28 lg:px-8 lg:pb-28 lg:pt-32">
          <div className="max-w-5xl space-y-8">
            <div data-hero-item className="flex flex-wrap items-center gap-3">
              <span className="inline-flex items-center gap-2 rounded-full border border-[var(--border-strong)] bg-[var(--surface-glass-strong)] px-3.5 py-1.5 text-xs font-medium text-foreground shadow-xs">
                <span className="h-2 w-2 rounded-full bg-primary" aria-hidden="true" />
                <span>
                  {isResumeOwner
                    ? `${RESUME_META.yearsExperience}全栈研发 · ${RESUME_META.availability}`
                    : "个人工程作品集 · 开放技术交流"}
                </span>
              </span>
              {profile?.locationLabel ? (
                <span className="inline-flex items-center gap-1.5 font-mono text-xs text-muted-foreground">
                  <MapPin className="h-3.5 w-3.5 text-primary" />
                  <span>{isResumeOwner ? RESUME_META.location : profile.locationLabel}</span>
                </span>
              ) : null}
            </div>

            <div className="space-y-5">
              <h1 data-hero-item className="display-hero text-foreground">
                {displayName}
              </h1>
              <p
                data-hero-item
                className="max-w-3xl text-balance text-xl font-medium tracking-tight text-foreground/90 sm:text-2xl lg:text-3xl"
              >
                {headline}
              </p>
              <p
                data-hero-item
                className="max-w-2xl text-base leading-relaxed text-muted-foreground sm:text-lg"
              >
                {bio}
              </p>
            </div>

            <div data-hero-item className="flex flex-wrap items-center gap-3.5 pt-2">
              <Link
                href="/projects"
                className="inline-flex min-h-12 items-center gap-2 rounded-full bg-primary px-7 py-3 text-sm font-semibold text-primary-foreground shadow-sm transition-all duration-200 hover:brightness-105"
              >
                <span>浏览精选案例</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/resume"
                className="inline-flex min-h-12 items-center gap-2 rounded-full border border-[var(--border-strong)] bg-card/85 px-7 py-3 text-sm font-medium text-foreground transition-colors duration-200 hover:bg-accent"
              >
                <FileText className="h-4 w-4 text-primary" />
                <span>阅读在线简历</span>
              </Link>
              <Link
                href="/about"
                className="inline-flex min-h-12 items-center gap-1.5 px-4 py-3 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
              >
                <span>了解更多</span>
                <ArrowUpRight className="h-4 w-4" />
              </Link>
            </div>
          </div>

          {/* Live published metrics bar */}
          <div
            data-hero-item
            className="mt-16 grid grid-cols-2 gap-4 border-t border-[var(--border-subtle)] pt-8 sm:grid-cols-4"
          >
            <div className="space-y-1">
              <p className="font-mono text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
                {isResumeOwner
                  ? RESUME_META.yearsExperience
                  : recentProjectsResult.pagination.total}
              </p>
              <p className="text-xs text-muted-foreground">
                {isResumeOwner ? "全栈与多端研发经验" : "公开工程案例"}
              </p>
            </div>
            <div className="space-y-1">
              <p className="font-mono text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
                {isResumeOwner ? RESUME_META.userScale : postsResult.pagination.total}
              </p>
              <p className="text-xs text-muted-foreground">
                {isResumeOwner ? "用户规模核心链路" : "技术深度文章"}
              </p>
            </div>
            <div className="space-y-1">
              <p className="font-mono text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
                {recentProjectsResult.pagination.total}
              </p>
              <p className="text-xs text-muted-foreground">代表全栈工程项目</p>
            </div>
            <div className="space-y-1">
              <p className="font-mono text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
                {skillGroups.length > 0 ? skillGroups.length : skillsResult.pagination.total}
              </p>
              <p className="text-xs text-muted-foreground">核心技术栈能力域</p>
            </div>
          </div>

          <div
            data-hero-item
            className="mt-10 flex items-center gap-2 font-mono text-[11px] tracking-[0.16em] text-muted-foreground uppercase"
          >
            <ArrowDown className="h-3.5 w-3.5 animate-bounce text-primary" />
            <span>向下滚动，探索精选工程作品</span>
          </div>
        </GsapHeroEntrance>
      </section>

      {/* Section 2: Lazy-Loaded Three.js + R3F + Drei + GSAP ScrollTrigger 3D Hardware Story */}
      <DeviceStoryOrchestrator projects={showcasedProjects} ownerName={displayName} />

      {/* Section 3: Featured Projects Showcase with GSAP Card Stagger */}
      <section
        id="featured-projects"
        className="mx-auto max-w-7xl scroll-mt-24 px-4 py-20 sm:px-6 lg:px-8"
      >
        <GsapScrollText>
          <SectionHeader
            eyebrow="SELECTED WORK"
            title="代表项目与架构案例"
            description="每一个项目均拆解真实业务背景、职责边界、系统架构、技术取舍与可验证结果。"
            action={
              <Link
                href="/projects"
                className="inline-flex min-h-11 items-center gap-2 rounded-full border border-[var(--border-strong)] bg-card px-5 py-2.5 text-sm font-medium text-foreground transition-colors hover:bg-accent"
              >
                <span>查看全部项目</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
            }
          />
        </GsapScrollText>

        <div className="mt-12 space-y-6">
          {leadProject ? (
            <GsapCardStagger className="space-y-6">
              <div data-gsap-card>
                <ProjectShowcaseCard project={leadProject} featuredLayout priority />
              </div>

              {secondaryProjects.length > 0 ? (
                <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
                  {secondaryProjects.map((project) => (
                    <div key={project.slug} data-gsap-card>
                      <ProjectShowcaseCard project={project} />
                    </div>
                  ))}
                </div>
              ) : null}
            </GsapCardStagger>
          ) : (
            <EmptyStateCard
              eyebrow="PORTFOLIO"
              title="暂无公开发布的项目案例"
              description="当前尚未在 CMS 中发布公开项目。发布审核通过后，精选案例会自动展示在这里。"
              action={
                <Link
                  href="/contact"
                  className="inline-flex min-h-11 items-center rounded-full bg-primary px-6 py-2.5 text-sm font-semibold text-primary-foreground"
                >
                  联系交流项目细节
                </Link>
              }
            />
          )}
        </div>
      </section>

      {/* Section 4: Engineering Capabilities Bento Matrix */}
      <section className="border-y border-[var(--border-subtle)] bg-[var(--surface-elevated)] py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <GsapScrollText>
            <SectionHeader
              eyebrow="CAPABILITIES"
              title="核心技术栈与工程能力"
              description="围绕全栈系统架构、前端交互体验、数据可靠性与交付工程化的实战能力矩阵。"
              action={
                <Link
                  href="/about"
                  className="inline-flex min-h-11 items-center gap-2 rounded-full border border-[var(--border-strong)] bg-card px-5 py-2.5 text-sm font-medium text-foreground transition-colors hover:bg-accent"
                >
                  <span>了解个人背景</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
              }
            />
          </GsapScrollText>

          {isResumeOwner ? (
            <GsapCardStagger className="mt-10 grid gap-4 md:grid-cols-2">
              {RESUME_STRENGTHS.map((item) => (
                <div key={item.index} data-gsap-card>
                  <SpotlightCard className="h-full rounded-3xl p-6">
                    <div className="relative z-10 space-y-2.5">
                      <span className="font-mono text-xs font-medium text-primary">
                        {item.index} · CORE ADVANTAGE
                      </span>
                      <h3 className="text-lg font-semibold tracking-tight text-foreground">
                        {item.title}
                      </h3>
                      <p className="text-sm leading-relaxed text-muted-foreground">
                        {item.description}
                      </p>
                    </div>
                  </SpotlightCard>
                </div>
              ))}
            </GsapCardStagger>
          ) : null}

          {skillGroups.length > 0 ? (
            <GsapCardStagger className="mt-12 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              {skillGroups.map(([groupName, groupSkills], idx) => (
                <div
                  key={groupName}
                  data-gsap-card
                  className={
                    skillGroups.length === 5 && idx === 4
                      ? "md:col-span-2 lg:col-span-2"
                      : undefined
                  }
                >
                  <SpotlightCard className="flex h-full flex-col justify-between rounded-3xl p-6 sm:p-7">
                    <div className="relative z-10 space-y-5">
                      <div className="flex items-center justify-between">
                        <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-primary">
                          <Code2 className="h-4 w-4" />
                        </span>
                        <span className="font-mono text-xs text-muted-foreground">
                          {String(idx + 1).padStart(2, "0")}
                        </span>
                      </div>

                      <h3 className="text-lg font-semibold tracking-tight text-foreground">
                        {groupName}
                      </h3>

                      <ul className="space-y-3">
                        {groupSkills.map((skill) => (
                          <li
                            key={skill.slug}
                            className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3.5 py-2.5"
                          >
                            <p className="text-sm font-medium text-foreground">{skill.name}</p>
                            {skill.description ? (
                              <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                                {skill.description}
                              </p>
                            ) : null}
                          </li>
                        ))}
                      </ul>
                    </div>
                  </SpotlightCard>
                </div>
              ))}
            </GsapCardStagger>
          ) : (
            <div className="mt-12">
              <EmptyStateCard
                eyebrow="SKILLS"
                title="技能矩阵待发布"
                description="在管理后台发布技能条目后，系统会自动按技术领域分组生成能力矩阵。"
              />
            </div>
          )}
        </div>
      </section>

      {/* Section 5: Selected Experience Timeline */}
      <section className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
        <GsapScrollText>
          <SectionHeader
            eyebrow="EXPERIENCE"
            title="工作经历与关键里程碑"
            description="按时间逆序呈现公开履历与核心职责亮点，完整信息可查阅在线简历。"
            action={
              <Link
                href="/resume"
                className="inline-flex min-h-11 items-center gap-2 rounded-full border border-[var(--border-strong)] bg-card px-5 py-2.5 text-sm font-medium text-foreground transition-colors hover:bg-accent"
              >
                <span>查看完整简历</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
            }
          />
        </GsapScrollText>

        {experiencesResult.data.length > 0 ? (
          <GsapCardStagger className="mt-12 space-y-4">
            {experiencesResult.data.map((exp) => (
              <div key={exp.slug} data-gsap-card>
                <SpotlightCard className="rounded-3xl p-6 sm:p-8">
                  <div className="relative z-10 grid gap-6 lg:grid-cols-12">
                    <div className="space-y-2 lg:col-span-4">
                      <p className="inline-flex items-center gap-2 font-mono text-xs text-primary">
                        <Briefcase className="h-3.5 w-3.5" />
                        <span>{formatExperiencePeriod(exp.startDate, exp.endDate)}</span>
                      </p>
                      <h3 className="text-xl font-semibold tracking-tight text-foreground">
                        {exp.organizationName}
                      </h3>
                      <p className="text-sm font-medium text-muted-foreground">{exp.jobTitle}</p>
                    </div>

                    <div className="lg:col-span-8">
                      {exp.highlights.length > 0 ? (
                        <ul className="space-y-2.5 text-sm leading-relaxed text-muted-foreground">
                          {exp.highlights.map((item, i) => (
                            <li key={i} className="flex gap-3">
                              <span
                                aria-hidden="true"
                                className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-primary"
                              />
                              <span>{item}</span>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="text-sm text-muted-foreground">
                          负责核心研发与工程架构落地。
                        </p>
                      )}
                    </div>
                  </div>
                </SpotlightCard>
              </div>
            ))}
          </GsapCardStagger>
        ) : (
          <div className="mt-12">
            <EmptyStateCard
              eyebrow="TIMELINE"
              title="工作经历尚未公开发布"
              description="可在后台管理系统中录入工作履历并完成发布审核。"
            />
          </div>
        )}
        {isResumeOwner ? (
          <div className="mt-6 grid gap-5 lg:grid-cols-12">
            {RESUME_OPEN_SOURCE.map((item) => (
              <div key={item.repo} className="lg:col-span-7">
                <SpotlightCard className="h-full rounded-3xl p-6 sm:p-7">
                  <div className="relative z-10 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="inline-flex items-center gap-2 font-mono text-xs text-primary">
                        <GitPullRequest className="h-4 w-4" />
                        <span>开源贡献 · OPEN SOURCE</span>
                      </p>
                      <span className="rounded-full bg-primary/15 px-2.5 py-0.5 font-mono text-[11px] font-medium text-primary">
                        {item.starsLabel}
                      </span>
                    </div>
                    <h3 className="text-lg font-semibold text-foreground">
                      <a
                        href={item.repoUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 hover:text-primary"
                      >
                        <span>{item.repo}</span>
                        <ArrowUpRight className="h-4 w-4 text-muted-foreground" />
                      </a>
                    </h3>
                    <p className="text-sm leading-relaxed text-muted-foreground">{item.summary}</p>
                    <div className="flex flex-wrap gap-2 pt-1">
                      {item.prs.map((pr) => (
                        <a
                          key={pr.url}
                          href={pr.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-2.5 py-0.5 font-mono text-[11px] text-primary hover:border-primary/50"
                        >
                          <span>{pr.label}</span>
                          <ArrowUpRight className="h-3 w-3" />
                        </a>
                      ))}
                    </div>
                  </div>
                </SpotlightCard>
              </div>
            ))}

            <div className="lg:col-span-5">
              <SpotlightCard className="flex h-full flex-col justify-between rounded-3xl p-6 sm:p-7">
                <div className="relative z-10 space-y-1.5">
                  <p className="inline-flex items-center gap-2 font-mono text-xs text-primary">
                    <GraduationCap className="h-4 w-4" />
                    <span>教育经历 · EDUCATION</span>
                  </p>
                  <h3 className="text-lg font-semibold text-foreground">
                    {RESUME_EDUCATION.school} · {RESUME_EDUCATION.major}
                  </h3>
                  <p className="text-sm text-muted-foreground">
                    {RESUME_EDUCATION.degree} · {RESUME_EDUCATION.location}
                  </p>
                </div>
                <span className="relative z-10 mt-4 font-mono text-xs text-muted-foreground">
                  {RESUME_EDUCATION.period}
                </span>
              </SpotlightCard>
            </div>
          </div>
        ) : null}
      </section>

      {/* Section 6: Latest Technical Writing */}
      <section className="border-t border-[var(--border-subtle)] py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <GsapScrollText>
            <SectionHeader
              eyebrow="TECHNICAL WRITING"
              title="最新技术文章与工程复盘"
              description="记录全栈架构、性能优化、前端渲染管线与真实工程踩坑总结。"
              action={
                <Link
                  href="/blog"
                  className="inline-flex min-h-11 items-center gap-2 rounded-full border border-[var(--border-strong)] bg-card px-5 py-2.5 text-sm font-medium text-foreground transition-colors hover:bg-accent"
                >
                  <span>进入技术博客</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
              }
            />
          </GsapScrollText>

          <div className="mt-12">
            {postsResult.data.length > 0 ? (
              <GsapCardStagger className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
                {postsResult.data.map((post, idx) => (
                  <div
                    key={post.slug}
                    data-gsap-card
                    className={
                      postsResult.data.length === 3 && idx === 2
                        ? "md:col-span-2 lg:col-span-1"
                        : undefined
                    }
                  >
                    <PostShowcaseCard post={post} />
                  </div>
                ))}
              </GsapCardStagger>
            ) : (
              <EmptyStateCard
                eyebrow="BLOG"
                title="暂无公开发布的技术文章"
                description="作者正在整理技术写作与工程复盘，发布后将在此同步展示。"
              />
            )}
          </div>
        </div>
      </section>

      {/* Section 7: Closing Studio CTA */}
      <section className="mx-auto max-w-7xl px-4 pt-6 sm:px-6 lg:px-8">
        <GsapScrollText>
          <div className="studio-card studio-hero-ambient relative overflow-hidden rounded-[2rem] p-8 sm:p-12 lg:p-16">
            <div className="relative z-10 flex flex-col gap-8 lg:flex-row lg:items-end lg:justify-between">
              <div className="max-w-2xl space-y-4">
                <p className="inline-flex items-center gap-2 font-mono text-xs tracking-[0.18em] text-primary uppercase">
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>GET IN TOUCH</span>
                </p>
                <h2 className="display-section text-foreground">
                  探讨技术架构、产品合作或职业机会？
                </h2>
                <p className="text-base leading-relaxed text-muted-foreground">
                  欢迎通过站内联系表单直接留言，或经由已验证的公开邮箱与社交主页取得联系。
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <Link
                  href="/contact"
                  className="inline-flex min-h-12 items-center gap-2 rounded-full bg-primary px-7 py-3 text-sm font-semibold text-primary-foreground transition-all hover:brightness-105"
                >
                  <span>前往联系页面</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  href="/resume"
                  className="inline-flex min-h-12 items-center gap-2 rounded-full border border-[var(--border-strong)] bg-card px-6 py-3 text-sm font-medium text-foreground transition-colors hover:bg-accent"
                >
                  <span>查看在线简历</span>
                </Link>
              </div>
            </div>
          </div>
        </GsapScrollText>
      </section>
    </>
  );
}
