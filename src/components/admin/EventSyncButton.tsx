"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { eventSyncApi } from "@/lib/api";
import { qk } from "@/lib/api/keys";
import { useAuth } from "@/lib/auth/AuthProvider";
import { cn } from "@/lib/cn";
import { useToast } from "@/components/ui/Toast";
import { errorMessage } from "./common";

/**
 * The Sync button in the bottom right corner of the admin screens. One click fetches the events that were filled in on
 * the MCCIA website and makes them programs, then a short message says "Synced just now". Nothing else is shown;
 * only a failure says why.
 */
export function EventSyncButton() {
  const { can } = useAuth();
  const canRun = can("super_admin", "admin");
  const toast = useToast();
  const qc = useQueryClient();

  const run = useMutation({
    mutationFn: eventSyncApi.run,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: qk.eventSync });
      void qc.invalidateQueries({ queryKey: ["programs"] });
      void qc.invalidateQueries({ queryKey: qk.dashboard });
      toast("Synced just now");
    },
    onError: (e) => {
      void qc.invalidateQueries({ queryKey: qk.eventSync });
      toast(errorMessage(e), "error");
    },
  });

  return (
    <div className="fixed right-4 bottom-4 z-40 print:hidden">
      <button
        type="button"
        disabled={!canRun || run.isPending}
        title={canRun ? "Fetch the latest events from the MCCIA website" : "Only admins can sync"}
        onClick={() => run.mutate()}
        className="flex h-11 items-center gap-2 rounded-full bg-navy-900 px-4 text-sm font-medium text-white shadow-lg hover:bg-navy-800 disabled:cursor-default disabled:hover:bg-navy-900"
      >
        <svg
          viewBox="0 0 24 24"
          aria-hidden
          className={cn("size-4", run.isPending && "animate-spin")}
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M21 12a9 9 0 0 1-15.5 6.2M3 12A9 9 0 0 1 18.5 5.8" />
          <path d="M18.5 2v4h-4M5.5 22v-4h4" />
        </svg>
        Sync
      </button>
    </div>
  );
}
