"use client";

import { useOne } from "@refinedev/core";
import {
  Activity,
  ArrowRight,
  FileText,
  FolderKanban,
  Image as ImageIcon,
  Mail,
  RefreshCw,
} from "lucide-react";
import Link from "next/link";
import { Alert } from "@psyduck/ui/components/alert";
import { Badge } from "@psyduck/ui/components/badge";
import { Button } from "@psyduck/ui/components/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@psyduck/ui/components/card";
import { Skeleton } from "@psyduck/ui/components/skeleton";
import { formatAdminError } from "../lib/admin-api";
import type { AdminDashboardData } from "../types";
import { useAdminSession } from "../components";
import { ContentStatusBadge, formatDateTime, PageHeader } from "../components";

const KIND_LABELS: Record<string, { label: string; href: string }> = {
  profile: { label: "个人资料", href: "/admin/profile" },
  settings: { label: "网站配置", href: "/admin/settings" },
  experience: { label: "工作经历", href: "/admin/experiences" },
  skill: { label: "技能", href: "/admin/skills" },
  project: { label: "项目", href: "/admin/projects" },
  post: { label: "文章", href: "/admin/posts" },
  category: { label: "分类", href: "/admin/taxonomies" },
  tag: { label: "标签", href: "/admin/taxonomies" },
};

export function DashboardModule() {
  const { isOwner, session } = useAdminSession();
  const { result: data, query } = useOne<AdminDashboardData>({
    resource: "dashboard",
    id: "default",
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="数据总览"
        description={`欢迎回来，${session.user.name}。实时数据来自 PostgreSQL 与 Hono 管理接口。`}
        actions={
          <Button
            variant="outline"
            size="sm"
            onClick={() => void query.refetch()}
            disabled={query.isFetching}
          >
            <RefreshCw className={`h-3.5 w-3.5 ${query.isFetching ? "animate-spin" : ""}`} />
            <span>刷新数据</span>
          </Button>
        }
      />

      {query.error ? <Alert variant="destructive">{formatAdminError(query.error)}</Alert> : null}

      {query.isLoading || !data ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <Skeleton key={index} className="h-32 w-full" />
          ))}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Card>
              <CardHeader className="flex-row items-center justify-between space-y-0 border-b-0 pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground">
                  项目案例
                </CardTitle>
                <FolderKanban className="h-4 w-4 text-primary" />
              </CardHeader>
              <CardContent className="pt-0">
                <p className="text-3xl font-semibold">
                  {data.counts.projects.published +
                    data.counts.projects.draft +
                    data.counts.projects.archived}
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5 text-xs">
                  <Badge variant="success">已发布 {data.counts.projects.published}</Badge>
                  <Badge variant="warning">草稿 {data.counts.projects.draft}</Badge>
                  <Badge variant="outline">归档 {data.counts.projects.archived}</Badge>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex-row items-center justify-between space-y-0 border-b-0 pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground">
                  技术博客
                </CardTitle>
                <FileText className="h-4 w-4 text-primary" />
              </CardHeader>
              <CardContent className="pt-0">
                <p className="text-3xl font-semibold">
                  {data.counts.posts.published +
                    data.counts.posts.draft +
                    data.counts.posts.archived}
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5 text-xs">
                  <Badge variant="success">已发布 {data.counts.posts.published}</Badge>
                  <Badge variant="warning">草稿 {data.counts.posts.draft}</Badge>
                  <Badge variant="outline">归档 {data.counts.posts.archived}</Badge>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex-row items-center justify-between space-y-0 border-b-0 pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground">
                  媒体资源
                </CardTitle>
                <ImageIcon className="h-4 w-4 text-primary" />
              </CardHeader>
              <CardContent className="pt-0">
                <p className="text-3xl font-semibold">{data.counts.media.ready}</p>
                <div className="mt-2 flex flex-wrap gap-1.5 text-xs">
                  <Badge variant="success">可用 {data.counts.media.ready}</Badge>
                  <Badge variant="warning">待确认 {data.counts.media.pending}</Badge>
                </div>
              </CardContent>
            </Card>

            {isOwner && data.counts.contactMessages ? (
              <Card>
                <CardHeader className="flex-row items-center justify-between space-y-0 border-b-0 pb-2">
                  <CardTitle className="text-sm font-medium text-muted-foreground">
                    联系消息
                  </CardTitle>
                  <Mail className="h-4 w-4 text-primary" />
                </CardHeader>
                <CardContent className="pt-0">
                  <p className="text-3xl font-semibold">{data.counts.contactMessages.new}</p>
                  <div className="mt-2 flex flex-wrap gap-1.5 text-xs">
                    <Badge variant="default">未读 {data.counts.contactMessages.new}</Badge>
                    <Badge variant="secondary">已读 {data.counts.contactMessages.read}</Badge>
                    <Badge variant="outline">归档 {data.counts.contactMessages.archived}</Badge>
                  </div>
                </CardContent>
              </Card>
            ) : (
              <Card>
                <CardHeader className="flex-row items-center justify-between space-y-0 border-b-0 pb-2">
                  <CardTitle className="text-sm font-medium text-muted-foreground">
                    发布缓存同步
                  </CardTitle>
                  <Activity className="h-4 w-4 text-primary" />
                </CardHeader>
                <CardContent className="pt-0">
                  <p className="text-3xl font-semibold">{data.sync.delivered}</p>
                  <div className="mt-2 flex flex-wrap gap-1.5 text-xs">
                    <Badge variant="warning">队列中 {data.sync.pending}</Badge>
                    <Badge
                      variant={data.sync.failed + data.sync.dead > 0 ? "destructive" : "outline"}
                    >
                      异常 {data.sync.failed + data.sync.dead}
                    </Badge>
                  </div>
                </CardContent>
              </Card>
            )}
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <CardHeader>
                <CardTitle>最近编辑动态</CardTitle>
                <CardDescription>按最新更新时间排序的未删除内容条目。</CardDescription>
              </CardHeader>
              <CardContent>
                {data.recentActivity.length === 0 ? (
                  <p className="py-6 text-center text-sm text-muted-foreground">暂无内容动态。</p>
                ) : (
                  <ul className="divide-y divide-border/70">
                    {data.recentActivity.map((item) => {
                      const meta = KIND_LABELS[item.kind] ?? {
                        label: item.kind,
                        href: "/admin",
                      };
                      return (
                        <li
                          key={item.id}
                          className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between"
                        >
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <Badge variant="secondary">{meta.label}</Badge>
                              <Link
                                href={meta.href}
                                className="truncate font-medium text-foreground hover:text-primary"
                              >
                                {item.title}
                              </Link>
                            </div>
                            <p className="mt-1 font-mono text-xs text-muted-foreground">
                              /{item.slug} · {formatDateTime(item.updatedAt)}
                            </p>
                          </div>
                          <ContentStatusBadge status={item.status} />
                        </li>
                      );
                    })}
                  </ul>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>同步队列与快捷入口</CardTitle>
                <CardDescription>Outbox 发布事件统计与高频管理入口。</CardDescription>
              </CardHeader>
              <CardContent className="space-y-5">
                <div className="grid grid-cols-2 gap-2.5 text-center">
                  <div className="rounded-md border border-border bg-background/60 p-3">
                    <p className="text-xs text-muted-foreground">待交付</p>
                    <p className="mt-1 text-xl font-semibold text-amber-300">{data.sync.pending}</p>
                  </div>
                  <div className="rounded-md border border-border bg-background/60 p-3">
                    <p className="text-xs text-muted-foreground">已交付</p>
                    <p className="mt-1 text-xl font-semibold text-emerald-300">
                      {data.sync.delivered}
                    </p>
                  </div>
                  <div className="rounded-md border border-border bg-background/60 p-3">
                    <p className="text-xs text-muted-foreground">待重试</p>
                    <p className="mt-1 text-xl font-semibold text-red-300">{data.sync.failed}</p>
                  </div>
                  <div className="rounded-md border border-border bg-background/60 p-3">
                    <p className="text-xs text-muted-foreground">死信</p>
                    <p className="mt-1 text-xl font-semibold text-red-400">{data.sync.dead}</p>
                  </div>
                </div>

                <div className="space-y-2">
                  {[
                    { href: "/admin/projects", label: "新建或编辑项目案例" },
                    { href: "/admin/posts", label: "撰写 TipTap 技术博客" },
                    { href: "/admin/media", label: "上传与审核媒体素材" },
                    { href: "/admin/seo", label: "检查全站 SEO / GEO 配置" },
                    ...(isOwner
                      ? [
                          { href: "/admin/contact-messages", label: "处理访客联系消息" },
                          { href: "/admin/settings", label: "管理网站全局配置" },
                        ]
                      : []),
                  ].map((shortcut) => (
                    <Link
                      key={shortcut.href}
                      href={shortcut.href}
                      className="flex items-center justify-between rounded-md border border-border/80 bg-background/50 px-3 py-2.5 text-xs font-medium text-foreground hover:border-primary/60 hover:text-primary"
                    >
                      <span>{shortcut.label}</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  ))}
                </div>
              </CardContent>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
