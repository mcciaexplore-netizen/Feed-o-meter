import { z } from "zod";
import { endpoints, type EndpointDef, type EndpointId } from "@/lib/contract/endpoints";
import { isMockEnabled } from "@/lib/env";
import { isProduction } from "./mode";
import { adminHandlers, type Handler } from "./handlers/admin";
import { participantHandlers } from "./handlers/participant";
import { walkinHandlers } from "./handlers/walkins";
import { deckHandlers, mediaDir } from "./handlers/decks";
import { teamHandlers } from "./handlers/team";
import { liveHandlers } from "./handlers/live";
import { eventFeedbackHandlers } from "./handlers/eventFeedback";
import { eventSyncHandlers } from "./handlers/eventSync";
import { autoSyncIfDue } from "./eventSync";
import { reportHandlers } from "./handlers/reports";
import fs from "node:fs";
import path from "node:path";
import { devHandlers } from "./handlers/dev";
import {
  MockError,
  clientIp,
  errorResponse,
  portalKeyValid,
  publicBaseUrl,
  resolveAdmin,
  resolveParticipant,
  resolveTrainerView,
  withSharedRateLimits,
  type Ctx,
} from "./http";
import { buildProductionSeed, firstAdminFromEnv } from "./productionSeed";
import { remoteStore, runOnRemote, type RemoteStore } from "./remoteStore";
import { standardFormResponse } from "./standardForm";
import { db, persist } from "./store";

const handlers: Partial<Record<EndpointId, Handler>> = {
  ...adminHandlers,
  ...participantHandlers,
  ...walkinHandlers,
  ...deckHandlers,
  ...teamHandlers,
  ...liveHandlers,
  ...reportHandlers,
  ...eventFeedbackHandlers,
  ...eventSyncHandlers,
};

interface Compiled {
  id: EndpointId;
  def: EndpointDef;
  re: RegExp;
  keys: string[];
}

const compiled: Compiled[] = (Object.entries(endpoints) as [EndpointId, EndpointDef][]).map(([id, def]) => {
  const keys: string[] = [];
  const pattern = def.path.replace(/\{(\w+)\}/g, (_, k: string) => {
    keys.push(k);
    return "([^/]+)";
  });
  return { id, def, re: new RegExp(`^${pattern}$`), keys };
});

function zodFields(err: z.ZodError) {
  return err.issues.map((i) => ({ path: i.path.join("."), message: i.message }));
}

/** The local testing API (/api/mock): demo data and the developer endpoints. Off in production. */
export const handleMock = (req: Request, path: string) => handleApi(req, path, "mock");

/** The real API of a production installation (/api/v1). Only exists when MCCIA_MODE=production. */
export const handleV1 = (req: Request, path: string) => handleApi(req, path, "v1");

async function handleApi(req: Request, path: string, surface: "mock" | "v1"): Promise<Response> {
  // Vercel keeps nothing on its own disk and runs many copies of the server, so the data lives in a hosted database
  // there (src/mock/remoteStore.ts). Without one, say so plainly instead of failing in a confusing way. The one thing
  // that needs no database: the questions of an emailed feedback link (src/mock/standardForm.ts).
  const remote = remoteStore();
  if (process.env.VERCEL && !remote)
    return (
      standardFormResponse(req.method, path) ??
      errorResponse(
        "NOT_FOUND",
        "No database is connected yet. Connect the Neon database to the Vercel project (docs/DEPLOY-VERCEL.md), or set NEXT_PUBLIC_API_BASE_URL to a separate backend.",
      )
    );
  if (surface === "mock" && (!isMockEnabled() || isProduction()))
    return errorResponse("NOT_FOUND", "Mock API is off. Set NEXT_PUBLIC_USE_MOCK=true for local testing.");
  if (surface === "v1" && !isProduction())
    return errorResponse("NOT_FOUND", "The built-in API is only on in production mode (MCCIA_MODE=production).");
  if (remote) return handleOnRemote(remote, req, path, surface);

  const latency = Number(process.env.MOCK_LATENCY_MS ?? 0);
  if (latency > 0) await new Promise((r) => setTimeout(r, latency));

  let d: ReturnType<typeof db>;
  try {
    d = db();
  } catch (err) {
    // e.g. a new production database with no first admin set yet: say so in the log, not to the visitor
    console.error("[mccia] the database could not be opened:", err instanceof Error ? err.message : err);
    return errorResponse("INTERNAL_ERROR", "The server could not open its database. See the server log.");
  }
  // events from the MCCIA website arrive by themselves, when an address is set and a sync is due
  autoSyncIfDue(d, persist);
  return dispatch(req, path, surface, d);
}

/** The hosted database also keeps the recent failed sign-ins (see withSharedRateLimits). Only that data has this table. */
type HostedDb = ReturnType<typeof db> & { rate_limits?: Record<string, number[]> };

/** The same API on Vercel: each request works on a copy of the data in the hosted database (see remoteStore.ts). */
async function handleOnRemote(
  store: RemoteStore,
  req: Request,
  path: string,
  surface: "mock" | "v1",
): Promise<Response> {
  const method = req.method.toUpperCase();
  const mutates = method !== "GET" && method !== "HEAD";
  // a request that has to be run again needs its body again (image uploads are not supported here, so they are not kept)
  const upload = (req.headers.get("content-type") ?? "").toLowerCase().startsWith("multipart/");
  const body = mutates && !upload ? await req.text() : "";
  const again = () =>
    mutates && !upload ? new Request(req.url, { method, headers: req.headers, body: body || undefined }) : req;
  // an emailed feedback link shows the form published for its event, or the standard form when none was published
  const fallback = () => standardFormResponse(method, path);
  try {
    const res = await runOnRemote(
      store,
      () => buildProductionSeed(firstAdminFromEnv()),
      mutates,
      // the sign-in limits are saved with the data, so every copy of the server counts the same wrong tries
      (d) => withSharedRateLimits(((d as HostedDb).rate_limits ??= {}), () => dispatch(again(), path, surface, d)),
    );
    if (!res) return errorResponse("CONFLICT", "Several people were saving at the same moment. Please try again.");
    return res.status === 404 ? (fallback() ?? res) : res;
  } catch (err) {
    console.error("[mccia] the hosted database could not be used:", err instanceof Error ? err.message : err);
    return (
      fallback() ??
      errorResponse("INTERNAL_ERROR", "The server could not reach its database. Please try again in a moment.")
    );
  }
}

async function dispatch(
  req: Request,
  path: string,
  surface: "mock" | "v1",
  d: ReturnType<typeof db>,
): Promise<Response> {
  const url = new URL(req.url);
  const method = req.method.toUpperCase();

  // uploaded images (a bigger installation would serve these from object storage / a CDN)
  if (method === "GET" && path.startsWith("/_media/")) return serveMedia(path.slice("/_media/".length));

  // developer endpoints (not part of the contract): local testing only
  if (path.startsWith("/_dev/")) {
    if (surface !== "mock") return errorResponse("NOT_FOUND");
    const h = devHandlers[`${method} ${path}`];
    if (!h) return errorResponse("NOT_FOUND");
    return Response.json(await h(req));
  }

  const candidates = compiled.filter((c) => c.re.test(path));
  if (candidates.length === 0) return errorResponse("NOT_FOUND", `No endpoint ${method} ${path}`);
  const match = candidates.find((c) => c.def.method === method);
  if (!match) return errorResponse("NOT_FOUND", `Method ${method} is not allowed on ${path}`);

  const m = match.re.exec(path)!;
  const params = Object.fromEntries(match.keys.map((k, i) => [k, decodeURIComponent(m[i + 1]!)]));

  try {
    const ctx: Ctx = {
      req,
      d,
      params,
      query: {},
      body: undefined,
      admin: null,
      participant: null,
      ip: clientIp(req),
      baseUrl: publicBaseUrl(req),
    };

    // auth
    const def = match.def;
    if (def.auth === "admin") {
      ctx.admin = resolveAdmin(d, req);
      if (def.roles && !def.roles.includes(ctx.admin.role)) throw new MockError("FORBIDDEN");
    } else if (def.auth === "participant") {
      ctx.participant = resolveParticipant(d, req);
    } else if (def.auth === "trainer") {
      ctx.trainer = resolveTrainerView(d, req);
    } else if (def.auth === "portal") {
      if (!portalKeyValid(req)) {
        if (!req.headers.get("authorization")) throw new MockError("PORTAL_KEY_INVALID");
        ctx.admin = resolveAdmin(d, req);
        if (ctx.admin.role === "presenter") throw new MockError("FORBIDDEN");
      }
    }

    // input
    if (def.query) {
      const parsed = def.query.safeParse(Object.fromEntries(url.searchParams));
      if (!parsed.success) throw new MockError("VALIDATION_ERROR", undefined, { fields: zodFields(parsed.error) });
      ctx.query = parsed.data as Record<string, unknown>;
    }
    if (def.body && !def.multipart) {
      let raw: unknown = {};
      const text = await req.text();
      if (text) {
        try {
          raw = JSON.parse(text);
        } catch {
          throw new MockError("VALIDATION_ERROR", "Request body is not valid JSON.");
        }
      }
      const parsed = def.body.safeParse(raw);
      if (!parsed.success) throw new MockError("VALIDATION_ERROR", undefined, { fields: zodFields(parsed.error) });
      ctx.body = parsed.data;
    }

    const handler = handlers[match.id];
    if (!handler)
      throw new MockError("NOT_IMPLEMENTED", `Mock for ${def.method} ${def.path} arrives in phase ${def.phase}.`);

    const result = await handler(ctx);
    persist();
    if (result instanceof Response) return result;

    // Contract check: the mock must return exactly what the contract says.
    const check = def.response.safeParse(result);
    if (!check.success) {
      console.error(`[mock] ${match.id} response does not match the contract`, z.prettifyError(check.error));
      return errorResponse("INTERNAL_ERROR", `Mock response for ${match.id} does not match the contract.`);
    }
    return Response.json(check.data, { status: def.status ?? 200, headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    if (err instanceof MockError) return errorResponse(err.code, err.message, err.details);
    console.error("[mock] unhandled error", err);
    return errorResponse("INTERNAL_ERROR");
  }
}

const MEDIA_MIME: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".svg": "image/svg+xml",
};

function serveMedia(file: string): Response {
  if (!/^[0-9a-f-]{36}\.(jpg|png|webp|gif|svg)$/.test(file)) return errorResponse("NOT_FOUND");
  const full = path.join(mediaDir(), file);
  if (!fs.existsSync(full)) return errorResponse("NOT_FOUND");
  const ext = path.extname(file);
  return new Response(fs.readFileSync(full), {
    headers: {
      "Content-Type": MEDIA_MIME[ext]!,
      "Cache-Control": "public, max-age=31536000, immutable",
      // uploaded SVGs must never run scripts
      "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
