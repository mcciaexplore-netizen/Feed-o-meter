import type { Metadata } from "next";
import { ProgramsPage } from "@/components/admin/ProgramsPage";

export const metadata: Metadata = { title: "Programs" };
export const instant = false; // see src/app/admin/(app)/layout.tsx

export default function Page() {
  return <ProgramsPage />;
}
