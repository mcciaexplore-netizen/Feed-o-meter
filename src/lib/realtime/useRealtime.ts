"use client";

import { useEffect, useRef, useState } from "react";
import type { ApiError } from "@/lib/api/errors";
import { realtime } from "./index";
import { onRemoteChange } from "./localSync";
import type { Channel, StateFor, Subscription } from "./types";

/** Subscribe to live state. Returns the latest state, last error, connection flag and a refresh() for after actions. */
export function useRealtime<C extends Channel>(channel: C | null) {
  const [state, setState] = useState<StateFor<C> | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [online, setOnline] = useState(true);
  const sub = useRef<Subscription | null>(null);
  const kind = channel?.kind;
  const sessionId = channel?.sessionId;

  useEffect(() => {
    if (!kind || !sessionId) return;
    const s = realtime.subscribe({ kind, sessionId } as C, {
      onState: (st) => {
        setState(st);
        setError(null);
      },
      onError: setError,
      onConnectionChange: setOnline,
    });
    sub.current = s;
    const off = onRemoteChange(sessionId, () => s.refresh());
    return () => {
      off();
      s.close();
      sub.current = null;
    };
  }, [kind, sessionId]);

  return { state, error, online, refresh: () => sub.current?.refresh() };
}
