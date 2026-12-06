import { inspectBody } from "@psyduck/contracts";
import type {
  PublicExperience,
  PublicPostDetail,
  PublicPostListItem,
  PublicProfile,
  PublicProjectDetail,
  PublicProjectListItem,
  PublicSettings,
  PublicSkill,
  PublicTaxonomy,
} from "@/lib/server/public-api";

export interface ResumeEducation {
  school: string;
  major: string;
  degree: string;
  period: string;
  location: string;
}

export interface ResumeStrength {
  index: string;
  title: string;
  description: string;
}

export const RESUME_META = {
  yearsExperience: "7+ 年",
  userScale: "千万级",
  availability: "在职 · 2～3 周内到岗",
  jobIntention: "全栈开发工程师（Web / Node.js / AI 应用方向）",
  phone: "137-0804-8443",
  email: "amazingzsys@gmail.com",
  location: "云南昆明",
} as const;

export const RESUME_EDUCATION: ResumeEducation = {
  school: "山西农业大学",
  major: "信息与计算科学",
  degree: "本科（全日制）",
  period: "2015.09 — 2019.06",
  location: "晋中",
};

export const RESUME_STRENGTHS: readonly ResumeStrength[] = [
  {
    index: "01",
    title: "7 年全栈与多端研发经验",
    description:
      "长期负责千万级用户产品核心链路，具备从需求拆解、接口与数据建模到容器化及 CI/CD 流水线交付的完整工程能力。",
  },
  {
    index: "02",
    title: "前端与跨端架构能力突出",
    description:
      "深耕 Vue 2/3、React、TypeScript、Rollup/Vite 与 Nuxt/Next SSR；主导 RN → UniApp 3 多端统一迁移，独立落地鸿蒙 NEXT 原生插件与商业化闭环。",
  },
  {
    index: "03",
    title: "扎实的 Node.js / Python / SQLite 闭环实战",
    description:
      "独立研发 Node.js Express 验签微服务、Electron + Node.js/SQLite3 分层桌面后端、Electron + Python（Flask/SocketIO/Gevent）双服务助手，并参与 WonderCV Python 接口与 Node.js PDF 导出服务重构。",
  },
  {
    index: "04",
    title: "AI Agent 工程化落地经验",
    description:
      "独立主导 WonderAI 智能体流式解析引擎、跨分片状态机、客户端 ReAct 串行工具调用闭环与多模态附件解析链路。",
  },
] as const;

export const RESUME_SETTINGS: PublicSettings = {
  siteName: "林志 · Full-Stack",
  siteDescription:
    "林志（全栈开发工程师 · Web / Node.js / AI 应用方向）的个人作品集与在线简历，涵盖千万级用户 AI 简历平台、多端跨平台架构、Electron 桌面全栈与密码学微服务实践。",
  defaultOgMedia: null,
  contactFormEnabled: true,
  publicLinks: [],
  navigation: [
    { path: "/", label: "首页" },
    { path: "/about", label: "关于" },
    { path: "/projects", label: "项目" },
    { path: "/blog", label: "博客" },
    { path: "/resume", label: "简历" },
    { path: "/contact", label: "联系" },
  ],
  siteIndexable: true,
};

export const RESUME_PROFILE: PublicProfile = {
  displayName: "林志",
  headline: "全栈开发工程师（Web / Node.js / AI 应用方向）",
  bio: [
    "7 年全栈与多端研发经验，长期负责千万级用户产品核心链路，具备从需求拆解、接口与数据建模到容器化及 CI/CD 流水线交付的完整工程能力。",
    "深耕 Vue 2/3、React、TypeScript、Next.js / Nuxt.js SSR、Rollup / Vite 及 Node.js / Python 全栈体系；独立主导过 WonderAI 智能体流式解析与 ReAct 客户端工具闭环、RN 至 UniApp 3 + 鸿蒙 NEXT 多端迁移、Electron + SQLite3 桌面端全栈交易平台、比特币密码学验签微服务以及 Electron + Python Sidecar 双服务桌面助手。",
  ].join("\n\n"),
  locationLabel: "云南昆明 · 在职，2～3 周内到岗",
  publicEmail: "amazingzsys@gmail.com",
  links: [],
  portrait: null,
  resumePdf: null,
  updatedAt: "2026-12-04T00:00:00.000Z",
};

export const RESUME_EXPERIENCES: PublicExperience[] = [
  {
    slug: "wondercv-beijing",
    organizationName: "北京超职科技有限公司（超级简历 WonderCV）",
    jobTitle: "前端开发工程师（全栈与多端研发） · 北京",
    startDate: "2020-08",
    endDate: "2026-06",
    sortOrder: 1,
    highlights: [
      "AI 智能体与主站全链路研发：主导 WonderAI 智能体 PC 与移动端流式交互及 ReAct 工具编排；参与管理后台（Flask）与 Agent 工具（Django/DRF）接口开发维护，负责编辑器、SSO 登录、直播 IM 及海外版 HyperCV 交付，推动下载转化率与付费率提升 30%+。",
      "渲染导出与工程基建：创建 Rollup 组件库与 Nuxt 2 PDF 渲染服务，参与 Node.js Puppeteer 导出服务升级与合并接口重构（导出提速 30%）；维护应用级 Dockerfile、Nginx 站点路由与单测卡口，配合 SEO 优化推动站内访问量提升 30%+。",
      "多端统一迁移与鸿蒙落地：主导移动端 RN → UniApp 3（Vue 3+TS）迁移，统一 iOS、Android、鸿蒙 NEXT 及小程序研发与 CI/CD 打包流程，使打包耗时由 30 分钟+缩短至 10 分钟内、多端维护成本降低 60%。",
      "桌面端、Web3 与系统级交付：担任 B4fomo 桌面端项目负责人完成 Electron + Node.js + SQLite3 交易系统；独立研发 Ordz Express 验签微服务及微信桌面端 IM 自动回复助手；主导 BitBoy 掌机（售出 2,000 台）产线 NFC/Kotlin 工具链与自动化出包流水线。",
    ],
  },
  {
    slug: "hefu-research-chengdu",
    organizationName: "成都电科荷福科技研究院（有限合伙）",
    jobTitle: "Web 前端开发工程师 · 成都",
    startDate: "2019-03",
    endDate: "2020-06",
    sortOrder: 2,
    highlights: [
      "参与智慧工地安全监测平台（荷福智筑）Web 端与移动端研发，基于 Vue.js、Element UI、ECharts 与高德地图 API 实现施工监测大屏、地图定位及风险告警推送。",
      "负责多端响应式布局、浏览器兼容性治理与前后端接口联调优化。",
    ],
  },
];

export const RESUME_SKILLS: PublicSkill[] = [
  {
    slug: "frontend-frameworks",
    name: "Vue 2/3 · React · TypeScript · ES6+",
    group: "前端技术",
    description:
      "深入掌握 JavaScript (ES6+)、Vue 2/3、HTML5/CSS3；熟练使用 TypeScript、React、Next.js、Nuxt.js 与 TailwindCSS。",
    sortOrder: 1,
  },
  {
    slug: "frontend-engineering",
    name: "Vite / Rollup / Webpack · Pinia / Redux",
    group: "前端技术",
    description:
      "具备共享组件库封装、复杂可视化编辑器、ECharts/Highcharts、Web Worker 离线程计算及 Vitest/Jest 单测经验。",
    sortOrder: 2,
  },
  {
    slug: "backend-nodejs",
    name: "Node.js（Express · Egg.js · Puppeteer · SSR）",
    group: "后端技术",
    description:
      "熟练构建 Node.js 微服务、SSR 服务端渲染、Puppeteer PDF 导出管线与 Electron IPC 分层 MVC 桌面后端。",
    sortOrder: 3,
  },
  {
    slug: "backend-python-protocols",
    name: "Python（Flask · SocketIO · Gevent · Django/DRF）",
    group: "后端技术",
    description:
      "熟悉 Python 接口与本地 Sidecar 服务开发；熟悉 RESTful API、SSE/WebSocket、Web Crypto AES-CBC、ECDSA/Taproot 验签与 JWT/OAuth 鉴权。",
    sortOrder: 4,
  },
  {
    slug: "database-sqlite-cloud",
    name: "SQLite3 · Firebase Firestore · 阿里云 OSS",
    group: "数据库及缓存",
    description:
      "熟练使用 SQLite3 进行关系表设计、外键级联、SQL 编写及自动化版本迁移；熟悉 Firestore 实时监听与 OSS STS 直传。",
    sortOrder: 5,
  },
  {
    slug: "database-cache-sql",
    name: "Redis · PostgreSQL · MySQL",
    group: "数据库及缓存",
    description: "了解 Redis 缓存刷新策略及 PostgreSQL / MySQL 常规业务数据建模与查询开发。",
    sortOrder: 6,
  },
  {
    slug: "cross-platform-clients",
    name: "UniApp 3 · Electron · 鸿蒙 NEXT · RN · 小程序",
    group: "工程化与部署",
    description:
      "熟练驾驭 UniApp 3、Electron、React Native、微信小程序及鸿蒙 NEXT（ArkTS/UTS）多端架构与商业化落地。",
    sortOrder: 7,
  },
  {
    slug: "devops-cicd",
    name: "Docker · Nginx · GitHub Actions · Fastlane · PyInstaller",
    group: "工程化与部署",
    description:
      "熟悉应用级 Dockerfile 编写排错、Nginx 站点路由配置，结合 GitHub Actions、Fastlane、Electron 自动更新与 PyInstaller 交付。",
    sortOrder: 8,
  },
  {
    slug: "ai-agent-orchestration",
    name: "AI Agent 流式编排与 ReAct 工具闭环",
    group: "系统设计及其他能力",
    description:
      "具备原生 fetch + ReadableStream 断行缓冲解析、跨分片状态机、客户端串行工具队列与多模态附件链路设计经验。",
    sortOrder: 9,
  },
  {
    slug: "native-bridge-patching",
    name: "跨端 JSBridge · patch-package · Kotlin sysfs",
    group: "系统设计及其他能力",
    description:
      "具备双向 WebView JSBridge、第三方 SDK 源码级改造（patch-package）及 Android Kotlin sysfs 硬件接口桥接实战经验。",
    sortOrder: 10,
  },
];

export const RESUME_PROJECT_CATEGORIES: PublicTaxonomy[] = [
  {
    slug: "ai-fullstack",
    label: "AI 与全栈平台",
    description: "AI Agent 流式编排、SSR/PDF 渲染导出、B 端招聘工作台与数据可视化平台",
    scope: "project",
  },
  {
    slug: "mobile-cross-platform",
    label: "移动端与跨端应用",
    description: "Android / iOS / 鸿蒙 NEXT / 小程序统一架构、原生流式插件与移动端自动化桥接",
    scope: "project",
  },
  {
    slug: "games-interactive",
    label: "互动游戏与创意实验",
    description: "Phaser 3 像素闯关小游戏、手柄硬件适配与 WebView 链游积分交互",
    scope: "project",
  },
  {
    slug: "desktop-automation",
    label: "桌面端与双服务架构",
    description: "Electron 分层桌面架构、SQLite 迁移与 Python Sidecar 进程编排",
    scope: "project",
  },
  {
    slug: "web3-hardware",
    label: "Web3 与硬件生态",
    description: "密码学验签微服务、多钱包鉴权、实时行情分析与掌机产线工具链",
    scope: "project",
  },
];

export const RESUME_PROJECT_DETAILS: PublicProjectDetail[] = [
  {
    slug: "wondercv-ai-platform",
    title: "超级简历 WonderCV — AI 智能体、SSR 与 PDF 导出平台",
    summary:
      "服务千万级用户的 AI 简历平台（含国内主站、海外版 HyperCV、HR 端及多端生态），覆盖 WonderAI 流式对话改写、可视化排版、单一事实源 PDF 导出及高转化商业化链路。",
    role: "核心全栈与多端研发",
    period: "2020.08 — 2026.06",
    stack: [
      "Vue 2/3",
      "React",
      "TypeScript",
      "Next.js",
      "Nuxt.js",
      "Rollup",
      "Node.js",
      "Egg.js",
      "Puppeteer",
      "Python Django/Flask",
      "Docker / Nginx",
    ],
    featured: true,
    cover: null,
    categories: [RESUME_PROJECT_CATEGORIES[0]!],
    tags: [
      { slug: "ai-agent", label: "AI Agent", description: null, scope: "project" },
      { slug: "ssr-pdf", label: "SSR / PDF", description: null, scope: "project" },
      { slug: "fullstack", label: "千万级用户", description: null, scope: "project" },
    ],
    publishedAt: "2026-06-01T00:00:00.000Z",
    updatedAt: "2026-12-04T00:00:00.000Z",
    context:
      "超级简历 WonderCV 面向千万级校招、社招与留学求职者及海外 HyperCV 市场，同时维护 PC 编辑器、SEO SSR 门户、海外版 Next.js 站点及服务端无头 PDF 导出集群。随着 AI 智能体改写与高保真导出需求高速增长，平台面临流式协议边界撕裂、在线编辑与 PDF 导出排版分叉以及海外版防爬安全导出等核心工程挑战。",
    responsibilities: [
      "WonderAI 流式引擎与 ReAct 工具闭环：基于原生 fetch + ReadableStream 设计断行缓冲 SSE 解析器及跨分片状态机（createMarkerStreamTransformer），解决流式分片撕裂标记问题；实现客户端串行工具队列联动 CVReader/CVEditor 同步画布并回传二段 SSE 续写，配套 10+ 种生成式 UI 卡片及 OSS STS 附件解析。",
      "编辑与 PDF 导出“单一事实源”重构：创建 Rollup 共享组件库（cv-frontend-ui，输出 UMD/ESM/CSS 与 16 套标题模板）及 Nuxt 2 PDF 渲染服务消除排版分叉；完成 cv-pdf-converter Puppeteer 10→21 升级、setRequestInterception 白名单 Referer 修复防盗链，并重构 /pdf/v1/combine-cv 合并导出与 CentOS OpenJDK 8 容器环境。",
      "Python 后台与 AI 工具接口开发：参与管理后台（Flask + SQLAlchemy）及 AI 服务（Django + DRF）部分接口开发，实现反馈工单查询/邮件短信通知、智能客服 FAQ 排序与缓存刷新，以及 WonderAI 简历读写落库校验与解析配置接口。",
      "HyperCV 安全导出与容器化：在 Next.js getServerSideProps 通过 Node fs 内联样式渲染，基于浏览器 Web Crypto API（AES-CBC）实现密文解密、脚本清洗及离屏 iframe 防爬导出；独立编写 Node 18 Alpine + OSS 同步 Dockerfile，并补充 18+ 项 Vitest/Jest 单测与 Nginx 站点路由。",
    ],
    architecture:
      "前端以 Rollup 产出的 cv-frontend-ui 作为 PC 编辑器画布与 Nuxt 2 PDF 渲染服务的单一事实源，下游由 Egg.js + Puppeteer 21 集群统一渲染并支持多份 PDF 合并导出；WonderAI 在客户端构建流式 SSE 缓冲 + Marker 跨分片状态机 + 串行 ReAct 工具执行队列，经由后端简历工具接口实现画布实时回写与二段续写；海外版 HyperCV 通过 Next.js SSR 样式内联与 Web Crypto AES-CBC 沙箱解密保障防爬导出安全。",
    challenges: [
      "SSE 流式传输中自定义标记与 JSON 工具指令常在任意字节边界被截断，需通过跨分片状态机与缓冲窗口确保标记零丢失、UI 零闪烁。",
      "在线可视化编辑与服务端无头 PDF 导出历史上各自维护模板，通过 Rollup 共享组件库与 Nuxt 2 专用渲染服务彻底统一排版基线，并通过请求拦截白名单修复防盗链资源加载问题。",
      "海外版 SSR 简历页存在未授权抓取风险，通过服务端密文下发 + 浏览器原生 Web Crypto AES-CBC 解密 + 离屏 iframe 沙箱清洗实现安全导出。",
    ],
    outcomes: [
      "主导简历下载链路与 AI 交互迭代，推动平台下载转化率与付费率提升 30%+。",
      "Puppeteer 升级与合并导出服务重构使 PDF 导出整体提速 30%，导出效果与浏览器预览高度一致。",
      "配合 Nuxt SSR 与百度/小红书/Bing SEO 优化，推动站内自然访问量提升 30%+。",
    ],
    links: [
      { label: "超级简历官网", url: "https://www.wondercv.com" },
      { label: "移动端 H5", url: "https://m.wondercv.com" },
      { label: "HR 招聘端", url: "https://hr.wondercv.com" },
      { label: "海外版 HyperCV", url: "https://hypercv.co" },
    ],
    videos: [],
    body: null,
    gallery: [],
    seo: {
      metaTitle: "超级简历 WonderCV — AI 智能体与多端全栈架构案例 · 林志",
      metaDescription:
        "千万级用户 AI 简历平台 WonderAI 流式引擎、Rollup/Nuxt PDF 单一事实源导出与 HyperCV 安全导出工程复盘。",
      ogImage: null,
      indexPolicy: "index",
    },
  },
  {
    slug: "wondercv-mobile-app",
    title: "超级简历移动端多端应用（Android / iOS / 鸿蒙 NEXT / 小程序）",
    summary:
      "覆盖 Android、iOS、鸿蒙 NEXT、多平台小程序与移动 H5 的统一移动研发体系，主导从 React Native 向 UniApp 3（Vue 3 + TS）架构迁移，并落地原生流式请求插件、Apple IAP 内购与鸿蒙 UTS 商业化能力。",
    role: "移动端多端架构与核心研发",
    period: "2020.08 — 2026.06",
    stack: [
      "UniApp 3",
      "Vue 3.5",
      "TypeScript",
      "Pinia",
      "React Native",
      "Android Java / Gradle",
      "iOS Objective-C / StoreKit",
      "鸿蒙 NEXT / UTS",
      "微信小程序",
      "WebView JSBridge",
    ],
    featured: true,
    cover: null,
    categories: [RESUME_PROJECT_CATEGORIES[1]!],
    tags: [
      { slug: "android-ios", label: "Android / iOS", description: null, scope: "project" },
      { slug: "uniapp3", label: "UniApp 3", description: null, scope: "project" },
      { slug: "harmonyos-next", label: "鸿蒙 NEXT", description: null, scope: "project" },
    ],
    publishedAt: "2026-05-20T00:00:00.000Z",
    updatedAt: "2026-12-04T00:00:00.000Z",
    context:
      "超级简历移动端早期并行维护 React Native 0.62 双端 App（com.wondercv v3.9.0，含简历编辑/导出、职位投递、网易云信 IM、扫码登录与 Fastlane 发布）、10 个独立平台小程序以及移动 H5，存在技术栈割裂、原生构建耗时长（30 分钟+）且难以快速覆盖纯血鸿蒙 NEXT 的痛点。需构建一套高复用、原生体验一致的新一代跨端架构。",
    responsibilities: [
      "React Native → UniApp 3 多端统一迁移：主导由 RN 0.62 协同迁移至 UniApp 3 + Vue 3.5 + TypeScript 5.8 + Vite 5 + Pinia 架构，延续 com.wondercv 包名演进至 v4.3.3 并新增鸿蒙 NEXT 应用（com.hmy.wondercv），同步统一微信/抖音/QQ 等多平台小程序及分包体系（auth-pkg、26 页 career-assistant）。",
      "Android / iOS 原生流式请求插件与移动端 WonderAI：针对移动端大模型 SSE 流式交互，集成并调试 Android（HttpURLConnection / Gradle 模块）与 iOS（NSURLSessionDataDelegate / DCUniModule）原生流式插件 StreamRequestModule；在小程序与鸿蒙端通过 enableChunked + 手写 1–4 字节 UTF-8 增量解码器及 AbortControllerPolyfill 实现四端一致的 WonderAI 流式对话与 ReAct 工具调用。",
      "iOS / Android / 鸿蒙商业化与原生基建：独立封装 iOS Apple StoreKit IAP 支付管理类（覆盖 25 个 SKU 与掉单自动恢复）；落地 iOS AdServices（ASA）/ ATT IDFA 与 Android OAID / 小红书多端广告归因上报；独立编写 337 行鸿蒙 ArkTS/UTS 原生插件（harmony-wechat）接入微信支付/登录与华为账号一键登录（AccountKit）；沉淀 Android Gradle、Xcode Archive（自定义基座与签名 Profile）及 DevEco Studio HAP 离线打包发布文档。",
      "H5 ↔ App ↔ 小程序跨端互联：维护移动端主 H5 与合规版 H5（含 2023 初代 AI 写简历助手），自研兼容老版 RN 与新版 UniApp 的双向 WebView JSBridge（landing-page-bridge.js），打通扫码登录、扫码进群、群聊分享及 H5 唤端/拉起小程序完整跳转链路。",
    ],
    architecture:
      "以 UniApp 3 + Vue 3.5 + TypeScript 为统一业务核心层，向下通过条件编译（APP-PLUS / APP-HARMONY / H5 / MP-*）桥接各端原生能力：Android 与 iOS 接入自定义 StreamRequestModule 原生插件、StoreKit IAP、AdServices/OAID 归因与 GrowingIO 埋点；鸿蒙 NEXT 通过 ArkTS/UTS 原生插件直连微信开放 SDK 与华为 AccountKit；WebView 业务页经由统一双向 JSBridge 与宿主 App/小程序无感通信。",
    challenges: [
      "App、微信小程序、抖音小程序与鸿蒙 NEXT 在流式 HTTP、TextDecoder 及 globalThis 权限上差异极大，通过统一 StreamRequest 抽象类 + 原生流式模块 + 手写 UTF-8 字节流解码器彻底抹平多端差异。",
      "iOS 真机微信支付、Apple IAP 25 个商品 SKU 掉单恢复与自定义基座证书配置链路复杂，通过完整状态机兜底与标准化三端离线打包流程保障发布零事故。",
      "迁移过渡期需同时兼容线上老版 RN App 与新版 UniApp 的 H5 活动页唤端协议，通过双向 JSBridge 协议探测实现平滑兼容升级。",
    ],
    outcomes: [
      "成功将 Android、iOS、鸿蒙 NEXT 及多平台小程序统一收敛至单一代码库，正式包打包耗时从 30 分钟+缩短至 10 分钟内。",
      "构建与发布效率提升至少 50%，多端日常研发与维护成本降低 60%。",
      "完整跑通 Android / iOS / 鸿蒙三端 WonderAI 流式体验、Apple IAP 商业化及多端广告归因闭环。",
    ],
    links: [
      { label: "移动端 H5 入口", url: "https://m.wondercv.com" },
      { label: "超级简历官网", url: "https://www.wondercv.com" },
    ],
    videos: [],
    body: null,
    gallery: [],
    seo: {
      metaTitle: "超级简历移动端多端架构（Android / iOS / 鸿蒙 NEXT）· 林志",
      metaDescription:
        "React Native 向 UniApp 3 迁移实践，涵盖 Android/iOS 原生流式插件、Apple IAP、鸿蒙 UTS 插件与跨端 WebView JSBridge。",
      ogImage: null,
      indexPolicy: "index",
    },
  },
  {
    slug: "ordz-rush-game",
    title: "Ordz Rush — Phaser 3 横版动作闯关小游戏（Web3 / 掌机手柄）",
    summary:
      "面向比特币 Ordinals 链游社区与 BitBoy 硬件掌机独立主导开发的复古像素横版平台跳跃小游戏，支持 22 个字符矩阵关卡、HTML5 Gamepad 实体手柄操控、RN WebView 积分回传及单关 CLI 打包。",
    role: "核心主导开发（96%+ 代码贡献）",
    period: "2023.11 — 2024.11",
    stack: [
      "Phaser 3.70",
      "Arcade Physics",
      "JavaScript (ES6+)",
      "HTML5 Gamepad API",
      "React Native WebView Bridge",
      "Webpack 5",
      "Node.js CLI",
    ],
    featured: true,
    cover: null,
    categories: [RESUME_PROJECT_CATEGORIES[2]!],
    tags: [
      { slug: "phaser3", label: "Phaser 3", description: null, scope: "project" },
      { slug: "gamepad-api", label: "手柄适配", description: null, scope: "project" },
      { slug: "mini-game", label: "像素小游戏", description: null, scope: "project" },
    ],
    publishedAt: "2024-11-20T00:00:00.000Z",
    updatedAt: "2026-12-04T00:00:00.000Z",
    context:
      "Ordz Games 赛季玩法与自研 BitBoy One Android 硬件掌机需要一款体积轻量、支持像素级清晰渲染、同时适配桌面浏览器与掌机物理十字键/ABXY 按键的复古横版闯关游戏，并能将局内金币得分实时回传宿主 App 与链上赛季排行榜。",
    responsibilities: [
      "游戏引擎架构与四阶段场景状态机：基于 Phaser 3.70（pixelArt + roundPixels 像素防模糊渲染）与 Arcade 物理重力引擎，独立主导实现 PreloadScene → LevelTransitionScene → MainScene → VictoryScene 完整生命周期与镜头平滑跟随。",
      "22 关 ASCII 字符矩阵地图与实体系统：设计二维字符地图解析器，动态生成平台（Platform）、金币（Coin）、静态火焰（FireBlock）及横向/纵向/下落多模式动态火焰机关（MoveFireBlock）；实现时间衰减计分规则（每过 1 秒金币分值递减）与实时 HUD 面板（SCORE / COINS / WORLD / TIME）。",
      "多端输入抽象与掌机实体手柄深度调优：封装 Inputs / GameInputs 统一输入层，兼容键盘、外部虚拟按钮 API（movePlayer / stopPlayer）及 HTML5 Gamepad API 硬件手柄；修复游戏加载期间手柄热连接造成的按键丢失，并引入墙体碰撞节流防抖（blocked.left/right）消除贴墙跳跃卡顿。",
      "RN WebView 积分桥接与单关 CLI 打包器：通过 window.ReactNativeWebView.postMessage 实时向宿主 App 推送积分事件；基于 Node.js prompt 与 Webpack 5（独立抽离 phaser vendor chunk）编写交互式脚本 buildPrompt.js，支持输入关卡号自动生成单关独立构建产物以适配链上铭文与赛季发布。",
    ],
    architecture:
      "应用以 Phaser 3.70 Canvas/WebGL 自适应视口为运行时核心，关卡数据通过轻量级 ASCII 字符矩阵与配置表解耦，运行时动态组装静态碰撞组与动态物理精灵；输入层同时监听键盘、HTML5 Gamepad API 与宿主注入控制方法，并通过 ReactNativeWebView.postMessage 与外层 BitBoy/Ordz 社区完成分数上报与音频控制。",
    challenges: [
      "BitBoy 掌机在页面加载过程中手柄可能已完成连接，导致仅依赖 connected 事件时按键无响应，通过在按键 up/down 回调兜底绑定 gamepad 引用彻底解决。",
      "高速横版跳跃中贴墙移动极易因物理碰撞抖动卡住，通过针对左右 blocked 状态的时间窗防抖机制显著改善实体按键操控手感。",
      "比特币 Ordinals 铭刻与赛季活动需按单关独立发布并严格控制包体体积，通过自研 Node.js CLI 关卡切换脚本与 Webpack 5 vendor 拆包提升发布效率。",
    ],
    outcomes: [
      "独立主导交付 22 个完整关卡、像素音频动效与双端（Web / BitBoy 掌机）可玩的横版闯关小游戏。",
      "成功接入 Ordz Games 赛季玩法与 BitBoy 掌机 WebView 积分链路，成为社区代表性链游作品之一。",
    ],
    links: [
      { label: "Ordz Games 社区", url: "https://www.ordz.games" },
      { label: "BitBoy Games", url: "https://www.bitboy.games" },
    ],
    videos: [],
    body: null,
    gallery: [],
    seo: {
      metaTitle: "Ordz Rush — Phaser 3 横版动作闯关小游戏案例 · 林志",
      metaDescription:
        "基于 Phaser 3.70、Arcade 物理引擎、22 关 ASCII 地图、HTML5 Gamepad 掌机手柄适配与 RN WebView 桥接的横版小游戏工程复盘。",
      ogImage: null,
      indexPolicy: "index",
    },
  },
  {
    slug: "b4fomo-desktop-nft",
    title: "B4fomo 桌面端 NFT 自动化交易与资产管理平台",
    summary:
      "担任项目负责人交付的跨平台桌面全栈工具，支持多市场实时扫货、自动挂单、定时批量 Mint、巨鲸跟单与多钱包自动化调度。",
    role: "桌面端项目负责人（全栈架构）",
    period: "2022.06 — 2023.03",
    stack: [
      "Electron 19",
      "Node.js",
      "SQLite3",
      "React 17",
      "Redux",
      "Firebase Firestore",
      "ethers.js",
      "@opensea/seaport-js",
      "node-schedule",
      "electron-updater",
    ],
    featured: true,
    cover: null,
    categories: [RESUME_PROJECT_CATEGORIES[3]!],
    tags: [
      { slug: "electron", label: "Electron", description: null, scope: "project" },
      { slug: "sqlite3", label: "SQLite3", description: null, scope: "project" },
      { slug: "seaport-patch", label: "SDK 源码改造", description: null, scope: "project" },
    ],
    publishedAt: "2023-03-20T00:00:00.000Z",
    updatedAt: "2026-12-04T00:00:00.000Z",
    context:
      "面向 NFT 高频交易场景，传统纯 Web 应用在私钥安全托管、多钱包并发签名、本地持久化策略任务与高频实时行情聚合上存在显著局限。B4fomo 桌面端以跨平台 Electron 客户端形态构建完整的本地全栈交易引擎。",
    responsibilities: [
      "Node.js 本地分层后端与 SQLite3 迁移引擎：在 Electron 主进程构建 IPC 网关 → Actions 路由 → Controller → SQLite3 DAO 分层架构；设计 robots、collections、nfts、mint_records 4 张外键级联表，并实现基于 PRAGMA table_info 自省的版本化增量迁移，保证客户端升级数据无损演进。",
      "浏览器扩展集成与安全防重放登录：基于 BrowserView 构建多标签壳并手写 CRX3 Protobuf 解析器加载内嵌 MetaMask；设计外部签名 + 剪贴板 ethers.utils.verifyMessage 公钥恢复 + 5 分钟防重放登录及 b4fomoDesktop:// 协议唤醒，集成 electron-updater 多端自动更新。",
      "源码改造 Seaport SDK 与多市场扫货闭环：通过 patch-package 扩展 @opensea/seaport-js 支持私钥无头 EIP-712 签名与批量出价；监听 Firestore 实时流并做 5 秒去重与最低价归并，结合并发锁直调合约扫货并自动检测 setApprovalForAll 授权重挂。",
      "批量任务与钱包工具链：基于 node-schedule 实现定时批量 Mint、BIP-39 HD 批量钱包派生、批量转账与巨鲸跟单交易重放。",
    ],
    architecture:
      "桌面端严格隔离渲染进程（React 17 + Redux + 多标签 BrowserView）与主进程 Node.js 本地服务层（IPC Gateway → Actions → Controller → SQLite3 DAO + node-schedule 调度器）。外部实时挂单经 Firebase Firestore 推送进入 5 秒去重与最低价归并通道，再由并发锁控制的 Seaport/ethers.js 执行引擎完成无头签名与链上交互。",
    challenges: [
      "桌面客户端跨多版本自动升级时，本地 SQLite3 表结构演进不能丢失用户已配置的策略机器人与交易记录，通过 PRAGMA table_info 自省增量迁移彻底解决。",
      "Electron 原生不支持直接解析带头部的 Chrome CRX3 扩展包，通过手写 CRX3 Protobuf 解析器解包并加载内嵌 MetaMask。",
      "官方 @opensea/seaport-js 强依赖浏览器钱包交互弹窗，通过 patch-package 源码级改造扩展无头私钥 EIP-712 签名与批量出价。",
    ],
    outcomes: [
      "以项目负责人身份完整交付跨平台桌面交易客户端、自动更新分发链路及无损本地数据库演进方案。",
      "实现 Firestore 高频挂单 5 秒去重归并、并发锁直调扫货及自动授权重挂全链路自动化。",
    ],
    links: [{ label: "B4fomo 官网", url: "https://www.b4fomo.io" }],
    videos: [],
    body: null,
    gallery: [],
    seo: {
      metaTitle: "B4fomo 桌面端 NFT 自动化交易平台架构案例 · 林志",
      metaDescription:
        "Electron + Node.js + SQLite3 分层桌面后端、CRX3 解析与 Seaport SDK 源码改造工程实践。",
      ogImage: null,
      indexPolicy: "index",
    },
  },
  {
    slug: "ordz-bitboy-web3",
    title: "Ordz Games / BitBoy 生态平台与密码学验签服务",
    summary:
      "比特币 Ordinals 游戏社区及自研 Android Web3 掌机（BitBoy One，售出 2,000 台）全链路平台，涵盖独立 Express 密码学验签微服务、18 域运营后台、RetroArch 定制移植与产线 NFC/Kotlin 工具链。",
    role: "核心全栈与系统工具链工程师",
    period: "2023.05 — 2025.05",
    stack: [
      "Node.js",
      "Express",
      "bitcore-lib",
      "bitcoinjs-lib",
      "tiny-secp256k1",
      "Vue 3",
      "Pinia",
      "Element Plus",
      "React Native",
      "Android Kotlin",
      "RetroArch / JNI",
      "Docker",
    ],
    featured: true,
    cover: null,
    categories: [RESUME_PROJECT_CATEGORIES[4]!],
    tags: [
      { slug: "cryptography", label: "ECDSA / Taproot", description: null, scope: "project" },
      { slug: "android-kotlin", label: "Kotlin / NFC", description: null, scope: "project" },
      { slug: "vue3", label: "Vue 3", description: null, scope: "project" },
    ],
    publishedAt: "2025-05-15T00:00:00.000Z",
    updatedAt: "2026-12-04T00:00:00.000Z",
    context:
      "Ordz Games 构建比特币 Ordinals 链游生态，并推出自研 Android 硬件掌机 BitBoy One（售出 2,000 台）。项目同时跨越比特币多钱包密码学验签、多域游戏运营后台、Web3 回合制 PvP 对战、RetroArch 定制模拟器手机版移植以及硬件工厂产线 NFC 烧录与系统级硬件通信。",
    responsibilities: [
      "独立 Node.js Express 密码学验签微服务：从 0 编写运行于容器网络的 Express 验签服务（业务代码 100% 独立完成），实现 /verify-signature（bitcore-lib UniSat Compact ECDSA 公钥恢复比对，兼容 bitcoinjs-message Xverse）及 /verify-address（bitcoinjs-lib + tiny-secp256k1 Taproot P2TR 地址派生校验），支持代理真实 IP 审计日志。",
      "多钱包防重放鉴权体系：前端统一抽象 UniSat、Xverse、OKX、Gate、Bitget、Leather 六大比特币钱包及 EVM/Solana 绑定，构造加盐混淆 nonce_token 与后端验签服务形成防重放登录闭环；负责 PvP 对战轮询判定与入场签名流程。",
      "Vue 3 多域运营后台：核心开发覆盖 18 个运营域的 Vue 3 + Pinia 后台（赛季配置、游戏管理、空投抽奖、运营看板），基于 JWT Claims 动态过滤敏感权限路由。",
      "掌机产线工具链、系统适配与容器化出包：独立开发产线 NFC 烧录 App（NDEF 写入 → CPUID 扫码 → 回读校验 → 冲突入库）及 Kotlin DeviceCommunicationModule（读写 Linux sysfs 与 ContentProvider IPC）；参与定制桌面/应用商店与 RetroArch 模拟器按键重映射及手机版移植，编写 Docker 自动编译、apksigner 签名、注册与 OSS 上传流水线。",
    ],
    architecture:
      "安全边界采用独立容器化 Node.js Express 验签微服务，屏蔽不同比特币钱包签名格式差异；运营端由 Vue 3 + Pinia 构成 18 域 RBAC 后台；硬件端通过 React Native + Android Kotlin 原生模块直连 Linux sysfs 与 ContentProvider，配合产线 NFC 烧录 App、定制 RetroArch 及 Docker 自动构建签名流水线形成端到端硬件交付体系。",
    challenges: [
      "六大比特币钱包在 Compact ECDSA、BIP-322 及 Taproot P2TR 地址派生上实现差异明显，需在独立验签服务中做精确的公钥恢复与地址校验兼容。",
      "硬件掌机产线烧录需要保证每台设备 NFC NDEF 身份、CPUID 扫码与回读数据绝对一致且防止重复冲突入库。",
      "Android 掌机手柄、设备状态与系统底层节点交互需通过 Kotlin 原生模块读写 Linux sysfs 并桥接至 React Native 业务层。",
    ],
    outcomes: [
      "独立交付运行于容器网络的比特币密码学验签微服务，稳定支撑六大比特币钱包及 EVM/Solana 绑定鉴权。",
      "完整交付覆盖 18 个运营域的 Vue 3 后台、PvP 链游前端与 RetroArch 手机版 Docker 自动出包流水线。",
      "产线 NFC 烧录工具链与 Kotlin 硬件桥接模块成功支撑 BitBoy One 掌机 2,000 台量产与交付。",
    ],
    links: [
      { label: "Ordz Games", url: "https://www.ordz.games" },
      { label: "BitBoy Games", url: "https://www.bitboy.games" },
    ],
    videos: [],
    body: null,
    gallery: [],
    seo: {
      metaTitle: "Ordz Games / BitBoy Web3 掌机生态与密码学验签服务 · 林志",
      metaDescription:
        "Node.js Express 比特币 ECDSA/Taproot 验签微服务、18 域 Vue 3 运营后台与 BitBoy 掌机 Kotlin/NFC 产线工具链实践。",
      ogImage: null,
      indexPolicy: "index",
    },
  },
  {
    slug: "wechat-im-copilot",
    title: "微信桌面端 IM 实时消息与指令自动回复助手",
    summary:
      "公司立项调研并独立研发的 Windows 桌面侧边栏助手，采用 Electron 与 Python（Flask/SocketIO/Gevent）双服务 Sidecar 架构，实现实时监听、增量同步及指令自动回复。",
    role: "独立全栈研发（Electron + Python）",
    period: "2025.03 — 2025.06",
    stack: [
      "Electron 34",
      "electron-vite",
      "Vue 3.5",
      "Element Plus",
      "Python 3",
      "Flask",
      "Flask-SocketIO",
      "Gevent",
      "PyInstaller",
      "Socket.IO",
    ],
    featured: true,
    cover: null,
    categories: [RESUME_PROJECT_CATEGORIES[3]!],
    tags: [
      { slug: "python-sidecar", label: "Python Sidecar", description: null, scope: "project" },
      { slug: "electron-34", label: "Electron 34", description: null, scope: "project" },
      { slug: "socketio", label: "Socket.IO", description: null, scope: "project" },
    ],
    publishedAt: "2025-06-18T00:00:00.000Z",
    updatedAt: "2026-12-04T00:00:00.000Z",
    context:
      "针对高频社群与客户运营场景中需要实时感知桌面端微信消息并快速执行行情检索/指令回复的痛点，公司立项调研并由本人独立完成从架构设计到单文件分发的 Windows 桌面侧边栏助手。",
    responsibilities: [
      "Python 异步双服务 Sidecar 架构：基于 Flask + Flask-SocketIO + Gevent WSGIServer 独立开发本地 HTTP/WebSocket 服务，解决 Windows 多线程 COM 套间初始化（pythoncom.CoInitialize）冲突并实现 SIGINT/SIGTERM 优雅停机。",
      "双服务进程编排与单文件分发：在守护线程编排集成开源本地数据库实时同步服务，支持密钥初始化与定时增量库合并；通过 PyInstaller（main.spec）将 Python 运行时及动态库打包为单文件随客户端分发。",
      "Electron 子进程管控与窗口自适应停靠：主进程实现 Python Sidecar 拉起、/health 探针检测与退出时进程树回收（taskkill /F /T），结合 get-windows 与 DPI 缩放实现侧边栏紧贴微信窗口右侧伴随移动。",
      "实时去重监听与指令自动回复闭环：服务端对捕获消息执行 MD5 去重后经 Socket.IO 推送；前端增量解析 /search_token 等指令，经 Electron IPC 代理查询外部行情接口格式化并自动回发，结合 electron-store 支持快捷回复。",
    ],
    architecture:
      "客户端由 Electron 34（electron-vite + Vue 3.5 + Element Plus）负责窗口停靠、IPC 外部代理与子进程生命周期管控；底层拉起 PyInstaller 打包的单文件 Python Sidecar（Flask + Flask-SocketIO + Gevent WSGIServer + 守护线程增量数据库同步），通过 /health 健康检查就绪后建立低延迟 Socket.IO 双向事件通道。",
    challenges: [
      "Gevent 协程与 Windows 多线程调用底层 COM 接口时易触发套间初始化冲突，通过显式管理 pythoncom.CoInitialize 隔离与信号优雅停机解决。",
      "Electron 退出时若未回收子进程树会导致后台孤儿服务占用端口与数据库锁，通过在主进程生命周期挂载 taskkill /F /T 进程树清理保证零残留。",
      "Windows 多显示器高 DPI 缩放下侧边栏停靠坐标容易偏移，结合 get-windows 窗口句柄跟踪与缩放因子换算实现丝滑伴随停靠。",
    ],
    outcomes: [
      "独立完成 Electron + Python 双服务 Sidecar 架构验证与完整桌面安装包交付，无需目标机器预装 Python 环境。",
      "实现消息 MD5 去重实时推送、/search_token 等指令自动查询格式化回发与快捷回复闭环。",
    ],
    links: [],
    videos: [],
    body: null,
    gallery: [],
    seo: {
      metaTitle: "微信桌面端 IM 实时消息与指令自动回复助手 · 林志",
      metaDescription:
        "Electron 34 + Python Flask/SocketIO/Gevent 双服务 Sidecar 架构、PyInstaller 单文件分发与窗口伴随停靠工程复盘。",
      ogImage: null,
      indexPolicy: "index",
    },
  },
  {
    slug: "b4fomo-web-analytics",
    title: "B4fomo Web NFT 实时行情平台与 Chrome MV3 快捷插件",
    summary:
      "面向 NFT 资产发现与交易决策的 Web 数据聚合平台及浏览器扩展插件，基于 Firebase Firestore 实时流与 Web Worker 离线程聚合消除高频图表卡顿，支撑 Listing、Trades、Trending 与批量出价。",
    role: "核心前端开发工程师",
    period: "2022.01 — 2023.02",
    stack: [
      "React 17",
      "Redux",
      "Vue 2",
      "Web Worker",
      "Highcharts",
      "ECharts",
      "Firebase Firestore",
      "Chrome Extension MV3",
      "ethers.js",
    ],
    featured: true,
    cover: null,
    categories: [RESUME_PROJECT_CATEGORIES[4]!],
    tags: [
      { slug: "web-worker", label: "Web Worker", description: null, scope: "project" },
      { slug: "data-viz", label: "高频可视化", description: null, scope: "project" },
      { slug: "chrome-mv3", label: "Chrome MV3", description: null, scope: "project" },
    ],
    publishedAt: "2023-02-15T00:00:00.000Z",
    updatedAt: "2026-12-04T00:00:00.000Z",
    context:
      "B4fomo Web 端面向 NFT 交易员提供实时挂单（Listing）、成交（Trades）、热门榜单（Trending）和出价（Bid）分析能力，项目从 Vue 2 初版演进至 React 17 重构版，并配套研发 Chrome Extension MV3 快捷扫货插件。",
    responsibilities: [
      "Web Worker 离线程高频数据聚合：针对 Firebase Firestore 持续推送的实时交易流，通过 worker-loader 将 10M–60D 多时间粒度成交量、均价及 Top 5% / Top 25% / Common 稀有度散点计算剥离至 Web Worker，主线程仅承担 Highcharts / ECharts 增量重绘。",
      "核心行情与交易模块共建：负责 Trending 榜单多维筛选与触底加载、Collection 详情、Bid 批量出价弹窗及多市场跳转，并构建 /bot-login 页面与 B4fomo 桌面客户端完成签名登录联动。",
      "Chrome MV3 快捷扫货扩展：参与 b4fomo-frontend-plugin 浏览器扩展开发，实现 Popup 面板 Gas 预设配置与本地存储管理，辅助用户在 OpenSea 等市场快速发起交易。",
    ],
    architecture:
      "前端订阅 Firebase Firestore 实时快照通道，高频原始成交事件经由独立 Web Worker 线程完成时间分桶与稀有度分层聚合后回传主线程渲染 Highcharts/ECharts 图表；配套 Chrome MV3 扩展共享账号配置与钱包签名能力。",
    challenges: [
      "热门 NFT 集合发售期每秒产生大量挂单与成交流，主线程实时聚合易造成图表与交互掉帧，引入 Web Worker 离线程计算彻底解放渲染主线程。",
      "多交易市场数据结构差异大，通过统一标准化的资产数据适配层与可复用表格/筛选组件提升跨版本迭代效率。",
    ],
    outcomes: [
      "完成从 Vue 2 初版到 React 17 高性能行情平台的平滑迭代，高频交易图表保持丝滑交互。",
      "同步交付 Chrome MV3 浏览器扩展及与桌面端打通的安全签名登录链路。",
    ],
    links: [{ label: "B4fomo 官网", url: "https://www.b4fomo.io" }],
    videos: [],
    body: null,
    gallery: [],
    seo: {
      metaTitle: "B4fomo Web NFT 实时行情平台与 Chrome MV3 插件 · 林志",
      metaDescription:
        "基于 React、Firebase Firestore、Web Worker 离线程聚合与 Highcharts/ECharts 的高频 NFT 行情平台与 MV3 插件实践。",
      ogImage: null,
      indexPolicy: "index",
    },
  },
  {
    slug: "wondercv-hr-im-workspace",
    title: "超级简历 HR 招聘工作台、直播 IM 与跨端 SSO 登录中心",
    summary:
      "覆盖超级简历 B 端 HR 招聘端、招聘直播间实时聊天、B/C 端网易云信 IM、搜简历小程序以及全站跨端统一 SSO 登录中心的综合业务体系。",
    role: "核心前端开发工程师",
    period: "2020.09 — 2026.05",
    stack: [
      "Vue 2",
      "Vuex",
      "Element UI",
      "网易云信 NIM SDK",
      "Taro 2",
      "SSO / OAuth",
      "腾讯验证码 JSBridge",
    ],
    featured: false,
    cover: null,
    categories: [RESUME_PROJECT_CATEGORIES[0]!],
    tags: [
      { slug: "im-realtime", label: "实时 IM", description: null, scope: "project" },
      { slug: "sso-auth", label: "跨端 SSO", description: null, scope: "project" },
      { slug: "b2b-hr", label: "B 端工作台", description: null, scope: "project" },
    ],
    publishedAt: "2025-10-10T00:00:00.000Z",
    updatedAt: "2026-12-04T00:00:00.000Z",
    context:
      "超级简历不仅服务 C 端求职者，还为企业招聘方提供 B 端 HR 工作台（hr.wondercv.com）、搜简历微信小程序以及跨全站 PC/Mobile/App 复用的统一 SSO 登录中心，需要打通企业与求职者之间的实时沟通和统一账号身份闭环。",
    responsibilities: [
      "B 端 HR 工作台与招聘直播间：在 hr-frontend-pc（390 次个人提交）参与核心招聘流、职位发布管理及招聘直播间实时互动开发，保障高并发宣讲会场景稳定运行。",
      "网易云信 IM 求职沟通闭环：基于网易云信 NIM SDK 参与 B 端与 C 端群聊、单聊、简历分享与消息展示功能开发，完善消息状态同步与异常重连体验。",
      "跨端统一 SSO 登录中心与小程序认证重构：参与 wondercv-auth-frontend（pc/ + mobile/ 双端）研发，在腾讯验证码页面同时兼容 window.ReactNativeWebView、window.uni、window.webUni 三套跨端桥接协议，并重构 B/C 端微信小程序扫码登录、账号绑定与授权回调流程。",
    ],
    architecture:
      "统一 SSO 鉴权中心通过多端适配页面与桥接协议向下服务 Web、H5、App 及小程序；B 端 HR 工作台与 C 端通过网易云信 NIM 建立实时消息通道，结合 Taro B 端小程序满足移动化筛选与沟通场景。",
    challenges: [
      "验证码与登录回调需在浏览器、React Native、UniApp 与微信小程序多宿主中保持一致交互，通过统一协议嗅探桥接层避免重复维护。",
      "招聘直播宣讲与群聊峰值消息密集，需做好消息队列节流、未读数同步与断网重连兜底。",
    ],
    outcomes: [
      "稳定支撑超级简历 B 端企业招聘、直播互动与跨端统一登录体系多年高频迭代。",
      "显著提升 Web、App、小程序多端扫码登录与账号绑定的一致性与稳定性。",
    ],
    links: [
      { label: "HR 招聘端", url: "https://hr.wondercv.com" },
      { label: "超级简历官网", url: "https://www.wondercv.com" },
    ],
    videos: [],
    body: null,
    gallery: [],
    seo: {
      metaTitle: "超级简历 HR 招聘工作台、直播 IM 与跨端 SSO 登录中心 · 林志",
      metaDescription:
        "B 端 HR 招聘工作台、网易云信实时 IM、Taro 小程序与多端统一 SSO 登录桥接工程实践。",
      ogImage: null,
      indexPolicy: "index",
    },
  },
  {
    slug: "bitboy-auto-android-bridge",
    title: "BitBoy Auto — Android 无障碍自动化引擎与自研 WebView JSBridge",
    summary:
      "独立研发的 Android 无障碍自动化工具 App，采用 Auto.js 原生脚本引擎 + Vue 2 WebView 混合架构，通过拦截 Android WebChromeClient 控制台消息自研轻量双向 JSBridge 协议。",
    role: "独立研发（100% 独立完成）",
    period: "2025.02 — 2025.03",
    stack: [
      "Android Auto.js",
      "Vue 2",
      "WebView JSBridge",
      "WebChromeClient",
      "UI Automator XML",
      "JavaScript",
    ],
    featured: false,
    cover: null,
    categories: [RESUME_PROJECT_CATEGORIES[1]!],
    tags: [
      { slug: "android-auto", label: "Android 自动化", description: null, scope: "project" },
      { slug: "jsbridge", label: "自研 JSBridge", description: null, scope: "project" },
    ],
    publishedAt: "2025-03-10T00:00:00.000Z",
    updatedAt: "2026-12-04T00:00:00.000Z",
    context:
      "在 Android 设备上开展社区运营与自动化测试调研时，需要一套既能使用现代 Vue 界面配置任务参数、又能可靠调用底层 Android 无障碍服务（AccessibilityService）执行脚本与安全中止的轻量混合客户端。",
    responsibilities: [
      "自研 WebChromeClient 双向 JSBridge：在 Auto.js 原生入口（main.js）中拦截 Android WebChromeClient.onConsoleMessage，解析自定义 jsbridge:// 指令并调度原生脚本，再通过 webview.evaluateJavascript 异步回传执行状态至 Vue 页面。",
      "混合架构界面与脚本调度中心：基于 Vue 2 搭建可视化任务面板、菜单管理、消息脚本配置及全局脚本启停控制台，实现前端页面与本地脚本模块解耦。",
      "控件树解析与安全生命周期管理：结合 Android UI 控件树（XML dump）精准定位交互节点，配套实现全局一键停止所有后台自动化脚本机制，避免误触与资源滞留。",
    ],
    architecture:
      "采用“Vue 2 可视化前端壳 + 自研 jsbridge:// 控制台协议层 + Auto.js Android 无障碍执行引擎”三层混合架构，前端打包资源随脚本引擎内嵌离线运行，无需额外服务端即可完成本地编排与回调。",
    challenges: [
      "Auto.js 内置 WebView 缺乏开箱即用的复杂异步双向通信框架，通过拦截 onConsoleMessage 协议帧 + evaluateJavascript 回调映射构建出稳定、低侵入的自研 JSBridge。",
      "Android 机型与目标 App 界面版本差异大，通过节点结构化 dump 与容错等待策略提升脚本执行稳定性。",
    ],
    outcomes: [
      "100% 独立完成从自定义 JSBridge 协议到可视化脚本管理 App 的完整工程落地。",
      "沉淀了可复用的 Android WebView 混合通信与无障碍任务调度方案。",
    ],
    links: [],
    videos: [],
    body: null,
    gallery: [],
    seo: {
      metaTitle: "BitBoy Auto — Android 无障碍自动化与自研 JSBridge · 林志",
      metaDescription:
        "基于 Auto.js、Vue 2 与 Android WebChromeClient 拦截自研双向 JSBridge 的移动端自动化工具实践。",
      ogImage: null,
      indexPolicy: "index",
    },
  },
  {
    slug: "hefu-smart-construction",
    title: "荷福智筑 — 智慧工地安全监测大屏与多端告警平台",
    summary:
      "面向施工现场安全管理的 Web 监测大屏与移动端平台，围绕深基坑、高支模、塔吊等关键传感器数据实现地图定位、实时图表分析与多级风险告警推送。",
    role: "Web 前端开发工程师",
    period: "2019.03 — 2020.06",
    stack: ["Vue.js", "Element UI", "ECharts", "高德地图 API", "Bootstrap", "jQuery", "响应式布局"],
    featured: false,
    cover: null,
    categories: [RESUME_PROJECT_CATEGORIES[0]!],
    tags: [
      { slug: "echarts", label: "数据大屏", description: null, scope: "project" },
      { slug: "amap", label: "高德地图", description: null, scope: "project" },
    ],
    publishedAt: "2020-06-01T00:00:00.000Z",
    updatedAt: "2026-12-04T00:00:00.000Z",
    context:
      "成都电科荷福科技研究院智慧工地安全管理项目，旨在通过物联网设备持续采集、分析与预测深基坑、高支模、塔吊等高危施工点位数据，在监测大屏与移动端实时呈现异常告警并推送至安全管理人员。",
    responsibilities: [
      "监测大屏与地图可视化开发：基于 Vue.js、Element UI、ECharts 与高德地图 API 实现工地全局监测大屏、设备点位地图标注、传感器实时曲线图与风险告警列表。",
      "Web 与移动端多分辨率适配：根据设计稿高质量还原界面，系统性解决主流浏览器兼容性问题与大屏/PC/移动端多分辨率响应式布局。",
      "实时数据刷新与联调优化：与后端团队完成监测数据接口联调、异常格式兜底及定时刷新策略优化，提升现场安全人员值守与排查效率。",
    ],
    architecture:
      "采用前后端分离架构，前端围绕高德地图空间点位视图与 ECharts 多维时序图表联动展示工地各监测子系统状态，支持告警分级高亮与详情钻取。",
    challenges: [
      "工地指挥室大屏、办公 PC 与现场移动设备分辨率跨度极大，通过精细化栅格与图表自适应重绘保障全场景可读性。",
      "多路传感器并发定时刷新容易引发图表重绘卡顿，通过按需增量更新与防抖重渲染维持页面流畅。",
    ],
    outcomes: [
      "完成智慧工地安全监测平台 Web 端、大屏端及移动端核心模块交付与持续维护。",
      "显著提升平台在多浏览器与多分辨率施工值守环境下的可用性与稳定性。",
    ],
    links: [],
    videos: [],
    body: null,
    gallery: [],
    seo: {
      metaTitle: "荷福智筑智慧工地安全监测大屏与多端告警平台 · 林志",
      metaDescription:
        "基于 Vue.js、Element UI、ECharts 与高德地图 API 的智慧工地监测大屏与风险告警可视化平台实践。",
      ogImage: null,
      indexPolicy: "index",
    },
  },
];

export const RESUME_PROJECTS: PublicProjectListItem[] = RESUME_PROJECT_DETAILS.map(
  ({
    slug,
    title,
    summary,
    role,
    period,
    stack,
    featured,
    cover,
    categories,
    tags,
    publishedAt,
  }) => ({
    slug,
    title,
    summary,
    role,
    period,
    stack,
    featured,
    cover,
    categories,
    tags,
    publishedAt,
  }),
);

export const RESUME_POST_CATEGORIES: PublicTaxonomy[] = [
  {
    slug: "ai-engineering",
    label: "AI 工程化",
    description: "AI Agent 流式协议解析、状态机与工具编排实践",
    scope: "post",
  },
  {
    slug: "desktop-architecture",
    label: "桌面端与全栈架构",
    description: "Electron 分层架构、SQLite 数据演进与多进程管控",
    scope: "post",
  },
  {
    slug: "security-crypto",
    label: "密码学与鉴权",
    description: "比特币多钱包验签、ECDSA 公钥恢复与防重放安全设计",
    scope: "post",
  },
];

export const RESUME_POST_TAGS: PublicTaxonomy[] = [
  { slug: "sse-stream", label: "SSE 流式解析", description: null, scope: "post" },
  { slug: "react-agent", label: "ReAct Agent", description: null, scope: "post" },
  { slug: "electron", label: "Electron", description: null, scope: "post" },
  { slug: "sqlite3", label: "SQLite3", description: null, scope: "post" },
  { slug: "bitcoin", label: "Bitcoin / Taproot", description: null, scope: "post" },
];

const RESUME_AUTHOR = {
  displayName: RESUME_PROFILE.displayName,
  headline: RESUME_PROFILE.headline,
  portrait: null,
};

function buildPostDetail(input: {
  slug: string;
  title: string;
  summary: string;
  featured: boolean;
  publishedAt: string;
  updatedAt: string;
  categories: PublicTaxonomy[];
  tags: PublicTaxonomy[];
  body: Record<string, unknown>;
}): PublicPostDetail {
  const inspected = inspectBody(input.body);
  return {
    slug: input.slug,
    title: input.title,
    summary: input.summary,
    featured: input.featured,
    readingMinutes: inspected?.readingMinutes ?? 6,
    cover: null,
    categories: input.categories,
    tags: input.tags,
    author: RESUME_AUTHOR,
    publishedAt: input.publishedAt,
    updatedAt: input.updatedAt,
    body: input.body,
    headings: inspected?.headings ?? [],
    seo: {
      metaTitle: `${input.title} · 林志技术博客`,
      metaDescription: input.summary,
      ogImage: null,
      indexPolicy: "index",
    },
  };
}

export const RESUME_POST_DETAILS: PublicPostDetail[] = [
  buildPostDetail({
    slug: "wonderai-streaming-react-engine",
    title: "WonderAI 流式解析引擎：跨分片状态机与客户端 ReAct 工具闭环实践",
    summary:
      "拆解在千万级用户 AI 简历编辑器中，如何通过原生 ReadableStream 断行缓冲、跨分片状态机与串行工具队列解决标记撕裂、画布联动与二段 SSE 续写。",
    featured: true,
    publishedAt: "2026-04-12T08:00:00.000Z",
    updatedAt: "2026-12-04T00:00:00.000Z",
    categories: [RESUME_POST_CATEGORIES[0]!],
    tags: [RESUME_POST_TAGS[0]!, RESUME_POST_TAGS[1]!],
    body: {
      type: "doc",
      content: [
        {
          type: "heading",
          attrs: { level: 2 },
          content: [{ type: "text", text: "为什么流式 Agent 不能简单按 chunk 正则替换" }],
        },
        {
          type: "paragraph",
          content: [
            {
              type: "text",
              text: "在 WonderAI 对话改写场景中，服务端通过 SSE 连续吐出正文 Markdown、结构化工具调用指令以及 10+ 种生成式 UI 卡片标记。由于网络分包和底层 UTF-8 字节边界完全不可控，一个控制标记（如工具载荷或卡片边界）极易被拆散在两个甚至三个 TCP 分片中。直接对单次 chunk 做正则匹配会导致标记泄露到对话气泡，或引发 JSON 解析崩溃。",
            },
          ],
        },
        {
          type: "heading",
          attrs: { level: 2 },
          content: [{ type: "text", text: "跨分片状态机与安全尾巴窗口" }],
        },
        {
          type: "paragraph",
          content: [
            {
              type: "text",
              text: "我们在原生 fetch + ReadableStream 上先建立断行缓冲 SSE 解码层（兼容小程序与鸿蒙 NEXT 手写增量 UTF-8 解码），再接入 createMarkerStreamTransformer 状态机：当尾部出现疑似标记前缀时将其保留在 pending 缓冲区，直到下一个 chunk 补全并明确判定为普通文本或合法标记后再向下游派发。",
            },
          ],
        },
        {
          type: "codeBlock",
          attrs: { language: "typescript" },
          content: [
            {
              type: "text",
              text: `export function createMarkerStreamTransformer(openTag: string, closeTag: string) {
  let buffer = "";
  let inMarker = false;

  return new TransformStream<string, { type: "text" | "marker"; value: string }>({
    transform(chunk, controller) {
      buffer += chunk;
      while (buffer.length > 0) {
        if (!inMarker) {
          const idx = buffer.indexOf(openTag);
          if (idx === -1) {
            const safeLen = Math.max(0, buffer.length - (openTag.length - 1));
            if (safeLen > 0) {
              controller.enqueue({ type: "text", value: buffer.slice(0, safeLen) });
              buffer = buffer.slice(safeLen);
            }
            break;
          }
          if (idx > 0) controller.enqueue({ type: "text", value: buffer.slice(0, idx) });
          buffer = buffer.slice(idx + openTag.length);
          inMarker = true;
        } else {
          const endIdx = buffer.indexOf(closeTag);
          if (endIdx === -1) break;
          controller.enqueue({ type: "marker", value: buffer.slice(0, endIdx) });
          buffer = buffer.slice(endIdx + closeTag.length);
          inMarker = false;
        }
      }
    },
  });
}`,
            },
          ],
        },
        {
          type: "heading",
          attrs: { level: 2 },
          content: [{ type: "text", text: "客户端串行 ReAct 工具队列与画布同步" }],
        },
        {
          type: "bulletList",
          content: [
            {
              type: "listItem",
              content: [
                {
                  type: "paragraph",
                  content: [
                    {
                      type: "text",
                      text: "所有模型发起的简历读写动作（CVReader / CVEditor）进入客户端串行队列依次执行，避免并发修改造成画布状态竞态。",
                    },
                  ],
                },
              ],
            },
            {
              type: "listItem",
              content: [
                {
                  type: "paragraph",
                  content: [
                    {
                      type: "text",
                      text: "工具执行结果与 Django/DRF 落库校验结果打包回传服务端，自动触发二段 SSE 续写，完成端到端 ReAct 推理闭环。",
                    },
                  ],
                },
              ],
            },
          ],
        },
      ],
    },
  }),
  buildPostDetail({
    slug: "electron-sqlite-incremental-migration",
    title: "Electron + SQLite3 分层桌面架构与 PRAGMA 增量迁移实践",
    summary:
      "总结 B4fomo 桌面端交易平台在 Electron 主进程落地 IPC 网关、SQLite3 外键级联建模与 PRAGMA table_info 版本化无损升级的工程设计。",
    featured: false,
    publishedAt: "2025-11-18T08:00:00.000Z",
    updatedAt: "2026-12-04T00:00:00.000Z",
    categories: [RESUME_POST_CATEGORIES[1]!],
    tags: [RESUME_POST_TAGS[2]!, RESUME_POST_TAGS[3]!],
    body: {
      type: "doc",
      content: [
        {
          type: "heading",
          attrs: { level: 2 },
          content: [{ type: "text", text: "桌面端主进程的分层边界" }],
        },
        {
          type: "paragraph",
          content: [
            {
              type: "text",
              text: "桌面应用随着业务增长极易演变为把数据库 SQL、钱包签名和窗口操作混杂在 ipcMain 回调中的意大利面代码。在 B4fomo 中，我们在 Electron 主进程明确拆分 IPC 网关 → Actions 路由 → Controller → SQLite3 DAO 四层，确保渲染进程仅通过受控白名单通道与本地服务通信。",
            },
          ],
        },
        {
          type: "heading",
          attrs: { level: 2 },
          content: [{ type: "text", text: "基于 PRAGMA table_info 的自省增量迁移" }],
        },
        {
          type: "paragraph",
          content: [
            {
              type: "text",
              text: "用户机器上的客户端可能跨多个版本跳跃升级（例如从 v1.1 直接通过 electron-updater 升级至 v1.5）。通过对 robots、collections、nfts、mint_records 四张外键级联表执行 PRAGMA table_info 自省并按顺序执行幂等事务迁移，可以彻底避免重复加列报错与本地历史策略数据丢失。",
            },
          ],
        },
        {
          type: "codeBlock",
          attrs: { language: "typescript" },
          content: [
            {
              type: "text",
              text: `export async function ensureColumnExists(
  db: SQLiteExecutor,
  table: string,
  column: string,
  columnDef: string,
) {
  const columns = await db.all<{ name: string }>(\`PRAGMA table_info(\${table})\`);
  if (columns.some((col) => col.name === column)) {
    return false;
  }
  await db.exec(\`ALTER TABLE \${table} ADD COLUMN \${column} \${columnDef}\`);
  return true;
}`,
            },
          ],
        },
      ],
    },
  }),
  buildPostDetail({
    slug: "bitcoin-multi-wallet-signature-verification",
    title: "比特币多钱包统一鉴权：ECDSA 公钥恢复与 Taproot P2TR 验签微服务设计",
    summary:
      "复盘 Ordz Games 独立 Express 密码学验签微服务，如何兼容 UniSat、Xverse、OKX 等六大比特币钱包并完成 Taproot P2TR 地址派生校验与防重放登录闭环。",
    featured: false,
    publishedAt: "2025-07-08T08:00:00.000Z",
    updatedAt: "2026-12-04T00:00:00.000Z",
    categories: [RESUME_POST_CATEGORIES[2]!],
    tags: [RESUME_POST_TAGS[4]!],
    body: {
      type: "doc",
      content: [
        {
          type: "heading",
          attrs: { level: 2 },
          content: [{ type: "text", text: "多比特币钱包的签名格式碎片化问题" }],
        },
        {
          type: "paragraph",
          content: [
            {
              type: "text",
              text: "在 Ordinals 生态中，用户同时使用 UniSat、Xverse、OKX、Gate、Bitget 与 Leather 六大钱包，涉及 Legacy、Nested SegWit、Native SegWit 以及 Taproot（P2TR）多种地址类型。前端对各钱包能力做统一适配器抽象，并将密码学验证下沉至独立容器网络的 Node.js Express 验签微服务。",
            },
          ],
        },
        {
          type: "heading",
          attrs: { level: 2 },
          content: [{ type: "text", text: "核心校验链路：公钥恢复 + Taproot P2TR 派生" }],
        },
        {
          type: "bulletList",
          content: [
            {
              type: "listItem",
              content: [
                {
                  type: "paragraph",
                  content: [
                    {
                      type: "text",
                      text: "/verify-signature：基于 bitcore-lib 执行 UniSat Compact ECDSA 公钥恢复比对，并兼容 bitcoinjs-message 的 Xverse 签名格式。",
                    },
                  ],
                },
              ],
            },
            {
              type: "listItem",
              content: [
                {
                  type: "paragraph",
                  content: [
                    {
                      type: "text",
                      text: "/verify-address：基于 bitcoinjs-lib + tiny-secp256k1 从公钥重新派生 Taproot P2TR 地址并严格比对，杜绝伪造地址冒用。",
                    },
                  ],
                },
              ],
            },
            {
              type: "listItem",
              content: [
                {
                  type: "paragraph",
                  content: [
                    {
                      type: "text",
                      text: "结合前端构造的加盐混淆 nonce_token 与代理真实 IP 审计日志，形成完整的防重放登录鉴权闭环。",
                    },
                  ],
                },
              ],
            },
          ],
        },
      ],
    },
  }),
];

export const RESUME_POSTS: PublicPostListItem[] = RESUME_POST_DETAILS.map(
  ({
    slug,
    title,
    summary,
    featured,
    readingMinutes,
    cover,
    categories,
    tags,
    author,
    publishedAt,
  }) => ({
    slug,
    title,
    summary,
    featured,
    readingMinutes,
    cover,
    categories,
    tags,
    author,
    publishedAt,
  }),
);

export function getResumeProjectBySlug(slug: string): PublicProjectDetail | null {
  return RESUME_PROJECT_DETAILS.find((item) => item.slug === slug) ?? null;
}

export function getResumePostBySlug(slug: string): PublicPostDetail | null {
  return RESUME_POST_DETAILS.find((item) => item.slug === slug) ?? null;
}

export function getResumeRelatedPosts(slug: string, limit = 3): PublicPostListItem[] {
  return RESUME_POSTS.filter((item) => item.slug !== slug).slice(0, limit);
}

export function filterResumeProjects(options?: {
  category?: string;
  featured?: boolean;
  page?: number;
  pageSize?: number;
}) {
  const page = options?.page ?? 1;
  const pageSize = options?.pageSize ?? 9;
  let items = [...RESUME_PROJECTS];
  if (options?.category) {
    items = items.filter((p) => p.categories.some((c) => c.slug === options.category));
  }
  if (options?.featured !== undefined) {
    items = items.filter((p) => p.featured === options.featured);
  }
  const total = items.length;
  const start = (page - 1) * pageSize;
  return {
    data: items.slice(start, start + pageSize),
    pagination: { page, pageSize, total },
    degraded: false,
  };
}

export function filterResumePosts(options?: {
  category?: string;
  tag?: string;
  featured?: boolean;
  page?: number;
  pageSize?: number;
}) {
  const page = options?.page ?? 1;
  const pageSize = options?.pageSize ?? 9;
  let items = [...RESUME_POSTS];
  if (options?.category) {
    items = items.filter((p) => p.categories.some((c) => c.slug === options.category));
  }
  if (options?.tag) {
    items = items.filter((p) => p.tags.some((t) => t.slug === options.tag));
  }
  if (options?.featured !== undefined) {
    items = items.filter((p) => p.featured === options.featured);
  }
  const total = items.length;
  const start = (page - 1) * pageSize;
  return {
    data: items.slice(start, start + pageSize),
    pagination: { page, pageSize, total },
    degraded: false,
  };
}
