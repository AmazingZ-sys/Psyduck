"use client";

import { useTable } from "@refinedev/core";
import { RefreshCw, Search } from "lucide-react";
import { useState } from "react";
import { Alert } from "@psyduck/ui/components/alert";
import { Badge } from "@psyduck/ui/components/badge";
import { Button } from "@psyduck/ui/components/button";
import { Card } from "@psyduck/ui/components/card";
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
import { formatAdminError } from "../lib/admin-api";
import type { AdminAuditLog } from "../types";
import { DataTablePagination, formatDateTime, OwnerOnlyGate, PageHeader } from "../components";

function AuditLogsContent() {
  const [resourceType, setResourceType] = useState("");
  const [actionFilter, setActionFilter] = useState("");
  const [resourceId, setResourceId] = useState("");
  const [actorUserId, setActorUserId] = useState("");

  const {
    result,
    tableQuery,
    currentPage,
    setCurrentPage,
    pageSize,
    setPageSize,
    pageCount,
    setFilters,
  } = useTable<AdminAuditLog>({
    resource: "audit-logs",
    pagination: { currentPage: 1, pageSize: 20 },
    syncWithLocation: false,
  });

  function applyFilters(next: {
    resourceType?: string;
    action?: string;
    resourceId?: string;
    actorUserId?: string;
  }) {
    const rt = next.resourceType ?? resourceType;
    const act = next.action ?? actionFilter;
    const rid = next.resourceId ?? resourceId;
    const actor = next.actorUserId ?? actorUserId;

    setFilters(
      [
        { field: "resourceType", operator: "eq", value: rt || undefined },
        { field: "action", operator: "eq", value: act.trim() || undefined },
        { field: "resourceId", operator: "eq", value: rid.trim() || undefined },
        { field: "actorUserId", operator: "eq", value: actor.trim() || undefined },
      ],
      "replace",
    );
    setCurrentPage(1);
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="操作日志（审计追踪）"
        description="只读追加审计记录，按资源类型、事件动作、操作者与请求 ID 追溯内容变更、发布审核编号与权限调整。"
        actions={
          <Button
            variant="outline"
            size="sm"
            onClick={() => void tableQuery.refetch()}
            disabled={tableQuery.isFetching}
          >
            <RefreshCw className={`h-3.5 w-3.5 ${tableQuery.isFetching ? "animate-spin" : ""}`} />
            <span>刷新</span>
          </Button>
        }
      />

      <Card>
        <div className="grid grid-cols-1 gap-3 border-b border-border/70 p-4 sm:grid-cols-2 lg:grid-cols-4">
          <Select
            aria-label="资源类型筛选"
            value={resourceType}
            onChange={(event) => {
              setResourceType(event.target.value);
              applyFilters({ resourceType: event.target.value });
            }}
          >
            <option value="">全部资源类型</option>
            <option value="project">project（项目）</option>
            <option value="post">post（博客）</option>
            <option value="profile">profile（资料）</option>
            <option value="settings">settings（设置）</option>
            <option value="experience">experience（经历）</option>
            <option value="skill">skill（技能）</option>
            <option value="category">category（分类）</option>
            <option value="tag">tag（标签）</option>
            <option value="media">media（媒体）</option>
            <option value="contact_message">contact_message（留言）</option>
            <option value="administrator">administrator（管理员）</option>
            <option value="publication_event">publication_event（发布事件）</option>
          </Select>

          <div className="relative">
            <Search className="pointer-events-none absolute top-3 left-3 h-4 w-4 text-muted-foreground" />
            <Input
              value={actionFilter}
              onChange={(event) => {
                setActionFilter(event.target.value);
                applyFilters({ action: event.target.value });
              }}
              placeholder="按动作精确筛选（如 content.published）"
              className="pl-9"
            />
          </div>

          <Input
            value={resourceId}
            onChange={(event) => {
              setResourceId(event.target.value);
              applyFilters({ resourceId: event.target.value });
            }}
            placeholder="按资源 ID 筛选…"
          />

          <Input
            value={actorUserId}
            onChange={(event) => {
              setActorUserId(event.target.value);
              applyFilters({ actorUserId: event.target.value });
            }}
            placeholder="按操作者 User ID 筛选…"
          />
        </div>

        {tableQuery.error ? (
          <div className="p-4">
            <Alert variant="destructive">{formatAdminError(tableQuery.error)}</Alert>
          </div>
        ) : null}

        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>时间</TableHead>
              <TableHead>动作（action）</TableHead>
              <TableHead>资源</TableHead>
              <TableHead>操作者</TableHead>
              <TableHead>Request ID</TableHead>
              <TableHead>摘要元数据（含 reviewRef）</TableHead>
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
                  暂无符合条件的审计日志。
                </TableCell>
              </TableRow>
            ) : (
              result.data.map((log) => (
                <TableRow key={log.id}>
                  <TableCell className="text-xs whitespace-nowrap text-muted-foreground">
                    {formatDateTime(log.createdAt)}
                  </TableCell>
                  <TableCell>
                    <Badge variant="default" className="font-mono">
                      {log.action}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-xs">
                    <span className="font-medium text-foreground">{log.resourceType}</span>
                    <p className="font-mono text-[11px] text-muted-foreground">
                      {log.resourceId.slice(0, 12)}…
                    </p>
                  </TableCell>
                  <TableCell className="font-mono text-xs text-muted-foreground">
                    {log.actorUserId ? `${log.actorUserId.slice(0, 10)}…` : "system"}
                  </TableCell>
                  <TableCell className="font-mono text-[11px] text-muted-foreground">
                    {log.requestId.slice(0, 14)}
                  </TableCell>
                  <TableCell className="max-w-xs">
                    <code className="block truncate rounded bg-muted px-2 py-1 font-mono text-[11px] text-muted-foreground">
                      {JSON.stringify(log.metadata)}
                    </code>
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
    </div>
  );
}

export function AuditLogsModule() {
  return (
    <OwnerOnlyGate featureName="操作日志">
      <AuditLogsContent />
    </OwnerOnlyGate>
  );
}
