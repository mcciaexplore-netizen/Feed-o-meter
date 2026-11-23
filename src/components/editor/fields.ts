import type { SlideType } from "@/lib/schemas";

/** One editable setting (slides.settings[key]). */
export interface FieldSpec {
  key: string;
  label: string;
  kind: "bool" | "int" | "num" | "text" | "select";
  options?: { value: string | number; label: string }[];
  min?: number;
  max?: number;
  hint?: string;
  /** Empty input saves null (e.g. "no correct number"). */
  nullable?: boolean;
  /** Only show when this returns true. */
  when?: (s: Record<string, unknown>) => boolean;
}

const RESULTS: FieldSpec[] = [
  { key: "show_results_on_phones", label: "Show results on phones after answering", kind: "bool" },
  {
    key: "hide_results_until_reveal",
    label: "Hide results on the screen until I reveal them",
    kind: "bool",
    hint: "Press H while presenting",
  },
];
const ANSWERING: FieldSpec[] = [
  { key: "required", label: "Answer required", kind: "bool", hint: "Self-paced: they must answer before going on" },
  {
    key: "allow_change_answer",
    label: "Participants can change their answer",
    kind: "bool",
    hint: "Until you lock voting or the session closes",
  },
];
const QUIZ: FieldSpec[] = [
  { key: "points_enabled", label: "Award points", kind: "bool" },
  {
    key: "speed_bonus",
    label: "Faster answers get more points",
    kind: "bool",
    hint: "On: 500 to 1000 points by speed. Off: 1000 for every correct answer.",
    when: (s) => s.points_enabled !== false,
  },
  { key: "hide_results_until_reveal", label: "Hide the answer split until I reveal it", kind: "bool" },
];

export const TYPE_FIELDS: Partial<Record<SlideType, FieldSpec[]>> = {
  multiple_choice: [
    { key: "multi_select", label: "Allow more than one choice", kind: "bool" },
    {
      key: "max_selections",
      label: "Most choices allowed",
      kind: "int",
      min: 1,
      max: 10,
      nullable: true,
      hint: "Leave empty for no limit",
      when: (s) => !!s.multi_select,
    },
    {
      key: "chart_type",
      label: "Show results as",
      kind: "select",
      options: [
        { value: "bars", label: "Bars" },
        { value: "donut", label: "Donut" },
        { value: "pie", label: "Pie" },
        { value: "dots", label: "Dots" },
      ],
    },
    ...ANSWERING,
    ...RESULTS,
  ],
  word_cloud: [
    { key: "max_entries", label: "Entries per participant", kind: "int", min: 1, max: 10 },
    {
      key: "max_words_per_entry",
      label: "Words per entry",
      kind: "select",
      options: [1, 2, 3].map((n) => ({ value: n, label: String(n) })),
    },
    { key: "profanity_filter", label: "Hide rude words", kind: "bool" },
    ...ANSWERING,
    ...RESULTS,
  ],
  open_ended: [
    { key: "char_limit", label: "Character limit", kind: "int", min: 10, max: 2000 },
    {
      key: "display",
      label: "Show answers as",
      kind: "select",
      options: [
        { value: "cards", label: "Card wall" },
        { value: "one_at_a_time", label: "One at a time" },
        { value: "grid", label: "Flowing grid" },
      ],
    },
    { key: "moderation", label: "Approve answers before they show", kind: "bool" },
    {
      key: "show_names_on_projector",
      label: "Show names on the screen",
      kind: "bool",
      hint: "Off by default. Names always show in admin reports.",
    },
    ...ANSWERING,
    ...RESULTS,
  ],
  scales: [
    { key: "min", label: "Lowest value", kind: "select", options: [0, 1].map((n) => ({ value: n, label: String(n) })) },
    { key: "max", label: "Highest value", kind: "int", min: 2, max: 10 },
    { key: "min_label", label: "Label for the lowest value", kind: "text" },
    { key: "max_label", label: "Label for the highest value", kind: "text" },
    {
      key: "report_role",
      label: "Use in reports as",
      kind: "select",
      options: [
        { value: "none", label: "Just this question" },
        { value: "trainer_rating", label: "Trainer rating (counts in the trainer's score)" },
        { value: "nps", label: "Would you recommend (0 to 10)" },
      ],
    },
    ...ANSWERING,
    ...RESULTS,
  ],
  ranking: [...ANSWERING, ...RESULTS],
  qna: [
    { key: "moderation", label: "Approve questions before they show", kind: "bool" },
    { key: "allow_upvotes", label: "Participants can upvote questions", kind: "bool" },
    { key: "show_names_on_projector", label: "Show names on the screen", kind: "bool" },
    { key: "max_questions_per_participant", label: "Questions per participant", kind: "int", min: 1, max: 20 },
    { key: "char_limit", label: "Character limit", kind: "int", min: 10, max: 500 },
  ],
  hundred_points: [...ANSWERING, ...RESULTS],
  grid_2x2: [
    { key: "x_label", label: "Horizontal axis", kind: "text" },
    { key: "x_min_label", label: "Left end", kind: "text" },
    { key: "x_max_label", label: "Right end", kind: "text" },
    { key: "y_label", label: "Vertical axis", kind: "text" },
    { key: "y_min_label", label: "Bottom end", kind: "text" },
    { key: "y_max_label", label: "Top end", kind: "text" },
    { key: "min", label: "Lowest value", kind: "int", min: -100, max: 100 },
    { key: "max", label: "Highest value", kind: "int", min: -100, max: 100 },
    ...ANSWERING,
    ...RESULTS,
  ],
  guess_number: [
    { key: "min", label: "Lowest allowed", kind: "num" },
    { key: "max", label: "Highest allowed", kind: "num" },
    { key: "step", label: "Step", kind: "num", min: 0.0001 },
    {
      key: "correct_value",
      label: "Correct number (optional)",
      kind: "num",
      nullable: true,
      hint: "Shown when you reveal results",
    },
    ...ANSWERING,
    ...RESULTS,
  ],
  quick_form: [...ANSWERING],
  quiz_select: QUIZ,
  quiz_type_answer: [
    { key: "max_length", label: "Longest answer (characters)", kind: "int", min: 1, max: 200 },
    ...QUIZ,
  ],
  leaderboard: [
    { key: "top_n", label: "How many players to show", kind: "int", min: 3, max: 20 },
    { key: "is_final", label: "Final leaderboard", kind: "bool", hint: "Celebrates the winners" },
  ],
  image: [{ key: "caption", label: "Caption", kind: "text" }],
  video: [{ key: "video_url", label: "YouTube link", kind: "text", hint: "e.g. https://www.youtube.com/watch?v=…" }],
  big_number: [
    { key: "number", label: "Number", kind: "text", hint: "e.g. 92% or 1,200" },
    { key: "label", label: "Label", kind: "text" },
  ],
  quote: [{ key: "author", label: "Who said it", kind: "text" }],
};

/** What the title and description fields are called for each type (undefined = field hidden). */
export const TEXT_FIELDS: Partial<
  Record<SlideType, { title?: string; description?: string; descriptionLong?: boolean }>
> = {
  heading: { title: "Heading", description: "Subheading" },
  paragraph: { title: "Title", description: "Text", descriptionLong: true },
  bullets: { title: "Title" },
  image: { title: "Title (optional)" },
  video: { title: "Title (optional)" },
  big_number: { title: "Caption (optional)" },
  quote: { description: "Quote", descriptionLong: true },
  leaderboard: { title: "Title" },
  join_instructions: { title: "Heading" },
};
export const QUESTION_FIELDS = { title: "Question", description: "Extra text (optional)" };

export const TIME_LIMITS = [5, 10, 15, 20, 30, 45, 60, 90, 120];
