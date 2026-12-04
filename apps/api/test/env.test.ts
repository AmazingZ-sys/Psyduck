import { describe, expect, it } from "vitest";
import { readApiEnv } from "../src/env.js";

describe("API environment", () => {
  it("uses local defaults and allows an unconfigured database in development", () => {
    expect(readApiEnv({})).toEqual({
      NODE_ENV: "development",
      API_HOST: "127.0.0.1",
      API_PORT: 4000,
      APP_ORIGIN: "http://localhost:3000",
      MEDIA_STORAGE_DRIVER: "local",
      MEDIA_LOCAL_DIR: ".data/media",
      SERVICE_VERSION: "1.0.0",
    });
  });

  it("accepts a PostgreSQL URL, explicit listener, and high-entropy production auth secret", () => {
    const secret = "p9K4mR7xQ2vL8nT5wY1zB6cF3hJ0dA8e";
    expect(
      readApiEnv({
        NODE_ENV: "production",
        API_HOST: "::1",
        API_PORT: "4100",
        APP_ORIGIN: "https://portfolio.psyduck.dev",
        DATABASE_URL: "postgresql://psyduck_app:StrongProdPass987!@db.internal:5432/psyduck",
        BETTER_AUTH_SECRET: secret,
        SERVICE_VERSION: "v1.0.0",
      }),
    ).toMatchObject({
      NODE_ENV: "production",
      API_HOST: "::1",
      API_PORT: 4100,
      APP_ORIGIN: "https://portfolio.psyduck.dev",
      DATABASE_URL: "postgresql://psyduck_app:StrongProdPass987!@db.internal:5432/psyduck",
      BETTER_AUTH_SECRET: secret,
      SERVICE_VERSION: "v1.0.0",
    });
  });

  it("requires BETTER_AUTH_SECRET in production when DATABASE_URL is configured", () => {
    expect(() =>
      readApiEnv({
        NODE_ENV: "production",
        APP_ORIGIN: "https://portfolio.psyduck.dev",
        DATABASE_URL: "postgresql://psyduck_app:StrongProdPass987!@db.internal:5432/psyduck",
      }),
    ).toThrow("Invalid API environment variables: BETTER_AUTH_SECRET");
  });

  it("rejects development credentials, localhost origins, and placeholder secrets in production", () => {
    expect(() =>
      readApiEnv({
        NODE_ENV: "production",
        DEPLOYMENT_ENV: "production",
        APP_ORIGIN: "http://localhost:3000",
        DATABASE_URL: "postgresql://psyduck:local-psyduck@127.0.0.1:5432/psyduck",
        BETTER_AUTH_SECRET: "replace-with-at-least-32-random-characters",
        RATE_LIMIT_SECRET: "dev-rate-limit-secret",
        UPLOAD_SIGNING_SECRET: "aaaaaaaaaaaaaaaaaaaaaaaa",
        SERVICE_VERSION: "0.0.0-dev",
      }),
    ).toThrow(
      "Invalid API environment variables: DATABASE_URL, BETTER_AUTH_SECRET, RATE_LIMIT_SECRET, UPLOAD_SIGNING_SECRET, APP_ORIGIN, SERVICE_VERSION",
    );
  });

  it("allows internal staging HTTP origin while still rejecting dev secrets", () => {
    expect(
      readApiEnv({
        NODE_ENV: "production",
        DEPLOYMENT_ENV: "staging",
        APP_ORIGIN: "http://127.0.0.1:3100",
        DATABASE_URL: "postgresql://psyduck_stg:StagePass7419!@postgres:5432/psyduck",
        BETTER_AUTH_SECRET: "s7N2pW9kX4mQ8vR1tZ5bC3fH6jL0eA4u",
        SERVICE_VERSION: "v1.0.0-rc.1",
      }),
    ).toMatchObject({
      NODE_ENV: "production",
      DEPLOYMENT_ENV: "staging",
      APP_ORIGIN: "http://127.0.0.1:3100",
      SERVICE_VERSION: "v1.0.0-rc.1",
    });

    expect(() =>
      readApiEnv({
        NODE_ENV: "production",
        DEPLOYMENT_ENV: "staging",
        APP_ORIGIN: "http://127.0.0.1:3100",
        DATABASE_URL: "postgresql://psyduck:local-psyduck@postgres:5432/psyduck",
        BETTER_AUTH_SECRET: "s7N2pW9kX4mQ8vR1tZ5bC3fH6jL0eA4u",
      }),
    ).toThrow("Invalid API environment variables: DATABASE_URL");
  });

  it("requires S3 settings when MEDIA_STORAGE_DRIVER is s3", () => {
    expect(() =>
      readApiEnv({
        MEDIA_STORAGE_DRIVER: "s3",
      }),
    ).toThrow(
      "Invalid API environment variables: S3_ENDPOINT, S3_BUCKET, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY",
    );
  });

  it("reports invalid variable names without logging their values", () => {
    expect(() =>
      readApiEnv({ API_HOST: "http://localhost", API_PORT: "65536", DATABASE_URL: "secret-pass" }),
    ).toThrow("Invalid API environment variables: API_HOST, API_PORT, DATABASE_URL");
  });
});
