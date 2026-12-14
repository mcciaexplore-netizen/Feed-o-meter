/**
 * The live counter of an event's emailed feedback, for the main screen at the event.
 *
 * The Development Team keeps the answers; this app only counts. Every time the Development Team API accepts a
 * feedback sent through this app (src/lib/api/devteamServer.ts), the event's counter goes up by one, and so does the
 * counter of each question that was answered. No names, no answers and no tokens are kept here.
 * The main screen and the presenter's page both read it, and ask again every two seconds.
 */
import type { EventFeedbackForm, EventScreen } from "@/lib/schemas";
import type { EventFeedbackStatsRow, MockDb } from "./db";
import { audit, nowIso } from "./util";

/** The list can be missing on a running test server that was started before this feature existed. */
const rows = (d: MockDb): EventFeedbackStatsRow[] => (d.event_feedback_stats ??= []);

function rowFor(d: MockDb, eventId: number): EventFeedbackStatsRow {
  let row = rows(d).find((r) => r.event_id === eventId);
  if (!row) {
    row = {
      event_id: eventId,
      total: 0,
      per_question: {},
      last_submission_at: null,
      updated_at: nowIso(),
    };
    rows(d).push(row);
  }
  return row;
}

/** One feedback was accepted. `questionIds` are the questions it answered. */
export function recordEventSubmission(d: MockDb, eventId: number, questionIds: readonly number[]) {
  const row = rowFor(d, eventId);
  row.total += 1;
  for (const q of new Set(questionIds)) row.per_question[String(q)] = (row.per_question[String(q)] ?? 0) + 1;
  row.last_submission_at = row.updated_at = nowIso();
}

/** The numbered questions of a form, in order, as the main screen names them. */
function formQuestions(form: EventFeedbackForm): { question_id: number; label: string }[] {
  const out: { question_id: number; label: string }[] = [];
  for (const s of form.screens) {
    const title = s.slide.title.trim() || s.slide.type;
    if (s.question_id !== null) out.push({ question_id: s.question_id, label: title });
    const statements = s.slide.options.filter((o) => o.kind === "statement");
    for (const o of statements) {
      const id = s.statement_question_ids?.[o.id];
      if (id) out.push({ question_id: id, label: statements.length > 1 ? `${title}: ${o.label}` : title });
    }
  }
  return out;
}

export function eventScreen(d: MockDb, eventId: number): EventScreen {
  const row = rows(d).find((r) => r.event_id === eventId);
  const program = d.programs.find((p) => p.external_program_id === String(eventId));
  const form = d.event_feedback_forms.find((f) => f.event_id === eventId);
  const known = form ? formQuestions(form) : [];
  const counts = row?.per_question ?? {};
  const questions = known.map((q) => ({ ...q, count: counts[String(q.question_id)] ?? 0 }));
  // a number that is counted but no longer in the form (the form was published again) still shows
  for (const id of Object.keys(counts).map(Number))
    if (!known.some((q) => q.question_id === id))
      questions.push({ question_id: id, label: `Question ${id}`, count: counts[String(id)] ?? 0 });
  questions.sort((a, b) => a.question_id - b.question_id);
  return {
    event_id: eventId,
    event_title: program?.title ?? form?.event_title ?? `MCCIA event ${eventId}`,
    total: row?.total ?? 0,
    questions,
    last_submission_at: row?.last_submission_at ?? null,
    updated_at: row?.updated_at ?? nowIso(),
  };
}

/** Start the count again from zero (for example after testing before the event). The Development Team's data is not touched. */
export function resetEventScreen(d: MockDb, eventId: number, adminId: string): EventScreen {
  const row = rowFor(d, eventId);
  const before = row.total;
  row.total = 0;
  row.per_question = {};
  row.last_submission_at = null;
  row.updated_at = nowIso();
  audit(d, {
    actor_type: "admin",
    actor_id: adminId,
    action: "event_screen.reset",
    entity_type: "event",
    entity_id: String(eventId),
    details: { event_id: eventId, counted_before: before },
  });
  return eventScreen(d, eventId);
}
