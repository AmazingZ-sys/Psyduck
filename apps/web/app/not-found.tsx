import Link from "next/link";
import { ArrowLeft, Compass } from "lucide-react";

export default function GlobalNotFound() {
  return (
    <div className="studio-hero-ambient flex min-h-screen flex-col items-center justify-center bg-background px-4 py-20 text-center text-foreground">
      <div className="studio-card w-full max-w-xl rounded-3xl p-8 sm:p-12">
        <div className="mx-auto mb-5 flex h-12 w-12 items-center justify-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-primary">
          <Compass className="h-6 w-6" />
        </div>
        <p className="font-mono text-xs tracking-[0.2em] text-primary uppercase">ERROR 404</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
          未找到该页面或内容已归档
        </h1>
        <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-muted-foreground">
          你访问的链接可能已失效、尚未公开发布，或已被作者归档。可以通过以下入口继续浏览。
        </p>
        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <Link
            href="/"
            className="inline-flex min-h-11 items-center gap-2 rounded-full bg-primary px-6 py-2.5 text-sm font-semibold text-primary-foreground transition-all hover:brightness-105"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>回到首页</span>
          </Link>
          <Link
            href="/projects"
            className="inline-flex min-h-11 items-center rounded-full border border-[var(--border-strong)] bg-card px-5 py-2.5 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            浏览项目
          </Link>
          <Link
            href="/blog"
            className="inline-flex min-h-11 items-center rounded-full border border-[var(--border-strong)] bg-card px-5 py-2.5 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            技术博客
          </Link>
        </div>
      </div>
    </div>
  );
}
