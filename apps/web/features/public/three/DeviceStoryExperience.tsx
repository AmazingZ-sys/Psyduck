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
  getShowcasePhaseForProgress,
  getSlideIndexForProgress,
  type ShowcaseDeviceMode,
  type ShowcaseStagePhase,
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
  const [stagePhase, setStagePhase] = useState<ShowcaseStagePhase>("opening");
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
            const nextPhase = getShowcasePhaseForProgress(self.progress);
            setActiveSlideIdx((prev) => (prev === nextSlide ? prev : nextSlide));
            setStagePhase((prev) => (prev === nextPhase ? prev : nextPhase));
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
        // Desktop 5-Act Arc (0.00 -> 1.00):
        // Act 1 (0.00-0.18): Laptop lid opens cleanly & illuminates Slide 01
        timeline.to(
          state,
          {
            laptopLidAngle: -0.1,
            laptopPosY: -0.78,
            laptopPosZ: 0.16,
            laptopRotX: 0.04,
            laptopRotY: -0.06,
            laptopScale: 0.98,
            cameraY: 0.42,
            cameraZ: 4.35,
            cameraLookY: 0.16,
            cameraLookZ: -0.35,
            duration: 0.18,
            ease: "power2.out",
          },
          0,
        );

        // Act 2 (0.18-0.30): Align display upright & fly straight into 100% edge-to-edge fullscreen
        timeline.to(
          state,
          {
            laptopLidAngle: 0,
            laptopPosY: -1.002,
            laptopPosZ: 0.9218,
            laptopRotX: 0,
            laptopRotY: 0,
            laptopScale: 1.0,
            fullscreenBlend: 1,
            duration: 0.12,
            ease: "power2.inOut",
          },
          0.18,
        );

        // Act 3 (0.30-0.76): Fullscreen showcase with generous holds across 3 flagship projects
        // 0.30-0.38: Hold Slide 01 fullscreen
        // 0.38-0.50: Crossfade to Slide 02
        timeline.to(
          state,
          {
            screenPhase: 1,
            duration: 0.12,
            ease: "power1.inOut",
          },
          0.38,
        );
        // 0.50-0.58: Hold Slide 02 fullscreen
        // 0.58-0.70: Crossfade to Slide 03
        timeline.to(
          state,
          {
            screenPhase: 2,
            duration: 0.12,
            ease: "power1.inOut",
          },
          0.58,
        );
        // 0.70-0.76: Hold Slide 03 fullscreen

        // Act 4 (0.76-0.87): Pull back out of fullscreen to reveal complete 3D laptop chassis
        timeline.to(
          state,
          {
            fullscreenBlend: 0,
            laptopLidAngle: -0.1,
            laptopPosY: -0.72,
            laptopPosZ: 0.14,
            laptopRotX: 0.08,
            laptopRotY: 0.16,
            laptopScale: 0.98,
            cameraY: 0.54,
            cameraZ: 4.55,
            cameraLookY: 0.14,
            cameraLookZ: -0.32,
            duration: 0.11,
            ease: "power2.inOut",
          },
          0.76,
        );

        // Act 5 (0.87-1.00): Fold laptop lid shut & dim display cleanly before section exit
        timeline.to(
          state,
          {
            laptopLidAngle: Math.PI * 0.48,
            laptopPosY: -0.34,
            laptopPosZ: 0,
            laptopRotX: 0.22,
            laptopRotY: 0.3,
            laptopScale: 0.94,
            cameraY: 1.08,
            cameraZ: 5.55,
            cameraLookY: 0.12,
            cameraLookZ: 0,
            duration: 0.13,
            ease: "power2.in",
          },
          0.87,
        );
      } else {
        // Mobile 5-Act Arc (0.00 -> 1.00):
        // Act 1 (0.00-0.16): Phone swings into front studio framing & wakes OLED screen
        timeline.to(
          state,
          {
            phonePosY: 0.02,
            phonePosZ: 0.06,
            phoneRotX: 0.02,
            phoneRotY: -0.06,
            phoneScale: 0.94,
            phoneScreenBrightness: 1.0,
            cameraY: 0.02,
            cameraZ: 4.45,
            cameraLookY: 0.02,
            duration: 0.16,
            ease: "power2.out",
          },
          0,
        );

        // Act 2 (0.16-0.28): Center phone upright & fly into 100% edge-to-edge OLED fullscreen
        timeline.to(
          state,
          {
            phonePosX: 0,
            phonePosY: 0,
            phonePosZ: 0,
            phoneRotX: 0,
            phoneRotY: 0,
            phoneScale: 1.0,
            fullscreenBlend: 1,
            duration: 0.12,
            ease: "power2.inOut",
          },
          0.16,
        );

        // Act 3 (0.28-0.76): Fullscreen showcase across 3 mobile/interactive projects
        // 0.28-0.38: Hold Slide 01 fullscreen
        // 0.38-0.50: Crossfade to Slide 02
        timeline.to(
          state,
          {
            screenPhase: 1,
            duration: 0.12,
            ease: "power1.inOut",
          },
          0.38,
        );
        // 0.50-0.58: Hold Slide 02 fullscreen
        // 0.58-0.70: Crossfade to Slide 03
        timeline.to(
          state,
          {
            screenPhase: 2,
            duration: 0.12,
            ease: "power1.inOut",
          },
          0.58,
        );
        // 0.70-0.76: Hold Slide 03 fullscreen

        // Act 4 (0.76-0.88): Pull out of fullscreen to reveal titanium frame in 3D space
        timeline.to(
          state,
          {
            fullscreenBlend: 0,
            phonePosY: 0.02,
            phonePosZ: 0.04,
            phoneRotX: 0.04,
            phoneRotY: 0.22,
            phoneScale: 0.9,
            cameraY: 0.04,
            cameraZ: 4.75,
            cameraLookY: 0.02,
            duration: 0.12,
            ease: "power2.inOut",
          },
          0.76,
        );

        // Act 5 (0.88-1.00): Turn phone into sleek angled rest pose & gently dim OLED screen
        timeline.to(
          state,
          {
            phonePosY: -0.04,
            phonePosZ: 0,
            phoneRotX: 0.14,
            phoneRotY: 0.48,
            phoneScale: 0.84,
            phoneScreenBrightness: 0.18,
            cameraY: 0.06,
            cameraZ: 5.4,
            cameraLookY: 0.02,
            duration: 0.12,
            ease: "power2.in",
          },
          0.88,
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

  const stagePhaseLabel =
    stagePhase === "opening"
      ? deviceMode === "desktop"
        ? "展开中"
        : "入场中"
      : stagePhase === "fullscreen"
        ? "全屏展示"
        : deviceMode === "desktop"
          ? "收起中"
          : "退场中";

  return (
    <WebGLErrorBoundary fallback={staticFallback}>
      <section
        ref={trackRef}
        aria-labelledby="device-showcase-heading"
        data-showcase-mode="webgl-3d"
        data-showcase-device={deviceMode}
        data-showcase-phase={stagePhase}
        data-canvas-ready={canvasReady ? "true" : "false"}
        className={`relative w-full bg-[#04060a] ${
          deviceMode === "mobile" ? "h-[420vh]" : "h-[460vh]"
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
              <span className="h-3 w-px bg-white/15" aria-hidden="true" />
              <span className="text-[11px] font-medium text-white/75">{stagePhaseLabel}</span>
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
