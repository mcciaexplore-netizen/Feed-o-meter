import type { Metadata } from "next";
import { CompaniesPage } from "@/components/admin/CompaniesPage";

export const metadata: Metadata = { title: "Companies" };
export const instant = false; // see src/app/admin/(app)/layout.tsx

export default function Page() {
  return <CompaniesPage />;
}
