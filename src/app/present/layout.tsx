"use client";

import type { ReactNode } from "react";
import { AuthProvider } from "@/lib/auth/AuthProvider";
import { ToastProvider } from "@/components/ui/Toast";
import { RequireAdmin } from "@/components/admin/RequireAdmin";

/** Projector and presenter view: admin sign-in required, no admin sidebar. */
export default function PresentLayout({ children }: { children: ReactNode }) {
  return (
    <AuthProvider>
      <ToastProvider>
        <RequireAdmin>{children}</RequireAdmin>
      </ToastProvider>
    </AuthProvider>
  );
}
