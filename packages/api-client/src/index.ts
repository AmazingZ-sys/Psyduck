import type { AppType } from "@psyduck/api/types";
import { hc } from "hono/client";

export function createApiClient(baseUrl: string): ReturnType<typeof hc<AppType>> {
  return hc<AppType>(baseUrl);
}
