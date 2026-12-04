"use client";

import { useDelete, useTable, useUpdate } from "@refinedev/core";
import { Archive, Check, Eye, Search, Trash2 } from "lucide-react";
import { useState } from "react";
import { Alert } from "@psyduck/ui/components/alert";
import { Badge } from "@psyduck/ui/components/badge";
import { Button } from "@psyduck/ui/components/button";
import { Card } from "@psyduck/ui/components/card";
import { Dialog } from "@psyduck/ui/components/dialog";
import { Input } from "@psyduck/ui/components/input";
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
import type { AdminContactMessage } from "../types";
import { useAdminSession } from "../components";
import { DataTablePagination, formatDateTime, OwnerOnlyGate, PageHeader } from "../components";

function ContactStatusBadge({ status }: { status: AdminContactMessage["status"] }) {
  if (status === "new") return <Badge variant="default">未读</Badge>;
  if (status === "read") return <Badge variant="secondary">已读</Badge>;
  return <Badge variant="outline">已归档</Badge>;
}

function ContactMessagesContent() {
  const { notify } = useAdminSession();
  const [searchInput, setSearchInput] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [selected, setSelected] = useState<(AdminContactMessage & { __etag?: string }) | null>(
    null,
  );
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);

  const {
    result,
    tableQuery,
    currentPage,
    setCurrentPage,
    pageSize,
    setPageSize,
    pageCount,
    setFilters,
  } = useTable<AdminContactMessage>({
    resource: "contact-messages",
    pagination: { currentPage: 1, pageSize: 12 },
    syncWithLocation: false,
  });

  const { mutateAsync: updateMessage, mutation: updateMutation } = useUpdate<AdminContactMessage>();
  const { mutateAsync: deleteMessage, mutation: deleteMutation } = useDelete<AdminContactMessage>();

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

  async function openMessage(id: string) {
    setLoadingDetail(true);
    setDetailError(null);
    try {
      const res = await adminFetchJson<AdminContactMessage>(`/api/v1/admin/contact-messages/${id}`);
      setSelected({ ...res.data, __etag: res.etag ?? undefined });
    } catch (err) {
      setDetailError(formatAdminError(err));
    } finally {
      setLoadingDetail(false);
    }
  }

  async function changeStatus(status: "read" | "archived") {
    if (!selected) return;
    setDetailError(null);
    try {
      const res = await updateMessage({
        resource: "contact-messages",
        id: selected.id,
        values: { status },
        meta: { version: selected.version, etag: selected.__etag },
      });
      setSelected(res.data);
      notify({
        tone: "success",
        title: status === "read" ? "已标记为已读" : "已归档留言",
      });
      await tableQuery.refetch();
    } catch (err) {
      setDetailError(formatAdminError(err));
    }
  }

  async function handleDelete() {
    if (!selected) return;
    if (!window.confirm("确定永久删除此条联系消息吗？操作将被记入最小审计日志。")) return;
    setDetailError(null);
    try {
      await deleteMessage({
        resource: "contact-messages",
        id: selected.id,
        meta: { version: selected.version, etag: selected.__etag },
      });
      setSelected(null);
      notify({ tone: "success", title: "联系消息已删除" });
      await tableQuery.refetch();
    } catch (err) {
      setDetailError(formatAdminError(err));
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="联系消息管理"
        description="仅所有者可查阅和处理访客通过公开联系表单提交的消息。正文按转义纯文本安全渲染，审计日志不复制留言正文。"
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
              placeholder="按姓名或主题搜索…"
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
            className="sm:w-40"
          >
            <option value="">全部状态</option>
            <option value="new">未读（new）</option>
            <option value="read">已读（read）</option>
            <option value="archived">已归档（archived）</option>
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
              <TableHead>发件人</TableHead>
              <TableHead>主题</TableHead>
              <TableHead>状态</TableHead>
              <TableHead>提交时间</TableHead>
              <TableHead>保留到期</TableHead>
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
                  暂无联系消息。
                </TableCell>
              </TableRow>
            ) : (
              result.data.map((row) => (
                <TableRow key={row.id}>
                  <TableCell>
                    <p className="font-medium text-foreground">{row.name}</p>
                    <p className="font-mono text-xs text-muted-foreground">{row.email}</p>
                  </TableCell>
                  <TableCell className="max-w-xs truncate">{row.subject}</TableCell>
                  <TableCell>
                    <ContactStatusBadge status={row.status} />
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {formatDateTime(row.createdAt)}
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {formatDateTime(row.expiresAt)}
                  </TableCell>
                  <TableCell className="text-right">
                    <Button variant="outline" size="sm" onClick={() => void openMessage(row.id)}>
                      <Eye className="h-3.5 w-3.5" />
                      <span>查看</span>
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
        open={selected !== null || loadingDetail}
        onOpenChange={(open) => {
          if (!open) setSelected(null);
        }}
        title={selected ? selected.subject : "加载消息详情"}
        description={selected ? `消息 ID：${selected.id} · 默认保留 90 天` : undefined}
        className="max-w-2xl"
      >
        {loadingDetail ? (
          <p className="py-8 text-center text-sm text-muted-foreground">加载中…</p>
        ) : selected ? (
          <div className="space-y-4">
            {detailError ? <Alert variant="destructive">{detailError}</Alert> : null}

            <div className="grid grid-cols-1 gap-3 rounded-md border border-border bg-background/60 p-3.5 text-xs sm:grid-cols-2">
              <div>
                <p className="text-muted-foreground">发件人</p>
                <p className="mt-0.5 font-medium text-foreground">{selected.name}</p>
              </div>
              <div>
                <p className="text-muted-foreground">回复邮箱</p>
                <p className="mt-0.5 font-mono text-foreground">{selected.email}</p>
              </div>
              <div>
                <p className="text-muted-foreground">当前状态</p>
                <div className="mt-1">
                  <ContactStatusBadge status={selected.status} />
                </div>
              </div>
              <div>
                <p className="text-muted-foreground">提交 / 处理时间</p>
                <p className="mt-0.5 text-foreground">
                  {formatDateTime(selected.createdAt)} / {formatDateTime(selected.handledAt)}
                </p>
              </div>
            </div>

            <div className="rounded-md border border-border bg-background p-4">
              <p className="mb-2 text-xs font-medium text-muted-foreground">留言正文（纯文本）</p>
              <p className="text-sm leading-relaxed whitespace-pre-wrap text-foreground">
                {selected.message}
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-4">
              <Button
                variant="destructive"
                size="sm"
                disabled={deleteMutation.isPending}
                onClick={() => void handleDelete()}
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>删除消息</span>
              </Button>
              <div className="flex flex-wrap gap-2">
                {selected.status !== "read" ? (
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={updateMutation.isPending}
                    onClick={() => void changeStatus("read")}
                  >
                    <Check className="h-3.5 w-3.5" />
                    <span>标记已读</span>
                  </Button>
                ) : null}
                {selected.status !== "archived" ? (
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={updateMutation.isPending}
                    onClick={() => void changeStatus("archived")}
                  >
                    <Archive className="h-3.5 w-3.5" />
                    <span>归档</span>
                  </Button>
                ) : null}
              </div>
            </div>
          </div>
        ) : null}
      </Dialog>
    </div>
  );
}

export function ContactMessagesModule() {
  return (
    <OwnerOnlyGate featureName="联系消息管理">
      <ContactMessagesContent />
    </OwnerOnlyGate>
  );
}
