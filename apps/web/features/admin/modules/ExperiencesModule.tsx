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
import { adminFetchJson, formatAdminError } from "../lib/admin-api";
import type { AdminContentDetail, AdminContentSummary } from "../types";
import { useAdminSession } from "../components";
import {
  ContentStatusBadge,
  DataTablePagination,
  formatDateTime,
  PageHeader,
  SortableHeader,
  StringListEditor,
} from "../components";
import { PublishWorkflowBar } from "../components";

export function ExperiencesModule() {
  const { notify } = useAdminSession();
  const [searchInput, setSearchInput] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<AdminContentDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  // Form fields
  const [slug, setSlug] = useState("");
  const [organizationName, setOrganizationName] = useState("");
  const [jobTitle, setJobTitle] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [sortOrder, setSortOrder] = useState(0);
  const [highlights, setHighlights] = useState<string[]>([""]);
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
    resource: "experiences",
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
    setOrganizationName("");
    setJobTitle("");
    setStartDate("2024-01");
    setEndDate("");
    setSortOrder(0);
    setHighlights([""]);
    setFormError(null);
    setModalOpen(true);
  }

  async function openEdit(id: string) {
    setFormError(null);
    setLoadingDetail(true);
    setModalOpen(true);
    try {
      const res = await adminFetchJson<AdminContentDetail>(`/api/v1/admin/experiences/${id}`);
      const detail = { ...res.data, __etag: res.etag ?? undefined };
      const rev = detail.draft ?? detail.published;
      setEditing(detail);
      setSlug(detail.slug);
      setOrganizationName(String(rev?.payload.organizationName ?? ""));
      setJobTitle(String(rev?.payload.jobTitle ?? ""));
      setStartDate(String(rev?.payload.startDate ?? ""));
      setEndDate(typeof rev?.payload.endDate === "string" ? rev.payload.endDate : "");
      setSortOrder(rev?.sortOrder ?? 0);
      setHighlights(
        Array.isArray(rev?.payload.highlights) && rev.payload.highlights.length > 0
          ? (rev.payload.highlights as string[])
          : [""],
      );
    } catch (err) {
      setFormError(formatAdminError(err));
    } finally {
      setLoadingDetail(false);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    const cleanedHighlights = highlights.map((item) => item.trim()).filter(Boolean);
    const payload = {
      organizationName: organizationName.trim(),
      jobTitle: jobTitle.trim(),
      startDate: startDate.trim(),
      endDate: endDate.trim() ? endDate.trim() : null,
      highlights: cleanedHighlights,
    };
    const title = `${payload.organizationName} · ${payload.jobTitle}`;

    try {
      if (editing) {
        const res = await updateItem({
          resource: "experiences",
          id: editing.id,
          values: {
            ...(editing.firstPublishedAt ? {} : { slug: slug.trim() }),
            title,
            sortOrder,
            payload,
          },
          meta: { version: editing.version, etag: editing.__etag },
        });
        setEditing(res.data);
        notify({ tone: "success", title: "工作经历草稿已更新" });
      } else {
        const res = await createItem({
          resource: "experiences",
          values: {
            slug: slug.trim(),
            title,
            sortOrder,
            payload,
          },
        });
        setEditing(res.data);
        notify({ tone: "success", title: "已创建工作经历草稿" });
      }
      await tableQuery.refetch();
    } catch (err) {
      setFormError(formatAdminError(err));
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="工作经历管理"
        description="维护公开履历中的组织、岗位、起止年月（YYYY-MM）及亮点，支持排序、筛选、分页和生命周期流转。"
        actions={
          <Button size="sm" onClick={openCreate}>
            <Plus className="h-4 w-4" />
            <span>新增工作经历</span>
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
              placeholder="搜索组织、岗位或 slug…"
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
                  label="组织 / 岗位"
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
                  暂无工作经历，点击右上角「新增工作经历」。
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
        title={editing ? `编辑工作经历 · ${editing.slug}` : "新增工作经历"}
        description="起止日期采用 YYYY-MM 格式，在职经历结束年月留空。"
        className="max-w-3xl"
      >
        {loadingDetail ? (
          <p className="py-8 text-center text-sm text-muted-foreground">加载详情中…</p>
        ) : (
          <div className="space-y-5">
            {editing ? (
              <PublishWorkflowBar
                kind="experience"
                apiBasePath={`/api/v1/admin/experiences/${editing.id}`}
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
                  <Label htmlFor="exp-slug">Slug *</Label>
                  <Input
                    id="exp-slug"
                    required
                    disabled={Boolean(editing?.firstPublishedAt)}
                    value={slug}
                    onChange={(event) => setSlug(event.target.value)}
                    placeholder="acme-staff-engineer"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="exp-sort">展示排序（越小越靠前）</Label>
                  <Input
                    id="exp-sort"
                    type="number"
                    min={0}
                    max={100000}
                    value={sortOrder}
                    onChange={(event) => setSortOrder(Number(event.target.value))}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="exp-org">组织 / 公司名称 *</Label>
                  <Input
                    id="exp-org"
                    required
                    value={organizationName}
                    onChange={(event) => setOrganizationName(event.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="exp-title">职位名称 *</Label>
                  <Input
                    id="exp-title"
                    required
                    value={jobTitle}
                    onChange={(event) => setJobTitle(event.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="exp-start">开始年月（YYYY-MM）*</Label>
                  <Input
                    id="exp-start"
                    required
                    pattern="\d{4}-(0[1-9]|1[0-2])"
                    value={startDate}
                    onChange={(event) => setStartDate(event.target.value)}
                    placeholder="2023-04"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="exp-end">结束年月（留空表示至今）</Label>
                  <Input
                    id="exp-end"
                    pattern="\d{4}-(0[1-9]|1[0-2])"
                    value={endDate}
                    onChange={(event) => setEndDate(event.target.value)}
                    placeholder="2026-01"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label>公开工作亮点</Label>
                <StringListEditor
                  items={highlights}
                  onChange={setHighlights}
                  placeholder="描述经确认可公开的关键成果或职责…"
                  addLabel="添加亮点"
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
