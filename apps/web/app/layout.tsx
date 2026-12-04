import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "@fontsource-variable/instrument-sans/wght.css";
import "@fontsource/ibm-plex-mono/latin-400.css";
import "@fontsource/ibm-plex-mono/latin-500.css";
import { createPageMetadata } from "@psyduck/seo";

import "./globals.css";

const THEME_INIT_SCRIPT = `(function(){try{var d=document.documentElement;d.dataset.js="true";var s=localStorage.getItem("psyduck-theme");if(s==="light"||s==="dark"){d.dataset.theme=s;}else{d.dataset.theme="dark";}}catch(e){}})();`;

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#10141b" },
    { media: "(prefers-color-scheme: light)", color: "#f3f5f2" },
  ],
};

export const metadata: Metadata = createPageMetadata({
  title: "林志 · 全栈开发工程师（Web / Node.js / AI 应用方向）",
  description:
    "林志的个人作品集、系统架构案例与在线简历：7 年全栈与多端研发经验，涵盖千万级用户 AI 简历平台、多端统一架构、Electron 桌面端与密码学微服务实践。",
  indexable: false,
});

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="zh-CN" data-theme="dark" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-screen antialiased selection:bg-primary/25 selection:text-foreground">
        {children}
      </body>
    </html>
  );
}
