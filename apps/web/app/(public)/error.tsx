"use client";

import Link from "next/link";
import { AlertTriangle, RefreshCw } from "lucide-react";

export default function PublicErrorBoundary({
  error,
  reset,
}: {
  error: Error & { digest?: string; requestId?: string | null };
  reset: () => void;
}) {
  return (
    <div className="mx-auto flex min-h-[60vh] max-w-3xl flex-col items-center justify-center px-4 py-20 text-center sm:px-6">
      <div className="studio-card w-full rounded-3xl p-8 sm:p-12">
        <div className="mx-auto mb-5 flex h-12 w-12 items-center justify-center rounded-2xl border border-destructive/30 bg-destructive/10 text-destructive">
          <AlertTriangle className="h-6 w-6" />
        </div>
        <p className="font-mono text-xs tracking-[0.16em] text-muted-foreground uppercase">
          SERVICE INTERRUPTED
        </p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
          页面内容暂时无法加载
        </h1>
        <p className="mx-auto mt-3 max-w-lg text-sm leading-relaxed text-muted-foreground">
          上游数据服务出现短暂异常。你的浏览状态未丢失，请稍候点击重试或返回首页。
        </p>
        {error.digest ? (
          <p className="mt-4 font-mono text-xs text-muted-foreground/80">
            参考编号：{error.digest}
          </p>
        ) : null}
        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => reset()}
            className="inline-flex min-h-11 items-center gap-2 rounded-full bg-primary px-6 py-2.5 text-sm font-semibold text-primary-foreground transition-all hover:brightness-105"
          >
            <RefreshCw className="h-4 w-4" />
            <span>重新加载</span>
          </button>
          <Link
            href="/"
            className="inline-flex min-h-11 items-center rounded-full border border-[var(--border-strong)] bg-card px-6 py-2.5 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            返回首页
          </Link>
        </div>
      </div>
    </div>
  );
}
