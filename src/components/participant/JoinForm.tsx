"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { participantApi } from "@/lib/api";
import { isApiError } from "@/lib/api/errors";
import { t } from "@/lib/i18n";
import { setParticipantToken } from "@/lib/participant/token";
import { cleanMobile } from "@/lib/rules/mobile";
import { Button } from "@/components/ui/Button";
import { ErrorNotice } from "@/components/ui/Card";
import { TextField } from "@/components/ui/Field";
import { PhoneShell } from "./PhoneShell";

export function JoinForm() {
  const params = useSearchParams();
  const router = useRouter();
  const [code, setCode] = useState((params.get("code") ?? "").replace(/\D/g, "").slice(0, 6));
  const [mobile, setMobile] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mobileError, setMobileError] = useState<string | undefined>();

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!cleanMobile(mobile)) {
      setMobileError("Please enter a valid 10 digit mobile number.");
      return;
    }
    setMobileError(undefined);
    setBusy(true);
    try {
      const res = await participantApi.join({ join_code: code, mobile, name });
      setParticipantToken(res.token);
      router.replace(`/p/${res.token}/s/${res.session_id}`);
    } catch (err) {
      setError(isApiError(err) ? err.userMessage : t("error.generic"));
      setBusy(false);
    }
  }

  return (
    <PhoneShell>
      {params.get("reported") && (
        <p role="status" className="mb-4 rounded-xl bg-green-50 p-4 text-green-800 ring-1 ring-green-200">
          {t("home.notYouDone")}
        </p>
      )}
      <div className="rounded-2xl bg-white p-6 shadow-(--shadow-card)">
        <h1 className="text-2xl font-bold text-navy-900">{t("join.title")}</h1>
        <form onSubmit={onSubmit} className="mt-6 space-y-5" noValidate>
          <TextField
            label={t("join.code")}
            hint={t("join.codeHint")}
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="\d{6}"
            maxLength={6}
            required
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
            className="h-14 text-center font-heading text-3xl tracking-[0.4em]"
          />
          <TextField
            label={t("join.mobile")}
            hint={t("join.mobileHint")}
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            required
            value={mobile}
            error={mobileError}
            onChange={(e) => setMobile(e.target.value)}
            className="h-12 text-lg"
          />
          <TextField
            label={t("join.name")}
            autoComplete="name"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="h-12 text-lg"
          />
          {error && <ErrorNotice title="Could not join" message={error} />}
          <Button
            type="submit"
            size="lg"
            block
            loading={busy}
            disabled={code.length !== 6 || !mobile || name.trim().length < 2}
          >
            {busy ? t("join.joining") : t("join.submit")}
          </Button>
        </form>
      </div>
    </PhoneShell>
  );
}
