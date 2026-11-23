import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DesignSystem } from "@/components/dev/DesignSystem";

export const metadata: Metadata = { title: "Design system" };

export default function DesignSystemPage() {
  if (process.env.NEXT_PUBLIC_USE_MOCK !== "true") notFound();
  return <DesignSystem />;
}
