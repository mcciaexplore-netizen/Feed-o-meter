import { z } from "zod";

/**
 * Shared primitives and enums.
 *
 * Every schema that appears in the API contract is registered with `named()`, which gives it
 * a stable id. The doc generator (scripts/generate-docs.ts) turns these ids into
 * `#/components/schemas/<Id>` entries in docs/openapi.yaml, so the docs always match the code.
 *
 * NOTE: files in src/lib/schemas use relative imports only, so the doc generator can load them
 * outside Next.js.
 */
export function named<T extends z.ZodType>(id: string, schema: T, description?: string): T {
  return schema.meta({ id, ...(description ? { description } : {}) });
}

export const Id = z.uuid().meta({ description: "UUID" });
export const DateTime = z.iso
  .datetime({ offset: true })
  .meta({ description: "ISO 8601 timestamp, UTC (e.g. 2026-12-12T09:30:00.000Z)" });
export const DateOnly = z.iso.date().meta({ description: "Calendar date YYYY-MM-DD (Asia/Kolkata)" });

/** Mobile number in its clean form: exactly 10 digits, first digit 6 to 9. See BACKEND-RULES.md. */
export const CleanMobile = z
  .string()
  .regex(/^[6-9]\d{9}$/, "Mobile must be a 10 digit Indian mobile number")
  .meta({ description: "Clean 10-digit Indian mobile number (no +91, no leading 0, no spaces)" });

// ---------- Value lists (same values as the CHECK constraints in db/schema.sql) ----------

export const AdminRole = named("AdminRole", z.enum(["super_admin", "admin", "presenter"]));
export type AdminRole = z.infer<typeof AdminRole>;

export const ProgramStatus = named(
  "ProgramStatus",
  z.enum(["draft", "scheduled", "ongoing", "completed", "cancelled"]),
);
export type ProgramStatus = z.infer<typeof ProgramStatus>;

export const DeliveryMode = named("DeliveryMode", z.enum(["in_person", "online"]));
export type DeliveryMode = z.infer<typeof DeliveryMode>;

export const TrainerRole = named("TrainerRole", z.enum(["lead", "co_trainer"]));
export type TrainerRole = z.infer<typeof TrainerRole>;

export const ParticipantSource = named("ParticipantSource", z.enum(["registration", "walk_in"]));
export type ParticipantSource = z.infer<typeof ParticipantSource>;

export const LinkStatus = named(
  "LinkStatus",
  z.enum(["not_sent", "sent", "opened", "expired", "revoked"]),
  "Derived (not stored): revoked > expired > opened (first_opened_at set) > sent (link_sent_at set) > not_sent",
);
export type LinkStatus = z.infer<typeof LinkStatus>;

export const ReviewReason = named(
  "ReviewReason",
  z.enum(["shared_mobile_unclear"]),
  "Why an enrolment needs an admin's review. shared_mobile_unclear = joined with a mobile number that matches more than one registered participant, and the typed name did not settle it.",
);
export type ReviewReason = z.infer<typeof ReviewReason>;

export const PaceMode = named(
  "PaceMode",
  z.enum(["presenter", "audience"]),
  "presenter = phones follow the presenter's current slide (live, quizzes). audience = self-paced (feedback).",
);
export type PaceMode = z.infer<typeof PaceMode>;

export const SessionStatus = named("SessionStatus", z.enum(["draft", "live", "closed"]));
export type SessionStatus = z.infer<typeof SessionStatus>;

export const JoinSource = named("JoinSource", z.enum(["whatsapp_link", "join_code"]));
export type JoinSource = z.infer<typeof JoinSource>;

export const QnaStatus = named("QnaStatus", z.enum(["pending", "visible", "answered", "hidden"]));
export type QnaStatus = z.infer<typeof QnaStatus>;

export const ModerationStatus = named(
  "ModerationStatus",
  z.enum(["pending", "approved", "rejected"]),
  "Only used for open ended answers when moderation is on.",
);
export type ModerationStatus = z.infer<typeof ModerationStatus>;

export const ActorType = named("ActorType", z.enum(["admin", "participant", "portal", "system"]));
export type ActorType = z.infer<typeof ActorType>;

export const ThemeName = named("ThemeName", z.enum(["light", "navy"]));
export type ThemeName = z.infer<typeof ThemeName>;

export const SLIDE_TYPES = [
  // feedback and poll
  "multiple_choice",
  "word_cloud",
  "open_ended",
  "scales",
  "ranking",
  "qna",
  "hundred_points",
  "grid_2x2",
  "guess_number",
  "quick_form",
  // quiz
  "quiz_select",
  "quiz_type_answer",
  "leaderboard",
  // content
  "heading",
  "paragraph",
  "bullets",
  "image",
  "video",
  "big_number",
  "quote",
  "join_instructions",
] as const;

export const SlideType = named("SlideType", z.enum(SLIDE_TYPES));
export type SlideType = z.infer<typeof SlideType>;

export const SlideLayout = named("SlideLayout", z.enum(["default", "image_left", "image_right", "image_background"]));
export type SlideLayout = z.infer<typeof SlideLayout>;

export const OptionKind = named(
  "OptionKind",
  z.enum(["option", "statement", "form_field", "accepted_answer"]),
  "option = answer choice / ranking item / grid item / bullet; statement = scales row; form_field = quick form field; accepted_answer = quiz type answer",
);
export type OptionKind = z.infer<typeof OptionKind>;

export const ControlAction = named(
  "ControlAction",
  z.enum(["goto_slide", "show_results", "hide_results", "lock", "unlock", "start_quiz", "end_quiz", "reset_slide"]),
);
export type ControlAction = z.infer<typeof ControlAction>;

// ---------- Pagination ----------

export const PageQuery = z.object({
  page: z.coerce.number().int().min(1).default(1).optional(),
  page_size: z.coerce.number().int().min(1).max(200).default(50).optional(),
});

export function paged<T extends z.ZodType>(id: string, item: T) {
  return named(
    id,
    z.object({
      items: z.array(item),
      total: z.number().int(),
      page: z.number().int(),
      page_size: z.number().int(),
    }),
  );
}

export const Ok = named("Ok", z.object({ ok: z.literal(true) }));
