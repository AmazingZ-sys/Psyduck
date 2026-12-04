"use client";

import type { ErrorDetail, MediaKind, Pagination } from "@psyduck/contracts";

export class AdminApiError extends Error {
  readonly statusCode: number;
  readonly code: string;
  readonly details?: ErrorDetail[];
  readonly requestId?: string;
  readonly retryAfter?: number;

  constructor(params: {
    statusCode: number;
    code: string;
    message: string;
    details?: ErrorDetail[];
    requestId?: string;
    retryAfter?: number;
  }) {
    super(params.message);
    this.name = "AdminApiError";
    this.statusCode = params.statusCode;
    this.code = params.code;
    this.details = params.details;
    this.requestId = params.requestId;
    this.retryAfter = params.retryAfter;
  }
}

type UnauthorizedListener = () => void;
const unauthorizedListeners = new Set<UnauthorizedListener>();

export function onAdminUnauthorized(listener: UnauthorizedListener): () => void {
  unauthorizedListeners.add(listener);
  return () => {
    unauthorizedListeners.delete(listener);
  };
}

export function emitAdminUnauthorized(): void {
  for (const listener of unauthorizedListeners) {
    listener();
  }
}

export type AdminFetchResult<T> = {
  data: T;
  pagination?: Pagination;
  etag: string | null;
  status: number;
};

export function etagFromVersion(version?: number | null, etag?: string | null): string | undefined {
  if (etag && etag.trim()) return etag.trim();
  if (typeof version === "number" && Number.isInteger(version) && version >= 1) {
    return `"v${version}"`;
  }
  return undefined;
}

export async function adminFetchJson<T>(
  path: string,
  options: {
    method?: string;
    body?: unknown;
    etag?: string;
    headers?: Record<string, string>;
    suppressUnauthorizedEvent?: boolean;
  } = {},
): Promise<AdminFetchResult<T>> {
  const headers: Record<string, string> = {
    accept: "application/json",
    ...(options.headers ?? {}),
  };

  if (options.etag) {
    headers["If-Match"] = options.etag;
  }

  let body: BodyInit | undefined;
  if (options.body !== undefined) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(options.body);
  }

  const response = await fetch(path, {
    method: options.method ?? "GET",
    credentials: "same-origin",
    cache: "no-store",
    headers,
    body,
  });

  const etag = response.headers.get("etag");
  const requestId = response.headers.get("x-request-id") ?? undefined;
  const retryAfterHeader = response.headers.get("retry-after");
  const retryAfter = retryAfterHeader ? Number.parseInt(retryAfterHeader, 10) : undefined;

  if (response.status === 204) {
    return { data: undefined as T, etag, status: 204 };
  }

  let json: Record<string, unknown> | null = null;
  const contentType = response.headers.get("content-type") ?? "";
  if (contentType.includes("application/json")) {
    try {
      json = (await response.json()) as Record<string, unknown>;
    } catch {
      json = null;
    }
  }

  if (!response.ok) {
    const errObj = (json?.error ?? null) as {
      code?: string;
      message?: string;
      details?: ErrorDetail[];
      requestId?: string;
    } | null;
    const error = new AdminApiError({
      statusCode: response.status,
      code: errObj?.code ?? (response.status === 401 ? "UNAUTHENTICATED" : "REQUEST_FAILED"),
      message: errObj?.message ?? `请求失败（HTTP ${response.status}）`,
      details: errObj?.details,
      requestId: errObj?.requestId ?? requestId,
      retryAfter: Number.isFinite(retryAfter) ? retryAfter : undefined,
    });

    if (response.status === 401 && !options.suppressUnauthorizedEvent) {
      emitAdminUnauthorized();
    }

    throw error;
  }

  const data = (json && "data" in json ? json.data : json) as T;
  const pagination = (json && "pagination" in json ? json.pagination : undefined) as
    Pagination | undefined;

  return { data, pagination, etag, status: response.status };
}

export type UploadedMediaAsset = {
  id: string;
  kind: MediaKind;
  state: string;
  mimeType: string;
  sizeBytes: number;
  sha256: string | null;
  width: number | null;
  height: number | null;
  altText: string | null;
  variants: Array<"original" | "display" | "thumbnail">;
  visibility: "private" | "public_eligible";
  version: number;
  uploadedBy: string | null;
  referencedByCount: number;
  expiresAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export async function uploadAdminMediaFile(
  file: File,
  kind: MediaKind,
): Promise<UploadedMediaAsset> {
  const mimeType = file.type || (kind === "pdf" ? "application/pdf" : "image/png");
  const initRes = await adminFetchJson<{
    mediaId: string;
    uploadUrl: string;
    headers: Record<string, string>;
    expiresAt: string;
  }>("/api/v1/admin/media/uploads", {
    method: "POST",
    body: {
      kind,
      mimeType,
      sizeBytes: file.size,
    },
  });

  const putHeaders: Record<string, string> = {
    ...(initRes.data.headers ?? {}),
  };

  const putResponse = await fetch(initRes.data.uploadUrl, {
    method: "PUT",
    credentials: initRes.data.uploadUrl.startsWith("/") ? "same-origin" : "omit",
    headers: putHeaders,
    body: file,
  });

  if (!putResponse.ok) {
    throw new AdminApiError({
      statusCode: putResponse.status,
      code: "UPLOAD_FAILED",
      message: `文件暂存上传失败（HTTP ${putResponse.status}）`,
    });
  }

  const completeRes = await adminFetchJson<UploadedMediaAsset>(
    `/api/v1/admin/media/${initRes.data.mediaId}/complete`,
    { method: "POST" },
  );

  return completeRes.data;
}

export function formatAdminError(error: unknown): string {
  if (error instanceof AdminApiError) {
    if (error.statusCode === 401) {
      return "登录状态已失效，请重新登录。";
    }
    if (error.statusCode === 403) {
      return `权限不足：${error.message}`;
    }
    if (error.statusCode === 412) {
      return "该记录已被其他操作更新（版本冲突 412），请刷新最新数据后重试。";
    }
    if (error.statusCode === 428) {
      return "缺少数据版本校验头（If-Match），请刷新页面后重试。";
    }
    if (error.statusCode === 429) {
      return `请求过于频繁，请在 ${error.retryAfter ?? 60} 秒后重试。`;
    }
    if (error.details && error.details.length > 0) {
      const detailText = error.details
        .slice(0, 4)
        .map((item) => `${item.path}: ${item.message ?? item.code}`)
        .join("；");
      return `${error.message}（${detailText}）`;
    }
    return error.requestId ? `${error.message} [${error.requestId}]` : error.message;
  }

  if (error instanceof Error) {
    return error.message;
  }
  return "发生未知错误，请稍后重试。";
}
