export interface DeviceStoryState {
  progress: number;
  // Laptop kinematics (MacBook Pro 16" Space Black)
  laptopLidAngle: number;
  laptopPosX: number;
  laptopPosY: number;
  laptopPosZ: number;
  laptopRotX: number;
  laptopRotY: number;
  laptopScale: number;
  // Screen blend: 0 = Featured Case Overview, 1 = Fullscreen Architecture View, 2 = Secondary Case
  screenPhase: number;
  // Phone kinematics (iPhone 18 Pro Max 2026)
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
  cameraLookZ: number;
  // Subtle pointer parallax target
  pointerX: number;
  pointerY: number;
}

export function createInitialStoryState(): DeviceStoryState {
  return {
    progress: 0,
    laptopLidAngle: Math.PI * 0.494,
    laptopPosX: 0,
    laptopPosY: -0.26,
    laptopPosZ: 0,
    laptopRotX: 0.28,
    laptopRotY: -0.38,
    laptopScale: 0.92,
    screenPhase: 0,
    phonePosX: 0.25,
    phonePosY: -3.2,
    phonePosZ: 0.65,
    phoneRotX: 0.14,
    phoneRotY: Math.PI * 0.95,
    phoneScale: 0.82,
    phoneVisible: 0,
    cameraX: 0,
    cameraY: 1.28,
    cameraZ: 6.1,
    cameraLookX: 0,
    cameraLookY: 0.08,
    cameraLookZ: 0,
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
    eyebrow: "MACBOOK PRO 16 · SPACE BLACK",
    title: "全屏展开，深空黑铝金属机身登场",
    description:
      "随滚动直接平滑展开至全屏影院视口；精密 CNC 铝金属机身与全接口轮廓在暗室柔光中缓缓舒展。",
    targetProgress: 0.08,
    screenLabel: "MacBook Pro 展开",
  },
  {
    index: "02",
    eyebrow: "LIQUID RETINA XDR · FULLSCREEN DIVE",
    title: "推进至全屏视网膜画面，直览全栈架构",
    description:
      "开盖唤醒 Liquid Retina XDR 刘海屏并顺滑推近至全屏视野，完整呈现 WonderAI 流式引擎、PDF 单一事实源与多端架构。",
    targetProgress: 0.48,
    screenLabel: "全屏架构视窗",
  },
  {
    index: "03",
    eyebrow: "IPHONE 18 PRO MAX · CAMERA PLATEAU",
    title: "转场 iPhone 18 Pro Max，360° 洞察多端体验",
    description:
      "展示 2026 标志性全宽横向相机平台与 48MP 三摄光学系统，旋转切入 6.9 英寸超窄边框屏呈现 UniApp 3 与鸿蒙 NEXT 移动体验。",
    targetProgress: 0.76,
    screenLabel: "iPhone 18 Pro Max",
  },
  {
    index: "04",
    eyebrow: "APPLE ECOSYSTEM · DUAL LOCKUP",
    title: "双机合镜定格，自然衔接代表工程案例",
    description:
      "MacBook Pro 与 iPhone 18 Pro Max 完成生态合镜并顺滑释放全屏固定，无缝衔接下方精选全栈作品与架构细节。",
    targetProgress: 0.95,
    screenLabel: "双机生态合镜",
  },
] as const;

export function getChapterIndexForProgress(progress: number): number {
  if (progress < 0.3) return 0;
  if (progress < 0.62) return 1;
  if (progress < 0.86) return 2;
  return 3;
}
