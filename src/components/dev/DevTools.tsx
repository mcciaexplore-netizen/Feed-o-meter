"use client";

import Link from "next/link";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { QRCodeSVG } from "qrcode.react";
import { getDevInfo, resetSeed, type DevInfo } from "@/lib/api/dev";
import { Logo } from "@/components/brand/Logo";
import { Button } from "@/components/ui/Button";
import { Badge, Card, CardHeader, ErrorNotice, Skeleton } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/Dialog";
import { formatMobile } from "@/lib/rules/mobile";

export function DevTools() {
  const q = useQuery({ queryKey: ["dev", "info"], queryFn: getDevInfo, retry: false });
  const info: DevInfo | null = q.data ?? null;
  const [actionError, setActionError] = useState<string | null>(null);
  const error = actionError ?? (q.error ? q.error.message : null);
  const [confirm, setConfirm] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);

  const load = () => {
    setActionError(null);
    void q.refetch();
  };

  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(text);
      setTimeout(() => setCopied(null), 1500);
    } catch {
      window.prompt("Copy this link", text);
    }
  }

  async function doReset() {
    setResetting(true);
    try {
      await resetSeed();
      window.localStorage.clear();
      setConfirm(false);
      load();
    } catch (e) {
      setActionError((e as Error).message);
    } finally {
      setResetting(false);
    }
  }

  const lan = info?.lan_urls[0];

  return (
    <main className="mx-auto max-w-5xl px-4 py-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <Logo />
          <h1 className="text-navy-900 mt-4 text-2xl font-bold">Dev tools</h1>
          <p className="text-ink-500 text-sm">Mock mode only. Use these to test on your phone over the same Wi-Fi.</p>
        </div>
        <div className="flex gap-2">
          <Link
            href="/dev/ui"
            className="text-navy-800 ring-ink-300 inline-flex h-10 items-center rounded-lg px-4 text-sm font-medium ring-1 ring-inset hover:bg-white"
          >
            Design system
          </Link>
          <Button variant="danger" onClick={() => setConfirm(true)}>
            Reset seed data
          </Button>
        </div>
      </div>

      {error && <ErrorNotice message={error} onRetry={load} />}

      {!info && !error ? (
        <Card className="space-y-3 p-6">
          <Skeleton className="w-1/2" />
          <Skeleton className="w-1/3" />
        </Card>
      ) : info ? (
        <div className="space-y-6">
          <Card>
            <CardHeader
              title="Open on your phone"
              description="Phone and laptop must be on the same Wi-Fi. If the page does not load, allow Node.js through the firewall."
            />
            <div className="flex flex-wrap items-center gap-6 p-5">
              {lan ? (
                <>
                  <div className="ring-ink-200 rounded-xl bg-white p-3 ring-1">
                    <QRCodeSVG value={lan} size={132} />
                  </div>
                  <div className="space-y-2 text-sm">
                    {info.lan_urls.map((u) => (
                      <p key={u}>
                        <code className="bg-ink-100 rounded px-2 py-1 text-base">{u}</code>
                      </p>
                    ))}
                    <p className="text-ink-500">
                      Personalised links use <code>{info.link_base_url}</code>
                    </p>
                  </div>
                </>
              ) : (
                <p className="text-ink-600 text-sm">No Wi-Fi address found. Connect to a network and reload.</p>
              )}
            </div>
          </Card>

          <Card>
            <CardHeader title="Seeded admin logins" />
            <ul className="divide-ink-100 divide-y text-sm">
              {info.admin_logins.map((l) => (
                <li key={l.email} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3">
                  <span>
                    <code>{l.email}</code> / <code>{l.password}</code>
                  </span>
                  <Badge tone="navy">{l.role}</Badge>
                </li>
              ))}
            </ul>
          </Card>

          {info.programs.map((p) => (
            <Card key={p.id}>
              <CardHeader title={p.title} description={p.company} />
              <div className="grid gap-6 p-5 lg:grid-cols-[1fr_1.4fr]">
                <div>
                  <h3 className="text-ink-700 text-sm font-semibold">Sessions and join codes</h3>
                  <ul className="mt-2 space-y-2 text-sm">
                    {p.sessions.map((s) => (
                      <li key={s.id} className="bg-ink-50 flex items-center justify-between gap-2 rounded-lg px-3 py-2">
                        <span>
                          {s.title}{" "}
                          <span className="text-ink-500">({s.pace_mode === "presenter" ? "live" : "self-paced"})</span>
                        </span>
                        <span className="flex items-center gap-2">
                          <Badge tone={s.status === "live" ? "green" : "neutral"}>{s.status}</Badge>
                          <code className="font-semibold">{s.join_code}</code>
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
                <div>
                  <h3 className="text-ink-700 text-sm font-semibold">Sample participant links</h3>
                  <ul className="mt-2 space-y-2 text-sm">
                    {p.sample_links.map((l) => (
                      <li
                        key={l.url}
                        className="bg-ink-50 flex items-center justify-between gap-2 rounded-lg px-3 py-2"
                      >
                        <span className="min-w-0">
                          <span className="font-medium">{l.name}</span>{" "}
                          <span className="text-ink-500">{formatMobile(l.mobile)}</span>
                        </span>
                        <span className="flex shrink-0 gap-1">
                          <a
                            href={l.url}
                            target="_blank"
                            rel="noreferrer"
                            className="rounded-md px-2 py-1 font-medium text-green-700 hover:bg-white"
                          >
                            Open
                          </a>
                          <Button size="sm" variant="ghost" onClick={() => void copy(l.url)}>
                            {copied === l.url ? "Copied" : "Copy"}
                          </Button>
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </Card>
          ))}

          <Card>
            <CardHeader title="Edge cases" />
            <ul className="space-y-2 p-5 text-sm">
              <li>
                Invalid link:{" "}
                <a
                  className="font-medium text-green-700 underline"
                  href={info.invalid_link}
                  target="_blank"
                  rel="noreferrer"
                >
                  {info.invalid_link}
                </a>
              </li>
              <li>
                Join with a code:{" "}
                <Link className="font-medium text-green-700 underline" href="/join">
                  /join
                </Link>{" "}
                (use a mobile number from a sample link, or any new number for a walk-in where allowed)
              </li>
              <li>
                Registration portal API key (X-Api-Key): <code>{info.portal_api_key}</code>
              </li>
              <li className="text-ink-500">Seeded at {new Date(info.seeded_at).toLocaleString("en-IN")}</li>
            </ul>
          </Card>
        </div>
      ) : null}

      <ConfirmDialog
        open={confirm}
        onCancel={() => setConfirm(false)}
        onConfirm={() => void doReset()}
        loading={resetting}
        title="Reset seed data?"
        body="This deletes everything in .mock-data/store.json (programs, sessions, responses you created) and loads fresh seed data. Participant links change. Saved logins on this browser are cleared."
        confirmLabel="Reset"
      />
    </main>
  );
}
