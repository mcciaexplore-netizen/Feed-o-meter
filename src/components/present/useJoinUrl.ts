"use client";

import { useEffect, useState } from "react";
import { env } from "@/lib/env";
import { getDevInfo } from "@/lib/api/dev";

/**
 * Where participants join: shown on the projector and in the QR code.
 * Uses NEXT_PUBLIC_JOIN_DISPLAY_URL / NEXT_PUBLIC_APP_BASE_URL when set. In mock mode on localhost it swaps
 * in the laptop's Wi-Fi address so phones on the same network can open it.
 */
export function useJoinUrl(code: string | undefined) {
  const [base, setBase] = useState<string>(
    () => env.appBaseUrl || (typeof window !== "undefined" ? window.location.origin : ""),
  );
  useEffect(() => {
    if (env.appBaseUrl || !env.useMock) return;
    const host = window.location.hostname;
    if (host !== "localhost" && host !== "127.0.0.1") return;
    getDevInfo().then(
      (info) => info.lan_urls[0] && setBase(info.lan_urls[0]),
      () => undefined,
    );
  }, []);
  const display = env.joinDisplayUrl || `${base.replace(/^https?:\/\//, "")}/join`;
  const qr = `${base}/join${code ? `?code=${code}` : ""}`;
  return { display, qr };
}

export const formatCode = (code: string) => `${code.slice(0, 3)} ${code.slice(3)}`;
