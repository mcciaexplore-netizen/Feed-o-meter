import type { Metadata } from "next";
import { Suspense } from "react";
import { ProjectorScreen } from "@/components/present/ProjectorScreen";

export const metadata: Metadata = { title: "Projector" };
export const instant = false; // signed-in, client-rendered screen

export default function Page() {
  return (
    <Suspense fallback={null}>
      <ProjectorScreen />
    </Suspense>
  );
}
