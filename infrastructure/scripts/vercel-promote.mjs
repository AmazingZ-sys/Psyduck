#!/usr/bin/env node

function parseArgs(argv) {
  const args = {
    url: "",
    rollback: false,
    timeoutMs: 15_000,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--url" && argv[i + 1]) {
      args.url = argv[i + 1];
      i += 1;
    } else if (arg === "--rollback") {
      args.rollback = true;
    } else if (arg === "--timeout-ms" && argv[i + 1]) {
      args.timeoutMs = Number.parseInt(argv[i + 1], 10);
      i += 1;
    }
  }
  return args;
}

function teamQuery(orgId) {
  return orgId && orgId.startsWith("team_") ? `teamId=${encodeURIComponent(orgId)}` : "";
}

function withTeamQuery(baseUrl, orgId) {
  const q = teamQuery(orgId);
  if (!q) return baseUrl;
  return baseUrl.includes("?") ? `${baseUrl}&${q}` : `${baseUrl}?${q}`;
}

async function vercelApi(path, { method = "GET", token, orgId, body, timeoutMs }) {
  const url = withTeamQuery(`https://api.vercel.com${path}`, orgId);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
      signal: controller.signal,
    });
    const text = await response.text();
    let json = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      json = null;
    }
    return { status: response.status, ok: response.ok, json, text };
  } finally {
    clearTimeout(timer);
  }
}

async function resolveDeploymentId({ urlOrId, projectId, token, orgId, timeoutMs }) {
  const trimmed = urlOrId.trim();
  if (trimmed.startsWith("dpl_")) {
    return trimmed;
  }

  let hostOrId = trimmed;
  if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
    hostOrId = new URL(trimmed).hostname;
  }

  const lookup = await vercelApi(`/v13/deployments/${encodeURIComponent(hostOrId)}`, {
    token,
    orgId,
    timeoutMs,
  });

  if (!lookup.ok || !lookup.json?.id) {
    throw new Error(
      `Failed to resolve Vercel deployment ID for '${hostOrId}' (HTTP ${lookup.status}): ${lookup.text.slice(0, 300)}`,
    );
  }

  if (lookup.json.projectId && lookup.json.projectId !== projectId) {
    throw new Error(
      `Deployment '${lookup.json.id}' belongs to project '${lookup.json.projectId}', expected '${projectId}'.`,
    );
  }

  return lookup.json.id;
}

async function findPreviousProductionDeploymentId({ projectId, token, orgId, timeoutMs }) {
  const list = await vercelApi(
    `/v6/deployments?projectId=${encodeURIComponent(projectId)}&target=production&state=READY&limit=10`,
    { token, orgId, timeoutMs },
  );

  if (!list.ok || !Array.isArray(list.json?.deployments)) {
    throw new Error(
      `Failed to list production deployments (HTTP ${list.status}): ${list.text.slice(0, 300)}`,
    );
  }

  const deployments = list.json.deployments;
  if (deployments.length < 2) {
    throw new Error(
      `Cannot auto-rollback: found only ${deployments.length} READY production deployment(s).`,
    );
  }

  const previous = deployments[1];
  const id = previous.uid ?? previous.id;
  if (!id) {
    throw new Error("Previous production deployment entry is missing an ID.");
  }
  return id;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const token = (process.env.VERCEL_TOKEN ?? "").trim();
  const projectId = (process.env.VERCEL_PROJECT_ID ?? "").trim();
  const orgId = (process.env.VERCEL_ORG_ID ?? "").trim();

  if (!token || !projectId) {
    console.error("VERCEL_TOKEN and VERCEL_PROJECT_ID environment variables are required.");
    process.exit(1);
  }

  if (!args.rollback && !args.url) {
    console.error(
      "Usage: vercel-promote.mjs --url <deployment-url-or-id> | --rollback [--url <target>]",
    );
    process.exit(1);
  }

  const deploymentId = args.url
    ? await resolveDeploymentId({
        urlOrId: args.url,
        projectId,
        token,
        orgId,
        timeoutMs: args.timeoutMs,
      })
    : await findPreviousProductionDeploymentId({
        projectId,
        token,
        orgId,
        timeoutMs: args.timeoutMs,
      });

  const promote = await vercelApi(
    `/v10/projects/${encodeURIComponent(projectId)}/promote/${encodeURIComponent(deploymentId)}`,
    {
      method: "POST",
      token,
      orgId,
      timeoutMs: args.timeoutMs,
    },
  );

  if (!promote.ok) {
    console.error(
      `Vercel promote API failed for ${deploymentId} (HTTP ${promote.status}): ${promote.text.slice(0, 400)}`,
    );
    process.exit(1);
  }

  // Allow brief edge alias propagation before post-promote smoke checks hit the production domain.
  await new Promise((resolve) => setTimeout(resolve, 4_000));

  console.info(
    JSON.stringify({
      ok: true,
      action: args.rollback ? "rollback" : "promote",
      projectId,
      deploymentId,
      status: promote.status,
    }),
  );
}

main().catch((error) => {
  console.error(
    "Vercel promote script failed:",
    error instanceof Error ? error.message : String(error),
  );
  process.exit(1);
});
