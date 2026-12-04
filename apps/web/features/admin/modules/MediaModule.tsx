"use client";

import { useDelete, useTable, useUpdate } from "@refinedev/core";
import { Eye, FileText, Save, Search, Trash2, Upload } from "lucide-react";
import { type ChangeEvent, type FormEvent, useState } from "react";
import type { MediaVisibility } from "@psyduck/contracts";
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
import { formatAdminError, uploadAdminMediaFile } from "../lib/admin-api";
import type { AdminMediaItem } from "../types";
import { useAdminSession } from "../components";
import { DataTablePagination, formatBytes, formatDateTime, PageHeader } from "../components";

export function MediaModule() {
  const { isOwner, session, notify } = useAdminSession();

  const [searchInput, setSearchInput] = useState("");
  const [kindFilter, setKindFilter] = useState("");
  const [visibilityFilter, setVisibilityFilter] = useState("");
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const [selected, setSelected] = useState<AdminMediaItem | null>(null);
  const [altText, setAltText] = useState("");
  const [visibility, setVisibility] = useState<MediaVisibility>("private");
  const [modalError, setModalError] = useState<string | null>(null);

  const {
    result,
    tableQuery,
    currentPage,
    setCurrentPage,
    pageSize,
    setPageSize,
    pageCount,
    setFilters,
  } = useTable<AdminMediaItem>({
    resource: "media",
    pagination: { currentPage: 1, pageSize: 12 },
    syncWithLocation: false,
  });

  const { mutateAsync: updateMedia, mutation: updateMutation } = useUpdate<AdminMediaItem>();
  const { mutateAsync: deleteMedia, mutation: deleteMutation } = useDelete<AdminMediaItem>();

  function applyFilters(nextQ: string, nextKind: string, nextVis: string) {
    setFilters(
      [
        { field: "q", operator: "contains", value: nextQ.trim() || undefined },
        { field: "kind", operator: "eq", value: nextKind || undefined },
        { field: "visibility", operator: "eq", value: nextVis || undefined },
      ],
      "replace",
    );
    setCurrentPage(1);
  }

  async function handleFileUpload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setUploadError(null);
    setUploading(true);
    try {
      const kind =
        file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf")
          ? "pdf"
          : "image";
      const uploaded = await uploadAdminMediaFile(file, kind);
      notify({
        tone: "success",
        title: "媒体上传并校验完成",
        description:
          kind === "image"
            ? `已剥离 EXIF 并生成 ${uploaded.variants.join(" / ")} 变体。`
            : "PDF 安全校验通过，已固化存储。",
      });
      await tableQuery.refetch();
    } catch (err) {
      setUploadError(formatAdminError(err));
    } finally {
      setUploading(false);
    }
  }

  function openDetail(item: AdminMediaItem) {
    setSelected(item);
    setAltText(item.altText ?? "");
    setVisibility(item.visibility);
    setModalError(null);
  }

  async function handleSaveMetadata(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected) return;
    setModalError(null);
    try {
      const values: Record<string, unknown> = {
        altText: altText.trim() ? altText.trim() : null,
      };
      if (isOwner) {
        values.visibility = visibility;
      }
      const res = await updateMedia({
        resource: "media",
        id: selected.id,
        values,
        meta: { version: selected.version },
      });
      setSelected(res.data);
      notify({ tone: "success", title: "媒体信息已更新" });
      await tableQuery.refetch();
    } catch (err) {
      setModalError(formatAdminError(err));
    }
  }

  async function handleDelete(item: AdminMediaItem) {
    if (!window.confirm("确定永久删除此未被使用的媒体文件吗？")) return;
    try {
      await deleteMedia({
        resource: "media",
        id: item.id,
        meta: { version: item.version },
      });
      setSelected(null);
      notify({ tone: "success", title: "媒体资源已删除" });
      await tableQuery.refetch();
    } catch (err) {
      setModalError(formatAdminError(err));
    }
  }

  const canEditSelectedAlt =
    selected !== null && (isOwner || selected.uploadedBy === session.user.id);

  return (
    <div className="space-y-6">
      <PageHeader
        title="媒体资源库"
        description="上传 JPEG/PNG/WebP 图片（≤10 MiB，自动去 EXIF 并生成缩略图）或 PDF（≤15 MiB，自动安全扫描）。仅所有者可批准公开和删除。"
        actions={
          <label className="inline-flex min-h-9 cursor-pointer items-center gap-2 rounded-md bg-primary px-4 text-xs font-semibold text-primary-foreground hover:bg-primary/85">
            <Upload className="h-4 w-4" />
            <span>{uploading ? "上传并校验中…" : "上传图片 / PDF"}</span>
            <input
              type="file"
              className="sr-only"
              accept="image/jpeg,image/png,image/webp,application/pdf"
              disabled={uploading}
              onChange={handleFileUpload}
            />
          </label>
        }
      />

      {uploadError ? <Alert variant="destructive">{uploadError}</Alert> : null}

      <Card>
        <div className="flex flex-col gap-3 border-b border-border/70 p-4 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-3 left-3 h-4 w-4 text-muted-foreground" />
            <Input
              value={searchInput}
              onChange={(event) => {
                setSearchInput(event.target.value);
                applyFilters(event.target.value, kindFilter, visibilityFilter);
              }}
              placeholder="按替代文本（altText）搜索…"
              className="pl-9"
            />
          </div>
          <Select
            aria-label="类型筛选"
            value={kindFilter}
            onChange={(event) => {
              setKindFilter(event.target.value);
              applyFilters(searchInput, event.target.value, visibilityFilter);
            }}
            className="sm:w-36"
          >
            <option value="">全部类型</option>
            <option value="image">图片</option>
            <option value="pdf">PDF</option>
          </Select>
          <Select
            aria-label="公开审核状态筛选"
            value={visibilityFilter}
            onChange={(event) => {
              setVisibilityFilter(event.target.value);
              applyFilters(searchInput, kindFilter, event.target.value);
            }}
            className="sm:w-44"
          >
            <option value="">全部可见性</option>
            <option value="public_eligible">已批准可公开</option>
            <option value="private">私有 / 待审核</option>
          </Select>
        </div>

        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>预览</TableHead>
              <TableHead>说明 / MIME</TableHead>
              <TableHead>尺寸与体积</TableHead>
              <TableHead>状态与可见性</TableHead>
              <TableHead>引用数</TableHead>
              <TableHead>上传时间</TableHead>
              <TableHead className="text-right">操作</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {tableQuery.isLoading ? (
              <TableRow>
                <TableCell colSpan={7} className="py-10 text-center text-muted-foreground">
                  加载中…
                </TableCell>
              </TableRow>
            ) : result.data.length === 0 ? (
              <TableRow>
                <TableCell colSpan={7} className="py-10 text-center text-muted-foreground">
                  暂无媒体文件，点击右上角上传图片或 PDF。
                </TableCell>
              </TableRow>
            ) : (
              result.data.map((item) => (
                <TableRow key={item.id}>
                  <TableCell>
                    {item.kind === "image" && item.state === "ready" ? (
                      <img
                        src={`/api/v1/admin/media/${item.id}/file?variant=thumbnail`}
                        alt={item.altText ?? "媒体缩略图"}
                        className="h-12 w-16 rounded border border-border object-cover"
                      />
                    ) : (
                      <div className="flex h-12 w-16 items-center justify-center rounded border border-border bg-muted/60">
                        <FileText className="h-5 w-5 text-primary" />
                      </div>
                    )}
                  </TableCell>
                  <TableCell>
                    <p className="font-medium text-foreground">
                      {item.altText || <span className="text-muted-foreground">未填替代文本</span>}
                    </p>
                    <p className="font-mono text-[11px] text-muted-foreground">
                      {item.mimeType} · {item.id.slice(0, 8)}
                    </p>
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    <p>{formatBytes(item.sizeBytes)}</p>
                    {item.width && item.height ? (
                      <p className="font-mono text-[11px]">
                        {item.width} × {item.height}
                      </p>
                    ) : null}
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-wrap gap-1.5">
                      <Badge variant={item.state === "ready" ? "success" : "warning"}>
                        {item.state}
                      </Badge>
                      <Badge
                        variant={item.visibility === "public_eligible" ? "default" : "outline"}
                      >
                        {item.visibility === "public_eligible" ? "可公开" : "私有"}
                      </Badge>
                    </div>
                  </TableCell>
                  <TableCell className="font-mono text-xs">{item.referencedByCount}</TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {formatDateTime(item.createdAt)}
                  </TableCell>
                  <TableCell className="text-right">
                    <Button variant="outline" size="sm" onClick={() => openDetail(item)}>
                      <Eye className="h-3.5 w-3.5" />
                      <span>预览 / 管理</span>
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
        open={selected !== null}
        onOpenChange={(open) => {
          if (!open) setSelected(null);
        }}
        title="媒体详情与审核"
        description={selected ? `资源 ID：${selected.id} · ETag "v${selected.version}"` : undefined}
        className="max-w-3xl"
      >
        {selected ? (
          <div className="space-y-5">
            <div className="flex flex-col items-center justify-center rounded-lg border border-border bg-background/70 p-4">
              {selected.kind === "image" && selected.state === "ready" ? (
                <img
                  src={`/api/v1/admin/media/${selected.id}/file?variant=display`}
                  alt={selected.altText ?? "图片预览"}
                  className="max-h-72 rounded object-contain"
                />
              ) : (
                <div className="flex flex-col items-center gap-2 py-6">
                  <FileText className="h-10 w-10 text-primary" />
                  <a
                    href={`/api/v1/admin/media/${selected.id}/file?variant=original`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-sm font-medium text-primary underline"
                  >
                    下载 PDF 预览（受鉴权接口）
                  </a>
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3 rounded-md border border-border/70 bg-background/50 p-3 text-xs sm:grid-cols-4">
              <div>
                <p className="text-muted-foreground">类型</p>
                <p className="mt-0.5 font-mono">{selected.mimeType}</p>
              </div>
              <div>
                <p className="text-muted-foreground">体积</p>
                <p className="mt-0.5">{formatBytes(selected.sizeBytes)}</p>
              </div>
              <div>
                <p className="text-muted-foreground">引用数</p>
                <p className="mt-0.5 font-mono">{selected.referencedByCount}</p>
              </div>
              <div>
                <p className="text-muted-foreground">变体</p>
                <p className="mt-0.5 font-mono">{selected.variants.join(", ") || "—"}</p>
              </div>
            </div>

            <form onSubmit={handleSaveMetadata} className="space-y-4">
              {modalError ? <Alert variant="destructive">{modalError}</Alert> : null}

              <div className="space-y-1.5">
                <Label htmlFor="media-alt">替代文本（altText）</Label>
                <Input
                  id="media-alt"
                  maxLength={240}
                  disabled={!canEditSelectedAlt}
                  value={altText}
                  onChange={(event) => setAltText(event.target.value)}
                  placeholder="清晰描述图片内容，用于无障碍与 SEO"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="media-visibility">公开审核状态（仅所有者可变更）</Label>
                <Select
                  id="media-visibility"
                  disabled={!isOwner || selected.state !== "ready"}
                  value={visibility}
                  onChange={(event) => setVisibility(event.target.value as MediaVisibility)}
                >
                  <option value="private">私有（private，仅后台预览可见）</option>
                  <option value="public_eligible">
                    已审核可公开（public_eligible，绑定已发布内容后公开访问）
                  </option>
                </Select>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-4">
                {isOwner ? (
                  <Button
                    variant="destructive"
                    size="sm"
                    disabled={deleteMutation.isPending || selected.referencedByCount > 0}
                    title={
                      selected.referencedByCount > 0
                        ? "当前仍被内容修订引用，无法删除"
                        : "永久删除未引用媒体"
                    }
                    onClick={() => void handleDelete(selected)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>删除资源</span>
                  </Button>
                ) : (
                  <span className="text-xs text-muted-foreground">
                    编辑者可维护本人上传文件的替代文本。
                  </span>
                )}

                <div className="flex gap-2">
                  <Button variant="outline" size="sm" onClick={() => setSelected(null)}>
                    关闭
                  </Button>
                  {canEditSelectedAlt ? (
                    <Button type="submit" size="sm" disabled={updateMutation.isPending}>
                      <Save className="h-3.5 w-3.5" />
                      <span>保存更改</span>
                    </Button>
                  ) : null}
                </div>
              </div>
            </form>
          </div>
        ) : null}
      </Dialog>
    </div>
  );
}
