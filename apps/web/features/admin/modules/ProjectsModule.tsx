"use client";

import { useCreate, useTable, useUpdate } from "@refinedev/core";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowDown,
  ArrowUp,
  Eye,
  Film,
  Image as ImageIcon,
  Pencil,
  Plus,
  Save,
  Search,
  Trash2,
  X,
} from "lucide-react";
import Link from "next/link";
import { type FormEvent, useState } from "react";
import type { MediaReference, ProjectVideo } from "@psyduck/contracts";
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
  type LinkPair,
  LinksListEditor,
  PageHeader,
  SortableHeader,
  StringListEditor,
} from "../components";
import { MediaPickerDialog } from "../components";
import { PublishWorkflowBar } from "../components";
import { SeoEditorPanel } from "../components";
import { TipTapEditor } from "../components";

type GalleryItem = {
  mediaId: string;
  altOverride: string;
};

type VideoDraft = {
  title: string;
  url: string;
  posterMediaId: string | null;
  caption: string;
};

export function ProjectsModule() {
  const { notify } = useAdminSession();

  // Table filter state
  const [searchInput, setSearchInput] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [draftFilter, setDraftFilter] = useState("");

  // Taxonomy options for project scope via TanStack Query
  const taxQuery = useQuery({
    queryKey: ["admin-project-taxonomies"],
    queryFn: async () => {
      const [catRes, tagRes] = await Promise.all([
        adminFetchJson<AdminContentSummary[]>(
          "/api/v1/admin/categories?scope=project&page=1&pageSize=50",
        ),
        adminFetchJson<AdminContentSummary[]>(
          "/api/v1/admin/tags?scope=project&page=1&pageSize=50",
        ),
      ]);
      return { categories: catRes.data, tags: tagRes.data };
    },
  });
  const projectCategories = taxQuery.data?.categories ?? [];
  const projectTags = taxQuery.data?.tags ?? [];

  // Editor modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editorTab, setEditorTab] = useState("basic");
  const [editing, setEditing] = useState<AdminContentDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Project fields
  const [slug, setSlug] = useState("");
  const [title, setTitle] = useState("");
  const [summary, setSummary] = useState("");
  const [role, setRole] = useState("");
  const [period, setPeriod] = useState("");
  const [featured, setFeatured] = useState(false);
  const [sortOrder, setSortOrder] = useState(0);
  const [stack, setStack] = useState<string[]>([]);
  const [stackInput, setStackInput] = useState("");
  const [selectedTaxonomies, setSelectedTaxonomies] = useState<string[]>([]);
  const [context, setContext] = useState("");
  const [responsibilities, setResponsibilities] = useState<string[]>([]);
  const [architecture, setArchitecture] = useState("");
  const [challenges, setChallenges] = useState<string[]>([]);
  const [outcomes, setOutcomes] = useState<string[]>([]);
  const [links, setLinks] = useState<LinkPair[]>([]);
  const [coverMediaId, setCoverMediaId] = useState<string | null>(null);
  const [gallery, setGallery] = useState<GalleryItem[]>([]);
  const [videos, setVideos] = useState<VideoDraft[]>([]);
  const [bodyJson, setBodyJson] = useState<Record<string, unknown> | null>(null);
  const [editorInstanceKey, setEditorInstanceKey] = useState(0);

  // Media picker targets
  const [pickerTarget, setPickerTarget] = useState<
    null | { type: "cover" } | { type: "gallery" } | { type: "video-poster"; index: number }
  >(null);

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
    resource: "projects",
    pagination: { currentPage: 1, pageSize: 12 },
    sorters: { initial: [{ field: "updatedAt", order: "desc" }] },
    syncWithLocation: false,
  });

  const { mutateAsync: createProject, mutation: createMutation } = useCreate<AdminContentDetail>();
  const { mutateAsync: updateProject, mutation: updateMutation } = useUpdate<AdminContentDetail>();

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

  function resetForm() {
    setEditing(null);
    setEditorTab("basic");
    setSlug("");
    setTitle("");
    setSummary("");
    setRole("");
    setPeriod("");
    setFeatured(false);
    setSortOrder(0);
    setStack([]);
    setStackInput("");
    setSelectedTaxonomies([]);
    setContext("");
    setResponsibilities([]);
    setArchitecture("");
    setChallenges([]);
    setOutcomes([]);
    setLinks([]);
    setCoverMediaId(null);
    setGallery([]);
    setVideos([]);
    setBodyJson(null);
    setFormError(null);
    setEditorInstanceKey((k) => k + 1);
  }

  function openCreate() {
    resetForm();
    void taxQuery.refetch();
    setModalOpen(true);
  }

  async function openEdit(id: string) {
    setFormError(null);
    setLoadingDetail(true);
    setModalOpen(true);
    void taxQuery.refetch();
    try {
      const res = await adminFetchJson<AdminContentDetail>(`/api/v1/admin/projects/${id}`);
      const detail = { ...res.data, __etag: res.etag ?? undefined };
      const rev = detail.draft ?? detail.published;
      const p = rev?.payload ?? {};
      setEditing(detail);
      setSlug(detail.slug);
      setTitle(rev?.title ?? detail.title);
      setSummary(rev?.summary ?? "");
      setRole(String(p.role ?? ""));
      setPeriod(typeof p.period === "string" ? p.period : "");
      setFeatured(rev?.featured ?? false);
      setSortOrder(rev?.sortOrder ?? 0);
      setStack(Array.isArray(p.stack) ? (p.stack as string[]) : []);
      setStackInput("");
      setSelectedTaxonomies((rev?.taxonomies ?? []).map((t) => t.id));
      setContext(String(p.context ?? ""));
      setResponsibilities(
        Array.isArray(p.responsibilities) ? (p.responsibilities as string[]) : [],
      );
      setArchitecture(typeof p.architecture === "string" ? p.architecture : "");
      setChallenges(Array.isArray(p.challenges) ? (p.challenges as string[]) : []);
      setOutcomes(Array.isArray(p.outcomes) ? (p.outcomes as string[]) : []);
      setLinks(Array.isArray(p.links) ? (p.links as LinkPair[]) : []);
      const cover = rev?.media.find((m) => m.purpose === "cover");
      setCoverMediaId(cover?.mediaId ?? null);
      setGallery(
        (rev?.media ?? [])
          .filter((m) => m.purpose === "gallery")
          .sort((a, b) => a.position - b.position)
          .map((m) => ({ mediaId: m.mediaId, altOverride: m.altOverride ?? "" })),
      );
      setVideos(
        Array.isArray(p.videos)
          ? (p.videos as ProjectVideo[]).map((v) => ({
              title: v.title,
              url: v.url,
              posterMediaId: v.posterMediaId ?? null,
              caption: v.caption ?? "",
            }))
          : [],
      );
      setBodyJson(rev?.body ?? null);
      setEditorInstanceKey((k) => k + 1);
    } catch (err) {
      setFormError(formatAdminError(err));
    } finally {
      setLoadingDetail(false);
    }
  }

  function addStackTag() {
    const trimmed = stackInput.trim();
    if (!trimmed) return;
    if (!stack.includes(trimmed) && stack.length < 30) {
      setStack([...stack, trimmed]);
    }
    setStackInput("");
  }

  function toggleTaxonomy(id: string) {
    setSelectedTaxonomies((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  }

  function moveGallery(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= gallery.length) return;
    const next = [...gallery];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    setGallery(next);
  }

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);

    const mediaRefs: MediaReference[] = [];
    if (coverMediaId) {
      mediaRefs.push({ mediaId: coverMediaId, purpose: "cover", position: 0 });
    }
    gallery.forEach((item, index) => {
      mediaRefs.push({
        mediaId: item.mediaId,
        purpose: "gallery",
        position: index,
        altOverride: item.altOverride.trim() ? item.altOverride.trim() : null,
      });
    });

    const cleanedVideos = videos
      .filter((v) => v.title.trim() && v.url.trim())
      .map((v) => ({
        title: v.title.trim(),
        url: v.url.trim(),
        posterMediaId: v.posterMediaId,
        caption: v.caption.trim() ? v.caption.trim() : null,
      }));

    const cleanedLinks = links
      .filter((l) => l.label.trim() && l.url.trim())
      .map((l) => ({ label: l.label.trim(), url: l.url.trim() }));

    const payload = {
      role: role.trim(),
      period: period.trim() ? period.trim() : null,
      stack,
      context: context.trim(),
      responsibilities: responsibilities.map((s) => s.trim()).filter(Boolean),
      architecture: architecture.trim() ? architecture.trim() : null,
      challenges: challenges.map((s) => s.trim()).filter(Boolean),
      outcomes: outcomes.map((s) => s.trim()).filter(Boolean),
      links: cleanedLinks,
      videos: cleanedVideos,
    };

    try {
      if (editing) {
        const res = await updateProject({
          resource: "projects",
          id: editing.id,
          values: {
            ...(editing.firstPublishedAt ? {} : { slug: slug.trim() }),
            title: title.trim(),
            summary: summary.trim() ? summary.trim() : null,
            featured,
            sortOrder,
            taxonomyIds: selectedTaxonomies,
            media: mediaRefs,
            body: bodyJson,
            payload,
          },
          meta: { version: editing.version, etag: editing.__etag },
        });
        setEditing(res.data);
        notify({ tone: "success", title: "项目草稿已保存" });
      } else {
        const res = await createProject({
          resource: "projects",
          values: {
            slug: slug.trim(),
            title: title.trim(),
            summary: summary.trim() ? summary.trim() : null,
            featured,
            sortOrder,
            taxonomyIds: selectedTaxonomies,
            media: mediaRefs,
            body: bodyJson,
            payload,
          },
        });
        setEditing(res.data);
        notify({ tone: "success", title: "项目草稿已创建" });
      }
      await tableQuery.refetch();
    } catch (err) {
      setFormError(formatAdminError(err));
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="项目管理"
        description="管理工程案例的项目背景、多图画廊、演示视频、技术栈标签、分类标签、独立 SEO 与审核发布流程。"
        actions={
          <Button size="sm" onClick={openCreate}>
            <Plus className="h-4 w-4" />
            <span>新建项目案例</span>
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
              placeholder="搜索项目标题、摘要或 slug…"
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

        {tableQuery.error ? (
          <div className="p-4">
            <Alert variant="destructive">{formatAdminError(tableQuery.error)}</Alert>
          </div>
        ) : null}

        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>
                <SortableHeader
                  field="title"
                  label="项目标题"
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
                  暂无项目案例，点击右上角「新建项目案例」。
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
                        href={`/admin/preview/project/${row.id}`}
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
        title={editing ? `编辑项目 · ${editing.slug}` : "新建项目案例"}
        description="支持多图画廊、HTTPS 演示视频、技术栈标签、TipTap 详情与独立 SEO 配置。发布需填写审核编号。"
        className="max-w-5xl"
      >
        {loadingDetail ? (
          <p className="py-10 text-center text-sm text-muted-foreground">正在加载项目详情…</p>
        ) : (
          <div className="space-y-5">
            {editing ? (
              <PublishWorkflowBar
                kind="project"
                apiBasePath={`/api/v1/admin/projects/${editing.id}`}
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
                { value: "basic", label: "基础与技术栈" },
                { value: "media", label: `多图与视频 (${gallery.length + videos.length})` },
                { value: "content", label: "案例结构与正文" },
                ...(editing ? [{ value: "seo", label: "独立 SEO" }] : []),
              ]}
            >
              {editorTab === "seo" && editing ? (
                <SeoEditorPanel
                  resource="projects"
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
                <form onSubmit={handleSave} className="space-y-5">
                  {formError ? <Alert variant="destructive">{formError}</Alert> : null}

                  {editorTab === "basic" ? (
                    <div className="space-y-4">
                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div className="space-y-1.5">
                          <Label htmlFor="proj-slug">Slug（首次发布后不可改）*</Label>
                          <Input
                            id="proj-slug"
                            required
                            disabled={Boolean(editing?.firstPublishedAt)}
                            value={slug}
                            onChange={(event) => setSlug(event.target.value)}
                            placeholder="personal-brand-platform"
                          />
                        </div>
                        <div className="space-y-1.5">
                          <Label htmlFor="proj-title">项目标题 *</Label>
                          <Input
                            id="proj-title"
                            required
                            value={title}
                            onChange={(event) => setTitle(event.target.value)}
                          />
                        </div>
                        <div className="space-y-1.5">
                          <Label htmlFor="proj-role">个人角色 *</Label>
                          <Input
                            id="proj-role"
                            required
                            value={role}
                            onChange={(event) => setRole(event.target.value)}
                            placeholder="Lead Full-Stack Engineer"
                          />
                        </div>
                        <div className="space-y-1.5">
                          <Label htmlFor="proj-period">时间周期</Label>
                          <Input
                            id="proj-period"
                            value={period}
                            onChange={(event) => setPeriod(event.target.value)}
                            placeholder="2025 – 2026"
                          />
                        </div>
                        <div className="space-y-1.5">
                          <Label htmlFor="proj-sort">排序权重</Label>
                          <Input
                            id="proj-sort"
                            type="number"
                            min={0}
                            max={100000}
                            value={sortOrder}
                            onChange={(event) => setSortOrder(Number(event.target.value))}
                          />
                        </div>
                        <div className="flex items-center justify-between rounded-md border border-border bg-background/60 px-3.5 py-2.5">
                          <div>
                            <p className="text-xs font-medium">首页精选项目</p>
                            <p className="text-[11px] text-muted-foreground">
                              精选项目将在公开列表顶部优先展示
                            </p>
                          </div>
                          <Switch checked={featured} onCheckedChange={setFeatured} />
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <Label htmlFor="proj-summary">项目摘要</Label>
                        <Textarea
                          id="proj-summary"
                          rows={2}
                          value={summary}
                          onChange={(event) => setSummary(event.target.value)}
                        />
                      </div>

                      {/* Tech Stack Tags */}
                      <div className="space-y-2">
                        <Label htmlFor="proj-stack-input">技术栈标签（stack）</Label>
                        <div className="flex gap-2">
                          <Input
                            id="proj-stack-input"
                            value={stackInput}
                            onChange={(event) => setStackInput(event.target.value)}
                            onKeyDown={(event) => {
                              if (event.key === "Enter") {
                                event.preventDefault();
                                addStackTag();
                              }
                            }}
                            placeholder="输入技术名称回车添加（如 Next.js、Hono、PostgreSQL）"
                          />
                          <Button variant="secondary" size="sm" onClick={addStackTag}>
                            添加标签
                          </Button>
                        </div>
                        {stack.length > 0 ? (
                          <div className="flex flex-wrap gap-1.5 pt-1">
                            {stack.map((tech) => (
                              <Badge key={tech} variant="default" className="gap-1 pr-1">
                                <span>{tech}</span>
                                <button
                                  type="button"
                                  aria-label={`移除 ${tech}`}
                                  onClick={() => setStack(stack.filter((s) => s !== tech))}
                                  className="rounded-full p-0.5 hover:bg-black/20"
                                >
                                  <X className="h-3 w-3" />
                                </button>
                              </Badge>
                            ))}
                          </div>
                        ) : null}
                      </div>

                      {/* Project Categories & Tags */}
                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div className="space-y-2 rounded-md border border-border bg-background/40 p-3">
                          <Label>关联项目分类（scope=project）</Label>
                          {projectCategories.length === 0 ? (
                            <p className="text-xs text-muted-foreground">
                              暂无项目分类，请先在「分类与标签」中创建。
                            </p>
                          ) : (
                            <div className="flex flex-wrap gap-2">
                              {projectCategories.map((cat) => {
                                const checked = selectedTaxonomies.includes(cat.id);
                                return (
                                  <button
                                    key={cat.id}
                                    type="button"
                                    onClick={() => toggleTaxonomy(cat.id)}
                                    className={`cursor-pointer rounded-md border px-2.5 py-1 text-xs transition-colors ${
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
                          <Label>关联项目标签（scope=project）</Label>
                          {projectTags.length === 0 ? (
                            <p className="text-xs text-muted-foreground">暂无项目标签。</p>
                          ) : (
                            <div className="flex flex-wrap gap-2">
                              {projectTags.map((tag) => {
                                const checked = selectedTaxonomies.includes(tag.id);
                                return (
                                  <button
                                    key={tag.id}
                                    type="button"
                                    onClick={() => toggleTaxonomy(tag.id)}
                                    className={`cursor-pointer rounded-md border px-2.5 py-1 text-xs transition-colors ${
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

                  {editorTab === "media" ? (
                    <div className="space-y-6">
                      {/* Cover */}
                      <div className="space-y-2 rounded-lg border border-border bg-background/50 p-4">
                        <div className="flex items-center justify-between">
                          <Label>封面图（cover）</Label>
                          <div className="flex gap-2">
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => setPickerTarget({ type: "cover" })}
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
                            alt="项目封面"
                            className="max-h-48 rounded-md border border-border object-cover"
                          />
                        ) : (
                          <p className="text-xs text-muted-foreground">尚未选择封面图。</p>
                        )}
                      </div>

                      {/* Multi-image Gallery */}
                      <div className="space-y-3 rounded-lg border border-border bg-background/50 p-4">
                        <div className="flex items-center justify-between">
                          <div>
                            <Label>多图画廊（gallery）</Label>
                            <p className="text-[11px] text-muted-foreground">
                              可添加多张界面截图或架构示意图，支持排序与自定义图片说明。
                            </p>
                          </div>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setPickerTarget({ type: "gallery" })}
                          >
                            <Plus className="h-3.5 w-3.5" />
                            <span>添加画廊图片</span>
                          </Button>
                        </div>

                        {gallery.length === 0 ? (
                          <p className="text-xs text-muted-foreground">尚未添加画廊图片。</p>
                        ) : (
                          <div className="space-y-2.5">
                            {gallery.map((item, idx) => (
                              <div
                                key={`${item.mediaId}-${idx}`}
                                className="flex flex-col gap-3 rounded-md border border-border bg-card p-3 sm:flex-row sm:items-center"
                              >
                                <img
                                  src={`/api/v1/admin/media/${item.mediaId}/file?variant=thumbnail`}
                                  alt={item.altOverride || `画廊图 ${idx + 1}`}
                                  className="h-16 w-28 shrink-0 rounded border border-border object-cover"
                                />
                                <Input
                                  value={item.altOverride}
                                  onChange={(event) => {
                                    const next = [...gallery];
                                    next[idx] = { ...item, altOverride: event.target.value };
                                    setGallery(next);
                                  }}
                                  placeholder="图片替代文本 / 图注（可选）"
                                  className="flex-1"
                                />
                                <div className="flex items-center gap-1">
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    disabled={idx === 0}
                                    onClick={() => moveGallery(idx, -1)}
                                    aria-label="上移图片"
                                  >
                                    <ArrowUp className="h-4 w-4" />
                                  </Button>
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    disabled={idx === gallery.length - 1}
                                    onClick={() => moveGallery(idx, 1)}
                                    aria-label="下移图片"
                                  >
                                    <ArrowDown className="h-4 w-4" />
                                  </Button>
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    onClick={() => setGallery(gallery.filter((_, i) => i !== idx))}
                                    aria-label="删除画廊图片"
                                  >
                                    <Trash2 className="h-4 w-4 text-red-300" />
                                  </Button>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* Project Videos */}
                      <div className="space-y-3 rounded-lg border border-border bg-background/50 p-4">
                        <div className="flex items-center justify-between">
                          <div>
                            <Label>演示视频（videos）</Label>
                            <p className="text-[11px] text-muted-foreground">
                              配置经授权的 HTTPS 视频地址（MP4/WebM 或演示视频链接）及可选封面图。
                            </p>
                          </div>
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={videos.length >= 10}
                            onClick={() =>
                              setVideos([
                                ...videos,
                                { title: "", url: "", posterMediaId: null, caption: "" },
                              ])
                            }
                          >
                            <Film className="h-3.5 w-3.5" />
                            <span>添加视频</span>
                          </Button>
                        </div>

                        {videos.length === 0 ? (
                          <p className="text-xs text-muted-foreground">尚未添加项目演示视频。</p>
                        ) : (
                          <div className="space-y-3">
                            {videos.map((video, idx) => (
                              <div
                                key={idx}
                                className="space-y-2.5 rounded-md border border-border bg-card p-3"
                              >
                                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                                  <Input
                                    value={video.title}
                                    placeholder="视频标题（如 交互演示录屏）"
                                    onChange={(event) => {
                                      const next = [...videos];
                                      next[idx] = { ...video, title: event.target.value };
                                      setVideos(next);
                                    }}
                                  />
                                  <Input
                                    value={video.url}
                                    placeholder="https://... 视频地址"
                                    onChange={(event) => {
                                      const next = [...videos];
                                      next[idx] = { ...video, url: event.target.value };
                                      setVideos(next);
                                    }}
                                  />
                                </div>
                                <div className="flex flex-wrap items-center gap-2">
                                  <Input
                                    value={video.caption}
                                    placeholder="视频说明（可选）"
                                    className="flex-1"
                                    onChange={(event) => {
                                      const next = [...videos];
                                      next[idx] = { ...video, caption: event.target.value };
                                      setVideos(next);
                                    }}
                                  />
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() =>
                                      setPickerTarget({ type: "video-poster", index: idx })
                                    }
                                  >
                                    {video.posterMediaId ? "更换视频封面" : "选视频封面"}
                                  </Button>
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    aria-label="删除视频"
                                    onClick={() => setVideos(videos.filter((_, i) => i !== idx))}
                                  >
                                    <Trash2 className="h-4 w-4 text-red-300" />
                                  </Button>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  ) : null}

                  {editorTab === "content" ? (
                    <div className="space-y-4">
                      <div className="space-y-1.5">
                        <Label htmlFor="proj-context">项目背景（context）*</Label>
                        <Textarea
                          id="proj-context"
                          required
                          rows={4}
                          value={context}
                          onChange={(event) => setContext(event.target.value)}
                          placeholder="说明项目目标、业务背景与系统规模（仅填公开允许表述）。"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <Label htmlFor="proj-arch">架构设计与技术取舍</Label>
                        <Textarea
                          id="proj-arch"
                          rows={4}
                          value={architecture}
                          onChange={(event) => setArchitecture(event.target.value)}
                        />
                      </div>

                      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                        <div className="space-y-1.5">
                          <Label>个人职责</Label>
                          <StringListEditor
                            items={responsibilities}
                            onChange={setResponsibilities}
                            placeholder="职责条目…"
                            addLabel="添加职责"
                          />
                        </div>
                        <div className="space-y-1.5">
                          <Label>技术难点</Label>
                          <StringListEditor
                            items={challenges}
                            onChange={setChallenges}
                            placeholder="难点与解法…"
                            addLabel="添加难点"
                          />
                        </div>
                        <div className="space-y-1.5">
                          <Label>已核验成果</Label>
                          <StringListEditor
                            items={outcomes}
                            onChange={setOutcomes}
                            placeholder="可公开量化或工程成果…"
                            addLabel="添加成果"
                          />
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <Label>公开外部链接（演示、开源仓库等）</Label>
                        <LinksListEditor items={links} onChange={setLinks} />
                      </div>

                      <div className="space-y-1.5">
                        <Label>补充长文详情（TipTap 富文本，可选）</Label>
                        <TipTapEditor
                          key={`proj-editor-${editorInstanceKey}`}
                          value={bodyJson}
                          onChange={setBodyJson}
                        />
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
                      <span>{editing ? "保存项目草稿" : "创建项目草稿"}</span>
                    </Button>
                  </div>
                </form>
              )}
            </Tabs>
          </div>
        )}
      </Dialog>

      <MediaPickerDialog
        open={pickerTarget !== null}
        onOpenChange={(open) => {
          if (!open) setPickerTarget(null);
        }}
        kind="image"
        selectedId={
          pickerTarget?.type === "cover"
            ? coverMediaId
            : pickerTarget?.type === "video-poster"
              ? videos[pickerTarget.index]?.posterMediaId
              : null
        }
        onSelect={(asset) => {
          if (!pickerTarget) return;
          if (pickerTarget.type === "cover") {
            setCoverMediaId(asset.id);
          } else if (pickerTarget.type === "gallery") {
            if (!gallery.some((g) => g.mediaId === asset.id)) {
              setGallery([...gallery, { mediaId: asset.id, altOverride: asset.altText ?? "" }]);
            }
          } else if (pickerTarget.type === "video-poster") {
            const next = [...videos];
            if (next[pickerTarget.index]) {
              next[pickerTarget.index] = {
                ...next[pickerTarget.index],
                posterMediaId: asset.id,
              };
              setVideos(next);
            }
          }
        }}
      />
    </div>
  );
}
