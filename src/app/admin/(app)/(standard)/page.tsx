import type { Metadata } from "next";
import { Dashboard } from "@/components/admin/Dashboard";

export const metadata: Metadata = { title: "Dashboard" };
export const instant = false; // see ./layout.tsx

export default function DashboardPage() {
  return <Dashboard />;
}
