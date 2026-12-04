"use client";

import { useCreate, useTable, useUpdate } from "@refinedev/core";
import { Pencil, Plus, Save, Search } from "lucide-react";
import { type FormEvent, useState } from "react";
import { Alert } from "@psyduck/ui/components/alert";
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

export function SkillsModule() {
  const { notify } = useAdminSession();
  const [searchInput, setSearchInput] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<AdminContentDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  const [slug, setSlug] = useState("");
  const [name, setName] = useState("");
  const [group, setGroup] = useState("");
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
    resource: "skills",
    pagination: { currentPage: 1, pageSize: 12 },
    sorters: { initial: [{ field: "sortOrder", order: "asc" }] },
    syncWithLocation: false,
  });

  const { mutateAsync: createItem, mutation: createMutation } = useCreate<AdminContentDetail>();
  const { mutateAsync: updateItem, mutation: updateMutation } = useUpdate<AdminContentDetail>();

  function applyFilters(nextQ: string, nextStatus: string) {
    setFilters(
      [
        { field: "q", operator: "contains", value: nextQ.trim() || undefined },
        { field: "status", operator: "eq", value: nextStatus || undefined },
      ],
      "replace",
    );
    setCurrentPage(1);
  }

  function openCreate() {
    setEditing(null);
    setSlug("");
    setName("");
    setGroup("Frontend");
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
      const res = await adminFetchJson<AdminContentDetail>(`/api/v1/admin/skills/${id}`);
      const detail = { ...res.data, __etag: res.etag ?? undefined };
      const rev = detail.draft ?? detail.published;
      setEditing(detail);
      setSlug(detail.slug);
      setName(String(rev?.payload.name ?? rev?.title ?? ""));
      setGroup(String(rev?.payload.group ?? ""));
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
      name: name.trim(),
      group: group.trim(),
      description: description.trim() ? description.trim() : null,
    };

    try {
      if (editing) {
        const res = await updateItem({
          resource: "skills",
          id: editing.id,
          values: {
            ...(editing.firstPublishedAt ? {} : { slug: slug.trim() }),
            title: payload.name,
            summary: payload.group,
            sortOrder,
            payload,
          },
          meta: { version: editing.version, etag: editing.__etag },
        });
        setEditing(res.data);
        notify({ tone: "success", title: "技能草稿已更新" });
      } else {
        const res = await createItem({
          resource: "skills",
          values: {
            slug: slug.trim(),
            title: payload.name,
            summary: payload.group,
            sortOrder,
            payload,
          },
        });
        setEditing(res.data);
        notify({ tone: "success", title: "已创建技能草稿" });
      }
      await tableQuery.refetch();
    } catch (err) {
      setFormError(formatAdminError(err));
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="技能管理"
        description="按技术分组维护能力项、能力说明与展示顺序。"
        actions={
          <Button size="sm" onClick={openCreate}>
            <Plus className="h-4 w-4" />
            <span>新增技能</span>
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
                applyFilters(event.target.value, statusFilter);
              }}
              placeholder="搜索技能名称、分组或 slug…"
              className="pl-9"
            />
          </div>
          <Select
            aria-label="状态筛选"
            value={statusFilter}
            onChange={(event) => {
              setStatusFilter(event.target.value);
              applyFilters(searchInput, event.target.value);
            }}
            className="sm:w-44"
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
                  label="技能名称"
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
              <TableHead>
                <SortableHeader
                  field="sortOrder"
                  label="排序"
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
                  暂无技能项，点击右上角「新增技能」。
                </TableCell>
              </TableRow>
            ) : (
              result.data.map((row) => (
                <TableRow key={row.id}>
                  <TableCell className="font-medium text-foreground">{row.title}</TableCell>
                  <TableCell className="font-mono text-xs text-muted-foreground">
                    {row.slug}
                  </TableCell>
                  <TableCell className="font-mono text-xs">{row.sortOrder}</TableCell>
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
        title={editing ? `编辑技能 · ${editing.slug}` : "新增技能"}
        className="max-w-2xl"
      >
        {loadingDetail ? (
          <p className="py-8 text-center text-sm text-muted-foreground">加载中…</p>
        ) : (
          <div className="space-y-5">
            {editing ? (
              <PublishWorkflowBar
                kind="skill"
                apiBasePath={`/api/v1/admin/skills/${editing.id}`}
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
                  <Label htmlFor="skill-slug">Slug *</Label>
                  <Input
                    id="skill-slug"
                    required
                    disabled={Boolean(editing?.firstPublishedAt)}
                    value={slug}
                    onChange={(event) => setSlug(event.target.value)}
                    placeholder="typescript"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="skill-sort">排序</Label>
                  <Input
                    id="skill-sort"
                    type="number"
                    min={0}
                    max={100000}
                    value={sortOrder}
                    onChange={(event) => setSortOrder(Number(event.target.value))}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="skill-name">技能名称 *</Label>
                  <Input
                    id="skill-name"
                    required
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    placeholder="TypeScript / Next.js"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="skill-group">能力分组 *</Label>
                  <Input
                    id="skill-group"
                    required
                    value={group}
                    onChange={(event) => setGroup(event.target.value)}
                    placeholder="Frontend / Backend / DevOps"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="skill-desc">能力说明</Label>
                <Textarea
                  id="skill-desc"
                  rows={4}
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                  placeholder="描述该技能的实际应用深度与工程实践。"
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
