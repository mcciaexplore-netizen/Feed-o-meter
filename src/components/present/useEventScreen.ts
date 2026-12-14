"use client";

import { useQuery } from "@tanstack/react-query";
import { eventFeedbackApi } from "@/lib/api";
import { qk } from "@/lib/api/keys";

/** The live counter of an event, asked again every two seconds (also while the window is in the background). */
export function useEventScreen(eventId: number) {
  return useQuery({
    queryKey: qk.eventScreen(eventId),
    queryFn: ({ signal }) => eventFeedbackApi.screen(eventId, signal),
    refetchInterval: 2000,
    refetchIntervalInBackground: true,
    staleTime: 0,
    retry: true,
  });
}
