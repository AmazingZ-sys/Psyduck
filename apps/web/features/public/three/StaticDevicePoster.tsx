"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowDown, ArrowUpRight, Layers, Monitor, Smartphone } from "lucide-react";
import type { PublicProjectListItem } from "@/lib/server/public-api";
import { STORY_CHAPTERS } from "./story-state";

interface StaticDevicePosterProps {
  projects: PublicProjectListItem[];
  ownerName: string;
  modeLabel?: string;
}

export function StaticDevicePoster({
  projects,
  ownerName,
  modeLabel = "STATIC STUDIO PREVIEW",
}: StaticDevicePosterProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const primaryProject = projects[0] ?? null;
  const secondaryProject = projects[1] ?? primaryProject;
  const activeChapter = STORY_CHAPTERS[activeIndex] ?? STORY_CHAPTERS[0];

  const showingMobileFocus = activeIndex >= 2;

  return (
    <section
      aria-labelledby="device-showcase-heading"
      data-showcase-mode="static-fallback"
      className="relative w-full bg-[#04060b] text-white"
    >
      <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8 lg:py-20">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-5">
          <div className="flex items-center gap-3">
            <span className="inline-flex h-2 w-2 rounded-full bg-[#53e7c3]" aria-hidden="true" />
            <p className="font-mono text-xs tracking-[0.18em] text-[#53e7c3] uppercase">
              {modeLabel} · MACBOOK PRO & IPHONE 18 PRO MAX · {activeChapter.index} / 04
            </p>
          </div>

          <a
            href="#featured-projects"
            className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3.5 py-1.5 text-xs font-medium text-white/75 transition-colors hover:border-white/30 hover:text-white"
          >
            <span>跳过演示，直达作品</span>
            <ArrowDown className="h-3.5 w-3.5" />
          </a>
        </div>

        <div className="mt-8 grid items-center gap-10 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-5">
            <div className="space-y-3">
              <p className="font-mono text-[11px] tracking-[0.18em] text-[#53e7c3] uppercase">
                {activeChapter.eyebrow}
              </p>
              <h2
                id="device-showcase-heading"
                className="text-2xl font-semibold tracking-tight text-white sm:text-3xl lg:text-4xl"
              >
                {activeChapter.title}
              </h2>
              <p className="text-sm leading-relaxed text-white/70 sm:text-base">
                {activeChapter.description}
              </p>
            </div>

            <div className="space-y-2" role="tablist" aria-label="设备展示章节">
              {STORY_CHAPTERS.map((chapter, idx) => {
                const isActive = idx === activeIndex;
                return (
                  <button
                    key={chapter.index}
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
                      <span className="font-mono text-[11px] text-[#53e7c3]">{chapter.index}</span>
                      <span className={isActive ? "text-white" : ""}>{chapter.title}</span>
                    </span>
                    <span
                      aria-hidden="true"
                      className={`h-1.5 w-1.5 rounded-full ${isActive ? "bg-[#53e7c3]" : "bg-white/25"}`}
                    />
                  </button>
                );
              })}
            </div>

            {primaryProject ? (
              <div className="rounded-2xl border border-white/12 bg-white/[0.04] p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] text-[#53e7c3]">代表项目</span>
                  {primaryProject.period ? (
                    <span className="font-mono text-[11px] text-white/55">
                      {primaryProject.period}
                    </span>
                  ) : null}
                </div>
                <p className="mt-1.5 text-base font-semibold text-white">{primaryProject.title}</p>
                <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-white/65">
                  {primaryProject.summary || primaryProject.role}
                </p>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap gap-1.5">
                    {primaryProject.stack.slice(0, 3).map((tech) => (
                      <span
                        key={tech}
                        className="rounded-full border border-white/12 px-2 py-0.5 font-mono text-[10px] text-white/75"
                      >
                        {tech}
                      </span>
                    ))}
                  </div>
                  <Link
                    href={`/projects/${primaryProject.slug}`}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#53e7c3] hover:underline"
                  >
                    <span>查看详情</span>
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>
            ) : null}
          </div>

          {/* Static MacBook Pro 16" + iPhone 18 Pro Max (Burgundy) Keynote Poster */}
          <div className="relative flex min-h-[21rem] items-center justify-center rounded-3xl border border-white/10 bg-[#080c13] p-5 sm:min-h-[27rem] sm:p-8 lg:col-span-7">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 rounded-3xl opacity-90"
              style={{
                backgroundImage:
                  "radial-gradient(circle at 28% 22%, rgba(83, 231, 195, 0.16), transparent 58%), radial-gradient(circle at 78% 76%, rgba(124, 58, 92, 0.22), transparent 56%)",
              }}
            />

            <div className="relative z-10 flex w-full items-end justify-center gap-4">
              {/* MacBook Pro 16" Space Black Poster */}
              <div
                aria-hidden="true"
                className={`w-full max-w-[27rem] transition-opacity duration-300 ${
                  showingMobileFocus ? "opacity-65" : "opacity-100"
                }`}
              >
                <div className="relative rounded-t-2xl border border-white/15 bg-[#06080c] p-2 shadow-2xl">
                  {/* Signature MacBook Pro Display Notch */}
                  <div className="absolute left-1/2 top-2 z-20 h-3 w-16 -translate-x-1/2 rounded-b-lg bg-[#040507]" />
                  <div className="relative aspect-[16/10] overflow-hidden rounded-xl border border-white/10 bg-[#101621]">
                    {primaryProject?.cover && activeIndex !== 1 ? (
                      <img
                        src={primaryProject.cover.url}
                        alt=""
                        loading="lazy"
                        decoding="async"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full flex-col justify-between p-4 pt-6 text-white">
                        <div className="flex items-center justify-between">
                          <span className="rounded-full bg-[#53e7c3]/15 px-2.5 py-0.5 font-mono text-[10px] text-[#53e7c3]">
                            {activeIndex === 1 ? "ARCHITECTURE VIEW" : "MACBOOK PRO 16"}
                          </span>
                          <span className="flex items-center gap-1 font-mono text-[10px] text-white/55">
                            <Monitor className="h-3 w-3" />
                            <span>{activeChapter.screenLabel}</span>
                          </span>
                        </div>
                        <div className="space-y-1">
                          <p className="line-clamp-2 text-sm font-semibold sm:text-base">
                            {primaryProject?.title || ownerName}
                          </p>
                          <p className="line-clamp-2 text-[11px] text-white/65">
                            {primaryProject?.role || "全栈开发工程师 · Web / Node.js / AI"}
                          </p>
                        </div>
                        <div className="grid grid-cols-3 gap-1.5">
                          {(primaryProject?.stack.slice(0, 3).length
                            ? primaryProject.stack.slice(0, 3)
                            : ["Vue 3 / React", "Node.js", "AI Agent"]
                          ).map((item) => (
                            <span
                              key={item}
                              className="truncate rounded-md border border-white/10 bg-white/5 px-2 py-1 font-mono text-[10px] text-white/80"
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

              {/* iPhone 18 Pro Max Deep Burgundy Poster */}
              <div
                aria-hidden="true"
                className={`-ml-8 hidden w-36 shrink-0 rounded-[1.6rem] border-2 border-[#6a2c3b] bg-[#06080c] p-1.5 shadow-2xl transition-opacity duration-300 sm:block ${
                  showingMobileFocus ? "opacity-100" : "opacity-85"
                }`}
              >
                <div className="relative aspect-[9/19] overflow-hidden rounded-[1.2rem] border border-white/10 bg-[#121925]">
                  {/* Compact Dynamic Island */}
                  <div className="mx-auto mt-1.5 h-2.5 w-10 rounded-full bg-black" />
                  {secondaryProject?.cover ? (
                    <img
                      src={secondaryProject.cover.url}
                      alt=""
                      loading="lazy"
                      decoding="async"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-[calc(100%-1rem)] flex-col justify-between p-3 text-white">
                      <div className="flex items-center justify-between text-[#53e7c3]">
                        <Smartphone className="h-3.5 w-3.5" />
                        <span className="font-mono text-[8px]">18 PRO MAX</span>
                      </div>
                      <div className="space-y-1">
                        <p className="line-clamp-2 text-[11px] font-semibold">
                          {secondaryProject?.title || "Mobile Ecosystem"}
                        </p>
                        <p className="line-clamp-3 text-[9px] text-white/65">
                          {secondaryProject?.summary || "UniApp 3 · 鸿蒙 NEXT 多端体验"}
                        </p>
                      </div>
                      <div className="flex items-center justify-between">
                        <Layers className="h-3 w-3 text-white/40" />
                        <div className="h-1 w-10 rounded-full bg-[#53e7c3]/80" />
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
