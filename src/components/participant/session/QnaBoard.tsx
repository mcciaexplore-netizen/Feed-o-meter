"use client";

import { useState, type FormEvent } from "react";
import { participantApi } from "@/lib/api";
import { isApiError } from "@/lib/api/errors";
import type { ParticipantSlide, SlideResults } from "@/lib/schemas";
import { t } from "@/lib/i18n";
import { cn } from "@/lib/cn";
import { Button } from "@/components/ui/Button";

/** Q&A on the phone: ask a question, upvote others. */
export function QnaBoard({
  sessionId,
  slide,
  results,
  locked,
  onChanged,
}: {
  sessionId: string;
  slide: ParticipantSlide;
  results: Extract<SlideResults, { type: "qna" }> | null;
  locked: boolean;
  onChanged(): void;
}) {
  const s = slide.settings as { char_limit?: number; allow_upvotes?: boolean };
  const limit = s.char_limit ?? 200;
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [voting, setVoting] = useState<string | null>(null);
  const questions = results?.questions ?? [];

  async function ask(e: FormEvent) {
    e.preventDefault();
    if (!text.trim()) return;
    setBusy(true);
    setMsg(null);
    try {
      const q = await participantApi.ask(sessionId, { slide_id: slide.id, text: text.trim() });
      setText("");
      setMsg({ ok: true, text: q.status === "pending" ? t("qna.pending") : t("qna.sent") });
      onChanged();
    } catch (err) {
      setMsg({ ok: false, text: isApiError(err) ? err.userMessage : t("error.generic") });
    } finally {
      setBusy(false);
    }
  }
  async function upvote(id: string) {
    setVoting(id);
    try {
      await participantApi.upvote(id);
      onChanged();
    } catch (err) {
      setMsg({ ok: false, text: isApiError(err) ? err.userMessage : t("error.generic") });
    } finally {
      setVoting(null);
    }
  }

  return (
    <div className="space-y-5">
      {!locked && (
        <form onSubmit={ask} className="space-y-2">
          <label htmlFor={`qna-${slide.id}`} className="font-medium text-navy-900">
            {t("qna.ask")}
          </label>
          <textarea
            id={`qna-${slide.id}`}
            rows={3}
            maxLength={limit}
            value={text}
            placeholder={t("qna.placeholder")}
            onChange={(e) => setText(e.target.value)}
            className="w-full rounded-xl bg-white p-3 text-lg ring-2 ring-ink-200 focus:ring-green-600 focus:outline-none"
          />
          <Button type="submit" size="lg" block loading={busy} disabled={!text.trim()}>
            {t("qna.send")}
          </Button>
          {msg && (
            <p role="status" className={cn("text-sm", msg.ok ? "text-green-800" : "text-danger-700")}>
              {msg.text}
            </p>
          )}
        </form>
      )}
      <ul className="space-y-2">
        {questions.length === 0 && <li className="text-ink-500">{t("qna.empty")}</li>}
        {questions.map((q) => (
          <li
            key={q.id}
            className={cn(
              "flex items-start gap-3 rounded-xl bg-white p-3 ring-1 ring-ink-200",
              q.status === "answered" && "opacity-60",
            )}
          >
            {s.allow_upvotes !== false && q.status !== "pending" ? (
              <button
                type="button"
                onClick={() => void upvote(q.id)}
                disabled={voting === q.id}
                aria-pressed={!!q.upvoted_by_me}
                aria-label={`${q.upvoted_by_me ? t("qna.upvoted") : t("qna.upvote")}: ${q.text}`}
                className={cn(
                  "flex min-h-12 w-12 shrink-0 flex-col items-center justify-center rounded-lg text-sm font-bold ring-1",
                  q.upvoted_by_me ? "bg-green-700 text-white ring-green-700" : "bg-ink-50 text-navy-900 ring-ink-200",
                )}
              >
                ▲<span className="tabular-nums">{q.upvote_count}</span>
              </button>
            ) : (
              <span className="w-12 shrink-0" />
            )}
            <div className="flex-1">
              <p>{q.text}</p>
              <p className="mt-1 text-xs text-ink-500">
                {q.is_mine && t("qna.mine")}
                {q.status === "pending" && ` · ${t("qna.pending")}`}
                {q.status === "answered" && ` · ${t("qna.answered")}`}
              </p>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
