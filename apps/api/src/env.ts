import { createHmac, randomBytes } from "node:crypto";
import { isIP } from "node:net";
import { z } from "zod";

const originSchema = z.string().refine((value) => {
  const url = URL.parse(value);
  return (
    url !== null &&
    (url.protocol === "http:" || url.protocol === "https:") &&
    url.href === `${url.origin}/` &&
    !url.username &&
    !url.password
  );
}, "Expected an HTTP(S) origin without path, query, fragment, or credentials");

const postgresUrlSchema = z.string().refine((value) => {
  const url = URL.parse(value);
  return url !== null && /^postgres(?:ql)?:$/u.test(url.protocol) && url.hostname !== "";
}, "Expected a PostgreSQL connection URL");

const optionalNonEmptyString = z
  .string()
  .transform((value) => value.trim())
  .pipe(z.string().min(1))
  .optional();

const DEV_HOSTNAMES = new Set(["localhost", "127.0.0.1", "::1", "[::1]", "0.0.0.0"]);

const FORBIDDEN_PROD_SECRET_PATTERNS = [
  /replace[-_]?with/iu,
  /replace[-_]?me/iu,
  /changeme/iu,
  /^dev[-_]/iu,
  /^local[-_]/iu,
  /^test[-_]/iu,
  /local-psyduck/iu,
  /example/iu,
];

function isDevHostname(hostname: string): boolean {
  const normalized = hostname.toLowerCase();
  return (
    DEV_HOSTNAMES.has(normalized) ||
    normalized.endsWith(".local") ||
    normalized.endsWith(".localhost")
  );
}

function isLowEntropyOrPlaceholderSecret(value: string): boolean {
  const trimmed = value.trim();
  if (/^(.)\1+$/u.test(trimmed)) {
    return true;
  }
  const uniqueChars = new Set(trimmed).size;
  if (uniqueChars < 6) {
    return true;
  }
  return FORBIDDEN_PROD_SECRET_PATTERNS.some((pattern) => pattern.test(trimmed));
}

function hasForbiddenProductionDatabaseCredentials(databaseUrl: string): boolean {
  const parsed = URL.parse(databaseUrl);
  if (!parsed) {
    return true;
  }
  const password = decodeURIComponent(parsed.password || "");
  if (!password) {
    return true;
  }
  const lowered = password.toLowerCase();
  return (
    lowered === "local-psyduck" ||
    lowered === "postgres" ||
    lowered === "password" ||
    lowered === "dev" ||
    lowered === "changeme" ||
    FORBIDDEN_PROD_SECRET_PATTERNS.some((pattern) => pattern.test(password))
  );
}

const environmentSchema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    DEPLOYMENT_ENV: z.enum(["development", "test", "staging", "production"]).optional(),
    API_HOST: z
      .string()
      .refine(
        (host) => isIP(host) !== 0 || /^[a-z\d](?:[a-z\d.-]*[a-z\d])?$/iu.test(host),
        "Expected a hostname or IP address",
      )
      .default("127.0.0.1"),
    API_PORT: z
      .string()
      .regex(/^\d+$/u)
      .transform(Number)
      .pipe(z.number().int().min(1).max(65_535))
      .prefault("4000"),
    DATABASE_URL: postgresUrlSchema.optional(),
    APP_ORIGIN: originSchema.default("http://localhost:3000"),
    BETTER_AUTH_SECRET: z.string().min(32).optional(),
    RATE_LIMIT_SECRET: z.string().min(16).optional(),
    UPLOAD_SIGNING_SECRET: z.string().min(16).optional(),
    MEDIA_STORAGE_DRIVER: z.enum(["local", "s3"]).default("local"),
    MEDIA_LOCAL_DIR: z.string().min(1).default(".data/media"),
    S3_ENDPOINT: z.string().url().optional(),
    S3_REGION: optionalNonEmptyString,
    S3_BUCKET: optionalNonEmptyString,
    S3_ACCESS_KEY_ID: optionalNonEmptyString,
    S3_SECRET_ACCESS_KEY: optionalNonEmptyString,
    TRUSTED_PROXY_IP_HEADER: z
      .string()
      .regex(/^[a-z0-9-]+$/i)
      .optional(),
    SERVICE_VERSION: z.string().min(1).max(64).default("1.0.0"),
  })
  .superRefine((data, ctx) => {
    if (data.MEDIA_STORAGE_DRIVER === "s3") {
      if (!data.S3_ENDPOINT) {
        ctx.addIssue({ code: "custom", path: ["S3_ENDPOINT"], message: "Required for S3 driver" });
      }
      if (!data.S3_BUCKET) {
        ctx.addIssue({ code: "custom", path: ["S3_BUCKET"], message: "Required for S3 driver" });
      }
      if (!data.S3_ACCESS_KEY_ID) {
        ctx.addIssue({
          code: "custom",
          path: ["S3_ACCESS_KEY_ID"],
          message: "Required for S3 driver",
        });
      }
      if (!data.S3_SECRET_ACCESS_KEY) {
        ctx.addIssue({
          code: "custom",
          path: ["S3_SECRET_ACCESS_KEY"],
          message: "Required for S3 driver",
        });
      }
    }

    const effectiveDeploymentEnv =
      data.DEPLOYMENT_ENV ?? (data.NODE_ENV === "production" ? "production" : data.NODE_ENV);
    const isProductionRuntime = data.NODE_ENV === "production";
    const isStrictProduction = effectiveDeploymentEnv === "production";

    if (isProductionRuntime) {
      if (data.DATABASE_URL && !data.BETTER_AUTH_SECRET) {
        ctx.addIssue({
          code: "custom",
          path: ["BETTER_AUTH_SECRET"],
          message: "BETTER_AUTH_SECRET is required in production when DATABASE_URL is configured",
        });
      }

      if (data.DATABASE_URL && hasForbiddenProductionDatabaseCredentials(data.DATABASE_URL)) {
        ctx.addIssue({
          code: "custom",
          path: ["DATABASE_URL"],
          message: "DATABASE_URL must not use empty, placeholder, or local development credentials",
        });
      }

      if (data.BETTER_AUTH_SECRET && isLowEntropyOrPlaceholderSecret(data.BETTER_AUTH_SECRET)) {
        ctx.addIssue({
          code: "custom",
          path: ["BETTER_AUTH_SECRET"],
          message: "BETTER_AUTH_SECRET must be a high-entropy non-placeholder secret",
        });
      }

      if (data.RATE_LIMIT_SECRET && isLowEntropyOrPlaceholderSecret(data.RATE_LIMIT_SECRET)) {
        ctx.addIssue({
          code: "custom",
          path: ["RATE_LIMIT_SECRET"],
          message: "RATE_LIMIT_SECRET must be a high-entropy non-placeholder secret",
        });
      }

      if (
        data.UPLOAD_SIGNING_SECRET &&
        isLowEntropyOrPlaceholderSecret(data.UPLOAD_SIGNING_SECRET)
      ) {
        ctx.addIssue({
          code: "custom",
          path: ["UPLOAD_SIGNING_SECRET"],
          message: "UPLOAD_SIGNING_SECRET must be a high-entropy non-placeholder secret",
        });
      }
    }

    if (isStrictProduction) {
      const originUrl = URL.parse(data.APP_ORIGIN);
      if (!originUrl || originUrl.protocol !== "https:" || isDevHostname(originUrl.hostname)) {
        ctx.addIssue({
          code: "custom",
          path: ["APP_ORIGIN"],
          message: "APP_ORIGIN must be a non-localhost HTTPS origin in production",
        });
      }

      if (data.DEPLOYMENT_ENV === "production") {
        if (!data.DATABASE_URL) {
          ctx.addIssue({
            code: "custom",
            path: ["DATABASE_URL"],
            message: "DATABASE_URL is required when DEPLOYMENT_ENV=production",
          });
        }
        if (!data.BETTER_AUTH_SECRET) {
          ctx.addIssue({
            code: "custom",
            path: ["BETTER_AUTH_SECRET"],
            message: "BETTER_AUTH_SECRET is required when DEPLOYMENT_ENV=production",
          });
        }
        if (!data.RATE_LIMIT_SECRET) {
          ctx.addIssue({
            code: "custom",
            path: ["RATE_LIMIT_SECRET"],
            message: "RATE_LIMIT_SECRET is required when DEPLOYMENT_ENV=production",
          });
        }
        if (!data.UPLOAD_SIGNING_SECRET) {
          ctx.addIssue({
            code: "custom",
            path: ["UPLOAD_SIGNING_SECRET"],
            message: "UPLOAD_SIGNING_SECRET is required when DEPLOYMENT_ENV=production",
          });
        }
        if (/(?:^|[-.])dev(?:$|[-.])/iu.test(data.SERVICE_VERSION)) {
          ctx.addIssue({
            code: "custom",
            path: ["SERVICE_VERSION"],
            message: "SERVICE_VERSION must not be a development version in production",
          });
        }
      }
    }
  });

export type ApiEnv = z.infer<typeof environmentSchema>;

const fallbackProcessSecret = randomBytes(32).toString("hex");

function deriveSecret(base: string, purpose: string): string {
  return createHmac("sha256", base).update(purpose).digest("hex");
}

export function resolveRuntimeSecrets(env: ApiEnv) {
  const authSecret = env.BETTER_AUTH_SECRET ?? fallbackProcessSecret;
  return {
    betterAuthSecret: authSecret,
    rateLimitSecret: env.RATE_LIMIT_SECRET ?? deriveSecret(authSecret, "psyduck-rate-limit"),
    uploadSigningSecret:
      env.UPLOAD_SIGNING_SECRET ?? deriveSecret(authSecret, "psyduck-local-upload"),
  };
}

export function readApiEnv(environment: NodeJS.ProcessEnv = process.env): ApiEnv {
  const result = environmentSchema.safeParse(environment);

  if (!result.success) {
    const invalidVariables = [...new Set(result.error.issues.map((issue) => issue.path.join(".")))];
    throw new Error(`Invalid API environment variables: ${invalidVariables.join(", ")}`);
  }

  return result.data;
}
