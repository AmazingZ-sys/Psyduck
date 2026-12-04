"use client";

import { Globe, Image as ImageIcon, Save, Trash2 } from "lucide-react";
import { type FormEvent, useEffect, useState } from "react";
import type { IndexPolicy } from "@psyduck/contracts";
import { Alert } from "@psyduck/ui/components/alert";
import { Button } from "@psyduck/ui/components/button";
import { Input } from "@psyduck/ui/components/input";
import { Label } from "@psyduck/ui/components/label";
import { Select } from "@psyduck/ui/components/select";
import { Textarea } from "@psyduck/ui/components/textarea";
import { adminFetchJson, etagFromVersion, formatAdminError } from "../lib/admin-api";
import type { AdminSeoDetail } from "../types";
import { useAdminSession } from "./AdminSessionContext";
import { MediaPickerDialog } from "./MediaPickerDialog";

export function SeoEditorPanel({
  resource,
  entryId,
  slug,
  fallbackTitle,
  fallbackDescription,
  version,
  etag,
  onSaved,
}: {
  resource: "projects" | "posts";
  entryId: string;
  slug: string;
  fallbackTitle: string;
  fallbackDescription?: string | null;
  version: number;
  etag?: string;
  onSaved: () => Promise<void> | void;
}) {
  const { notify } = useAdminSession();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [metaTitle, setMetaTitle] = useState("");
  const [metaDescription, setMetaDescription] = useState("");
  const [ogMediaId, setOgMediaId] = useState<string | null>(null);
  const [indexPolicy, setIndexPolicy] = useState<"" | IndexPolicy>("");
  const [currentEtag, setCurrentEtag] = useState<string | undefined>(
    etagFromVersion(version, etag),
  );
  const [pickerOpen, setPickerOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function loadSeo() {
      setLoading(true);
      setError(null);
      try {
        const res = await adminFetchJson<AdminSeoDetail>(
          `/api/v1/admin/${resource}/${entryId}/seo`,
        );
        if (cancelled) return;
        setMetaTitle(res.data.metaTitle ?? "");
        setMetaDescription(res.data.metaDescription ?? "");
        setOgMediaId(res.data.ogMediaId ?? null);
        setIndexPolicy(res.data.indexPolicy ?? "");
        setCurrentEtag(res.etag ?? etagFromVersion(version, etag));
      } catch (err) {
        if (!cancelled) setError(formatAdminError(err));
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void loadSeo();
    return () => {
      cancelled = true;
    };
  }, [resource, entryId, version, etag]);

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const res = await adminFetchJson<AdminSeoDetail>(`/api/v1/admin/${resource}/${entryId}/seo`, {
        method: "PATCH",
        etag: currentEtag ?? etagFromVersion(version, etag),
        body: {
          metaTitle: metaTitle.trim() ? metaTitle.trim() : null,
          metaDescription: metaDescription.trim() ? metaDescription.trim() : null,
          ogMediaId,
          indexPolicy: indexPolicy || null,
        },
      });
      if (res.etag) setCurrentEtag(res.etag);
      notify({
        tone: "success",
        title: "SEO 草稿已保存",
        description: "独立 SEO 修改已写入新草稿版本，待所有者发布后公开生效。",
      });
      await onSaved();
    } catch (err) {
      setError(formatAdminError(err));
    } finally {
      setSaving(false);
    }
  }

  const canonicalPath = resource === "projects" ? `/projects/${slug}` : `/blog/${slug}`;
  const previewTitle = metaTitle.trim() || fallbackTitle;
  const previewDesc = metaDescription.trim() || fallbackDescription || "（将回退使用内容摘要）";

  if (loading) {
    return <p className="py-6 text-center text-sm text-muted-foreground">正在加载 SEO 配置…</p>;
  }

  return (
    <form onSubmit={handleSave} className="space-y-5">
      {error ? <Alert variant="destructive">{error}</Alert> : null}

      {/* Google SERP Preview */}
      <div className="rounded-lg border border-border bg-background/70 p-4">
        <div className="mb-2 flex items-center gap-1.5 text-xs text-muted-foreground">
          <Globe className="h-3.5 w-3.5 text-primary" />
          <span>搜索结果与 Canonical 推演预览</span>
        </div>
        <p className="font-mono text-xs text-emerald-300">{canonicalPath}</p>
        <p className="mt-1 text-base font-medium text-blue-300">{previewTitle}</p>
        <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{previewDesc}</p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="space-y-1.5 sm:col-span-2">
          <div className="flex items-center justify-between">
            <Label htmlFor="seo-meta-title">Meta Title（留空回退为内容标题）</Label>
            <span className="text-[11px] text-muted-foreground">{metaTitle.length} / 180</span>
          </div>
          <Input
            id="seo-meta-title"
            maxLength={180}
            value={metaTitle}
            onChange={(event) => setMetaTitle(event.target.value)}
            placeholder={fallbackTitle}
          />
        </div>

        <div className="space-y-1.5 sm:col-span-2">
          <div className="flex items-center justify-between">
            <Label htmlFor="seo-meta-desc">Meta Description（留空回退为内容摘要）</Label>
            <span className="text-[11px] text-muted-foreground">
              {metaDescription.length} / 320
            </span>
          </div>
          <Textarea
            id="seo-meta-desc"
            rows={3}
            maxLength={320}
            value={metaDescription}
            onChange={(event) => setMetaDescription(event.target.value)}
            placeholder={fallbackDescription ?? "建议 120–160 字符，清晰说明页面核心主题。"}
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="seo-index-policy">索引策略（indexPolicy）</Label>
          <Select
            id="seo-index-policy"
            value={indexPolicy}
            onChange={(event) => setIndexPolicy(event.target.value as "" | IndexPolicy)}
          >
            <option value="">默认（跟随全站设置 index）</option>
            <option value="index">允许收录（index）</option>
            <option value="noindex">禁止收录（noindex，不入 sitemap）</option>
          </Select>
        </div>

        <div className="space-y-1.5">
          <Label>独立 Open Graph 分享图（ogMediaId）</Label>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => setPickerOpen(true)}>
              <ImageIcon className="h-3.5 w-3.5" />
              <span>{ogMediaId ? "更换分享图" : "选择分享图"}</span>
            </Button>
            {ogMediaId ? (
              <Button
                variant="ghost"
                size="icon"
                aria-label="清除分享图"
                onClick={() => setOgMediaId(null)}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            ) : null}
          </div>
          {ogMediaId ? (
            <img
              src={`/api/v1/admin/media/${ogMediaId}/file?variant=thumbnail`}
              alt="OG 分享图预览"
              className="mt-2 h-24 w-44 rounded-md border border-border object-cover"
            />
          ) : (
            <p className="text-[11px] text-muted-foreground">
              未指定时回退使用封面图或站点默认图。
            </p>
          )}
        </div>
      </div>

      <div className="flex justify-end">
        <Button type="submit" size="sm" disabled={saving}>
          <Save className="h-3.5 w-3.5" />
          <span>{saving ? "保存 SEO 中…" : "保存独立 SEO 草稿"}</span>
        </Button>
      </div>

      <MediaPickerDialog
        open={pickerOpen}
        onOpenChange={setPickerOpen}
        kind="image"
        selectedId={ogMediaId}
        title="选择 Open Graph 分享图"
        onSelect={(asset) => setOgMediaId(asset.id)}
      />
    </form>
  );
}
