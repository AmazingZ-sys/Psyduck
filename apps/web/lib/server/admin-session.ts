import { cookies } from "next/headers";

export type ServerAdminSession = {
  user: {
    id: string;
    email: string;
    name: string;
    role: "owner" | "editor";
    status: "active" | "disabled";
  };
  session: {
    id: string;
    expiresAt: string;
  };
};

export type ServerSessionCheckResult =
  | { status: "authenticated"; data: ServerAdminSession }
  | { status: "unauthenticated" }
  | { status: "forbidden" }
  | { status: "unavailable" };

function getApiOrigin(): string {
  return process.env.API_ORIGIN ?? "http://127.0.0.1:4000";
}

export async function buildForwardedAuthCookieHeader(): Promise<string> {
  const cookieStore = await cookies();
  const forwarded = cookieStore
    .getAll()
    .filter(
      (cookie) => cookie.name.includes("better-auth") || cookie.name.includes("session_token"),
    )
    .map((cookie) => `${cookie.name}=${cookie.value}`);
  return forwarded.join("; ");
}

export async function getServerAdminSession(): Promise<ServerSessionCheckResult> {
  const cookieHeader = await buildForwardedAuthCookieHeader();
  if (!cookieHeader) {
    return { status: "unauthenticated" };
  }

  try {
    const response = await fetch(`${getApiOrigin()}/api/v1/admin/session`, {
      method: "GET",
      headers: {
        cookie: cookieHeader,
        accept: "application/json",
      },
      cache: "no-store",
      signal: AbortSignal.timeout(5_000),
    });

    if (response.status === 401) {
      return { status: "unauthenticated" };
    }
    if (response.status === 403) {
      return { status: "forbidden" };
    }
    if (!response.ok) {
      return { status: "unavailable" };
    }

    const body = (await response.json()) as { data?: ServerAdminSession };
    if (!body?.data?.user?.id) {
      return { status: "unauthenticated" };
    }

    return { status: "authenticated", data: body.data };
  } catch {
    return { status: "unavailable" };
  }
}
