"use client";

import { useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { useAuth } from "@/lib/auth/AuthProvider";
import { Spinner } from "@/components/ui/Spinner";

/** Renders children once an admin is signed in; otherwise sends them to sign in and back here afterwards. */
export function RequireAdmin({ children }: { children: ReactNode }) {
  const { status } = useAuth();
  const router = useRouter();
  useEffect(() => {
    if (status === "signed_out") router.replace(`/admin/login?next=${encodeURIComponent(window.location.pathname)}`);
  }, [status, router]);
  if (status !== "signed_in")
    return (
      <div className="flex min-h-screen items-center justify-center bg-navy-950 text-white">
        <Spinner label="Loading" />
      </div>
    );
  return <>{children}</>;
}
