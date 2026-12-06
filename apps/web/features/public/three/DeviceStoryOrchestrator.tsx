"use client";

import { type ComponentType, useEffect, useRef, useState } from "react";
import type { PublicProjectListItem } from "@/lib/server/public-api";
import type { DeviceStoryExperienceProps } from "./DeviceStoryExperience";
import { StaticDevicePoster } from "./StaticDevicePoster";
import type { ShowcaseDeviceMode } from "./story-state";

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
  const [deviceMode, setDeviceMode] = useState<ShowcaseDeviceMode | null>(null);
  const [fallbackReason, setFallbackReason] = useState<string>("STATIC PREVIEW");
  const [permanentlyDisabled, setPermanentlyDisabled] = useState(false);

  useEffect(() => {
    if (permanentlyDisabled) return;

    const desktopQuery = window.matchMedia("(min-width: 1024px)");
    const reducedQuery = window.matchMedia("(prefers-reduced-motion: reduce)");

    let cancelled = false;
    let loadStarted = false;
    let observer: IntersectionObserver | null = null;

    const syncDeviceMode = () => {
      setDeviceMode(desktopQuery.matches ? "desktop" : "mobile");
    };

    const evaluate = () => {
      syncDeviceMode();
      if (reducedQuery.matches) {
        setFallbackReason("REDUCED MOTION PREVIEW");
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

      const gateEl = gateRef.current;
      if (gateEl && gateEl.getBoundingClientRect().bottom < 0) {
        return;
      }

      loadStarted = true;
      import("./DeviceStoryExperience")
        .then((mod) => {
          if (cancelled || reducedQuery.matches) return;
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
          { rootMargin: "240px 0px" },
        );
        observer.observe(gateEl);
      }
    }

    const handleChange = () => {
      syncDeviceMode();
      if (!evaluate()) {
        observer?.disconnect();
      } else if (!loadStarted) {
        load3DChunk();
      }
    };

    desktopQuery.addEventListener("change", handleChange);
    reducedQuery.addEventListener("change", handleChange);

    return () => {
      cancelled = true;
      observer?.disconnect();
      desktopQuery.removeEventListener("change", handleChange);
      reducedQuery.removeEventListener("change", handleChange);
    };
  }, [permanentlyDisabled]);

  if (ExperienceComponent && deviceMode && !permanentlyDisabled) {
    return (
      <div ref={gateRef}>
        <ExperienceComponent
          deviceMode={deviceMode}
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
      <StaticDevicePoster
        projects={projects}
        ownerName={ownerName}
        deviceMode={deviceMode}
        modeLabel={fallbackReason}
      />
    </div>
  );
}
