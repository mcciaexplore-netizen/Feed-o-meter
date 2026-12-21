import { answerText } from "@/lib/rules/answerText";
import type { EventFeedbackForm } from "@/lib/schemas";
import type { ApiResponseItem } from "@/lib/api/devteam";

/**
 * The `responses` array for API 2, one entry per question that was answered:
 *   { "question_id": 1, "question": "How was the trainer?", "answer": "Very Good" }
 * `question` is the text the participant read, so each answer can be read on its own. It is the slide title, named the
 * same way as on the main screen's live counter ("title: statement" on a rating slide with several statements).
 * `answers` holds the checked answer of each screen (by screen_id). Questions that were left empty are not sent.
 * A rating slide has one question_id per statement, so it becomes several entries.
 */
export function buildResponses(
  form: EventFeedbackForm,
  answers: Record<string, Record<string, unknown>>,
): ApiResponseItem[] {
  const out: ApiResponseItem[] = [];
  for (const screen of form.screens) {
    const answer = answers[screen.screen_id];
    if (!answer) continue;
    const { slide } = screen;
    const title = slide.title.trim() || slide.type;
    if (slide.type === "scales") {
      const ratings = (answer.ratings ?? {}) as Record<string, number>;
      const statements = slide.options.filter((o) => o.kind === "statement");
      for (const option of slide.options) {
        const id = screen.statement_question_ids?.[option.id];
        const rating = ratings[option.id];
        if (id !== undefined && typeof rating === "number")
          out.push({
            question_id: id,
            question: statements.length > 1 ? `${title}: ${option.label}` : title,
            answer: String(rating),
          });
      }
      continue;
    }
    if (screen.question_id === null) continue;
    const value = answerText(slide.type, slide.options, answer).trim();
    if (value) out.push({ question_id: screen.question_id, question: title, answer: value });
  }
  return out;
}
