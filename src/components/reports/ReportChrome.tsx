"use client";

import { useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { downloadBlob } from "@/lib/export/download";
import { ClientLogo, Logo } from "@/components/brand/Logo";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { useToast } from "@/components/ui/Toast";

/** Top of a printed report: MCCIA logo, the title, and the client company's logo. Hidden on screen. */
export function PrintHeader({
  title,
  subtitle,
  client,
}: {
  title: string;
  subtitle?: string;
  client?: { name: string; logo_url: string | null } | null;
}) {
  return (
    <header className="mb-6 hidden items-center justify-between gap-6 border-b border-ink-300 pb-4 print:flex">
      <Logo />
      <div className="text-center">
        <h1 className="text-xl font-bold text-navy-900">{title}</h1>
        {subtitle && <p className="text-sm text-ink-600">{subtitle}</p>}
      </div>
      {client ? <ClientLogo url={client.logo_url} name={client.name} /> : <span />}
    </header>
  );
}

/** Make a file in the browser and save it. Shows which button is busy, and a plain message if it fails. */
export function useFileExport() {
  const toast = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  async function run(key: string, make: () => Promise<{ blob: Blob; filename: string }>) {
    setBusy(key);
    try {
      const { blob, filename } = await make();
      downloadBlob(blob, filename);
    } catch {
      toast("The file could not be made. Please try again.", "error");
    } finally {
      setBusy(null);
    }
  }
  return { busy, run };
}

/** Buttons row: hidden when printing. */
export function ExportBar({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap items-center gap-2 print:hidden">{children}</div>;
}

export function PrintButton() {
  return (
    <Button variant="secondary" onClick={() => window.print()}>
      Print or save as PDF
    </Button>
  );
}

export function Stat({
  label,
  value,
  hint,
  tone = "neutral",
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  tone?: "neutral" | "amber" | "green";
}) {
  return (
    <Card
      className={cn(
        "p-4 print:shadow-none",
        tone === "amber" && "bg-amber-50 ring-amber-200",
        tone === "green" && "bg-green-50 ring-green-200",
      )}
    >
      <p className="text-sm text-ink-600">{label}</p>
      <p className="mt-1 font-heading text-3xl font-bold text-navy-900 tabular-nums">{value}</p>
      {hint && <p className="mt-1 text-xs text-ink-500">{hint}</p>}
    </Card>
  );
}

/** A horizontal bar for a score out of a maximum. */
export function ScoreBar({
  value,
  max,
  tone = "green",
}: {
  value: number | null;
  max: number;
  tone?: "green" | "navy";
}) {
  const width = value === null ? 0 : Math.max(0, Math.min(100, (value / max) * 100));
  return (
    <div className="h-2.5 w-full overflow-hidden rounded-full bg-ink-100" aria-hidden>
      <div
        className={cn("h-full rounded-full", tone === "green" ? "bg-green-500" : "bg-navy-700")}
        style={{ width: `${width}%` }}
      />
    </div>
  );
}

export function SectionTitle({ children, note }: { children: ReactNode; note?: ReactNode }) {
  return (
    <div className="mt-8 mb-3 print:mt-5">
      <h2 className="text-lg font-semibold text-navy-900">{children}</h2>
      {note && <p className="text-sm text-ink-500">{note}</p>}
    </div>
  );
}
