"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link, { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";
import { ArrowUpRight, Menu, Moon, Sun, X } from "lucide-react";
import type { NavItem } from "../lib/format";

function NavPendingBar() {
  const { pending } = useLinkStatus();
  if (!pending) return null;
  return (
    <span
      role="progressbar"
      aria-label="正在加载页面"
      className="pointer-events-none fixed inset-x-0 top-0 z-[60] h-[2px] animate-pulse bg-primary"
    />
  );
}

const THEME_EVENT = "psyduck-theme-change";

function subscribeTheme(callback: () => void) {
  window.addEventListener(THEME_EVENT, callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(THEME_EVENT, callback);
    window.removeEventListener("storage", callback);
  };
}

function getClientTheme(): "dark" | "light" {
  if (typeof document === "undefined") return "dark";
  return document.documentElement.dataset.theme === "light" ? "light" : "dark";
}

function getServerTheme(): "dark" | "light" {
  return "dark";
}

interface PublicHeaderProps {
  siteName: string;
  navigation: NavItem[];
}

function isActivePath(pathname: string, target: string): boolean {
  if (target === "/") return pathname === "/";
  return pathname === target || pathname.startsWith(`${target}/`);
}

export function PublicHeader({ siteName, navigation }: PublicHeaderProps) {
  const pathname = usePathname() || "/";
  const [menuOpen, setMenuOpen] = useState(false);
  const theme = useSyncExternalStore(subscribeTheme, getClientTheme, getServerTheme);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const closeRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!menuOpen) return;
    closeRef.current?.focus();
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMenuOpen(false);
        triggerRef.current?.focus();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [menuOpen]);

  function toggleTheme() {
    const next: "dark" | "light" = theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem("psyduck-theme", next);
    } catch {
      // Ignore storage quota / privacy mode errors.
    }
    window.dispatchEvent(new Event(THEME_EVENT));
  }

  return (
    <>
      <header className="glass-nav no-print sticky top-0 z-50 w-full">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <Link
            href="/"
            className="group inline-flex min-h-11 items-center gap-2.5 text-sm font-semibold tracking-tight text-foreground transition-opacity hover:opacity-90"
          >
            <span
              aria-hidden="true"
              className="flex h-7 w-7 items-center justify-center rounded-lg border border-border/80 bg-card font-mono text-[11px] font-medium text-primary shadow-xs transition-transform duration-200 group-hover:scale-105"
            >
              {siteName.slice(0, 2).toUpperCase()}
            </span>
            <span className="max-w-[11rem] truncate sm:max-w-[16rem]">{siteName}</span>
          </Link>

          <nav
            aria-label="主导航"
            className="hidden items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-1 md:flex"
          >
            {navigation.map((item) => {
              const active = isActivePath(pathname, item.path);
              return (
                <Link
                  key={item.path}
                  href={item.path}
                  aria-current={active ? "page" : undefined}
                  className={
                    active
                      ? "rounded-full bg-foreground px-3.5 py-1.5 text-xs font-medium text-background transition-all duration-200"
                      : "rounded-full px-3.5 py-1.5 text-xs font-medium text-muted-foreground transition-colors duration-150 hover:text-foreground"
                  }
                >
                  {item.label}
                  <NavPendingBar />
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === "dark" ? "切换到浅色主题" : "切换到深色主题"}
              title={theme === "dark" ? "切换到浅色主题" : "切换到深色主题"}
              className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-muted-foreground transition-colors duration-150 hover:border-[var(--border-strong)] hover:text-foreground"
            >
              {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            <Link
              href="/contact"
              className="hidden min-h-10 shrink-0 whitespace-nowrap items-center gap-1.5 rounded-full bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground transition-all duration-200 hover:brightness-105 lg:inline-flex"
            >
              <span>发起交流</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>

            <button
              ref={triggerRef}
              type="button"
              onClick={() => setMenuOpen(true)}
              aria-label="打开导航菜单"
              aria-expanded={menuOpen}
              aria-controls="mobile-navigation-drawer"
              className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-foreground md:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
          </div>
        </div>
      </header>

      {menuOpen ? (
        <div
          id="mobile-navigation-drawer"
          role="dialog"
          aria-modal="true"
          aria-label="移动端导航"
          className="no-print fixed inset-0 z-50 flex flex-col bg-background/95 backdrop-blur-xl md:hidden"
        >
          <div className="flex h-16 items-center justify-between border-b border-[var(--border-subtle)] px-4">
            <span className="text-sm font-semibold tracking-tight text-foreground">{siteName}</span>
            <button
              ref={closeRef}
              type="button"
              onClick={() => {
                setMenuOpen(false);
                triggerRef.current?.focus();
              }}
              aria-label="关闭导航菜单"
              className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-[var(--border-subtle)] text-foreground"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <nav aria-label="移动端主导航" className="flex flex-1 flex-col gap-2 px-5 py-8">
            {navigation.map((item) => {
              const active = isActivePath(pathname, item.path);
              return (
                <Link
                  key={item.path}
                  href={item.path}
                  onClick={() => setMenuOpen(false)}
                  aria-current={active ? "page" : undefined}
                  className={
                    active
                      ? "flex min-h-12 items-center justify-between rounded-2xl bg-card px-4 py-3 text-lg font-semibold text-primary ring-1 ring-[var(--border-strong)]"
                      : "flex min-h-12 items-center justify-between rounded-2xl px-4 py-3 text-lg font-medium text-foreground/90 hover:bg-card/60"
                  }
                >
                  <span>{item.label}</span>
                  <ArrowUpRight className="h-4 w-4 text-muted-foreground" />
                </Link>
              );
            })}
          </nav>

          <div className="border-t border-[var(--border-subtle)] px-5 py-5">
            <button
              type="button"
              onClick={toggleTheme}
              className="flex min-h-11 w-full items-center justify-center gap-2 rounded-full border border-[var(--border-strong)] bg-card px-4 py-2.5 text-sm font-medium text-foreground"
            >
              {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              <span>{theme === "dark" ? "切换至浅色阅读模式" : "切换至深色工作室模式"}</span>
            </button>
          </div>
        </div>
      ) : null}
    </>
  );
}
