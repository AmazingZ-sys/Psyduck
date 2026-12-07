import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  Download,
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
import { JsonLdScript } from "@/features/public/components/JsonLdScript";
import { PrintResumeButton } from "@/features/public/components/MotionPrimitives";
import { BreadcrumbNav, EmptyStateCard } from "@/features/public/components/PublicPrimitives";
import {
  RESUME_EDUCATION,
  RESUME_OPEN_SOURCE,
  RESUME_PUBLIC_PDF_PATH,
  RESUME_STRENGTHS,
} from "@/features/public/data/resume-content";
import {
  DEFAULT_SITE_OG_IMAGE,
  FALLBACK_BRAND,
  formatExperiencePeriod,
  formatIsoDate,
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

  return createPageMetadata({
    title: `在线简历 · ${displayName}`,
    description: profile?.headline
      ? `${displayName} — ${profile.headline}。完整工作履历、工程项目经历与核心技术栈。`
      : `${displayName} 的在线工程简历与 PDF 下载入口。`,
    siteName,
    path: "/resume",
    siteUrl: getTrustedSiteUrl(),
    indexable: isSiteEffectivelyIndexable(settings),
    ogType: "profile",
    ogImage: profile?.portrait ?? settings?.defaultOgMedia ?? DEFAULT_SITE_OG_IMAGE,
  });
}

export default async function ResumePage() {
  const [settings, profile, experiencesResult, skillsResult, projectsResult] = await Promise.all([
    getPublicSettingsData().catch(() => null),
    getPublicProfileData().catch(() => null),
    getPublicExperiencesData(1, 50),
    getPublicSkillsData({ page: 1, pageSize: 50 }),
    getPublicProjectsData({ page: 1, pageSize: 10, noStore: false }),
  ]);

  const siteUrl = getTrustedSiteUrl();
  const displayName = profile?.displayName?.trim() || FALLBACK_BRAND.displayName;
  const headline = profile?.headline?.trim() || FALLBACK_BRAND.headline;
  const links = mergePublicLinks(profile, settings);
  const isResumeOwner = displayName === "林志";
  const pdfDownloadUrl = profile?.resumePdf?.url ?? (isResumeOwner ? RESUME_PUBLIC_PDF_PATH : null);
  const resumeProjects = isResumeOwner ? projectsResult.data.slice(0, 5) : projectsResult.data;
  const totalProjectsCount = projectsResult.pagination.total;

  const groupedSkills = new Map<string, typeof skillsResult.data>();
  for (const skill of skillsResult.data) {
    const existing = groupedSkills.get(skill.group) ?? [];
    existing.push(skill);
    groupedSkills.set(skill.group, existing);
  }
  const skillGroups = [...groupedSkills.entries()];

  const hasContent = Boolean(
    profile ||
    experiencesResult.data.length > 0 ||
    skillsResult.data.length > 0 ||
    projectsResult.data.length > 0,
  );

  const profileJsonLd = buildProfilePageJsonLd({
    siteUrl,
    pagePath: "/resume",
    pageName: `在线简历 · ${displayName}`,
    personName: displayName,
    jobTitle: profile?.headline ?? null,
    description: profile?.bio?.slice(0, 240) ?? null,
    sameAs: links.map((l) => l.url),
    portraitUrl: profile?.portrait?.url ?? null,
  });

  const breadcrumbJsonLd = buildBreadcrumbJsonLd(siteUrl, [
    { name: "首页", path: "/" },
    { name: "在线简历", path: "/resume" },
  ]);

  return (
    <>
      <JsonLdScript data={profileJsonLd} />
      <JsonLdScript data={breadcrumbJsonLd} />

      <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
        <div className="no-print">
          <BreadcrumbNav items={[{ name: "首页", href: "/" }, { name: "在线简历" }]} />

          <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="font-mono text-xs font-medium tracking-[0.18em] text-primary uppercase">
                CURRICULUM VITAE
              </p>
              <p className="mt-1 text-sm text-muted-foreground">
                支持网页在线阅读、直接打印排版，以及已审核公开 PDF 版本下载。
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              {pdfDownloadUrl ? (
                <a
                  href={pdfDownloadUrl}
                  download={isResumeOwner ? "林志-全栈开发工程师简历.pdf" : true}
                  className="inline-flex min-h-11 items-center gap-2 rounded-full bg-primary px-6 py-2.5 text-sm font-semibold text-primary-foreground transition-all hover:brightness-105"
                >
                  <Download className="h-4 w-4" />
                  <span>下载简历 PDF</span>
                </a>
              ) : null}
              <PrintResumeButton />
            </div>
          </div>
        </div>

        {hasContent ? (
          <article className="resume-sheet studio-card rounded-[2rem] p-6 sm:p-10 lg:p-14">
            {/* Resume Header */}
            <header className="border-b border-[var(--border-subtle)] pb-8">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="space-y-2">
                  <h1 className="text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
                    {displayName}
                  </h1>
                  <p className="text-base font-medium text-primary sm:text-lg">{headline}</p>
                </div>

                {profile?.updatedAt ? (
                  <p className="font-mono text-xs text-muted-foreground">
                    更新于{" "}
                    <time dateTime={profile.updatedAt}>{formatIsoDate(profile.updatedAt)}</time>
                  </p>
                ) : null}
              </div>

              <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-muted-foreground">
                {profile?.locationLabel ? (
                  <span className="inline-flex items-center gap-1.5">
                    <MapPin className="h-3.5 w-3.5 text-primary" />
                    <span>{profile.locationLabel}</span>
                  </span>
                ) : null}
                {profile?.publicEmail ? (
                  <a
                    href={`mailto:${profile.publicEmail}`}
                    className="inline-flex items-center gap-1.5 font-mono hover:text-primary"
                  >
                    <Mail className="h-3.5 w-3.5 text-primary" />
                    <span>{profile.publicEmail}</span>
                  </a>
                ) : null}
                {links.map((link) => (
                  <a
                    key={link.url}
                    href={link.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 hover:text-primary"
                  >
                    <span>{link.label}</span>
                    <ArrowUpRight className="h-3 w-3" />
                  </a>
                ))}
              </div>
            </header>

            <div className="mt-8 space-y-10">
              {/* Summary */}
              {profile?.bio ? (
                <section aria-labelledby="resume-summary">
                  <h2
                    id="resume-summary"
                    className="mb-3 font-mono text-xs font-semibold tracking-[0.18em] text-primary uppercase"
                  >
                    个人概述 · SUMMARY
                  </h2>
                  <div className="space-y-2.5 text-sm leading-[1.8] text-foreground/90 sm:text-base">
                    {profile.bio.split(/\n+/).map((p, idx) => (
                      <p key={idx}>{p}</p>
                    ))}
                  </div>
                </section>
              ) : null}

              {/* Personal Strengths */}
              {isResumeOwner ? (
                <section aria-labelledby="resume-strengths">
                  <h2
                    id="resume-strengths"
                    className="mb-4 font-mono text-xs font-semibold tracking-[0.18em] text-primary uppercase"
                  >
                    个人优势 · STRENGTHS
                  </h2>
                  <ul className="space-y-2.5 text-sm leading-relaxed text-foreground/90">
                    {RESUME_STRENGTHS.map((item) => (
                      <li key={item.index} className="flex gap-2.5">
                        <span
                          aria-hidden="true"
                          className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-primary"
                        />
                        <span>
                          <strong className="font-semibold text-foreground">{item.title}：</strong>
                          {item.description}
                        </span>
                      </li>
                    ))}
                  </ul>
                </section>
              ) : null}

              {/* Experience */}
              {experiencesResult.data.length > 0 ? (
                <section aria-labelledby="resume-experience">
                  <h2
                    id="resume-experience"
                    className="mb-5 font-mono text-xs font-semibold tracking-[0.18em] text-primary uppercase"
                  >
                    工作经历 · EXPERIENCE
                  </h2>
                  <div className="space-y-7">
                    {experiencesResult.data.map((exp) => (
                      <div
                        key={exp.slug}
                        className="border-b border-[var(--border-subtle)] pb-6 last:border-b-0 last:pb-0"
                      >
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                          <div>
                            <h3 className="text-lg font-semibold text-foreground">
                              {exp.organizationName}
                            </h3>
                            <p className="text-sm font-medium text-muted-foreground">
                              {exp.jobTitle}
                            </p>
                          </div>
                          <span className="font-mono text-xs text-muted-foreground">
                            {formatExperiencePeriod(exp.startDate, exp.endDate)}
                          </span>
                        </div>

                        {exp.highlights.length > 0 ? (
                          <ul className="mt-3 space-y-2 text-sm leading-relaxed text-foreground/90">
                            {exp.highlights.map((bullet, idx) => (
                              <li key={idx} className="flex gap-2.5">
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
                    ))}
                  </div>
                </section>
              ) : null}

              {/* Selected Projects */}
              {resumeProjects.length > 0 ? (
                <section aria-labelledby="resume-projects">
                  <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
                    <h2
                      id="resume-projects"
                      className="font-mono text-xs font-semibold tracking-[0.18em] text-primary uppercase"
                    >
                      核心代表项目 · SELECTED PROJECTS
                    </h2>
                    {totalProjectsCount > resumeProjects.length ? (
                      <Link
                        href="/projects"
                        className="no-print inline-flex items-center gap-1 font-mono text-xs text-primary hover:underline"
                      >
                        <span>查看全部 {totalProjectsCount} 个项目</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    ) : null}
                  </div>
                  <div className="space-y-6">
                    {resumeProjects.map((project) => (
                      <div
                        key={project.slug}
                        className="border-b border-[var(--border-subtle)] pb-5 last:border-b-0 last:pb-0"
                      >
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                          <div className="flex flex-wrap items-baseline gap-2.5">
                            <h3 className="text-base font-semibold text-foreground">
                              <Link
                                href={`/projects/${project.slug}`}
                                className="inline-flex items-center gap-1 hover:text-primary"
                              >
                                <span>{project.title}</span>
                                <ArrowUpRight className="no-print h-3.5 w-3.5 text-muted-foreground" />
                              </Link>
                            </h3>
                            <span className="font-mono text-xs text-muted-foreground">
                              {project.role}
                            </span>
                          </div>
                          {project.period ? (
                            <span className="font-mono text-xs text-muted-foreground">
                              {project.period}
                            </span>
                          ) : null}
                        </div>

                        {project.summary ? (
                          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                            {project.summary}
                          </p>
                        ) : null}

                        {project.stack.length > 0 ? (
                          <div className="mt-2.5 flex flex-wrap gap-1.5">
                            {project.stack.map((tech) => (
                              <span
                                key={tech}
                                className="rounded-md border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-2 py-0.5 font-mono text-[11px] text-muted-foreground"
                              >
                                {tech}
                              </span>
                            ))}
                          </div>
                        ) : null}
                      </div>
                    ))}
                  </div>
                </section>
              ) : null}

              {/* Open Source Contributions */}
              {isResumeOwner && RESUME_OPEN_SOURCE.length > 0 ? (
                <section aria-labelledby="resume-opensource">
                  <h2
                    id="resume-opensource"
                    className="mb-4 font-mono text-xs font-semibold tracking-[0.18em] text-primary uppercase"
                  >
                    开源贡献 · OPEN SOURCE
                  </h2>
                  <div className="space-y-4">
                    {RESUME_OPEN_SOURCE.map((item) => (
                      <div
                        key={item.repo}
                        className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-4 sm:p-5"
                      >
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <a
                              href={item.repoUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 text-base font-semibold text-foreground hover:text-primary"
                            >
                              <GitPullRequest className="h-4 w-4 text-primary" />
                              <span>{item.repo}</span>
                              <ArrowUpRight className="no-print h-3.5 w-3.5 text-muted-foreground" />
                            </a>
                            <span className="rounded-full bg-primary/15 px-2.5 py-0.5 font-mono text-[11px] font-medium text-primary">
                              {item.starsLabel}
                            </span>
                          </div>
                          <span className="font-mono text-xs text-muted-foreground">
                            {item.role}
                          </span>
                        </div>
                        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                          {item.summary}
                        </p>
                        <ul className="mt-2.5 space-y-1.5 text-xs leading-relaxed text-foreground/90 sm:text-sm">
                          {item.highlights.map((bullet, idx) => (
                            <li key={idx} className="flex gap-2">
                              <span
                                aria-hidden="true"
                                className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-primary"
                              />
                              <span>{bullet}</span>
                            </li>
                          ))}
                        </ul>
                        <div className="no-print mt-3 flex flex-wrap gap-2">
                          {item.prs.map((pr) => (
                            <a
                              key={pr.url}
                              href={pr.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-card px-2.5 py-0.5 font-mono text-[11px] text-primary hover:border-primary/50"
                            >
                              <span>{pr.label}</span>
                              <ArrowUpRight className="h-3 w-3" />
                            </a>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              ) : null}

              {/* Technical Skills */}
              {skillGroups.length > 0 ? (
                <section aria-labelledby="resume-skills">
                  <h2
                    id="resume-skills"
                    className="mb-5 font-mono text-xs font-semibold tracking-[0.18em] text-primary uppercase"
                  >
                    核心技术栈 · SKILLS
                  </h2>
                  <div className="grid gap-4 sm:grid-cols-2">
                    {skillGroups.map(([group, groupSkills], idx) => (
                      <div
                        key={group}
                        className={`rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-4 ${
                          skillGroups.length % 2 === 1 && idx === skillGroups.length - 1
                            ? "sm:col-span-2"
                            : ""
                        }`}
                      >
                        <h3 className="text-sm font-semibold text-foreground">{group}</h3>
                        <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                          {groupSkills.map((s) => s.name).join(" · ")}
                        </p>
                      </div>
                    ))}
                  </div>
                </section>
              ) : null}

              {/* Education */}
              {isResumeOwner ? (
                <section aria-labelledby="resume-education">
                  <h2
                    id="resume-education"
                    className="mb-4 font-mono text-xs font-semibold tracking-[0.18em] text-primary uppercase"
                  >
                    教育经历 · EDUCATION
                  </h2>
                  <div className="flex flex-wrap items-baseline justify-between gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-4">
                    <div className="space-y-1">
                      <h3 className="inline-flex items-center gap-2 text-base font-semibold text-foreground">
                        <GraduationCap className="h-4 w-4 text-primary" />
                        <span>{RESUME_EDUCATION.school}</span>
                      </h3>
                      <p className="text-sm text-muted-foreground">
                        {RESUME_EDUCATION.major} ｜ {RESUME_EDUCATION.degree} ｜{" "}
                        {RESUME_EDUCATION.location}
                      </p>
                    </div>
                    <span className="font-mono text-xs text-muted-foreground">
                      {RESUME_EDUCATION.period}
                    </span>
                  </div>
                </section>
              ) : null}
            </div>
          </article>
        ) : (
          <div className="space-y-6">
            <h1 className="text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
              在线简历
            </h1>
            <EmptyStateCard
              eyebrow="RESUME PENDING"
              title="在线简历内容尚未公开发布"
              description="管理员在后台发布个人资料、工作经历和技能条目后，在线简历与 PDF 下载将自动呈现。"
              action={
                <Link
                  href="/contact"
                  className="inline-flex min-h-11 items-center rounded-full bg-primary px-6 py-2.5 text-sm font-semibold text-primary-foreground"
                >
                  直接联系获取履历
                </Link>
              }
            />
          </div>
        )}
      </div>
    </>
  );
}
