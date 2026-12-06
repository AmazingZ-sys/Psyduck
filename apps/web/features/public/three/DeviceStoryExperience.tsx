"use client";

import {
  Component,
  type MouseEvent,
  type ReactNode,
  useCallback,
  useMemo,
  useRef,
  useState,
} from "react";
import Link from "next/link";
import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { ArrowDown, ArrowUpRight } from "lucide-react";
import type { PublicProjectListItem } from "@/lib/server/public-api";
import { DeviceStoryCanvas } from "./DeviceStoryScene";
import { StaticDevicePoster } from "./StaticDevicePoster";
import {
  buildShowcaseSlides,
  createInitialStoryState,
  getSlideIndexForProgress,
  type ShowcaseDeviceMode,
} from "./story-state";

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
  deviceMode: ShowcaseDeviceMode;
  projects: PublicProjectListItem[];
  ownerName: string;
  onPermanentFailure: () => void;
}

export default function DeviceStoryExperience({
  deviceMode,
  projects,
  ownerName,
  onPermanentFailure,
}: DeviceStoryExperienceProps) {
  const trackRef = useRef<HTMLElement | null>(null);
  const progressBarRef = useRef<HTMLDivElement | null>(null);
  const progressTextRef = useRef<HTMLSpanElement | null>(null);
  const scrollTriggerRef = useRef<ScrollTrigger | null>(null);
  const invalidateRef = useRef<(() => void) | null>(null);
  const storyRef = useRef(createInitialStoryState(deviceMode));

  const [activeSlideIdx, setActiveSlideIdx] = useState(0);
  const [canvasReady, setCanvasReady] = useState(false);

  const slides = useMemo(() => buildShowcaseSlides(projects, deviceMode), [projects, deviceMode]);
  const activeSlide = slides[activeSlideIdx] ?? slides[0];
  const activeProject = activeSlide?.project ?? projects[0] ?? null;

  const handleRegisterInvalidate = useCallback((fn: () => void) => {
    invalidateRef.current = fn;
  }, []);

  // Native CSS position:sticky stage driven by lightweight GSAP ScrollTrigger (zero JS pin jitter, zero borderRadius clip repaints)
  useGSAP(
    () => {
      const trackEl = trackRef.current;
      if (!trackEl) return;

      Object.assign(storyRef.current, createInitialStoryState(deviceMode));
      const state = storyRef.current;
      invalidateRef.current?.();

      const timeline = gsap.timeline({
        defaults: { ease: "power1.inOut" },
        scrollTrigger: {
          trigger: trackEl,
          start: "top top",
          end: "bottom bottom",
          scrub: 0.28,
          invalidateOnRefresh: true,
          onUpdate: (self) => {
            state.progress = self.progress;
            const nextSlide = getSlideIndexForProgress(self.progress);
            setActiveSlideIdx((prev) => (prev === nextSlide ? prev : nextSlide));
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

      if (deviceMode === "desktop") {
        // Desktop: Laptop ONLY — open lid -> crisp front presentation -> crossfade across 3 projects
        timeline.to(
          state,
          {
            laptopLidAngle: -0.14,
            laptopPosY: -0.82,
            laptopPosZ: 0.14,
            laptopRotX: 0.05,
            laptopRotY: -0.08,
            laptopScale: 1.0,
            cameraY: 0.36,
            cameraZ: 4.55,
            cameraLookY: 0.14,
            cameraLookZ: -0.35,
            duration: 0.28,
          },
          0,
        );

        timeline.to(
          state,
          {
            screenPhase: 1,
            laptopLidAngle: -0.05,
            laptopPosY: -0.88,
            laptopPosZ: 0.34,
            laptopRotX: 0.0,
            laptopRotY: 0.0,
            laptopScale: 1.04,
            cameraY: 0.14,
            cameraZ: 3.92,
            cameraLookY: 0.12,
            cameraLookZ: -0.42,
            duration: 0.36,
          },
          0.28,
        );

        timeline.to(
          state,
          {
            screenPhase: 2,
            laptopLidAngle: -0.12,
            laptopPosY: -0.84,
            laptopPosZ: 0.16,
            laptopRotX: 0.04,
            laptopRotY: 0.14,
            laptopScale: 0.98,
            cameraY: 0.32,
            cameraZ: 4.45,
            cameraLookY: 0.14,
            cameraLookZ: -0.3,
            duration: 0.36,
          },
          0.64,
        );
      } else {
        // Mobile: Phone ONLY — framed cleanly between top bar and compact bottom dock
        timeline.to(
          state,
          {
            phonePosY: 0.1,
            phonePosZ: 0.12,
            phoneRotX: 0.0,
            phoneRotY: 0.0,
            phoneScale: 0.9,
            cameraY: 0.02,
            cameraZ: 4.88,
            cameraLookY: 0.02,
            duration: 0.26,
          },
          0,
        );

        timeline.to(
          state,
          {
            screenPhase: 1,
            phonePosY: 0.1,
            phonePosZ: 0.16,
            phoneRotX: -0.02,
            phoneRotY: 0.16,
            phoneScale: 0.89,
            cameraY: 0.02,
            cameraZ: 4.92,
            cameraLookY: 0.02,
            duration: 0.38,
          },
          0.26,
        );

        timeline.to(
          state,
          {
            screenPhase: 2,
            phonePosY: 0.08,
            phonePosZ: 0.1,
            phoneRotX: 0.02,
            phoneRotY: -0.16,
            phoneScale: 0.87,
            cameraY: 0.02,
            cameraZ: 5.05,
            cameraLookY: 0.02,
            duration: 0.36,
          },
          0.64,
        );
      }

      return () => {
        scrollTriggerRef.current = null;
      };
    },
    { scope: trackRef, dependencies: [deviceMode] },
  );

  // Zero-reflow pointer parallax (avoids getBoundingClientRect on mousemove)
  function handlePointerMove(event: MouseEvent<HTMLDivElement>) {
    if (deviceMode !== "desktop") return;
    const vw = window.innerWidth || 1;
    const vh = window.innerHeight || 1;
    storyRef.current.pointerX = (event.clientX / vw) * 2 - 1;
    storyRef.current.pointerY = (event.clientY / vh) * 2 - 1;
    invalidateRef.current?.();
  }

  function handlePointerLeave() {
    if (deviceMode !== "desktop") return;
    storyRef.current.pointerX = 0;
    storyRef.current.pointerY = 0;
    invalidateRef.current?.();
  }

  function jumpToSlide(targetProgress: number) {
    const st = scrollTriggerRef.current;
    if (!st) return;
    const targetScroll = st.start + (st.end - st.start) * targetProgress;
    window.scrollTo({ top: targetScroll, behavior: "smooth" });
  }

  const staticFallback = (
    <StaticDevicePoster
      projects={projects}
      ownerName={ownerName}
      deviceMode={deviceMode}
      modeLabel="STATIC PREVIEW"
    />
  );

  return (
    <WebGLErrorBoundary fallback={staticFallback}>
      <section
        ref={trackRef}
        aria-labelledby="device-showcase-heading"
        data-showcase-mode="webgl-3d"
        data-showcase-device={deviceMode}
        data-canvas-ready={canvasReady ? "true" : "false"}
        className={`relative w-full bg-[#04060a] ${
          deviceMode === "mobile" ? "h-[210vh]" : "h-[240vh]"
        }`}
      >
        <h2 id="device-showcase-heading" className="sr-only">
          精选工程作品交互展示
        </h2>

        {/* Native GPU-composited sticky stage (zero pin jitter, zero backdrop-blur over WebGL) */}
        <div
          onMouseMove={handlePointerMove}
          onMouseLeave={handlePointerLeave}
          className="sticky top-0 h-[100svh] w-full overflow-hidden bg-[#04060a] text-white"
        >
          {/* Subtle static ambient backdrop */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              backgroundImage:
                "radial-gradient(ellipse 64% 48% at 50% 48%, rgba(83, 231, 195, 0.08), transparent 64%), radial-gradient(ellipse 52% 44% at 74% 32%, rgba(86, 138, 255, 0.09), transparent 62%)",
            }}
          />

          {/* Full-bleed WebGL Canvas */}
          <div
            aria-hidden="true"
            className={`absolute inset-0 z-10 h-full w-full transition-opacity duration-300 ${
              canvasReady ? "opacity-100" : "opacity-0"
            }`}
          >
            <DeviceStoryCanvas
              deviceMode={deviceMode}
              storyRef={storyRef}
              projects={projects}
              ownerName={ownerName}
              onContextLost={onPermanentFailure}
              onReady={() => setCanvasReady(true)}
              onRegisterInvalidate={handleRegisterInvalidate}
            />
          </div>

          {!canvasReady ? (
            <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center">
              <span className="rounded-full border border-white/15 bg-[#090d14]/90 px-4 py-1.5 font-mono text-xs text-white/75">
                正在准备作品演示…
              </span>
            </div>
          ) : null}

          {/* Minimal Top Utility Bar (below 64px sticky navbar, zero hardware spec copy) */}
          <div className="absolute inset-x-0 top-[4.65rem] z-30 mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 sm:px-8">
            <div className="inline-flex items-center gap-2 rounded-full border border-white/12 bg-[#090d14]/85 px-3.5 py-1.5">
              <span className="h-2 w-2 rounded-full bg-[#53e7c3]" aria-hidden="true" />
              <span className="font-mono text-[11px] tracking-[0.14em] text-[#53e7c3]">
                {activeSlide?.index ?? "01"} / 03
              </span>
            </div>

            <a
              href="#featured-projects"
              className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-[#090d14]/85 px-3.5 py-1.5 text-xs font-medium text-white/80 transition-colors hover:border-white/30 hover:text-white"
            >
              <span>跳过演示</span>
              <ArrowDown className="h-3.5 w-3.5" />
            </a>
          </div>

          {/* Minimal Bottom Project Dock (compact single-row on mobile, zero backdrop-blur) */}
          <div className="absolute inset-x-0 bottom-4 z-30 mx-auto max-w-7xl space-y-2.5 px-4 sm:px-8">
            <div className="flex items-center justify-between gap-2.5">
              <div
                role="tablist"
                aria-label="展示项目切换"
                className="flex items-center gap-1 rounded-full border border-white/12 bg-[#090d14]/88 p-1"
              >
                {slides.map((slide, idx) => {
                  const isActive = idx === activeSlideIdx;
                  return (
                    <button
                      key={slide.index}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      aria-label={`${slide.index} ${slide.label}`}
                      onClick={() => jumpToSlide(slide.targetProgress)}
                      className={
                        isActive
                          ? "inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-[#05070b]"
                          : "inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium text-white/70 transition-colors hover:bg-white/10 hover:text-white"
                      }
                    >
                      <span
                        className={`font-mono text-[10px] ${
                          isActive ? "text-[#00604b]" : "text-[#53e7c3]"
                        }`}
                      >
                        {slide.index}
                      </span>
                      <span className="hidden sm:inline">{slide.label}</span>
                    </button>
                  );
                })}
              </div>

              {activeProject ? (
                <Link
                  href={`/projects/${activeProject.slug}`}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#53e7c3] px-3.5 py-2 text-xs font-semibold text-[#070b11] transition-opacity hover:opacity-90 sm:px-4"
                >
                  <span>查看案例详情</span>
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </Link>
              ) : null}
            </div>

            <div className="flex items-center gap-3">
              <div className="h-[2px] flex-1 overflow-hidden rounded-full bg-white/15">
                <div
                  ref={progressBarRef}
                  className="h-full origin-left rounded-full bg-[#53e7c3]"
                  style={{ transform: "scaleX(0)" }}
                />
              </div>
              <span
                ref={progressTextRef}
                className="w-8 text-right font-mono text-[10px] text-white/60"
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
