import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DevTools } from "@/components/dev/DevTools";

export const metadata: Metadata = { title: "Dev tools" };

export default function DevPage() {
  if (process.env.NEXT_PUBLIC_USE_MOCK !== "true") notFound();
  return <DevTools />;
}
