#!/usr/bin/env node
import { appendFileSync } from "node:fs";

function parseArgs(argv) {
  const args = {
    status: "success",
    stage: "complete",
    environment: "production",
    release: "unknown",
    sha: "unknown",
    imageDigest: "",
    webUrl: "",
    runUrl: "",
    notes: "",
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    const next = argv[i + 1];
    if (!next) continue;
    if (arg === "--status") {
      args.status = next;
      i += 1;
    } else if (arg === "--stage") {
      args.stage = next;
      i += 1;
    } else if (arg === "--environment") {
      args.environment = next;
      i += 1;
    } else if (arg === "--release") {
      args.release = next;
      i += 1;
    } else if (arg === "--sha") {
      args.sha = next;
      i += 1;
    } else if (arg === "--image-digest") {
      args.imageDigest = next;
      i += 1;
    } else if (arg === "--web-url") {
      args.webUrl = next;
      i += 1;
    } else if (arg === "--run-url") {
      args.runUrl = next;
      i += 1;
    } else if (arg === "--notes") {
      args.notes = next;
      i += 1;
    }
  }
  return args;
}

function formatSummaryMarkdown(args) {
  const icon =
    args.status === "success" ? "SUCCEEDED" : args.status === "rollback" ? "ROLLED BACK" : "FAILED";
  const rows = [
    ["Status", `**${icon}**`],
    ["Environment", `\`${args.environment}\``],
    ["Release", `\`${args.release}\``],
    ["Stage", `\`${args.stage}\``],
    ["Commit", `\`${args.sha}\``],
    ...(args.imageDigest ? [["API Image Digest", `\`${args.imageDigest}\``]] : []),
    ...(args.webUrl ? [["Web URL", args.webUrl]] : []),
    ...(args.runUrl ? [["Workflow Run", args.runUrl]] : []),
    ...(args.notes ? [["Notes", args.notes]] : []),
  ];

  return [
    `## Deployment Report — ${args.release} (${icon})`,
    "",
    "| Field | Value |",
    "| --- | --- |",
    ...rows.map(([key, value]) => `| ${key} | ${value} |`),
    "",
  ].join("\n");
}

function buildWebhookPayload(webhookUrl, args) {
  const title = `[Psyduck ${args.environment}] Release ${args.release} ${args.status.toUpperCase()} (stage: ${args.stage})`;
  const lines = [
    title,
    `Commit: ${args.sha}`,
    ...(args.imageDigest ? [`API Digest: ${args.imageDigest}`] : []),
    ...(args.webUrl ? [`Web: ${args.webUrl}`] : []),
    ...(args.runUrl ? [`Run: ${args.runUrl}`] : []),
    ...(args.notes ? [`Notes: ${args.notes}`] : []),
  ];

  let host = "";
  try {
    host = new URL(webhookUrl).hostname.toLowerCase();
  } catch {
    // Fall back to generic JSON webhook payload when URL cannot be parsed.
  }
  if (host.includes("discord.com") || host.includes("discordapp.com")) {
    return { content: lines.join("\n") };
  }
  if (host.includes("hooks.slack.com")) {
    return { text: lines.join("\n") };
  }
  return {
    event: "psyduck.deployment",
    timestamp: new Date().toISOString(),
    ...args,
    message: lines.join(" | "),
  };
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const summaryPath = process.env.GITHUB_STEP_SUMMARY;
  if (summaryPath) {
    appendFileSync(summaryPath, formatSummaryMarkdown(args), "utf8");
  }

  const webhookUrl = (process.env.DEPLOY_WEBHOOK_URL ?? "").trim();
  let webhookSent = false;

  if (webhookUrl) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10_000);
    try {
      const response = await fetch(webhookUrl, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(buildWebhookPayload(webhookUrl, args)),
        signal: controller.signal,
      });
      if (!response.ok) {
        console.warn(`Deployment notification webhook returned HTTP ${response.status}.`);
      } else {
        webhookSent = true;
      }
    } catch (error) {
      console.warn(
        `Deployment notification webhook failed: ${error instanceof Error ? error.message : String(error)}`,
      );
    } finally {
      clearTimeout(timer);
    }
  }

  console.info(
    JSON.stringify({
      notified: true,
      webhookConfigured: Boolean(webhookUrl),
      webhookSent,
      status: args.status,
      stage: args.stage,
      environment: args.environment,
      release: args.release,
    }),
  );
}

main().catch((error) => {
  console.error(
    "Notification script failed:",
    error instanceof Error ? error.message : String(error),
  );
  process.exit(1);
});
