import type { ReactNode } from "react";
import { getPublicProfileData, getPublicSettingsData } from "@/lib/server/public-api";
import { GsapPageTransition } from "@/features/public/components/GsapAnimations";
import { PublicFooter } from "@/features/public/components/PublicFooter";
import { PublicHeader } from "@/features/public/components/PublicHeader";
import { resolveNavigation, resolveSiteName } from "@/features/public/lib/format";

export default async function PublicSiteLayout({ children }: Readonly<{ children: ReactNode }>) {
  const [settings, profile] = await Promise.all([
    getPublicSettingsData().catch(() => null),
    getPublicProfileData().catch(() => null),
  ]);

  const siteName = resolveSiteName(settings, profile);
  const navigation = resolveNavigation(settings);

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <a href="#main-content" className="skip-to-content">
        跳到主内容
      </a>
      <PublicHeader siteName={siteName} navigation={navigation} />
      <main id="main-content" className="flex-1">
        <GsapPageTransition>{children}</GsapPageTransition>
      </main>
      <PublicFooter settings={settings} profile={profile} />
    </div>
  );
}
