"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowDown, ArrowUpRight, Monitor, Smartphone } from "lucide-react";
import type { PublicProjectListItem } from "@/lib/server/public-api";
import { buildShowcaseSlides, type ShowcaseDeviceMode } from "./story-state";

interface StaticDevicePosterProps {
  projects: PublicProjectListItem[];
  ownerName: string;
  deviceMode?: ShowcaseDeviceMode | null;
  modeLabel?: string;
}

function DesktopMockup({
  project,
  ownerName,
}: {
  project: PublicProjectListItem | null;
  ownerName: string;
}) {
  return (
    <div aria-hidden="true" className="w-full max-w-[30rem]">
      <div className="relative rounded-t-2xl border border-white/15 bg-[#06080c] p-2 shadow-2xl">
        <div className="absolute left-1/2 top-2 z-20 h-2.5 w-14 -translate-x-1/2 rounded-b-lg bg-[#040507]" />
        <div className="relative aspect-[16/10] overflow-hidden rounded-xl border border-white/10 bg-[#101621]">
          {project?.cover ? (
            <img
              src={project.cover.url}
              alt=""
              loading="lazy"
              decoding="async"
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="flex h-full flex-col justify-between p-5 pt-6 text-white">
              <div className="flex items-center justify-between">
                <span className="rounded-full bg-[#53e7c3]/15 px-2.5 py-0.5 font-mono text-[10px] text-[#53e7c3]">
                  {project?.period || "FEATURED"}
                </span>
                <Monitor className="h-3.5 w-3.5 text-white/45" />
              </div>
              <div className="space-y-1.5">
                <p className="line-clamp-2 text-base font-semibold">
                  {project?.title || ownerName}
                </p>
                <p className="line-clamp-2 text-xs text-white/65">
                  {project?.summary || project?.role}
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(project?.stack.slice(0, 4) ?? []).map((item) => (
                  <span
                    key={item}
                    className="rounded-md border border-white/10 bg-white/5 px-2 py-0.5 font-mono text-[10px] text-white/80"
                  >
                    {item}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
      <div className="relative mx-auto h-3 w-[105%] -translate-x-[2.5%] rounded-b-xl border-x border-b border-white/15 bg-gradient-to-b from-[#2f3540] to-[#171b22]">
        <div className="mx-auto h-1 w-14 rounded-b-md bg-black/50" />
      </div>
    </div>
  );
}

function MobileMockup({
  project,
  ownerName,
}: {
  project: PublicProjectListItem | null;
  ownerName: string;
}) {
  return (
    <div
      aria-hidden="true"
      className="w-56 shrink-0 rounded-[2rem] border-2 border-white/18 bg-[#06080c] p-2 shadow-2xl"
    >
      <div className="relative aspect-[9/19] overflow-hidden rounded-[1.5rem] border border-white/10 bg-[#101722]">
        <div className="mx-auto mt-2 h-2.5 w-12 rounded-full bg-black" />
        {project?.cover ? (
          <img
            src={project.cover.url}
            alt=""
            loading="lazy"
            decoding="async"
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="flex h-[calc(100%-1.25rem)] flex-col justify-between p-4 text-white">
            <div className="flex items-center justify-between text-[#53e7c3]">
              <Smartphone className="h-3.5 w-3.5" />
              <span className="font-mono text-[10px] text-white/55">
                {project?.period?.slice(0, 7) || "MOBILE"}
              </span>
            </div>
            <div className="space-y-2">
              <p className="line-clamp-3 text-sm font-semibold leading-snug">
                {project?.title || ownerName}
              </p>
              <p className="line-clamp-4 text-[11px] leading-relaxed text-white/65">
                {project?.summary || project?.role}
              </p>
            </div>
            <div className="space-y-2">
              <div className="flex flex-wrap gap-1">
                {(project?.stack.slice(0, 3) ?? []).map((item) => (
                  <span
                    key={item}
                    className="rounded-md border border-white/10 bg-white/5 px-1.5 py-0.5 font-mono text-[9px] text-white/75"
                  >
                    {item}
                  </span>
                ))}
              </div>
              <div className="mx-auto h-1 w-16 rounded-full bg-white/30" />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export function StaticDevicePoster({
  projects,
  ownerName,
  deviceMode = null,
  modeLabel = "STATIC PREVIEW",
}: StaticDevicePosterProps) {
  const [activeIndex, setActiveIndex] = useState(0);

  const desktopSlides = useMemo(() => buildShowcaseSlides(projects, "desktop"), [projects]);
  const mobileSlides = useMemo(() => buildShowcaseSlides(projects, "mobile"), [projects]);

  const activeSlides = deviceMode === "mobile" ? mobileSlides : desktopSlides;
  const activeSlide = activeSlides[activeIndex] ?? activeSlides[0];
  const desktopProject = (desktopSlides[activeIndex] ?? desktopSlides[0])?.project ?? null;
  const mobileProject = (mobileSlides[activeIndex] ?? mobileSlides[0])?.project ?? null;
  const activeProject = activeSlide?.project ?? projects[0] ?? null;

  return (
    <section
      aria-labelledby="device-showcase-heading"
      data-showcase-mode="static-fallback"
      data-showcase-device={deviceMode ?? "responsive"}
      className="relative w-full bg-[#04060b] text-white"
    >
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8 lg:py-16">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-4">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-2 w-2 rounded-full bg-[#53e7c3]" aria-hidden="true" />
            <h2
              id="device-showcase-heading"
              className="font-mono text-xs tracking-[0.14em] text-[#53e7c3] uppercase"
            >
              {modeLabel} · {activeSlide?.index ?? "01"} / 03
            </h2>
          </div>

          <a
            href="#featured-projects"
            className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3.5 py-1.5 text-xs font-medium text-white/75 transition-colors hover:border-white/30 hover:text-white"
          >
            <span>跳过演示</span>
            <ArrowDown className="h-3.5 w-3.5" />
          </a>
        </div>

        <div className="mt-8 grid items-center gap-8 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-5">
            <div className="space-y-2" role="tablist" aria-label="展示项目切换">
              {activeSlides.map((slide, idx) => {
                const isActive = idx === activeIndex;
                return (
                  <button
                    key={slide.index}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => setActiveIndex(idx)}
                    className={
                      isActive
                        ? "flex w-full items-center justify-between rounded-2xl border border-[#53e7c3]/50 bg-[#53e7c3]/12 px-4 py-3 text-left"
                        : "flex w-full items-center justify-between rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-3 text-left text-white/65 hover:border-white/25 hover:text-white"
                    }
                  >
                    <span className="flex items-center gap-3 text-xs font-medium sm:text-sm">
                      <span className="font-mono text-[11px] text-[#53e7c3]">{slide.index}</span>
                      <span className={isActive ? "text-white" : ""}>{slide.label}</span>
                    </span>
                    <span
                      aria-hidden="true"
                      className={`h-1.5 w-1.5 rounded-full ${isActive ? "bg-[#53e7c3]" : "bg-white/25"}`}
                    />
                  </button>
                );
              })}
            </div>

            {activeProject ? (
              <div className="rounded-2xl border border-white/12 bg-white/[0.04] p-4">
                <p className="text-base font-semibold text-white">{activeProject.title}</p>
                <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-white/65">
                  {activeProject.summary || activeProject.role}
                </p>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap gap-1.5">
                    {activeProject.stack.slice(0, 3).map((tech) => (
                      <span
                        key={tech}
                        className="rounded-full border border-white/12 px-2 py-0.5 font-mono text-[10px] text-white/75"
                      >
                        {tech}
                      </span>
                    ))}
                  </div>
                  <Link
                    href={`/projects/${activeProject.slug}`}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#53e7c3] hover:underline"
                  >
                    <span>查看详情</span>
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>
            ) : null}
          </div>

          {/* Device-aware preview: PC shows Laptop ONLY; Mobile shows Phone ONLY */}
          <div className="relative flex min-h-[22rem] items-center justify-center rounded-3xl border border-white/10 bg-[#080c13] p-6 sm:min-h-[26rem] lg:col-span-7">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 rounded-3xl opacity-80"
              style={{
                backgroundImage:
                  "radial-gradient(circle at 30% 24%, rgba(83, 231, 195, 0.14), transparent 58%), radial-gradient(circle at 76% 74%, rgba(96, 152, 255, 0.14), transparent 56%)",
              }}
            />

            {deviceMode === "desktop" ? (
              <div className="relative z-10 flex w-full justify-center">
                <DesktopMockup project={desktopProject} ownerName={ownerName} />
              </div>
            ) : deviceMode === "mobile" ? (
              <div className="relative z-10 flex w-full justify-center">
                <MobileMockup project={mobileProject} ownerName={ownerName} />
              </div>
            ) : (
              <>
                <div className="relative z-10 hidden w-full justify-center lg:flex">
                  <DesktopMockup project={desktopProject} ownerName={ownerName} />
                </div>
                <div className="relative z-10 flex w-full justify-center lg:hidden">
                  <MobileMockup project={mobileProject} ownerName={ownerName} />
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
