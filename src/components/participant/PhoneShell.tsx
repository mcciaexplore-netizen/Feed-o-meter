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
    <div className="flex min-h-dvh flex-col bg-ink-50">
      <header className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 bg-white px-4 py-3 shadow-(--shadow-card)">
        <Logo />
        {/* on a narrow phone the client sits on its own line, so it never squeezes the product name */}
        {client && (
          <ClientLogo
            url={client.logo_url}
            name={client.name}
            className="w-full truncate object-left text-sm sm:w-auto sm:max-w-[40%]"
          />
        )}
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
  tone?: "neutral" | "warn" | "success";
}) {
  return (
    <div className="my-auto rounded-2xl bg-white p-6 text-center shadow-(--shadow-card)">
      <div
        className={
          tone === "warn"
            ? "mx-auto mb-4 grid size-14 place-items-center rounded-full bg-amber-100 text-amber-700"
            : tone === "success"
              ? "mx-auto mb-4 grid size-14 place-items-center rounded-full bg-green-100 text-green-700"
              : "mx-auto mb-4 grid size-14 place-items-center rounded-full bg-navy-50 text-navy-600"
        }
        aria-hidden
      >
        {tone === "success" ? (
          // check mark
          <svg
            viewBox="0 0 24 24"
            className="size-7"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="m5 12 5 5 9-10" />
          </svg>
        ) : tone === "warn" ? (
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
      <h1 className="text-xl font-bold text-navy-900">{title}</h1>
      {body && <p className="mt-2 text-ink-600">{body}</p>}
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}
