"use client";

import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, CheckCircle2, Globe, Pencil, RefreshCw } from "lucide-react";
import { useState } from "react";
import { Alert } from "@psyduck/ui/components/alert";
import { Badge } from "@psyduck/ui/components/badge";
import { Button } from "@psyduck/ui/components/button";
import { Card } from "@psyduck/ui/components/card";
import { Dialog } from "@psyduck/ui/components/dialog";
import { Input } from "@psyduck/ui/components/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@psyduck/ui/components/table";
import { adminFetchJson, formatAdminError } from "../lib/admin-api";
import type { AdminContentDetail, AdminContentSummary, AdminSeoDetail } from "../types";
import { ContentStatusBadge, PageHeader, SeoEditorPanel } from "../components";

type SeoAuditRow = {
  resource: "projects" | "posts";
  entry: AdminContentSummary;
  seo: AdminSeoDetail;
  etag?: string;
};

export function SeoModule() {
  const [search, setSearch] = useState("");
  const [editingRow, setEditingRow] = useState<SeoAuditRow | null>(null);

  const auditQuery = useQuery({
    queryKey: ["admin-seo-audit"],
    queryFn: async () => {
      const [projRes, postRes, settingsRes] = await Promise.all([
        adminFetchJson<AdminContentSummary[]>("/api/v1/admin/projects?page=1&pageSize=50"),
        adminFetchJson<AdminContentSummary[]>("/api/v1/admin/posts?page=1&pageSize=50"),
        adminFetchJson<AdminContentDetail>("/api/v1/admin/settings").catch(() => null),
      ]);

      let siteIndexable: boolean | null = null;
      if (settingsRes?.data) {
        const rev = settingsRes.data.published ?? settingsRes.data.draft;
        siteIndexable = Boolean(rev?.payload.siteIndexable);
      }

      const targets: Array<{ resource: "projects" | "posts"; entry: AdminContentSummary }> = [
        ...projRes.data.map((entry) => ({ resource: "projects" as const, entry })),
        ...postRes.data.map((entry) => ({ resource: "posts" as const, entry })),
      ];

      const rows = await Promise.all(
        targets.map(async (item) => {
          const seoRes = await adminFetchJson<AdminSeoDetail>(
            `/api/v1/admin/${item.resource}/${item.entry.id}/seo`,
          );
          return {
            resource: item.resource,
            entry: item.entry,
            seo: seoRes.data,
            etag: seoRes.etag ?? undefined,
          };
        }),
      );

      return { rows, siteIndexable };
    },
  });

  const rows = auditQuery.data?.rows ?? [];
  const siteIndexable = auditQuery.data?.siteIndexable ?? null;

  const filtered = rows.filter((row) => {
    if (!search.trim()) return true;
    const q = search.trim().toLowerCase();
    return (
      row.entry.title.toLowerCase().includes(q) ||
      row.entry.slug.toLowerCase().includes(q) ||
      (row.seo.metaTitle ?? "").toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="SEO / GEO 管理"
        description="集中巡检所有项目案例与技术博客的 Meta 标题、描述、Open Graph 分享图与收录策略，独立配置并推送至草稿版本。"
        actions={
          <Button
            variant="outline"
            size="sm"
            onClick={() => void auditQuery.refetch()}
            disabled={auditQuery.isFetching}
          >
            <RefreshCw className={`h-3.5 w-3.5 ${auditQuery.isFetching ? "animate-spin" : ""}`} />
            <span>重新巡检</span>
          </Button>
        }
      />

      {siteIndexable !== null ? (
        <Alert
          variant={siteIndexable ? "success" : "warning"}
          className="flex items-center gap-2.5"
        >
          <Globe className="h-4 w-4 shrink-0" />
          <span>
            全站搜索引擎索引开关（siteIndexable）：
            <strong>
              {siteIndexable
                ? "已开启允许索引"
                : "当前关闭（公开页将输出 noindex 且 sitemap 为空）"}
            </strong>
            。可在「网站配置」中修改并发布。
          </span>
        </Alert>
      ) : null}

      {auditQuery.error ? (
        <Alert variant="destructive">{formatAdminError(auditQuery.error)}</Alert>
      ) : null}

      <Card>
        <div className="border-b border-border/70 p-4">
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="按标题、slug 或 Meta Title 过滤…"
            className="max-w-md"
          />
        </div>

        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>类型与路径</TableHead>
              <TableHead>Meta Title</TableHead>
              <TableHead>Meta Description</TableHead>
              <TableHead>OG 图 / 索引策略</TableHead>
              <TableHead>发布状态</TableHead>
              <TableHead className="text-right">配置</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {auditQuery.isLoading ? (
              <TableRow>
                <TableCell colSpan={6} className="py-10 text-center text-muted-foreground">
                  正在巡检全站 SEO 配置…
                </TableCell>
              </TableRow>
            ) : filtered.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="py-10 text-center text-muted-foreground">
                  暂无项目或文章数据。
                </TableCell>
              </TableRow>
            ) : (
              filtered.map((row) => {
                const path =
                  row.resource === "projects"
                    ? `/projects/${row.entry.slug}`
                    : `/blog/${row.entry.slug}`;
                const complete = Boolean(row.seo.metaTitle && row.seo.metaDescription);
                return (
                  <TableRow key={`${row.resource}-${row.entry.id}`}>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <Badge variant="secondary">
                          {row.resource === "projects" ? "项目" : "博客"}
                        </Badge>
                        <span className="font-medium text-foreground">{row.entry.title}</span>
                      </div>
                      <p className="mt-1 font-mono text-[11px] text-muted-foreground">{path}</p>
                    </TableCell>
                    <TableCell className="max-w-52 truncate text-xs">
                      {row.seo.metaTitle ? (
                        <span className="text-foreground">{row.seo.metaTitle}</span>
                      ) : (
                        <span className="text-amber-300">未独立配置（回退标题）</span>
                      )}
                    </TableCell>
                    <TableCell className="max-w-64 truncate text-xs">
                      {row.seo.metaDescription ? (
                        <span className="text-muted-foreground">{row.seo.metaDescription}</span>
                      ) : (
                        <span className="text-amber-300">未独立配置（回退摘要）</span>
                      )}
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {complete ? (
                          <Badge variant="success">
                            <CheckCircle2 className="h-3 w-3" />
                            <span>完整</span>
                          </Badge>
                        ) : (
                          <Badge variant="warning">
                            <AlertTriangle className="h-3 w-3" />
                            <span>缺项</span>
                          </Badge>
                        )}
                        <Badge
                          variant={row.seo.indexPolicy === "noindex" ? "destructive" : "outline"}
                        >
                          {row.seo.indexPolicy ?? "index"}
                        </Badge>
                        {row.seo.ogMediaId ? <Badge variant="default">已配 OG 图</Badge> : null}
                      </div>
                    </TableCell>
                    <TableCell>
                      <ContentStatusBadge
                        status={row.entry.status}
                        hasDraftChanges={row.entry.hasDraftChanges}
                      />
                    </TableCell>
                    <TableCell className="text-right">
                      <Button variant="outline" size="sm" onClick={() => setEditingRow(row)}>
                        <Pencil className="h-3.5 w-3.5" />
                        <span>编辑 SEO</span>
                      </Button>
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </Card>

      <Dialog
        open={editingRow !== null}
        onOpenChange={(open) => {
          if (!open) setEditingRow(null);
        }}
        title={editingRow ? `配置 SEO · ${editingRow.entry.title}` : "配置 SEO"}
        description="修改会创建新的草稿修订，需在对应项目或博客页面发布后对外生效。"
        className="max-w-3xl"
      >
        {editingRow ? (
          <SeoEditorPanel
            resource={editingRow.resource}
            entryId={editingRow.entry.id}
            slug={editingRow.entry.slug}
            fallbackTitle={editingRow.entry.title}
            version={editingRow.entry.version}
            etag={editingRow.etag}
            onSaved={async () => {
              await auditQuery.refetch();
              setEditingRow(null);
            }}
          />
        ) : null}
      </Dialog>
    </div>
  );
}
