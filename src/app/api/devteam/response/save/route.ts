import { handleDevTeam } from "@/lib/api/devteamServer";

/** POST /api/devteam/response/save: forwards to the Development Team API (proxy mode). */
export async function POST(request: Request) {
  return handleDevTeam("save", request);
}
