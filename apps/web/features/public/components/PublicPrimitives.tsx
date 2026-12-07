import type { ReactNode } from "react";
import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Clock,
  Layers,
} from "lucide-react";
import type {
  PaginationMeta,
  PublicPostListItem,
  PublicProjectListItem,
} from "@/lib/server/public-api";
import { formatIsoDate } from "../lib/format";
import { SpotlightCard } from "./MotionPrimitives";

export function SectionHeader({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow: string;
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
      <div className="max-w-2xl space-y-3">
        <p className="font-mono text-xs font-medium tracking-[0.18em] text-primary uppercase">
          {eyebrow}
        </p>
        <h2 className="display-section text-foreground">{title}</h2>
        {description ? (
          <p className="text-base leading-relaxed text-muted-foreground">{description}</p>
        ) : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}

export function BreadcrumbNav({ items }: { items: Array<{ name: string; href?: string }> }) {
  return (
    <nav
      aria-label="面包屑导航"
      className="mb-8 flex flex-wrap items-center gap-2 text-xs text-muted-foreground"
    >
      {items.map((item, idx) => {
        const isLast = idx === items.length - 1;
        return (
          <span key={`${item.name}-${idx}`} className="inline-flex items-center gap-2">
            {idx > 0 ? (
              <span aria-hidden="true" className="text-border">
                /
              </span>
            ) : null}
            {item.href && !isLast ? (
              <Link href={item.href} className="transition-colors hover:text-foreground">
                {item.name}
              </Link>
            ) : (
              <span
                aria-current={isLast ? "page" : undefined}
                className="font-medium text-foreground"
              >
                {item.name}
              </span>
            )}
          </span>
        );
      })}
    </nav>
  );
}

export function EmptyStateCard({
  eyebrow = "EMPTY STATE",
  title,
  description,
  action,
}: {
  eyebrow?: string;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="studio-card flex flex-col items-center justify-center rounded-3xl px-6 py-16 text-center">
      <div
        aria-hidden="true"
        className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-primary"
      >
        <Layers className="h-5 w-5" />
      </div>
      <p className="font-mono text-[11px] tracking-[0.18em] text-muted-foreground uppercase">
        {eyebrow}
      </p>
      <h3 className="mt-2 text-xl font-semibold tracking-tight text-foreground">{title}</h3>
      <p className="mt-2 max-w-md text-sm leading-relaxed text-muted-foreground">{description}</p>
      {action ? <div className="mt-6 flex flex-wrap justify-center gap-3">{action}</div> : null}
    </div>
  );
}

export function PaginationNav({
  pagination,
  buildHref,
}: {
  pagination: PaginationMeta;
  buildHref: (page: number) => string;
}) {
  const totalPages = Math.max(1, Math.ceil(pagination.total / pagination.pageSize));
  if (totalPages <= 1) return null;

  const current = Math.min(Math.max(1, pagination.page), totalPages);
  const pages: number[] = [];
  const start = Math.max(1, current - 2);
  const end = Math.min(totalPages, current + 2);
  for (let p = start; p <= end; p++) {
    pages.push(p);
  }

  return (
    <nav
      aria-label="分页导航"
      className="mt-14 flex flex-wrap items-center justify-between gap-4 border-t border-[var(--border-subtle)] pt-8"
    >
      <p className="font-mono text-xs text-muted-foreground">
        第 {current} / {totalPages} 页 · 共 {pagination.total} 项
      </p>

      <div className="flex items-center gap-1.5">
        {current > 1 ? (
          <Link
            href={buildHref(current - 1)}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-card px-4 text-xs font-medium text-foreground transition-colors hover:border-[var(--border-strong)]"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
            <span>上一页</span>
          </Link>
        ) : (
          <span
            aria-disabled="true"
            className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-[var(--border-subtle)] px-4 text-xs font-medium text-muted-foreground/45"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
            <span>上一页</span>
          </span>
        )}

        {pages.map((page) =>
          page === current ? (
            <span
              key={page}
              aria-current="page"
              className="inline-flex h-10 min-w-10 items-center justify-center rounded-full bg-foreground px-3 font-mono text-xs font-semibold text-background"
            >
              {page}
            </span>
          ) : (
            <Link
              key={page}
              href={buildHref(page)}
              className="inline-flex h-10 min-w-10 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-card px-3 font-mono text-xs text-muted-foreground transition-colors hover:border-[var(--border-strong)] hover:text-foreground"
            >
              {page}
            </Link>
          ),
        )}

        {current < totalPages ? (
          <Link
            href={buildHref(current + 1)}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-card px-4 text-xs font-medium text-foreground transition-colors hover:border-[var(--border-strong)]"
          >
            <span>下一页</span>
            <ChevronRight className="h-3.5 w-3.5" />
          </Link>
        ) : (
          <span
            aria-disabled="true"
            className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-[var(--border-subtle)] px-4 text-xs font-medium text-muted-foreground/45"
          >
            <span>下一页</span>
            <ChevronRight className="h-3.5 w-3.5" />
          </span>
        )}
      </div>
    </nav>
  );
}

interface BlueprintSpec {
  code: string;
  tag: string;
  nodes: [string, string, string];
  metrics: [string, string];
  accent: string;
}

const PROJECT_BLUEPRINTS: Record<string, BlueprintSpec> = {
  "wondercv-ai-platform": {
    code: "ARCH · AI AGENT & SSR",
    tag: "SINGLE SOURCE OF TRUTH",
    nodes: ["ReadableStream SSE", "ReAct Tool Queue", "Rollup + Puppeteer 21"],
    metrics: ["10M+ Users", "PDF +30%"],
    accent: "#53e7c3",
  },
  "b4fomo-desktop-nft": {
    code: "ARCH · DESKTOP FULLSTACK",
    tag: "ELECTRON + SQLITE3 MVC",
    nodes: ["BrowserView + CRX3", "IPC Gateway → DAO", "Seaport Patch Engine"],
    metrics: ["4 Tables Cascade", "PRAGMA Auto-Migrate"],
    accent: "#60a5fa",
  },
  "ordz-bitboy-web3": {
    code: "ARCH · CRYPTO & HARDWARE",
    tag: "ECDSA / TAPROOT + KOTLIN",
    nodes: ["6 BTC Wallets", "Express Verify Service", "BitBoy NFC / sysfs"],
    metrics: ["2,000 Units Shipped", "18 Admin Domains"],
    accent: "#fbbf24",
  },
  "wechat-im-copilot": {
    code: "ARCH · DUAL SIDECAR",
    tag: "ELECTRON 34 + PYTHON",
    nodes: ["Electron DPI Dock", "Flask + Gevent WS", "PyInstaller Single-Bin"],
    metrics: ["MD5 Dedupe", "Auto Tree Reap"],
    accent: "#34d399",
  },
  "wondercv-mobile-app": {
    code: "ARCH · CROSS-PLATFORM",
    tag: "UNIAPP 3 + HARMONY NEXT",
    nodes: ["Vue 3.5 + TS Core", "Native Stream + UTS", "iOS / Android / HMOS"],
    metrics: ["Build <10 min", "Maint -60%"],
    accent: "#53e7c3",
  },
  "ordz-rush-game": {
    code: "ARCH · PIXEL GAME ENGINE",
    tag: "PHASER 3.70 + GAMEPAD",
    nodes: ["22 ASCII Matrices", "Arcade Physics Loop", "RN WebView Bridge"],
    metrics: ["22 Levels", "96%+ Commits"],
    accent: "#f472b6",
  },
  "b4fomo-web-analytics": {
    code: "ARCH · REALTIME ANALYTICS",
    tag: "FIRESTORE + WEB WORKER",
    nodes: ["Firestore Snapshot", "Off-Thread Worker", "Highcharts + MV3"],
    metrics: ["10M–60D Buckets", "Zero Main-Thread Jank"],
    accent: "#60a5fa",
  },
  "wondercv-hr-im-workspace": {
    code: "ARCH · B2B HR & SSO",
    tag: "NIM IM + MULTI-HOST SSO",
    nodes: ["HR Live Workspace", "NetEase NIM SDK", "RN / UniApp / Web SSO"],
    metrics: ["B/C Dual IM", "Unified Auth"],
    accent: "#a78bfa",
  },
  "bitboy-auto-android-bridge": {
    code: "ARCH · HYBRID BRIDGE",
    tag: "AUTO.JS + CUSTOM JSBRIDGE",
    nodes: ["Vue 2 Control UI", "jsbridge:// Protocol", "Android Accessibility"],
    metrics: ["100% Solo Build", "Two-Way Async RPC"],
    accent: "#34d399",
  },
  "hefu-smart-construction": {
    code: "ARCH · IOT DASHBOARD",
    tag: "ECHARTS + AMAP TELEMETRY",
    nodes: ["IoT Sensor Feed", "AMap Geo Spatial", "Multi-Screen Alerting"],
    metrics: ["Real-Time Alerts", "Big-Screen + H5"],
    accent: "#38bdf8",
  },
};

export function ProjectCoverArt({
  project,
  priority = false,
  aspectClass = "aspect-[16/10]",
}: {
  project: Pick<PublicProjectListItem, "slug" | "title" | "role" | "stack" | "cover" | "period">;
  priority?: boolean;
  aspectClass?: string;
}) {
  if (project.cover) {
    return (
      <div className={`relative overflow-hidden bg-[var(--surface-elevated)] ${aspectClass}`}>
        <img
          src={project.cover.url}
          alt={project.cover.altText || `${project.title} 项目展示图`}
          width={project.cover.width ?? 1280}
          height={project.cover.height ?? 800}
          loading={priority ? "eager" : "lazy"}
          decoding="async"
          className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
        />
      </div>
    );
  }

  const bp = PROJECT_BLUEPRINTS[project.slug] ?? {
    code: "ARCH · SYSTEM BLUEPRINT",
    tag: "PRODUCTION ARCHITECTURE",
    nodes: [
      project.stack[0] || "Frontend",
      project.stack[1] || "Core Service",
      project.stack[2] || "Delivery Pipeline",
    ],
    metrics: [project.period || "Production", `${project.stack.length || 3}+ Tech Stack`],
    accent: "#53e7c3",
  };

  // Bespoke architectural schematic diagram (avoids repeating card title/role/tags shown below)
  return (
    <div
      aria-hidden="true"
      className={`relative flex flex-col justify-between overflow-hidden bg-[#0c1118] p-5 text-white ${aspectClass}`}
    >
      <div
        className="pointer-events-none absolute inset-0 opacity-85"
        style={{
          backgroundImage: `radial-gradient(circle at 18% 18%, ${bp.accent}24, transparent 52%), radial-gradient(circle at 86% 84%, rgba(96, 152, 255, 0.16), transparent 54%)`,
        }}
      />
      <div
        className="pointer-events-none absolute inset-0 opacity-35"
        style={{
          backgroundImage:
            "linear-gradient(to right, rgba(255,255,255,0.06) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.06) 1px, transparent 1px)",
          backgroundSize: "32px 32px",
        }}
      />

      {/* Top schematic bar */}
      <div className="relative z-10 flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-2 font-mono text-[10px] tracking-[0.14em] text-white/75 uppercase">
          <span
            className="h-2 w-2 rounded-full"
            style={{ backgroundColor: bp.accent, boxShadow: `0 0 10px ${bp.accent}` }}
          />
          <span>{bp.code}</span>
        </span>
        <span className="rounded-full border border-white/12 bg-white/[0.05] px-2.5 py-0.5 font-mono text-[10px] text-white/65">
          {bp.tag}
        </span>
      </div>

      {/* Central vector architecture flow diagram */}
      <div className="relative z-10 my-auto py-3">
        <svg
          viewBox="0 0 420 118"
          className="h-auto w-full transition-transform duration-500 ease-out group-hover:scale-[1.015]"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          {/* Connecting rails */}
          <line
            x1="124"
            y1="59"
            x2="152"
            y2="59"
            stroke={bp.accent}
            strokeOpacity="0.65"
            strokeWidth="1.5"
            strokeDasharray="4 3"
          />
          <polygon points="152,55 159,59 152,63" fill={bp.accent} fillOpacity="0.85" />
          <line
            x1="268"
            y1="59"
            x2="296"
            y2="59"
            stroke={bp.accent}
            strokeOpacity="0.65"
            strokeWidth="1.5"
            strokeDasharray="4 3"
          />
          <polygon points="296,55 303,59 296,63" fill={bp.accent} fillOpacity="0.85" />

          {/* Node 1 */}
          <rect
            x="4"
            y="24"
            width="120"
            height="70"
            rx="12"
            fill="rgba(255,255,255,0.045)"
            stroke="rgba(255,255,255,0.14)"
          />
          <text
            x="16"
            y="45"
            fill={bp.accent}
            fontSize="9"
            fontFamily="monospace"
            letterSpacing="1"
          >
            01 · INPUT
          </text>
          <text
            x="16"
            y="67"
            fill="#f1f5f9"
            fontSize="10.5"
            fontWeight="600"
            fontFamily="ui-monospace, monospace"
          >
            {bp.nodes[0].slice(0, 16)}
          </text>
          <rect x="16" y="77" width="54" height="4" rx="2" fill={bp.accent} fillOpacity="0.45" />

          {/* Node 2 (highlighted core) */}
          <rect
            x="159"
            y="18"
            width="109"
            height="82"
            rx="14"
            fill={`${bp.accent}18`}
            stroke={bp.accent}
            strokeOpacity="0.65"
          />
          <text
            x="171"
            y="40"
            fill={bp.accent}
            fontSize="9"
            fontFamily="monospace"
            letterSpacing="1"
          >
            02 · CORE
          </text>
          <text
            x="171"
            y="64"
            fill="#ffffff"
            fontSize="10.5"
            fontWeight="600"
            fontFamily="ui-monospace, monospace"
          >
            {bp.nodes[1].slice(0, 15)}
          </text>
          <rect x="171" y="77" width="76" height="4" rx="2" fill={bp.accent} fillOpacity="0.8" />

          {/* Node 3 */}
          <rect
            x="303"
            y="24"
            width="113"
            height="70"
            rx="12"
            fill="rgba(255,255,255,0.045)"
            stroke="rgba(255,255,255,0.14)"
          />
          <text x="315" y="45" fill="#94a3b8" fontSize="9" fontFamily="monospace" letterSpacing="1">
            03 · OUTPUT
          </text>
          <text
            x="315"
            y="67"
            fill="#f1f5f9"
            fontSize="10.5"
            fontWeight="600"
            fontFamily="ui-monospace, monospace"
          >
            {bp.nodes[2].slice(0, 15)}
          </text>
          <rect x="315" y="77" width="60" height="4" rx="2" fill="rgba(255,255,255,0.28)" />
        </svg>
      </div>

      {/* Bottom telemetry bar */}
      <div className="relative z-10 flex items-center justify-between gap-2 border-t border-white/10 pt-2.5 font-mono text-[10px]">
        <span style={{ color: bp.accent }}>{bp.metrics[0]}</span>
        <span className="text-white/60">{bp.metrics[1]}</span>
      </div>
    </div>
  );
}

export function ProjectShowcaseCard({
  project,
  featuredLayout = false,
  priority = false,
}: {
  project: PublicProjectListItem;
  featuredLayout?: boolean;
  priority?: boolean;
}) {
  return (
    <SpotlightCard
      className={
        featuredLayout
          ? "group rounded-3xl transition-transform duration-300 hover:-translate-y-0.5"
          : "group flex h-full flex-col rounded-3xl transition-transform duration-300 hover:-translate-y-0.5"
      }
    >
      <Link
        href={`/projects/${project.slug}`}
        className={
          featuredLayout
            ? "relative z-10 grid h-full gap-0 lg:grid-cols-12"
            : "relative z-10 flex h-full flex-col"
        }
      >
        <div
          className={
            featuredLayout
              ? "overflow-hidden rounded-t-3xl lg:col-span-7 lg:rounded-l-3xl lg:rounded-tr-none"
              : "overflow-hidden rounded-t-3xl border-b border-[var(--border-subtle)]"
          }
        >
          <ProjectCoverArt
            project={project}
            priority={priority}
            aspectClass={
              featuredLayout ? "aspect-[16/10] lg:h-full lg:min-h-[22rem]" : "aspect-[16/10]"
            }
          />
        </div>

        <div
          className={
            featuredLayout
              ? "flex flex-col justify-between gap-6 p-6 sm:p-8 lg:col-span-5 lg:p-10"
              : "flex flex-1 flex-col justify-between gap-5 p-6"
          }
        >
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              {project.featured ? (
                <span className="rounded-full bg-primary/15 px-2.5 py-0.5 font-mono text-[11px] font-medium text-primary">
                  精选案例
                </span>
              ) : null}
              {project.categories.slice(0, 2).map((cat) => (
                <span
                  key={cat.slug}
                  className="rounded-full border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-2.5 py-0.5 text-[11px] text-muted-foreground"
                >
                  {cat.label}
                </span>
              ))}
              {project.period ? (
                <span className="ml-auto font-mono text-[11px] text-muted-foreground">
                  {project.period}
                </span>
              ) : null}
            </div>

            <div className="space-y-2">
              <h3
                className={
                  featuredLayout
                    ? "text-2xl font-semibold tracking-tight text-foreground transition-colors group-hover:text-primary sm:text-3xl"
                    : "text-xl font-semibold tracking-tight text-foreground transition-colors group-hover:text-primary"
                }
              >
                {project.title}
              </h3>
              <p className="font-mono text-xs text-muted-foreground">{project.role}</p>
            </div>

            {project.summary ? (
              <p className="line-clamp-3 text-sm leading-relaxed text-muted-foreground">
                {project.summary}
              </p>
            ) : null}
          </div>

          <div className="space-y-4">
            {project.stack.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {project.stack.slice(0, featuredLayout ? 6 : 4).map((tech) => (
                  <span
                    key={tech}
                    className="rounded-full border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-2.5 py-0.5 font-mono text-[11px] text-muted-foreground"
                  >
                    {tech}
                  </span>
                ))}
              </div>
            ) : null}

            <div className="inline-flex items-center gap-1.5 text-sm font-medium text-foreground transition-colors group-hover:text-primary">
              <span>查看工程详情</span>
              <ArrowUpRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
            </div>
          </div>
        </div>
      </Link>
    </SpotlightCard>
  );
}

export function PostShowcaseCard({
  post,
  featuredLayout = false,
}: {
  post: PublicPostListItem;
  featuredLayout?: boolean;
}) {
  return (
    <SpotlightCard className="group flex h-full flex-col rounded-3xl transition-transform duration-300 hover:-translate-y-0.5">
      <Link
        href={`/blog/${post.slug}`}
        className={
          featuredLayout
            ? "relative z-10 grid h-full lg:grid-cols-12"
            : "relative z-10 flex h-full flex-col"
        }
      >
        {post.cover ? (
          <div
            className={
              featuredLayout
                ? "overflow-hidden rounded-t-3xl lg:col-span-5 lg:rounded-l-3xl lg:rounded-tr-none"
                : "aspect-[16/9] overflow-hidden rounded-t-3xl border-b border-[var(--border-subtle)] bg-[var(--surface-elevated)]"
            }
          >
            <img
              src={post.cover.url}
              alt={post.cover.altText || `${post.title} 封面`}
              width={post.cover.width ?? 1200}
              height={post.cover.height ?? 675}
              loading="lazy"
              decoding="async"
              className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
            />
          </div>
        ) : null}

        <div
          className={
            featuredLayout
              ? `flex flex-col justify-between gap-6 p-6 sm:p-8 ${post.cover ? "lg:col-span-7" : "lg:col-span-12"}`
              : "flex flex-1 flex-col justify-between gap-5 p-6"
          }
        >
          <div className="space-y-3.5">
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              {post.categories.slice(0, 2).map((cat) => (
                <span
                  key={cat.slug}
                  className="rounded-full bg-primary/12 px-2.5 py-0.5 text-[11px] font-medium text-primary"
                >
                  {cat.label}
                </span>
              ))}
              <span className="inline-flex items-center gap-1 font-mono text-[11px]">
                <Calendar className="h-3 w-3" />
                <time dateTime={post.publishedAt}>{formatIsoDate(post.publishedAt)}</time>
              </span>
              <span className="inline-flex items-center gap-1 font-mono text-[11px]">
                <Clock className="h-3 w-3" />
                {post.readingMinutes} 分钟阅读
              </span>
            </div>

            <h3
              className={
                featuredLayout
                  ? "text-2xl font-semibold tracking-tight text-foreground transition-colors group-hover:text-primary sm:text-3xl"
                  : "text-xl font-semibold tracking-tight text-foreground transition-colors group-hover:text-primary"
              }
            >
              {post.title}
            </h3>

            {post.summary ? (
              <p className="line-clamp-3 text-sm leading-relaxed text-muted-foreground">
                {post.summary}
              </p>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <div className="flex flex-wrap gap-1.5">
              {post.tags.slice(0, 3).map((tag) => (
                <span
                  key={tag.slug}
                  className="rounded-full border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-2.5 py-0.5 font-mono text-[11px] text-muted-foreground"
                >
                  #{tag.label}
                </span>
              ))}
            </div>

            <span className="inline-flex items-center gap-1 text-sm font-medium text-foreground transition-colors group-hover:text-primary">
              <span>阅读全文</span>
              <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" />
            </span>
          </div>
        </div>
      </Link>
    </SpotlightCard>
  );
}
