#!/usr/bin/env node
import { readFileSync } from "node:fs";

const DEV_HOSTNAMES = new Set(["localhost", "127.0.0.1", "::1", "[::1]", "0.0.0.0"]);

const FORBIDDEN_PATTERNS = [
  /replace[-_]?with/iu,
  /replace[-_]?me/iu,
  /changeme/iu,
  /^dev[-_]/iu,
  /^local[-_]/iu,
  /^test[-_]/iu,
  /local-psyduck/iu,
  /your-domain\.com/iu,
  /example\.com/iu,
];

function parseArgs(argv) {
  const result = { envFile: "", useStdin: false, mode: "production" };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if ((arg === "--env-file" || arg === "--file") && argv[i + 1]) {
      result.envFile = argv[i + 1];
      i += 1;
    } else if (arg === "--stdin") {
      result.useStdin = true;
    } else if (arg === "--mode" && argv[i + 1]) {
      result.mode = argv[i + 1];
      i += 1;
    }
  }
  return result;
}

function parseEnvFile(content) {
  const vars = {};
  for (const rawLine of content.split(/\r?\n/u)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) {
      continue;
    }
    const separator = line.indexOf("=");
    if (separator <= 0) {
      continue;
    }
    const key = line.slice(0, separator).trim();
    let value = line.slice(separator + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    vars[key] = value;
  }
  return vars;
}

function isWeakOrPlaceholder(value) {
  const trimmed = value.trim();
  if (!trimmed || /^(.)\1+$/u.test(trimmed) || new Set(trimmed).size < 6) {
    return true;
  }
  return FORBIDDEN_PATTERNS.some((pattern) => pattern.test(trimmed));
}

function parseUrl(value) {
  try {
    return new URL(value);
  } catch {
    return null;
  }
}

function isDevHost(hostname) {
  const lower = hostname.toLowerCase();
  return DEV_HOSTNAMES.has(lower) || lower.endsWith(".local") || lower.endsWith(".localhost");
}

function validate(vars, mode) {
  const errors = [];
  const isStrictProd = mode === "production";

  if (vars.NODE_ENV !== "production") {
    errors.push("NODE_ENV must be set to production");
  }

  if (isStrictProd && vars.DEPLOYMENT_ENV !== "production") {
    errors.push("DEPLOYMENT_ENV must be set to production");
  }

  if (!isStrictProd && vars.DEPLOYMENT_ENV !== "staging" && vars.DEPLOYMENT_ENV !== "production") {
    errors.push("DEPLOYMENT_ENV must be staging or production");
  }

  if (vars.SERVICE_VERSION) {
    errors.push(
      "SERVICE_VERSION must not be hardcoded in runtime env file (it is baked into the release image)",
    );
  }

  if (vars.ADMIN_PASSWORD) {
    errors.push("ADMIN_PASSWORD must not be stored in long-lived runtime env files");
  }

  const nextPublicKeys = Object.keys(vars).filter((key) => key.startsWith("NEXT_PUBLIC_"));
  if (nextPublicKeys.length > 0) {
    errors.push(
      `Frontend NEXT_PUBLIC_* keys do not belong in API env: ${nextPublicKeys.join(", ")}`,
    );
  }

  if (!vars.DATABASE_URL) {
    errors.push("DATABASE_URL is required");
  } else {
    const dbUrl = parseUrl(vars.DATABASE_URL);
    if (!dbUrl || !/^postgres(?:ql)?:$/u.test(dbUrl.protocol) || !dbUrl.hostname) {
      errors.push("DATABASE_URL must be a valid PostgreSQL URL");
    } else {
      const password = decodeURIComponent(dbUrl.password || "");
      const lowered = password.toLowerCase();
      if (
        !password ||
        password.length < 12 ||
        lowered === "local-psyduck" ||
        lowered === "postgres" ||
        lowered === "password" ||
        isWeakOrPlaceholder(password)
      ) {
        errors.push("DATABASE_URL password must be strong and non-development");
      }
    }
  }

  if (!vars.APP_ORIGIN) {
    errors.push("APP_ORIGIN is required");
  } else {
    const origin = parseUrl(vars.APP_ORIGIN);
    if (!origin || origin.href !== `${origin.origin}/`) {
      errors.push("APP_ORIGIN must be a clean HTTP(S) origin without path or query");
    } else if (isStrictProd) {
      if (origin.protocol !== "https:" || isDevHost(origin.hostname)) {
        errors.push("APP_ORIGIN must use HTTPS and a non-localhost domain in production");
      }
      if (FORBIDDEN_PATTERNS.some((pattern) => pattern.test(origin.hostname))) {
        errors.push("APP_ORIGIN must not use a placeholder domain in production");
      }
    }
  }

  const secretRules = [
    ["BETTER_AUTH_SECRET", 32],
    ["RATE_LIMIT_SECRET", 16],
    ["UPLOAD_SIGNING_SECRET", 16],
  ];
  for (const [key, minLen] of secretRules) {
    const val = vars[key];
    if (!val || val.length < minLen || isWeakOrPlaceholder(val)) {
      errors.push(`${key} must be configured with a high-entropy secret (>= ${minLen} chars)`);
    }
  }

  const driver = vars.MEDIA_STORAGE_DRIVER ?? "local";
  if (driver !== "s3" && driver !== "local") {
    errors.push("MEDIA_STORAGE_DRIVER must be either s3 or local");
  }

  if (driver === "local" && isStrictProd && !vars.MEDIA_LOCAL_DIR) {
    errors.push(
      "MEDIA_LOCAL_DIR must be explicitly set when MEDIA_STORAGE_DRIVER=local in production",
    );
  }

  if (driver === "s3") {
    const endpoint = vars.S3_ENDPOINT ? parseUrl(vars.S3_ENDPOINT) : null;
    if (!endpoint || endpoint.protocol !== "https:" || isWeakOrPlaceholder(vars.S3_ENDPOINT)) {
      errors.push("S3_ENDPOINT must be a valid HTTPS endpoint");
    }
    for (const key of ["S3_BUCKET", "S3_ACCESS_KEY_ID", "S3_SECRET_ACCESS_KEY"]) {
      if (!vars[key] || isWeakOrPlaceholder(vars[key])) {
        errors.push(`${key} must be configured with a real non-placeholder value`);
      }
    }
  }

  return errors;
}

const { envFile, useStdin, mode } = parseArgs(process.argv.slice(2));
if (!envFile && !useStdin) {
  console.error(
    "Usage: validate-prod-env.mjs (--env-file <path> | --stdin) [--mode production|staging]",
  );
  process.exit(1);
}
if (mode !== "production" && mode !== "staging") {
  console.error("Mode must be production or staging.");
  process.exit(1);
}

let content;
try {
  content = useStdin ? readFileSync(0, "utf8") : readFileSync(envFile, "utf8");
} catch (error) {
  console.error(
    `Cannot read env source ${useStdin ? "stdin" : envFile}: ${error instanceof Error ? error.message : String(error)}`,
  );
  process.exit(1);
}

const vars = parseEnvFile(content);
const errors = validate(vars, mode);

if (errors.length > 0) {
  console.error(JSON.stringify({ valid: false, mode, errors }, null, 2));
  process.exit(1);
}

console.info(JSON.stringify({ valid: true, mode, checkedKeys: Object.keys(vars).length }));
