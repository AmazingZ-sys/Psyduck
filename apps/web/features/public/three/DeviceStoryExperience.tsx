"use client";

import {
  Component,
  type MouseEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import Link from "next/link";
import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { ArrowDown, ArrowUpRight, Sparkles } from "lucide-react";
import type { PublicProjectListItem } from "@/lib/server/public-api";
import { DeviceStoryCanvas } from "./DeviceStoryScene";
import { StaticDevicePoster } from "./StaticDevicePoster";
import { createInitialStoryState, getChapterIndexForProgress, STORY_CHAPTERS } from "./story-state";

gsap.registerPlugin(ScrollTrigger, useGSAP);

interface ErrorBoundaryProps {
  fallback: ReactNode;
  children: ReactNode;
}

class WebGLErrorBoundary extends Component<ErrorBoundaryProps, { hasError: boolean }> {
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

export interface DeviceStoryExperienceProps {
  projects: PublicProjectListItem[];
  ownerName: string;
  onPermanentFailure: () => void;
}

export default function DeviceStoryExperience({
  projects,
  ownerName,
  onPermanentFailure,
}: DeviceStoryExperienceProps) {
  const containerRef = useRef<HTMLElement | null>(null);
  const pinRef = useRef<HTMLDivElement | null>(null);
  const progressBarRef = useRef<HTMLDivElement | null>(null);
  const progressTextRef = useRef<HTMLSpanElement | null>(null);
  const scrollTriggerRef = useRef<ScrollTrigger | null>(null);
  const invalidateRef = useRef<(() => void) | null>(null);
  const storyRef = useRef(createInitialStoryState());

  const [activeChapterIdx, setActiveChapterIdx] = useState(0);
  const [canvasReady, setCanvasReady] = useState(false);
  const [inViewport, setInViewport] = useState(true);
  const [docVisible, setDocVisible] = useState(true);

  const primaryProject = projects[0] ?? null;
  const activeChapter = STORY_CHAPTERS[activeChapterIdx] ?? STORY_CHAPTERS[0];

  const handleRegisterInvalidate = useCallback((fn: () => void) => {
    invalidateRef.current = fn;
  }, []);

  // Pause 3D float/rendering when section leaves viewport or tab is hidden.
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry) setInViewport(entry.isIntersecting);
      },
      { rootMargin: "120px 0px" },
    );
    observer.observe(el);

    const onVisibility = () => setDocVisible(!document.hidden);
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  // Master GSAP Timeline + ScrollTrigger (100% synchronized with scroll progress)
  useGSAP(
    () => {
      const mm = gsap.matchMedia();

      mm.add("(min-width: 1024px) and (prefers-reduced-motion: no-preference)", () => {
        const pinEl = pinRef.current;
        if (!pinEl) return;

        // Reset initial keyframes cleanly
        Object.assign(storyRef.current, createInitialStoryState());
        const state = storyRef.current;

        const timeline = gsap.timeline({
          defaults: { ease: "power2.inOut" },
          scrollTrigger: {
            trigger: pinEl,
            start: "top 72px",
            end: "+=220%",
            pin: true,
            pinSpacing: true,
            scrub: 0.65,
            anticipatePin: 1,
            invalidateOnRefresh: true,
            onUpdate: (self) => {
              state.progress = self.progress;
              const nextChapter = getChapterIndexForProgress(self.progress);
              setActiveChapterIdx((prev) => (prev === nextChapter ? prev : nextChapter));
              if (progressBarRef.current) {
                progressBarRef.current.style.transform = `scaleX(${self.progress})`;
              }
              if (progressTextRef.current) {
                progressTextRef.current.textContent = `${Math.round(self.progress * 100)}%`;
              }
              invalidateRef.current?.();
            },
          },
        });

        scrollTriggerRef.current = timeline.scrollTrigger ?? null;

        // Beat 1 (0.00 -> 0.18): Hovering closed laptop glides forward & camera approaches
        timeline.to(
          state,
          {
            laptopPosY: -0.24,
            laptopRotY: -0.22,
            laptopRotX: 0.15,
            laptopScale: 0.98,
            cameraY: 1.18,
            cameraZ: 5.65,
            duration: 0.18,
          },
          0,
        );

        // Beat 2 (0.18 -> 0.44): Precision hinge opens laptop lid & illuminates Featured Project #1
        timeline.to(
          state,
          {
            laptopLidAngle: -0.16,
            laptopPosY: -0.34,
            laptopRotY: -0.12,
            laptopRotX: 0.08,
            laptopScale: 1.03,
            cameraX: 0.18,
            cameraY: 0.98,
            cameraZ: 5.05,
            cameraLookY: 0.28,
            duration: 0.26,
          },
          0.18,
        );

        // Beat 3 (0.44 -> 0.65): Camera dollies closer & screen switches cleanly to Architecture Blueprint
        timeline.to(
          state,
          {
            screenPhase: 1,
            laptopPosX: 0.04,
            laptopPosZ: 0.1,
            laptopRotY: 0.14,
            laptopScale: 1.04,
            cameraX: -0.22,
            cameraY: 0.88,
            cameraZ: 4.55,
            cameraLookX: 0.02,
            cameraLookY: 0.32,
            duration: 0.21,
          },
          0.44,
        );

        // Beat 4 (0.65 -> 0.86): Scroll transition — laptop glides left, chamfered titanium phone rises into focus
        timeline.to(
          state,
          {
            screenPhase: 2,
            laptopPosX: -0.92,
            laptopPosY: -0.32,
            laptopPosZ: -0.42,
            laptopRotY: 0.36,
            laptopScale: 0.74,
            phoneVisible: 1,
            phonePosX: 0.94,
            phonePosY: 0.06,
            phonePosZ: 0.48,
            phoneRotX: -0.04,
            phoneRotY: -0.26,
            phoneScale: 0.96,
            cameraX: 0.18,
            cameraY: 0.82,
            cameraZ: 5.55,
            cameraLookX: 0.12,
            cameraLookY: 0.18,
            duration: 0.21,
          },
          0.65,
        );

        // Beat 5 (0.86 -> 1.00): Apple keynote dual-device lockup centered cleanly in frame
        timeline.to(
          state,
          {
            laptopPosX: -0.64,
            laptopPosY: -0.3,
            laptopPosZ: -0.18,
            laptopRotY: 0.22,
            laptopScale: 0.78,
            phonePosX: 1.12,
            phonePosY: 0.04,
            phonePosZ: 0.38,
            phoneRotX: -0.02,
            phoneRotY: -0.2,
            phoneScale: 0.92,
            cameraX: 0.08,
            cameraY: 0.88,
            cameraZ: 6.15,
            cameraLookX: 0.06,
            cameraLookY: 0.18,
            duration: 0.14,
          },
          0.86,
        );

        return () => {
          scrollTriggerRef.current = null;
        };
      });

      return () => {
        mm.revert();
      };
    },
    { scope: containerRef },
  );

  function handlePointerMove(event: MouseEvent<HTMLDivElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    const nx = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = ((event.clientY - rect.top) / rect.height) * 2 - 1;
    storyRef.current.pointerX = nx;
    storyRef.current.pointerY = ny;
    invalidateRef.current?.();
  }

  function handlePointerLeave() {
    storyRef.current.pointerX = 0;
    storyRef.current.pointerY = 0;
    invalidateRef.current?.();
  }

  function jumpToChapter(targetProgress: number) {
    const st = scrollTriggerRef.current;
    if (!st) return;
    const targetScroll = st.start + (st.end - st.start) * targetProgress;
    window.scrollTo({ top: targetScroll, behavior: "smooth" });
  }

  const staticFallback = (
    <StaticDevicePoster
      projects={projects}
      ownerName={ownerName}
      modeLabel="WEBGL FALLBACK PREVIEW"
    />
  );

  return (
    <WebGLErrorBoundary fallback={staticFallback}>
      <section
        ref={containerRef}
        aria-labelledby="device-showcase-heading"
        data-showcase-mode="webgl-3d"
        data-canvas-ready={canvasReady ? "true" : "false"}
        className="relative mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8"
      >
        <div ref={pinRef} className="w-full">
          <div className="studio-card overflow-hidden rounded-[2rem] p-6 sm:p-8 lg:p-9">
            {/* Top header bar with live WebGL badge + skip link */}
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border-subtle)] pb-4">
              <div className="flex items-center gap-3">
                <span className="inline-flex h-2 w-2 rounded-full bg-primary" aria-hidden="true" />
                <p className="inline-flex items-center gap-2 font-mono text-xs tracking-[0.18em] text-primary uppercase">
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>INTERACTIVE 3D STUDIO · {activeChapter.index} / 04</span>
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

            <div className="mt-7 grid items-center gap-8 lg:grid-cols-12">
              {/* Left Semantic Narrative & Synchronized Chapters */}
              <div className="space-y-5 lg:col-span-5">
                <div className="space-y-2.5">
                  <p className="font-mono text-[11px] tracking-[0.18em] text-muted-foreground uppercase">
                    {activeChapter.eyebrow}
                  </p>
                  <h2
                    id="device-showcase-heading"
                    className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl"
                  >
                    {activeChapter.title}
                  </h2>
                  <p className="text-sm leading-relaxed text-muted-foreground">
                    {activeChapter.description}
                  </p>
                </div>

                {/* Clickable GSAP ScrollTrigger chapter rail */}
                <div className="space-y-2" role="tablist" aria-label="3D 滚动章节切换">
                  {STORY_CHAPTERS.map((chapter, idx) => {
                    const isActive = idx === activeChapterIdx;
                    return (
                      <button
                        key={chapter.index}
                        type="button"
                        role="tab"
                        aria-selected={isActive}
                        onClick={() => jumpToChapter(chapter.targetProgress)}
                        className={
                          isActive
                            ? "flex w-full items-center justify-between rounded-2xl border border-primary/45 bg-primary/10 px-4 py-2.5 text-left transition-colors"
                            : "flex w-full items-center justify-between rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-4 py-2.5 text-left text-muted-foreground transition-colors hover:border-[var(--border-strong)] hover:text-foreground"
                        }
                      >
                        <span className="flex items-center gap-3 text-xs font-medium">
                          <span className="font-mono text-[11px] text-primary">
                            {chapter.index}
                          </span>
                          <span className={isActive ? "text-foreground" : ""}>{chapter.title}</span>
                        </span>
                        <span className="font-mono text-[10px] text-muted-foreground">
                          {chapter.screenLabel}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Real Published Project Reference */}
                {primaryProject ? (
                  <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[11px] text-primary">屏幕实景来源</span>
                      {primaryProject.period ? (
                        <span className="font-mono text-[11px] text-muted-foreground">
                          {primaryProject.period}
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-1 text-base font-semibold text-foreground">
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
                        <span>阅读案例详情</span>
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </Link>
                    </div>
                  </div>
                ) : null}
              </div>

              {/* Right Interactive Three.js + R3F + Drei WebGL Stage */}
              <div
                aria-hidden="true"
                onMouseMove={handlePointerMove}
                onMouseLeave={handlePointerLeave}
                className="relative h-[29rem] overflow-hidden rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] lg:col-span-7 lg:h-[33rem]"
              >
                <div
                  className="pointer-events-none absolute inset-0 opacity-85"
                  style={{
                    backgroundImage:
                      "radial-gradient(circle at 30% 24%, var(--hero-glow-primary), transparent 60%), radial-gradient(circle at 78% 76%, var(--hero-glow-secondary), transparent 58%)",
                  }}
                />
                <div className="studio-grid-pattern pointer-events-none absolute inset-0 opacity-45" />

                {/* Subtle status indicator while WebGL initializes */}
                {!canvasReady ? (
                  <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center">
                    <span className="rounded-full border border-[var(--border-subtle)] bg-card/85 px-4 py-1.5 font-mono text-[11px] text-muted-foreground">
                      正在初始化 3D 设备场景…
                    </span>
                  </div>
                ) : null}

                <div
                  className={`relative z-20 h-full w-full transition-opacity duration-500 ${
                    canvasReady ? "opacity-100" : "opacity-0"
                  }`}
                >
                  <DeviceStoryCanvas
                    storyRef={storyRef}
                    projects={projects}
                    ownerName={ownerName}
                    activeInViewport={inViewport && docVisible}
                    onContextLost={onPermanentFailure}
                    onReady={() => setCanvasReady(true)}
                    onRegisterInvalidate={handleRegisterInvalidate}
                  />
                </div>

                {/* Subtle optical stage telemetry badge */}
                <div className="pointer-events-none absolute bottom-3 left-4 right-4 z-30 flex items-center justify-between font-mono text-[10px] text-muted-foreground/80">
                  <span>THREE.JS · R3F · GSAP SCROLLTRIGGER</span>
                  <span>DRAGLESS SCROLL-SYNC · DPR ≤ 1.5</span>
                </div>
              </div>
            </div>

            {/* Smooth GPU-composited scroll progress track */}
            <div className="mt-6 flex items-center gap-3">
              <span className="font-mono text-[10px] tracking-[0.14em] text-muted-foreground uppercase">
                TIMELINE SYNC
              </span>
              <div className="h-1 flex-1 overflow-hidden rounded-full bg-muted">
                <div
                  ref={progressBarRef}
                  className="h-full origin-left rounded-full bg-primary"
                  style={{ transform: "scaleX(0)" }}
                />
              </div>
              <span
                ref={progressTextRef}
                className="w-9 text-right font-mono text-[10px] text-muted-foreground"
              >
                0%
              </span>
            </div>
          </div>
        </div>
      </section>
    </WebGLErrorBoundary>
  );
}
