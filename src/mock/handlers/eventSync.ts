/** Events from the MCCIA website → programs (see src/mock/eventSync.ts). */
import type { EndpointId } from "@/lib/contract/endpoints";
import { runEventSync, syncStatus } from "../eventSync";
import type { Handler } from "./admin";

export const eventSyncHandlers: Partial<Record<EndpointId, Handler>> = {
  eventSyncStatus: ({ d }) => syncStatus(d),
  runEventSync: ({ d, admin }) => runEventSync(d, { id: admin!.id, name: admin!.name }),
};
