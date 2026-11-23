import type { Metadata } from "next";
import { TemplatesPage } from "@/components/admin/TemplatesPage";

export const metadata: Metadata = { title: "Templates" };
export const instant = false; // see src/app/admin/(app)/layout.tsx

export default function Page() {
  return <TemplatesPage />;
}
