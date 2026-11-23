import type { NextRequest } from "next/server";
import { handleMock } from "@/mock/router";

/**
 * Mock backend. Follows docs/API-CONTRACT.md exactly. Local testing only (NEXT_PUBLIC_USE_MOCK=true).
 * Data lives in memory and is saved to .mock-data/store.json.
 */
async function handle(req: NextRequest, ctx: RouteContext<"/api/mock/[...path]">) {
  const { path } = await ctx.params;
  return handleMock(req, `/${path.join("/")}`);
}

export const GET = handle;
export const POST = handle;
export const PUT = handle;
export const PATCH = handle;
export const DELETE = handle;
