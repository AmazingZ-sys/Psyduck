"use client";

import { Archive, CheckCircle2, Eye, RefreshCw, RotateCcw, Send, Trash2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import type { ContentKind, ContentStatus } from "@psyduck/contracts";
import { Alert } from "@psyduck/ui/components/alert";
import { Badge } from "@psyduck/ui/components/badge";
import { Button } from "@psyduck/ui/components/button";
import { Dialog } from "@psyduck/ui/components/dialog";
import { Input } from "@psyduck/ui/components/input";
import { Label } from "@psyduck/ui/components/label";
import { adminFetchJson, etagFromVersion, formatAdminError } from "../lib/admin-api";
import type { AdminLifecycleResult, PublicationEvent } from "../types";
import { useAdminSession } from "./AdminSessionContext";
import { ContentStatusBadge } from "./AdminSharedUi";

export function PublishWorkflowBar({
  kind,
  apiBasePath,
  entryId,
  status,
  version,
  hasDraftChanges,
  isSingleton = false,
  onMutated,
  onDeleted,
}: {
  kind: ContentKind;
  apiBasePath: string;
  entryId: string;
  status: ContentStatus;
  version: number;
  hasDraftChanges: boolean;
  isSingleton?: boolean;
  onMutated: () => Promise<void> | void;
  onDeleted?: () => void;
}) {
  const { isOwner, notify } = useAdminSession();
  const requiresReviewRef = kind === "project" || kind === "post";

  const [publishOpen, setPublishOpen] = useState(false);
  const [reviewConfirmed, setReviewConfirmed] = useState(false);
  const [reviewRef, setReviewRef] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastEvent, setLastEvent] = useState<PublicationEvent | null>(null);

  const previewHref = isSingleton
    ? `/admin/preview/${kind}/default`
    : `/admin/preview/${kind}/${entryId}`;

  async function inspectEvent(eventId: string) {
    if (!isOwner) return;
    try {
      const res = await adminFetchJson<PublicationEvent>(
        `/api/v1/admin/publication-events/${eventId}`,
      );
      setLastEvent(res.data);
    } catch {
      // ignore non-critical event fetch failures
    }
  }

  async function handlePublish() {
    setError(null);
    if (!reviewConfirmed) {
      setError("请勾选审核确认项后再发布。");
      return;
    }
    if (requiresReviewRef && !/^[a-zA-Z0-9_-]{1,64}$/.test(reviewRef.trim())) {
      setError("项目和文章发布必须填写 1–64 位字母、数字、连字符或下划线的内部审核编号。");
      return;
    }
    setBusy(true);
    try {
      const res = await adminFetchJson<AdminLifecycleResult>(`${apiBasePath}/publish`, {
        method: "POST",
        etag: etagFromVersion(version),
        body: {
          reviewConfirmed: true,
          ...(requiresReviewRef ? { reviewRef: reviewRef.trim() } : {}),
        },
      });
      setPublishOpen(false);
      setReviewConfirmed(false);
      setReviewRef("");
      notify({
        tone: "success",
        title: "已发布到公开版本",
        description: res.data.eventId
          ? `缓存同步事件 ${res.data.eventId.slice(0, 8)} 状态：${res.data.syncStatus ?? "pending"}`
          : undefined,
      });
      if (res.data.eventId) {
        void inspectEvent(res.data.eventId);
      }
      await onMutated();
    } catch (err) {
      setError(formatAdminError(err));
    } finally {
      setBusy(false);
    }
  }

  async function handleArchive() {
    if (!window.confirm("确定归档当前公开内容吗？归档后前台将立即返回 404，内容保留为草稿。")) {
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await adminFetchJson<AdminLifecycleResult>(`${apiBasePath}/archive`, {
        method: "POST",
        etag: etagFromVersion(version),
        body: {},
      });
      notify({ tone: "warning", title: "内容已归档下线" });
      if (res.data.eventId) {
        void inspectEvent(res.data.eventId);
      }
      await onMutated();
    } catch (err) {
      notify({ tone: "destructive", title: "归档失败", description: formatAdminError(err) });
    } finally {
      setBusy(false);
    }
  }

  async function handleRestore() {
    setBusy(true);
    setError(null);
    try {
      await adminFetchJson<AdminLifecycleResult>(`${apiBasePath}/restore`, {
        method: "POST",
        etag: etagFromVersion(version),
        body: {},
      });
      notify({ tone: "success", title: "已恢复为可编辑草稿" });
      await onMutated();
    } catch (err) {
      notify({ tone: "destructive", title: "恢复失败", description: formatAdminError(err) });
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete() {
    if (!window.confirm("确定删除此条目吗？公开中的条目须先归档。")) {
      return;
    }
    setBusy(true);
    try {
      await adminFetchJson<void>(apiBasePath, {
        method: "DELETE",
        etag: etagFromVersion(version),
      });
      notify({ tone: "success", title: "条目已删除" });
      onDeleted?.();
    } catch (err) {
      notify({ tone: "destructive", title: "删除失败", description: formatAdminError(err) });
    } finally {
      setBusy(false);
    }
  }

  async function handleRetryEvent() {
    if (!lastEvent) return;
    setBusy(true);
    try {
      const res = await adminFetchJson<PublicationEvent>(
        `/api/v1/admin/publication-events/${lastEvent.id}/retry`,
        { method: "POST" },
      );
      setLastEvent(res.data);
      notify({ tone: "success", title: "已重新加入同步队列" });
    } catch (err) {
      notify({ tone: "destructive", title: "重试失败", description: formatAdminError(err) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3 rounded-lg border border-border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <ContentStatusBadge status={status} hasDraftChanges={hasDraftChanges} />
          <Badge variant="outline" className="font-mono">
            ETag &quot;v{version}&quot;
          </Badge>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={previewHref}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-9 items-center gap-1.5 rounded-md border border-border px-3 text-xs font-medium text-foreground hover:bg-accent"
          >
            <Eye className="h-3.5 w-3.5" />
            <span>前台预览</span>
          </Link>

          {isOwner && hasDraftChanges ? (
            <Button
              size="sm"
              disabled={busy}
              onClick={() => {
                setError(null);
                setPublishOpen(true);
              }}
            >
              <Send className="h-3.5 w-3.5" />
              <span>发布上线</span>
            </Button>
          ) : null}

          {isOwner && status === "published" ? (
            <Button variant="outline" size="sm" disabled={busy} onClick={handleArchive}>
              <Archive className="h-3.5 w-3.5" />
              <span>归档下线</span>
            </Button>
          ) : null}

          {isOwner && status === "archived" ? (
            <Button variant="secondary" size="sm" disabled={busy} onClick={handleRestore}>
              <RotateCcw className="h-3.5 w-3.5" />
              <span>恢复草稿</span>
            </Button>
          ) : null}

          {isOwner && !isSingleton ? (
            <Button
              variant="destructive"
              size="sm"
              disabled={busy || status === "published"}
              title={status === "published" ? "已发布条目请先归档后再删除" : "删除条目"}
              onClick={handleDelete}
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>删除</span>
            </Button>
          ) : null}
        </div>
      </div>

      {lastEvent ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border/70 bg-background/70 px-3 py-2 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-primary" />
            <span>
              发布事件 <code className="font-mono">{lastEvent.id.slice(0, 8)}</code>
            </span>
            <Badge
              variant={
                lastEvent.status === "delivered"
                  ? "success"
                  : lastEvent.status === "failed" || lastEvent.status === "dead"
                    ? "destructive"
                    : "warning"
              }
            >
              同步状态：{lastEvent.status}
            </Badge>
            <span className="text-muted-foreground">尝试次数：{lastEvent.attempts}</span>
          </div>
          {lastEvent.status !== "delivered" ? (
            <div className="flex items-center gap-2">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => void inspectEvent(lastEvent.id)}
                disabled={busy}
              >
                刷新状态
              </Button>
              <Button variant="outline" size="sm" onClick={handleRetryEvent} disabled={busy}>
                <RefreshCw className="h-3.5 w-3.5" />
                <span>重试同步</span>
              </Button>
            </div>
          ) : null}
        </div>
      ) : null}

      <Dialog
        open={publishOpen}
        onOpenChange={setPublishOpen}
        title="审核并发布到公开站点"
        description="发布将原子更新公开版本指针、写入审计日志并派发缓存重验证事件。所引用的媒体须已审核为可公开，关联分类与标签须已上线。"
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setPublishOpen(false)}>
              取消
            </Button>
            <Button size="sm" disabled={busy} onClick={handlePublish}>
              {busy ? "正在发布…" : "确认发布"}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          {error ? <Alert variant="destructive">{error}</Alert> : null}

          {requiresReviewRef ? (
            <div className="space-y-1.5">
              <Label htmlFor="publish-review-ref">内部审核编号（必填）</Label>
              <Input
                id="publish-review-ref"
                value={reviewRef}
                onChange={(event) => setReviewRef(event.target.value)}
                placeholder="例如 REV-2026-001（仅记录在所有者审计日志，不会公开）"
              />
            </div>
          ) : null}

          <label className="flex cursor-pointer items-start gap-2.5 rounded-md border border-border bg-background/60 p-3 text-sm">
            <input
              type="checkbox"
              checked={reviewConfirmed}
              onChange={(event) => setReviewConfirmed(event.target.checked)}
              className="mt-1 h-4 w-4 accent-primary"
            />
            <span>
              我已核验本次内容的事实准确性、公开授权范围、媒体替代文本与 SEO 配置，确认可公开发布。
            </span>
          </label>
        </div>
      </Dialog>
    </div>
  );
}
