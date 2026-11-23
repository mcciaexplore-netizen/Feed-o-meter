import { z } from "zod";
import { DateTime, Id, OptionKind, SlideLayout, SlideType, named, type SlideType as SlideTypeT } from "./common";
import { DeckTheme } from "./entities";

// ---------- Slide classification ----------

export const QUIZ_TYPES = ["quiz_select", "quiz_type_answer"] as const satisfies readonly SlideTypeT[];
export const CONTENT_TYPES = [
  "heading",
  "paragraph",
  "bullets",
  "image",
  "video",
  "big_number",
  "quote",
  "join_instructions",
  "leaderboard",
] as const satisfies readonly SlideTypeT[];

/** Slide types that accept answers (stored in `responses`). Q&A is interactive but uses `qna_questions`. */
export const RESPONSE_TYPES = [
  "multiple_choice",
  "word_cloud",
  "open_ended",
  "scales",
  "ranking",
  "hundred_points",
  "grid_2x2",
  "guess_number",
  "quick_form",
  "quiz_select",
  "quiz_type_answer",
] as const satisfies readonly SlideTypeT[];
export type ResponseSlideType = (typeof RESPONSE_TYPES)[number];

export function isQuizType(t: SlideTypeT): t is (typeof QUIZ_TYPES)[number] {
  return (QUIZ_TYPES as readonly string[]).includes(t);
}
export function isResponseType(t: SlideTypeT): t is ResponseSlideType {
  return (RESPONSE_TYPES as readonly string[]).includes(t);
}
export function isInteractiveType(t: SlideTypeT): boolean {
  return isResponseType(t) || t === "qna";
}

// ---------- Options ----------

export const SlideOption = named(
  "SlideOption",
  z.object({
    id: Id,
    slide_id: Id,
    position: z.number().int(),
    label: z.string(),
    image_url: z.string().nullable(),
    is_correct: z
      .boolean()
      .meta({ description: "Quiz select: correct option. Never sent to participants before the quiz ends." }),
    kind: OptionKind,
    meta: z
      .record(z.string(), z.unknown())
      .meta({
        description: "Per-kind extras. form_field: { field_type, required, choices[] }. quiz_select: { color, shape }.",
      }),
  }),
);
export type SlideOption = z.infer<typeof SlideOption>;

export const FormFieldType = named("FormFieldType", z.enum(["text", "number", "email", "dropdown", "checkbox"]));
export const FormFieldMeta = named(
  "FormFieldMeta",
  z.object({
    field_type: FormFieldType.default("text"),
    required: z.boolean().default(false),
    choices: z.array(z.string()).default([]).meta({ description: "dropdown only" }),
    placeholder: z.string().default(""),
  }),
);
export type FormFieldMeta = z.infer<typeof FormFieldMeta>;

export const QUIZ_COLORS = ["red", "blue", "amber", "green", "purple", "teal"] as const;
export const QUIZ_SHAPES = ["triangle", "diamond", "circle", "square", "star", "hexagon"] as const;
export const QuizOptionMeta = named(
  "QuizOptionMeta",
  z.object({
    color: z.enum(QUIZ_COLORS),
    shape: z.enum(QUIZ_SHAPES),
  }),
);

// ---------- Settings (slides.settings JSON) ----------

/** Settings shared by every interactive slide. */
const interactive = {
  required: z.boolean().default(false).meta({ description: "Self-paced: participant must answer before Next" }),
  show_results_on_phones: z
    .boolean()
    .default(true)
    .meta({ description: "After answering, the phone shows combined results" }),
  hide_results_until_reveal: z
    .boolean()
    .default(false)
    .meta({ description: "Projector hides results until the presenter presses H" }),
  allow_change_answer: z
    .boolean()
    .default(true)
    .meta({
      description:
        "Participant may change the answer until the slide is locked or the session closes. Always false for quiz slides.",
    }),
};

const quizScoring = {
  points_enabled: z.boolean().default(true),
  speed_bonus: z
    .boolean()
    .default(true)
    .meta({ description: "On: 500 to 1000 by speed. Off: flat 1000 for a correct answer." }),
};

export const SETTINGS_SCHEMAS = {
  multiple_choice: z.object({
    ...interactive,
    multi_select: z.boolean().default(false),
    max_selections: z
      .number()
      .int()
      .min(1)
      .max(10)
      .nullable()
      .default(null)
      .meta({ description: "multi_select only; null = no limit" }),
    chart_type: z.enum(["bars", "donut", "pie", "dots"]).default("bars"),
  }),
  word_cloud: z.object({
    ...interactive,
    max_entries: z.number().int().min(1).max(10).default(3).meta({ description: "Entries per participant" }),
    max_words_per_entry: z.number().int().min(1).max(3).default(3),
    profanity_filter: z.boolean().default(true),
  }),
  open_ended: z.object({
    ...interactive,
    char_limit: z.number().int().min(10).max(2000).default(250),
    display: z.enum(["cards", "one_at_a_time", "grid"]).default("cards"),
    moderation: z.boolean().default(false),
    show_names_on_projector: z.boolean().default(false),
  }),
  scales: z.object({
    ...interactive,
    min: z.number().int().min(0).max(10).default(1),
    max: z.number().int().min(1).max(10).default(5),
    min_label: z.string().default("Poor"),
    max_label: z.string().default("Excellent"),
    report_role: z
      .enum(["none", "trainer_rating", "nps"])
      .default("none")
      .meta({
        description:
          "trainer_rating: counts towards the trainer's overall score. nps: 0 to 10 'would you recommend' question.",
      }),
  }),
  ranking: z.object({ ...interactive }),
  qna: z.object({
    ...interactive,
    moderation: z.boolean().default(false),
    allow_upvotes: z.boolean().default(true),
    show_names_on_projector: z.boolean().default(false),
    max_questions_per_participant: z.number().int().min(1).max(20).default(5),
    char_limit: z.number().int().min(10).max(500).default(200),
  }),
  hundred_points: z.object({ ...interactive, total_points: z.literal(100).default(100) }),
  grid_2x2: z.object({
    ...interactive,
    min: z.number().int().default(0),
    max: z.number().int().default(10),
    x_label: z.string().default("Effort"),
    y_label: z.string().default("Impact"),
    x_min_label: z.string().default("Low"),
    x_max_label: z.string().default("High"),
    y_min_label: z.string().default("Low"),
    y_max_label: z.string().default("High"),
  }),
  guess_number: z.object({
    ...interactive,
    min: z.number().default(0),
    max: z.number().default(100),
    step: z.number().positive().default(1),
    correct_value: z.number().nullable().default(null),
  }),
  quick_form: z.object({ ...interactive }),
  quiz_select: z.object({
    ...interactive,
    allow_change_answer: z.literal(false).default(false),
    ...quizScoring,
  }),
  quiz_type_answer: z.object({
    ...interactive,
    allow_change_answer: z.literal(false).default(false),
    ...quizScoring,
    max_length: z.number().int().min(1).max(200).default(60),
  }),
  leaderboard: z.object({
    top_n: z.number().int().min(3).max(20).default(10),
    is_final: z.boolean().default(false),
  }),
  heading: z.object({}),
  paragraph: z.object({}),
  bullets: z.object({ items: z.array(z.string()).default([]) }),
  image: z.object({ caption: z.string().default("") }),
  video: z.object({ video_url: z.string().default("").meta({ description: "YouTube link" }) }),
  big_number: z.object({ number: z.string().default("100%"), label: z.string().default("") }),
  quote: z.object({ author: z.string().default("") }),
  join_instructions: z.object({}),
} as const satisfies Record<SlideTypeT, z.ZodObject>;

export type SlideSettings<T extends SlideTypeT> = z.infer<(typeof SETTINGS_SCHEMAS)[T]>;

for (const [type, schema] of Object.entries(SETTINGS_SCHEMAS)) {
  named(`Settings_${type}`, schema);
}

/** Read a slide's settings with defaults filled in. Never throws: bad values fall back to defaults. */
export function getSettings<T extends SlideTypeT>(type: T, raw: unknown): SlideSettings<T> {
  const schema = SETTINGS_SCHEMAS[type];
  const parsed = schema.safeParse(raw ?? {});
  if (parsed.success) return parsed.data as SlideSettings<T>;
  return schema.parse({}) as SlideSettings<T>;
}

// ---------- Slide ----------

export const Slide = named(
  "Slide",
  z.object({
    id: Id,
    deck_id: Id,
    position: z.number().int(),
    type: SlideType,
    title: z.string(),
    description: z.string().nullable(),
    image_url: z.string().nullable(),
    layout: SlideLayout,
    settings: z
      .record(z.string(), z.unknown())
      .meta({ description: "Shape depends on type, see Settings_<type> schemas" }),
    speaker_notes: z.string().nullable(),
    time_limit_sec: z.number().int().min(5).max(120).nullable().meta({ description: "Quiz slides only (default 20)" }),
    options: z.array(SlideOption),
    created_at: DateTime,
    updated_at: DateTime,
  }),
);
export type Slide = z.infer<typeof Slide>;

export const SlideOptionInput = named(
  "SlideOptionInput",
  z.object({
    id: Id.optional().meta({ description: "Existing option id. Omit to create a new option." }),
    label: z.string().max(300),
    image_url: z.string().nullable().optional(),
    is_correct: z.boolean().optional(),
    kind: OptionKind.optional(),
    meta: z.record(z.string(), z.unknown()).optional(),
  }),
);

export const SlideCreateRequest = named(
  "SlideCreateRequest",
  z.object({
    type: SlideType,
    position: z.number().int().min(0).optional().meta({ description: "Insert position; default = end" }),
    title: z.string().max(300).optional(),
  }),
);

export const SlideUpdateRequest = named(
  "SlideUpdateRequest",
  z.object({
    type: SlideType.optional().meta({
      description: "Changing type keeps title, image and notes; options are kept when the new type uses the same kind",
    }),
    title: z.string().max(300).optional(),
    description: z.string().max(5000).nullable().optional(),
    image_url: z.string().nullable().optional(),
    layout: SlideLayout.optional(),
    settings: z.record(z.string(), z.unknown()).optional().meta({ description: "Merged into existing settings" }),
    speaker_notes: z.string().max(5000).nullable().optional(),
    time_limit_sec: z.number().int().min(5).max(120).nullable().optional(),
    options: z.array(SlideOptionInput).max(20).optional().meta({ description: "Full replacement list, in order" }),
  }),
);
export type SlideUpdateRequest = z.infer<typeof SlideUpdateRequest>;

export const SlideOrderRequest = named("SlideOrderRequest", z.object({ slide_ids: z.array(Id).min(1) }));

// ---------- Decks ----------

export const Deck = named(
  "Deck",
  z.object({
    id: Id,
    title: z.string(),
    description: z.string().nullable(),
    is_template: z.boolean(),
    template_category: z.enum(["feedback", "quiz", "other"]).nullable(),
    default_pace_mode: z.enum(["presenter", "audience"]).nullable(),
    source_deck_id: Id.nullable(),
    theme: DeckTheme,
    slide_count: z.number().int(),
    session_count: z.number().int(),
    created_by: Id.nullable(),
    created_at: DateTime,
    updated_at: DateTime,
  }),
);
export type Deck = z.infer<typeof Deck>;

export const DeckWithSlides = named("DeckWithSlides", Deck.extend({ slides: z.array(Slide) }));
export type DeckWithSlides = z.infer<typeof DeckWithSlides>;

export const DeckInput = named(
  "DeckInput",
  z.object({
    title: z.string().trim().min(1).max(200),
    description: z.string().max(2000).nullable().optional(),
    is_template: z.boolean().default(false),
    template_category: z.enum(["feedback", "quiz", "other"]).nullable().optional(),
    default_pace_mode: z.enum(["presenter", "audience"]).nullable().optional(),
    theme: DeckTheme.optional(),
  }),
);
export const DeckUpdateRequest = named("DeckUpdateRequest", DeckInput.partial());
export const DeckList = named("DeckList", z.object({ items: z.array(Deck) }));

// ---------- Answers (responses.answer JSON) ----------

export const ANSWER_SCHEMAS = {
  multiple_choice: z.object({ option_ids: z.array(Id).min(1) }),
  quiz_select: z.object({ option_ids: z.array(Id).min(1) }),
  word_cloud: z.object({ words: z.array(z.string().trim().min(1).max(60)).min(1).max(10) }),
  open_ended: z.object({ text: z.string().trim().min(1).max(2000) }),
  quiz_type_answer: z.object({ text: z.string().trim().min(1).max(200) }),
  scales: z.object({ ratings: z.record(Id, z.number().int()) }),
  ranking: z.object({ order: z.array(Id).min(1) }),
  hundred_points: z.object({ points: z.record(Id, z.number().int().min(0).max(100)) }),
  grid_2x2: z.object({ positions: z.record(Id, z.object({ x: z.number(), y: z.number() })) }),
  guess_number: z.object({ value: z.number() }),
  quick_form: z.object({ fields: z.record(Id, z.union([z.string().max(500), z.number(), z.boolean()])) }),
} as const satisfies Record<ResponseSlideType, z.ZodObject>;

for (const [type, schema] of Object.entries(ANSWER_SCHEMAS)) {
  named(`Answer_${type}`, schema);
}

export type Answer<T extends ResponseSlideType> = z.infer<(typeof ANSWER_SCHEMAS)[T]>;
export type AnyAnswer = { [K in ResponseSlideType]: Answer<K> }[ResponseSlideType];

export const AnswerSchema = named(
  "Answer",
  z.union([
    ANSWER_SCHEMAS.multiple_choice,
    ANSWER_SCHEMAS.word_cloud,
    ANSWER_SCHEMAS.open_ended,
    ANSWER_SCHEMAS.scales,
    ANSWER_SCHEMAS.ranking,
    ANSWER_SCHEMAS.hundred_points,
    ANSWER_SCHEMAS.grid_2x2,
    ANSWER_SCHEMAS.guess_number,
    ANSWER_SCHEMAS.quick_form,
  ]),
  "Shape depends on the slide type, see Answer_<type> schemas",
);

// ---------- Participant-facing slide (no correct answers, no speaker notes) ----------

export const ParticipantSlideOption = named(
  "ParticipantSlideOption",
  z.object({
    id: Id,
    position: z.number().int(),
    label: z.string(),
    image_url: z.string().nullable(),
    kind: OptionKind,
    meta: z
      .record(z.string(), z.unknown())
      .meta({ description: "Only phone-safe meta (colour, shape, form field config). Never contains correctness." }),
  }),
);

export const ParticipantSlide = named(
  "ParticipantSlide",
  z.object({
    id: Id,
    position: z.number().int(),
    type: SlideType,
    title: z.string(),
    description: z.string().nullable(),
    image_url: z.string().nullable(),
    layout: SlideLayout,
    settings: z
      .record(z.string(), z.unknown())
      .meta({ description: "Phone-safe settings only (correct_value of guess_number is removed)" }),
    time_limit_sec: z.number().int().nullable(),
    options: z.array(ParticipantSlideOption).meta({ description: "accepted_answer options are never included" }),
  }),
);
export type ParticipantSlide = z.infer<typeof ParticipantSlide>;
