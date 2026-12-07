import * as THREE from "three";
import type { PublicProjectListItem } from "@/lib/server/public-api";
import { selectShowcaseProjects, type ShowcaseDeviceMode } from "./story-state";

export interface DesktopTextureBundle {
  kind: "desktop";
  laptopScreens: [THREE.CanvasTexture, THREE.CanvasTexture, THREE.CanvasTexture];
  keyboardTexture: THREE.CanvasTexture;
  dispose: () => void;
}

export interface MobileTextureBundle {
  kind: "mobile";
  phoneScreens: [THREE.CanvasTexture, THREE.CanvasTexture, THREE.CanvasTexture];
  dispose: () => void;
}

export type ScreenTextureBundle = DesktopTextureBundle | MobileTextureBundle;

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
  const rawTokens = text.match(/[A-Za-z0-9._:/-]+|\s+|[^\sA-Za-z0-9._:/-]/g) ?? [...text];
  // Keep closing/separating punctuation glued to the preceding token to avoid orphan leading punctuation.
  const tokens: string[] = [];
  for (const tok of rawTokens) {
    if (tokens.length > 0 && /^[、，。：；！？）)》】]+$/.test(tok)) {
      tokens[tokens.length - 1] += tok;
    } else {
      tokens.push(tok);
    }
  }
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
        const cleanEnd = line.trimEnd().replace(/[（(《【、，：:]+$/, "");
        ctx.fillText(`${cleanEnd}…`, x, cursorY);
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

function makeFastCanvasTexture(canvas: HTMLCanvasElement): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = false;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = 2;
  tex.needsUpdate = true;
  return tex;
}

function drawStudioBackdrop(ctx: CanvasRenderingContext2D, width: number, height: number) {
  const bg = ctx.createLinearGradient(0, 0, width, height);
  bg.addColorStop(0, "#060910");
  bg.addColorStop(0.55, "#0d1420");
  bg.addColorStop(1, "#060910");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  const bloom1 = ctx.createRadialGradient(
    width * 0.22,
    height * 0.18,
    16,
    width * 0.22,
    height * 0.18,
    width * 0.52,
  );
  bloom1.addColorStop(0, "rgba(83, 231, 195, 0.2)");
  bloom1.addColorStop(1, "rgba(83, 231, 195, 0)");
  ctx.fillStyle = bloom1;
  ctx.fillRect(0, 0, width, height);

  const bloom2 = ctx.createRadialGradient(
    width * 0.82,
    height * 0.82,
    16,
    width * 0.82,
    height * 0.82,
    width * 0.48,
  );
  bloom2.addColorStop(0, "rgba(96, 152, 255, 0.16)");
  bloom2.addColorStop(1, "rgba(96, 152, 255, 0)");
  ctx.fillStyle = bloom2;
  ctx.fillRect(0, 0, width, height);
}

function getMobileBannerSubtitle(project: PublicProjectListItem | null): string {
  switch (project?.slug) {
    case "wondercv-ai-platform":
      return "WonderAI · SSR · PDF 单一事实源";
    case "wondercv-mobile-app":
      return "Android · iOS · 鸿蒙 · 小程序";
    case "b4fomo-desktop-nft":
      return "Electron · Node MVC · SQLite3";
    case "ordz-bitboy-web3":
      return "ECDSA 验签 · 18 域后台 · 掌机";
    case "wechat-im-copilot":
      return "Electron 34 · Python Sidecar";
    default:
      return "Web · Node.js · AI 全栈架构";
  }
}

function compactTechPill(tech: string): string {
  if (tech === "JavaScript (ES6+)") return "ES6+";
  if (tech === "HTML5 Gamepad API") return "Gamepad API";
  if (tech === "React Native WebView Bridge") return "WebView Bridge";
  if (tech === "Python Django/Flask") return "Django / Flask";
  return tech.length > 15 ? `${tech.slice(0, 14)}…` : tech;
}

function getProjectKpis(project: PublicProjectListItem | null): Array<{ k: string; v: string }> {
  const slug = project?.slug ?? "";
  if (slug === "wondercv-ai-platform") {
    return [
      { k: "服务规模", v: "10M+" },
      { k: "PDF 导出", v: "+30%" },
      { k: "付费转化", v: "+30%" },
    ];
  }
  if (slug === "wondercv-mobile-app") {
    return [
      { k: "覆盖终端", v: "4 端" },
      { k: "打包耗时", v: "<10m" },
      { k: "维护成本", v: "-60%" },
    ];
  }
  if (slug === "ordz-rush-game") {
    return [
      { k: "游戏引擎", v: "Phaser 3" },
      { k: "内置关卡", v: "22 关" },
      { k: "外设适配", v: "手柄" },
    ];
  }
  if (slug === "b4fomo-desktop-nft") {
    return [
      { k: "本地存储", v: "SQLite3" },
      { k: "扩展解析", v: "CRX3" },
      { k: "实时行情", v: "Worker" },
    ];
  }
  if (slug === "ordz-bitboy-web3") {
    return [
      { k: "硬件出货", v: "2,000+" },
      { k: "运营域", v: "18 域" },
      { k: "钱包适配", v: "6 大钱包" },
    ];
  }
  return [
    { k: "全栈架构", v: "Web/App" },
    { k: "AI 工程", v: "SSE/ReAct" },
    { k: "持续交付", v: "CI/CD" },
  ];
}

function drawRushMiniArtwork(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
) {
  drawRoundedRect(ctx, x, y, w, h, 14);
  const grad = ctx.createLinearGradient(x, y, x, y + h);
  grad.addColorStop(0, "#101b2f");
  grad.addColorStop(1, "#0a101c");
  ctx.fillStyle = grad;
  ctx.fill();

  // Retro HUD strip inside game canvas
  ctx.fillStyle = "#53e7c3";
  ctx.font = '600 11px "IBM Plex Mono", monospace';
  ctx.fillText("SCORE 02400    COINS 0018    WORLD 1-A", x + 16, y + 26);

  // Pixel platforms
  ctx.fillStyle = "#2b4263";
  ctx.fillRect(x + 16, y + h - 32, w - 32, 16);
  ctx.fillRect(x + 80, y + h - 84, 96, 12);
  ctx.fillRect(x + w - 165, y + h - 118, 112, 12);

  // Golden collectible coins
  ctx.fillStyle = "#fbbf24";
  const coinCoords = [
    [x + 104, y + h - 104],
    [x + 132, y + h - 104],
    [x + w - 135, y + h - 138],
    [x + w - 105, y + h - 138],
  ];
  for (const [cx, cy] of coinCoords) {
    ctx.beginPath();
    ctx.arc(cx, cy, 6, 0, Math.PI * 2);
    ctx.fill();
  }

  // Player pixel sprite
  ctx.fillStyle = "#53e7c3";
  ctx.fillRect(x + 48, y + h - 56, 20, 24);
  ctx.fillStyle = "#081018";
  ctx.fillRect(x + 60, y + h - 50, 4, 4);

  // Moving fire hazard blocks
  ctx.fillStyle = "#fb7185";
  ctx.fillRect(x + 210, y + h - 48, 16, 16);
  ctx.fillRect(x + w - 82, y + h - 80, 14, 14);
}

function drawDesktopProjectScreen(
  canvas: HTMLCanvasElement,
  project: PublicProjectListItem | null,
  ownerName: string,
  indexLabel: string,
  coverImage?: HTMLImageElement,
) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const width = 1024;
  const height = 640;
  const scaleX = canvas.width / width;
  const scaleY = canvas.height / height;
  ctx.save();
  ctx.setTransform(scaleX, 0, 0, scaleY, 0, 0);

  drawStudioBackdrop(ctx, width, height);

  // Subtle desktop top status strip (kept slim so fullscreen top utility bar stays clear)
  ctx.fillStyle = "rgba(8, 12, 19, 0.72)";
  ctx.fillRect(0, 0, width, 26);
  ctx.fillStyle = "rgba(232, 240, 250, 0.78)";
  ctx.font = '600 10px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
  ctx.fillText(ownerName, 24, 17);
  ctx.textAlign = "right";
  ctx.fillStyle = "rgba(232, 240, 250, 0.6)";
  ctx.font = '500 10px "IBM Plex Mono", monospace';
  ctx.fillText(`CASE ${indexLabel}`, width - 24, 17);
  ctx.textAlign = "left";

  // Centered floating application window with top/bottom HUD safe zones for 100% fullscreen viewing
  const winX = 42;
  const winY = 92;
  const winW = width - 84;
  const winH = height - 184;
  drawRoundedRect(ctx, winX, winY, winW, winH, 16);
  ctx.fillStyle = "rgba(15, 21, 31, 0.94)";
  ctx.fill();
  ctx.strokeStyle = "rgba(255, 255, 255, 0.11)";
  ctx.lineWidth = 1.25;
  ctx.stroke();

  // Window header chrome
  drawRoundedRect(ctx, winX, winY, winW, 34, 16);
  ctx.fillStyle = "rgba(20, 27, 39, 0.96)";
  ctx.fill();
  const dots = ["#ff5f57", "#febc2e", "#28c840"];
  dots.forEach((color, idx) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(winX + 18 + idx * 14, winY + 17, 4, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.fillStyle = "rgba(226, 236, 250, 0.65)";
  ctx.font = '500 10px "IBM Plex Mono", monospace';
  ctx.textAlign = "center";
  ctx.fillText(`/projects/${project?.slug ?? "featured"}`, winX + winW / 2, winY + 20);
  ctx.textAlign = "left";

  const colX = winX + 30;
  const title = project?.title || `${ownerName} · 全栈工程作品`;
  const role = project?.role || "全栈与多端研发工程师";
  const summary =
    project?.summary || "涵盖 AI 智能体流式交互、跨端统一架构、桌面全栈应用与高并发前端工程实践。";
  const stack =
    project?.stack && project.stack.length > 0
      ? project.stack.slice(0, 6)
      : ["Vue 3", "React", "TypeScript", "Node.js", "UniApp 3", "Docker"];

  // Index pill
  drawRoundedRect(ctx, colX, winY + 50, 138, 24, 12);
  ctx.fillStyle = "rgba(83, 231, 195, 0.15)";
  ctx.fill();
  ctx.fillStyle = "#53e7c3";
  ctx.font = '600 10px "IBM Plex Mono", monospace';
  ctx.fillText(`PROJECT · ${indexLabel}`, colX + 14, winY + 66);

  // Title
  ctx.fillStyle = "#f4f8ff";
  ctx.font = '600 26px "Instrument Sans Variable", -apple-system, "PingFang SC", sans-serif';
  const afterTitleY = drawWrappedText(ctx, title, colX, winY + 108, 430, 35, 2);

  // Role
  ctx.fillStyle = "#53e7c3";
  ctx.font = '500 12.5px "IBM Plex Mono", -apple-system, "PingFang SC", sans-serif';
  ctx.fillText(role.slice(0, 32), colX, afterTitleY + 8);

  // Summary
  ctx.fillStyle = "#b4c2d1";
  ctx.font = '400 13.5px -apple-system, "PingFang SC", sans-serif';
  drawWrappedText(ctx, summary, colX, afterTitleY + 36, 422, 22, 4);

  // Tech stack chips
  let chipX = colX;
  let chipY = winY + winH - 76;
  ctx.font = '500 11px "IBM Plex Mono", monospace';
  for (const tech of stack) {
    const label = tech.length > 18 ? `${tech.slice(0, 17)}…` : tech;
    const chipW = ctx.measureText(label).width + 20;
    if (chipX + chipW > colX + 432) {
      chipX = colX;
      chipY += 30;
    }
    drawRoundedRect(ctx, chipX, chipY, chipW, 24, 12);
    ctx.fillStyle = "rgba(255, 255, 255, 0.06)";
    ctx.fill();
    ctx.strokeStyle = "rgba(242, 246, 252, 0.14)";
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = "#e6eef7";
    ctx.fillText(label, chipX + 10, chipY + 16);
    chipX += chipW + 8;
  }

  // Right visual panel
  const cardX = winX + winW - 420;
  const cardY = winY + 48;
  const cardW = 394;
  const cardH = winH - 68;
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 16);
  ctx.fillStyle = "#111824";
  ctx.fill();
  ctx.strokeStyle = "rgba(242, 246, 252, 0.12)";
  ctx.lineWidth = 1;
  ctx.stroke();

  if (coverImage && coverImage.naturalWidth > 0) {
    ctx.save();
    drawRoundedRect(ctx, cardX + 10, cardY + 10, cardW - 20, cardH - 52, 12);
    ctx.clip();
    const imgRatio = coverImage.naturalWidth / coverImage.naturalHeight;
    const targetW = cardW - 20;
    const targetH = cardH - 52;
    const targetRatio = targetW / targetH;
    let drawW = targetW;
    let drawH = targetH;
    let offsetX = cardX + 10;
    let offsetY = cardY + 10;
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
    if (project?.slug === "ordz-rush-game") {
      drawRushMiniArtwork(ctx, cardX + 14, cardY + 14, cardW - 28, 174);
    } else {
      drawRoundedRect(ctx, cardX + 14, cardY + 14, cardW - 28, 174, 14);
      const panelGrad = ctx.createLinearGradient(cardX, cardY, cardX + cardW, cardY + 188);
      panelGrad.addColorStop(0, "rgba(83, 231, 195, 0.22)");
      panelGrad.addColorStop(0.55, "rgba(96, 152, 255, 0.14)");
      panelGrad.addColorStop(1, "rgba(18, 25, 37, 0.92)");
      ctx.fillStyle = panelGrad;
      ctx.fill();

      // Clean architectural wave
      ctx.strokeStyle = "#53e7c3";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      const pts = [0.74, 0.56, 0.62, 0.4, 0.45, 0.26, 0.31, 0.16, 0.2, 0.12];
      pts.forEach((p, idx) => {
        const px = cardX + 32 + idx * 35;
        const py = cardY + 42 + p * 116;
        if (idx === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.stroke();

      ctx.fillStyle = "rgba(242, 246, 252, 0.85)";
      ctx.font = '600 10px "IBM Plex Mono", monospace';
      ctx.fillText("PRODUCTION ARCHITECTURE · LIVE METRICS", cardX + 28, cardY + 38);
    }

    const metrics = getProjectKpis(project);
    metrics.forEach((m, idx) => {
      const mx = cardX + 14 + idx * 124;
      drawRoundedRect(ctx, mx, cardY + 202, 116, 114, 14);
      ctx.fillStyle = "rgba(255, 255, 255, 0.045)";
      ctx.fill();
      ctx.strokeStyle = "rgba(255, 255, 255, 0.09)";
      ctx.stroke();
      ctx.fillStyle = "#94a3b8";
      ctx.font = '500 11px "IBM Plex Mono", -apple-system, "PingFang SC", sans-serif';
      ctx.fillText(m.k, mx + 14, cardY + 234);
      ctx.fillStyle = "#f4f8ff";
      ctx.font = '600 22px "Instrument Sans Variable", -apple-system, "PingFang SC", sans-serif';
      ctx.fillText(m.v, mx + 14, cardY + 282);
    });
  }

  ctx.fillStyle = "#94a3b8";
  ctx.font = '500 11px "IBM Plex Mono", monospace';
  ctx.fillText(project?.period || "2020.08 — 2026.06", cardX + 16, cardY + cardH - 18);
  ctx.fillStyle = "#53e7c3";
  ctx.textAlign = "right";
  ctx.fillText("LIVE CASE · FULLSCREEN", cardX + cardW - 16, cardY + cardH - 18);
  ctx.textAlign = "left";
  ctx.restore();
}

function drawMobileProjectScreen(
  canvas: HTMLCanvasElement,
  project: PublicProjectListItem | null,
  ownerName: string,
  indexLabel: string,
  coverImage?: HTMLImageElement,
) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const width = 540;
  const height = 1170;
  const scaleX = canvas.width / width;
  const scaleY = canvas.height / height;
  ctx.save();
  ctx.setTransform(scaleX, 0, 0, scaleY, 0, 0);

  drawStudioBackdrop(ctx, width, height);

  // Clean subtle status bar (visible during 3D hero framing; top safe zone keeps real content clear at fullscreen)
  ctx.fillStyle = "rgba(244, 248, 255, 0.72)";
  ctx.font = "600 17px -apple-system, BlinkMacSystemFont, sans-serif";
  ctx.fillText("9:41", 34, 48);
  ctx.textAlign = "right";
  ctx.font = '600 13px "IBM Plex Mono", monospace';
  ctx.fillText("5G  100%", width - 34, 46);
  ctx.textAlign = "left";

  // Project badge (positioned safely below navbar + top utility bar in fullscreen)
  drawRoundedRect(ctx, 32, 188, 176, 32, 16);
  ctx.fillStyle = "rgba(83, 231, 195, 0.16)";
  ctx.fill();
  ctx.fillStyle = "#53e7c3";
  ctx.font = '600 12px "IBM Plex Mono", monospace';
  ctx.fillText(`PROJECT · ${indexLabel}`, 50, 209);

  // Title
  ctx.fillStyle = "#f4f8ff";
  ctx.font = '600 31px "Instrument Sans Variable", -apple-system, "PingFang SC", sans-serif';
  const nextY = drawWrappedText(
    ctx,
    project?.title || `${ownerName} · 移动端作品`,
    32,
    264,
    width - 64,
    40,
    2,
  );

  // Summary
  ctx.fillStyle = "#a7b6c8";
  ctx.font = '400 17px -apple-system, "PingFang SC", sans-serif';
  drawWrappedText(
    ctx,
    project?.summary ||
      "涵盖 Android / iOS / 鸿蒙 NEXT 多端应用架构、流式 AI 交互与跨端小游戏工程实践。",
    32,
    nextY + 12,
    width - 64,
    26,
    3,
  );

  // Central preview panel
  const boxY = 468;
  const boxH = 392;
  drawRoundedRect(ctx, 32, boxY, width - 64, boxH, 26);
  ctx.fillStyle = "#121a26";
  ctx.fill();
  ctx.strokeStyle = "rgba(242, 246, 252, 0.14)";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  if (coverImage && coverImage.naturalWidth > 0) {
    ctx.save();
    drawRoundedRect(ctx, 42, boxY + 10, width - 84, boxH - 20, 20);
    ctx.clip();
    ctx.drawImage(coverImage, 42, boxY + 10, width - 84, boxH - 20);
    ctx.restore();
  } else {
    if (project?.slug === "ordz-rush-game") {
      drawRushMiniArtwork(ctx, 48, boxY + 16, width - 96, 196);
    } else {
      const grad = ctx.createLinearGradient(32, boxY, width - 32, boxY + boxH);
      grad.addColorStop(0, "rgba(83, 231, 195, 0.24)");
      grad.addColorStop(0.55, "rgba(96, 152, 255, 0.18)");
      grad.addColorStop(1, "rgba(18, 25, 37, 0.92)");
      drawRoundedRect(ctx, 48, boxY + 16, width - 96, 188, 18);
      ctx.fillStyle = grad;
      ctx.fill();

      ctx.fillStyle = "rgba(255, 255, 255, 0.85)";
      ctx.font = '600 12px "IBM Plex Mono", monospace';
      ctx.fillText(project?.role?.slice(0, 28) || "MOBILE & CROSS-PLATFORM", 68, boxY + 48);

      ctx.fillStyle = "#ffffff";
      ctx.font = '600 21px "Instrument Sans Variable", -apple-system, "PingFang SC", sans-serif';
      ctx.fillText(getMobileBannerSubtitle(project), 68, boxY + 86);

      ctx.strokeStyle = "#53e7c3";
      ctx.lineWidth = 3;
      ctx.beginPath();
      const wave = [0.78, 0.62, 0.68, 0.46, 0.5, 0.3, 0.34, 0.18, 0.22];
      wave.forEach((p, idx) => {
        const wx = 68 + idx * 46;
        const wy = boxY + 106 + p * 78;
        if (idx === 0) ctx.moveTo(wx, wy);
        else ctx.lineTo(wx, wy);
      });
      ctx.stroke();
    }

    const metrics = getProjectKpis(project);
    metrics.forEach((item, idx) => {
      const ry = boxY + 224 + idx * 49;
      drawRoundedRect(ctx, 48, ry, width - 96, 40, 12);
      ctx.fillStyle = "rgba(255, 255, 255, 0.05)";
      ctx.fill();
      ctx.fillStyle = "#dbe4f0";
      ctx.font = '500 15px -apple-system, "PingFang SC", sans-serif';
      ctx.fillText(item.k, 66, ry + 26);
      ctx.fillStyle = "#53e7c3";
      ctx.font = '600 15px "IBM Plex Mono", -apple-system, "PingFang SC", sans-serif';
      ctx.textAlign = "right";
      ctx.fillText(item.v, width - 66, ry + 26);
      ctx.textAlign = "left";
    });
  }

  // Stack pills (safely above bottom dock in fullscreen)
  const stack =
    project?.stack && project.stack.length > 0
      ? project.stack.slice(0, 3)
      : ["UniApp 3", "Android / iOS", "Vue 3"];
  let sx = 32;
  ctx.font = '500 14px "IBM Plex Mono", -apple-system, "PingFang SC", sans-serif';
  for (const tech of stack) {
    const label = compactTechPill(tech);
    const w = ctx.measureText(label).width + 24;
    if (sx + w > width - 32) break;
    drawRoundedRect(ctx, sx, 892, w, 36, 18);
    ctx.fillStyle = "rgba(255, 255, 255, 0.07)";
    ctx.fill();
    ctx.strokeStyle = "rgba(255, 255, 255, 0.12)";
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = "#eef4fc";
    ctx.fillText(label, sx + 13, 915);
    sx += w + 10;
  }

  // Subtle timeline metadata line above bottom dock safe zone
  ctx.fillStyle = "#94a3b8";
  ctx.font = '500 13px "IBM Plex Mono", monospace';
  ctx.fillText(project?.period || "2020.08 — 2026.06", 34, 964);
  ctx.fillStyle = "#53e7c3";
  ctx.textAlign = "right";
  ctx.fillText("FULLSCREEN SHOWCASE", width - 34, 964);
  ctx.textAlign = "left";

  // Home indicator bar
  drawRoundedRect(ctx, width / 2 - 80, height - 28, 160, 6, 3);
  ctx.fillStyle = "rgba(255, 255, 255, 0.34)";
  ctx.fill();
  ctx.restore();
}

/**
 * Lightweight laptop keyboard deck texture (fast to generate on mount without thousands of arc() calls).
 */
function createLaptopKeyboardTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 640;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const deckGrad = ctx.createLinearGradient(0, 0, 0, 640);
    deckGrad.addColorStop(0, "#262a32");
    deckGrad.addColorStop(0.5, "#2b3039");
    deckGrad.addColorStop(1, "#242830");
    ctx.fillStyle = deckGrad;
    ctx.fillRect(0, 0, 1024, 640);

    // Subtle speaker grille bands (fast vector rectangles instead of 1,500 arc() calls)
    ctx.fillStyle = "rgba(6, 8, 12, 0.58)";
    for (let y = 72; y < 352; y += 8) {
      ctx.fillRect(32, y, 66, 2.5);
      ctx.fillRect(1024 - 98, y, 66, 2.5);
    }

    // Recessed keyboard well
    drawRoundedRect(ctx, 122, 62, 780, 300, 12);
    ctx.fillStyle = "#080a0e";
    ctx.fill();
    ctx.strokeStyle = "rgba(255, 255, 255, 0.07)";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    const rowConfigs: Array<{ y: number; h: number; widths: number[] }> = [
      { y: 74, h: 36, widths: [1.55, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1] },
      { y: 118, h: 40, widths: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1.55] },
      { y: 166, h: 40, widths: [1.55, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1] },
      { y: 214, h: 40, widths: [1.85, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1.85] },
      { y: 262, h: 40, widths: [2.35, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2.35] },
      { y: 310, h: 42, widths: [1.05, 1.05, 1.05, 1.35, 5.2, 1.35, 1.05, 1, 1, 1] },
    ];

    const wellInnerX = 136;
    const wellInnerW = 752;
    const keyGap = 7;

    rowConfigs.forEach((row) => {
      const totalUnits = row.widths.reduce((sum, u) => sum + u, 0);
      const unitW = (wellInnerW - keyGap * (row.widths.length - 1)) / totalUnits;
      let cursorX = wellInnerX;

      row.widths.forEach((units) => {
        const kw = units * unitW;
        drawRoundedRect(ctx, cursorX, row.y, kw, row.h, 5);
        ctx.fillStyle = "#141820";
        ctx.fill();
        ctx.strokeStyle = "rgba(255, 255, 255, 0.06)";
        ctx.lineWidth = 1;
        ctx.stroke();
        cursorX += kw + keyGap;
      });
    });

    // Trackpad
    drawRoundedRect(ctx, 326, 384, 372, 228, 15);
    ctx.fillStyle = "#2d323c";
    ctx.fill();
    ctx.strokeStyle = "rgba(255, 255, 255, 0.11)";
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  return makeFastCanvasTexture(canvas);
}

export function createScreenTextures(
  mode: ShowcaseDeviceMode,
  projects: PublicProjectListItem[],
  ownerName: string,
  onUpdate?: () => void,
): ScreenTextureBundle {
  const [p0, p1, p2] = selectShowcaseProjects(projects, mode);
  const selected = [p0, p1, p2] as const;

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

  if (mode === "mobile") {
    const canvases = selected.map((proj, idx) => {
      const c = document.createElement("canvas");
      // 4/3x HiDPI backing store (720x1560) for crisp edge-to-edge fullscreen mobile display
      c.width = 720;
      c.height = 1560;
      drawMobileProjectScreen(c, proj, ownerName, `0${idx + 1}`);
      return c;
    }) as [HTMLCanvasElement, HTMLCanvasElement, HTMLCanvasElement];

    const textures = canvases.map(makeFastCanvasTexture) as [
      THREE.CanvasTexture,
      THREE.CanvasTexture,
      THREE.CanvasTexture,
    ];

    selected.forEach((proj, idx) => {
      loadCoverInto(proj?.cover?.url, (img) => {
        drawMobileProjectScreen(canvases[idx], proj, ownerName, `0${idx + 1}`, img);
        textures[idx].needsUpdate = true;
      });
    });

    return {
      kind: "mobile",
      phoneScreens: textures,
      dispose() {
        disposed = true;
        for (const img of pendingImages) {
          img.onload = null;
          img.onerror = null;
        }
        textures.forEach((t) => t.dispose());
      },
    };
  }

  const canvases = selected.map((proj, idx) => {
    const c = document.createElement("canvas");
    // 1.5x HiDPI backing store (1536x960) so fullscreen zoomed laptop screen stays razor sharp
    c.width = 1536;
    c.height = 960;
    drawDesktopProjectScreen(c, proj, ownerName, `0${idx + 1}`);
    return c;
  }) as [HTMLCanvasElement, HTMLCanvasElement, HTMLCanvasElement];

  const textures = canvases.map(makeFastCanvasTexture) as [
    THREE.CanvasTexture,
    THREE.CanvasTexture,
    THREE.CanvasTexture,
  ];
  const keyboardTexture = createLaptopKeyboardTexture();

  selected.forEach((proj, idx) => {
    loadCoverInto(proj?.cover?.url, (img) => {
      drawDesktopProjectScreen(canvases[idx], proj, ownerName, `0${idx + 1}`, img);
      textures[idx].needsUpdate = true;
    });
  });

  return {
    kind: "desktop",
    laptopScreens: textures,
    keyboardTexture,
    dispose() {
      disposed = true;
      for (const img of pendingImages) {
        img.onload = null;
        img.onerror = null;
      }
      textures.forEach((t) => t.dispose());
      keyboardTexture.dispose();
    },
  };
}
