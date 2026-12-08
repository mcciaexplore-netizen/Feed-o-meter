import type { NextRequest } from "next/server";
import { handleV1 } from "@/mock/router";

/**
 * The real API of a production installation (MCCIA_MODE=production). Same contract as docs/API-CONTRACT.md, answered
 * by the built-in backend with its SQLite database. A separate backend (for example the MySQL one) can replace it:
 * point NEXT_PUBLIC_API_BASE_URL at that backend instead of /api/v1 and nothing else changes.
 */
async function handle(req: NextRequest, ctx: RouteContext<"/api/v1/[...path]">) {
  const { path } = await ctx.params;
  return handleV1(req, `/${path.join("/")}`);
}

export const GET = handle;
export const POST = handle;
export const PUT = handle;
export const PATCH = handle;
export const DELETE = handle;
