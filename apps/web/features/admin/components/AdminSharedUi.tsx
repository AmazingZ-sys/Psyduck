"use client";

import type { CrudSort } from "@refinedev/core";
import { ArrowDown, ArrowUp, ArrowUpDown, Plus, ShieldAlert, Trash2 } from "lucide-react";
import type { ReactNode } from "react";
import { Alert } from "@psyduck/ui/components/alert";
import { Badge } from "@psyduck/ui/components/badge";
import { Button } from "@psyduck/ui/components/button";
import { Input } from "@psyduck/ui/components/input";
import { Select } from "@psyduck/ui/components/select";
import { useAdminSession } from "./AdminSessionContext";

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-col gap-3 border-b border-border/80 pb-5 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">{title}</h1>
        {description ? <p className="mt-1 text-sm text-muted-foreground">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

export function ContentStatusBadge({
  status,
  hasDraftChanges,
}: {
  status: string;
  hasDraftChanges?: boolean;
}) {
  return (
    <div className="inline-flex flex-wrap items-center gap-1.5">
      {status === "published" ? (
        <Badge variant="success">已发布</Badge>
      ) : status === "archived" ? (
        <Badge variant="outline">已归档</Badge>
      ) : (
        <Badge variant="warning">草稿</Badge>
      )}
      {status === "published" && hasDraftChanges ? (
        <Badge variant="default">有待发草稿</Badge>
      ) : null}
    </div>
  );
}

export function OwnerOnlyGate({
  children,
  featureName,
}: {
  children: ReactNode;
  featureName: string;
}) {
  const { isOwner } = useAdminSession();
  if (!isOwner) {
    return (
      <Alert variant="destructive" className="flex items-start gap-3">
        <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0" />
        <div>
          <p className="font-semibold">无权限访问「{featureName}」</p>
          <p className="mt-1 text-xs opacity-90">
            此模块仅对所有者（Owner）开放。您的当前角色为编辑者（Editor），后端 API
            亦会拒绝非授权调用。
          </p>
        </div>
      </Alert>
    );
  }
  return <>{children}</>;
}

export function SortableHeader({
  field,
  label,
  sorters,
  onSortChange,
}: {
  field: string;
  label: string;
  sorters: CrudSort[];
  onSortChange: (next: CrudSort[]) => void;
}) {
  const current = sorters.find((s) => s.field === field);
  const handleToggle = () => {
    if (!current) {
      onSortChange([{ field, order: "desc" }]);
    } else if (current.order === "desc") {
      onSortChange([{ field, order: "asc" }]);
    } else {
      onSortChange([{ field: "updatedAt", order: "desc" }]);
    }
  };

  return (
    <button
      type="button"
      onClick={handleToggle}
      className="inline-flex cursor-pointer items-center gap-1 font-medium text-muted-foreground hover:text-foreground"
    >
      <span>{label}</span>
      {!current ? (
        <ArrowUpDown className="h-3.5 w-3.5 opacity-60" />
      ) : current.order === "asc" ? (
        <ArrowUp className="h-3.5 w-3.5 text-primary" />
      ) : (
        <ArrowDown className="h-3.5 w-3.5 text-primary" />
      )}
    </button>
  );
}

export function DataTablePagination({
  currentPage,
  pageCount,
  pageSize,
  total,
  onPageChange,
  onPageSizeChange,
}: {
  currentPage: number;
  pageCount: number;
  pageSize: number;
  total: number;
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: number) => void;
}) {
  const safePageCount = Math.max(1, pageCount);
  return (
    <div className="flex flex-col items-start justify-between gap-3 border-t border-border/70 px-4 py-3 text-xs text-muted-foreground sm:flex-row sm:items-center">
      <div>
        共 <span className="font-semibold text-foreground">{total}</span> 条 · 第{" "}
        <span className="font-semibold text-foreground">{currentPage}</span> / {safePageCount} 页
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <label className="flex items-center gap-1.5">
          <span>每页</span>
          <Select
            aria-label="每页数量"
            value={String(pageSize)}
            onChange={(event) => {
              onPageSizeChange(Number(event.target.value));
              onPageChange(1);
            }}
            className="min-h-8 w-20 py-1 text-xs"
          >
            <option value="12">12</option>
            <option value="20">20</option>
            <option value="50">50</option>
          </Select>
        </label>
        <Button
          variant="outline"
          size="sm"
          disabled={currentPage <= 1}
          onClick={() => onPageChange(currentPage - 1)}
        >
          上一页
        </Button>
        <Button
          variant="outline"
          size="sm"
          disabled={currentPage >= safePageCount}
          onClick={() => onPageChange(currentPage + 1)}
        >
          下一页
        </Button>
      </div>
    </div>
  );
}

export function StringListEditor({
  items,
  onChange,
  placeholder,
  addLabel = "添加一项",
  maxItems = 30,
}: {
  items: string[];
  onChange: (items: string[]) => void;
  placeholder: string;
  addLabel?: string;
  maxItems?: number;
}) {
  return (
    <div className="space-y-2">
      {items.map((item, index) => (
        <div key={index} className="flex items-center gap-2">
          <Input
            value={item}
            onChange={(event) => {
              const next = [...items];
              next[index] = event.target.value;
              onChange(next);
            }}
            placeholder={placeholder}
          />
          <Button
            variant="ghost"
            size="icon"
            aria-label="删除条目"
            onClick={() => onChange(items.filter((_, i) => i !== index))}
          >
            <Trash2 className="h-4 w-4 text-muted-foreground" />
          </Button>
        </div>
      ))}
      {items.length < maxItems ? (
        <Button variant="outline" size="sm" onClick={() => onChange([...items, ""])}>
          <Plus className="h-3.5 w-3.5" />
          <span>{addLabel}</span>
        </Button>
      ) : null}
    </div>
  );
}

export type LinkPair = { label: string; url: string };

export function LinksListEditor({
  items,
  onChange,
  maxItems = 20,
}: {
  items: LinkPair[];
  onChange: (items: LinkPair[]) => void;
  maxItems?: number;
}) {
  return (
    <div className="space-y-2">
      {items.map((item, index) => (
        <div key={index} className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_1.6fr_auto]">
          <Input
            value={item.label}
            placeholder="链接标签（如 GitHub）"
            onChange={(event) => {
              const next = [...items];
              next[index] = { ...item, label: event.target.value };
              onChange(next);
            }}
          />
          <Input
            value={item.url}
            placeholder="https://... 或站内路径 /..."
            onChange={(event) => {
              const next = [...items];
              next[index] = { ...item, url: event.target.value };
              onChange(next);
            }}
          />
          <Button
            variant="ghost"
            size="icon"
            aria-label="删除链接"
            onClick={() => onChange(items.filter((_, i) => i !== index))}
          >
            <Trash2 className="h-4 w-4 text-muted-foreground" />
          </Button>
        </div>
      ))}
      {items.length < maxItems ? (
        <Button
          variant="outline"
          size="sm"
          onClick={() => onChange([...items, { label: "", url: "" }])}
        >
          <Plus className="h-3.5 w-3.5" />
          <span>添加外链</span>
        </Button>
      ) : null}
    </div>
  );
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  try {
    return new Intl.DateTimeFormat("zh-CN", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KiB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MiB`;
}
