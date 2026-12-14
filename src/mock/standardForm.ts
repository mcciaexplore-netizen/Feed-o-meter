/**
 * The questions of an emailed feedback link when there is no database to keep a published form in (Vercel).
 *
 * The emailed form is public by event id, and the Development Team stores the answers, so all this app has to supply
 * is the list of questions. Without a backend the starter template ("Standard CBP Trainer Feedback", 5 questions) is
 * used for every event. The question numbers are always 1 to 5 in the same order, so answers saved by the Development
 * Team mean the same thing every time. To change the questions, change the starter template in src/mock/seed.ts and
 * set STANDARD_FORM_VERSION to the new date.
 * A separate backend (NEXT_PUBLIC_API_BASE_URL) replaces all of this with forms published per event in Admin.
 */
import { createHash } from "node:crypto";
import { endpoints } from "@/lib/contract/endpoints";
import type { EventFeedbackForm } from "@/lib/schemas";
import { errorResponse } from "./http";
import { buildEventForm } from "./eventForm";
import { buildSeed } from "./seed";

/**
 * Change this whenever the questions change. A phone keeps a half-finished form only while this stays the same, so
 * a person never continues with answers meant for different questions.
 */
export const STANDARD_FORM_VERSION = "2026-12-11T00:00:00.000Z";

/** What the form heading says, because the Development Team's API does not tell us the event's name. */
const EVENT_TITLE = "MCCIA Capacity Building Program";

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g;

/** The same id for the same place in the form, whichever copy of the server answers (a name-based UUID, version 5). */
function stableId(n: number): string {
  const h = createHash("sha1").update(`mccia-standard-feedback-form:${n}`).digest();
  h[6] = (h[6]! & 0x0f) | 0x50;
  h[8] = (h[8]! & 0x3f) | 0x80;
  const x = h.subarray(0, 16).toString("hex");
  return `${x.slice(0, 8)}-${x.slice(8, 12)}-${x.slice(12, 16)}-${x.slice(16, 20)}-${x.slice(20, 32)}`;
}

let cached: EventFeedbackForm | null = null;

function build(): EventFeedbackForm {
  const d = buildSeed();
  const deck = d.decks.find((x) => x.is_template && x.template_category === "feedback");
  const program = d.programs[0];
  if (!deck || !program) throw new Error("The starter feedback template is missing.");
  const form = buildEventForm(d, { ...program, title: EVENT_TITLE }, deck, 1);
  // every id is new on each start, so give them fixed values: the page keeps drafts under these ids
  const fixed = new Map<string, string>();
  const text = JSON.stringify({ ...form, published_at: STANDARD_FORM_VERSION }).replace(UUID, (id) => {
    if (!fixed.has(id)) fixed.set(id, stableId(fixed.size));
    return fixed.get(id)!;
  });
  return JSON.parse(text) as EventFeedbackForm;
}

export function standardEventForm(eventId: number): EventFeedbackForm {
  cached ??= build();
  return { ...cached, event_id: eventId };
}

/** The answer to GET /event-feedback/{eventId}/form, or null when the request is for anything else. */
export function standardFormResponse(method: string, path: string): Response | null {
  const m = method.toUpperCase() === "GET" ? /^\/event-feedback\/(\d{1,12})\/form$/.exec(path) : null;
  const eventId = m ? Number(m[1]) : 0;
  if (!m || eventId < 1) return null;
  const checked = endpoints.eventFeedbackForm.response.safeParse(standardEventForm(eventId));
  if (!checked.success)
    return errorResponse("INTERNAL_ERROR", "The standard feedback form does not match the contract.");
  return Response.json(checked.data, { headers: { "Cache-Control": "no-store" } });
}
