import type { Database } from "@psyduck/database";
import type { AuthInstance } from "./auth/better-auth.js";
import type { RateLimiter } from "./middleware/rate-limit.js";
import type { RequestLogSink } from "./middleware/request-context.js";
import type { ApiRuntimeHandle } from "./runtime-handle.js";
import type { StorageAdapter } from "./storage/adapter.js";

export type ApiRuntime = {
  db?: Database;
  checkDatabase?: () => Promise<void>;
  auth?: AuthInstance;
  storage?: StorageAdapter;
  rateLimiter?: RateLimiter;
  appOrigin: string;
  rateLimitSecret: string;
  isProduction: boolean;
  serviceVersion: string;
  logSink?: RequestLogSink;
};

const runtimeStore = new WeakMap<ApiRuntimeHandle, ApiRuntime>();

export function wrapRuntime(runtime: ApiRuntime): ApiRuntimeHandle {
  const handle = {} as ApiRuntimeHandle;
  runtimeStore.set(handle, runtime);
  return handle;
}

export function unwrapRuntime(handle: ApiRuntimeHandle): ApiRuntime {
  const runtime = runtimeStore.get(handle);
  if (!runtime) {
    throw new Error("Invalid API runtime handle");
  }
  return runtime;
}
