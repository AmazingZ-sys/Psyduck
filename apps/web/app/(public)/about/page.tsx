import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  Briefcase,
  Code2,
  FileText,
  GitPullRequest,
  GraduationCap,
  Mail,
  MapPin,
} from "lucide-react";
import { buildBreadcrumbJsonLd, buildProfilePageJsonLd, createPageMetadata } from "@psyduck/seo";
import {
  getPublicExperiencesData,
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
  BreadcrumbNav,
  EmptyStateCard,
  ProjectShowcaseCard,
  SectionHeader,
} from "@/features/public/components/PublicPrimitives";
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
  getInitials,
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
  const displayName = profile?.displayName?.trim() || siteName;
  const description =
    profile?.bio?.slice(0, 160) ||
    profile?.headline ||
    settings?.siteDescription ||
    FALLBACK_BRAND.siteDescription;

  return createPageMetadata({
    title: `关于我 · ${displayName}`,
    description,
    siteName,
    path: "/about",
    siteUrl: getTrustedSiteUrl(),
    indexable: isSiteEffectivelyIndexable(settings),
    ogType: "profile",
    ogImage: profile?.portrait ?? settings?.defaultOgMedia ?? DEFAULT_SITE_OG_IMAGE,
  });
}

export default async function AboutPage() {
  const [settings, profile, experiencesResult, skillsResult, projectsResult] = await Promise.all([
    getPublicSettingsData().catch(() => null),
    getPublicProfileData().catch(() => null),
    getPublicExperiencesData(1, 50),
    getPublicSkillsData({ page: 1, pageSize: 50 }),
    getPublicProjectsData({ page: 1, pageSize: 4, noStore: false }),
  ]);

  const siteUrl = getTrustedSiteUrl();
  const displayName = profile?.displayName?.trim() || FALLBACK_BRAND.displayName;
  const headline = profile?.headline?.trim() || FALLBACK_BRAND.headline;
  const bio = profile?.bio?.trim() || FALLBACK_BRAND.bio;
  const links = mergePublicLinks(profile, settings);
  const isResumeOwner = displayName === "林志";

  const groupedSkills = new Map<string, typeof skillsResult.data>();
  for (const skill of skillsResult.data) {
    const list = groupedSkills.get(skill.group) ?? [];
    list.push(skill);
    groupedSkills.set(skill.group, list);
  }
  const skillGroups = [...groupedSkills.entries()];

  const profileJsonLd = buildProfilePageJsonLd({
    siteUrl,
    pagePath: "/about",
    pageName: `关于 ${displayName}`,
    personName: displayName,
    jobTitle: profile?.headline ?? null,
    description: bio.slice(0, 260),
    sameAs: links.map((item) => item.url),
    portraitUrl: profile?.portrait?.url ?? null,
  });

  const breadcrumbJsonLd = buildBreadcrumbJsonLd(siteUrl, [
    { name: "首页", path: "/" },
    { name: "关于我", path: "/about" },
  ]);

  return (
    <>
      <JsonLdScript data={profileJsonLd} />
      <JsonLdScript data={breadcrumbJsonLd} />

      {/* Editorial Profile Hero */}
      <section className="studio-hero-ambient border-b border-[var(--border-subtle)]">
        <GsapHeroEntrance className="mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-20 lg:px-8">
          <BreadcrumbNav items={[{ name: "首页", href: "/" }, { name: "关于我" }]} />

          <div className="grid items-start gap-12 lg:grid-cols-12">
            <div className="space-y-6 lg:col-span-8">
              <p
                data-hero-item
                className="font-mono text-xs font-medium tracking-[0.18em] text-primary uppercase"
              >
                ABOUT · PROFILE
              </p>
              <h1 data-hero-item className="display-hero text-foreground">
                {displayName}
              </h1>
              <p
                data-hero-item
                className="text-xl font-medium tracking-tight text-foreground/90 sm:text-2xl"
              >
                {headline}
              </p>

              <div
                data-hero-item
                className="max-w-3xl space-y-4 text-base leading-[1.82] text-muted-foreground sm:text-lg"
              >
                {bio.split(/\n+/).map((paragraph, idx) => (
                  <p key={idx}>{paragraph}</p>
                ))}
              </div>

              <div data-hero-item className="flex flex-wrap items-center gap-3 pt-2">
                <Link
                  href="/resume"
                  className="inline-flex min-h-11 items-center gap-2 rounded-full bg-primary px-6 py-2.5 text-sm font-semibold text-primary-foreground transition-all hover:brightness-105"
                >
                  <FileText className="h-4 w-4" />
                  <span>阅读在线简历</span>
                </Link>
                <Link
                  href="/contact"
                  className="inline-flex min-h-11 items-center gap-2 rounded-full border border-[var(--border-strong)] bg-card px-6 py-2.5 text-sm font-medium text-foreground transition-colors hover:bg-accent"
                >
                  <Mail className="h-4 w-4 text-primary" />
                  <span>联系我</span>
                </Link>
              </div>
            </div>

            {/* Portrait & Quick Facts Card */}
            <div className="lg:col-span-4">
              <SpotlightCard className="overflow-hidden rounded-3xl p-6">
                <div className="relative z-10 space-y-6">
                  {profile?.portrait ? (
                    <div className="aspect-[4/4] overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)]">
                      <img
                        src={profile.portrait.url}
                        alt={profile.portrait.altText || `${displayName} 个人肖像`}
                        width={profile.portrait.width ?? 640}
                        height={profile.portrait.height ?? 640}
                        loading="eager"
                        decoding="async"
                        className="h-full w-full object-cover"
                      />
                    </div>
                  ) : (
                    <div
                      aria-hidden="true"
                      className="relative overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[#0c1118] p-5 text-white"
                    >
                      <div
                        className="pointer-events-none absolute inset-0 opacity-85"
                        style={{
                          backgroundImage:
                            "radial-gradient(circle at 20% 20%, rgba(83, 231, 195, 0.22), transparent 55%), radial-gradient(circle at 85% 85%, rgba(96, 152, 255, 0.18), transparent 55%)",
                        }}
                      />
                      <div
                        className="pointer-events-none absolute inset-0 opacity-30"
                        style={{
                          backgroundImage:
                            "linear-gradient(to right, rgba(255,255,255,0.06) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.06) 1px, transparent 1px)",
                          backgroundSize: "24px 24px",
                        }}
                      />
                      <div className="relative z-10 space-y-4">
                        <div className="flex items-center justify-between">
                          <span className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#53e7c3]/40 bg-[#53e7c3]/12 font-mono text-base font-semibold tracking-tight text-[#53e7c3]">
                            {getInitials(displayName)}
                          </span>
                          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.05] px-2.5 py-1 font-mono text-[10px] text-[#53e7c3]">
                            <span className="h-1.5 w-1.5 rounded-full bg-[#53e7c3]" />
                            <span>FULL-STACK · AI</span>
                          </span>
                        </div>
                        <div className="grid grid-cols-3 gap-2 border-t border-white/10 pt-3.5 text-center">
                          <div className="rounded-xl bg-white/[0.04] px-2 py-2">
                            <p className="font-mono text-sm font-semibold text-white">
                              {RESUME_META.yearsExperience}
                            </p>
                            <p className="mt-0.5 text-[10px] text-white/60">工程经验</p>
                          </div>
                          <div className="rounded-xl bg-white/[0.04] px-2 py-2">
                            <p className="font-mono text-sm font-semibold text-white">10M+</p>
                            <p className="mt-0.5 text-[10px] text-white/60">服务用户</p>
                          </div>
                          <div className="rounded-xl bg-white/[0.04] px-2 py-2">
                            <p className="font-mono text-sm font-semibold text-[#53e7c3]">4 PRs</p>
                            <p className="mt-0.5 text-[10px] text-white/60">14k★ 合并</p>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  <dl className="space-y-3 text-sm">
                    {profile?.locationLabel ? (
                      <div className="flex items-center justify-between gap-4 border-b border-[var(--border-subtle)] pb-3">
                        <dt className="inline-flex items-center gap-1.5 text-muted-foreground">
                          <MapPin className="h-3.5 w-3.5 text-primary" />
                          <span>所在地</span>
                        </dt>
                        <dd className="font-medium text-foreground">{profile.locationLabel}</dd>
                      </div>
                    ) : null}

                    {profile?.publicEmail ? (
                      <div className="flex items-center justify-between gap-4 border-b border-[var(--border-subtle)] pb-3">
                        <dt className="text-muted-foreground">公开邮箱</dt>
                        <dd className="truncate font-mono text-xs text-foreground">
                          <a
                            href={`mailto:${profile.publicEmail}`}
                            className="hover:text-primary hover:underline"
                          >
                            {profile.publicEmail}
                          </a>
                        </dd>
                      </div>
                    ) : null}

                    <div className="flex items-center justify-between gap-4">
                      <dt className="text-muted-foreground">技术方向</dt>
                      <dd className="font-mono text-xs text-foreground">
                        {skillGroups.length > 0 ? `${skillGroups.length} 个核心领域` : "全栈工程"}
                      </dd>
                    </div>
                  </dl>

                  {links.length > 0 ? (
                    <div className="flex flex-wrap gap-2 pt-1">
                      {links.map((link) => (
                        <a
                          key={link.url}
                          href={link.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3.5 py-1.5 text-xs font-medium text-foreground transition-colors hover:border-[var(--border-strong)] hover:text-primary"
                        >
                          <span>{link.label}</span>
                          <ArrowUpRight className="h-3.5 w-3.5" />
                        </a>
                      ))}
                    </div>
                  ) : null}
                </div>
              </SpotlightCard>
            </div>
          </div>
        </GsapHeroEntrance>
      </section>

      {/* Core Personal Strengths & Education (Resume Owner) */}
      {isResumeOwner ? (
        <section className="border-b border-[var(--border-subtle)] bg-[var(--surface-elevated)] py-16">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <GsapScrollText>
              <SectionHeader
                eyebrow="CORE STRENGTHS"
                title="核心个人优势与教育背景"
                description="覆盖 Web 全栈、多端跨平台架构、Node.js / Python 闭环工程与 AI Agent 落地的核心竞争力。"
              />
            </GsapScrollText>

            <GsapCardStagger className="mt-10 grid gap-5 md:grid-cols-2">
              {RESUME_STRENGTHS.map((item) => (
                <div key={item.index} data-gsap-card>
                  <SpotlightCard className="h-full rounded-3xl p-6">
                    <div className="relative z-10 space-y-2.5">
                      <span className="font-mono text-xs font-medium text-primary">
                        {item.index} · ADVANTAGE
                      </span>
                      <h3 className="text-lg font-semibold text-foreground">{item.title}</h3>
                      <p className="text-sm leading-relaxed text-muted-foreground">
                        {item.description}
                      </p>
                    </div>
                  </SpotlightCard>
                </div>
              ))}
            </GsapCardStagger>

            <div className="mt-6 grid gap-5 lg:grid-cols-12">
              {RESUME_OPEN_SOURCE.map((item) => (
                <div key={item.repo} className="lg:col-span-7">
                  <SpotlightCard className="h-full rounded-3xl p-6 sm:p-7">
                    <div className="relative z-10 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="inline-flex items-center gap-2 font-mono text-xs text-primary">
                          <GitPullRequest className="h-4 w-4" />
                          <span>OPEN SOURCE · 开源贡献</span>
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
                      <p className="text-sm leading-relaxed text-muted-foreground">
                        {item.summary}
                      </p>
                      <div className="flex flex-wrap gap-2 pt-1">
                        {item.prs.map((pr) => (
                          <a
                            key={pr.url}
                            href={pr.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-1 font-mono text-[11px] text-primary transition-colors hover:border-primary/50"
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
                  <div className="relative z-10 space-y-2">
                    <p className="inline-flex items-center gap-2 font-mono text-xs text-primary">
                      <GraduationCap className="h-4 w-4" />
                      <span>EDUCATION · 教育经历</span>
                    </p>
                    <h3 className="text-lg font-semibold text-foreground">
                      {RESUME_EDUCATION.school}
                    </h3>
                    <p className="text-sm font-medium text-foreground/85">
                      {RESUME_EDUCATION.major}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      {RESUME_EDUCATION.degree} · {RESUME_EDUCATION.location}
                    </p>
                  </div>
                  <p className="relative z-10 mt-4 font-mono text-xs text-muted-foreground">
                    {RESUME_EDUCATION.period}
                  </p>
                </SpotlightCard>
              </div>
            </div>
          </div>
        </section>
      ) : null}

      {/* Full Experience Timeline */}
      <section className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
        <GsapScrollText>
          <SectionHeader
            eyebrow="CAREER TIMELINE"
            title="工作经历与工程演进"
            description="完整的时间线记录所负责的系统架构、产品交付与团队工程实践。"
          />
        </GsapScrollText>

        <div className="mt-12">
          {experiencesResult.data.length > 0 ? (
            <GsapCardStagger>
              <ol className="relative space-y-6 border-l border-[var(--border-strong)] pl-6 sm:pl-8">
                {experiencesResult.data.map((exp) => (
                  <li key={exp.slug} data-gsap-card className="relative">
                    <span
                      aria-hidden="true"
                      className="absolute -left-[31px] top-7 h-3 w-3 rounded-full border-2 border-background bg-primary sm:-left-[39px]"
                    />
                    <SpotlightCard className="rounded-3xl p-6 sm:p-8">
                      <div className="relative z-10 space-y-4">
                        <div className="flex flex-wrap items-baseline justify-between gap-3">
                          <div>
                            <h3 className="text-xl font-semibold tracking-tight text-foreground">
                              {exp.organizationName}
                            </h3>
                            <p className="mt-1 text-sm font-medium text-muted-foreground">
                              {exp.jobTitle}
                            </p>
                          </div>
                          <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-1 font-mono text-xs text-primary">
                            <Briefcase className="h-3 w-3" />
                            {formatExperiencePeriod(exp.startDate, exp.endDate)}
                          </span>
                        </div>

                        {exp.highlights.length > 0 ? (
                          <ul className="space-y-2.5 text-sm leading-relaxed text-muted-foreground">
                            {exp.highlights.map((bullet, i) => (
                              <li key={i} className="flex gap-3">
                                <span
                                  aria-hidden="true"
                                  className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-primary"
                                />
                                <span>{bullet}</span>
                              </li>
                            ))}
                          </ul>
                        ) : null}
                      </div>
                    </SpotlightCard>
                  </li>
                ))}
              </ol>
            </GsapCardStagger>
          ) : (
            <EmptyStateCard
              eyebrow="EXPERIENCE"
              title="暂无已发布的工作经历"
              description="通过管理后台添加并发布工作经历后，这里会按时间线自动渲染。"
            />
          )}
        </div>
      </section>

      {/* Skill Groups Architecture */}
      <section className="border-y border-[var(--border-subtle)] bg-[var(--surface-elevated)] py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <GsapScrollText>
            <SectionHeader
              eyebrow="SKILL ARCHITECTURE"
              title="技术栈与能力分组"
              description="按工程域归类的主力语言、框架、基础设施与实践能力。"
            />
          </GsapScrollText>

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
                  <SpotlightCard className="h-full rounded-3xl p-6">
                    <div className="relative z-10 space-y-4">
                      <div className="flex items-center gap-2.5">
                        <Code2 className="h-4 w-4 text-primary" />
                        <h3 className="text-base font-semibold text-foreground">{groupName}</h3>
                      </div>
                      <ul className="space-y-2.5">
                        {groupSkills.map((skill) => (
                          <li
                            key={skill.slug}
                            className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3"
                          >
                            <p className="text-sm font-medium text-foreground">{skill.name}</p>
                            {skill.description ? (
                              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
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
                title="暂无已发布的技能记录"
                description="在管理后台发布技能条目后将自动生成分组能力展示。"
              />
            </div>
          )}
        </div>
      </section>

      {/* Related Projects */}
      <section className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
        <GsapScrollText>
          <SectionHeader
            eyebrow="RELATED PROJECTS"
            title="关联代表作品"
            description="结合上述工程背景与技能体系落地的部分精选案例。"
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

        <div className="mt-12">
          {projectsResult.data.length > 0 ? (
            <GsapCardStagger className="grid gap-6 md:grid-cols-2">
              {projectsResult.data.map((project) => (
                <div key={project.slug} data-gsap-card>
                  <ProjectShowcaseCard project={project} />
                </div>
              ))}
            </GsapCardStagger>
          ) : (
            <EmptyStateCard
              eyebrow="PROJECTS"
              title="暂无关联公开项目"
              description="发布项目案例后将自动出现在这里。"
            />
          )}
        </div>
      </section>
    </>
  );
}
