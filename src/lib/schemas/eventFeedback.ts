/**
 * Feedback for an MCCIA event, sent by email link (the Development Team integration).
 * The Development Team generates the link `/{event_id}/{participant_id}?token=…` and stores the answers.
 * This app owns the questions: the form below is a numbered snapshot of a template, published for one event.
 */
import { z } from "zod";
import { DateTime, Id, named } from "./common";
import { ParticipantSlide } from "./slides";

export const EventFeedbackScreen = named(
  "EventFeedbackScreen",
  z.object({
    screen_id: Id.meta({
      description: "The slide this screen comes from. It does not change when the form is published again.",
    }),
    required: z.boolean(),
    slide: ParticipantSlide,
    question_id: z.number().int().positive().nullable().meta({
      description: "The id sent to the Development Team API. Null on rating slides: they have one id per statement.",
    }),
    statement_question_ids: z
      .record(Id, z.number().int().positive())
      .nullable()
      .meta({ description: "Rating slides only: statement option id → the question_id of that statement." }),
  }),
);
export type EventFeedbackScreen = z.infer<typeof EventFeedbackScreen>;

export const EventFeedbackForm = named(
  "EventFeedbackForm",
  z.object({
    event_id: z.number().int().positive().meta({ description: "MCCIA event id (the program's external id)." }),
    title: z.string(),
    event_title: z.string(),
    source_deck_id: Id.meta({ description: "The template this form was made from." }),
    published_at: DateTime,
    question_count: z.number().int().meta({ description: "How many question_ids the form uses." }),
    screens: z.array(EventFeedbackScreen),
  }),
  "Questions are public (no answers or names in here). The participant is checked by the Development Team API, not by this endpoint.",
);
export type EventFeedbackForm = z.infer<typeof EventFeedbackForm>;

export const EventFeedbackSetup = named(
  "EventFeedbackSetup",
  z.object({
    program_id: Id,
    event_id: z
      .number()
      .int()
      .positive()
      .nullable()
      .meta({ description: "Null while the program has no numeric event id." }),
    form: EventFeedbackForm.nullable(),
  }),
);
export type EventFeedbackSetup = z.infer<typeof EventFeedbackSetup>;

export const EventFeedbackPublishRequest = named(
  "EventFeedbackPublishRequest",
  z.object({
    template_deck_id: Id.meta({ description: "A feedback template. Its questions are copied into the form." }),
  }),
);

// ---------- the live counter for the main screen ----------

export const EventScreenQuestion = named(
  "EventScreenQuestion",
  z.object({
    question_id: z.number().int().positive(),
    label: z.string().meta({ description: "The question as the participant sees it" }),
    count: z.number().int().meta({ description: "How many feedbacks included an answer to this question" }),
  }),
);

export const EventScreen = named(
  "EventScreen",
  z.object({
    event_id: z.number().int().positive(),
    event_title: z
      .string()
      .meta({ description: "The program's title, or the event id when no program has this event id" }),
    total: z.number().int().meta({ description: "Feedbacks submitted and accepted by the Development Team API" }),
    questions: z.array(EventScreenQuestion).meta({ description: "In question order. Empty until the form is known." }),
    last_submission_at: DateTime.nullable(),
    updated_at: DateTime,
  }),
  "What the main screen at an event shows, counted from the feedbacks this app sent to the Development Team API.",
);
export type EventScreen = z.infer<typeof EventScreen>;
