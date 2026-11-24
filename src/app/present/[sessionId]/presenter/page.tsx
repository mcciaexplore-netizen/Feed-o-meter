import type { Metadata } from "next";
import { Suspense } from "react";
import { PresenterView } from "@/components/present/PresenterView";

export const metadata: Metadata = { title: "Presenter view" };
export const instant = false; // signed-in, client-rendered screen

export default function Page() {
  return (
    <Suspense fallback={null}>
      <PresenterView />
    </Suspense>
  );
}
