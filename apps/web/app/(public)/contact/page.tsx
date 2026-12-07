import type { Metadata } from "next";
import { ArrowUpRight, Mail, MapPin, MessageSquare } from "lucide-react";
import { buildBreadcrumbJsonLd, createPageMetadata } from "@psyduck/seo";
import {
  getPublicProfileData,
  getPublicSettingsData,
  getTrustedSiteUrl,
  isSiteEffectivelyIndexable,
} from "@/lib/server/public-api";
import { ContactForm } from "@/features/public/components/ContactForm";
import { JsonLdScript } from "@/features/public/components/JsonLdScript";
import { CopyTextButton, SpotlightCard } from "@/features/public/components/MotionPrimitives";
import { BreadcrumbNav } from "@/features/public/components/PublicPrimitives";
import {
  DEFAULT_SITE_OG_IMAGE,
  mergePublicLinks,
  resolveSiteName,
} from "@/features/public/lib/format";

export const revalidate = 300;

export async function generateMetadata(): Promise<Metadata> {
  const [settings, profile] = await Promise.all([
    getPublicSettingsData().catch(() => null),
    getPublicProfileData().catch(() => null),
  ]);
  const siteName = resolveSiteName(settings, profile);

  return createPageMetadata({
    title: `联系我 · ${siteName}`,
    description: `通过在线联系表单、公开邮箱或社交渠道与 ${siteName} 取得联系。`,
    siteName,
    path: "/contact",
    siteUrl: getTrustedSiteUrl(),
    indexable: isSiteEffectivelyIndexable(settings),
    ogImage: settings?.defaultOgMedia ?? DEFAULT_SITE_OG_IMAGE,
  });
}

export default async function ContactPage() {
  const [settings, profile] = await Promise.all([
    getPublicSettingsData().catch(() => null),
    getPublicProfileData().catch(() => null),
  ]);

  const siteUrl = getTrustedSiteUrl();
  const links = mergePublicLinks(profile, settings);
  // Default enabled when settings exist and contactFormEnabled is true; if settings unpublished yet, allow preview of disabled/enabled clearly
  const formEnabled = settings ? settings.contactFormEnabled : true;

  const breadcrumbJsonLd = buildBreadcrumbJsonLd(siteUrl, [
    { name: "首页", path: "/" },
    { name: "联系我", path: "/contact" },
  ]);

  return (
    <>
      <JsonLdScript data={breadcrumbJsonLd} />

      <section className="studio-hero-ambient border-b border-[var(--border-subtle)]">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-20 lg:px-8">
          <BreadcrumbNav items={[{ name: "首页", href: "/" }, { name: "联系我" }]} />

          <div className="max-w-3xl space-y-4">
            <p className="font-mono text-xs font-medium tracking-[0.18em] text-primary uppercase">
              CONTACT · LET&apos;S TALK
            </p>
            <h1 className="display-hero text-foreground">开启一次有价值的工程对话</h1>
            <p className="text-base leading-relaxed text-muted-foreground sm:text-lg">
              无论是复杂系统架构探讨、产品工程合作，还是全职技术岗位交流，都欢迎直接发送消息。
            </p>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-16 lg:px-8">
        <div className="grid gap-8 lg:grid-cols-12">
          {/* Left column: verified direct channels */}
          <div className="space-y-5 lg:col-span-5">
            {profile?.publicEmail ? (
              <SpotlightCard className="rounded-3xl p-6">
                <div className="relative z-10 space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex h-10 w-10 items-center justify-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-primary">
                      <Mail className="h-4 w-4" />
                    </span>
                    <CopyTextButton
                      value={profile.publicEmail}
                      label="复制邮箱"
                      copiedLabel="已复制"
                    />
                  </div>
                  <div>
                    <p className="font-mono text-[11px] tracking-[0.14em] text-muted-foreground uppercase">
                      PUBLIC EMAIL
                    </p>
                    <a
                      href={`mailto:${profile.publicEmail}`}
                      className="mt-1 block break-all text-lg font-semibold text-foreground hover:text-primary"
                    >
                      {profile.publicEmail}
                    </a>
                  </div>
                </div>
              </SpotlightCard>
            ) : null}

            <SpotlightCard className="rounded-3xl p-6">
              <div className="relative z-10 space-y-4">
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-primary">
                  <MessageSquare className="h-4 w-4" />
                </span>
                <div className="space-y-2">
                  <p className="font-mono text-[11px] tracking-[0.14em] text-muted-foreground uppercase">
                    RESPONSE EXPECTATION
                  </p>
                  <p className="text-base font-semibold text-foreground">高效、直接的工程沟通</p>
                  <p className="text-sm leading-relaxed text-muted-foreground">
                    通常会在 1–2
                    个工作日内阅读并回复。若有项目背景或技术文档链接，欢迎一并附上以便提前准备。
                  </p>
                </div>
                {profile?.locationLabel ? (
                  <p className="inline-flex items-center gap-1.5 font-mono text-xs text-muted-foreground">
                    <MapPin className="h-3.5 w-3.5 text-primary" />
                    <span>{profile.locationLabel}</span>
                  </p>
                ) : null}
              </div>
            </SpotlightCard>

            {links.length > 0 ? (
              <SpotlightCard className="rounded-3xl p-6">
                <div className="relative z-10 space-y-4">
                  <p className="font-mono text-[11px] tracking-[0.14em] text-muted-foreground uppercase">
                    VERIFIED PROFILES
                  </p>
                  <ul className="space-y-2">
                    {links.map((link) => (
                      <li key={link.url}>
                        <a
                          href={link.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex min-h-11 items-center justify-between rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-4 py-2.5 text-sm font-medium text-foreground transition-colors hover:border-[var(--border-strong)] hover:text-primary"
                        >
                          <span>{link.label}</span>
                          <ArrowUpRight className="h-4 w-4 text-muted-foreground" />
                        </a>
                      </li>
                    ))}
                  </ul>
                </div>
              </SpotlightCard>
            ) : null}
          </div>

          {/* Right column: real Hono API contact form */}
          <div className="lg:col-span-7">
            <ContactForm enabled={formEnabled} fallbackEmail={profile?.publicEmail} />
          </div>
        </div>
      </section>
    </>
  );
}
