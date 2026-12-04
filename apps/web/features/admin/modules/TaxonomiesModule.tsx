"use client";

import { useCreate, useTable, useUpdate } from "@refinedev/core";
import { Pencil, Plus, Save, Search } from "lucide-react";
import { type FormEvent, useState } from "react";
import type { TaxonomyScope } from "@psyduck/contracts";
import { Alert } from "@psyduck/ui/components/alert";
import { Badge } from "@psyduck/ui/components/badge";
import { Button } from "@psyduck/ui/components/button";
import { Card } from "@psyduck/ui/components/card";
import { Dialog } from "@psyduck/ui/components/dialog";
import { Input } from "@psyduck/ui/components/input";
import { Label } from "@psyduck/ui/components/label";
import { Select } from "@psyduck/ui/components/select";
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
import { PublishWorkflowBar } from "../components";

function TaxonomyTablePanel({ resource }: { resource: "categories" | "tags" }) {
  const { notify } = useAdminSession();
  const kind = resource === "categories" ? "category" : "tag";
  const labelText = resource === "categories" ? "分类" : "标签";

  const [searchInput, setSearchInput] = useState("");
  const [scopeFilter, setScopeFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<AdminContentDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  const [slug, setSlug] = useState("");
  const [scope, setScope] = useState<TaxonomyScope>("project");
  const [label, setLabel] = useState("");
  const [description, setDescription] = useState("");
  const [sortOrder, setSortOrder] = useState(0);
  const [formError, setFormError] = useState<string | null>(null);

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
    resource,
    pagination: { currentPage: 1, pageSize: 12 },
    sorters: { initial: [{ field: "sortOrder", order: "asc" }] },
    syncWithLocation: false,
  });

  const { mutateAsync: createItem, mutation: createMutation } = useCreate<AdminContentDetail>();
  const { mutateAsync: updateItem, mutation: updateMutation } = useUpdate<AdminContentDetail>();

  function applyFilters(nextQ: string, nextScope: string, nextStatus: string) {
    setFilters(
      [
        { field: "q", operator: "contains", value: nextQ.trim() || undefined },
        { field: "scope", operator: "eq", value: nextScope || undefined },
        { field: "status", operator: "eq", value: nextStatus || undefined },
      ],
      "replace",
    );
    setCurrentPage(1);
  }

  function openCreate() {
    setEditing(null);
    setSlug("");
    setScope(resource === "tags" ? "post" : "project");
    setLabel("");
    setDescription("");
    setSortOrder(0);
    setFormError(null);
    setModalOpen(true);
  }

  async function openEdit(id: string) {
    setFormError(null);
    setLoadingDetail(true);
    setModalOpen(true);
    try {
      const res = await adminFetchJson<AdminContentDetail>(`/api/v1/admin/${resource}/${id}`);
      const detail = { ...res.data, __etag: res.etag ?? undefined };
      const rev = detail.draft ?? detail.published;
      setEditing(detail);
      setSlug(detail.slug);
      setScope((detail.scope as TaxonomyScope) || "project");
      setLabel(String(rev?.payload.label ?? rev?.title ?? ""));
      setDescription(typeof rev?.payload.description === "string" ? rev.payload.description : "");
      setSortOrder(rev?.sortOrder ?? 0);
    } catch (err) {
      setFormError(formatAdminError(err));
    } finally {
      setLoadingDetail(false);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    const payload = {
      label: label.trim(),
      description: description.trim() ? description.trim() : null,
    };

    try {
      if (editing) {
        const res = await updateItem({
          resource,
          id: editing.id,
          values: {
            ...(editing.firstPublishedAt ? {} : { slug: slug.trim() }),
            title: payload.label,
            sortOrder,
            payload,
          },
          meta: { version: editing.version, etag: editing.__etag },
        });
        setEditing(res.data);
        notify({ tone: "success", title: `${labelText}草稿已保存` });
      } else {
        const res = await createItem({
          resource,
          values: {
            slug: slug.trim(),
            scope,
            title: payload.label,
            sortOrder,
            payload,
          },
        });
        setEditing(res.data);
        notify({ tone: "success", title: `已创建${labelText}草稿` });
      }
      await tableQuery.refetch();
    } catch (err) {
      setFormError(formatAdminError(err));
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Button size="sm" onClick={openCreate}>
          <Plus className="h-4 w-4" />
          <span>新增{labelText}</span>
        </Button>
      </div>

      <Card>
        <div className="flex flex-col gap-3 border-b border-border/70 p-4 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-3 left-3 h-4 w-4 text-muted-foreground" />
            <Input
              value={searchInput}
              onChange={(event) => {
                setSearchInput(event.target.value);
                applyFilters(event.target.value, scopeFilter, statusFilter);
              }}
              placeholder={`搜索${labelText}名称或 slug…`}
              className="pl-9"
            />
          </div>
          <Select
            aria-label="作用域筛选"
            value={scopeFilter}
            onChange={(event) => {
              setScopeFilter(event.target.value);
              applyFilters(searchInput, event.target.value, statusFilter);
            }}
            className="sm:w-40"
          >
            <option value="">全部作用域</option>
            <option value="project">项目（project）</option>
            <option value="post">博客（post）</option>
          </Select>
          <Select
            aria-label="状态筛选"
            value={statusFilter}
            onChange={(event) => {
              setStatusFilter(event.target.value);
              applyFilters(searchInput, scopeFilter, event.target.value);
            }}
            className="sm:w-40"
          >
            <option value="">全部状态</option>
            <option value="draft">草稿</option>
            <option value="published">已发布</option>
            <option value="archived">已归档</option>
          </Select>
        </div>

        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>
                <SortableHeader
                  field="title"
                  label="显示名称"
                  sorters={sorters}
                  onSortChange={setSorters}
                />
              </TableHead>
              <TableHead>作用域</TableHead>
              <TableHead>
                <SortableHeader
                  field="slug"
                  label="Slug"
                  sorters={sorters}
                  onSortChange={setSorters}
                />
              </TableHead>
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
                  暂无{labelText}数据。
                </TableCell>
              </TableRow>
            ) : (
              result.data.map((row) => (
                <TableRow key={row.id}>
                  <TableCell className="font-medium text-foreground">{row.title}</TableCell>
                  <TableCell>
                    <Badge variant="secondary">{row.scope === "project" ? "项目" : "博客"}</Badge>
                  </TableCell>
                  <TableCell className="font-mono text-xs text-muted-foreground">
                    {row.slug}
                  </TableCell>
                  <TableCell>
                    <ContentStatusBadge status={row.status} hasDraftChanges={row.hasDraftChanges} />
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {formatDateTime(row.updatedAt)}
                  </TableCell>
                  <TableCell className="text-right">
                    <Button variant="outline" size="sm" onClick={() => void openEdit(row.id)}>
                      <Pencil className="h-3.5 w-3.5" />
                      <span>编辑</span>
                    </Button>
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
        title={editing ? `编辑${labelText} · ${editing.slug}` : `新增${labelText}`}
        description="仍在被在线项目或文章引用的分类/标签无法直接归档或删除（后端返回 409 冲突保护）。"
        className="max-w-2xl"
      >
        {loadingDetail ? (
          <p className="py-8 text-center text-sm text-muted-foreground">加载中…</p>
        ) : (
          <div className="space-y-5">
            {editing ? (
              <PublishWorkflowBar
                kind={kind}
                apiBasePath={`/api/v1/admin/${resource}/${editing.id}`}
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

            <form onSubmit={handleSubmit} className="space-y-4">
              {formError ? <Alert variant="destructive">{formError}</Alert> : null}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="tax-slug">Slug *</Label>
                  <Input
                    id="tax-slug"
                    required
                    disabled={Boolean(editing?.firstPublishedAt)}
                    value={slug}
                    onChange={(event) => setSlug(event.target.value)}
                    placeholder="web-architecture"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="tax-scope">作用域 *</Label>
                  <Select
                    id="tax-scope"
                    disabled={Boolean(editing)}
                    value={scope}
                    onChange={(event) => setScope(event.target.value as TaxonomyScope)}
                  >
                    <option value="project">项目（project）</option>
                    <option value="post">博客（post）</option>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="tax-label">显示名称 *</Label>
                  <Input
                    id="tax-label"
                    required
                    value={label}
                    onChange={(event) => setLabel(event.target.value)}
                    placeholder="系统架构"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="tax-sort">排序</Label>
                  <Input
                    id="tax-sort"
                    type="number"
                    min={0}
                    max={100000}
                    value={sortOrder}
                    onChange={(event) => setSortOrder(Number(event.target.value))}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="tax-desc">说明（可选）</Label>
                <Textarea
                  id="tax-desc"
                  rows={3}
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button variant="outline" onClick={() => setModalOpen(false)}>
                  关闭
                </Button>
                <Button
                  type="submit"
                  disabled={createMutation.isPending || updateMutation.isPending}
                >
                  <Save className="h-4 w-4" />
                  <span>{editing ? "保存草稿" : "创建草稿"}</span>
                </Button>
              </div>
            </form>
          </div>
        )}
      </Dialog>
    </div>
  );
}

export function TaxonomiesModule({
  initialTab = "categories",
}: {
  initialTab?: "categories" | "tags";
}) {
  const [activeTab, setActiveTab] = useState<string>(initialTab);

  return (
    <div className="space-y-6">
      <PageHeader
        title="分类和标签管理"
        description="按项目（project）和博客（post）作用域维护分类与标签体系。关联到公开内容前须先发布对应分类或标签。"
      />

      <Tabs
        value={activeTab}
        onValueChange={setActiveTab}
        items={[
          { value: "categories", label: "分类（Categories）" },
          { value: "tags", label: "标签（Tags）" },
        ]}
      >
        {activeTab === "categories" ? (
          <TaxonomyTablePanel key="categories" resource="categories" />
        ) : (
          <TaxonomyTablePanel key="tags" resource="tags" />
        )}
      </Tabs>
    </div>
  );
}
