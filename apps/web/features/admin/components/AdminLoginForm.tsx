"use client";

import { LockKeyhole, ShieldAlert } from "lucide-react";
import { useRouter } from "next/navigation";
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
import type { ServerAdminSession } from "@/lib/server/admin-session";
import { adminFetchJson, formatAdminError } from "../lib/admin-api";

const REASON_MESSAGES: Record<string, string> = {
  expired: "当前登录会话已过期或已失效，请重新登录。",
  forbidden: "您的账号尚未获得后台访问授权或已被停用。",
  unavailable: "后端 API 暂不可用，请确认 Hono 服务与 PostgreSQL 已启动后重试。",
};

export function AdminLoginForm({ reason }: { reason?: string }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(
    reason && REASON_MESSAGES[reason] ? REASON_MESSAGES[reason] : null,
  );

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setSubmitting(true);

    try {
      const response = await fetch("/api/auth/sign-in/email", {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({
          email: email.trim(),
          password,
        }),
      });

      if (!response.ok) {
        if (response.status === 429) {
          const retryAfter = response.headers.get("retry-after") ?? "60";
          setErrorMessage(`登录尝试过于频繁，请在 ${retryAfter} 秒后重试。`);
          return;
        }
        let message = "邮箱或密码不正确。";
        try {
          const body = (await response.json()) as {
            message?: string;
            error?: { message?: string };
          };
          if (body?.error?.message) message = body.error.message;
          else if (body?.message) message = body.message;
        } catch {
          // ignore
        }
        setErrorMessage(message);
        return;
      }

      // Confirm active admin_members authorization before entering dashboard
      await adminFetchJson<ServerAdminSession>("/api/v1/admin/session", {
        suppressUnauthorizedEvent: true,
      });

      router.replace("/admin");
      router.refresh();
    } catch (error) {
      setErrorMessage(formatAdminError(error));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-4 py-12">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl border border-primary/40 bg-primary/15 text-primary">
            <LockKeyhole className="h-6 w-6" />
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">后台管理系统</h1>
          <p className="mt-1.5 text-sm text-muted-foreground">
            仅限受控预置的管理员与编辑账号登录，不开放公开注册。
          </p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>管理员登录</CardTitle>
            <CardDescription>使用 Better Auth 同源 HttpOnly 会话认证。</CardDescription>
          </CardHeader>
          <CardContent>
            {errorMessage ? (
              <Alert variant="destructive" className="mb-4 flex items-start gap-2.5">
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{errorMessage}</span>
              </Alert>
            ) : null}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="admin-email">管理员邮箱</Label>
                <Input
                  id="admin-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="owner@example.com"
                  disabled={submitting}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="admin-password">密码</Label>
                <Input
                  id="admin-password"
                  name="password"
                  type="password"
                  autoComplete="current-password"
                  required
                  minLength={12}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="请输入至少 12 位密码"
                  disabled={submitting}
                />
              </div>

              <Button type="submit" className="w-full" disabled={submitting}>
                {submitting ? "正在验证身份…" : "登录后台"}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
