"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Suspense, useEffect, type ReactNode } from "react";
import { Logo } from "@/components/brand/Logo";
import { Spinner } from "@/components/ui/Spinner";
import { useAuth } from "@/lib/auth/AuthProvider";
import { cn } from "@/lib/cn";
import { EventSyncButton } from "./EventSyncButton";

/** Nav items. `phase` marks screens that are built in a later phase (shown disabled until then). */
const NAV: { href: string; label: string; phase?: number; only?: "super_admin" }[] = [
  { href: "/admin", label: "Dashboard" },
  { href: "/admin/programs", label: "Programs" },
  { href: "/admin/companies", label: "Companies" },
  { href: "/admin/trainers", label: "Trainers" },
  { href: "/admin/templates", label: "Templates" },
  { href: "/admin/team", label: "Settings", only: "super_admin" },
];

const ROLE_LABEL = { super_admin: "Super admin", admin: "Admin", presenter: "Presenter" } as const;

export function AdminShell({ children }: { children: ReactNode }) {
  const { status, user, logout } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (status === "signed_out") router.replace("/admin/login");
  }, [status, router]);

  if (status !== "signed_in" || !user) {
    return (
      <div className="flex min-h-screen items-center justify-center text-navy-700">
        <Spinner label="Loading" />
      </div>
    );
  }

  return (
    <div className="flex min-h-screen">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:top-4 focus:left-4 focus:z-50 focus:rounded focus:bg-white focus:px-3 focus:py-2 print:hidden"
      >
        Skip to content
      </a>
      <aside className="hidden w-64 shrink-0 flex-col bg-navy-900 px-4 py-5 text-white md:flex print:hidden">
        <Link href="/admin" className="px-2">
          <Logo tone="light" stacked />
        </Link>
        <Suspense fallback={null}>
          <Nav />
        </Suspense>
        <div className="mt-auto border-t border-navy-700 px-2 pt-4 text-sm">
          <p className="font-medium">{user.name}</p>
          <p className="text-navy-300">{ROLE_LABEL[user.role]}</p>
          <button
            type="button"
            onClick={() => void logout()}
            className="mt-3 text-navy-200 underline-offset-2 hover:text-white hover:underline"
          >
            Sign out
          </button>
        </div>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-between border-b border-ink-200 bg-white px-4 py-3 md:hidden print:hidden">
          <Logo />
          <button type="button" onClick={() => void logout()} className="text-sm text-ink-600">
            Sign out
          </button>
        </header>
        {/* Page width comes from the route group: (standard) pages are centred, the deck editor is full width. */}
        <main id="main" className="flex min-w-0 flex-1 flex-col">
          {children}
        </main>
      </div>
      <EventSyncButton />
    </div>
  );
}

function Nav() {
  const pathname = usePathname();
  const { can } = useAuth();
  return (
    <nav aria-label="Admin" className="mt-8 space-y-1">
      {NAV.filter((item) => !item.only || can(item.only)).map((item) => {
        const active = item.href === "/admin" ? pathname === "/admin" : pathname.startsWith(item.href);
        if (item.phase)
          return (
            <span
              key={item.href}
              className="flex items-center justify-between rounded-lg px-3 py-2 text-sm text-navy-300"
              aria-disabled
            >
              {item.label}
              <span className="rounded-full bg-navy-700 px-2 py-0.5 text-xs font-medium text-navy-100">
                Phase {item.phase}
              </span>
            </span>
          );
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "block rounded-lg px-3 py-2 text-sm font-medium",
              active ? "bg-navy-700 text-white" : "text-navy-100 hover:bg-navy-800",
            )}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-2xl font-bold text-navy-900">{title}</h1>
        {description && <p className="mt-1 text-sm text-ink-500">{description}</p>}
      </div>
      {actions && <div className="flex gap-2">{actions}</div>}
    </div>
  );
}
