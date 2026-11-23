import type { ReactNode } from "react";
import { AdminShell } from "@/components/admin/AdminShell";

/**
 * Admin screens render only after the client-side login check (token in localStorage), so there is
 * no server-rendered page content for Next 16's instant-navigation validation to check.
 * Every page.tsx under this folder must therefore declare `export const instant = false;`.
 */
export default function AdminAppLayout({ children }: { children: ReactNode }) {
  return <AdminShell>{children}</AdminShell>;
}
