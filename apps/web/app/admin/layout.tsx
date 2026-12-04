import type { Metadata } from "next";
import type { ReactNode } from "react";
import { createPageMetadata } from "@psyduck/seo";

export const dynamic = "force-dynamic";

export const metadata: Metadata = createPageMetadata({
  title: "后台管理 · Personal Brand Platform",
  description: "内容管理系统与运营控制台。",
  indexable: false,
  follow: false,
});

export default function AdminRootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <div data-admin-surface="true" className="min-h-screen bg-background text-foreground">
      {children}
    </div>
  );
}
