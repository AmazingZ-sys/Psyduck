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
  // Word-aware tokenization for Latin words while keeping character wrapping for CJK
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

function drawStudioBackdrop(ctx: CanvasRenderingContext2D, width: number, height: number) {
  const bg = ctx.createLinearGradient(0, 0, width, height);
  bg.addColorStop(0, "#0c1118");
  bg.addColorStop(0.55, "#121a24");
  bg.addColorStop(1, "#0d131c");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Subtle emerald-teal radial studio illumination
  const glow = ctx.createRadialGradient(
    width * 0.25,
    height * 0.15,
    20,
    width * 0.25,
    height * 0.15,
    width * 0.65,
  );
  glow.addColorStop(0, "rgba(83, 231, 195, 0.20)");
  glow.addColorStop(1, "rgba(83, 231, 195, 0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);

  // Precision hairline grid
  ctx.strokeStyle = "rgba(242, 246, 252, 0.045)";
  ctx.lineWidth = 1;
  for (let x = 48; x < width; x += 48) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
    ctx.stroke();
  }
  for (let y = 48; y < height; y += 48) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
    ctx.stroke();
  }
}

function drawWindowChrome(ctx: CanvasRenderingContext2D, width: number, slugLabel: string) {
  ctx.fillStyle = "rgba(16, 22, 31, 0.92)";
  ctx.fillRect(0, 0, width, 46);
  ctx.strokeStyle = "rgba(255, 255, 255, 0.08)";
  ctx.beginPath();
  ctx.moveTo(0, 46);
  ctx.lineTo(width, 46);
  ctx.stroke();

  // Window indicator dots
  const dots = ["#ff5f57", "#febc2e", "#28c840"];
  dots.forEach((color, idx) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(26 + idx * 20, 23, 5.5, 0, Math.PI * 2);
    ctx.fill();
  });

  // Address pill
  drawRoundedRect(ctx, width / 2 - 150, 11, 300, 24, 12);
  ctx.fillStyle = "rgba(255, 255, 255, 0.06)";
  ctx.fill();
  ctx.fillStyle = "rgba(242, 246, 252, 0.65)";
  ctx.font = '500 12px "IBM Plex Mono", monospace';
  ctx.textAlign = "center";
  ctx.fillText(`studio.local/projects/${slugLabel}`, width / 2, 27);
  ctx.textAlign = "left";
}

function drawProjectOverviewScreen(
  canvas: HTMLCanvasElement,
  project: PublicProjectListItem | null,
  ownerName: string,
  coverImage?: HTMLImageElement,
) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const { width, height } = canvas;

  drawStudioBackdrop(ctx, width, height);
  drawWindowChrome(ctx, width, project?.slug ?? "featured-work");

  const title = project?.title || `${ownerName} · Flagship Platform`;
  const role = project?.role || "Lead Full-Stack Architect";
  const summary =
    project?.summary ||
    "高可靠全栈工程平台，融合服务端渲染、强类型 API 契约与 Apple 级精密交互设计。";
  const stack =
    project?.stack && project.stack.length > 0
      ? project.stack.slice(0, 5)
      : ["Next.js 16", "Hono API", "PostgreSQL 18", "Three.js", "TypeScript"];

  // Left editorial spec column
  drawRoundedRect(ctx, 48, 84, 168, 28, 14);
  ctx.fillStyle = "rgba(83, 231, 195, 0.16)";
  ctx.fill();
  ctx.fillStyle = "#53e7c3";
  ctx.font = '600 12px "IBM Plex Mono", monospace';
  ctx.fillText("FEATURED CASE 01", 64, 102);

  ctx.fillStyle = "#f2f6fc";
  ctx.font = '600 40px "Instrument Sans Variable", -apple-system, "PingFang SC", sans-serif';
  const afterTitleY = drawWrappedText(ctx, title, 48, 158, 430, 48, 2);

  ctx.fillStyle = "#53e7c3";
  ctx.font = '500 15px "IBM Plex Mono", monospace';
  ctx.fillText(role.slice(0, 34), 48, afterTitleY + 8);

  ctx.fillStyle = "#b4c0cc";
  ctx.font = '400 17px -apple-system, "PingFang SC", sans-serif';
  drawWrappedText(ctx, summary, 48, afterTitleY + 46, 420, 28, 4);

  // Stack pills
  let chipX = 48;
  let chipY = height - 108;
  ctx.font = '500 13px "IBM Plex Mono", monospace';
  for (const tech of stack) {
    const label = tech.slice(0, 16);
    const chipW = ctx.measureText(label).width + 26;
    if (chipX + chipW > 480) {
      chipX = 48;
      chipY += 38;
    }
    drawRoundedRect(ctx, chipX, chipY, chipW, 30, 15);
    ctx.fillStyle = "rgba(255, 255, 255, 0.06)";
    ctx.fill();
    ctx.strokeStyle = "rgba(242, 246, 252, 0.14)";
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = "#e6eef7";
    ctx.fillText(label, chipX + 13, chipY + 19);
    chipX += chipW + 10;
  }

  // Right visual preview frame
  const cardX = 508;
  const cardY = 84;
  const cardW = 468;
  const cardH = 492;
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 24);
  ctx.fillStyle = "#161e29";
  ctx.fill();
  ctx.strokeStyle = "rgba(242, 246, 252, 0.14)";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  if (coverImage && coverImage.naturalWidth > 0) {
    ctx.save();
    drawRoundedRect(ctx, cardX + 12, cardY + 12, cardW - 24, cardH - 84, 16);
    ctx.clip();
    // Draw cover image preserving cover aspect ratio
    const imgRatio = coverImage.naturalWidth / coverImage.naturalHeight;
    const targetW = cardW - 24;
    const targetH = cardH - 84;
    const targetRatio = targetW / targetH;
    let drawW = targetW;
    let drawH = targetH;
    let offsetX = cardX + 12;
    let offsetY = cardY + 12;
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
    // Crisp architectural dashboard mockup inside card
    drawRoundedRect(ctx, cardX + 18, cardY + 18, cardW - 36, 210, 16);
    const panelGrad = ctx.createLinearGradient(cardX, cardY, cardX + cardW, cardY + 240);
    panelGrad.addColorStop(0, "rgba(83, 231, 195, 0.22)");
    panelGrad.addColorStop(1, "rgba(102, 148, 255, 0.14)");
    ctx.fillStyle = panelGrad;
    ctx.fill();

    // Waveform telemetry line
    ctx.strokeStyle = "#53e7c3";
    ctx.lineWidth = 3;
    ctx.beginPath();
    const pts = [0.68, 0.52, 0.58, 0.36, 0.42, 0.25, 0.3, 0.18, 0.22];
    pts.forEach((p, idx) => {
      const px = cardX + 42 + idx * 48;
      const py = cardY + 46 + p * 145;
      if (idx === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.stroke();

    // Metric mini-cards
    const metrics = [
      { k: "LCP", v: "1.1s" },
      { k: "TYPE SAFE", v: "100%" },
      { k: "SSR HTML", v: "200 OK" },
    ];
    metrics.forEach((m, idx) => {
      const mx = cardX + 18 + idx * 148;
      drawRoundedRect(ctx, mx, cardY + 250, 136, 118, 16);
      ctx.fillStyle = "rgba(255, 255, 255, 0.04)";
      ctx.fill();
      ctx.strokeStyle = "rgba(255, 255, 255, 0.08)";
      ctx.stroke();
      ctx.fillStyle = "#94a3b8";
      ctx.font = '500 11px "IBM Plex Mono", monospace';
      ctx.fillText(m.k, mx + 16, cardY + 282);
      ctx.fillStyle = "#f2f6fc";
      ctx.font = '600 24px "Instrument Sans Variable", sans-serif';
      ctx.fillText(m.v, mx + 16, cardY + 332);
    });
  }

  ctx.fillStyle = "#94a3b8";
  ctx.font = '500 12px "IBM Plex Mono", monospace';
  ctx.fillText(project?.period || "2024 – 2026 · PRODUCTION", cardX + 22, cardY + cardH - 28);
  ctx.fillStyle = "#53e7c3";
  ctx.textAlign = "right";
  ctx.fillText("LIVE CASE STUDY →", cardX + cardW - 22, cardY + cardH - 28);
  ctx.textAlign = "left";
}

function drawArchitectureScreen(canvas: HTMLCanvasElement, project: PublicProjectListItem | null) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const { width, height } = canvas;

  drawStudioBackdrop(ctx, width, height);
  drawWindowChrome(ctx, width, "architecture-blueprint");

  ctx.fillStyle = "#53e7c3";
  ctx.font = '600 13px "IBM Plex Mono", monospace';
  ctx.fillText("02 · SYSTEM ARCHITECTURE & REAL-TIME SYNC", 48, 96);

  ctx.fillStyle = "#f2f6fc";
  ctx.font = '600 34px "Instrument Sans Variable", -apple-system, "PingFang SC", sans-serif';
  ctx.fillText(
    project ? `${project.title.slice(0, 26)} · 架构视图` : "端到端强类型架构与渲染管线",
    48,
    144,
  );

  // Three crisp architectural layer cards connected by directional beams
  const nodes = [
    {
      tag: "EDGE / APP ROUTER",
      title: "Next.js 16 RSC",
      lines: ["ISR 300s + Tag Cache", "Server Syntax Highlight", "Zero-JS Readable HTML"],
    },
    {
      tag: "API & CONTRACT",
      title: "Hono OpenAPI 3.1",
      lines: ["Zod Strict DTOs", "Better Auth + RBAC", "ETag / If-Match Guard"],
    },
    {
      tag: "PERSISTENCE",
      title: "PostgreSQL 18.7",
      lines: ["15-Table Versioned CMS", "Audit Log & Outbox", "HMAC Revalidate Hook"],
    },
  ];

  nodes.forEach((node, idx) => {
    const nx = 48 + idx * 320;
    const ny = 192;
    drawRoundedRect(ctx, nx, ny, 288, 250, 22);
    ctx.fillStyle = "rgba(24, 31, 40, 0.94)";
    ctx.fill();
    ctx.strokeStyle = idx === 1 ? "rgba(83, 231, 195, 0.55)" : "rgba(242, 246, 252, 0.14)";
    ctx.lineWidth = idx === 1 ? 2 : 1.25;
    ctx.stroke();

    ctx.fillStyle = "#53e7c3";
    ctx.font = '600 11px "IBM Plex Mono", monospace';
    ctx.fillText(node.tag, nx + 24, ny + 38);

    ctx.fillStyle = "#f2f6fc";
    ctx.font = '600 22px "Instrument Sans Variable", sans-serif';
    ctx.fillText(node.title, nx + 24, ny + 76);

    ctx.fillStyle = "#b4c0cc";
    ctx.font = '400 14px "IBM Plex Mono", monospace';
    node.lines.forEach((line, li) => {
      ctx.fillStyle = "#53e7c3";
      ctx.fillText("▸", nx + 24, ny + 124 + li * 34);
      ctx.fillStyle = "#cbd5e1";
      ctx.fillText(line, nx + 42, ny + 124 + li * 34);
    });

    if (idx < 2) {
      ctx.strokeStyle = "#53e7c3";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(nx + 288, ny + 125);
      ctx.lineTo(nx + 320, ny + 125);
      ctx.stroke();
    }
  });

  // Bottom status bar
  drawRoundedRect(ctx, 48, height - 122, width - 96, 68, 18);
  ctx.fillStyle = "rgba(83, 231, 195, 0.08)";
  ctx.fill();
  ctx.strokeStyle = "rgba(83, 231, 195, 0.25)";
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.fillStyle = "#53e7c3";
  ctx.font = '600 13px "IBM Plex Mono", monospace';
  ctx.fillText("PIPELINE STATUS: VERIFIED", 72, height - 83);
  ctx.fillStyle = "#cbd5e1";
  ctx.textAlign = "right";
  ctx.fillText("DPR CAPPED ≤ 1.5 · DEMAND RENDER · AUTO GPU CLEANUP", width - 72, height - 83);
  ctx.textAlign = "left";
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

  drawStudioBackdrop(ctx, width, height);

  // iOS-style status bar
  ctx.fillStyle = "#f2f6fc";
  ctx.font = '600 18px "Instrument Sans Variable", sans-serif';
  ctx.fillText("9:41", 34, 48);
  ctx.fillStyle = "#53e7c3";
  ctx.font = '500 14px "IBM Plex Mono", monospace';
  ctx.textAlign = "right";
  ctx.fillText("5G · 100%", width - 34, 48);
  ctx.textAlign = "left";

  // Dynamic Island indicator
  drawRoundedRect(ctx, width / 2 - 64, 24, 128, 32, 16);
  ctx.fillStyle = "#05070a";
  ctx.fill();

  // Badge
  drawRoundedRect(ctx, 34, 108, 178, 32, 16);
  ctx.fillStyle = "rgba(83, 231, 195, 0.16)";
  ctx.fill();
  ctx.fillStyle = "#53e7c3";
  ctx.font = '600 13px "IBM Plex Mono", monospace';
  ctx.fillText("MOBILE · 390PX", 52, 129);

  // Heading
  ctx.fillStyle = "#f2f6fc";
  ctx.font = '600 38px "Instrument Sans Variable", -apple-system, "PingFang SC", sans-serif';
  const nextY = drawWrappedText(
    ctx,
    project?.title || `${ownerName} Mobile`,
    34,
    194,
    width - 68,
    46,
    2,
  );

  ctx.fillStyle = "#94a3b8";
  ctx.font = '400 18px -apple-system, "PingFang SC", sans-serif';
  drawWrappedText(
    ctx,
    project?.summary || "面向触控与单手浏览精细调校的响应式作品集与阅读体验。",
    34,
    nextY + 14,
    width - 68,
    28,
    3,
  );

  // Framed preview card
  const boxY = 396;
  const boxH = 380;
  drawRoundedRect(ctx, 34, boxY, width - 68, boxH, 28);
  ctx.fillStyle = "#161f2b";
  ctx.fill();
  ctx.strokeStyle = "rgba(242, 246, 252, 0.14)";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  if (coverImage && coverImage.naturalWidth > 0) {
    ctx.save();
    drawRoundedRect(ctx, 44, boxY + 10, width - 88, boxH - 20, 22);
    ctx.clip();
    ctx.drawImage(coverImage, 44, boxY + 10, width - 88, boxH - 20);
    ctx.restore();
  } else {
    const grad = ctx.createLinearGradient(34, boxY, width - 34, boxY + boxH);
    grad.addColorStop(0, "rgba(83, 231, 195, 0.25)");
    grad.addColorStop(1, "rgba(102, 148, 255, 0.16)");
    drawRoundedRect(ctx, 48, boxY + 16, width - 96, 210, 20);
    ctx.fillStyle = grad;
    ctx.fill();

    ctx.fillStyle = "#f2f6fc";
    ctx.font = '600 22px "Instrument Sans Variable", sans-serif';
    ctx.fillText("Adaptive Layout", 72, boxY + 278);
    ctx.fillStyle = "#94a3b8";
    ctx.font = '400 15px "IBM Plex Mono", monospace';
    ctx.fillText("ZERO OVERFLOW · 44PX TARGETS", 72, boxY + 314);
  }

  // Stack pills
  const stack =
    project?.stack && project.stack.length > 0
      ? project.stack.slice(0, 3)
      : ["Next.js", "Tailwind", "Hono"];
  let sx = 34;
  ctx.font = '500 14px "IBM Plex Mono", monospace';
  for (const tech of stack) {
    const label = tech.slice(0, 12);
    const w = ctx.measureText(label).width + 26;
    if (sx + w > width - 34) break;
    drawRoundedRect(ctx, sx, 816, w, 36, 18);
    ctx.fillStyle = "rgba(255, 255, 255, 0.06)";
    ctx.fill();
    ctx.fillStyle = "#e6eef7";
    ctx.fillText(label, sx + 13, 839);
    sx += w + 10;
  }

  // Bottom CTA bar
  drawRoundedRect(ctx, 34, height - 146, width - 68, 62, 31);
  ctx.fillStyle = "#53e7c3";
  ctx.fill();
  ctx.fillStyle = "#10141b";
  ctx.font = '600 20px "Instrument Sans Variable", -apple-system, "PingFang SC", sans-serif';
  ctx.textAlign = "center";
  ctx.fillText("查看完整案例详情 →", width / 2, height - 108);
  ctx.textAlign = "left";

  // Home indicator bar
  drawRoundedRect(ctx, width / 2 - 72, height - 30, 144, 6, 3);
  ctx.fillStyle = "rgba(255, 255, 255, 0.4)";
  ctx.fill();
}

function createKeyboardTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 640;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    // Anodized space-black aluminum deck
    ctx.fillStyle = "#1b212b";
    ctx.fillRect(0, 0, 1024, 640);

    // Subtle speaker grille dots on left & right
    ctx.fillStyle = "rgba(0, 0, 0, 0.45)";
    for (let y = 78; y < 342; y += 10) {
      for (let x = 28; x < 84; x += 10) {
        ctx.fillRect(x, y, 3, 3);
        ctx.fillRect(1024 - x - 3, y, 3, 3);
      }
    }

    // Recessed keyboard well
    drawRoundedRect(ctx, 108, 64, 808, 300, 14);
    ctx.fillStyle = "#0e1218";
    ctx.fill();

    // Keycap rows
    const rows = [14, 14, 13, 12, 7];
    const rowY = [78, 130, 182, 234, 288];
    rows.forEach((cols, rIdx) => {
      const gap = 8;
      const totalWidth = 784;
      const keyW = (totalWidth - gap * (cols - 1)) / cols;
      for (let c = 0; c < cols; c++) {
        const kx = 120 + c * (keyW + gap);
        drawRoundedRect(ctx, kx, rowY[rIdx], keyW, 42, 6);
        ctx.fillStyle = "#1a202a";
        ctx.fill();
        ctx.strokeStyle = "rgba(255, 255, 255, 0.06)";
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    });

    // Precision glass trackpad
    drawRoundedRect(ctx, 326, 396, 372, 204, 16);
    ctx.fillStyle = "#222935";
    ctx.fill();
    ctx.strokeStyle = "rgba(255, 255, 255, 0.09)";
    ctx.lineWidth = 1.5;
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
  canvas0.width = 1024;
  canvas0.height = 640;
  drawProjectOverviewScreen(canvas0, primary, ownerName);

  const canvas1 = document.createElement("canvas");
  canvas1.width = 1024;
  canvas1.height = 640;
  drawArchitectureScreen(canvas1, primary);

  const canvas2 = document.createElement("canvas");
  canvas2.width = 1024;
  canvas2.height = 640;
  drawProjectOverviewScreen(canvas2, secondary, ownerName);

  const phoneCanvas = document.createElement("canvas");
  phoneCanvas.width = 540;
  phoneCanvas.height = 1080;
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
  const keyboardTexture = createKeyboardTexture();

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
    drawProjectOverviewScreen(canvas0, primary, ownerName, img);
    tex0.needsUpdate = true;
    if (secondary === primary) {
      drawProjectOverviewScreen(canvas2, secondary, ownerName, img);
      tex2.needsUpdate = true;
      drawPhoneScreen(phoneCanvas, secondary, ownerName, img);
      phoneTex.needsUpdate = true;
    }
  });

  if (secondary && secondary !== primary) {
    loadCoverInto(secondary.cover?.url, (img) => {
      drawProjectOverviewScreen(canvas2, secondary, ownerName, img);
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
