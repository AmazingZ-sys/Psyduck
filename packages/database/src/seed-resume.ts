import { existsSync } from "node:fs";
import { loadEnvFile } from "node:process";
import { pathToFileURL } from "node:url";
import { and, desc, eq } from "drizzle-orm";
import { createDatabase, type Database, type DatabaseClient } from "./client.js";
import {
  contentEntries,
  contentRevisions,
  contentSeo,
  revisionTaxonomies,
  type ContentKind,
} from "./schema/content.js";

export interface SeedResumeResult {
  upserted: number;
}

interface UpsertEntryInput {
  kind: ContentKind;
  scope?: string;
  slug: string;
  title: string;
  summary?: string | null;
  bodyJson?: Record<string, unknown> | null;
  payload: Record<string, unknown>;
  sortOrder?: number;
  isFeatured?: boolean;
  authorEntryId?: string | null;
  taxonomyEntryIds?: string[];
  seo?: {
    metaTitle?: string | null;
    metaDescription?: string | null;
    indexPolicy?: "index" | "noindex";
  };
}

async function upsertPublishedEntry(
  tx: Parameters<Parameters<Database["transaction"]>[0]>[0],
  input: UpsertEntryInput,
): Promise<string> {
  const scope = input.scope ?? "";
  const now = new Date();

  const existing = await tx
    .select({
      id: contentEntries.id,
      version: contentEntries.version,
      firstPublishedAt: contentEntries.firstPublishedAt,
    })
    .from(contentEntries)
    .where(
      and(
        eq(contentEntries.kind, input.kind),
        eq(contentEntries.scope, scope),
        eq(contentEntries.slug, input.slug),
      ),
    )
    .limit(1);

  let entryId: string;
  let nextRevisionNumber = 1;
  let nextVersion = 1;
  let firstPublishedAt = now;

  if (existing.length === 0) {
    const [created] = await tx
      .insert(contentEntries)
      .values({
        kind: input.kind,
        scope,
        slug: input.slug,
        version: 1,
      })
      .returning({ id: contentEntries.id });
    entryId = created.id;
  } else {
    entryId = existing[0].id;
    nextVersion = existing[0].version + 1;
    firstPublishedAt = existing[0].firstPublishedAt ?? now;
    const [latestRev] = await tx
      .select({ revisionNumber: contentRevisions.revisionNumber })
      .from(contentRevisions)
      .where(eq(contentRevisions.entryId, entryId))
      .orderBy(desc(contentRevisions.revisionNumber))
      .limit(1);
    nextRevisionNumber = (latestRev?.revisionNumber ?? 0) + 1;
  }

  const [revision] = await tx
    .insert(contentRevisions)
    .values({
      entryId,
      revisionNumber: nextRevisionNumber,
      schemaVersion: 1,
      title: input.title,
      summary: input.summary ?? null,
      bodyJson: input.bodyJson ?? null,
      payload: input.payload,
      sortOrder: input.sortOrder ?? 0,
      isFeatured: input.isFeatured ?? false,
      authorEntryId: input.authorEntryId ?? null,
    })
    .returning({ id: contentRevisions.id });

  if (input.seo) {
    await tx.insert(contentSeo).values({
      revisionId: revision.id,
      metaTitle: input.seo.metaTitle ?? null,
      metaDescription: input.seo.metaDescription ?? null,
      indexPolicy: input.seo.indexPolicy ?? "index",
    });
  }

  if (input.taxonomyEntryIds && input.taxonomyEntryIds.length > 0) {
    await tx.insert(revisionTaxonomies).values(
      input.taxonomyEntryIds.map((taxonomyEntryId) => ({
        revisionId: revision.id,
        taxonomyEntryId,
      })),
    );
  }

  await tx
    .update(contentEntries)
    .set({
      draftRevisionId: revision.id,
      publishedRevisionId: revision.id,
      firstPublishedAt,
      archivedAt: null,
      deletedAt: null,
      version: nextVersion,
      updatedAt: now,
    })
    .where(eq(contentEntries.id, entryId));

  return entryId;
}

export async function seedResumeContent(db: Database): Promise<SeedResumeResult> {
  return db.transaction(async (tx) => {
    let upserted = 0;

    await upsertPublishedEntry(tx, {
      kind: "settings",
      slug: "default",
      title: "林志 · Full-Stack",
      summary:
        "林志（全栈开发工程师 · Web / Node.js / AI 应用方向）的个人作品集与在线简历，涵盖千万级用户 AI 简历平台、多端跨平台架构、Electron 桌面全栈与密码学微服务实践。",
      payload: {
        siteName: "林志 · Full-Stack",
        siteDescription:
          "林志（全栈开发工程师 · Web / Node.js / AI 应用方向）的个人作品集与在线简历，涵盖千万级用户 AI 简历平台、多端跨平台架构、Electron 桌面全栈与密码学微服务实践。",
        defaultOgMediaId: null,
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
      },
    });
    upserted += 1;

    const profileEntryId = await upsertPublishedEntry(tx, {
      kind: "profile",
      slug: "default",
      title: "林志",
      summary: "全栈开发工程师（Web / Node.js / AI 应用方向）",
      payload: {
        displayName: "林志",
        headline: "全栈开发工程师（Web / Node.js / AI 应用方向）",
        bio: [
          "7 年全栈与多端研发经验，长期负责千万级用户产品核心链路，具备从需求拆解、接口与数据建模到容器化及 CI/CD 流水线交付的完整工程能力。",
          "深耕 Vue 2/3、React、TypeScript、Next.js / Nuxt.js SSR、Rollup / Vite 及 Node.js / Python 全栈体系；独立主导过 WonderAI 智能体流式解析与 ReAct 客户端工具闭环、RN 至 UniApp 3 + 鸿蒙 NEXT 多端迁移、Electron + SQLite3 桌面端全栈交易平台、比特币密码学验签微服务以及 Electron + Python Sidecar 双服务桌面助手。",
        ].join("\n\n"),
        locationLabel: "云南昆明 · 离职，随时到岗",
        publicEmail: "amazingzsys@gmail.com",
        links: [],
      },
    });
    upserted += 1;

    const catAiFullstack = await upsertPublishedEntry(tx, {
      kind: "category",
      scope: "project",
      slug: "ai-fullstack",
      title: "AI 与全栈平台",
      payload: {
        label: "AI 与全栈平台",
        description: "AI Agent 流式编排、多端统一架构与高保真渲染导出平台",
      },
      sortOrder: 1,
    });
    const catDesktop = await upsertPublishedEntry(tx, {
      kind: "category",
      scope: "project",
      slug: "desktop-automation",
      title: "桌面端与双服务架构",
      payload: {
        label: "桌面端与双服务架构",
        description: "Electron 分层桌面架构、SQLite 迁移与 Python Sidecar 进程编排",
      },
      sortOrder: 2,
    });
    const catWeb3 = await upsertPublishedEntry(tx, {
      kind: "category",
      scope: "project",
      slug: "web3-hardware",
      title: "Web3 与硬件生态",
      payload: {
        label: "Web3 与硬件生态",
        description: "密码学验签微服务、多钱包鉴权、链游运营与掌机产线工具链",
      },
      sortOrder: 3,
    });
    upserted += 3;

    const postCatAi = await upsertPublishedEntry(tx, {
      kind: "category",
      scope: "post",
      slug: "ai-engineering",
      title: "AI 工程化",
      payload: {
        label: "AI 工程化",
        description: "AI Agent 流式协议解析、状态机与工具编排实践",
      },
      sortOrder: 1,
    });
    const postCatDesktop = await upsertPublishedEntry(tx, {
      kind: "category",
      scope: "post",
      slug: "desktop-architecture",
      title: "桌面端与全栈架构",
      payload: {
        label: "桌面端与全栈架构",
        description: "Electron 分层架构、SQLite 数据演进与多进程管控",
      },
      sortOrder: 2,
    });
    const postCatCrypto = await upsertPublishedEntry(tx, {
      kind: "category",
      scope: "post",
      slug: "security-crypto",
      title: "密码学与鉴权",
      payload: {
        label: "密码学与鉴权",
        description: "比特币多钱包验签、ECDSA 公钥恢复与防重放安全设计",
      },
      sortOrder: 3,
    });
    upserted += 3;

    const tagSse = await upsertPublishedEntry(tx, {
      kind: "tag",
      scope: "post",
      slug: "sse-stream",
      title: "SSE 流式解析",
      payload: { label: "SSE 流式解析", description: null },
      sortOrder: 1,
    });
    const tagElectron = await upsertPublishedEntry(tx, {
      kind: "tag",
      scope: "post",
      slug: "electron",
      title: "Electron",
      payload: { label: "Electron", description: null },
      sortOrder: 2,
    });
    const tagBitcoin = await upsertPublishedEntry(tx, {
      kind: "tag",
      scope: "post",
      slug: "bitcoin",
      title: "Bitcoin / Taproot",
      payload: { label: "Bitcoin / Taproot", description: null },
      sortOrder: 3,
    });
    upserted += 3;

    const experiences: Array<{
      slug: string;
      organizationName: string;
      jobTitle: string;
      startDate: string;
      endDate: string | null;
      sortOrder: number;
      highlights: string[];
    }> = [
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

    for (const exp of experiences) {
      await upsertPublishedEntry(tx, {
        kind: "experience",
        slug: exp.slug,
        title: `${exp.organizationName} · ${exp.jobTitle}`,
        sortOrder: exp.sortOrder,
        payload: {
          organizationName: exp.organizationName,
          jobTitle: exp.jobTitle,
          startDate: exp.startDate,
          endDate: exp.endDate,
          highlights: exp.highlights,
        },
      });
      upserted += 1;
    }

    const skills: Array<{
      slug: string;
      name: string;
      group: string;
      description: string;
      sortOrder: number;
    }> = [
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

    for (const skill of skills) {
      await upsertPublishedEntry(tx, {
        kind: "skill",
        slug: skill.slug,
        title: skill.name,
        summary: skill.description,
        sortOrder: skill.sortOrder,
        payload: {
          name: skill.name,
          group: skill.group,
          description: skill.description,
        },
      });
      upserted += 1;
    }

    const projects: Array<{
      slug: string;
      title: string;
      summary: string;
      sortOrder: number;
      taxonomyEntryIds: string[];
      payload: Record<string, unknown>;
    }> = [
      {
        slug: "wondercv-ai-platform",
        title: "超级简历 WonderCV — AI 智能体、多端统一架构与 SSR/PDF 导出平台",
        summary:
          "服务千万级用户的 AI 简历平台（含国内主站、海外版 HyperCV、HR 端及多端 App/小程序），覆盖 WonderAI 流式对话改写、可视化排版、单一事实源 PDF 导出及鸿蒙 NEXT 商业化落地。",
        sortOrder: 1,
        taxonomyEntryIds: [catAiFullstack],
        payload: {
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
            "Puppeteer",
            "Python Django/Flask",
            "UniApp 3",
            "鸿蒙 UTS",
            "Docker / Nginx",
          ],
          context:
            "超级简历 WonderCV 面向千万级求职用户与海外 HyperCV 市场，同时维护 PC 主站、海外 SSR 站点、HR 端、iOS/Android App、鸿蒙 NEXT 与微信小程序。",
          responsibilities: [
            "WonderAI 流式引擎与 ReAct 工具闭环：基于原生 fetch + ReadableStream 设计断行缓冲 SSE 解析器及跨分片状态机（createMarkerStreamTransformer），实现客户端串行工具队列联动 CVReader/CVEditor 同步画布并回传二段 SSE 续写，配套 10+ 种生成式 UI 卡片及 OSS STS 附件解析。",
            "编辑与 PDF 导出“单一事实源”重构：创建 Rollup 共享组件库（cv-frontend-ui）与 Nuxt 2 PDF 渲染服务消除排版分叉；完成 cv-pdf-converter Puppeteer 10→21 升级、setRequestInterception 白名单 Referer 修复防盗链，并重构 /pdf/v1/combine-cv 合并导出及 CentOS OpenJDK 8 环境（导出提速 30%）。",
            "Python 后台与 AI 工具接口开发：参与管理后台（Flask + SQLAlchemy）及 AI 服务（Django + DRF）接口开发，实现反馈工单通知、智能客服 FAQ 排序刷新及 WonderAI 简历读写落库校验。",
            "HyperCV 安全导出与容器化：Next.js getServerSideProps 内联样式渲染、浏览器 Web Crypto API（AES-CBC）密文解密与离屏 iframe 防爬导出，独立编写 Node 18 Alpine + OSS 同步 Dockerfile。",
            "RN → UniApp 3 迁移与鸿蒙商业化：主导 RN 至 UniApp 3 收敛及鸿蒙 NEXT 落地，独立编写鸿蒙 UTS 微信/华为登录插件、Apple IAP 25 SKU 内购与双向 WebView JSBridge。",
          ],
          architecture:
            "以 Rollup 共享组件库作为编辑画布与 Nuxt 2 PDF 渲染服务单一事实源，下游由 Egg.js + Puppeteer 21 导出；WonderAI 在客户端通过跨分片状态机与串行 ReAct 工具队列完成二段续写；移动端收敛至 UniApp 3 并以 UTS 打通鸿蒙 NEXT 原生能力。",
          challenges: [
            "SSE 流式传输中自定义标记与 JSON 工具指令常在分片边界撕裂，通过跨分片状态机与缓冲窗口保证零丢失。",
            "在线编辑与 PDF 导出模板分叉，通过 Rollup 共享组件库与 Nuxt 2 独立渲染服务统一渲染基线。",
            "小程序与鸿蒙 NEXT 缺失标准流式 UTF-8 解码及三方登录 SDK，需手写增量解码与 UTS 原生插件。",
          ],
          outcomes: [
            "推动下载转化率与付费率提升 30%+，站内访问量提升 30%+。",
            "PDF 合并导出重构提速 30%。",
            "RN → UniApp 3 多端收敛使 CI/CD 打包耗时由 30 分钟+缩短至 10 分钟内、多端维护成本降低 60%。",
          ],
          links: [],
          videos: [],
        },
      },
      {
        slug: "b4fomo-desktop-nft",
        title: "B4fomo 桌面端 NFT 自动化交易与资产管理平台",
        summary:
          "担任项目负责人交付的跨平台桌面全栈工具，支持多市场实时扫货、自动挂单、定时批量 Mint、巨鲸跟单与多钱包自动化调度。",
        sortOrder: 2,
        taxonomyEntryIds: [catDesktop],
        payload: {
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
            "Web Worker",
            "node-schedule",
            "electron-updater",
          ],
          context:
            "面向 NFT 高频交易场景的跨平台桌面全栈工具，解决多钱包自动化调度、本地策略数据持久化及实时行情聚合性能瓶颈。",
          responsibilities: [
            "在 Electron 主进程构建 IPC 网关 → Actions 路由 → Controller → SQLite3 DAO 分层架构，设计 4 张外键级联表并实现 PRAGMA table_info 自省增量迁移。",
            "基于 BrowserView 构建多标签壳并手写 CRX3 Protobuf 解析器加载内嵌 MetaMask；设计外部签名 + 公钥恢复 + 5 分钟防重放登录及自定义协议唤醒。",
            "通过 patch-package 扩展 @opensea/seaport-js 支持无头 EIP-712 签名与批量出价；结合 Firestore 5 秒去重归并与并发锁实现自动扫货与重挂。",
            "基于 node-schedule 实现定时批量 Mint 与跟单重放，并在配套 Web 行情端引入 Web Worker 离线程聚合。",
          ],
          architecture:
            "渲染进程（React 17 + Redux + BrowserView）通过白名单 IPC 调用主进程分层后端与 SQLite3 数据库，Firestore 实时行情经 5 秒归并通道驱动 Seaport 自动化交易引擎。",
          challenges: [
            "客户端跳跃版本自动升级需保证本地 SQLite3 数据无损演进。",
            "Electron 需手写 CRX3 Protobuf 解析器解包加载 MetaMask 扩展。",
            "通过 patch-package 源码级改造 Seaport SDK 实现无头 EIP-712 批量出价。",
          ],
          outcomes: [
            "作为项目负责人完整交付跨平台桌面交易客户端与自动更新链路。",
            "实现高频挂单去重归并、自动授权重挂与 Web Worker 行情无卡顿渲染。",
          ],
          links: [],
          videos: [],
        },
      },
      {
        slug: "ordz-bitboy-web3",
        title: "Ordz Games / BitBoy 生态平台与密码学验签服务",
        summary:
          "比特币 Ordinals 游戏社区及自研 Android Web3 掌机（BitBoy One，售出 2,000 台）全链路平台，涵盖独立 Express 密码学验签微服务、18 域运营后台与掌机产线工具链。",
        sortOrder: 3,
        taxonomyEntryIds: [catWeb3],
        payload: {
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
            "Phaser 3",
            "React Native",
            "Android Kotlin",
            "Docker",
          ],
          context:
            "比特币 Ordinals 游戏社区及自研 Android 硬件掌机 BitBoy One（售出 2,000 台）全链路研发，覆盖密码学验签、多域运营与产线硬件工具链。",
          responsibilities: [
            "从 0 编写容器化 Express 验签微服务，实现 /verify-signature（ECDSA 公钥恢复比对）及 /verify-address（Taproot P2TR 地址派生校验）与真实 IP 审计日志。",
            "前端统一抽象六大比特币钱包及 EVM/Solana 绑定，构造加盐混淆 nonce_token 形成防重放登录闭环。",
            "核心开发覆盖 18 个运营域的 Vue 3 + Pinia 后台与 JWT Claims 动态权限路由；负责 PvP 对战与 Phaser 3 WebView 积分桥接。",
            "独立开发产线 NFC 烧录 App 及 Kotlin DeviceCommunicationModule（Linux sysfs / ContentProvider IPC），编写 Docker 自动编译签名上传流水线。",
          ],
          architecture:
            "独立容器化 Express 验签服务屏蔽多钱包签名协议差异，Vue 3 + Pinia 支撑 18 域运营管理，Android Kotlin 原生桥接模块与产线 NFC 烧录工具保障硬件量产交付。",
          challenges: [
            "六大比特币钱包在 Compact ECDSA 与 Taproot 地址派生上存在协议差异。",
            "掌机产线 NFC 烧录需保证 NDEF 写入、CPUID 扫码与回读校验零冲突。",
            "需通过 Kotlin 原生模块安全读写 Linux sysfs 硬件节点并暴露给 React Native。",
          ],
          outcomes: [
            "稳定支撑六大比特币钱包防重放鉴权与 18 域运营后台。",
            "产线工具链与自动出包流水线支撑 BitBoy One 掌机 2,000 台量产交付。",
          ],
          links: [],
          videos: [],
        },
      },
      {
        slug: "wechat-im-copilot",
        title: "微信桌面端 IM 实时消息与指令自动回复助手",
        summary:
          "公司立项调研并独立研发的 Windows 桌面侧边栏助手，采用 Electron 与 Python（Flask/SocketIO/Gevent）双服务 Sidecar 架构，实现实时监听、增量同步及指令自动回复。",
        sortOrder: 4,
        taxonomyEntryIds: [catDesktop],
        payload: {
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
          context:
            "面向高频桌面社群运营场景，独立完成 Electron + Python 双服务 Sidecar 架构的 Windows 微信侧边栏实时监听与指令回复助手。",
          responsibilities: [
            "基于 Flask + Flask-SocketIO + Gevent WSGIServer 开发本地服务，解决 Windows 多线程 COM 套间初始化冲突并实现优雅停机。",
            "在守护线程集成开源本地数据库实时同步服务，通过 PyInstaller 单文件打包随客户端分发。",
            "Electron 主进程实现 Sidecar 拉起、/health 探针、进程树回收（taskkill /F /T）及结合 get-windows 与 DPI 缩放的侧边栏伴随停靠。",
            "实现消息 MD5 去重 Socket.IO 推送、/search_token 等指令代理查询格式化自动回发与快捷回复。",
          ],
          architecture:
            "Electron 34（electron-vite + Vue 3.5）管控窗口伴随停靠与 PyInstaller 单文件 Python Sidecar 生命周期，经 /health 探针与 Socket.IO 建立低延迟双向消息通道。",
          challenges: [
            "Gevent 协程与 Windows 多线程 COM 套间初始化冲突。",
            "客户端退出时需彻底回收 Python 子进程树防止端口与文件锁残留。",
            "高 DPI 多屏环境下侧边栏紧贴微信窗口右侧平滑伴随移动。",
          ],
          outcomes: [
            "独立完成免环境依赖单文件打包分发与 Windows 桌面客户端完整交付。",
            "稳定实现实时消息去重监听、行情指令自动回复与快捷回复闭环。",
          ],
          links: [],
          videos: [],
        },
      },
    ];

    for (const proj of projects) {
      await upsertPublishedEntry(tx, {
        kind: "project",
        slug: proj.slug,
        title: proj.title,
        summary: proj.summary,
        sortOrder: proj.sortOrder,
        isFeatured: true,
        taxonomyEntryIds: proj.taxonomyEntryIds,
        payload: proj.payload,
        seo: {
          metaTitle: `${proj.title} · 林志`,
          metaDescription: proj.summary,
          indexPolicy: "index",
        },
      });
      upserted += 1;
    }

    const posts = [
      {
        slug: "wonderai-streaming-react-engine",
        title: "WonderAI 流式解析引擎：跨分片状态机与客户端 ReAct 工具闭环实践",
        summary:
          "拆解在千万级用户 AI 简历编辑器中，如何通过原生 ReadableStream 断行缓冲、跨分片状态机与串行工具队列解决标记撕裂、画布联动与二段 SSE 续写。",
        taxonomyEntryIds: [postCatAi, tagSse],
        isFeatured: true,
        readingMinutes: 6,
        bodyJson: {
          type: "doc",
          content: [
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
                  text: "在 WonderAI 对话改写场景中，服务端通过 SSE 连续输出正文 Markdown、工具调用标记及 10+ 种生成式 UI 卡片。通过原生 fetch + ReadableStream 断行缓冲与 createMarkerStreamTransformer 跨分片状态机，可彻底消除分包边界导致的标记撕裂问题，并驱动客户端串行 ReAct 工具队列联动 CVReader/CVEditor 同步画布及二段续写。",
                },
              ],
            },
          ],
        },
      },
      {
        slug: "electron-sqlite-incremental-migration",
        title: "Electron + SQLite3 分层桌面架构与 PRAGMA 增量迁移实践",
        summary:
          "总结 B4fomo 桌面端交易平台在 Electron 主进程落地 IPC 网关、SQLite3 外键级联建模与 PRAGMA table_info 版本化无损升级的工程设计。",
        taxonomyEntryIds: [postCatDesktop, tagElectron],
        isFeatured: false,
        readingMinutes: 5,
        bodyJson: {
          type: "doc",
          content: [
            {
              type: "heading",
              attrs: { level: 2 },
              content: [{ type: "text", text: "主进程分层边界与无损增量迁移" }],
            },
            {
              type: "paragraph",
              content: [
                {
                  type: "text",
                  text: "在 Electron 主进程落地 IPC 网关 → Actions 路由 → Controller → SQLite3 DAO 四层边界，并基于 PRAGMA table_info 自省实现幂等增量迁移，可保障客户端跨多版本自动升级时本地交易策略与历史记录零丢失。",
                },
              ],
            },
          ],
        },
      },
      {
        slug: "bitcoin-multi-wallet-signature-verification",
        title: "比特币多钱包统一鉴权：ECDSA 公钥恢复与 Taproot P2TR 验签微服务设计",
        summary:
          "复盘 Ordz Games 独立 Express 密码学验签微服务，如何兼容 UniSat、Xverse、OKX 等六大比特币钱包并完成 Taproot P2TR 地址派生校验与防重放登录闭环。",
        taxonomyEntryIds: [postCatCrypto, tagBitcoin],
        isFeatured: false,
        readingMinutes: 5,
        bodyJson: {
          type: "doc",
          content: [
            {
              type: "heading",
              attrs: { level: 2 },
              content: [{ type: "text", text: "多比特币钱包验签与 Taproot P2TR 地址校验" }],
            },
            {
              type: "paragraph",
              content: [
                {
                  type: "text",
                  text: "通过独立容器化 Express 服务封装 bitcore-lib Compact ECDSA 公钥恢复、bitcoinjs-message 兼容校验与 bitcoinjs-lib + tiny-secp256k1 Taproot P2TR 地址派生比对，结合前端加盐混淆 nonce_token 实现安全的多钱包防重放登录闭环。",
                },
              ],
            },
          ],
        },
      },
    ];

    for (const post of posts) {
      await upsertPublishedEntry(tx, {
        kind: "post",
        slug: post.slug,
        title: post.title,
        summary: post.summary,
        isFeatured: post.isFeatured,
        authorEntryId: profileEntryId,
        taxonomyEntryIds: post.taxonomyEntryIds,
        bodyJson: post.bodyJson,
        payload: { readingMinutes: post.readingMinutes },
        seo: {
          metaTitle: `${post.title} · 林志`,
          metaDescription: post.summary,
          indexPolicy: "index",
        },
      });
      upserted += 1;
    }

    return { upserted };
  });
}

async function main() {
  if (existsSync(".env")) {
    loadEnvFile();
  }
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    console.error("DATABASE_URL is required to run resume seed.");
    process.exitCode = 1;
    return;
  }

  const client: DatabaseClient = createDatabase(databaseUrl);
  try {
    const result = await seedResumeContent(client.db);
    console.info(`Resume CMS seed complete (upserted & published ${result.upserted} entries).`);
  } finally {
    await client.close();
  }
}

const isEntrypoint =
  process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isEntrypoint) {
  main().catch((error: unknown) => {
    console.error("Resume seed failed:", error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  });
}
