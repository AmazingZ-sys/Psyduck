export interface DeviceStoryState {
  progress: number;
  // Laptop kinematics
  laptopLidAngle: number;
  laptopPosX: number;
  laptopPosY: number;
  laptopPosZ: number;
  laptopRotX: number;
  laptopRotY: number;
  laptopScale: number;
  // Screen blend: 0 = Project Overview, 1 = Architecture Telemetry, 2 = Secondary Showcase
  screenPhase: number;
  // Phone kinematics
  phonePosX: number;
  phonePosY: number;
  phonePosZ: number;
  phoneRotX: number;
  phoneRotY: number;
  phoneScale: number;
  phoneVisible: number;
  // Camera kinematics
  cameraX: number;
  cameraY: number;
  cameraZ: number;
  cameraLookX: number;
  cameraLookY: number;
  // Subtle pointer parallax target
  pointerX: number;
  pointerY: number;
}

export function createInitialStoryState(): DeviceStoryState {
  return {
    progress: 0,
    laptopLidAngle: Math.PI * 0.485,
    laptopPosX: 0,
    laptopPosY: -0.18,
    laptopPosZ: 0,
    laptopRotX: 0.24,
    laptopRotY: -0.34,
    laptopScale: 0.92,
    screenPhase: 0,
    phonePosX: 2.1,
    phonePosY: -2.8,
    phonePosZ: 0.45,
    phoneRotX: 0.2,
    phoneRotY: -0.85,
    phoneScale: 0.68,
    phoneVisible: 0,
    cameraX: 0,
    cameraY: 1.35,
    cameraZ: 6.35,
    cameraLookX: 0,
    cameraLookY: 0.14,
    pointerX: 0,
    pointerY: 0,
  };
}

export interface StoryChapter {
  index: string;
  eyebrow: string;
  title: string;
  description: string;
  targetProgress: number;
  screenLabel: string;
}

export const STORY_CHAPTERS: readonly StoryChapter[] = [
  {
    index: "01",
    eyebrow: "UNIBODY PRECISION",
    title: "悬浮登场，机身随滚动展开",
    description:
      "精密铝金属机身在暗室灯光中轻盈悬浮；随着滚动推进，铰链围绕轴线展开，摄像机自然推进至黄金观影视角。",
    targetProgress: 0.12,
    screenLabel: "Studio Standby",
  },
  {
    index: "02",
    eyebrow: "LIVE PRODUCT SCREEN",
    title: "屏幕内容与真实项目数据联动",
    description:
      "3D 显示面直接承载已审核发布的项目封面、角色范围与技术栈，滚动中平滑切换架构规格与可观测视图。",
    targetProgress: 0.48,
    screenLabel: "Architecture View",
  },
  {
    index: "03",
    eyebrow: "SEAMLESS HANDOFF",
    title: "滚动转场至钛金属移动设备",
    description:
      "笔记本退居侧景，倒角手机自下而上切入焦点，完整呈现桌面端与 390px 移动端的统一设计语言。",
    targetProgress: 0.78,
    screenLabel: "Mobile Responsive",
  },
  {
    index: "04",
    eyebrow: "DUAL-DEVICE SYNERGY",
    title: "双设备定格，自然衔接到作品集",
    description:
      "桌面与移动双端完成最终合镜并顺滑解除 Pin 固定，继续原生纵向滚动进入全部精选工程案例。",
    targetProgress: 0.96,
    screenLabel: "Dual-Device Lockup",
  },
] as const;

export function getChapterIndexForProgress(progress: number): number {
  if (progress < 0.3) return 0;
  if (progress < 0.62) return 1;
  if (progress < 0.86) return 2;
  return 3;
}
