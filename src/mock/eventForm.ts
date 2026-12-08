/**
 * Builds the numbered feedback form for an MCCIA event from a template deck.
 * Every question gets a number (question_id) that the Development Team stores with each answer. Numbers never change
 * for a question that is still in the template, so answers saved earlier stay valid when the form is published again.
 */
import type { EventFeedbackForm, EventFeedbackScreen } from "@/lib/schemas";
import type { DeckRow, MockDb, ProgramRow } from "./db";
import { toParticipantSlide } from "./handlers/live";
import { deckSlides, nowIso, slideOptions } from "./util";

/** Slide types a participant can answer in a feedback form. Quiz, Q&A and content slides are left out. */
export const FORM_TYPES = new Set([
  "multiple_choice",
  "word_cloud",
  "open_ended",
  "scales",
  "ranking",
  "hundred_points",
  "grid_2x2",
  "guess_number",
  "quick_form",
]);

/** The MCCIA event id of a program: its external id, when that is plain digits. */
export function eventIdOf(program: ProgramRow): number | null {
  const id = program.external_program_id?.trim();
  return id && /^\d{1,12}$/.test(id) && Number(id) > 0 ? Number(id) : null;
}

export function buildEventForm(
  d: MockDb,
  program: ProgramRow,
  deck: DeckRow,
  eventId: number,
  previous?: EventFeedbackForm | null,
  /** Highest number given in earlier versions, so numbers of removed questions are never reused. */
  previousHighest = 0,
): EventFeedbackForm {
  // numbers already given: slide id → question_id, and statement option id → question_id
  const oldBySlide = new Map<string, EventFeedbackScreen>((previous?.screens ?? []).map((s) => [s.screen_id, s]));
  let next =
    Math.max(
      previousHighest,
      ...(previous?.screens ?? []).flatMap((s) => [
        s.question_id ?? 0,
        ...Object.values(s.statement_question_ids ?? {}),
      ]),
    ) + 1;
  const fresh = () => next++;

  const screens: EventFeedbackScreen[] = [];
  for (const slide of deckSlides(d, deck.id)) {
    if (!FORM_TYPES.has(slide.type)) continue;
    const old = oldBySlide.get(slide.id);
    const phoneSlide = toParticipantSlide(d, slide);
    const required = (slide.settings as { required?: boolean }).required === true;
    if (slide.type === "scales") {
      const ids: Record<string, number> = {};
      for (const o of slideOptions(d, slide.id).filter((x) => x.kind === "statement"))
        ids[o.id] = old?.statement_question_ids?.[o.id] ?? fresh();
      screens.push({
        screen_id: slide.id,
        required,
        slide: phoneSlide,
        question_id: null,
        statement_question_ids: ids,
      });
    } else {
      screens.push({
        screen_id: slide.id,
        required,
        slide: phoneSlide,
        question_id: old?.question_id ?? fresh(),
        statement_question_ids: null,
      });
    }
  }
  const used = new Set(
    screens.flatMap((s) => [s.question_id, ...Object.values(s.statement_question_ids ?? {})]).filter(Boolean),
  );
  return {
    event_id: eventId,
    title: deck.title,
    event_title: program.title,
    source_deck_id: deck.id,
    published_at: nowIso(),
    question_count: used.size,
    screens,
  };
}

/** The highest question number a form uses. */
export const highestQuestionId = (form: EventFeedbackForm) =>
  Math.max(0, ...form.screens.flatMap((s) => [s.question_id ?? 0, ...Object.values(s.statement_question_ids ?? {})]));
