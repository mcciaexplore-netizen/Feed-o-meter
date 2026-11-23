import type { ReactNode } from "react";
import { Logo, ClientLogo } from "@/components/brand/Logo";

/** Light page frame for phone screens (no admin code). */
export function PhoneShell({
  children,
  client,
}: {
  children: ReactNode;
  client?: { name: string; logo_url: string | null } | null;
}) {
  return (
    <div className="bg-ink-50 flex min-h-dvh flex-col">
      <header className="flex items-center justify-between gap-3 bg-white px-4 py-3 shadow-(--shadow-card)">
        <Logo />
        {client && <ClientLogo url={client.logo_url} name={client.name} className="max-w-[40%] truncate text-sm" />}
      </header>
      <main className="mx-auto flex w-full max-w-lg flex-1 flex-col px-4 py-6">{children}</main>
    </div>
  );
}

export function PhoneMessage({
  title,
  body,
  action,
  tone = "neutral",
}: {
  title: string;
  body?: ReactNode;
  action?: ReactNode;
  tone?: "neutral" | "warn";
}) {
  return (
    <div className="my-auto rounded-2xl bg-white p-6 text-center shadow-(--shadow-card)">
      <div
        className={
          tone === "warn"
            ? "mx-auto mb-4 grid size-14 place-items-center rounded-full bg-amber-100 text-amber-700"
            : "bg-navy-50 text-navy-600 mx-auto mb-4 grid size-14 place-items-center rounded-full"
        }
        aria-hidden
      >
        {tone === "warn" ? (
          // broken link
          <svg
            viewBox="0 0 24 24"
            className="size-7"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M9 17H7a5 5 0 0 1 0-10h2M15 7h2a5 5 0 0 1 4 8M8 12h3M3 3l18 18" />
          </svg>
        ) : (
          // info
          <svg
            viewBox="0 0 24 24"
            className="size-7"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          >
            <circle cx="12" cy="12" r="9" />
            <path d="M12 11v5M12 8h.01" />
          </svg>
        )}
      </div>
      <h1 className="text-navy-900 text-xl font-bold">{title}</h1>
      {body && <p className="text-ink-600 mt-2">{body}</p>}
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}
