"use client";

import { type FormEvent, useRef, useState } from "react";
import { contactMessageCreateSchema } from "@psyduck/contracts";
import { AlertCircle, CheckCircle2, Loader2, Send } from "lucide-react";

interface ContactFormProps {
  enabled: boolean;
  fallbackEmail?: string | null;
}

type FieldName = "name" | "email" | "subject" | "message";
type FieldErrors = Partial<Record<FieldName, string>>;

function generateIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `contact-${crypto.randomUUID()}`;
  }
  return `contact-${Date.now()}-${Math.random().toString(36).slice(2, 14)}`;
}

export function ContactForm({ enabled, fallbackEmail }: ContactFormProps) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [status, setStatus] = useState<"idle" | "submitting" | "success" | "error">("idle");
  const [feedback, setFeedback] = useState<string>("");

  // Keep same idempotency key for identical payload retries; rotate on payload edit or success.
  const idempotencyRef = useRef<{ signature: string; key: string } | null>(null);

  if (!enabled) {
    return (
      <div className="studio-card rounded-3xl p-8">
        <p className="font-mono text-xs tracking-[0.16em] text-muted-foreground uppercase">
          FORM PAUSED
        </p>
        <h2 className="mt-2 text-xl font-semibold text-foreground">在线表单当前已关闭</h2>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          站点管理员暂时关闭了在线留言入口。欢迎直接通过左侧已验证的公开邮箱或社交渠道联系。
        </p>
        {fallbackEmail ? (
          <a
            href={`mailto:${fallbackEmail}`}
            className="mt-5 inline-flex min-h-11 items-center rounded-full bg-primary px-6 py-2.5 text-sm font-semibold text-primary-foreground"
          >
            发送邮件至 {fallbackEmail}
          </a>
        ) : null}
      </div>
    );
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFieldErrors({});
    setFeedback("");

    const payload = {
      name: name.trim(),
      email: email.trim(),
      subject: subject.trim(),
      message: message.trim(),
    };

    const parsed = contactMessageCreateSchema.safeParse(payload);
    if (!parsed.success) {
      const nextErrors: FieldErrors = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0];
        if (key === "name" || key === "email" || key === "subject" || key === "message") {
          nextErrors[key] =
            key === "email"
              ? "请输入有效的电子邮箱地址。"
              : key === "name"
                ? "请输入你的称呼（1–100 字）。"
                : key === "subject"
                  ? "请输入主题（1–120 字）。"
                  : "请输入留言正文（1–3000 字）。";
        }
      }
      setFieldErrors(nextErrors);
      setStatus("error");
      setFeedback("请检查并完善高亮字段后再提交。");
      return;
    }

    const signature = JSON.stringify(parsed.data);
    if (!idempotencyRef.current || idempotencyRef.current.signature !== signature) {
      idempotencyRef.current = { signature, key: generateIdempotencyKey() };
    }

    setStatus("submitting");

    try {
      const response = await fetch("/api/v1/public/contact-messages", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": idempotencyRef.current.key,
        },
        body: JSON.stringify(parsed.data),
      });

      if (response.status === 202 || response.ok) {
        setName("");
        setEmail("");
        setSubject("");
        setMessage("");
        setFieldErrors({});
        idempotencyRef.current = null;
        setStatus("success");
        setFeedback("消息已成功送达，感谢你的联系，我会尽快查看并回复。");
        return;
      }

      type ContactErrorBody = {
        error?: {
          code?: string;
          message?: string;
          details?: Array<{ path?: string; message?: string }>;
        };
      };
      let body: ContactErrorBody | null = null;
      try {
        body = (await response.json()) as ContactErrorBody;
      } catch {
        body = null;
      }

      if (response.status === 422 && Array.isArray(body?.error?.details)) {
        const nextErrors: FieldErrors = {};
        for (const detail of body.error.details) {
          const path = detail.path;
          if (path === "name" || path === "email" || path === "subject" || path === "message") {
            nextErrors[path] = detail.message || "字段格式不符合要求。";
          }
        }
        setFieldErrors(nextErrors);
        setStatus("error");
        setFeedback("部分输入未能通过服务端校验，请核对后重试。");
        return;
      }

      if (response.status === 429) {
        const retryAfter = response.headers.get("retry-after");
        setStatus("error");
        setFeedback(
          retryAfter
            ? `提交过于频繁，请在约 ${retryAfter} 秒后重试，或直接发送邮件联系。`
            : "提交过于频繁，请稍后再试，或直接通过公开邮箱联系。",
        );
        return;
      }

      if (response.status === 403) {
        setStatus("error");
        setFeedback("在线联系表单暂未开放，请通过公开邮箱或社交渠道联系。");
        return;
      }

      setStatus("error");
      setFeedback("发送失败，你的输入内容已保留，请稍候点击重试。");
    } catch {
      setStatus("error");
      setFeedback("网络连接异常，你的输入内容已保留，请检查网络后重试。");
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      className="studio-card space-y-6 rounded-3xl p-6 sm:p-8"
    >
      <div className="space-y-1.5">
        <p className="font-mono text-xs tracking-[0.16em] text-primary uppercase">DIRECT MESSAGE</p>
        <h2 className="text-2xl font-semibold tracking-tight text-foreground">发送站内消息</h2>
        <p className="text-sm text-muted-foreground">
          所有字段均通过端到端契约校验与幂等保护，不会在公开页面展示你的联系方式。
        </p>
      </div>

      {status === "success" ? (
        <div
          role="status"
          aria-live="polite"
          className="flex items-start gap-3 rounded-2xl border border-primary/35 bg-primary/10 p-4 text-sm text-foreground"
        >
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
          <div>
            <p className="font-semibold">留言已提交</p>
            <p className="mt-0.5 text-muted-foreground">{feedback}</p>
          </div>
        </div>
      ) : null}

      {status === "error" && feedback ? (
        <div
          role="alert"
          aria-live="assertive"
          className="flex items-start gap-3 rounded-2xl border border-destructive/40 bg-destructive/10 p-4 text-sm text-foreground"
        >
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-destructive" />
          <p>{feedback}</p>
        </div>
      ) : null}

      <div className="grid gap-5 sm:grid-cols-2">
        <div className="space-y-2">
          <label htmlFor="contact-name" className="block text-sm font-medium text-foreground">
            你的称呼 <span className="text-primary">*</span>
          </label>
          <input
            id="contact-name"
            name="name"
            type="text"
            required
            maxLength={100}
            autoComplete="name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            aria-invalid={Boolean(fieldErrors.name)}
            aria-describedby={fieldErrors.name ? "contact-name-error" : undefined}
            placeholder="例如：张明 / Alex"
            className="min-h-11 w-full rounded-xl border border-[var(--border-strong)] bg-[var(--surface-elevated)] px-3.5 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/60 focus:border-primary"
          />
          {fieldErrors.name ? (
            <p id="contact-name-error" className="text-xs text-destructive">
              {fieldErrors.name}
            </p>
          ) : null}
        </div>

        <div className="space-y-2">
          <label htmlFor="contact-email" className="block text-sm font-medium text-foreground">
            联系邮箱 <span className="text-primary">*</span>
          </label>
          <input
            id="contact-email"
            name="email"
            type="email"
            required
            maxLength={254}
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            aria-invalid={Boolean(fieldErrors.email)}
            aria-describedby={fieldErrors.email ? "contact-email-error" : undefined}
            placeholder="you@example.com"
            className="min-h-11 w-full rounded-xl border border-[var(--border-strong)] bg-[var(--surface-elevated)] px-3.5 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/60 focus:border-primary"
          />
          {fieldErrors.email ? (
            <p id="contact-email-error" className="text-xs text-destructive">
              {fieldErrors.email}
            </p>
          ) : null}
        </div>
      </div>

      <div className="space-y-2">
        <label htmlFor="contact-subject" className="block text-sm font-medium text-foreground">
          沟通主题 <span className="text-primary">*</span>
        </label>
        <input
          id="contact-subject"
          name="subject"
          type="text"
          required
          maxLength={120}
          value={subject}
          onChange={(e) => setSubject(e.target.value)}
          aria-invalid={Boolean(fieldErrors.subject)}
          aria-describedby={fieldErrors.subject ? "contact-subject-error" : undefined}
          placeholder="项目架构咨询、合作机会或技术探讨"
          className="min-h-11 w-full rounded-xl border border-[var(--border-strong)] bg-[var(--surface-elevated)] px-3.5 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/60 focus:border-primary"
        />
        {fieldErrors.subject ? (
          <p id="contact-subject-error" className="text-xs text-destructive">
            {fieldErrors.subject}
          </p>
        ) : null}
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <label htmlFor="contact-message" className="block text-sm font-medium text-foreground">
            消息正文 <span className="text-primary">*</span>
          </label>
          <span className="font-mono text-[11px] text-muted-foreground">
            {message.length} / 3000
          </span>
        </div>
        <textarea
          id="contact-message"
          name="message"
          required
          rows={6}
          maxLength={3000}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          aria-invalid={Boolean(fieldErrors.message)}
          aria-describedby={fieldErrors.message ? "contact-message-error" : undefined}
          placeholder="请简要说明项目背景、期望沟通事项或时间安排…"
          className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--surface-elevated)] px-3.5 py-3 text-sm leading-relaxed text-foreground placeholder:text-muted-foreground/60 focus:border-primary"
        />
        {fieldErrors.message ? (
          <p id="contact-message-error" className="text-xs text-destructive">
            {fieldErrors.message}
          </p>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
        <p className="text-xs text-muted-foreground">
          提交即表示你同意将本条消息用于双方沟通回复。
        </p>
        <button
          type="submit"
          disabled={status === "submitting"}
          className="inline-flex min-h-12 items-center gap-2 rounded-full bg-primary px-7 py-3 text-sm font-semibold text-primary-foreground transition-all hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {status === "submitting" ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>正在发送…</span>
            </>
          ) : (
            <>
              <Send className="h-4 w-4" />
              <span>发送消息</span>
            </>
          )}
        </button>
      </div>
    </form>
  );
}
