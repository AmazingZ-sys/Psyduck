"use client";

import { type ComponentType, useEffect, useRef, useState } from "react";
import type { PublicProjectListItem } from "@/lib/server/public-api";
import type { DeviceStoryExperienceProps } from "./DeviceStoryExperience";
import { StaticDevicePoster } from "./StaticDevicePoster";

interface DeviceStoryOrchestratorProps {
  projects: PublicProjectListItem[];
  ownerName: string;
}

function detectWebGL2Support(): boolean {
  if (typeof window === "undefined" || typeof document === "undefined") return false;
  try {
    const canvas = document.createElement("canvas");
    const gl = canvas.getContext("webgl2", {
      powerPreference: "high-performance",
      failIfMajorPerformanceCaveat: false,
    });
    if (!gl) return false;
    // Immediately release probe context to keep WebGL context count minimal.
    const loseExt = gl.getExtension("WEBGL_lose_context");
    loseExt?.loseContext();
    return true;
  } catch {
    return false;
  }
}

export function DeviceStoryOrchestrator({ projects, ownerName }: DeviceStoryOrchestratorProps) {
  const gateRef = useRef<HTMLDivElement | null>(null);
  const [ExperienceComponent, setExperienceComponent] =
    useState<ComponentType<DeviceStoryExperienceProps> | null>(null);
  const [fallbackReason, setFallbackReason] = useState<string>("RESPONSIVE STUDIO PREVIEW");
  const [permanentlyDisabled, setPermanentlyDisabled] = useState(false);

  useEffect(() => {
    if (permanentlyDisabled) return;

    const desktopQuery = window.matchMedia("(min-width: 1024px)");
    const reducedQuery = window.matchMedia("(prefers-reduced-motion: reduce)");

    let cancelled = false;
    let loadStarted = false;
    let observer: IntersectionObserver | null = null;

    const evaluate = () => {
      if (reducedQuery.matches) {
        setFallbackReason("REDUCED MOTION PREVIEW");
        setExperienceComponent(null);
        return false;
      }
      if (!desktopQuery.matches) {
        setFallbackReason("RESPONSIVE STUDIO PREVIEW");
        setExperienceComponent(null);
        return false;
      }
      if (!detectWebGL2Support()) {
        setFallbackReason("WEBGL FALLBACK PREVIEW");
        setExperienceComponent(null);
        return false;
      }
      return true;
    };

    const load3DChunk = () => {
      if (loadStarted || cancelled) return;
      if (!evaluate()) return;

      // Per docs/ANIMATION.md: do not swap in 3D if reader already scrolled past the section.
      const gateEl = gateRef.current;
      if (gateEl && gateEl.getBoundingClientRect().bottom < 0) {
        return;
      }

      loadStarted = true;
      import("./DeviceStoryExperience")
        .then((mod) => {
          if (cancelled) return;
          if (!desktopQuery.matches || reducedQuery.matches) return;
          setExperienceComponent(() => mod.default);
        })
        .catch(() => {
          if (cancelled) return;
          setPermanentlyDisabled(true);
          setFallbackReason("WEBGL FALLBACK PREVIEW");
        });
    };

    if (evaluate()) {
      const gateEl = gateRef.current;
      if (gateEl) {
        observer = new IntersectionObserver(
          (entries) => {
            if (entries.some((entry) => entry.isIntersecting)) {
              observer?.disconnect();
              load3DChunk();
            }
          },
          { rootMargin: "260px 0px" },
        );
        observer.observe(gateEl);
      }
    }

    const handlePreferenceChange = () => {
      if (!evaluate()) {
        observer?.disconnect();
      } else if (!loadStarted) {
        load3DChunk();
      }
    };

    desktopQuery.addEventListener("change", handlePreferenceChange);
    reducedQuery.addEventListener("change", handlePreferenceChange);

    return () => {
      cancelled = true;
      observer?.disconnect();
      desktopQuery.removeEventListener("change", handlePreferenceChange);
      reducedQuery.removeEventListener("change", handlePreferenceChange);
    };
  }, [permanentlyDisabled]);

  if (ExperienceComponent && !permanentlyDisabled) {
    return (
      <div ref={gateRef}>
        <ExperienceComponent
          projects={projects}
          ownerName={ownerName}
          onPermanentFailure={() => {
            setPermanentlyDisabled(true);
            setExperienceComponent(null);
            setFallbackReason("WEBGL FALLBACK PREVIEW");
          }}
        />
      </div>
    );
  }

  return (
    <div ref={gateRef}>
      <StaticDevicePoster projects={projects} ownerName={ownerName} modeLabel={fallbackReason} />
    </div>
  );
}
