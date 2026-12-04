import type { Context } from "hono";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import type { ZodError } from "zod";
import type { ApiErrorResponse, ErrorCode, ErrorDetail } from "@psyduck/contracts";

export class ApiError extends Error {
  readonly status: ContentfulStatusCode;
  readonly code: ErrorCode;
  readonly details?: ErrorDetail[];
  readonly headers?: Record<string, string>;
  readonly securityEvent?: string;

  constructor(options: {
    status: ContentfulStatusCode;
    code: ErrorCode;
    message: string;
    details?: ErrorDetail[];
    headers?: Record<string, string>;
    securityEvent?: string;
  }) {
    super(options.message);
    this.name = "ApiError";
    this.status = options.status;
    this.code = options.code;
    this.details = options.details;
    this.headers = options.headers;
    this.securityEvent = options.securityEvent;
  }
}

export const Errors = {
  badRequest: (message = "Invalid request format", details?: ErrorDetail[]) =>
    new ApiError({ status: 400, code: "BAD_REQUEST", message, details }),
  unauthenticated: (message = "Authentication required", securityEvent = "auth.unauthenticated") =>
    new ApiError({ status: 401, code: "UNAUTHENTICATED", message, securityEvent }),
  forbidden: (message = "Access denied", securityEvent = "auth.forbidden") =>
    new ApiError({ status: 403, code: "FORBIDDEN", message, securityEvent }),
  notFound: (message = "Resource not found") =>
    new ApiError({ status: 404, code: "NOT_FOUND", message }),
  conflict: (message = "Operation conflicts with current resource state") =>
    new ApiError({ status: 409, code: "CONFLICT", message }),
  versionConflict: (message = "Resource version has changed; refresh and retry") =>
    new ApiError({ status: 412, code: "VERSION_CONFLICT", message }),
  preconditionRequired: (message = "If-Match header is required") =>
    new ApiError({ status: 428, code: "PRECONDITION_REQUIRED", message }),
  payloadTooLarge: (message = "Payload exceeds allowed size limit") =>
    new ApiError({ status: 413, code: "PAYLOAD_TOO_LARGE", message }),
  unsupportedMediaType: (message = "Unsupported file format or content type") =>
    new ApiError({ status: 415, code: "UNSUPPORTED_MEDIA_TYPE", message }),
  validation: (details: ErrorDetail[], message = "Validation failed") =>
    new ApiError({ status: 422, code: "VALIDATION_ERROR", message, details }),
  rateLimited: (retryAfterSeconds: number, message = "Too many requests; please try again later") =>
    new ApiError({
      status: 429,
      code: "RATE_LIMITED",
      message,
      headers: { "Retry-After": String(Math.max(1, Math.ceil(retryAfterSeconds))) },
      securityEvent: "rate_limit.exceeded",
    }),
  internal: (message = "An unexpected server error occurred") =>
    new ApiError({ status: 500, code: "INTERNAL_ERROR", message }),
  serviceUnavailable: (message = "Service temporarily unavailable") =>
    new ApiError({ status: 503, code: "SERVICE_UNAVAILABLE", message }),
};

export function formatZodError(error: ZodError): ErrorDetail[] {
  return error.issues.map((issue) => ({
    path: issue.path.length > 0 ? issue.path.map(String).join(".") : "$",
    code: issue.code,
    message: issue.message,
  }));
}

function getPgErrorCode(error: unknown): string | undefined {
  if (!error || typeof error !== "object") return undefined;
  if ("code" in error && typeof (error as { code?: unknown }).code === "string") {
    return (error as { code: string }).code;
  }
  if ("cause" in error) {
    return getPgErrorCode((error as { cause?: unknown }).cause);
  }
  return undefined;
}

export function normalizeUnknownError(error: unknown): ApiError {
  if (error instanceof ApiError) {
    return error;
  }
  if (error instanceof SyntaxError) {
    return Errors.badRequest("Malformed JSON request body");
  }
  const pgCode = getPgErrorCode(error);
  if (pgCode === "23505") {
    return Errors.conflict("A resource with the same unique key already exists");
  }
  if (pgCode === "23503") {
    return Errors.conflict("Resource is currently referenced and cannot be modified or removed");
  }
  if (pgCode === "22P02") {
    return Errors.badRequest("Invalid identifier or parameter syntax");
  }
  if (pgCode === "23514") {
    return Errors.validation([{ path: "$", code: "constraint_violation" }]);
  }
  if (pgCode === "57P01" || pgCode === "57P03" || pgCode === "08006" || pgCode === "08001") {
    return Errors.serviceUnavailable();
  }
  return Errors.internal();
}

export function sendErrorResponse(c: Context, rawError: unknown): Response {
  const err = normalizeUnknownError(rawError);
  const requestId = (c.get("requestId" as never) as string | undefined) ?? "unknown";
  if (err.securityEvent) {
    c.set("securityEvent" as never, err.securityEvent as never);
  }

  c.header("X-Request-Id", requestId);
  c.header("Cache-Control", "no-store");
  if (err.headers) {
    for (const [key, value] of Object.entries(err.headers)) {
      c.header(key, value);
    }
  }

  const body: ApiErrorResponse = {
    error: {
      code: err.code,
      message: err.message,
      ...(err.details && err.details.length > 0 ? { details: err.details } : {}),
      requestId,
    },
  };

  return c.json(body, err.status);
}

export function openapiValidationHook(
  result: { success: true; data: unknown } | { success: false; error: ZodError },
  c: Context,
): Response | void {
  if (!result.success) {
    return sendErrorResponse(c, Errors.validation(formatZodError(result.error)));
  }
}
