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
  title: "Personal Brand Platform",
  description: "全栈软件工程与产品设计个人品牌作品集、技术博客与在线简历。",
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
