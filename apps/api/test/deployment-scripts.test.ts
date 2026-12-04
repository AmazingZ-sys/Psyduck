import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, describe, expect, it } from "vitest";

const REPO_ROOT = resolve(import.meta.dirname, "../../..");
const tempDirs: string[] = [];

function createTempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), "psyduck-deploy-test-"));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) {
      rmSync(dir, { recursive: true, force: true });
    }
  }
});

describe("production deployment scripts and workflow guardrails", () => {
  it("validate-prod-env.mjs rejects development credentials and placeholder secrets in production mode", () => {
    const dir = createTempDir();
    const badEnvPath = join(dir, "bad.env");
    writeFileSync(
      badEnvPath,
      [
        "NODE_ENV=development",
        "DEPLOYMENT_ENV=production",
        "APP_ORIGIN=http://localhost:3000",
        "DATABASE_URL=postgresql://psyduck:local-psyduck@127.0.0.1:5432/psyduck",
        "BETTER_AUTH_SECRET=replace-with-at-least-32-random-characters",
        "RATE_LIMIT_SECRET=dev-rate-limit",
        "UPLOAD_SIGNING_SECRET=aaaaaaaaaaaaaaaa",
        "MEDIA_STORAGE_DRIVER=local",
        "SERVICE_VERSION=v1.0.0",
        "ADMIN_PASSWORD=hardcoded-secret",
      ].join("\n"),
    );

    let stderr = "";
    let exitCode = 0;
    try {
      execFileSync(
        process.execPath,
        [
          join(REPO_ROOT, "infrastructure/scripts/validate-prod-env.mjs"),
          "--env-file",
          badEnvPath,
          "--mode",
          "production",
        ],
        { encoding: "utf8", stdio: "pipe" },
      );
    } catch (error) {
      const err = error as { status?: number; stderr?: string };
      exitCode = err.status ?? 1;
      stderr = err.stderr ?? "";
    }

    expect(exitCode).toBe(1);
    const parsed = JSON.parse(stderr) as { valid: boolean; errors: string[] };
    expect(parsed.valid).toBe(false);
    expect(parsed.errors.length).toBeGreaterThanOrEqual(8);
    expect(stderr).not.toContain("hardcoded-secret");
    expect(stderr).not.toContain("local-psyduck");
  });

  it("validate-prod-env.mjs accepts a valid production env with persistent local media volume", () => {
    const dir = createTempDir();
    const localProdEnvPath = join(dir, "prod-local.env");
    writeFileSync(
      localProdEnvPath,
      [
        "NODE_ENV=production",
        "DEPLOYMENT_ENV=production",
        "APP_ORIGIN=https://www.113324.xyz",
        "DATABASE_URL=postgresql://psyduck_app:P9k4Mr7Xq2Vl8Nt5!@postgres:5432/psyduck",
        "BETTER_AUTH_SECRET=9a4f2c8e1b7d6035a2c9e1f48b3d7a6c2e5f8014",
        "RATE_LIMIT_SECRET=7c2e9a4f1b8d6035c4e2a9f1",
        "UPLOAD_SIGNING_SECRET=5d1a8c3e9f2b7046d3a1e8c5",
        "MEDIA_STORAGE_DRIVER=local",
        "MEDIA_LOCAL_DIR=/workspace/apps/api/.data",
      ].join("\n"),
    );

    const stdout = execFileSync(
      process.execPath,
      [
        join(REPO_ROOT, "infrastructure/scripts/validate-prod-env.mjs"),
        "--env-file",
        localProdEnvPath,
        "--mode",
        "production",
      ],
      { encoding: "utf8" },
    );

    expect(JSON.parse(stdout)).toMatchObject({ valid: true, mode: "production" });
  });

  it("validate-prod-env.mjs accepts a valid production env file", () => {
    const dir = createTempDir();
    const goodEnvPath = join(dir, "prod.env");
    writeFileSync(
      goodEnvPath,
      [
        "NODE_ENV=production",
        "DEPLOYMENT_ENV=production",
        "APP_ORIGIN=https://portfolio.psyduck.dev",
        "DATABASE_URL=postgresql://psyduck_app:P9k4Mr7Xq2Vl8Nt5!@db.internal:5432/psyduck",
        "BETTER_AUTH_SECRET=9a4f2c8e1b7d6035a2c9e1f48b3d7a6c2e5f8014",
        "RATE_LIMIT_SECRET=7c2e9a4f1b8d6035c4e2a9f1",
        "UPLOAD_SIGNING_SECRET=5d1a8c3e9f2b7046d3a1e8c5",
        "MEDIA_STORAGE_DRIVER=s3",
        "S3_ENDPOINT=https://acct948271.r2.cloudflarestorage.com",
        "S3_REGION=auto",
        "S3_BUCKET=psyduck-prod-media",
        "S3_ACCESS_KEY_ID=AKIA948271PRODKEY",
        "S3_SECRET_ACCESS_KEY=S3ProdSecretValue84729104827193",
      ].join("\n"),
    );

    const stdout = execFileSync(
      process.execPath,
      [
        join(REPO_ROOT, "infrastructure/scripts/validate-prod-env.mjs"),
        "--env-file",
        goodEnvPath,
        "--mode",
        "production",
      ],
      { encoding: "utf8" },
    );

    expect(JSON.parse(stdout)).toMatchObject({ valid: true, mode: "production" });
  });

  it("notify-deploy.mjs writes structured failure and rollback audit summaries", () => {
    const dir = createTempDir();
    const summaryPath = join(dir, "step-summary.md");
    writeFileSync(summaryPath, "");

    const stdout = execFileSync(
      process.execPath,
      [
        join(REPO_ROOT, "infrastructure/scripts/notify-deploy.mjs"),
        "--status",
        "failure",
        "--stage",
        "deploy-api-vps",
        "--environment",
        "production",
        "--release",
        "v1.2.3",
        "--sha",
        "abcdef123456",
        "--notes",
        "Simulated failure report",
      ],
      {
        encoding: "utf8",
        env: { ...process.env, GITHUB_STEP_SUMMARY: summaryPath, DEPLOY_WEBHOOK_URL: "" },
      },
    );

    expect(JSON.parse(stdout)).toMatchObject({
      notified: true,
      status: "failure",
      stage: "deploy-api-vps",
      release: "v1.2.3",
    });

    const summary = readFileSync(summaryPath, "utf8");
    expect(summary).toContain("Deployment Report — v1.2.3 (FAILED)");
    expect(summary).toContain("deploy-api-vps");
    expect(summary).toContain("Simulated failure report");
  });

  it("enforces release/tag-only production trigger, zero SSH secrets in Actions, and disabled Vercel Git auto-deploy", () => {
    const releaseWorkflow = readFileSync(
      join(REPO_ROOT, ".github/workflows/release-deploy.yml"),
      "utf8",
    );
    expect(releaseWorkflow).toContain("release:");
    expect(releaseWorkflow).toContain("types: [published]");
    expect(releaseWorkflow).toContain('tags:\n      - "v*.*.*"');
    expect(releaseWorkflow).not.toMatch(/^\s+branches:/m);
    expect(releaseWorkflow).toContain("prerelease == false");
    expect(releaseWorkflow).toContain("vercel deploy --prod --skip-domain");
    expect(releaseWorkflow).toContain("vercel-promote.mjs");
    expect(releaseWorkflow).toContain("vps-update-api.sh");
    expect(releaseWorkflow).not.toContain("VPS_SSH_KEY");
    expect(releaseWorkflow).not.toContain("VPS_HOST");

    const rollbackWorkflow = readFileSync(
      join(REPO_ROOT, ".github/workflows/rollback.yml"),
      "utf8",
    );
    expect(rollbackWorkflow).toContain("vercel-promote.mjs --rollback");
    expect(rollbackWorkflow).toContain("vps-rollback-api.sh");
    expect(rollbackWorkflow).not.toContain("VPS_SSH_KEY");
    expect(rollbackWorkflow).not.toContain("VPS_HOST");

    const rootVercel = JSON.parse(readFileSync(join(REPO_ROOT, "vercel.json"), "utf8")) as {
      git?: { deploymentEnabled?: boolean };
    };
    const webVercel = JSON.parse(readFileSync(join(REPO_ROOT, "apps/web/vercel.json"), "utf8")) as {
      git?: { deploymentEnabled?: boolean };
    };
    expect(rootVercel.git?.deploymentEnabled).toBe(false);
    expect(webVercel.git?.deploymentEnabled).toBe(false);
  });
});
