"use client";

import { useOne, useUpdate } from "@refinedev/core";
import { Image as ImageIcon, Save, Trash2 } from "lucide-react";
import { type FormEvent, useState } from "react";
import { Alert } from "@psyduck/ui/components/alert";
import { Button } from "@psyduck/ui/components/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@psyduck/ui/components/card";
import { Input } from "@psyduck/ui/components/input";
import { Label } from "@psyduck/ui/components/label";
import { Skeleton } from "@psyduck/ui/components/skeleton";
import { Switch } from "@psyduck/ui/components/switch";
import { Textarea } from "@psyduck/ui/components/textarea";
import { formatAdminError } from "../lib/admin-api";
import type { AdminContentDetail } from "../types";
import {
  type LinkPair,
  LinksListEditor,
  MediaPickerDialog,
  OwnerOnlyGate,
  PageHeader,
  PublishWorkflowBar,
  useAdminSession,
} from "../components";

const ALLOWED_NAV_PATHS = [
  { path: "/", defaultLabel: "首页" },
  { path: "/about", defaultLabel: "关于" },
  { path: "/projects", defaultLabel: "项目" },
  { path: "/blog", defaultLabel: "博客" },
  { path: "/resume", defaultLabel: "简历" },
  { path: "/contact", defaultLabel: "联系" },
] as const;

type NavPath = (typeof ALLOWED_NAV_PATHS)[number]["path"];

type NavDraftItem = {
  path: NavPath;
  enabled: boolean;
  label: string;
};

function SettingsEditorForm({
  detail,
  onSaved,
}: {
  detail: AdminContentDetail;
  onSaved: () => Promise<void>;
}) {
  const { notify } = useAdminSession();
  const { mutateAsync: updateSettings, mutation: updateMutation } = useUpdate<AdminContentDetail>();

  const rev = detail.draft ?? detail.published;
  const p = rev?.payload ?? {};
  const savedNav = Array.isArray(p.navigation)
    ? (p.navigation as Array<{ path: NavPath; label: string }>)
    : [];
  const savedMap = new Map(savedNav.map((n) => [n.path, n.label]));

  const [siteName, setSiteName] = useState(String(p.siteName ?? rev?.title ?? ""));
  const [siteDescription, setSiteDescription] = useState(String(p.siteDescription ?? ""));
  const [defaultOgMediaId, setDefaultOgMediaId] = useState<string | null>(
    typeof p.defaultOgMediaId === "string" ? p.defaultOgMediaId : null,
  );
  const [contactFormEnabled, setContactFormEnabled] = useState(Boolean(p.contactFormEnabled));
  const [siteIndexable, setSiteIndexable] = useState(Boolean(p.siteIndexable));
  const [publicLinks, setPublicLinks] = useState<LinkPair[]>(
    Array.isArray(p.publicLinks) ? (p.publicLinks as LinkPair[]) : [],
  );
  const [navItems, setNavItems] = useState<NavDraftItem[]>(
    ALLOWED_NAV_PATHS.map((item) => ({
      path: item.path,
      enabled: savedNav.length === 0 ? true : savedMap.has(item.path),
      label: savedMap.get(item.path) ?? item.defaultLabel,
    })),
  );
  const [pickerOpen, setPickerOpen] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);

    const cleanedLinks = publicLinks
      .filter((l) => l.label.trim() && l.url.trim())
      .map((l) => ({ label: l.label.trim(), url: l.url.trim() }));

    const navigation = navItems
      .filter((item) => item.enabled && item.label.trim())
      .map((item) => ({ path: item.path, label: item.label.trim() }));

    try {
      await updateSettings({
        resource: "settings",
        id: "default",
        values: {
          siteName: siteName.trim(),
          siteDescription: siteDescription.trim(),
          defaultOgMediaId,
          contactFormEnabled,
          siteIndexable,
          publicLinks: cleanedLinks,
          navigation,
        },
        meta: { version: detail.version, etag: detail.__etag },
      });
      notify({ tone: "success", title: "网站配置草稿已保存" });
      await onSaved();
    } catch (err) {
      setFormError(formatAdminError(err));
    }
  }

  return (
    <>
      <form onSubmit={handleSave} className="space-y-6">
        {formError ? <Alert variant="destructive">{formError}</Alert> : null}

        <Card>
          <CardHeader>
            <CardTitle>站点基础信息与开关</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="settings-name">站点名称（siteName）*</Label>
                <Input
                  id="settings-name"
                  required
                  maxLength={100}
                  value={siteName}
                  onChange={(event) => setSiteName(event.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label>默认 Open Graph 分享图</Label>
                <div className="flex items-center gap-2">
                  <Button variant="outline" size="sm" onClick={() => setPickerOpen(true)}>
                    <ImageIcon className="h-3.5 w-3.5" />
                    <span>{defaultOgMediaId ? "更换默认图" : "选择默认分享图"}</span>
                  </Button>
                  {defaultOgMediaId ? (
                    <Button variant="ghost" size="icon" onClick={() => setDefaultOgMediaId(null)}>
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  ) : null}
                </div>
              </div>
            </div>

            {defaultOgMediaId ? (
              <img
                src={`/api/v1/admin/media/${defaultOgMediaId}/file?variant=thumbnail`}
                alt="站点默认 OG 分享图"
                className="h-28 w-52 rounded-md border border-border object-cover"
              />
            ) : null}

            <div className="space-y-1.5">
              <Label htmlFor="settings-desc">站点默认描述（siteDescription）*</Label>
              <Textarea
                id="settings-desc"
                required
                maxLength={320}
                rows={3}
                value={siteDescription}
                onChange={(event) => setSiteDescription(event.target.value)}
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="flex items-center justify-between rounded-md border border-border bg-background/60 p-3.5">
                <div>
                  <p className="text-sm font-medium">启用公开联系表单</p>
                  <p className="text-xs text-muted-foreground">关闭时公开联系表单接口将拒绝提交</p>
                </div>
                <Switch
                  checked={contactFormEnabled}
                  onCheckedChange={setContactFormEnabled}
                  aria-label="启用公开联系表单"
                />
              </div>

              <div className="flex items-center justify-between rounded-md border border-border bg-background/60 p-3.5">
                <div>
                  <p className="text-sm font-medium">允许搜索引擎索引（siteIndexable）</p>
                  <p className="text-xs text-muted-foreground">
                    关闭时公开 sitemap 为空并输出 noindex，待内容审核后开启
                  </p>
                </div>
                <Switch
                  checked={siteIndexable}
                  onCheckedChange={setSiteIndexable}
                  aria-label="允许搜索引擎索引"
                />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>前台主导航配置</CardTitle>
            <CardDescription>
              仅允许受控站内稳定路径（`/`、`/about`、`/projects`、`/blog`、`/resume`、`/contact`），可自定义中文/英文展示名。
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {navItems.map((item, idx) => (
              <div
                key={item.path}
                className="grid grid-cols-1 items-center gap-2 rounded-md border border-border/70 bg-background/50 p-3 sm:grid-cols-[auto_8rem_1fr]"
              >
                <Switch
                  checked={item.enabled}
                  onCheckedChange={(checked) => {
                    const next = [...navItems];
                    next[idx] = { ...item, enabled: checked };
                    setNavItems(next);
                  }}
                  aria-label={`启用导航 ${item.path}`}
                />
                <span className="font-mono text-xs text-primary">{item.path}</span>
                <Input
                  disabled={!item.enabled}
                  maxLength={60}
                  value={item.label}
                  onChange={(event) => {
                    const next = [...navItems];
                    next[idx] = { ...item, label: event.target.value };
                    setNavItems(next);
                  }}
                  placeholder="导航显示名称"
                />
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>站点公开外链（页脚 / 社交入口）</CardTitle>
          </CardHeader>
          <CardContent>
            <LinksListEditor items={publicLinks} onChange={setPublicLinks} />
          </CardContent>
        </Card>

        <div className="flex justify-end">
          <Button type="submit" disabled={updateMutation.isPending}>
            <Save className="h-4 w-4" />
            <span>{updateMutation.isPending ? "保存中…" : "保存网站配置草稿"}</span>
          </Button>
        </div>
      </form>

      <MediaPickerDialog
        open={pickerOpen}
        onOpenChange={setPickerOpen}
        kind="image"
        selectedId={defaultOgMediaId}
        title="选择默认 Open Graph 分享图"
        onSelect={(asset) => setDefaultOgMediaId(asset.id)}
      />
    </>
  );
}

function SettingsContent() {
  const { result: detail, query } = useOne<AdminContentDetail>({
    resource: "settings",
    id: "default",
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="网站配置"
        description="管理站点名称、默认摘要、Open Graph 分享封面、主导航栏、联系表单开关与全站搜索引擎索引开关。"
      />

      {query.error ? <Alert variant="destructive">{formatAdminError(query.error)}</Alert> : null}

      {query.isLoading || !detail ? (
        <Skeleton className="h-96 w-full" />
      ) : (
        <>
          <PublishWorkflowBar
            kind="settings"
            apiBasePath="/api/v1/admin/settings"
            entryId={detail.id}
            status={detail.status}
            version={detail.version}
            hasDraftChanges={detail.hasDraftChanges}
            isSingleton
            onMutated={() => query.refetch().then(() => undefined)}
          />
          <SettingsEditorForm
            key={`settings-v${detail.version}`}
            detail={detail}
            onSaved={() => query.refetch().then(() => undefined)}
          />
        </>
      )}
    </div>
  );
}

export function SettingsModule() {
  return (
    <OwnerOnlyGate featureName="网站配置">
      <SettingsContent />
    </OwnerOnlyGate>
  );
}
