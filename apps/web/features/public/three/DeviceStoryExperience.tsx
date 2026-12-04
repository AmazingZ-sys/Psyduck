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
import type { PhoneFinish } from "./PhoneModel";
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

const FINISH_OPTIONS: ReadonlyArray<{ id: PhoneFinish; label: string; swatch: string }> = [
  { id: "burgundy", label: "酒红", swatch: "#7c2e41" },
  { id: "black", label: "深黑", swatch: "#2c313b" },
  { id: "glacier", label: "冰蓝", swatch: "#9cb6ce" },
];

export default function DeviceStoryExperience({
  projects,
  ownerName,
  onPermanentFailure,
}: DeviceStoryExperienceProps) {
  const containerRef = useRef<HTMLElement | null>(null);
  const pinRef = useRef<HTMLDivElement | null>(null);
  const stageFrameRef = useRef<HTMLDivElement | null>(null);
  const captionRef = useRef<HTMLDivElement | null>(null);
  const progressBarRef = useRef<HTMLDivElement | null>(null);
  const progressTextRef = useRef<HTMLSpanElement | null>(null);
  const scrollTriggerRef = useRef<ScrollTrigger | null>(null);
  const invalidateRef = useRef<(() => void) | null>(null);
  const storyRef = useRef(createInitialStoryState());

  const [activeChapterIdx, setActiveChapterIdx] = useState(0);
  const [phoneFinish, setPhoneFinish] = useState<PhoneFinish>("burgundy");
  const [canvasReady, setCanvasReady] = useState(false);
  const [inViewport, setInViewport] = useState(true);
  const [docVisible, setDocVisible] = useState(true);

  const primaryProject = projects[0] ?? null;
  const secondaryProject = projects[1] ?? primaryProject;
  const activeProject = activeChapterIdx >= 2 ? secondaryProject : primaryProject;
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

  // Master Apple Full-Screen Expansion GSAP Timeline + ScrollTrigger
  useGSAP(
    () => {
      const mm = gsap.matchMedia();

      mm.add("(min-width: 1024px) and (prefers-reduced-motion: no-preference)", () => {
        const pinEl = pinRef.current;
        const stageEl = stageFrameRef.current;
        if (!pinEl || !stageEl) return;

        Object.assign(storyRef.current, createInitialStoryState());
        const state = storyRef.current;

        // Initial inset sculptural frame before Apple-style expansion to 100vw x 100vh
        gsap.set(stageEl, {
          scale: 0.91,
          borderRadius: 36,
        });

        const timeline = gsap.timeline({
          defaults: { ease: "power2.inOut" },
          scrollTrigger: {
            trigger: pinEl,
            start: "top top",
            end: "+=340%",
            pin: true,
            pinSpacing: true,
            scrub: 0.72,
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

        // Beat 0 -> 1 (0.00 -> 0.14): Apple signature stage expands directly into edge-to-edge 100% fullscreen
        timeline.to(
          stageEl,
          {
            scale: 1,
            borderRadius: 0,
            duration: 0.12,
            ease: "power2.out",
          },
          0,
        );

        timeline.to(
          state,
          {
            laptopPosY: -0.44,
            laptopRotY: -0.24,
            laptopRotX: 0.22,
            laptopScale: 0.96,
            cameraY: 1.08,
            cameraZ: 5.55,
            cameraLookY: 0.08,
            duration: 0.14,
          },
          0,
        );

        // Beat 2 (0.14 -> 0.36): MacBook Pro 16" opens cleanly & illuminates Liquid Retina XDR early
        timeline.to(
          state,
          {
            laptopLidAngle: -0.18,
            laptopPosY: -0.78,
            laptopPosZ: 0.12,
            laptopRotY: -0.12,
            laptopRotX: 0.06,
            laptopScale: 0.98,
            cameraX: 0.08,
            cameraY: 0.54,
            cameraZ: 5.05,
            cameraLookX: 0,
            cameraLookY: 0.26,
            cameraLookZ: -0.35,
            duration: 0.22,
          },
          0.14,
        );

        // Beat 3 (0.36 -> 0.62): Apple Full-Screen Display Dive — XDR screen cleanly centered between top HUD & bottom dock
        timeline.to(
          state,
          {
            screenPhase: 1,
            laptopLidAngle: -0.04,
            laptopPosX: 0,
            laptopPosY: -0.96,
            laptopPosZ: 0.42,
            laptopRotX: 0.0,
            laptopRotY: 0.0,
            laptopScale: 1.04,
            cameraX: 0,
            cameraY: 0.12,
            cameraZ: 3.88,
            cameraLookX: 0,
            cameraLookY: 0.12,
            cameraLookZ: -0.45,
            duration: 0.26,
          },
          0.36,
        );

        // Beat 4A (0.62 -> 0.74): MacBook Pro glides cleanly off-left; iPhone 18 Pro Max rises on right showing rear Camera Plateau
        timeline.to(
          state,
          {
            screenPhase: 2,
            laptopLidAngle: -0.18,
            laptopPosX: -5.1,
            laptopPosY: -0.82,
            laptopPosZ: -1.8,
            laptopRotY: 0.52,
            laptopRotX: 0.05,
            laptopScale: 0.58,
            phoneVisible: 1,
            phonePosX: 0.76,
            phonePosY: -0.04,
            phonePosZ: 0.46,
            phoneRotX: -0.03,
            phoneRotY: Math.PI * 0.86,
            phoneScale: 0.92,
            cameraX: 0,
            cameraY: 0.06,
            cameraZ: 5.05,
            cameraLookX: 0,
            cameraLookY: 0.02,
            cameraLookZ: 0.35,
            duration: 0.12,
          },
          0.62,
        );

        // Beat 4B (0.74 -> 0.86): iPhone 18 Pro Max silky 180° turntable rotation to reveal 6.9" ProMotion OLED display
        timeline.to(
          state,
          {
            phonePosX: 0.78,
            phonePosY: -0.04,
            phonePosZ: 0.54,
            phoneRotX: -0.02,
            phoneRotY: -0.22,
            phoneScale: 0.94,
            cameraX: 0,
            cameraY: 0.04,
            cameraZ: 4.95,
            cameraLookX: 0,
            cameraLookY: 0.0,
            cameraLookZ: 0.45,
            duration: 0.12,
          },
          0.74,
        );

        // Beat 5 (0.86 -> 1.00): Apple Ecosystem Dual-Device Lockup cleanly below centered headline + graceful release
        timeline.to(
          state,
          {
            laptopPosX: -0.76,
            laptopPosY: -0.96,
            laptopPosZ: -0.12,
            laptopRotY: 0.22,
            laptopRotX: 0.06,
            laptopScale: 0.76,
            phonePosX: 1.18,
            phonePosY: -0.32,
            phonePosZ: 0.42,
            phoneRotX: -0.02,
            phoneRotY: -0.24,
            phoneScale: 0.76,
            cameraX: 0.04,
            cameraY: 0.46,
            cameraZ: 6.4,
            cameraLookX: 0.06,
            cameraLookY: 0.14,
            cameraLookZ: 0,
            duration: 0.14,
          },
          0.86,
        );

        timeline.to(
          stageEl,
          {
            scale: 0.94,
            borderRadius: 32,
            duration: 0.08,
            ease: "power2.in",
          },
          0.92,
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

  // Subtle Apple-style typography fade when chapter changes
  useEffect(() => {
    const el = captionRef.current;
    if (!el) return;
    gsap.fromTo(
      el,
      { opacity: 0.25, y: 10 },
      { opacity: 1, y: 0, duration: 0.38, ease: "power3.out", overwrite: true },
    );
  }, [activeChapterIdx]);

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

  // Per-chapter Apple layout placement to guarantee ZERO text/device overlap on every beat:
  // 0: Centered-top above closed MacBook Pro
  // 1: Compact single-line header above zoomed-in XDR display
  // 2: Left-column vertically centered opposite right-aligned iPhone 18 Pro Max
  // 3: Compact centered keynote header above dual-device lockup
  const captionWrapperClass =
    activeChapterIdx === 2
      ? "pointer-events-none absolute inset-x-0 top-1/2 z-30 mx-auto max-w-7xl -translate-y-1/2 px-5 sm:px-8"
      : activeChapterIdx === 1 || activeChapterIdx === 3
        ? "pointer-events-none absolute inset-x-0 top-[7rem] z-30 mx-auto max-w-7xl px-5 text-center sm:px-8"
        : "pointer-events-none absolute inset-x-0 top-[8.2rem] z-30 mx-auto max-w-7xl px-5 text-center sm:px-8";

  return (
    <WebGLErrorBoundary fallback={staticFallback}>
      <section
        ref={containerRef}
        aria-labelledby="device-showcase-heading"
        data-showcase-mode="webgl-3d"
        data-canvas-ready={canvasReady ? "true" : "false"}
        className="relative w-full"
      >
        {/* Full-Viewport Pinned Apple Keynote Stage (100vw x 100vh) */}
        <div ref={pinRef} className="relative h-screen w-full overflow-hidden bg-background">
          <div
            ref={stageFrameRef}
            onMouseMove={handlePointerMove}
            onMouseLeave={handlePointerLeave}
            className="relative h-full w-full overflow-hidden bg-[#04060a] text-white shadow-2xl will-change-transform"
          >
            {/* Atmospheric Apple Obsidian Studio Glow */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0"
              style={{
                backgroundImage:
                  "radial-gradient(ellipse 68% 48% at 50% 48%, rgba(255, 255, 255, 0.06), transparent 64%), radial-gradient(ellipse 52% 44% at 78% 66%, rgba(145, 56, 82, 0.16), transparent 62%), radial-gradient(ellipse 56% 42% at 22% 28%, rgba(86, 138, 255, 0.10), transparent 60%)",
              }}
            />

            {/* Full-Bleed Edge-to-Edge 3D WebGL Canvas */}
            <div
              aria-hidden="true"
              className={`absolute inset-0 z-10 h-full w-full transition-opacity duration-500 ${
                canvasReady ? "opacity-100" : "opacity-0"
              }`}
            >
              <DeviceStoryCanvas
                storyRef={storyRef}
                projects={projects}
                ownerName={ownerName}
                activeInViewport={inViewport && docVisible}
                phoneFinish={phoneFinish}
                onContextLost={onPermanentFailure}
                onReady={() => setCanvasReady(true)}
                onRegisterInvalidate={handleRegisterInvalidate}
              />
            </div>

            {/* Subtle top & bottom gradient scrims for crisp floating Apple typography */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-0 z-20 h-44 bg-gradient-to-b from-[#04060a]/88 via-[#04060a]/42 to-transparent"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 bottom-0 z-20 h-40 bg-gradient-to-t from-[#04060a]/92 via-[#04060a]/48 to-transparent"
            />

            {/* Initialization badge */}
            {!canvasReady ? (
              <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center">
                <span className="rounded-full border border-white/15 bg-black/65 px-5 py-2 font-mono text-xs text-white/80 backdrop-blur-md">
                  正在加载 MacBook Pro · iPhone 18 Pro Max 3D 场景…
                </span>
              </div>
            ) : null}

            {/* Top Floating Apple Keynote HUD (positioned cleanly beneath 64px sticky navbar) */}
            <div className="absolute inset-x-0 top-[4.65rem] z-30 mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-5 sm:px-8">
              <div className="inline-flex items-center gap-2.5 rounded-full border border-white/12 bg-black/45 px-4 py-1.5 backdrop-blur-md">
                <span className="h-2 w-2 rounded-full bg-[#53e7c3]" aria-hidden="true" />
                <p className="inline-flex items-center gap-2 font-mono text-[11px] tracking-[0.16em] text-[#53e7c3] uppercase">
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>MACBOOK PRO · IPHONE 18 PRO MAX · {activeChapter.index} / 04</span>
                </p>
              </div>

              <div className="flex items-center gap-2.5">
                {/* Interactive 2026 iPhone 18 Pro Max Official Finish Switcher */}
                <div
                  role="group"
                  aria-label="iPhone 18 Pro Max 机身配色"
                  className="hidden items-center gap-1.5 rounded-full border border-white/12 bg-black/45 px-3 py-1 backdrop-blur-md xl:inline-flex"
                >
                  <span className="mr-1 font-mono text-[10px] text-white/55">18 PRO MAX</span>
                  {FINISH_OPTIONS.map((opt) => {
                    const selected = phoneFinish === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setPhoneFinish(opt.id)}
                        aria-pressed={selected}
                        title={`iPhone 18 Pro Max ${opt.label}`}
                        className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] transition-all ${
                          selected
                            ? "bg-white/15 font-medium text-white ring-1 ring-white/30"
                            : "text-white/60 hover:text-white"
                        }`}
                      >
                        <span
                          aria-hidden="true"
                          className="h-2.5 w-2.5 rounded-full ring-1 ring-white/30"
                          style={{ backgroundColor: opt.swatch }}
                        />
                        <span>{opt.label}</span>
                      </button>
                    );
                  })}
                </div>

                <a
                  href="#featured-projects"
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-black/45 px-3.5 py-1.5 text-xs font-medium text-white/80 backdrop-blur-md transition-colors hover:border-white/30 hover:text-white"
                >
                  <span>跳过演示，直达作品</span>
                  <ArrowDown className="h-3.5 w-3.5" />
                </a>
              </div>
            </div>

            {/* Zero-Overlap Adaptive Apple Editorial Caption */}
            <div ref={captionRef} className={captionWrapperClass}>
              {activeChapterIdx === 2 ? (
                <div className="max-w-md space-y-3 text-left">
                  <p className="font-mono text-[11px] tracking-[0.2em] text-[#53e7c3] uppercase">
                    {activeChapter.eyebrow}
                  </p>
                  <h2
                    id="device-showcase-heading"
                    className="text-3xl font-semibold leading-[1.14] tracking-tight text-white sm:text-4xl"
                  >
                    {activeChapter.title}
                  </h2>
                  <p className="text-sm leading-relaxed text-white/75 sm:text-base">
                    {activeChapter.description}
                  </p>
                  <div className="flex flex-wrap gap-2 pt-2 font-mono text-[11px] text-white/75">
                    <span className="rounded-full border border-white/15 bg-white/5 px-3 py-1">
                      48MP Pro Fusion 三摄
                    </span>
                    <span className="rounded-full border border-white/15 bg-white/5 px-3 py-1">
                      全宽横向相机平台
                    </span>
                    <span className="rounded-full border border-white/15 bg-white/5 px-3 py-1">
                      6.9&quot; ProMotion XDR
                    </span>
                  </div>
                </div>
              ) : activeChapterIdx === 1 || activeChapterIdx === 3 ? (
                <div className="mx-auto max-w-3xl space-y-1">
                  <p className="font-mono text-[10px] tracking-[0.2em] text-[#53e7c3] uppercase">
                    {activeChapter.eyebrow}
                  </p>
                  <h2
                    id="device-showcase-heading"
                    className="text-xl font-semibold tracking-tight text-white sm:text-2xl"
                  >
                    {activeChapter.title}
                  </h2>
                </div>
              ) : (
                <div className="mx-auto max-w-2xl space-y-2.5">
                  <p className="font-mono text-[11px] tracking-[0.2em] text-[#53e7c3] uppercase">
                    {activeChapter.eyebrow}
                  </p>
                  <h2
                    id="device-showcase-heading"
                    className="text-3xl font-semibold leading-[1.12] tracking-tight text-white sm:text-4xl lg:text-[2.75rem]"
                  >
                    {activeChapter.title}
                  </h2>
                  <p className="mx-auto max-w-xl text-sm leading-relaxed text-white/75 sm:text-base">
                    {activeChapter.description}
                  </p>
                </div>
              )}
            </div>

            {/* Bottom Floating Apple Dock: Chapter Pills + Live Project Link + Hairline Progress */}
            <div className="absolute inset-x-0 bottom-4 z-30 mx-auto max-w-7xl space-y-2.5 px-5 sm:px-8">
              <div className="flex flex-wrap items-center justify-between gap-3">
                {/* Interactive Chapter Switcher Pills */}
                <div
                  role="tablist"
                  aria-label="3D 滚动章节切换"
                  className="flex flex-wrap items-center gap-1.5 rounded-full border border-white/12 bg-black/55 p-1.5 backdrop-blur-xl"
                >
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
                            ? "inline-flex items-center gap-2 rounded-full bg-white px-3.5 py-1.5 text-xs font-semibold text-[#05070b] transition-all"
                            : "inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-medium text-white/70 transition-colors hover:bg-white/10 hover:text-white"
                        }
                      >
                        <span
                          className={`font-mono text-[10px] ${
                            isActive ? "text-[#00604b]" : "text-[#53e7c3]"
                          }`}
                        >
                          {chapter.index}
                        </span>
                        <span>{chapter.screenLabel}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Linked Active Project Pill */}
                {activeProject ? (
                  <div className="flex items-center gap-3 rounded-full border border-white/14 bg-black/55 py-1.5 pl-4 pr-2 backdrop-blur-xl">
                    <div className="hidden max-w-[16rem] sm:block">
                      <p className="truncate text-xs font-semibold text-white">
                        {activeProject.title}
                      </p>
                      <p className="truncate font-mono text-[10px] text-white/60">
                        {activeProject.role}
                      </p>
                    </div>
                    <Link
                      href={`/projects/${activeProject.slug}`}
                      className="inline-flex items-center gap-1 rounded-full bg-[#53e7c3] px-3.5 py-1.5 text-xs font-semibold text-[#070b11] transition-all hover:brightness-105"
                    >
                      <span>阅读案例详情</span>
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                ) : null}
              </div>

              {/* Ultra-thin GPU-composited scroll progress track */}
              <div className="flex items-center gap-3">
                <span className="font-mono text-[10px] tracking-[0.16em] text-white/55 uppercase">
                  SCROLL TO EXPAND
                </span>
                <div className="h-[2px] flex-1 overflow-hidden rounded-full bg-white/15">
                  <div
                    ref={progressBarRef}
                    className="h-full origin-left rounded-full bg-[#53e7c3]"
                    style={{ transform: "scaleX(0)" }}
                  />
                </div>
                <span
                  ref={progressTextRef}
                  className="w-9 text-right font-mono text-[10px] text-white/65"
                >
                  0%
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>
    </WebGLErrorBoundary>
  );
}
