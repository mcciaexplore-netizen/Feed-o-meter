/**
 * Default content for a new slide of each type. The backend uses this when POST /decks/{id}/slides
 * creates a slide (documented in API-CONTRACT.md). Relative imports only.
 */
import type { OptionKind, SlideType } from "../schemas/common";
import { QUIZ_COLORS, QUIZ_SHAPES, SETTINGS_SCHEMAS } from "../schemas/slides";

export interface DefaultOption {
  label: string;
  kind: OptionKind;
  is_correct?: boolean;
  meta?: Record<string, unknown>;
}

export interface SlideDefaults {
  title: string;
  description: string | null;
  settings: Record<string, unknown>;
  time_limit_sec: number | null;
  options: DefaultOption[];
}

export function quizOptionMeta(index: number) {
  return { color: QUIZ_COLORS[index % QUIZ_COLORS.length], shape: QUIZ_SHAPES[index % QUIZ_SHAPES.length] };
}

const opts = (labels: string[], kind: OptionKind = "option"): DefaultOption[] =>
  labels.map((label) => ({ label, kind }));

export const SLIDE_TYPE_LABELS: Record<SlideType, string> = {
  multiple_choice: "Multiple choice",
  word_cloud: "Word cloud",
  open_ended: "Open ended",
  scales: "Scales",
  ranking: "Ranking",
  qna: "Q&A",
  hundred_points: "100 points",
  grid_2x2: "2 x 2 grid",
  guess_number: "Guess the number",
  quick_form: "Quick form",
  quiz_select: "Quiz: select answer",
  quiz_type_answer: "Quiz: type answer",
  leaderboard: "Leaderboard",
  heading: "Heading",
  paragraph: "Paragraph",
  bullets: "Bullets",
  image: "Image",
  video: "Video",
  big_number: "Big number",
  quote: "Quote",
  join_instructions: "Join instructions",
};

export function slideDefaults(type: SlideType): SlideDefaults {
  const settings = SETTINGS_SCHEMAS[type].parse({}) as Record<string, unknown>;
  const base: SlideDefaults = { title: "", description: null, settings, time_limit_sec: null, options: [] };
  switch (type) {
    case "multiple_choice":
      return { ...base, title: "Your question", options: opts(["Option 1", "Option 2", "Option 3"]) };
    case "word_cloud":
      return { ...base, title: "Describe it in one word" };
    case "open_ended":
      return { ...base, title: "What do you think?" };
    case "scales":
      return { ...base, title: "Rate the following", options: opts(["Statement 1", "Statement 2"], "statement") };
    case "ranking":
      return { ...base, title: "Rank these in order", options: opts(["Item 1", "Item 2", "Item 3"]) };
    case "qna":
      return { ...base, title: "Ask the trainer a question" };
    case "hundred_points":
      return { ...base, title: "Split 100 points", options: opts(["Option 1", "Option 2", "Option 3"]) };
    case "grid_2x2":
      return { ...base, title: "Place each item on the grid", options: opts(["Item 1", "Item 2", "Item 3"]) };
    case "guess_number":
      return { ...base, title: "Guess the number" };
    case "quick_form":
      return {
        ...base,
        title: "A few details",
        options: [
          {
            label: "Name as it should appear on your certificate",
            kind: "form_field",
            meta: { field_type: "text", required: true, choices: [], placeholder: "" },
          },
        ],
      };
    case "quiz_select":
      return {
        ...base,
        title: "Your quiz question",
        time_limit_sec: 20,
        options: ["Answer 1", "Answer 2", "Answer 3", "Answer 4"].map((label, i) => ({
          label,
          kind: "option" as const,
          is_correct: i === 0,
          meta: quizOptionMeta(i),
        })),
      };
    case "quiz_type_answer":
      return {
        ...base,
        title: "Type the answer",
        time_limit_sec: 30,
        options: opts(["Correct answer"], "accepted_answer"),
      };
    case "leaderboard":
      return { ...base, title: "Leaderboard" };
    case "heading":
      return { ...base, title: "Heading", description: "Subheading" };
    case "paragraph":
      return { ...base, title: "Title", description: "Write your text here." };
    case "bullets":
      return {
        ...base,
        title: "Key points",
        settings: { ...settings, items: ["First point", "Second point", "Third point"] },
      };
    case "image":
      return { ...base, title: "Image" };
    case "video":
      return { ...base, title: "Video" };
    case "big_number":
      return { ...base, title: "", settings: { ...settings, number: "100%", label: "of participants" } };
    case "quote":
      return { ...base, title: "", description: "A quote worth sharing.", settings: { ...settings, author: "" } };
    case "join_instructions":
      return { ...base, title: "Join on your phone" };
  }
}
