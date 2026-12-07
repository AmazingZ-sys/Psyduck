import type { PublicProjectListItem } from "@/lib/server/public-api";

export type ShowcaseDeviceMode = "desktop" | "mobile";

export interface DeviceStoryState {
  progress: number;
  // Laptop kinematics (Desktop mode only)
  laptopLidAngle: number;
  laptopPosX: number;
  laptopPosY: number;
  laptopPosZ: number;
  laptopRotX: number;
  laptopRotY: number;
  laptopScale: number;
  // Phone kinematics (Mobile mode only)
  phonePosX: number;
  phonePosY: number;
  phonePosZ: number;
  phoneRotX: number;
  phoneRotY: number;
  phoneScale: number;
  // Shared screen blend: 0 -> slide 0, 1 -> slide 1, 2 -> slide 2
  screenPhase: number;
  // 0 = 3D hero studio view, 1 = true viewport-filling fullscreen display immersion
  fullscreenBlend: number;
  // Mobile phone OLED wake/sleep brightness (0..1)
  phoneScreenBrightness: number;
  // Camera kinematics
  cameraX: number;
  cameraY: number;
  cameraZ: number;
  cameraLookX: number;
  cameraLookY: number;
  cameraLookZ: number;
  // Subtle pointer parallax target (desktop mouse) & smoothed current values
  pointerX: number;
  pointerY: number;
  smoothPointerX: number;
  smoothPointerY: number;
}

export function createInitialStoryState(mode: ShowcaseDeviceMode): DeviceStoryState {
  if (mode === "mobile") {
    return {
      progress: 0,
      laptopLidAngle: 0,
      laptopPosX: 0,
      laptopPosY: 0,
      laptopPosZ: 0,
      laptopRotX: 0,
      laptopRotY: 0,
      laptopScale: 1,
      phonePosX: 0,
      phonePosY: 0.04,
      phonePosZ: 0,
      phoneRotX: 0.12,
      phoneRotY: -0.46,
      phoneScale: 0.86,
      screenPhase: 0,
      fullscreenBlend: 0,
      phoneScreenBrightness: 0.22,
      cameraX: 0,
      cameraY: 0.06,
      cameraZ: 5.3,
      cameraLookX: 0,
      cameraLookY: 0.02,
      cameraLookZ: 0,
      pointerX: 0,
      pointerY: 0,
      smoothPointerX: 0,
      smoothPointerY: 0,
    };
  }

  return {
    progress: 0,
    laptopLidAngle: Math.PI * 0.48,
    laptopPosX: 0,
    laptopPosY: -0.36,
    laptopPosZ: 0,
    laptopRotX: 0.24,
    laptopRotY: -0.32,
    laptopScale: 0.94,
    phonePosX: 0,
    phonePosY: 0,
    phonePosZ: 0,
    phoneRotX: 0,
    phoneRotY: 0,
    phoneScale: 1,
    screenPhase: 0,
    fullscreenBlend: 0,
    phoneScreenBrightness: 1,
    cameraX: 0,
    cameraY: 1.15,
    cameraZ: 5.45,
    cameraLookX: 0,
    cameraLookY: 0.14,
    cameraLookZ: 0,
    pointerX: 0,
    pointerY: 0,
    smoothPointerX: 0,
    smoothPointerY: 0,
  };
}

export interface ShowcaseSlide {
  index: string;
  label: string;
  targetProgress: number;
  project: PublicProjectListItem | null;
}

/**
 * Pick 3 showcase projects best suited for the current device form factor.
 * - Desktop: prioritizes PC/Web/Desktop flagship projects.
 * - Mobile: prioritizes Mobile (Android/iOS/HarmonyOS) & mini-game projects first.
 */
export function selectShowcaseProjects(
  projects: PublicProjectListItem[],
  mode: ShowcaseDeviceMode,
): [PublicProjectListItem | null, PublicProjectListItem | null, PublicProjectListItem | null] {
  if (projects.length === 0) return [null, null, null];

  if (mode === "mobile") {
    const preferredOrder = [
      "wondercv-mobile-app",
      "ordz-rush-game",
      "wondercv-ai-platform",
      "ordz-bitboy-web3",
      "bitboy-auto-android-bridge",
    ];
    const ranked = [...projects].sort((a, b) => {
      const ia = preferredOrder.indexOf(a.slug);
      const ib = preferredOrder.indexOf(b.slug);
      const ra = ia === -1 ? 999 : ia;
      const rb = ib === -1 ? 999 : ib;
      return ra - rb;
    });
    const p0 = ranked[0] ?? null;
    const p1 = ranked[1] ?? p0;
    const p2 = ranked[2] ?? p1;
    return [p0, p1, p2];
  }

  const preferredDesktop = [
    "wondercv-ai-platform",
    "b4fomo-desktop-nft",
    "ordz-rush-game",
    "ordz-bitboy-web3",
    "wechat-im-copilot",
  ];
  const ranked = [...projects].sort((a, b) => {
    const ia = preferredDesktop.indexOf(a.slug);
    const ib = preferredDesktop.indexOf(b.slug);
    const ra = ia === -1 ? 999 : ia;
    const rb = ib === -1 ? 999 : ib;
    return ra - rb;
  });
  const p0 = ranked[0] ?? null;
  const p1 = ranked[1] ?? p0;
  const p2 = ranked[2] ?? p1;
  return [p0, p1, p2];
}

const SHORT_PROJECT_LABELS: Record<string, string> = {
  "wondercv-ai-platform": "WonderCV AI",
  "wondercv-mobile-app": "WonderCV 多端",
  "b4fomo-desktop-nft": "B4fomo 桌面端",
  "ordz-bitboy-web3": "Ordz / BitBoy",
  "wechat-im-copilot": "微信 IM 助手",
  "ordz-rush-game": "Ordz Rush",
  "b4fomo-web-analytics": "B4fomo 行情端",
  "wondercv-hr-im-workspace": "HR 招聘与 IM",
  "bitboy-auto-android-bridge": "BitBoy Auto",
  "hefu-smart-construction": "荷福智筑大屏",
};

function shortProjectLabel(project: PublicProjectListItem | null, fallback: string): string {
  if (!project) return fallback;
  if (SHORT_PROJECT_LABELS[project.slug]) {
    return SHORT_PROJECT_LABELS[project.slug]!;
  }
  const trimmed = project.title.split(/[—–（(-]/)[0]?.trim() || project.title;
  return trimmed.length > 12 ? `${trimmed.slice(0, 12)}…` : trimmed;
}

export function buildShowcaseSlides(
  projects: PublicProjectListItem[],
  mode: ShowcaseDeviceMode,
): ShowcaseSlide[] {
  const [p0, p1, p2] = selectShowcaseProjects(projects, mode);
  return [
    {
      index: "01",
      label: shortProjectLabel(p0, "项目 01"),
      targetProgress: 0.34,
      project: p0,
    },
    {
      index: "02",
      label: shortProjectLabel(p1, "项目 02"),
      targetProgress: 0.54,
      project: p1,
    },
    {
      index: "03",
      label: shortProjectLabel(p2, "项目 03"),
      targetProgress: 0.73,
      project: p2,
    },
  ];
}

export function getSlideIndexForProgress(progress: number): number {
  if (progress < 0.44) return 0;
  if (progress < 0.64) return 1;
  return 2;
}

export type ShowcaseStagePhase = "opening" | "fullscreen" | "closing";

export function getShowcasePhaseForProgress(progress: number): ShowcaseStagePhase {
  if (progress < 0.27) return "opening";
  if (progress <= 0.78) return "fullscreen";
  return "closing";
}
