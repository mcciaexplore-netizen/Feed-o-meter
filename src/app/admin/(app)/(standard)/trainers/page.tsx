import type { Metadata } from "next";
import { TrainersPage } from "@/components/admin/TrainersPage";

export const metadata: Metadata = { title: "Trainers" };
export const instant = false; // see src/app/admin/(app)/layout.tsx

export default function Page() {
  return <TrainersPage />;
}
