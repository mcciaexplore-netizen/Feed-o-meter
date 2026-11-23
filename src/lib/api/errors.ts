import { ERROR_CODES, type ErrorCode } from "@/lib/schemas";

export class ApiError extends Error {
  constructor(
    public code: ErrorCode | "NETWORK_ERROR" | "BAD_RESPONSE",
    message: string,
    public status: number,
    public details?: { fields?: { path: string; message: string }[]; retry_after_sec?: number },
  ) {
    super(message);
    this.name = "ApiError";
  }

  /** Network down or server unreachable: safe to retry. */
  get isNetwork() {
    return this.code === "NETWORK_ERROR";
  }

  /** Plain-language message for the user. */
  get userMessage() {
    if (this.code === "NETWORK_ERROR") return "No connection. Check your internet and try again.";
    if (this.code === "BAD_RESPONSE") return "The server sent something unexpected. Please try again.";
    return this.message || ERROR_CODES[this.code]?.message || "Something went wrong.";
  }

  fieldError(path: string): string | undefined {
    return this.details?.fields?.find((f) => f.path === path)?.message;
  }
}

export function isApiError(e: unknown, code?: ApiError["code"]): e is ApiError {
  return e instanceof ApiError && (!code || e.code === code);
}
