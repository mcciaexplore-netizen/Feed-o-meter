import { z } from "zod";
import { DateTime, Id, ModerationStatus, QnaStatus, named } from "./common";

/**
 * Combined results per slide type. These are what the projector and phones see, so they never
 * contain participant names, except:
 *  - leaderboard entries (first name + last name initial)
 *  - open ended / Q&A `author_name`, only when the slide setting show_names_on_projector is on
 */

const base = {
  slide_id: Id,
  total_responses: z.number().int(),
};

export const ChoiceResults = named(
  "ChoiceResults",
  z.object({
    ...base,
    type: z.enum(["multiple_choice", "quiz_select"]),
    options: z.array(
      z.object({
        option_id: Id,
        label: z.string(),
        count: z.number().int(),
        percent: z.number().meta({ description: "0 to 100, share of responders who picked this option" }),
        is_correct: z
          .boolean()
          .nullable()
          .meta({ description: "quiz_select only, and only after the quiz has ended; otherwise null" }),
      }),
    ),
  }),
);

export const WordCloudResults = named(
  "WordCloudResults",
  z.object({
    ...base,
    type: z.literal("word_cloud"),
    words: z
      .array(z.object({ text: z.string(), count: z.number().int() }))
      .meta({
        description:
          "Grouped ignoring case and extra spaces, sorted by count desc. Display text = most common spelling.",
      }),
  }),
);

export const OpenEndedResults = named(
  "OpenEndedResults",
  z.object({
    ...base,
    type: z.literal("open_ended"),
    entries: z.array(
      z.object({
        response_id: Id,
        text: z.string(),
        submitted_at: DateTime,
        moderation_status: ModerationStatus.nullable(),
        author_name: z.string().nullable(),
      }),
    ),
  }),
);

export const ScalesResults = named(
  "ScalesResults",
  z.object({
    ...base,
    type: z.literal("scales"),
    min: z.number().int(),
    max: z.number().int(),
    statements: z.array(
      z.object({
        option_id: Id,
        label: z.string(),
        count: z.number().int(),
        average: z.number().nullable(),
        distribution: z
          .array(z.number().int())
          .meta({ description: "Counts per value from min to max (index 0 = min)" }),
      }),
    ),
  }),
);

export const RankingResults = named(
  "RankingResults",
  z.object({
    ...base,
    type: z.literal("ranking"),
    options: z.array(
      z.object({
        option_id: Id,
        label: z.string(),
        average_position: z.number().nullable().meta({ description: "1 = top. Sorted ascending." }),
        first_place_count: z.number().int(),
      }),
    ),
  }),
);

export const QnaResults = named(
  "QnaResults",
  z.object({
    ...base,
    type: z.literal("qna"),
    questions: z.array(
      z.object({
        id: Id,
        text: z.string(),
        status: QnaStatus,
        upvote_count: z.number().int(),
        created_at: DateTime,
        author_name: z.string().nullable(),
        upvoted_by_me: z.boolean().nullable().meta({ description: "Participant responses only" }),
        is_mine: z.boolean().nullable().meta({ description: "Participant responses only" }),
      }),
    ),
  }),
);

export const HundredPointsResults = named(
  "HundredPointsResults",
  z.object({
    ...base,
    type: z.literal("hundred_points"),
    options: z.array(
      z.object({ option_id: Id, label: z.string(), total_points: z.number(), average_points: z.number() }),
    ),
  }),
);

export const GridResults = named(
  "GridResults",
  z.object({
    ...base,
    type: z.literal("grid_2x2"),
    min: z.number(),
    max: z.number(),
    items: z.array(
      z.object({
        option_id: Id,
        label: z.string(),
        count: z.number().int(),
        average_x: z.number().nullable(),
        average_y: z.number().nullable(),
      }),
    ),
  }),
);

export const GuessNumberResults = named(
  "GuessNumberResults",
  z.object({
    ...base,
    type: z.literal("guess_number"),
    min: z.number(),
    max: z.number(),
    values: z.array(z.object({ value: z.number(), count: z.number().int() })),
    average: z.number().nullable(),
    median: z.number().nullable(),
    correct_value: z.number().nullable().meta({ description: "Only once results are visible" }),
  }),
);

export const QuickFormResults = named(
  "QuickFormResults",
  z.object({
    ...base,
    type: z.literal("quick_form"),
    fields: z
      .array(z.object({ option_id: Id, label: z.string(), answered_count: z.number().int() }))
      .meta({ description: "Counts only. Form values are personal and only appear in admin reports." }),
  }),
);

export const TypeAnswerResults = named(
  "TypeAnswerResults",
  z.object({
    ...base,
    type: z.literal("quiz_type_answer"),
    correct_count: z.number().int(),
    incorrect_count: z.number().int(),
    accepted_answers: z.array(z.string()).nullable().meta({ description: "Only after the quiz has ended" }),
    top_answers: z
      .array(z.object({ text: z.string(), count: z.number().int(), is_correct: z.boolean() }))
      .nullable()
      .meta({ description: "Only after the quiz has ended" }),
  }),
);

export const LeaderboardEntry = named(
  "LeaderboardEntry",
  z.object({
    rank: z.number().int().meta({ description: "Competition ranking: equal points share a rank (1, 2, 2, 4)" }),
    participant_id: Id.nullable().meta({ description: "Admin endpoints only; null on projector/participant views" }),
    display_name: z.string().meta({ description: "First name + last name initial, e.g. 'Rahul S.'" }),
    points: z.number().int(),
    correct_count: z.number().int(),
  }),
);
export type LeaderboardEntry = z.infer<typeof LeaderboardEntry>;

export const Leaderboard = named(
  "Leaderboard",
  z.object({
    session_id: Id,
    entries: z.array(LeaderboardEntry),
    total_players: z.number().int(),
    quiz_slides_counted: z
      .number()
      .int()
      .meta({ description: "Quiz slides whose timer has ended (or been started) so far" }),
  }),
);
export type Leaderboard = z.infer<typeof Leaderboard>;

export const LeaderboardResults = named(
  "LeaderboardResults",
  z.object({
    ...base,
    type: z.literal("leaderboard"),
    leaderboard: Leaderboard,
  }),
);

export const SlideResults = named(
  "SlideResults",
  z.discriminatedUnion("type", [
    ChoiceResults,
    WordCloudResults,
    OpenEndedResults,
    ScalesResults,
    RankingResults,
    QnaResults,
    HundredPointsResults,
    GridResults,
    GuessNumberResults,
    QuickFormResults,
    TypeAnswerResults,
    LeaderboardResults,
  ]),
);
export type SlideResults = z.infer<typeof SlideResults>;
