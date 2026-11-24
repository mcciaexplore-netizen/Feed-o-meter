import { z } from "zod";
import { endpoints, type EndpointDef, type EndpointId } from "@/lib/contract/endpoints";
import { isMockEnabled } from "@/lib/env";
import { adminHandlers, type Handler } from "./handlers/admin";
import { participantHandlers } from "./handlers/participant";
import { walkinHandlers } from "./handlers/walkins";
import { deckHandlers, MEDIA_DIR } from "./handlers/decks";
import { teamHandlers } from "./handlers/team";
import { liveHandlers } from "./handlers/live";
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
  type Ctx,
} from "./http";
import { db, persist } from "./store";

const handlers: Partial<Record<EndpointId, Handler>> = {
  ...adminHandlers,
  ...participantHandlers,
  ...walkinHandlers,
  ...deckHandlers,
  ...teamHandlers,
  ...liveHandlers,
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

export async function handleMock(req: Request, path: string): Promise<Response> {
  if (!isMockEnabled())
    return errorResponse("NOT_FOUND", "Mock API is off. Set NEXT_PUBLIC_USE_MOCK=true for local testing.");

  const latency = Number(process.env.MOCK_LATENCY_MS ?? 0);
  if (latency > 0) await new Promise((r) => setTimeout(r, latency));

  const d = db();
  const url = new URL(req.url);
  const method = req.method.toUpperCase();

  // mock-only: uploaded images (a real backend serves these from object storage / CDN)
  if (method === "GET" && path.startsWith("/_media/")) return serveMedia(path.slice("/_media/".length));

  // mock-only developer endpoints (not part of the contract)
  if (path.startsWith("/_dev/")) {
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
  const full = path.join(MEDIA_DIR, file);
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
