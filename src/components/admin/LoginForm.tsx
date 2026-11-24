"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { Logo } from "@/components/brand/Logo";
import { Button } from "@/components/ui/Button";
import { ErrorNotice } from "@/components/ui/Card";
import { TextField } from "@/components/ui/Field";
import { isApiError } from "@/lib/api/errors";
import { useAuth } from "@/lib/auth/AuthProvider";

const isMock = process.env.NEXT_PUBLIC_USE_MOCK === "true";

/** Seeded logins, shown in mock mode only. Same values as src/mock/seed.ts. */
const MOCK_LOGINS = [
  { email: "admin@mccia.test", password: "pulse-admin-1", role: "Super admin" },
  { email: "presenter@mccia.test", password: "pulse-present-1", role: "Presenter" },
];

export function LoginForm() {
  const { login, status } = useAuth();
  const router = useRouter();
  const nextParam = useSearchParams().get("next");
  // only allow returning to our own pages
  const next = nextParam && /^\/(admin|present)(\/|$)/.test(nextParam) ? nextParam : "/admin";
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (status === "signed_in") router.replace(next);
  }, [status, router, next]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await login(email.trim(), password);
      router.replace(next);
    } catch (err) {
      setError(isApiError(err) ? err.userMessage : "Could not sign in. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-ink-50 px-4 py-12">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex justify-center">
          <Logo />
        </div>
        <div className="rounded-2xl bg-white p-6 shadow-(--shadow-card) ring-1 ring-ink-200/70">
          <h1 className="text-xl font-semibold text-navy-900">Sign in</h1>
          <p className="mt-1 text-sm text-ink-500">For the MCCIA CBP team and presenters.</p>
          <form onSubmit={onSubmit} className="mt-6 space-y-4" noValidate>
            <TextField
              label="Email"
              type="email"
              autoComplete="username"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            <TextField
              label="Password"
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            {error && <ErrorNotice title="Sign in failed" message={error} />}
            <Button type="submit" block size="lg" loading={busy} disabled={!email || !password}>
              Sign in
            </Button>
          </form>
        </div>

        {isMock && (
          <div className="mt-6 rounded-xl bg-amber-50 p-4 text-sm text-amber-900 ring-1 ring-amber-200">
            <p className="font-semibold">Mock mode: seeded logins</p>
            <ul className="mt-2 space-y-2">
              {MOCK_LOGINS.map((l) => (
                <li key={l.email} className="flex items-center justify-between gap-2">
                  <span>
                    <span className="font-medium">{l.role}</span>
                    <br />
                    <code className="text-xs">{l.email}</code> / <code className="text-xs">{l.password}</code>
                  </span>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      setEmail(l.email);
                      setPassword(l.password);
                    }}
                  >
                    Use
                  </Button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </main>
  );
}
