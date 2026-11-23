import { z } from "zod";
import {
  ControlAction,
  DateTime,
  Id,
  JoinSource,
  ModerationStatus,
  PaceMode,
  QnaStatus,
  SessionStatus,
  named,
} from "./common";
import { Session } from "./entities";
import { SlideResults } from "./results";
import { AnswerSchema, ParticipantSlide, Slide } from "./slides";

export const SlideState = named(
  "SlideState",
  z.object({
    slide_id: Id,
    results_visible: z.boolean(),
    voting_locked: z.boolean(),
    quiz_started_at: DateTime.nullable(),
    quiz_ends_at: DateTime.nullable(),
    quiz_status: z
      .enum(["not_started", "running", "ended"])
      .nullable()
      .meta({ description: "Quiz slides only. ended = server_now >= quiz_ends_at" }),
  }),
);
export type SlideState = z.infer<typeof SlideState>;

// ---------- Presenter ----------

export const LiveState = named(
  "LiveState",
  z.object({
    server_now: DateTime.meta({
      description: "Server clock. Clients compute offset = server_now - local receive time.",
    }),
    version: z
      .number()
      .int()
      .meta({ description: "Increases on every change in the session. Same version = nothing changed." }),
    session: Session,
    current_slide: Slide.nullable(),
    current_slide_index: z.number().int().nullable(),
    next_slide: Slide.nullable(),
    slide_state: SlideState.nullable(),
    expected_count: z
      .number()
      .int()
      .meta({ description: "Participants enrolled in the program (registered + walk-ins)" }),
    joined_count: z.number().int().meta({ description: "Participants who opened this session" }),
    online_count: z.number().int().meta({ description: "Participants seen in the last 30 seconds" }),
    response_count: z.number().int().meta({ description: "Responses on the current slide" }),
    results: SlideResults.nullable().meta({
      description:
        "Combined results of the current slide. Null for content slides. Always sent to the presenter, even when hidden on the projector.",
    }),
  }),
);
export type LiveState = z.infer<typeof LiveState>;

export const ControlRequest = named(
  "ControlRequest",
  z.object({
    action: ControlAction,
    slide_id: Id.optional().meta({
      description: "Required for goto_slide. Other actions default to the current slide.",
    }),
  }),
);
export type ControlRequest = z.infer<typeof ControlRequest>;

export const Responders = named(
  "Responders",
  z.object({
    slide_id: Id,
    responded: z.array(z.object({ participant_id: Id, full_name: z.string(), submitted_at: DateTime })),
    not_responded: z.array(
      z.object({
        participant_id: Id,
        full_name: z.string(),
        joined: z.boolean().meta({ description: "Has opened this session" }),
      }),
    ),
  }),
);
export type Responders = z.infer<typeof Responders>;

// ---------- Participant ----------

export const MyResponse = named(
  "MyResponse",
  z.object({
    slide_id: Id,
    answer: AnswerSchema,
    submitted_at: DateTime,
    updated_at: DateTime,
    moderation_status: ModerationStatus.nullable(),
  }),
);
export type MyResponse = z.infer<typeof MyResponse>;

export const QuizOutcome = named(
  "QuizOutcome",
  z.object({
    slide_id: Id,
    answered: z.boolean(),
    is_correct: z.boolean(),
    points_awarded: z.number().int(),
    correct_option_ids: z.array(Id).meta({ description: "quiz_select" }),
    accepted_answers: z.array(z.string()).meta({ description: "quiz_type_answer" }),
    total_points: z.number().int(),
    rank: z.number().int().nullable(),
    total_players: z.number().int(),
  }),
  "Only sent after the quiz timer has ended.",
);
export type QuizOutcome = z.infer<typeof QuizOutcome>;

export const ParticipantState = named(
  "ParticipantState",
  z.object({
    server_now: DateTime,
    version: z.number().int(),
    session: z.object({
      id: Id,
      title: z.string(),
      pace_mode: PaceMode,
      status: SessionStatus,
      opens_at: DateTime.nullable(),
      closes_at: DateTime.nullable(),
      is_open: z.boolean(),
    }),
    participant: z.object({ id: Id, first_name: z.string(), display_name: z.string() }),
    join_source: JoinSource,
    // presenter-paced
    current_slide: ParticipantSlide.nullable().meta({ description: "presenter pace only" }),
    slide_state: SlideState.nullable().meta({ description: "presenter pace only" }),
    // audience-paced
    slides: z
      .array(ParticipantSlide)
      .nullable()
      .meta({ description: "audience pace only: every slide except join_instructions, in order" }),
    last_slide_id: Id.nullable().meta({ description: "audience pace: where to resume" }),
    completed_at: DateTime.nullable(),
    // both
    my_responses: z.array(MyResponse),
    results: SlideResults.nullable().meta({
      description: "Combined results for current_slide, when the slide allows results on phones and they are visible",
    }),
    quiz_outcome: QuizOutcome.nullable(),
    my_score: z
      .object({ points: z.number().int(), rank: z.number().int().nullable(), total_players: z.number().int() })
      .nullable()
      .meta({ description: "Sessions with quiz slides only" }),
  }),
);
export type ParticipantState = z.infer<typeof ParticipantState>;

export const ResponseSubmitRequest = named(
  "ResponseSubmitRequest",
  z.object({
    slide_id: Id,
    answer: AnswerSchema,
    client_submission_id: z
      .string()
      .min(8)
      .max(64)
      .meta({
        description:
          "Random id made by the phone. Retries of the same submission reuse it, so a retry never counts twice.",
      }),
  }),
);
export type ResponseSubmitRequest = z.infer<typeof ResponseSubmitRequest>;

export const ResponseReceipt = named(
  "ResponseReceipt",
  z.object({
    response: MyResponse,
    accepted: z.literal(true),
    replayed: z.boolean().meta({ description: "true when this client_submission_id was already stored (retry)" }),
  }),
  "Quiz correctness is NOT included here; it arrives in ParticipantState.quiz_outcome after the timer ends.",
);

export const ProgressRequest = named("ProgressRequest", z.object({ last_slide_id: Id }));
export const CompleteRequest = named("CompleteRequest", z.object({}));

export const MyScore = named(
  "MyScore",
  z.object({
    session_id: Id,
    points: z.number().int(),
    rank: z.number().int().nullable(),
    total_players: z.number().int(),
    correct_count: z.number().int(),
    question_count: z.number().int(),
  }),
);
export type MyScore = z.infer<typeof MyScore>;

export const QnaCreateRequest = named(
  "QnaCreateRequest",
  z.object({ slide_id: Id, text: z.string().trim().min(2).max(500) }),
);
export const QnaQuestion = named(
  "QnaQuestion",
  z.object({
    id: Id,
    session_id: Id,
    slide_id: Id,
    text: z.string(),
    status: QnaStatus,
    upvote_count: z.number().int(),
    created_at: DateTime,
  }),
);
export const QnaModerationRequest = named("QnaModerationRequest", z.object({ status: QnaStatus }));
export const ResponseModerationRequest = named(
  "ResponseModerationRequest",
  z.object({ moderation_status: ModerationStatus }),
);
export const UpvoteResponse = named(
  "UpvoteResponse",
  z.object({ question_id: Id, upvote_count: z.number().int(), upvoted_by_me: z.boolean() }),
);
