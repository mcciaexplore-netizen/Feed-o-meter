import { handleDevTeam } from "@/lib/api/devteamServer";

/** POST /api/devteam/session/validate: forwards to the Development Team API (proxy mode). */
export async function POST(request: Request) {
  return handleDevTeam("validate", request);
}
