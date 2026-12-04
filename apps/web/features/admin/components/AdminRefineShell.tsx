"use client";

import { Refine, type ResourceProps } from "@refinedev/core";
import routerProvider from "@refinedev/nextjs-router/app";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Briefcase,
  ExternalLink,
  FileText,
  FolderKanban,
  Globe,
  Image as ImageIcon,
  LayoutDashboard,
  LogOut,
  Mail,
  Menu,
  ScrollText,
  Settings,
  ShieldCheck,
  Sparkles,
  Tags,
  UserCircle,
  X,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { type ComponentType, type ReactNode, useEffect, useMemo, useState } from "react";
import { Badge } from "@psyduck/ui/components/badge";
import { Button } from "@psyduck/ui/components/button";
import type { ServerAdminSession } from "@/lib/server/admin-session";
import { onAdminUnauthorized } from "../lib/admin-api";
import { createAdminAuthProvider } from "../refine/auth-provider";
import { adminDataProvider } from "../refine/data-provider";
import { AdminContextProvider } from "./AdminSessionContext";

type NavItem = {
  href: string;
  label: string;
  icon: ComponentType<{ className?: string }>;
  ownerOnly?: boolean;
};

type NavGroup = {
  title: string;
  items: NavItem[];
};

const NAV_GROUPS: NavGroup[] = [
  {
    title: "工作台",
    items: [
      { href: "/admin", label: "数据总览", icon: LayoutDashboard },
      { href: "/admin/profile", label: "个人资料", icon: UserCircle },
    ],
  },
  {
    title: "内容管理",
    items: [
      { href: "/admin/experiences", label: "工作经历", icon: Briefcase },
      { href: "/admin/projects", label: "项目管理", icon: FolderKanban },
      { href: "/admin/skills", label: "技能管理", icon: Sparkles },
      { href: "/admin/posts", label: "博客管理", icon: FileText },
      { href: "/admin/taxonomies", label: "分类与标签", icon: Tags },
    ],
  },
  {
    title: "资源与搜索",
    items: [
      { href: "/admin/media", label: "媒体资源库", icon: ImageIcon },
      { href: "/admin/seo", label: "SEO / GEO", icon: Globe },
    ],
  },
  {
    title: "运营与安全",
    items: [
      { href: "/admin/contact-messages", label: "联系消息", icon: Mail, ownerOnly: true },
      { href: "/admin/settings", label: "网站配置", icon: Settings, ownerOnly: true },
      { href: "/admin/administrators", label: "管理员账号", icon: ShieldCheck, ownerOnly: true },
      { href: "/admin/audit-logs", label: "操作日志", icon: ScrollText, ownerOnly: true },
    ],
  },
];

const REFINE_RESOURCES: ResourceProps[] = [
  { name: "dashboard", list: "/admin" },
  { name: "profile", list: "/admin/profile" },
  { name: "experiences", list: "/admin/experiences" },
  { name: "projects", list: "/admin/projects" },
  { name: "skills", list: "/admin/skills" },
  { name: "posts", list: "/admin/posts" },
  { name: "categories", list: "/admin/taxonomies" },
  { name: "tags", list: "/admin/taxonomies" },
  { name: "media", list: "/admin/media" },
  { name: "contact-messages", list: "/admin/contact-messages" },
  { name: "settings", list: "/admin/settings" },
  { name: "administrators", list: "/admin/administrators" },
  { name: "audit-logs", list: "/admin/audit-logs" },
];

export function AdminRefineShell({
  session,
  children,
}: {
  session: ServerAdminSession;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            retry: false,
            refetchOnWindowFocus: false,
            staleTime: 10_000,
          },
        },
      }),
  );

  const authProvider = useMemo(() => createAdminAuthProvider(queryClient), [queryClient]);
  const isOwner = session.user.role === "owner";

  // Automatically clear query cache and redirect when any API returns 401
  useEffect(() => {
    return onAdminUnauthorized(() => {
      queryClient.clear();
      router.replace("/admin/login?reason=expired");
    });
  }, [queryClient, router]);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMobileMenuOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileMenuOpen]);

  async function handleSignOut() {
    setSigningOut(true);
    try {
      await authProvider.logout({});
      router.replace("/admin/login");
      router.refresh();
    } finally {
      setSigningOut(false);
    }
  }

  function isActiveLink(href: string): boolean {
    if (href === "/admin") return pathname === "/admin";
    if (href === "/admin/taxonomies") {
      return (
        pathname.startsWith("/admin/taxonomies") ||
        pathname.startsWith("/admin/categories") ||
        pathname.startsWith("/admin/tags")
      );
    }
    return pathname === href || pathname.startsWith(`${href}/`);
  }

  const sidebarContent = (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between border-b border-border px-4 py-4">
        <Link
          href="/admin"
          className="flex items-center gap-2.5 text-sm font-semibold tracking-tight text-foreground"
          onClick={() => setMobileMenuOpen(false)}
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-md bg-primary text-xs font-bold text-primary-foreground">
            PB
          </span>
          <div className="min-w-0">
            <p className="truncate leading-tight">品牌内容后台</p>
            <p className="text-[11px] font-normal text-muted-foreground">Refine CMS</p>
          </div>
        </Link>
        <Button
          variant="ghost"
          size="icon"
          className="lg:hidden"
          aria-label="关闭侧边栏"
          onClick={() => setMobileMenuOpen(false)}
        >
          <X className="h-4 w-4" />
        </Button>
      </div>

      <nav aria-label="后台主导航" className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
        {NAV_GROUPS.map((group) => {
          const visibleItems = group.items.filter((item) => !item.ownerOnly || isOwner);
          if (visibleItems.length === 0) return null;
          return (
            <div key={group.title}>
              <p className="mb-1.5 px-2.5 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                {group.title}
              </p>
              <ul className="space-y-1">
                {visibleItems.map((item) => {
                  const Icon = item.icon;
                  const active = isActiveLink(item.href);
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        onClick={() => setMobileMenuOpen(false)}
                        aria-current={active ? "page" : undefined}
                        className={`flex min-h-10 items-center gap-2.5 rounded-md px-2.5 text-sm font-medium transition-colors ${
                          active
                            ? "bg-primary/15 text-primary"
                            : "text-muted-foreground hover:bg-muted hover:text-foreground"
                        }`}
                      >
                        <Icon className="h-4 w-4 shrink-0" />
                        <span className="truncate">{item.label}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </nav>

      <div className="border-t border-border p-3">
        <div className="mb-3 rounded-md border border-border/80 bg-background/70 px-3 py-2.5">
          <div className="flex items-center justify-between gap-2">
            <p className="truncate text-xs font-semibold text-foreground">{session.user.name}</p>
            <Badge variant={isOwner ? "default" : "secondary"}>
              {isOwner ? "所有者" : "编辑者"}
            </Badge>
          </div>
          <p className="mt-0.5 truncate text-[11px] text-muted-foreground">{session.user.email}</p>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-9 flex-1 items-center justify-center gap-1.5 rounded-md border border-border px-2.5 text-xs font-medium text-muted-foreground hover:bg-accent hover:text-foreground"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            <span>访问前台</span>
          </Link>
          <Button
            variant="outline"
            size="sm"
            onClick={handleSignOut}
            disabled={signingOut}
            className="flex-1"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>{signingOut ? "退出中…" : "退出登录"}</span>
          </Button>
        </div>
      </div>
    </div>
  );

  // Full-bleed preview route renders outside the sidebar chrome
  const isPreviewRoute = pathname.startsWith("/admin/preview");

  return (
    <QueryClientProvider client={queryClient}>
      <Refine
        dataProvider={adminDataProvider}
        authProvider={authProvider}
        routerProvider={routerProvider}
        resources={REFINE_RESOURCES}
        options={{
          syncWithLocation: true,
          disableTelemetry: true,
          reactQuery: { clientConfig: queryClient },
        }}
      >
        <AdminContextProvider session={session}>
          {isPreviewRoute ? (
            <div className="min-h-screen bg-background text-foreground">{children}</div>
          ) : (
            <div className="flex min-h-screen bg-background text-foreground">
              {/* Desktop sidebar */}
              <aside className="hidden w-64 shrink-0 border-r border-border bg-card lg:sticky lg:top-0 lg:block lg:h-screen">
                {sidebarContent}
              </aside>

              {/* Mobile drawer */}
              {mobileMenuOpen ? (
                <div
                  className="fixed inset-0 z-50 flex bg-black/70 lg:hidden"
                  onMouseDown={(event) => {
                    if (event.target === event.currentTarget) {
                      setMobileMenuOpen(false);
                    }
                  }}
                >
                  <aside className="h-full w-72 max-w-[85vw] border-r border-border bg-card shadow-2xl">
                    {sidebarContent}
                  </aside>
                </div>
              ) : null}

              {/* Main workspace */}
              <div className="flex min-w-0 flex-1 flex-col">
                <header className="sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-border bg-card/90 px-4 py-3 backdrop-blur-sm lg:hidden">
                  <div className="flex items-center gap-2.5">
                    <Button
                      variant="outline"
                      size="icon"
                      aria-label="打开导航菜单"
                      onClick={() => setMobileMenuOpen(true)}
                    >
                      <Menu className="h-4 w-4" />
                    </Button>
                    <span className="text-sm font-semibold">品牌内容后台</span>
                  </div>
                  <Badge variant={isOwner ? "default" : "secondary"}>
                    {isOwner ? "Owner" : "Editor"}
                  </Badge>
                </header>

                <main
                  id="admin-main"
                  className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8"
                >
                  {children}
                </main>
              </div>
            </div>
          )}
        </AdminContextProvider>
      </Refine>
    </QueryClientProvider>
  );
}
