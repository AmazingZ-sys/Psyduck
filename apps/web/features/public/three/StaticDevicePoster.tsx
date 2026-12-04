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
      className="relative mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8"
    >
      <div className="studio-card overflow-hidden rounded-[2rem] p-6 sm:p-8 lg:p-10">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border-subtle)] pb-5">
          <div className="flex items-center gap-3">
            <span className="inline-flex h-2 w-2 rounded-full bg-primary" aria-hidden="true" />
            <p className="font-mono text-xs tracking-[0.18em] text-primary uppercase">
              {modeLabel} · {activeChapter.index} / 04
            </p>
          </div>

          <a
            href="#featured-projects"
            className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3.5 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:border-[var(--border-strong)] hover:text-foreground"
          >
            <span>跳过演示，直达作品</span>
            <ArrowDown className="h-3.5 w-3.5" />
          </a>
        </div>

        <div className="mt-8 grid items-center gap-10 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-5">
            <div className="space-y-3">
              <p className="font-mono text-[11px] tracking-[0.18em] text-muted-foreground uppercase">
                {activeChapter.eyebrow}
              </p>
              <h2
                id="device-showcase-heading"
                className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl lg:text-4xl"
              >
                {activeChapter.title}
              </h2>
              <p className="text-sm leading-relaxed text-muted-foreground sm:text-base">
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
                        ? "flex w-full items-center justify-between rounded-2xl border border-primary/40 bg-primary/10 px-4 py-3 text-left"
                        : "flex w-full items-center justify-between rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-4 py-3 text-left text-muted-foreground hover:border-[var(--border-strong)] hover:text-foreground"
                    }
                  >
                    <span className="flex items-center gap-3 text-xs font-medium sm:text-sm">
                      <span className="font-mono text-[11px] text-primary">{chapter.index}</span>
                      <span className={isActive ? "text-foreground" : ""}>{chapter.title}</span>
                    </span>
                    <span
                      aria-hidden="true"
                      className={`h-1.5 w-1.5 rounded-full ${isActive ? "bg-primary" : "bg-border"}`}
                    />
                  </button>
                );
              })}
            </div>

            {primaryProject ? (
              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] text-primary">代表项目</span>
                  {primaryProject.period ? (
                    <span className="font-mono text-[11px] text-muted-foreground">
                      {primaryProject.period}
                    </span>
                  ) : null}
                </div>
                <p className="mt-1.5 text-base font-semibold text-foreground">
                  {primaryProject.title}
                </p>
                <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-muted-foreground">
                  {primaryProject.summary || primaryProject.role}
                </p>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap gap-1.5">
                    {primaryProject.stack.slice(0, 3).map((tech) => (
                      <span
                        key={tech}
                        className="rounded-full border border-[var(--border-subtle)] px-2 py-0.5 font-mono text-[10px] text-muted-foreground"
                      >
                        {tech}
                      </span>
                    ))}
                  </div>
                  <Link
                    href={`/projects/${primaryProject.slug}`}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
                  >
                    <span>查看详情</span>
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>
            ) : (
              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-4 text-xs leading-relaxed text-muted-foreground">
                在后台 CMS 发布项目案例后，这里将自动呈现精选案例封面与跨端设备画面。
              </div>
            )}
          </div>

          {/* Equal-aspect static Apple hardware showcase poster (zero WebGL / zero pin) */}
          <div className="relative flex min-h-[21rem] items-center justify-center rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-5 sm:min-h-[26rem] sm:p-8 lg:col-span-7">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 rounded-3xl opacity-80"
              style={{
                backgroundImage:
                  "radial-gradient(circle at 28% 20%, var(--hero-glow-primary), transparent 58%), radial-gradient(circle at 76% 78%, var(--hero-glow-secondary), transparent 55%)",
              }}
            />

            <div className="relative z-10 flex w-full items-end justify-center gap-4">
              {/* Static Laptop Poster */}
              <div
                aria-hidden="true"
                className={`w-full max-w-[26rem] transition-opacity duration-300 ${
                  showingMobileFocus ? "opacity-65" : "opacity-100"
                }`}
              >
                <div className="rounded-t-2xl border border-white/15 bg-[#0c1017] p-2.5 shadow-xl">
                  <div className="mb-2 flex items-center justify-between px-1">
                    <div className="flex items-center gap-1.5">
                      <span className="h-2 w-2 rounded-full bg-white/20" />
                      <span className="h-2 w-2 rounded-full bg-white/20" />
                      <span className="h-2 w-2 rounded-full bg-[#53e7c3]/80" />
                    </div>
                    <span className="flex items-center gap-1 font-mono text-[10px] text-white/55">
                      <Monitor className="h-3 w-3" />
                      <span>{activeChapter.screenLabel}</span>
                    </span>
                  </div>
                  <div className="relative aspect-[16/10] overflow-hidden rounded-xl border border-white/10 bg-[#131a24]">
                    {primaryProject?.cover && activeIndex !== 1 ? (
                      <img
                        src={primaryProject.cover.url}
                        alt=""
                        loading="lazy"
                        decoding="async"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full flex-col justify-between p-4 text-white">
                        <div className="flex items-center justify-between">
                          <span className="rounded-full bg-[#53e7c3]/15 px-2.5 py-0.5 font-mono text-[10px] text-[#53e7c3]">
                            {activeIndex === 1 ? "ARCHITECTURE VIEW" : "SYSTEM SHOWCASE"}
                          </span>
                          <Layers className="h-4 w-4 text-white/40" />
                        </div>
                        <div className="space-y-1">
                          <p className="text-sm font-semibold sm:text-base">
                            {primaryProject?.title || ownerName}
                          </p>
                          <p className="line-clamp-2 text-[11px] text-white/65">
                            {primaryProject?.role || "Next.js App Router · Hono API · PostgreSQL"}
                          </p>
                        </div>
                        <div className="grid grid-cols-3 gap-1.5">
                          {(primaryProject?.stack.slice(0, 3).length
                            ? primaryProject.stack.slice(0, 3)
                            : ["Next.js 16", "Hono", "PostgreSQL"]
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
                <div className="mx-auto h-2.5 w-[104%] -translate-x-[2%] rounded-b-xl border-x border-b border-white/15 bg-gradient-to-b from-[#2b3441] to-[#171d26]" />
              </div>

              {/* Static Phone Poster */}
              <div
                aria-hidden="true"
                className={`-ml-8 hidden w-36 shrink-0 rounded-[1.5rem] border border-white/20 bg-[#0d1118] p-1.5 shadow-2xl transition-opacity duration-300 sm:block ${
                  showingMobileFocus ? "opacity-100" : "opacity-80"
                }`}
              >
                <div className="mx-auto mb-1.5 h-1 w-9 rounded-full bg-white/20" />
                <div className="relative aspect-[9/17] overflow-hidden rounded-[1.1rem] border border-white/10 bg-[#141c26]">
                  {secondaryProject?.cover ? (
                    <img
                      src={secondaryProject.cover.url}
                      alt=""
                      loading="lazy"
                      decoding="async"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full flex-col justify-between p-3 text-white">
                      <div className="flex items-center justify-between text-[#53e7c3]">
                        <Smartphone className="h-3.5 w-3.5" />
                        <span className="font-mono text-[9px]">390PX</span>
                      </div>
                      <div className="space-y-1">
                        <p className="line-clamp-2 text-[11px] font-semibold">
                          {secondaryProject?.title || "Mobile Ready"}
                        </p>
                        <p className="line-clamp-3 text-[9px] text-white/65">
                          {secondaryProject?.summary || "移动端响应式作品集视图"}
                        </p>
                      </div>
                      <div className="h-1 w-10 rounded-full bg-[#53e7c3]/75" />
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
