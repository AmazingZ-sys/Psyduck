import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import type { PublicProfile, PublicSettings } from "@/lib/server/public-api";
import {
  FALLBACK_BRAND,
  mergePublicLinks,
  resolveNavigation,
  resolveSiteName,
} from "../lib/format";

export function PublicFooter({
  settings,
  profile,
}: {
  settings: PublicSettings | null;
  profile: PublicProfile | null;
}) {
  const siteName = resolveSiteName(settings, profile);
  const description = settings?.siteDescription?.trim() || FALLBACK_BRAND.siteDescription;
  const navigation = resolveNavigation(settings);
  const links = mergePublicLinks(profile, settings);
  const year = new Date().getUTCFullYear();

  return (
    <footer className="no-print mt-24 border-t border-[var(--border-subtle)] bg-[var(--surface-elevated)]">
      <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8 lg:py-16">
        <div className="grid gap-12 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-5">
            <Link
              href="/"
              className="inline-flex items-center gap-2.5 text-base font-semibold tracking-tight text-foreground"
            >
              <span
                aria-hidden="true"
                className="flex h-7 w-7 items-center justify-center rounded-lg border border-border bg-card font-mono text-[11px] font-medium text-primary"
              >
                {siteName.slice(0, 2).toUpperCase()}
              </span>
              <span>{siteName}</span>
            </Link>
            <p className="max-w-md text-sm leading-relaxed text-muted-foreground">{description}</p>
            {profile?.locationLabel ? (
              <p className="font-mono text-xs text-muted-foreground/85">{profile.locationLabel}</p>
            ) : null}
          </div>

          <div className="grid grid-cols-2 gap-8 sm:grid-cols-3 lg:col-span-7">
            <div className="space-y-3">
              <p className="font-mono text-[11px] tracking-[0.16em] text-muted-foreground uppercase">
                站内导航
              </p>
              <ul className="space-y-2.5 text-sm">
                {navigation.map((item) => (
                  <li key={item.path}>
                    <Link
                      href={item.path}
                      className="text-muted-foreground transition-colors hover:text-foreground"
                    >
                      {item.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>

            <div className="space-y-3">
              <p className="font-mono text-[11px] tracking-[0.16em] text-muted-foreground uppercase">
                社交与渠道
              </p>
              <ul className="space-y-2.5 text-sm">
                {profile?.publicEmail ? (
                  <li>
                    <a
                      href={`mailto:${profile.publicEmail}`}
                      className="inline-flex items-center gap-1 text-muted-foreground transition-colors hover:text-foreground"
                    >
                      <span>Email</span>
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </a>
                  </li>
                ) : null}
                {links.length > 0 ? (
                  links.map((link) => (
                    <li key={link.url}>
                      <a
                        href={link.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-muted-foreground transition-colors hover:text-foreground"
                      >
                        <span>{link.label}</span>
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </a>
                    </li>
                  ))
                ) : !profile?.publicEmail ? (
                  <li className="text-muted-foreground/70">暂未配置公开外链</li>
                ) : null}
              </ul>
            </div>

            <div className="col-span-2 space-y-3 sm:col-span-1">
              <p className="font-mono text-[11px] tracking-[0.16em] text-muted-foreground uppercase">
                工程平台
              </p>
              <ul className="space-y-2.5 text-sm">
                <li>
                  <Link
                    href="/resume"
                    className="text-muted-foreground transition-colors hover:text-foreground"
                  >
                    在线简历
                  </Link>
                </li>
                <li>
                  <Link
                    href="/contact"
                    className="text-muted-foreground transition-colors hover:text-foreground"
                  >
                    联系表单
                  </Link>
                </li>
                <li>
                  <Link
                    href="/sitemap.xml"
                    className="text-muted-foreground transition-colors hover:text-foreground"
                  >
                    站点地图
                  </Link>
                </li>
              </ul>
            </div>
          </div>
        </div>

        <div className="mt-12 flex flex-col gap-3 border-t border-[var(--border-subtle)] pt-6 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
          <p>
            © {year} {siteName}. Crafted with precision.
          </p>
          <p className="font-mono text-[11px] text-muted-foreground/80">
            Next.js App Router · Hono API · PostgreSQL
          </p>
        </div>
      </div>
    </footer>
  );
}
