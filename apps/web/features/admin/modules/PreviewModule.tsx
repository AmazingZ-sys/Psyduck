"use client";

import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, ExternalLink, Eye, Film, FileText, Globe } from "lucide-react";
import Link from "next/link";
import { inspectBody, type ProjectVideo } from "@psyduck/contracts";
import { Alert } from "@psyduck/ui/components/alert";
import { Badge } from "@psyduck/ui/components/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@psyduck/ui/components/card";
import { Skeleton } from "@psyduck/ui/components/skeleton";
import { adminFetchJson, formatAdminError } from "../lib/admin-api";
import type { AdminPreviewData } from "../types";
import { ContentStatusBadge, formatDateTime, type LinkPair, TipTapRenderer } from "../components";

const KIND_TO_PREVIEW_PATH: Record<string, { api: (id: string) => string; back: string }> = {
  profile: { api: () => "/api/v1/admin/profile/preview", back: "/admin/profile" },
  settings: { api: () => "/api/v1/admin/settings/preview", back: "/admin/settings" },
  experience: {
    api: (id) => `/api/v1/admin/experiences/${id}/preview`,
    back: "/admin/experiences",
  },
  skill: { api: (id) => `/api/v1/admin/skills/${id}/preview`, back: "/admin/skills" },
  project: { api: (id) => `/api/v1/admin/projects/${id}/preview`, back: "/admin/projects" },
  post: { api: (id) => `/api/v1/admin/posts/${id}/preview`, back: "/admin/posts" },
  category: { api: (id) => `/api/v1/admin/categories/${id}/preview`, back: "/admin/taxonomies" },
  tag: { api: (id) => `/api/v1/admin/tags/${id}/preview`, back: "/admin/taxonomies" },
};

export function PreviewModule({ kind, id }: { kind: string; id: string }) {
  const routeDef = KIND_TO_PREVIEW_PATH[kind];

  const previewQuery = useQuery({
    queryKey: ["admin-preview", kind, id],
    enabled: Boolean(routeDef),
    queryFn: async () => {
      const res = await adminFetchJson<AdminPreviewData>(routeDef.api(id));
      return res.data;
    },
  });

  const data = previewQuery.data ?? null;
  const loading = Boolean(routeDef) && previewQuery.isLoading;
  const error = !routeDef
    ? `不支持的内容预览类型：${kind}`
    : previewQuery.error
      ? formatAdminError(previewQuery.error)
      : null;

  const rev = data?.revision;
  const payload = rev?.payload ?? {};
  const inspected = rev?.body ? inspectBody(rev.body) : null;
  const cover = rev?.media.find((m) => m.purpose === "cover");
  const gallery = (rev?.media ?? [])
    .filter((m) => m.purpose === "gallery")
    .sort((a, b) => a.position - b.position);
  const portrait = rev?.media.find((m) => m.purpose === "portrait");
  const resumePdf = rev?.media.find((m) => m.purpose === "resume_pdf");
  const videos = Array.isArray(payload.videos) ? (payload.videos as ProjectVideo[]) : [];
  const links = Array.isArray(payload.links) ? (payload.links as LinkPair[]) : [];

  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* Preview control banner */}
      <header className="sticky top-0 z-40 border-b border-primary/40 bg-card/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex flex-wrap items-center gap-2.5 text-xs">
            <Badge variant="default" className="gap-1">
              <Eye className="h-3.5 w-3.5" />
              <span>受保护前台预览（noindex · no-store）</span>
            </Badge>
            {data ? (
              <>
                <ContentStatusBadge status={data.status} />
                <Badge variant="secondary">
                  版本来源：{data.source === "draft" ? "当前草稿" : "已发布版本"} · v{data.version}
                </Badge>
              </>
            ) : null}
          </div>
          <Link
            href={routeDef?.back ?? "/admin"}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-md border border-border px-3 text-xs font-medium text-foreground hover:bg-accent"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>返回编辑列表</span>
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 py-10 sm:px-6">
        {loading ? (
          <div className="space-y-4">
            <Skeleton className="h-12 w-2/3" />
            <Skeleton className="h-64 w-full" />
          </div>
        ) : error || !data || !rev ? (
          <Alert variant="destructive">{error ?? "未找到可预览的内容版本。"}</Alert>
        ) : (
          <article className="space-y-8">
            {/* Hero / Header */}
            <header className="space-y-4 border-b border-border pb-8">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="secondary">{data.kind}</Badge>
                {rev.taxonomies.map((tax) => (
                  <Badge key={tax.id} variant="outline">
                    {tax.kind === "tag" ? `#${tax.label}` : tax.label}
                  </Badge>
                ))}
                {inspected ? (
                  <span className="text-xs text-muted-foreground">
                    约 {inspected.readingMinutes} 分钟阅读
                  </span>
                ) : null}
              </div>

              <h1 className="text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
                {rev.title}
              </h1>

              {rev.summary ? (
                <p className="text-base leading-relaxed text-muted-foreground">{rev.summary}</p>
              ) : null}

              <p className="font-mono text-xs text-muted-foreground">
                slug: {data.slug} · 修订 #{rev.revisionNumber} · 创建于{" "}
                {formatDateTime(rev.createdAt)}
              </p>

              {cover ? (
                <div className="overflow-hidden rounded-xl border border-border bg-card">
                  <img
                    src={`/api/v1/admin/media/${cover.mediaId}/file?variant=display`}
                    alt={cover.altOverride ?? cover.altText ?? rev.title}
                    className="max-h-[28rem] w-full object-cover"
                  />
                </div>
              ) : null}
            </header>

            {/* Profile Preview */}
            {data.kind === "profile" ? (
              <section className="space-y-5">
                <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
                  {portrait ? (
                    <img
                      src={`/api/v1/admin/media/${portrait.mediaId}/file?variant=display`}
                      alt={String(payload.displayName ?? "头像")}
                      className="h-28 w-28 rounded-full border border-border object-cover"
                    />
                  ) : null}
                  <div className="space-y-1">
                    <h2 className="text-2xl font-semibold">
                      {String(payload.displayName ?? rev.title)}
                    </h2>
                    <p className="text-primary">{String(payload.headline ?? "")}</p>
                    {typeof payload.locationLabel === "string" && payload.locationLabel ? (
                      <p className="text-xs text-muted-foreground">{payload.locationLabel}</p>
                    ) : null}
                  </div>
                </div>
                {typeof payload.bio === "string" && payload.bio ? (
                  <p className="leading-relaxed whitespace-pre-wrap text-foreground/90">
                    {payload.bio}
                  </p>
                ) : null}
                {resumePdf ? (
                  <a
                    href={`/api/v1/admin/media/${resumePdf.mediaId}/file?variant=original`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground"
                  >
                    <FileText className="h-4 w-4" />
                    <span>下载简历 PDF（后台鉴权预览）</span>
                  </a>
                ) : null}
              </section>
            ) : null}

            {/* Project Preview */}
            {data.kind === "project" ? (
              <div className="space-y-8">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <Card>
                    <CardHeader className="pb-2">
                      <CardTitle className="text-xs text-muted-foreground">担任角色</CardTitle>
                    </CardHeader>
                    <CardContent className="pt-0 text-sm font-medium">
                      {String(payload.role ?? "—")}
                    </CardContent>
                  </Card>
                  <Card>
                    <CardHeader className="pb-2">
                      <CardTitle className="text-xs text-muted-foreground">项目周期</CardTitle>
                    </CardHeader>
                    <CardContent className="pt-0 text-sm font-medium">
                      {String(payload.period ?? "—")}
                    </CardContent>
                  </Card>
                  <Card>
                    <CardHeader className="pb-2">
                      <CardTitle className="text-xs text-muted-foreground">技术栈</CardTitle>
                    </CardHeader>
                    <CardContent className="flex flex-wrap gap-1.5 pt-0">
                      {Array.isArray(payload.stack) && payload.stack.length > 0
                        ? (payload.stack as string[]).map((tech) => (
                            <Badge key={tech} variant="default">
                              {tech}
                            </Badge>
                          ))
                        : "—"}
                    </CardContent>
                  </Card>
                </div>

                {typeof payload.context === "string" ? (
                  <section className="space-y-2">
                    <h2 className="text-xl font-semibold">项目背景</h2>
                    <p className="leading-7 whitespace-pre-wrap text-foreground/90">
                      {payload.context}
                    </p>
                  </section>
                ) : null}

                {typeof payload.architecture === "string" && payload.architecture ? (
                  <section className="space-y-2">
                    <h2 className="text-xl font-semibold">架构设计</h2>
                    <p className="leading-7 whitespace-pre-wrap text-foreground/90">
                      {payload.architecture}
                    </p>
                  </section>
                ) : null}

                <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
                  {[
                    { title: "个人职责", list: payload.responsibilities },
                    { title: "技术难点", list: payload.challenges },
                    { title: "已核验成果", list: payload.outcomes },
                  ].map((section) =>
                    Array.isArray(section.list) && section.list.length > 0 ? (
                      <Card key={section.title}>
                        <CardHeader>
                          <CardTitle className="text-sm">{section.title}</CardTitle>
                        </CardHeader>
                        <CardContent>
                          <ul className="list-disc space-y-1.5 pl-4 text-xs leading-6 text-muted-foreground">
                            {(section.list as string[]).map((item, i) => (
                              <li key={i}>{item}</li>
                            ))}
                          </ul>
                        </CardContent>
                      </Card>
                    ) : null,
                  )}
                </div>

                {/* Multi-image Gallery */}
                {gallery.length > 0 ? (
                  <section className="space-y-3">
                    <h2 className="text-xl font-semibold">项目画廊（{gallery.length} 张）</h2>
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      {gallery.map((item) => (
                        <figure
                          key={item.mediaId}
                          className="overflow-hidden rounded-lg border border-border bg-card"
                        >
                          <img
                            src={`/api/v1/admin/media/${item.mediaId}/file?variant=display`}
                            alt={item.altOverride ?? item.altText ?? "项目截图"}
                            className="h-56 w-full object-cover"
                          />
                          {item.altOverride || item.altText ? (
                            <figcaption className="px-3 py-2 text-xs text-muted-foreground">
                              {item.altOverride ?? item.altText}
                            </figcaption>
                          ) : null}
                        </figure>
                      ))}
                    </div>
                  </section>
                ) : null}

                {/* Videos */}
                {videos.length > 0 ? (
                  <section className="space-y-3">
                    <h2 className="flex items-center gap-2 text-xl font-semibold">
                      <Film className="h-5 w-5 text-primary" />
                      <span>演示视频（{videos.length}）</span>
                    </h2>
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      {videos.map((video, idx) => (
                        <Card key={idx}>
                          <CardHeader>
                            <CardTitle className="text-sm">{video.title}</CardTitle>
                          </CardHeader>
                          <CardContent className="space-y-2.5">
                            {video.posterMediaId ? (
                              <img
                                src={`/api/v1/admin/media/${video.posterMediaId}/file?variant=display`}
                                alt={video.title}
                                className="h-40 w-full rounded border border-border object-cover"
                              />
                            ) : null}
                            {video.caption ? (
                              <p className="text-xs text-muted-foreground">{video.caption}</p>
                            ) : null}
                            <a
                              href={video.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 text-xs font-medium text-primary underline"
                            >
                              <ExternalLink className="h-3.5 w-3.5" />
                              <span>{video.url}</span>
                            </a>
                          </CardContent>
                        </Card>
                      ))}
                    </div>
                  </section>
                ) : null}
              </div>
            ) : null}

            {/* TOC for Post */}
            {data.kind === "post" && inspected && inspected.headings.length > 0 ? (
              <nav
                aria-label="文章目录"
                className="rounded-lg border border-border bg-card p-4 text-xs"
              >
                <p className="mb-2 font-semibold text-foreground">目录导航</p>
                <ul className="space-y-1.5">
                  {inspected.headings.map((h) => (
                    <li key={h.id} style={{ paddingLeft: `${Math.max(0, h.level - 2) * 14}px` }}>
                      <a href={`#${h.id}`} className="text-muted-foreground hover:text-primary">
                        {h.text}
                      </a>
                    </li>
                  ))}
                </ul>
              </nav>
            ) : null}

            {/* Controlled TipTap Body */}
            {rev.body ? (
              <section className="space-y-3">
                {data.kind === "project" ? (
                  <h2 className="text-xl font-semibold">补充详述</h2>
                ) : null}
                <TipTapRenderer body={rev.body} mediaUrlMode="admin" />
              </section>
            ) : null}

            {/* Links */}
            {links.length > 0 ? (
              <section className="flex flex-wrap gap-2">
                {links.map((link, idx) => (
                  <a
                    key={idx}
                    href={link.url}
                    target={link.url.startsWith("https://") ? "_blank" : undefined}
                    rel={link.url.startsWith("https://") ? "noopener noreferrer" : undefined}
                    className="inline-flex items-center gap-1.5 rounded-md border border-border bg-card px-3 py-2 text-xs font-medium text-primary hover:border-primary"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    <span>{link.label}</span>
                  </a>
                ))}
              </section>
            ) : null}

            {/* Fallback JSON view for settings/experience/skill/taxonomy */}
            {!["project", "post", "profile"].includes(data.kind) ? (
              <Card>
                <CardHeader>
                  <CardTitle className="text-sm">结构化预览数据</CardTitle>
                </CardHeader>
                <CardContent>
                  <pre className="overflow-x-auto rounded bg-background p-4 font-mono text-xs text-muted-foreground">
                    {JSON.stringify(payload, null, 2)}
                  </pre>
                </CardContent>
              </Card>
            ) : null}

            {/* SEO metadata preview */}
            {data.kind === "project" || data.kind === "post" ? (
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-sm">
                    <Globe className="h-4 w-4 text-primary" />
                    <span>SEO 元信息回退预览</span>
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-1.5 text-xs">
                  <p className="font-mono text-emerald-300">
                    {data.kind === "project" ? `/projects/${data.slug}` : `/blog/${data.slug}`}
                  </p>
                  <p className="text-sm font-medium text-blue-300">
                    {rev.seo.metaTitle ?? rev.title}
                  </p>
                  <p className="text-muted-foreground">
                    {rev.seo.metaDescription ?? rev.summary ?? "—"}
                  </p>
                  <p className="text-muted-foreground">
                    索引策略：
                    <strong className="text-foreground">{rev.seo.indexPolicy ?? "index"}</strong>
                  </p>
                </CardContent>
              </Card>
            ) : null}
          </article>
        )}
      </main>
    </div>
  );
}
