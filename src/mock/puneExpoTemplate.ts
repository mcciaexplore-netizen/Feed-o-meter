/**
 * The "Pune Expo" feedback template: the printed "Visitor Feedback Form" of MCCIA Pune Expo 2026 (the Defence Expo),
 * question for question, in the same order and wording.
 *
 * Printed form                          Here (one page on the phone each)
 *   Name / Company / Contact / Email  -> "Your details": a quick form (Name is required, the rest are optional)
 *   1. Primary reason for visiting    -> single choice, required
 *   2. How did you hear               -> single choice, required
 *   3. Overall experience, 1 to 5     -> single choice "1 – Poor" ... "5 – Excellent", required. A choice list rather
 *                                        than a rating row, because a rating row can only name its two ends and the
 *                                        printed form names all five points.
 *   4. Suggestions or feedback        -> typed answer, optional
 *
 * The printed "Other: ____" lines are plain "Other" choices: the app has no "please specify" box yet.
 * The answers go to the Development Team as one line per question; the four details arrive together as one line
 * ("Name: ...; Company Name: ...; ..."), because a quick form is one question.
 */
import type { DeckRow, MockDb } from "./db";
import { addSlide, uuid } from "./util";

export const PUNE_EXPO_TITLE = "Pune Expo";

const field = (label: string, field_type: "text" | "email", required: boolean, placeholder = "") => ({
  label,
  kind: "form_field" as const,
  meta: { field_type, required, choices: [], placeholder },
});

/** Adds the template (and its five slides) to `d` and returns it. `ts` keeps it in line with the other templates. */
export function addPuneExpoTemplate(d: MockDb, createdBy: string | null, ts: string): DeckRow {
  const deck: DeckRow = {
    id: uuid(),
    title: PUNE_EXPO_TITLE,
    description:
      "Visitor feedback form of MCCIA Pune Expo 2026 (the Defence Expo): contact details, reason for visiting, how they heard, overall rating and suggestions.",
    is_template: true,
    template_category: "feedback",
    default_pace_mode: "audience",
    source_deck_id: null,
    theme: { name: "light", show_client_logo: true },
    created_by: createdBy,
    created_at: ts,
    updated_at: ts,
  };
  d.decks.push(deck);

  addSlide(d, deck.id, {
    type: "quick_form",
    title: "Your details",
    settings: { required: true },
    options: [
      field("Name", "text", true),
      field("Company Name", "text", false),
      field("Contact Number", "text", false, "Mobile number"),
      field("Email", "email", false),
    ],
  });
  addSlide(d, deck.id, {
    type: "multiple_choice",
    title: "What was your primary reason for visiting the Defence Expo?",
    settings: { required: true, multi_select: false, chart_type: "bars" },
    options: ["Business Development", "Finding Suppliers", "Networking", "Research", "Other"].map((label) => ({
      label,
    })),
  });
  addSlide(d, deck.id, {
    type: "multiple_choice",
    title: "How did you hear about the Defence Expo?",
    settings: { required: true, multi_select: false, chart_type: "bars" },
    options: ["Social Media", "Word of Mouth", "Radio", "Hoardings", "Newspaper", "Other"].map((label) => ({ label })),
  });
  addSlide(d, deck.id, {
    type: "multiple_choice",
    title: "How would you rate your overall experience at the Defence Expo?",
    settings: { required: true, multi_select: false, chart_type: "bars" },
    options: ["1 – Poor", "2 – Fair", "3 – Good", "4 – Very Good", "5 – Excellent"].map((label) => ({ label })),
  });
  addSlide(d, deck.id, {
    type: "open_ended",
    title: "Any suggestions or feedback?",
    settings: { required: false, char_limit: 1000 },
  });
  return deck;
}
