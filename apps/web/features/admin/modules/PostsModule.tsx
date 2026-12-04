"use client";

import { useCreate, useTable, useUpdate } from "@refinedev/core";
import { useQuery } from "@tanstack/react-query";
import { Eye, Image as ImageIcon, Pencil, Plus, Save, Search, Trash2 } from "lucide-react";
import Link from "next/link";
import { type FormEvent, useMemo, useState } from "react";
import { inspectBody, type MediaReference } from "@psyduck/contracts";
import { Alert } from "@psyduck/ui/components/alert";
import { Badge } from "@psyduck/ui/components/badge";
import { Button } from "@psyduck/ui/components/button";
import { Card } from "@psyduck/ui/components/card";
import { Dialog } from "@psyduck/ui/components/dialog";
import { Input } from "@psyduck/ui/components/input";
import { Label } from "@psyduck/ui/components/label";
import { Select } from "@psyduck/ui/components/select";
import { Switch } from "@psyduck/ui/components/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@psyduck/ui/components/table";
import { Tabs } from "@psyduck/ui/components/tabs";
import { Textarea } from "@psyduck/ui/components/textarea";
import { adminFetchJson, formatAdminError } from "../lib/admin-api";
import type { AdminContentDetail, AdminContentSummary } from "../types";
import { useAdminSession } from "../components";
import {
  ContentStatusBadge,
  DataTablePagination,
  formatDateTime,
  PageHeader,
  SortableHeader,
} from "../components";
import { MediaPickerDialog } from "../components";
import { PublishWorkflowBar } from "../components";
import { SeoEditorPanel } from "../components";
import { TipTapEditor } from "../components";

export function PostsModule() {
  const { notify } = useAdminSession();

  const [searchInput, setSearchInput] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [draftFilter, setDraftFilter] = useState("");

  const auxQuery = useQuery({
    queryKey: ["admin-post-aux-options"],
    queryFn: async () => {
      const [catRes, tagRes, profRes] = await Promise.all([
        adminFetchJson<AdminContentSummary[]>(
          "/api/v1/admin/categories?scope=post&page=1&pageSize=50",
        ),
        adminFetchJson<AdminContentSummary[]>("/api/v1/admin/tags?scope=post&page=1&pageSize=50"),
        adminFetchJson<AdminContentDetail>("/api/v1/admin/profile").catch(() => null),
      ]);
      return {
        categories: catRes.data,
        tags: tagRes.data,
        profile: profRes?.data ? { id: profRes.data.id, title: profRes.data.title } : null,
      };
    },
  });
  const postCategories = auxQuery.data?.categories ?? [];
  const postTags = auxQuery.data?.tags ?? [];
  const profileEntry = auxQuery.data?.profile ?? null;

  const [modalOpen, setModalOpen] = useState(false);
  const [editorTab, setEditorTab] = useState("editor");
  const [editing, setEditing] = useState<AdminContentDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [slug, setSlug] = useState("");
  const [title, setTitle] = useState("");
  const [summary, setSummary] = useState("");
  const [featured, setFeatured] = useState(false);
  const [sortOrder, setSortOrder] = useState(0);
  const [authorEntryId, setAuthorEntryId] = useState<string>("");
  const [coverMediaId, setCoverMediaId] = useState<string | null>(null);
  const [selectedTaxonomies, setSelectedTaxonomies] = useState<string[]>([]);
  const [bodyJson, setBodyJson] = useState<Record<string, unknown> | null>(null);
  const [editorInstanceKey, setEditorInstanceKey] = useState(0);
  const [coverPickerOpen, setCoverPickerOpen] = useState(false);

  const {
    result,
    tableQuery,
    currentPage,
    setCurrentPage,
    pageSize,
    setPageSize,
    pageCount,
    sorters,
    setSorters,
    setFilters,
  } = useTable<AdminContentSummary>({
    resource: "posts",
    pagination: { currentPage: 1, pageSize: 12 },
    sorters: { initial: [{ field: "updatedAt", order: "desc" }] },
    syncWithLocation: false,
  });

  const { mutateAsync: createPost, mutation: createMutation } = useCreate<AdminContentDetail>();
  const { mutateAsync: updatePost, mutation: updateMutation } = useUpdate<AdminContentDetail>();

  const bodyMetrics = useMemo(() => (bodyJson ? inspectBody(bodyJson) : null), [bodyJson]);

  function applyFilters(nextQ: string, nextStatus: string, nextDraft: string) {
    setFilters(
      [
        { field: "q", operator: "contains", value: nextQ.trim() || undefined },
        { field: "status", operator: "eq", value: nextStatus || undefined },
        { field: "hasDraftChanges", operator: "eq", value: nextDraft || undefined },
      ],
      "replace",
    );
    setCurrentPage(1);
  }

  function openCreate() {
    setEditing(null);
    setEditorTab("editor");
    setSlug("");
    setTitle("");
    setSummary("");
    setFeatured(false);
    setSortOrder(0);
    setAuthorEntryId(profileEntry?.id ?? "");
    setCoverMediaId(null);
    setSelectedTaxonomies([]);
    setBodyJson(null);
    setFormError(null);
    setEditorInstanceKey((k) => k + 1);
    void auxQuery.refetch();
    setModalOpen(true);
  }

  async function openEdit(id: string) {
    setFormError(null);
    setLoadingDetail(true);
    setModalOpen(true);
    void auxQuery.refetch();
    try {
      const res = await adminFetchJson<AdminContentDetail>(`/api/v1/admin/posts/${id}`);
      const detail = { ...res.data, __etag: res.etag ?? undefined };
      const rev = detail.draft ?? detail.published;
      setEditing(detail);
      setSlug(detail.slug);
      setTitle(rev?.title ?? detail.title);
      setSummary(rev?.summary ?? "");
      setFeatured(rev?.featured ?? false);
      setSortOrder(rev?.sortOrder ?? 0);
      setAuthorEntryId(rev?.authorEntryId ?? "");
      const cover = rev?.media.find((m) => m.purpose === "cover");
      setCoverMediaId(cover?.mediaId ?? null);
      setSelectedTaxonomies((rev?.taxonomies ?? []).map((t) => t.id));
      setBodyJson(rev?.body ?? null);
      setEditorInstanceKey((k) => k + 1);
    } catch (err) {
      setFormError(formatAdminError(err));
    } finally {
      setLoadingDetail(false);
    }
  }

  function toggleTaxonomy(id: string) {
    setSelectedTaxonomies((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  }

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);

    const mediaRefs: MediaReference[] = [];
    if (coverMediaId) {
      mediaRefs.push({ mediaId: coverMediaId, purpose: "cover", position: 0 });
    }

    try {
      if (editing) {
        const res = await updatePost({
          resource: "posts",
          id: editing.id,
          values: {
            ...(editing.firstPublishedAt ? {} : { slug: slug.trim() }),
            title: title.trim(),
            summary: summary.trim() ? summary.trim() : null,
            featured,
            sortOrder,
            authorEntryId: authorEntryId || null,
            taxonomyIds: selectedTaxonomies,
            media: mediaRefs,
            body: bodyJson,
            payload: {},
          },
          meta: { version: editing.version, etag: editing.__etag },
        });
        setEditing(res.data);
        notify({ tone: "success", title: "文章草稿已保存" });
      } else {
        const res = await createPost({
          resource: "posts",
          values: {
            slug: slug.trim(),
            title: title.trim(),
            summary: summary.trim() ? summary.trim() : null,
            featured,
            sortOrder,
            authorEntryId: authorEntryId || null,
            taxonomyIds: selectedTaxonomies,
            media: mediaRefs,
            body: bodyJson,
            payload: {},
          },
        });
        setEditing(res.data);
        notify({ tone: "success", title: "文章草稿已创建" });
      }
      await tableQuery.refetch();
    } catch (err) {
      setFormError(formatAdminError(err));
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="博客管理"
        description="使用受控 TipTap 富文本编辑器撰写技术文章，自动计算目录节点与阅读时间，支持独立 SEO 与发布审核。"
        actions={
          <Button size="sm" onClick={openCreate}>
            <Plus className="h-4 w-4" />
            <span>撰写新文章</span>
          </Button>
        }
      />

      <Card>
        <div className="flex flex-col gap-3 border-b border-border/70 p-4 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-3 left-3 h-4 w-4 text-muted-foreground" />
            <Input
              value={searchInput}
              onChange={(event) => {
                setSearchInput(event.target.value);
                applyFilters(event.target.value, statusFilter, draftFilter);
              }}
              placeholder="搜索文章标题、摘要或 slug…"
              className="pl-9"
            />
          </div>
          <Select
            aria-label="状态筛选"
            value={statusFilter}
            onChange={(event) => {
              setStatusFilter(event.target.value);
              applyFilters(searchInput, event.target.value, draftFilter);
            }}
            className="sm:w-36"
          >
            <option value="">全部状态</option>
            <option value="draft">草稿</option>
            <option value="published">已发布</option>
            <option value="archived">已归档</option>
          </Select>
          <Select
            aria-label="草稿变更筛选"
            value={draftFilter}
            onChange={(event) => {
              setDraftFilter(event.target.value);
              applyFilters(searchInput, statusFilter, event.target.value);
            }}
            className="sm:w-44"
          >
            <option value="">全部修订状态</option>
            <option value="true">仅含未发布草稿</option>
            <option value="false">无未发布草稿</option>
          </Select>
        </div>

        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>
                <SortableHeader
                  field="title"
                  label="文章标题"
                  sorters={sorters}
                  onSortChange={setSorters}
                />
              </TableHead>
              <TableHead>
                <SortableHeader
                  field="slug"
                  label="Slug"
                  sorters={sorters}
                  onSortChange={setSorters}
                />
              </TableHead>
              <TableHead>精选</TableHead>
              <TableHead>
                <SortableHeader
                  field="status"
                  label="状态"
                  sorters={sorters}
                  onSortChange={setSorters}
                />
              </TableHead>
              <TableHead>
                <SortableHeader
                  field="updatedAt"
                  label="更新时间"
                  sorters={sorters}
                  onSortChange={setSorters}
                />
              </TableHead>
              <TableHead className="text-right">操作</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {tableQuery.isLoading ? (
              <TableRow>
                <TableCell colSpan={6} className="py-10 text-center text-muted-foreground">
                  加载中…
                </TableCell>
              </TableRow>
            ) : result.data.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="py-10 text-center text-muted-foreground">
                  暂无博客文章，点击右上角「撰写新文章」。
                </TableCell>
              </TableRow>
            ) : (
              result.data.map((row) => (
                <TableRow key={row.id}>
                  <TableCell className="font-medium text-foreground">{row.title}</TableCell>
                  <TableCell className="font-mono text-xs text-muted-foreground">
                    {row.slug}
                  </TableCell>
                  <TableCell>
                    {row.featured ? <Badge variant="default">精选</Badge> : "—"}
                  </TableCell>
                  <TableCell>
                    <ContentStatusBadge status={row.status} hasDraftChanges={row.hasDraftChanges} />
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {formatDateTime(row.updatedAt)}
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <Link
                        href={`/admin/preview/post/${row.id}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-9 items-center gap-1 rounded-md border border-border px-2.5 text-xs text-muted-foreground hover:bg-accent hover:text-foreground"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        <span>预览</span>
                      </Link>
                      <Button variant="outline" size="sm" onClick={() => void openEdit(row.id)}>
                        <Pencil className="h-3.5 w-3.5" />
                        <span>编辑</span>
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>

        <DataTablePagination
          currentPage={currentPage}
          pageCount={pageCount}
          pageSize={pageSize}
          total={result.total ?? 0}
          onPageChange={setCurrentPage}
          onPageSizeChange={setPageSize}
        />
      </Card>

      <Dialog
        open={modalOpen}
        onOpenChange={setModalOpen}
        title={editing ? `编辑博客 · ${editing.slug}` : "撰写新博客文章"}
        description="TipTap 正文仅允许安全节点与 HTTPS/站内链接；正文插入的图片会自动绑定媒体引用。"
        className="max-w-5xl"
      >
        {loadingDetail ? (
          <p className="py-10 text-center text-sm text-muted-foreground">加载文章中…</p>
        ) : (
          <div className="space-y-5">
            {editing ? (
              <PublishWorkflowBar
                kind="post"
                apiBasePath={`/api/v1/admin/posts/${editing.id}`}
                entryId={editing.id}
                status={editing.status}
                version={editing.version}
                hasDraftChanges={editing.hasDraftChanges}
                onMutated={async () => {
                  await Promise.all([openEdit(editing.id), tableQuery.refetch()]);
                }}
                onDeleted={() => {
                  setModalOpen(false);
                  void tableQuery.refetch();
                }}
              />
            ) : null}

            <Tabs
              value={editorTab}
              onValueChange={setEditorTab}
              items={[
                { value: "editor", label: "正文与 TipTap" },
                { value: "meta", label: "分类、作者与封面" },
                ...(editing ? [{ value: "seo", label: "独立 SEO" }] : []),
              ]}
            >
              {editorTab === "seo" && editing ? (
                <SeoEditorPanel
                  resource="posts"
                  entryId={editing.id}
                  slug={editing.slug}
                  fallbackTitle={title || editing.title}
                  fallbackDescription={summary}
                  version={editing.version}
                  etag={editing.__etag}
                  onSaved={async () => {
                    await Promise.all([openEdit(editing.id), tableQuery.refetch()]);
                  }}
                />
              ) : (
                <form onSubmit={handleSave} className="space-y-4">
                  {formError ? <Alert variant="destructive">{formError}</Alert> : null}

                  {editorTab === "editor" ? (
                    <div className="space-y-4">
                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div className="space-y-1.5">
                          <Label htmlFor="post-slug">Slug（首次发布后不可改）*</Label>
                          <Input
                            id="post-slug"
                            required
                            disabled={Boolean(editing?.firstPublishedAt)}
                            value={slug}
                            onChange={(event) => setSlug(event.target.value)}
                            placeholder="postgres-transactional-outbox"
                          />
                        </div>
                        <div className="space-y-1.5">
                          <Label htmlFor="post-title">文章标题 *</Label>
                          <Input
                            id="post-title"
                            required
                            value={title}
                            onChange={(event) => setTitle(event.target.value)}
                          />
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <Label htmlFor="post-summary">摘要（用于列表卡片与默认 SEO 描述）</Label>
                        <Textarea
                          id="post-summary"
                          rows={2}
                          value={summary}
                          onChange={(event) => setSummary(event.target.value)}
                        />
                      </div>

                      <div className="space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <Label>文章正文（TipTap 富文本）</Label>
                          {bodyMetrics ? (
                            <span className="text-xs text-muted-foreground">
                              约 {bodyMetrics.readingMinutes} 分钟阅读 ·{" "}
                              {bodyMetrics.headings.length} 个目录标题 · {bodyMetrics.images.length}{" "}
                              张插图
                            </span>
                          ) : null}
                        </div>
                        <TipTapEditor
                          key={`post-editor-${editorInstanceKey}`}
                          value={bodyJson}
                          onChange={setBodyJson}
                        />
                      </div>
                    </div>
                  ) : null}

                  {editorTab === "meta" ? (
                    <div className="space-y-5">
                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div className="space-y-1.5">
                          <Label htmlFor="post-author">关联作者档案</Label>
                          <Select
                            id="post-author"
                            value={authorEntryId}
                            onChange={(event) => setAuthorEntryId(event.target.value)}
                          >
                            <option value="">不指定作者</option>
                            {profileEntry ? (
                              <option value={profileEntry.id}>
                                {profileEntry.title}（个人资料单例）
                              </option>
                            ) : null}
                          </Select>
                        </div>

                        <div className="flex items-center justify-between rounded-md border border-border bg-background/60 px-3.5 py-2.5">
                          <div>
                            <p className="text-xs font-medium">精选文章</p>
                            <p className="text-[11px] text-muted-foreground">
                              在博客精选区优先展示
                            </p>
                          </div>
                          <Switch checked={featured} onCheckedChange={setFeatured} />
                        </div>
                      </div>

                      {/* Cover */}
                      <div className="space-y-2 rounded-lg border border-border bg-background/50 p-4">
                        <div className="flex items-center justify-between">
                          <Label>文章封面图（cover）</Label>
                          <div className="flex gap-2">
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => setCoverPickerOpen(true)}
                            >
                              <ImageIcon className="h-3.5 w-3.5" />
                              <span>{coverMediaId ? "更换封面" : "选择封面"}</span>
                            </Button>
                            {coverMediaId ? (
                              <Button
                                variant="ghost"
                                size="icon"
                                onClick={() => setCoverMediaId(null)}
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            ) : null}
                          </div>
                        </div>
                        {coverMediaId ? (
                          <img
                            src={`/api/v1/admin/media/${coverMediaId}/file?variant=display`}
                            alt="文章封面"
                            className="max-h-44 rounded-md border border-border object-cover"
                          />
                        ) : (
                          <p className="text-xs text-muted-foreground">尚未选择封面图。</p>
                        )}
                      </div>

                      {/* Post categories & tags */}
                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div className="space-y-2 rounded-md border border-border bg-background/40 p-3">
                          <Label>文章分类（scope=post）</Label>
                          {postCategories.length === 0 ? (
                            <p className="text-xs text-muted-foreground">暂无文章分类。</p>
                          ) : (
                            <div className="flex flex-wrap gap-2">
                              {postCategories.map((cat) => {
                                const checked = selectedTaxonomies.includes(cat.id);
                                return (
                                  <button
                                    key={cat.id}
                                    type="button"
                                    onClick={() => toggleTaxonomy(cat.id)}
                                    className={`cursor-pointer rounded-md border px-2.5 py-1 text-xs ${
                                      checked
                                        ? "border-primary bg-primary/20 text-primary"
                                        : "border-border text-muted-foreground hover:text-foreground"
                                    }`}
                                  >
                                    {cat.title}
                                    {cat.status !== "published" ? "（草稿）" : ""}
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </div>

                        <div className="space-y-2 rounded-md border border-border bg-background/40 p-3">
                          <Label>文章标签（scope=post）</Label>
                          {postTags.length === 0 ? (
                            <p className="text-xs text-muted-foreground">暂无文章标签。</p>
                          ) : (
                            <div className="flex flex-wrap gap-2">
                              {postTags.map((tag) => {
                                const checked = selectedTaxonomies.includes(tag.id);
                                return (
                                  <button
                                    key={tag.id}
                                    type="button"
                                    onClick={() => toggleTaxonomy(tag.id)}
                                    className={`cursor-pointer rounded-md border px-2.5 py-1 text-xs ${
                                      checked
                                        ? "border-primary bg-primary/20 text-primary"
                                        : "border-border text-muted-foreground hover:text-foreground"
                                    }`}
                                  >
                                    #{tag.title}
                                    {tag.status !== "published" ? "（草稿）" : ""}
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  ) : null}

                  <div className="flex justify-end gap-2 border-t border-border/70 pt-4">
                    <Button variant="outline" onClick={() => setModalOpen(false)}>
                      关闭
                    </Button>
                    <Button
                      type="submit"
                      disabled={createMutation.isPending || updateMutation.isPending}
                    >
                      <Save className="h-4 w-4" />
                      <span>{editing ? "保存文章草稿" : "创建文章草稿"}</span>
                    </Button>
                  </div>
                </form>
              )}
            </Tabs>
          </div>
        )}
      </Dialog>

      <MediaPickerDialog
        open={coverPickerOpen}
        onOpenChange={setCoverPickerOpen}
        kind="image"
        selectedId={coverMediaId}
        title="选择文章封面图"
        onSelect={(asset) => setCoverMediaId(asset.id)}
      />
    </div>
  );
}
