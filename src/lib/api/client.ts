import { z } from "zod";
import {
  endpoints,
  fillPath,
  type BodyOf,
  type EndpointId,
  type Endpoints,
  type PathParams,
  type QueryOf,
  type ResponseOf,
} from "@/lib/contract/endpoints";
import { apiBase } from "@/lib/env";
import { ApiErrorBody } from "@/lib/schemas";
import { getAdminToken, notifyAdminUnauthorized } from "@/lib/auth/storage";
import { getParticipantToken } from "@/lib/participant/token";
import { ApiError } from "./errors";

type CallOptions<K extends EndpointId> = {
  signal?: AbortSignal;
  /** Override the stored participant token (e.g. the token just read from the URL). */
  participantToken?: string;
  /** The trainer's read-only link token (from /t/{token}). Sent in X-Trainer-Token, never in the URL of the API call. */
  trainerToken?: string;
} & (PathParams<Endpoints[K]["path"]> extends undefined
  ? { params?: undefined }
  : { params: PathParams<Endpoints[K]["path"]> }) &
  (QueryOf<Endpoints[K]> extends undefined ? { query?: undefined } : { query?: QueryOf<Endpoints[K]> }) &
  (BodyOf<Endpoints[K]> extends undefined ? { body?: undefined } : { body: BodyOf<Endpoints[K]> });

/**
 * The only place that talks HTTP. Components call typed functions in src/lib/api/index.ts,
 * which call this. Every response is validated with its Zod schema from the contract.
 */
export async function call<K extends EndpointId>(id: K, opts: CallOptions<K>): Promise<ResponseOf<Endpoints[K]>> {
  const def = endpoints[id];
  const o = opts as {
    params?: Record<string, string>;
    query?: Record<string, unknown>;
    body?: unknown;
    signal?: AbortSignal;
    participantToken?: string;
    trainerToken?: string;
  };
  let url = apiBase() + fillPath(def.path, o.params);
  if (o.query) {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(o.query)) if (v !== undefined && v !== null && v !== "") qs.set(k, String(v));
    const s = qs.toString();
    if (s) url += `?${s}`;
  }

  const headers: Record<string, string> = { Accept: "application/json" };
  if (def.auth === "admin" || def.auth === "portal") {
    const t = getAdminToken();
    if (t) headers.Authorization = `Bearer ${t}`;
  }
  if (def.auth === "participant") {
    const t = o.participantToken ?? getParticipantToken();
    if (t) headers["X-Participant-Token"] = t;
  }
  if (def.auth === "trainer" && o.trainerToken) headers["X-Trainer-Token"] = o.trainerToken;
  let body: BodyInit | undefined;
  if (o.body instanceof FormData) body = o.body;
  else if (o.body !== undefined) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(o.body);
  }

  let res: Response;
  try {
    res = await fetch(url, { method: def.method, headers, body, signal: o.signal, cache: "no-store" });
  } catch (err) {
    if ((err as Error)?.name === "AbortError") throw err;
    throw new ApiError("NETWORK_ERROR", "Network error", 0);
  }

  const text = await res.text();
  let json: unknown = undefined;
  if (text) {
    try {
      json = JSON.parse(text);
    } catch {
      throw new ApiError("BAD_RESPONSE", "Response is not JSON", res.status);
    }
  }

  if (!res.ok) {
    const parsed = ApiErrorBody.safeParse(json);
    if (parsed.success) {
      const e = parsed.data.error;
      if (res.status === 401 && def.auth === "admin" && e.code === "UNAUTHORIZED") notifyAdminUnauthorized();
      throw new ApiError(e.code, e.message, res.status, e.details);
    }
    throw new ApiError(res.status >= 500 ? "INTERNAL_ERROR" : "BAD_RESPONSE", `HTTP ${res.status}`, res.status);
  }

  const parsed = (def.response as z.ZodType).safeParse(json);
  if (!parsed.success) {
    if (process.env.NODE_ENV !== "production")
      console.error(`[api] ${id} response failed validation`, z.prettifyError(parsed.error));
    throw new ApiError("BAD_RESPONSE", "Unexpected response", res.status);
  }
  return parsed.data as ResponseOf<Endpoints[K]>;
}
