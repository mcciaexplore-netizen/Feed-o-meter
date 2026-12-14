/**
 * Emailed feedback for an MCCIA event (Development Team integration). The Development Team sends the links and stores
 * the answers; this side owns the questions. An admin publishes a numbered form from a template, and the feedback page
 * fetches it once the Development Team's API has accepted the participant's link.
 */
import type { EndpointId } from "@/lib/contract/endpoints";
import type { EventFeedbackSetup } from "@/lib/schemas";
import type { EventFeedbackForm } from "@/lib/schemas";
import type { EventFeedbackFormRow, MockDb, ProgramRow } from "../db";
import { buildEventForm, eventIdOf, highestQuestionId } from "../eventForm";
import { eventScreen, resetEventScreen } from "../eventStats";
import { MockError } from "../http";
import { audit } from "../util";
import type { Handler } from "./admin";

/** The form as the API shows it: without our own bookkeeping fields. */
function publicForm(row: EventFeedbackFormRow): EventFeedbackForm {
  const { program_id: _p, highest_question_id: _h, ...form } = row;
  void _p;
  void _h;
  return form;
}

/** The event id in a counter address: digits only. */
function screenEventId(raw: string | undefined): number {
  if (!raw || !/^\d{1,12}$/.test(raw) || Number(raw) < 1)
    throw new MockError("NOT_FOUND", "This event id is not valid.");
  return Number(raw);
}

function need<T>(x: T | undefined, message?: string): T {
  if (x === undefined) throw new MockError("NOT_FOUND", message);
  return x;
}

/** The published form of a program, only while it belongs to the program's current event id. */
function setupOf(d: MockDb, program: ProgramRow): EventFeedbackSetup {
  const eventId = eventIdOf(program);
  const row = eventId
    ? d.event_feedback_forms.find((f) => f.program_id === program.id && f.event_id === eventId)
    : undefined;
  return { program_id: program.id, event_id: eventId, form: row ? publicForm(row) : null };
}

export const eventFeedbackHandlers: Partial<Record<EndpointId, Handler>> = {
  getEventFeedback: ({ d, params }) => setupOf(d, need(d.programs.find((p) => p.id === params.id))),

  publishEventFeedback: ({ d, params, body, admin }) => {
    const program = need(d.programs.find((p) => p.id === params.id));
    const eventId = eventIdOf(program);
    if (!eventId)
      throw new MockError("VALIDATION_ERROR", "Add the MCCIA event id to this program first (digits only).", {
        fields: [{ path: "external_program_id", message: "Needs the numeric MCCIA event id, for example 2868." }],
      });
    const { template_deck_id } = body as { template_deck_id: string };
    const deck = need(
      d.decks.find((x) => x.id === template_deck_id),
      "That template does not exist.",
    );
    // two programs must not share one event id: the link only carries the event id
    const clash = d.event_feedback_forms.find((f) => f.event_id === eventId && f.program_id !== program.id);
    if (clash) throw new MockError("CONFLICT", "Another program already has a feedback form for this event id.");
    const existing = d.event_feedback_forms.find((f) => f.program_id === program.id && f.event_id === eventId);
    const form = buildEventForm(d, program, deck, eventId, existing ?? null, existing?.highest_question_id ?? 0);
    if (form.screens.length === 0)
      throw new MockError("VALIDATION_ERROR", "This template has no questions people can answer.", {
        fields: [{ path: "template_deck_id", message: "Choose a template with feedback questions." }],
      });
    d.event_feedback_forms = d.event_feedback_forms.filter((f) => !(f.program_id === program.id));
    d.event_feedback_forms.push({
      ...form,
      program_id: program.id,
      highest_question_id: Math.max(existing?.highest_question_id ?? 0, highestQuestionId(form)),
    });
    audit(d, {
      actor_type: "admin",
      actor_id: admin!.id,
      action: "event_feedback.publish",
      entity_type: "program",
      entity_id: program.id,
      details: {
        event_id: eventId,
        template_deck_id: deck.id,
        question_count: form.question_count,
        republished: !!existing,
      },
    });
    return setupOf(d, program);
  },

  // ---------- the live counter for the main screen ----------
  eventScreen: ({ d, params }) => eventScreen(d, screenEventId(params.eventId)),
  resetEventScreen: ({ d, params, admin }) => resetEventScreen(d, screenEventId(params.eventId), admin!.id),

  eventFeedbackForm: ({ d, params }) => {
    const eventId = Number(params.eventId);
    const row = Number.isInteger(eventId) ? d.event_feedback_forms.find((f) => f.event_id === eventId) : undefined;
    const found = need(row, "This feedback form is not available.");
    return publicForm(found);
  },
};
