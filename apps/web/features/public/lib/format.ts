import type { PublicProfile, PublicSettings } from "@/lib/server/public-api";

export interface NavItem {
  path: "/" | "/about" | "/projects" | "/blog" | "/resume" | "/contact";
  label: string;
}

export const DEFAULT_NAVIGATION: NavItem[] = [
  { path: "/", label: "首页" },
  { path: "/about", label: "关于" },
  { path: "/projects", label: "项目" },
  { path: "/blog", label: "博客" },
  { path: "/resume", label: "简历" },
  { path: "/contact", label: "联系" },
];

export const DEFAULT_SITE_OG_IMAGE = {
  url: "/og-cover.png",
  width: 1200,
  height: 630,
  alt: "林志 · 全栈开发工程师（Web / Node.js / AI 应用方向）",
} as const;

export const FALLBACK_BRAND = {
  siteName: "林志 · Full-Stack",
  siteDescription:
    "林志（全栈开发工程师 · Web / Node.js / AI 应用方向）的个人作品集、架构案例与在线简历。",
  displayName: "林志",
  headline: "全栈开发工程师（Web / Node.js / AI 应用方向）",
  bio: "7 年全栈与多端研发经验，长期负责千万级用户产品核心链路，深耕 Vue/React、Node.js、Python、AI Agent 流式编排、Electron 桌面端及鸿蒙 NEXT 跨端架构落地。",
};

export function resolveSiteName(
  settings: PublicSettings | null,
  profile: PublicProfile | null,
): string {
  return settings?.siteName?.trim() || profile?.displayName?.trim() || FALLBACK_BRAND.siteName;
}

export function resolveNavigation(settings: PublicSettings | null): NavItem[] {
  if (settings?.navigation && settings.navigation.length > 0) {
    return settings.navigation;
  }
  return DEFAULT_NAVIGATION;
}

export function mergePublicLinks(
  profile: PublicProfile | null,
  settings: PublicSettings | null,
): Array<{ label: string; url: string }> {
  const seen = new Set<string>();
  const combined: Array<{ label: string; url: string }> = [];
  for (const item of [...(profile?.links ?? []), ...(settings?.publicLinks ?? [])]) {
    if (!item.url || seen.has(item.url)) continue;
    seen.add(item.url);
    combined.push(item);
  }
  return combined;
}

export function formatIsoDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso.slice(0, 10);
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");
  return `${year}.${month}.${day}`;
}

export function formatExperiencePeriod(startDate: string, endDate: string | null): string {
  const start = startDate.replace("-", ".");
  const end = endDate ? endDate.replace("-", ".") : "至今";
  return `${start} — ${end}`;
}

export function isDirectVideoUrl(url: string): boolean {
  return /\.(mp4|webm|ogg)(?:[?#].*)?$/i.test(url);
}

export function getInitials(name: string): string {
  const cleaned = name.trim();
  if (!cleaned) return "PB";
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0] ?? ""}${parts[1][0] ?? ""}`.toUpperCase();
  }
  return cleaned.slice(0, 2).toUpperCase();
}

export function parsePositivePage(raw: string | string[] | undefined): number {
  const single = Array.isArray(raw) ? raw[0] : raw;
  if (!single) return 1;
  const parsed = Number.parseInt(single, 10);
  if (!Number.isFinite(parsed) || parsed < 1) return 1;
  return Math.min(parsed, 100);
}

export function parseSingleQuery(raw: string | string[] | undefined): string | undefined {
  const single = Array.isArray(raw) ? raw[0] : raw;
  const trimmed = single?.trim();
  return trimmed ? trimmed : undefined;
}
