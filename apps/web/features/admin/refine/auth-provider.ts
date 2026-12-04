"use client";

import type { AuthProvider } from "@refinedev/core";
import type { QueryClient } from "@tanstack/react-query";
import type { ServerAdminSession } from "@/lib/server/admin-session";
import { AdminApiError, adminFetchJson, formatAdminError } from "../lib/admin-api";

export function createAdminAuthProvider(queryClient: QueryClient): AuthProvider {
  return {
    async login(params: { email: string; password: string }) {
      try {
        const response = await fetch("/api/auth/sign-in/email", {
          method: "POST",
          credentials: "same-origin",
          cache: "no-store",
          headers: { "Content-Type": "application/json", Accept: "application/json" },
          body: JSON.stringify({
            email: params.email.trim(),
            password: params.password,
          }),
        });

        if (!response.ok) {
          let message = "邮箱或密码不正确。";
          if (response.status === 429) {
            const retryAfter = response.headers.get("retry-after") ?? "60";
            message = `登录尝试过多，请在 ${retryAfter} 秒后重试。`;
          } else {
            try {
              const json = (await response.json()) as {
                message?: string;
                error?: { message?: string };
              };
              if (json?.error?.message) message = json.error.message;
              else if (json?.message) message = json.message;
            } catch {
              // ignore non-json error bodies
            }
          }
          return {
            success: false,
            error: { name: "LoginError", message },
          };
        }

        // Verify active admin membership immediately after Better Auth login
        await adminFetchJson<ServerAdminSession>("/api/v1/admin/session", {
          suppressUnauthorizedEvent: true,
        });

        queryClient.clear();
        return {
          success: true,
          redirectTo: "/admin",
        };
      } catch (error) {
        return {
          success: false,
          error: {
            name: "LoginError",
            message: formatAdminError(error),
          },
        };
      }
    },

    async logout() {
      try {
        await fetch("/api/auth/sign-out", {
          method: "POST",
          credentials: "same-origin",
          cache: "no-store",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({}),
        });
      } catch {
        // Proceed with client cleanup even if network failed
      } finally {
        queryClient.clear();
      }

      return {
        success: true,
        redirectTo: "/admin/login",
      };
    },

    async check() {
      try {
        await adminFetchJson<ServerAdminSession>("/api/v1/admin/session", {
          suppressUnauthorizedEvent: true,
        });
        return { authenticated: true };
      } catch (error) {
        if (error instanceof AdminApiError && error.statusCode === 403) {
          return {
            authenticated: false,
            logout: true,
            redirectTo: "/admin/login?reason=forbidden",
            error: { name: "Forbidden", message: "当前账号没有后台访问权限或已被停用。" },
          };
        }
        return {
          authenticated: false,
          logout: true,
          redirectTo: "/admin/login?reason=expired",
          error: { name: "Unauthenticated", message: "登录状态已失效，请重新登录。" },
        };
      }
    },

    async onError(error) {
      if (error instanceof AdminApiError && error.statusCode === 401) {
        queryClient.clear();
        return {
          logout: true,
          redirectTo: "/admin/login?reason=expired",
          error,
        };
      }
      // 403 preserves session and surfaces permission error
      return { error };
    },

    async getPermissions() {
      try {
        const res = await adminFetchJson<ServerAdminSession>("/api/v1/admin/session", {
          suppressUnauthorizedEvent: true,
        });
        return res.data.user.role;
      } catch {
        return null;
      }
    },

    async getIdentity() {
      try {
        const res = await adminFetchJson<ServerAdminSession>("/api/v1/admin/session", {
          suppressUnauthorizedEvent: true,
        });
        return res.data.user;
      } catch {
        return null;
      }
    },
  };
}
