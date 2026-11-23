"use client";

import { useState, type ReactNode } from "react";
import { isApiError } from "@/lib/api/errors";
import { cn } from "@/lib/cn";
import { useToast } from "@/components/ui/Toast";

export function SearchInput({
  value,
  onChange,
  placeholder = "Search",
  label = "Search",
  className,
}: {
  value: string;
  onChange(v: string): void;
  placeholder?: string;
  label?: string;
  className?: string;
}) {
  return (
    <div className={cn("relative", className)}>
      <svg
        viewBox="0 0 24 24"
        aria-hidden
        className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-400"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
      >
        <circle cx="11" cy="11" r="7" />
        <path d="m20 20-3.5-3.5" />
      </svg>
      <input
        type="search"
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="h-10 w-full rounded-lg border-0 bg-white pr-3 pl-9 text-sm ring-1 ring-ink-300 ring-inset placeholder:text-ink-400 focus:ring-2 focus:ring-green-600 focus:outline-none"
      />
    </div>
  );
}

export function Table({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn("overflow-x-auto", className)}>
      <table className="w-full text-left text-sm">{children}</table>
    </div>
  );
}
export function Th({ children, className }: { children?: ReactNode; className?: string }) {
  return (
    <th
      scope="col"
      className={cn(
        "px-4 py-2.5 text-xs font-semibold tracking-wide whitespace-nowrap text-ink-500 uppercase",
        className,
      )}
    >
      {children}
    </th>
  );
}
export function Td({ children, className }: { children?: ReactNode; className?: string }) {
  return <td className={cn("px-4 py-3 align-middle", className)}>{children}</td>;
}

/** Plain-language message from any error. */
export function errorMessage(e: unknown, fallback = "Something went wrong. Please try again."): string {
  return isApiError(e) ? e.userMessage : fallback;
}

/** Field errors from a VALIDATION_ERROR, keyed by path ("end_date", "options.0.label"). */
export function fieldErrors(e: unknown): Record<string, string> {
  if (!isApiError(e) || e.code !== "VALIDATION_ERROR") return {};
  return Object.fromEntries((e.details?.fields ?? []).map((f) => [f.path, f.message]));
}

/** Copy text, with a toast. Falls back to a prompt where the clipboard is blocked. */
export function useCopy() {
  const toast = useToast();
  const [copied, setCopied] = useState<string | null>(null);
  async function copy(text: string, message = "Copied") {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(text);
      toast(message);
      setTimeout(() => setCopied((c) => (c === text ? null : c)), 1500);
    } catch {
      window.prompt("Copy this:", text);
    }
  }
  return { copy, copied };
}

export function DetailRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[10rem_1fr] gap-4 py-2 text-sm">
      <dt className="text-ink-500">{label}</dt>
      <dd className="text-ink-900">{children}</dd>
    </div>
  );
}
