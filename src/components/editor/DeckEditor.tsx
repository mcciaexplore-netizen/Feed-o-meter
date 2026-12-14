"use client";

import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { decksApi, sessionsApi } from "@/lib/api";
import { qk } from "@/lib/api/keys";
import type { DeckWithSlides, Session, SlideType, ThemeName } from "@/lib/schemas";
import { isQuizType } from "@/lib/schemas";
import { SLIDE_TYPE_LABELS } from "@/lib/slides/defaults";
import { cn } from "@/lib/cn";
import { Button } from "@/components/ui/Button";
import { Badge, EmptyState, ErrorNotice, Skeleton } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/Dialog";
import { Toggle } from "@/components/ui/Field";
import { useToast } from "@/components/ui/Toast";
import { errorMessage } from "@/components/admin/common";
import { SlideView } from "@/components/slides/SlideView";
import { SlideList } from "./SlideList";
import { SlidePanel, TypePicker } from "./SlidePanel";
import { useDeckEditor, type DraftSlide, type SaveState } from "./useDeckEditor";

export function DeckEditor() {
  const { id } = useParams<{ id: string }>();
  const params = useSearchParams();
  const sessionId = params.get("session");
  // opened from a program's "Edit questions": Done goes back to that program's feedback window
  const programId = params.get("program");
  const deck = useQuery({
    queryKey: qk.deck(id),
    queryFn: () => decksApi.get(id),
    staleTime: Infinity,
    refetchOnWindowFocus: false,
  });
  const session = useQuery({
    queryKey: qk.session(sessionId ?? ""),
    queryFn: () => sessionsApi.get(sessionId!),
    enabled: !!sessionId,
  });

  if (deck.isError)
    return (
      <div className="space-y-4">
        <Link href="/admin/templates" className="text-sm text-brand-600 hover:underline">
          ← Templates
        </Link>
        <ErrorNotice
          title="Could not open these slides"
          message={errorMessage(deck.error)}
          onRetry={() => void deck.refetch()}
        />
      </div>
    );
  if (!deck.data)
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-1/3" />
        <Skeleton className="aspect-video w-full max-w-3xl" />
      </div>
    );
  return <EditorInner key={deck.data.id} deck={deck.data} session={session.data ?? null} programId={programId} />;
}

function EditorInner({
  deck,
  session,
  programId,
}: {
  deck: DeckWithSlides;
  session: Session | null;
  programId: string | null;
}) {
  const qc = useQueryClient();
  const router = useRouter();
  const toast = useToast();
  const ed = useDeckEditor(deck);
  const [title, setTitle] = useState(deck.title);
  const [theme, setTheme] = useState<ThemeName>(deck.theme.name);
  const [picker, setPicker] = useState<"add" | "change" | null>(null);
  const [deleting, setDeleting] = useState<DraftSlide | null>(null);
  const [showCorrect, setShowCorrect] = useState(true);
  const started = !!session && session.status !== "draft";

  const saveDeck = useMutation({
    mutationFn: (body: { title?: string; theme?: { name: ThemeName; show_client_logo: boolean } }) =>
      decksApi.update(deck.id, body),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["decks"] });
    },
    onError: (e) => toast(errorMessage(e), "error"),
  });

  // Keep the cached deck fresh for the next visit.
  useEffect(() => () => void qc.invalidateQueries({ queryKey: qk.deck(deck.id) }), [qc, deck.id]);

  const back = session
    ? { href: `/admin/programs/${session.program_id}?tab=sessions`, label: "Sessions" }
    : programId
      ? { href: `/admin/programs?feedback=${encodeURIComponent(programId)}`, label: "Programs" }
      : { href: "/admin/templates", label: "Templates" };

  // Done: go back once everything is saved. A slide that cannot be saved yet says why instead of being left behind.
  function done() {
    if (ed.save.kind === "waiting" || ed.save.kind === "error") {
      toast(ed.save.message, "error");
      return;
    }
    router.push(back.href);
  }
  const selected = ed.selected;

  async function pickType(t: SlideType) {
    const mode = picker;
    setPicker(null);
    if (mode === "add") await ed.addSlide(t);
    else if (selected) await ed.changeType(selected.id, t);
  }

  return (
    <div className="flex min-h-screen flex-1 flex-col">
      <header className="flex flex-wrap items-center gap-3 border-b border-ink-200 bg-white px-4 py-3 md:px-6">
        <Link href={back.href} className="text-sm text-brand-600 hover:underline">
          ← {back.label}
        </Link>
        <input
          aria-label="Deck title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          onBlur={() => title.trim() && title !== deck.title && saveDeck.mutate({ title: title.trim() })}
          className="min-w-48 flex-1 rounded-md px-2 py-1 font-heading text-lg font-semibold text-navy-900 hover:bg-ink-50 focus:bg-white focus:ring-2 focus:ring-brand-500 focus:outline-none"
        />
        {deck.is_template ? (
          <Badge tone="green">Template</Badge>
        ) : (
          session && <Badge tone="navy">Session: {session.title}</Badge>
        )}
        <label className="flex items-center gap-2 text-sm text-ink-700">
          Theme
          <select
            value={theme}
            onChange={(e) => {
              const t = e.target.value as ThemeName;
              setTheme(t);
              saveDeck.mutate({ theme: { name: t, show_client_logo: deck.theme.show_client_logo } });
            }}
            className="h-9 rounded-md px-2 ring-1 ring-ink-300 ring-inset"
          >
            <option value="light">Light</option>
            <option value="navy">Navy</option>
          </select>
        </label>
        <SaveIndicator state={ed.save} />
        <Button size="sm" disabled={ed.save.kind === "saving"} onClick={done}>
          {programId && !session ? "Done, back to Programs" : "Done"}
        </Button>
      </header>

      {started && (
        <p role="note" className="border-b border-amber-200 bg-amber-50 px-6 py-2 text-sm text-amber-900">
          This session has started. Slides that already have answers can be reworded, but not deleted or changed to
          another type.
        </p>
      )}

      <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[13rem_1fr_24rem] xl:grid-cols-[14rem_1fr_26rem]">
        {/* `relative`: hidden (sr-only) controls inside a scrolling panel stay inside it instead of stretching the whole page */}
        <aside className="relative border-b border-ink-200 bg-ink-50 p-3 lg:max-h-[calc(100vh-4.5rem)] lg:overflow-y-auto lg:border-r lg:border-b-0">
          <Button block size="sm" onClick={() => setPicker("add")} className="mb-3">
            + Add slide
          </Button>
          <SlideList
            slides={ed.slides}
            selectedId={ed.selectedId}
            theme={theme}
            onSelect={ed.setSelectedId}
            onReorder={(ids) => void ed.reorder(ids)}
            onDuplicate={(sid) => void ed.duplicateSlide(sid)}
            onDelete={setDeleting}
          />
        </aside>

        <main className="flex min-w-0 flex-col items-center gap-3 bg-ink-100 p-4 md:p-8" aria-label="Preview">
          {selected ? (
            <>
              <div className="w-full max-w-5xl">
                <SlideView
                  slide={selected}
                  theme={theme}
                  showCorrect={showCorrect}
                  className="rounded-lg shadow-(--shadow-pop)"
                  label={`Preview: ${selected.title || SLIDE_TYPE_LABELS[selected.type]}`}
                />
              </div>
              <div className="flex w-full max-w-5xl flex-wrap items-center justify-between gap-3 text-sm text-ink-600">
                <span>
                  Slide {ed.slides.findIndex((s) => s.id === selected.id) + 1} of {ed.slides.length} ·{" "}
                  {SLIDE_TYPE_LABELS[selected.type]} · as it looks on the projector
                </span>
                {isQuizType(selected.type) && (
                  <div className="w-64">
                    <Toggle label="Show correct answers in preview" checked={showCorrect} onChange={setShowCorrect} />
                  </div>
                )}
              </div>
            </>
          ) : (
            <EmptyState
              title="No slides yet"
              body="Add your first slide: a question, a quiz, or some content."
              action={<Button onClick={() => setPicker("add")}>Add slide</Button>}
            />
          )}
        </main>

        <aside
          className="relative border-t border-ink-200 bg-white p-5 pb-20 lg:max-h-[calc(100vh-4.5rem)] lg:overflow-y-auto lg:border-t-0 lg:border-l"
          aria-label="Slide settings"
        >
          {selected ? (
            <SlidePanel
              key={`${selected.id}:${selected.type}`}
              slide={selected}
              onChange={(p) => ed.update(selected.id, p)}
              onChangeType={() => setPicker("change")}
              locked={started}
            />
          ) : (
            <p className="text-sm text-ink-500">Select a slide to edit it.</p>
          )}
        </aside>
      </div>

      {picker && (
        <TypePicker
          title={picker === "add" ? "Add a slide" : "Change slide type"}
          current={picker === "change" ? selected?.type : undefined}
          onPick={(t) => void pickType(t)}
          onClose={() => setPicker(null)}
        />
      )}
      <ConfirmDialog
        open={!!deleting}
        onCancel={() => setDeleting(null)}
        onConfirm={async () => {
          if (!deleting) return;
          const err = await ed.deleteSlide(deleting.id);
          setDeleting(null);
          if (err) toast(err, "error");
          else toast("Slide deleted");
        }}
        title="Delete this slide?"
        body={`"${deleting?.title || (deleting ? SLIDE_TYPE_LABELS[deleting.type] : "")}" and its settings will be removed. This cannot be undone.`}
        confirmLabel="Delete slide"
      />
    </div>
  );
}

function SaveIndicator({ state }: { state: SaveState }) {
  const text =
    { saved: "All changes saved", saving: "Saving…", waiting: "", error: "" }[state.kind] ||
    ("message" in state ? state.message : "");
  return (
    <span
      role="status"
      aria-live="polite"
      className={cn(
        "ml-auto rounded-full px-3 py-1 text-xs font-medium",
        state.kind === "saved" && "bg-green-50 text-green-800",
        state.kind === "saving" && "bg-ink-100 text-ink-600",
        state.kind === "waiting" && "bg-amber-50 text-amber-900",
        state.kind === "error" && "bg-danger-50 text-danger-700",
      )}
    >
      {text}
    </span>
  );
}
