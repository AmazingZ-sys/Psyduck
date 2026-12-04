"use client";

import { useOne, useUpdate } from "@refinedev/core";
import { FileText, Image as ImageIcon, Save, Trash2 } from "lucide-react";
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
import { Textarea } from "@psyduck/ui/components/textarea";
import { formatAdminError } from "../lib/admin-api";
import type { AdminContentDetail } from "../types";
import {
  type LinkPair,
  LinksListEditor,
  MediaPickerDialog,
  PageHeader,
  PublishWorkflowBar,
  useAdminSession,
} from "../components";

function ProfileEditorForm({
  detail,
  onSaved,
}: {
  detail: AdminContentDetail;
  onSaved: () => Promise<void>;
}) {
  const { notify } = useAdminSession();
  const { mutateAsync: updateProfile, mutation: updateMutation } = useUpdate<AdminContentDetail>();

  const rev = detail.draft ?? detail.published;
  const p = rev?.payload ?? {};
  const initialPortrait = rev?.media.find((m) => m.purpose === "portrait")?.mediaId ?? null;
  const initialResume = rev?.media.find((m) => m.purpose === "resume_pdf")?.mediaId ?? null;

  const [displayName, setDisplayName] = useState(String(p.displayName ?? rev?.title ?? ""));
  const [headline, setHeadline] = useState(String(p.headline ?? ""));
  const [bio, setBio] = useState(typeof p.bio === "string" ? p.bio : "");
  const [locationLabel, setLocationLabel] = useState(
    typeof p.locationLabel === "string" ? p.locationLabel : "",
  );
  const [publicEmail, setPublicEmail] = useState(
    typeof p.publicEmail === "string" ? p.publicEmail : "",
  );
  const [links, setLinks] = useState<LinkPair[]>(
    Array.isArray(p.links)
      ? (p.links as LinkPair[]).map((item) => ({ label: item.label, url: item.url }))
      : [],
  );
  const [portraitMediaId, setPortraitMediaId] = useState<string | null>(initialPortrait);
  const [resumePdfMediaId, setResumePdfMediaId] = useState<string | null>(initialResume);
  const [pickerKind, setPickerKind] = useState<"image" | "pdf" | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);

    const cleanedLinks = links
      .map((l) => ({ label: l.label.trim(), url: l.url.trim() }))
      .filter((l) => l.label && l.url);

    const media: Array<{ mediaId: string; purpose: "portrait" | "resume_pdf" }> = [];
    if (portraitMediaId) media.push({ mediaId: portraitMediaId, purpose: "portrait" });
    if (resumePdfMediaId) media.push({ mediaId: resumePdfMediaId, purpose: "resume_pdf" });

    try {
      await updateProfile({
        resource: "profile",
        id: "default",
        values: {
          displayName: displayName.trim(),
          headline: headline.trim(),
          bio: bio.trim() ? bio.trim() : null,
          locationLabel: locationLabel.trim() ? locationLabel.trim() : null,
          publicEmail: publicEmail.trim() ? publicEmail.trim() : null,
          links: cleanedLinks,
          media,
        },
        meta: { version: detail.version, etag: detail.__etag },
      });
      notify({ tone: "success", title: "个人资料草稿已保存" });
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
            <CardTitle>基础档案</CardTitle>
            <CardDescription>
              仅填写允许公开发布的称呼与联系方式；个人隐私信息请勿填入公开字段。
            </CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="profile-display-name">公开显示名 *</Label>
              <Input
                id="profile-display-name"
                required
                maxLength={100}
                value={displayName}
                onChange={(event) => setDisplayName(event.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="profile-headline">职业定位 / 一句话标语 *</Label>
              <Input
                id="profile-headline"
                required
                maxLength={160}
                value={headline}
                onChange={(event) => setHeadline(event.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="profile-location">所在地区展示</Label>
              <Input
                id="profile-location"
                maxLength={120}
                value={locationLabel}
                onChange={(event) => setLocationLabel(event.target.value)}
                placeholder="如 Shanghai / Remote"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="profile-email">公开联系邮箱（可选）</Label>
              <Input
                id="profile-email"
                type="email"
                maxLength={254}
                value={publicEmail}
                onChange={(event) => setPublicEmail(event.target.value)}
                placeholder="hello@example.com"
              />
            </div>
            <div className="space-y-1.5 md:col-span-2">
              <Label htmlFor="profile-bio">个人简介</Label>
              <Textarea
                id="profile-bio"
                rows={6}
                value={bio}
                onChange={(event) => setBio(event.target.value)}
                placeholder="介绍您的工程背景、核心擅长领域与代表作品方向。"
              />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>头像与简历 PDF</CardTitle>
            <CardDescription>
              发布个人资料前，请确保引用的头像与简历 PDF 在媒体库中已由所有者标记为「可公开」。
            </CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-1 gap-6 md:grid-cols-2">
            <div className="space-y-3 rounded-lg border border-border bg-background/50 p-4">
              <div className="flex items-center justify-between">
                <Label>个人头像（portrait）</Label>
                <div className="flex gap-2">
                  <Button variant="outline" size="sm" onClick={() => setPickerKind("image")}>
                    <ImageIcon className="h-3.5 w-3.5" />
                    <span>{portraitMediaId ? "更换头像" : "选择头像"}</span>
                  </Button>
                  {portraitMediaId ? (
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label="移除头像"
                      onClick={() => setPortraitMediaId(null)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  ) : null}
                </div>
              </div>
              {portraitMediaId ? (
                <img
                  src={`/api/v1/admin/media/${portraitMediaId}/file?variant=thumbnail`}
                  alt="个人头像预览"
                  className="h-32 w-32 rounded-lg border border-border object-cover"
                />
              ) : (
                <p className="text-xs text-muted-foreground">尚未绑定头像图片。</p>
              )}
            </div>

            <div className="space-y-3 rounded-lg border border-border bg-background/50 p-4">
              <div className="flex items-center justify-between">
                <Label>公开简历 PDF（resume_pdf）</Label>
                <div className="flex gap-2">
                  <Button variant="outline" size="sm" onClick={() => setPickerKind("pdf")}>
                    <FileText className="h-3.5 w-3.5" />
                    <span>{resumePdfMediaId ? "更换 PDF" : "选择 PDF"}</span>
                  </Button>
                  {resumePdfMediaId ? (
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label="移除简历 PDF"
                      onClick={() => setResumePdfMediaId(null)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  ) : null}
                </div>
              </div>
              {resumePdfMediaId ? (
                <div className="flex items-center justify-between rounded-md border border-border bg-card px-3 py-2 text-xs">
                  <span className="font-mono text-muted-foreground">{resumePdfMediaId}</span>
                  <a
                    href={`/api/v1/admin/media/${resumePdfMediaId}/file?variant=original`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-primary underline"
                  >
                    下载预览
                  </a>
                </div>
              ) : (
                <p className="text-xs text-muted-foreground">尚未绑定公开简历 PDF。</p>
              )}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>公开社交与主页链接</CardTitle>
          </CardHeader>
          <CardContent>
            <LinksListEditor items={links} onChange={setLinks} />
          </CardContent>
        </Card>

        <div className="flex justify-end">
          <Button type="submit" disabled={updateMutation.isPending}>
            <Save className="h-4 w-4" />
            <span>{updateMutation.isPending ? "保存中…" : "保存资料草稿"}</span>
          </Button>
        </div>
      </form>

      <MediaPickerDialog
        open={pickerKind !== null}
        onOpenChange={(open) => {
          if (!open) setPickerKind(null);
        }}
        kind={pickerKind ?? "image"}
        selectedId={pickerKind === "pdf" ? resumePdfMediaId : portraitMediaId}
        onSelect={(asset) => {
          if (pickerKind === "pdf") {
            setResumePdfMediaId(asset.id);
          } else {
            setPortraitMediaId(asset.id);
          }
        }}
      />
    </>
  );
}

export function ProfileModule() {
  const { result: detail, query } = useOne<AdminContentDetail>({
    resource: "profile",
    id: "default",
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="个人资料管理"
        description="管理个人展示名、职业定位、公开简介、社交链接、头像与公开简历 PDF。保存为草稿后由所有者审核发布。"
      />

      {query.error ? <Alert variant="destructive">{formatAdminError(query.error)}</Alert> : null}

      {query.isLoading || !detail ? (
        <Skeleton className="h-96 w-full" />
      ) : (
        <>
          <PublishWorkflowBar
            kind="profile"
            apiBasePath="/api/v1/admin/profile"
            entryId={detail.id}
            status={detail.status}
            version={detail.version}
            hasDraftChanges={detail.hasDraftChanges}
            isSingleton
            onMutated={() => query.refetch().then(() => undefined)}
          />
          <ProfileEditorForm
            key={`profile-v${detail.version}`}
            detail={detail}
            onSaved={() => query.refetch().then(() => undefined)}
          />
        </>
      )}
    </div>
  );
}
