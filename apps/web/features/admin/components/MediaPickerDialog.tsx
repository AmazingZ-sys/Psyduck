"use client";

import { useQuery } from "@tanstack/react-query";
import { Check, FileText, Search, Upload } from "lucide-react";
import { type ChangeEvent, useState } from "react";
import type { MediaKind } from "@psyduck/contracts";
import { Alert } from "@psyduck/ui/components/alert";
import { Badge } from "@psyduck/ui/components/badge";
import { Dialog } from "@psyduck/ui/components/dialog";
import { Input } from "@psyduck/ui/components/input";
import { adminFetchJson, formatAdminError, uploadAdminMediaFile } from "../lib/admin-api";
import type { AdminMediaItem } from "../types";
import { formatBytes } from "./AdminSharedUi";

export function MediaPickerDialog({
  open,
  onOpenChange,
  kind,
  selectedId,
  onSelect,
  title,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  kind: MediaKind;
  selectedId?: string | null;
  onSelect: (asset: AdminMediaItem) => void;
  title?: string;
}) {
  const [uploading, setUploading] = useState(false);
  const [search, setSearch] = useState("");
  const [uploadError, setUploadError] = useState<string | null>(null);

  const mediaQuery = useQuery({
    queryKey: ["admin-media-picker", kind, search.trim()],
    enabled: open,
    queryFn: async () => {
      const params = new URLSearchParams({
        kind,
        state: "ready",
        page: "1",
        pageSize: "30",
      });
      if (search.trim()) params.set("q", search.trim());
      const res = await adminFetchJson<AdminMediaItem[]>(
        `/api/v1/admin/media?${params.toString()}`,
      );
      return res.data;
    },
  });

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setUploading(true);
    setUploadError(null);
    try {
      const uploaded = await uploadAdminMediaFile(file, kind);
      await mediaQuery.refetch();
      onSelect(uploaded as AdminMediaItem);
      onOpenChange(false);
    } catch (err) {
      setUploadError(formatAdminError(err));
    } finally {
      setUploading(false);
    }
  }

  const items = mediaQuery.data ?? [];
  const displayError =
    uploadError ?? (mediaQuery.error ? formatAdminError(mediaQuery.error) : null);

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={title ?? (kind === "pdf" ? "选择或上传 PDF 文档" : "选择或上传图片素材")}
      description="仅展示校验完成（ready）的媒体资源。若用于公开发布，请确保所有者已在媒体库中将其标记为可公开。"
      className="max-w-3xl"
    >
      <div className="space-y-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-3 left-3 h-4 w-4 text-muted-foreground" />
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="按替代文本搜索媒体…"
              className="pl-9"
            />
          </div>

          <label className="inline-flex min-h-10 cursor-pointer items-center justify-center gap-2 rounded-md bg-primary px-4 text-xs font-semibold text-primary-foreground hover:bg-primary/85">
            <Upload className="h-4 w-4" />
            <span>{uploading ? "上传校验中…" : kind === "pdf" ? "上传 PDF" : "上传图片"}</span>
            <input
              type="file"
              className="sr-only"
              accept={kind === "pdf" ? "application/pdf" : "image/jpeg,image/png,image/webp"}
              disabled={uploading}
              onChange={handleFileChange}
            />
          </label>
        </div>

        {displayError ? <Alert variant="destructive">{displayError}</Alert> : null}

        {mediaQuery.isLoading ? (
          <p className="py-8 text-center text-sm text-muted-foreground">正在加载媒体资源…</p>
        ) : items.length === 0 ? (
          <p className="rounded-lg border border-dashed border-border py-10 text-center text-sm text-muted-foreground">
            暂无符合条件的可用媒体，请点击上方按钮上传新文件。
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3">
            {items.map((asset) => {
              const isSelected = asset.id === selectedId;
              return (
                <button
                  key={asset.id}
                  type="button"
                  onClick={() => {
                    onSelect(asset);
                    onOpenChange(false);
                  }}
                  className={`group flex cursor-pointer flex-col overflow-hidden rounded-lg border text-left transition-colors ${
                    isSelected
                      ? "border-primary bg-primary/10"
                      : "border-border bg-background hover:border-primary/60"
                  }`}
                >
                  <div className="relative flex h-32 w-full items-center justify-center overflow-hidden bg-muted/60">
                    {asset.kind === "image" ? (
                      <img
                        src={`/api/v1/admin/media/${asset.id}/file?variant=thumbnail`}
                        alt={asset.altText ?? "媒体缩略图"}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex flex-col items-center gap-1 text-muted-foreground">
                        <FileText className="h-8 w-8 text-primary" />
                        <span className="text-xs">PDF 文档</span>
                      </div>
                    )}
                    {isSelected ? (
                      <span className="absolute top-2 right-2 flex h-6 w-6 items-center justify-center rounded-full bg-primary text-primary-foreground">
                        <Check className="h-3.5 w-3.5" />
                      </span>
                    ) : null}
                  </div>
                  <div className="space-y-1 p-2.5">
                    <p className="truncate text-xs font-medium text-foreground">
                      {asset.altText || `${asset.kind.toUpperCase()} · ${asset.id.slice(0, 8)}`}
                    </p>
                    <div className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
                      <span>{formatBytes(asset.sizeBytes)}</span>
                      <Badge
                        variant={asset.visibility === "public_eligible" ? "success" : "outline"}
                      >
                        {asset.visibility === "public_eligible" ? "可公开" : "私有"}
                      </Badge>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </Dialog>
  );
}
