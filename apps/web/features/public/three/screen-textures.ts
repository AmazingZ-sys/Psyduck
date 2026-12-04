import * as THREE from "three";
import type { PublicProjectListItem } from "@/lib/server/public-api";

export interface ScreenTextureBundle {
  laptopScreens: [THREE.CanvasTexture, THREE.CanvasTexture, THREE.CanvasTexture];
  phoneScreen: THREE.CanvasTexture;
  keyboardTexture: THREE.CanvasTexture;
  dispose: () => void;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawWrappedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
  maxLines: number,
): number {
  const tokens = text.match(/[A-Za-z0-9._:/-]+|\s+|[^\sA-Za-z0-9._:/-]/g) ?? [...text];
  let line = "";
  let lineCount = 0;
  let cursorY = y;

  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    if (!line && /^\s+$/.test(token)) continue;
    const testLine = line + token;
    if (ctx.measureText(testLine).width > maxWidth && line.trim().length > 0) {
      lineCount += 1;
      if (lineCount >= maxLines) {
        ctx.fillText(`${line.trimEnd()}…`, x, cursorY);
        return cursorY + lineHeight;
      }
      ctx.fillText(line.trimEnd(), x, cursorY);
      line = /^\s+$/.test(token) ? "" : token;
      cursorY += lineHeight;
    } else {
      line = testLine;
    }
  }
  if (line.trim()) {
    ctx.fillText(line.trimEnd(), x, cursorY);
    cursorY += lineHeight;
  }
  return cursorY;
}

function drawMacStudioBackdrop(ctx: CanvasRenderingContext2D, width: number, height: number) {
  const bg = ctx.createLinearGradient(0, 0, width, height);
  bg.addColorStop(0, "#05070c");
  bg.addColorStop(0.5, "#0b111b");
  bg.addColorStop(1, "#060910");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Subtle Apple keynote emerald + sapphire atmospheric radial studio blooms
  const bloom1 = ctx.createRadialGradient(
    width * 0.2,
    height * 0.16,
    24,
    width * 0.2,
    height * 0.16,
    width * 0.56,
  );
  bloom1.addColorStop(0, "rgba(83, 231, 195, 0.20)");
  bloom1.addColorStop(1, "rgba(83, 231, 195, 0)");
  ctx.fillStyle = bloom1;
  ctx.fillRect(0, 0, width, height);

  const bloom2 = ctx.createRadialGradient(
    width * 0.84,
    height * 0.82,
    20,
    width * 0.84,
    height * 0.82,
    width * 0.52,
  );
  bloom2.addColorStop(0, "rgba(96, 152, 255, 0.18)");
  bloom2.addColorStop(1, "rgba(96, 152, 255, 0)");
  ctx.fillStyle = bloom2;
  ctx.fillRect(0, 0, width, height);

  // Fine technical blueprint grid
  ctx.strokeStyle = "rgba(242, 246, 252, 0.04)";
  ctx.lineWidth = 1;
  for (let x = 60; x < width; x += 60) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
    ctx.stroke();
  }
  for (let y = 60; y < height; y += 60) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
    ctx.stroke();
  }
}

/**
 * Authentic macOS menu bar that clears the physical MacBook Pro center camera notch.
 */
function drawMacMenuBar(ctx: CanvasRenderingContext2D, width: number, appLabel: string) {
  ctx.fillStyle = "rgba(7, 10, 16, 0.88)";
  ctx.fillRect(0, 0, width, 40);
  ctx.strokeStyle = "rgba(255, 255, 255, 0.07)";
  ctx.beginPath();
  ctx.moveTo(0, 40);
  ctx.lineTo(width, 40);
  ctx.stroke();

  ctx.fillStyle = "#f2f6fc";
  ctx.font = '600 14px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  ctx.fillText(appLabel, 28, 25);

  ctx.fillStyle = "rgba(242, 246, 252, 0.65)";
  ctx.font = '400 13px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  const menuStart = 28 + ctx.measureText(appLabel).width + 26;
  ctx.fillText("Portfolio   Architecture   Systems   Resume", menuStart, 25);

  // Right status indicators (Wi-Fi, Battery, Time)
  ctx.textAlign = "right";
  ctx.fillStyle = "rgba(242, 246, 252, 0.85)";
  ctx.font = '500 13px "IBM Plex Mono", monospace';
  ctx.fillText("100%   5G   09:41", width - 28, 25);
  ctx.textAlign = "left";
}

function drawMacWindowChrome(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  url: string,
) {
  drawRoundedRect(ctx, x, y, w, 46, 16);
  ctx.fillStyle = "rgba(18, 24, 34, 0.94)";
  ctx.fill();

  // macOS traffic lights
  const dots = ["#ff5f57", "#febc2e", "#28c840"];
  dots.forEach((color, idx) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x + 24 + idx * 20, y + 23, 5.5, 0, Math.PI * 2);
    ctx.fill();
  });

  // URL pill
  drawRoundedRect(ctx, x + w / 2 - 185, y + 10, 370, 26, 13);
  ctx.fillStyle = "rgba(255, 255, 255, 0.06)";
  ctx.fill();
  ctx.fillStyle = "rgba(242, 246, 252, 0.7)";
  ctx.font = '500 12px "IBM Plex Mono", monospace';
  ctx.textAlign = "center";
  ctx.fillText(url, x + w / 2, y + 27);
  ctx.textAlign = "left";
}

function drawMacDock(ctx: CanvasRenderingContext2D, width: number, height: number) {
  const dockW = 360;
  const dockH = 44;
  const dx = (width - dockW) / 2;
  const dy = height - dockH - 14;
  drawRoundedRect(ctx, dx, dy, dockW, dockH, 16);
  ctx.fillStyle = "rgba(255, 255, 255, 0.08)";
  ctx.fill();
  ctx.strokeStyle = "rgba(255, 255, 255, 0.14)";
  ctx.lineWidth = 1;
  ctx.stroke();

  const iconColors = ["#53e7c3", "#60a5fa", "#a78bfa", "#f59e0b", "#fb7185", "#34d399", "#38bdf8"];
  iconColors.forEach((color, idx) => {
    const ix = dx + 24 + idx * 46;
    drawRoundedRect(ctx, ix, dy + 8, 28, 28, 8);
    ctx.fillStyle = color;
    ctx.fill();
  });
}

function drawProjectOverviewScreen(
  canvas: HTMLCanvasElement,
  project: PublicProjectListItem | null,
  ownerName: string,
  badgeText: string,
  coverImage?: HTMLImageElement,
) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const { width, height } = canvas;

  drawMacStudioBackdrop(ctx, width, height);
  drawMacMenuBar(ctx, width, `${ownerName} Studio`);

  // Main floating macOS App Window
  const winX = 42;
  const winY = 62;
  const winW = width - 84;
  const winH = height - 134;
  drawRoundedRect(ctx, winX, winY, winW, winH, 22);
  ctx.fillStyle = "rgba(15, 20, 29, 0.92)";
  ctx.fill();
  ctx.strokeStyle = "rgba(255, 255, 255, 0.11)";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  drawMacWindowChrome(
    ctx,
    winX,
    winY,
    winW,
    `portfolio.dev/projects/${project?.slug ?? "featured"}`,
  );

  const title = project?.title || `${ownerName} · 全栈工程作品集`;
  const role = project?.role || "全栈开发工程师（Web / Node.js / AI 应用方向）";
  const summary =
    project?.summary ||
    "服务千万级用户的 AI 简历平台，涵盖流式智能体解析、可视化编辑与高保真 PDF 导出及多端统一架构。";
  const stack =
    project?.stack && project.stack.length > 0
      ? project.stack.slice(0, 6)
      : ["Vue 3 / React", "TypeScript", "Node.js", "Python", "UniApp 3", "Docker"];

  // Left editorial showcase column
  const colX = winX + 44;
  drawRoundedRect(ctx, colX, winY + 80, 210, 30, 15);
  ctx.fillStyle = "rgba(83, 231, 195, 0.15)";
  ctx.fill();
  ctx.fillStyle = "#53e7c3";
  ctx.font = '600 12px "IBM Plex Mono", monospace';
  ctx.fillText(badgeText, colX + 16, winY + 100);

  ctx.fillStyle = "#f4f8ff";
  ctx.font = '600 42px "Instrument Sans Variable", -apple-system, "PingFang SC", sans-serif';
  const afterTitleY = drawWrappedText(ctx, title, colX, winY + 164, 590, 54, 2);

  ctx.fillStyle = "#53e7c3";
  ctx.font = '500 16px "IBM Plex Mono", -apple-system, "PingFang SC", sans-serif';
  ctx.fillText(role.slice(0, 38), colX, afterTitleY + 14);

  ctx.fillStyle = "#b4c2d1";
  ctx.font = '400 19px -apple-system, "PingFang SC", sans-serif';
  drawWrappedText(ctx, summary, colX, afterTitleY + 56, 580, 32, 4);

  // Stack pills
  let chipX = colX;
  let chipY = winY + winH - 118;
  ctx.font = '500 14px "IBM Plex Mono", monospace';
  for (const tech of stack) {
    const label = tech.slice(0, 18);
    const chipW = ctx.measureText(label).width + 28;
    if (chipX + chipW > colX + 590) {
      chipX = colX;
      chipY += 42;
    }
    drawRoundedRect(ctx, chipX, chipY, chipW, 32, 16);
    ctx.fillStyle = "rgba(255, 255, 255, 0.06)";
    ctx.fill();
    ctx.strokeStyle = "rgba(242, 246, 252, 0.15)";
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = "#e6eef7";
    ctx.fillText(label, chipX + 14, chipY + 21);
    chipX += chipW + 10;
  }

  // Right preview telemetry / cover panel
  const cardX = winX + winW - 600;
  const cardY = winY + 76;
  const cardW = 556;
  const cardH = winH - 116;
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 24);
  ctx.fillStyle = "#121925";
  ctx.fill();
  ctx.strokeStyle = "rgba(242, 246, 252, 0.13)";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  if (coverImage && coverImage.naturalWidth > 0) {
    ctx.save();
    drawRoundedRect(ctx, cardX + 14, cardY + 14, cardW - 28, cardH - 86, 16);
    ctx.clip();
    const imgRatio = coverImage.naturalWidth / coverImage.naturalHeight;
    const targetW = cardW - 28;
    const targetH = cardH - 86;
    const targetRatio = targetW / targetH;
    let drawW = targetW;
    let drawH = targetH;
    let offsetX = cardX + 14;
    let offsetY = cardY + 14;
    if (imgRatio > targetRatio) {
      drawW = targetH * imgRatio;
      offsetX -= (drawW - targetW) / 2;
    } else {
      drawH = targetW / imgRatio;
      offsetY -= (drawH - targetH) / 2;
    }
    ctx.drawImage(coverImage, offsetX, offsetY, drawW, drawH);
    ctx.restore();
  } else {
    // Glowing Keynote Performance & AI Stream Visualization
    drawRoundedRect(ctx, cardX + 20, cardY + 20, cardW - 40, 260, 18);
    const panelGrad = ctx.createLinearGradient(cardX, cardY, cardX + cardW, cardY + 280);
    panelGrad.addColorStop(0, "rgba(83, 231, 195, 0.24)");
    panelGrad.addColorStop(0.55, "rgba(96, 152, 255, 0.15)");
    panelGrad.addColorStop(1, "rgba(18, 25, 37, 0.9)");
    ctx.fillStyle = panelGrad;
    ctx.fill();

    // Streaming wave curve
    ctx.strokeStyle = "#53e7c3";
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    const pts = [0.74, 0.56, 0.62, 0.4, 0.45, 0.26, 0.31, 0.16, 0.2, 0.12];
    pts.forEach((p, idx) => {
      const px = cardX + 48 + idx * 51;
      const py = cardY + 56 + p * 185;
      if (idx === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.stroke();

    ctx.fillStyle = "rgba(242, 246, 252, 0.88)";
    ctx.font = '600 13px "IBM Plex Mono", monospace';
    ctx.fillText("LIVE PRODUCTION PIPELINE · STREAMING TELEMETRY", cardX + 42, cardY + 54);

    // Three KPI spec cards
    const isWonder = project?.slug === "wondercv-ai-platform";
    const isB4fomo = project?.slug === "b4fomo-desktop-nft";
    const metrics = isWonder
      ? [
          { k: "转化 / 付费", v: "+30%" },
          { k: "PDF 导出", v: "+30%" },
          { k: "维护成本", v: "-60%" },
        ]
      : isB4fomo
        ? [
            { k: "本地存储", v: "SQLite3" },
            { k: "扩展壳", v: "CRX3" },
            { k: "行情聚合", v: "Worker" },
          ]
        : [
            { k: "USER SCALE", v: "10M+" },
            { k: "CI/CD BUILD", v: "<10m" },
            { k: "PLATFORMS", v: "4+" },
          ];

    metrics.forEach((m, idx) => {
      const mx = cardX + 20 + idx * 176;
      drawRoundedRect(ctx, mx, cardY + 306, 164, 152, 18);
      ctx.fillStyle = "rgba(255, 255, 255, 0.045)";
      ctx.fill();
      ctx.strokeStyle = "rgba(255, 255, 255, 0.09)";
      ctx.stroke();
      ctx.fillStyle = "#94a3b8";
      ctx.font = '500 13px "IBM Plex Mono", -apple-system, "PingFang SC", sans-serif';
      ctx.fillText(m.k, mx + 20, cardY + 346);
      ctx.fillStyle = "#f4f8ff";
      ctx.font = '600 32px "Instrument Sans Variable", sans-serif';
      ctx.fillText(m.v, mx + 20, cardY + 412);
    });
  }

  ctx.fillStyle = "#94a3b8";
  ctx.font = '500 13px "IBM Plex Mono", monospace';
  ctx.fillText(project?.period || "2020.08 — 2026.06", cardX + 24, cardY + cardH - 28);
  ctx.fillStyle = "#53e7c3";
  ctx.textAlign = "right";
  ctx.fillText("FULL-STACK CASE STUDY →", cardX + cardW - 24, cardY + cardH - 28);
  ctx.textAlign = "left";

  drawMacDock(ctx, width, height);
}

function drawArchitectureScreen(
  canvas: HTMLCanvasElement,
  project: PublicProjectListItem | null,
  ownerName: string,
) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const { width, height } = canvas;

  drawMacStudioBackdrop(ctx, width, height);
  drawMacMenuBar(ctx, width, `${ownerName} · Architecture`);

  const winX = 42;
  const winY = 62;
  const winW = width - 84;
  const winH = height - 134;
  drawRoundedRect(ctx, winX, winY, winW, winH, 22);
  ctx.fillStyle = "rgba(13, 18, 27, 0.94)";
  ctx.fill();
  ctx.strokeStyle = "rgba(83, 231, 195, 0.25)";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  drawMacWindowChrome(ctx, winX, winY, winW, "architecture.local/fullscreen-blueprint");

  const colX = winX + 48;
  ctx.fillStyle = "#53e7c3";
  ctx.font = '600 14px "IBM Plex Mono", monospace';
  ctx.fillText("02 · FULLSCREEN SYSTEM ARCHITECTURE & AI PIPELINE", colX, winY + 98);

  ctx.fillStyle = "#f4f8ff";
  ctx.font = '600 40px "Instrument Sans Variable", -apple-system, "PingFang SC", sans-serif';
  ctx.fillText(
    project?.slug === "wondercv-ai-platform"
      ? "WonderAI 流式状态机 × 单一事实源导出 × 多端统一架构"
      : project
        ? `${project.title.slice(0, 28)} · 全链路架构视图`
        : "全栈跨端系统架构与 AI Agent 编排管线",
    colX,
    winY + 152,
  );

  const isWonder = !project || project.slug === "wondercv-ai-platform";
  const nodes = isWonder
    ? [
        {
          tag: "AI AGENT ENGINE",
          title: "流式解析 + ReAct",
          lines: [
            "ReadableStream 断行缓冲",
            "跨分片 Marker 状态机",
            "串行 CVReader / CVEditor",
            "10+ 生成式 UI & OSS STS",
          ],
        },
        {
          tag: "SINGLE SOURCE OF TRUTH",
          title: "Rollup + Nuxt PDF",
          lines: [
            "cv-frontend-ui 共享渲染",
            "Puppeteer 10 → 21 升级",
            "combine-cv 提速 30%",
            "Web Crypto AES-CBC 防爬",
          ],
        },
        {
          tag: "MULTI-PLATFORM CI/CD",
          title: "UniApp 3 + 鸿蒙 NEXT",
          lines: [
            "RN → Vue 3 + TS 收敛",
            "鸿蒙 UTS 微信 / 华为登录",
            "Apple IAP 25 SKU 闭环",
            "构建 30m+ → 10m 内 (-60%)",
          ],
        },
      ]
    : [
        {
          tag: "CLIENT / EXPERIENCE",
          title: "Multi-Platform UI",
          lines: [
            "Vue 3 / React / TypeScript",
            "Next.js & Nuxt.js SSR",
            "Web Worker Off-Thread",
            "Zero-Overflow Responsive",
          ],
        },
        {
          tag: "CORE SERVICES",
          title: "Node.js + Python",
          lines: [
            "Express / Egg.js / Flask",
            "SSE & Socket.IO Realtime",
            "ECDSA / Taproot Verify",
            "Electron IPC + Sidecar",
          ],
        },
        {
          tag: "DATA & DELIVERY",
          title: "SQLite3 + Docker",
          lines: [
            "PRAGMA 增量无损迁移",
            "PostgreSQL / OSS / Redis",
            "Nginx + GitHub Actions",
            "Automated Release Pipeline",
          ],
        },
      ];

  nodes.forEach((node, idx) => {
    const nx = colX + idx * 428;
    const ny = winY + 206;
    drawRoundedRect(ctx, nx, ny, 392, 340, 24);
    ctx.fillStyle = idx === 1 ? "rgba(21, 31, 44, 0.96)" : "rgba(18, 25, 36, 0.92)";
    ctx.fill();
    ctx.strokeStyle = idx === 1 ? "rgba(83, 231, 195, 0.65)" : "rgba(242, 246, 252, 0.14)";
    ctx.lineWidth = idx === 1 ? 2 : 1.25;
    ctx.stroke();

    ctx.fillStyle = "#53e7c3";
    ctx.font = '600 12px "IBM Plex Mono", monospace';
    ctx.fillText(node.tag, nx + 28, ny + 44);

    ctx.fillStyle = "#f4f8ff";
    ctx.font = '600 26px "Instrument Sans Variable", -apple-system, "PingFang SC", sans-serif';
    ctx.fillText(node.title, nx + 28, ny + 90);

    ctx.font = '400 16px "IBM Plex Mono", -apple-system, "PingFang SC", sans-serif';
    node.lines.forEach((line, li) => {
      ctx.fillStyle = "#53e7c3";
      ctx.fillText("▸", nx + 28, ny + 150 + li * 44);
      ctx.fillStyle = "#dbe4f0";
      ctx.fillText(line, nx + 50, ny + 150 + li * 44);
    });

    if (idx < 2) {
      ctx.strokeStyle = "#53e7c3";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(nx + 392, ny + 170);
      ctx.lineTo(nx + 428, ny + 170);
      ctx.stroke();
    }
  });

  // Bottom status telemetry pill
  drawRoundedRect(ctx, colX, winY + winH - 104, winW - 96, 64, 18);
  ctx.fillStyle = "rgba(83, 231, 195, 0.09)";
  ctx.fill();
  ctx.strokeStyle = "rgba(83, 231, 195, 0.28)";
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.fillStyle = "#53e7c3";
  ctx.font = '600 14px "IBM Plex Mono", monospace';
  ctx.fillText(
    "MACBOOK PRO 16 · LIQUID RETINA XDR FULLSCREEN PREVIEW",
    colX + 26,
    winY + winH - 67,
  );
  ctx.fillStyle = "#cbd5e1";
  ctx.textAlign = "right";
  ctx.fillText("END-TO-END PRODUCTION VERIFIED", winX + winW - 74, winY + winH - 67);
  ctx.textAlign = "left";

  drawMacDock(ctx, width, height);
}

function drawPhoneScreen(
  canvas: HTMLCanvasElement,
  project: PublicProjectListItem | null,
  ownerName: string,
  coverImage?: HTMLImageElement,
) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const { width, height } = canvas;

  drawMacStudioBackdrop(ctx, width, height);

  // Authentic iOS status bar flanking the physical reduced Dynamic Island
  ctx.fillStyle = "#f4f8ff";
  ctx.font = "600 26px -apple-system, BlinkMacSystemFont, sans-serif";
  ctx.fillText("9:41", 52, 68);

  ctx.fillStyle = "#f4f8ff";
  ctx.font = '600 20px "IBM Plex Mono", monospace';
  ctx.textAlign = "right";
  ctx.fillText("5G  100%", width - 52, 66);
  ctx.textAlign = "left";

  // Top iPhone 18 Pro Max Pill Tag
  drawRoundedRect(ctx, 44, 136, 290, 42, 21);
  ctx.fillStyle = "rgba(83, 231, 195, 0.16)";
  ctx.fill();
  ctx.fillStyle = "#53e7c3";
  ctx.font = '600 16px "IBM Plex Mono", monospace';
  ctx.fillText("UNIAPP 3 · HARMONYOS NEXT", 66, 163);

  // Mobile Hero Headline
  ctx.fillStyle = "#f4f8ff";
  ctx.font = '600 46px "Instrument Sans Variable", -apple-system, "PingFang SC", sans-serif';
  const nextY = drawWrappedText(
    ctx,
    project?.title || `${ownerName} · 多端移动生态`,
    44,
    244,
    width - 88,
    58,
    2,
  );

  ctx.fillStyle = "#a7b6c8";
  ctx.font = '400 24px -apple-system, "PingFang SC", sans-serif';
  drawWrappedText(
    ctx,
    project?.summary ||
      "主导 RN → UniApp 3 多端统一迁移与鸿蒙 NEXT 原生商业化落地，一套代码覆盖 iOS、Android、鸿蒙与小程序。",
    44,
    nextY + 20,
    width - 88,
    38,
    3,
  );

  // Central Visual Preview Frame
  const boxY = 532;
  const boxH = 540;
  drawRoundedRect(ctx, 44, boxY, width - 88, boxH, 38);
  ctx.fillStyle = "#131b27";
  ctx.fill();
  ctx.strokeStyle = "rgba(242, 246, 252, 0.14)";
  ctx.lineWidth = 2;
  ctx.stroke();

  if (coverImage && coverImage.naturalWidth > 0) {
    ctx.save();
    drawRoundedRect(ctx, 58, boxY + 14, width - 116, boxH - 28, 28);
    ctx.clip();
    ctx.drawImage(coverImage, 58, boxY + 14, width - 116, boxH - 28);
    ctx.restore();
  } else {
    const grad = ctx.createLinearGradient(44, boxY, width - 44, boxY + boxH);
    grad.addColorStop(0, "rgba(83, 231, 195, 0.24)");
    grad.addColorStop(0.55, "rgba(96, 152, 255, 0.18)");
    grad.addColorStop(1, "rgba(182, 74, 108, 0.22)");
    drawRoundedRect(ctx, 64, boxY + 24, width - 128, 270, 26);
    ctx.fillStyle = grad;
    ctx.fill();

    // Rich mobile system showcase telemetry inside the top gradient card
    ctx.fillStyle = "rgba(255, 255, 255, 0.85)";
    ctx.font = '600 17px "IBM Plex Mono", monospace';
    ctx.fillText("CROSS-PLATFORM TELEMETRY · 60FPS", 92, boxY + 68);

    ctx.fillStyle = "#ffffff";
    ctx.font = '600 32px "Instrument Sans Variable", -apple-system, "PingFang SC", sans-serif';
    ctx.fillText("一次编写 · 四端原生体验", 92, boxY + 120);

    // Crisp live performance curve
    ctx.strokeStyle = "#53e7c3";
    ctx.lineWidth = 4;
    ctx.beginPath();
    const wave = [0.78, 0.62, 0.68, 0.46, 0.5, 0.3, 0.34, 0.18, 0.22];
    wave.forEach((p, idx) => {
      const wx = 92 + idx * 62;
      const wy = boxY + 148 + p * 116;
      if (idx === 0) ctx.moveTo(wx, wy);
      else ctx.lineTo(wx, wy);
    });
    ctx.stroke();

    // Mini multi-platform capability rows inside the preview
    const items = [
      { label: "iOS / Android / 鸿蒙 NEXT", val: "Unified" },
      { label: "CI/CD 构建耗时", val: "< 10 min" },
      { label: "Apple IAP & UTS 插件", val: "25 SKUs" },
    ];
    items.forEach((item, idx) => {
      const ry = boxY + 324 + idx * 66;
      drawRoundedRect(ctx, 64, ry, width - 128, 52, 16);
      ctx.fillStyle = "rgba(255, 255, 255, 0.05)";
      ctx.fill();
      ctx.fillStyle = "#dbe4f0";
      ctx.font = '500 20px -apple-system, "PingFang SC", sans-serif';
      ctx.fillText(item.label, 88, ry + 33);
      ctx.fillStyle = "#53e7c3";
      ctx.font = '600 18px "IBM Plex Mono", monospace';
      ctx.textAlign = "right";
      ctx.fillText(item.val, width - 88, ry + 33);
      ctx.textAlign = "left";
    });
  }

  // Stack pills
  const stack =
    project?.stack && project.stack.length > 0
      ? project.stack.slice(0, 3)
      : ["UniApp 3", "鸿蒙 UTS", "Vue 3 + TS"];
  let sx = 44;
  ctx.font = '500 18px "IBM Plex Mono", -apple-system, "PingFang SC", sans-serif';
  for (const tech of stack) {
    const label = tech.slice(0, 14);
    const w = ctx.measureText(label).width + 36;
    if (sx + w > width - 44) break;
    drawRoundedRect(ctx, sx, 1126, w, 48, 24);
    ctx.fillStyle = "rgba(255, 255, 255, 0.07)";
    ctx.fill();
    ctx.strokeStyle = "rgba(255, 255, 255, 0.12)";
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = "#eef4fc";
    ctx.fillText(label, sx + 18, 1157);
    sx += w + 14;
  }

  // Primary Action Button
  drawRoundedRect(ctx, 44, height - 196, width - 88, 84, 42);
  ctx.fillStyle = "#53e7c3";
  ctx.fill();
  ctx.fillStyle = "#080c12";
  ctx.font = '600 26px "Instrument Sans Variable", -apple-system, "PingFang SC", sans-serif';
  ctx.textAlign = "center";
  ctx.fillText("iPhone 18 Pro Max · 完整案例 →", width / 2, height - 145);
  ctx.textAlign = "left";

  // iOS Home Indicator Bar
  drawRoundedRect(ctx, width / 2 - 110, height - 38, 220, 8, 4);
  ctx.fillStyle = "rgba(255, 255, 255, 0.45)";
  ctx.fill();
}

/**
 * High-resolution 16-inch MacBook Pro Space Black top deck texture:
 * precision speaker perforations, double-anodized jet-black keyboard well,
 * full-height function row with circular Touch ID sensor, backlit keycaps,
 * inverted-T arrows, and oversized Force Touch glass trackpad.
 */
function createMacBookKeyboardTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 1536;
  canvas.height = 960;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    // Space Black anodized aluminum top deck
    const deckGrad = ctx.createLinearGradient(0, 0, 0, 960);
    deckGrad.addColorStop(0, "#262a32");
    deckGrad.addColorStop(0.5, "#2b3039");
    deckGrad.addColorStop(1, "#242830");
    ctx.fillStyle = deckGrad;
    ctx.fillRect(0, 0, 1536, 960);

    // Left & Right 6-Speaker CNC Micro-Perforated Grilles
    ctx.fillStyle = "rgba(4, 6, 9, 0.72)";
    for (let y = 104; y < 528; y += 11) {
      for (let x = 44; x < 146; x += 11) {
        ctx.beginPath();
        ctx.arc(x, y, 2.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(1536 - x, y, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Double-anodized jet-black recessed keyboard well (signature modern MacBook Pro detail)
    drawRoundedRect(ctx, 184, 92, 1168, 452, 18);
    ctx.fillStyle = "#080a0e";
    ctx.fill();
    ctx.strokeStyle = "rgba(255, 255, 255, 0.07)";
    ctx.lineWidth = 2;
    ctx.stroke();

    // Realistic 6-row ANSI MacBook Pro keycap weights
    const rowConfigs: Array<{ y: number; h: number; widths: number[]; touchIdLast?: boolean }> = [
      // Row 0: Full-height Function Row + circular Touch ID key
      {
        y: 112,
        h: 54,
        widths: [1.55, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
        touchIdLast: true,
      },
      // Row 1: Number Row
      {
        y: 178,
        h: 60,
        widths: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1.55],
      },
      // Row 2: QWERTY
      {
        y: 250,
        h: 60,
        widths: [1.55, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
      },
      // Row 3: ASDF
      {
        y: 322,
        h: 60,
        widths: [1.85, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1.85],
      },
      // Row 4: ZXCV
      {
        y: 394,
        h: 60,
        widths: [2.35, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2.35],
      },
      // Row 5: Modifiers + Spacebar + Arrows
      {
        y: 466,
        h: 62,
        widths: [1.05, 1.05, 1.05, 1.35, 5.2, 1.35, 1.05, 1, 1, 1],
      },
    ];

    const wellInnerX = 204;
    const wellInnerW = 1128;
    const keyGap = 10;

    rowConfigs.forEach((row) => {
      const totalUnits = row.widths.reduce((sum, u) => sum + u, 0);
      const unitW = (wellInnerW - keyGap * (row.widths.length - 1)) / totalUnits;
      let cursorX = wellInnerX;

      row.widths.forEach((units, colIdx) => {
        const kw = units * unitW;
        drawRoundedRect(ctx, cursorX, row.y, kw, row.h, 8);
        ctx.fillStyle = "#14171e";
        ctx.fill();
        ctx.strokeStyle = "rgba(255, 255, 255, 0.065)";
        ctx.lineWidth = 1.25;
        ctx.stroke();

        // Subtle crisp white backlit legend dot/bar on keycaps
        if (row.touchIdLast && colIdx === row.widths.length - 1) {
          // Glossy circular Touch ID sapphire ring
          ctx.beginPath();
          ctx.arc(cursorX + kw / 2, row.y + row.h / 2, 18, 0, Math.PI * 2);
          ctx.fillStyle = "#0b0d11";
          ctx.fill();
          ctx.strokeStyle = "rgba(255, 255, 255, 0.22)";
          ctx.lineWidth = 2;
          ctx.stroke();
        } else if (units < 4) {
          ctx.fillStyle = "rgba(226, 236, 250, 0.16)";
          const barW = Math.min(kw * 0.34, 24);
          ctx.fillRect(cursorX + (kw - barW) / 2, row.y + row.h / 2 - 2, barW, 4);
        }

        cursorX += kw + keyGap;
      });
    });

    // Oversized MacBook Pro 16" Force Touch Glass Trackpad
    drawRoundedRect(ctx, 488, 576, 560, 344, 22);
    ctx.fillStyle = "#2d323c";
    ctx.fill();
    ctx.strokeStyle = "rgba(255, 255, 255, 0.11)";
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

export function createScreenTextures(
  projects: PublicProjectListItem[],
  ownerName: string,
  onUpdate?: () => void,
): ScreenTextureBundle {
  const primary = projects[0] ?? null;
  const secondary = projects[1] ?? primary;

  const canvas0 = document.createElement("canvas");
  canvas0.width = 1440;
  canvas0.height = 900;
  drawProjectOverviewScreen(canvas0, primary, ownerName, "FEATURED CASE 01");

  const canvas1 = document.createElement("canvas");
  canvas1.width = 1440;
  canvas1.height = 900;
  drawArchitectureScreen(canvas1, primary, ownerName);

  const canvas2 = document.createElement("canvas");
  canvas2.width = 1440;
  canvas2.height = 900;
  drawProjectOverviewScreen(canvas2, secondary, ownerName, "FEATURED CASE 02");

  const phoneCanvas = document.createElement("canvas");
  phoneCanvas.width = 720;
  phoneCanvas.height = 1560;
  drawPhoneScreen(phoneCanvas, secondary, ownerName);

  const makeTex = (canvas: HTMLCanvasElement) => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    tex.needsUpdate = true;
    return tex;
  };

  const tex0 = makeTex(canvas0);
  const tex1 = makeTex(canvas1);
  const tex2 = makeTex(canvas2);
  const phoneTex = makeTex(phoneCanvas);
  const keyboardTexture = createMacBookKeyboardTexture();

  let disposed = false;
  const pendingImages: HTMLImageElement[] = [];

  function loadCoverInto(url: string | undefined, onLoaded: (img: HTMLImageElement) => void) {
    if (!url || typeof window === "undefined") return;
    const img = new window.Image();
    img.crossOrigin = "anonymous";
    pendingImages.push(img);
    img.onload = () => {
      if (disposed) return;
      onLoaded(img);
      onUpdate?.();
    };
    img.src = url;
  }

  loadCoverInto(primary?.cover?.url, (img) => {
    drawProjectOverviewScreen(canvas0, primary, ownerName, "FEATURED CASE 01", img);
    tex0.needsUpdate = true;
    if (secondary === primary) {
      drawProjectOverviewScreen(canvas2, secondary, ownerName, "FEATURED CASE 02", img);
      tex2.needsUpdate = true;
      drawPhoneScreen(phoneCanvas, secondary, ownerName, img);
      phoneTex.needsUpdate = true;
    }
  });

  if (secondary && secondary !== primary) {
    loadCoverInto(secondary.cover?.url, (img) => {
      drawProjectOverviewScreen(canvas2, secondary, ownerName, "FEATURED CASE 02", img);
      tex2.needsUpdate = true;
      drawPhoneScreen(phoneCanvas, secondary, ownerName, img);
      phoneTex.needsUpdate = true;
    });
  }

  return {
    laptopScreens: [tex0, tex1, tex2],
    phoneScreen: phoneTex,
    keyboardTexture,
    dispose() {
      disposed = true;
      for (const img of pendingImages) {
        img.onload = null;
        img.onerror = null;
      }
      tex0.dispose();
      tex1.dispose();
      tex2.dispose();
      phoneTex.dispose();
      keyboardTexture.dispose();
    },
  };
}
