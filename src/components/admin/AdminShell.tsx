"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Suspense, useEffect, type ReactNode } from "react";
import { Logo } from "@/components/brand/Logo";
import { Spinner } from "@/components/ui/Spinner";
import { useAuth } from "@/lib/auth/AuthProvider";
import { cn } from "@/lib/cn";

/** Nav items. `phase` marks screens that are built in a later phase (shown disabled until then). */
const NAV: { href: string; label: string; phase?: number }[] = [
  { href: "/admin", label: "Dashboard" },
  { href: "/admin/programs", label: "Programs", phase: 2 },
  { href: "/admin/companies", label: "Companies", phase: 2 },
  { href: "/admin/trainers", label: "Trainers", phase: 2 },
  { href: "/admin/templates", label: "Templates", phase: 2 },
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
      <div className="text-navy-700 flex min-h-screen items-center justify-center">
        <Spinner label="Loading" />
      </div>
    );
  }

  return (
    <div className="flex min-h-screen">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:top-4 focus:left-4 focus:z-50 focus:rounded focus:bg-white focus:px-3 focus:py-2"
      >
        Skip to content
      </a>
      <aside className="bg-navy-900 hidden w-60 shrink-0 flex-col px-4 py-5 text-white md:flex">
        <Link href="/admin" className="px-2">
          <Logo tone="light" />
        </Link>
        <Suspense fallback={null}>
          <Nav />
        </Suspense>
        <div className="border-navy-700 mt-auto border-t px-2 pt-4 text-sm">
          <p className="font-medium">{user.name}</p>
          <p className="text-navy-300">{ROLE_LABEL[user.role]}</p>
          <button
            type="button"
            onClick={() => void logout()}
            className="text-navy-200 mt-3 underline-offset-2 hover:text-white hover:underline"
          >
            Sign out
          </button>
        </div>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="border-ink-200 flex items-center justify-between border-b bg-white px-4 py-3 md:hidden">
          <Logo />
          <button type="button" onClick={() => void logout()} className="text-ink-600 text-sm">
            Sign out
          </button>
        </header>
        <main id="main" className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 md:px-8 md:py-8">
          {children}
        </main>
      </div>
    </div>
  );
}

function Nav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Admin" className="mt-8 space-y-1">
      {NAV.map((item) => {
        const active = item.href === "/admin" ? pathname === "/admin" : pathname.startsWith(item.href);
        if (item.phase)
          return (
            <span
              key={item.href}
              className="text-navy-300 flex items-center justify-between rounded-lg px-3 py-2 text-sm"
              aria-disabled
            >
              {item.label}
              <span className="bg-navy-700 text-navy-100 rounded-full px-2 py-0.5 text-xs font-medium">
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
        <h1 className="text-navy-900 text-2xl font-bold">{title}</h1>
        {description && <p className="text-ink-500 mt-1 text-sm">{description}</p>}
      </div>
      {actions && <div className="flex gap-2">{actions}</div>}
    </div>
  );
}
