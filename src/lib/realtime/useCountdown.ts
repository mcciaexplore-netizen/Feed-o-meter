"use client";

import { useEffect, useState } from "react";
import { secondsLeft } from "./clock";

/**
 * Seconds left until an ISO deadline, on the server clock (so a phone with a wrong clock still shows the right time).
 * Updates about 10 times a second and stops at 0. Returns 0 when there is no deadline.
 */
export function useCountdown(endsAt: string | null | undefined): number {
  const [left, setLeft] = useState(() => secondsLeft(endsAt));
  useEffect(() => {
    const update = () => setLeft(secondsLeft(endsAt));
    const first = setTimeout(update, 0);
    if (!endsAt) return () => clearTimeout(first);
    const id = setInterval(() => {
      update();
      if (secondsLeft(endsAt) <= 0) clearInterval(id);
    }, 100);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, [endsAt]);
  return endsAt ? left : 0;
}
