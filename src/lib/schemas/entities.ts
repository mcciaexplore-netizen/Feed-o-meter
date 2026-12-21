import { z } from "zod";
import {
  AdminRole,
  CleanMobile,
  ReviewReason,
  DateOnly,
  DateTime,
  DeliveryMode,
  Id,
  JoinSource,
  LinkStatus,
  PaceMode,
  ParticipantSource,
  ProgramStatus,
  SessionStatus,
  ThemeName,
  TrainerRole,
  named,
  paged,
} from "./common";

// ---------- Admin users and auth ----------

export const AdminUser = named(
  "AdminUser",
  z.object({
    id: Id,
    name: z.string(),
    email: z.email(),
    role: AdminRole,
    is_active: z.boolean(),
    created_at: DateTime,
  }),
);
export type AdminUser = z.infer<typeof AdminUser>;

export const LoginRequest = named("LoginRequest", z.object({ email: z.email(), password: z.string().min(1) }));
export const LoginResponse = named(
  "LoginResponse",
  z.object({
    token: z.string().meta({ description: "Bearer token for the Authorization header" }),
    expires_at: DateTime,
    user: AdminUser,
  }),
);
export type LoginResponse = z.infer<typeof LoginResponse>;

export const AdminUserInput = named(
  "AdminUserInput",
  z.object({
    name: z.string().min(1).max(120),
    email: z.email(),
    role: AdminRole,
    is_active: z.boolean().default(true),
    password: z.string().min(8).optional().meta({ description: "Only when creating or resetting" }),
  }),
);
export const AdminUserList = named("AdminUserList", z.object({ items: z.array(AdminUser) }));

// ---------- Companies ----------

export const Company = named(
  "Company",
  z.object({
    id: Id,
    name: z.string(),
    industry: z.string().nullable(),
    city: z.string().nullable(),
    contact_name: z.string().nullable(),
    contact_email: z.email().nullable(),
    contact_phone: z.string().nullable(),
    logo_url: z.string().nullable(),
    created_at: DateTime,
    program_count: z.number().int().meta({ description: "Computed: programs for this company" }),
  }),
);
export type Company = z.infer<typeof Company>;

export const CompanyInput = named(
  "CompanyInput",
  z.object({
    name: z.string().trim().min(1).max(200),
    industry: z.string().trim().max(120).nullable().optional(),
    city: z.string().trim().max(120).nullable().optional(),
    contact_name: z.string().trim().max(120).nullable().optional(),
    contact_email: z.email().nullable().optional(),
    contact_phone: z.string().trim().max(20).nullable().optional(),
    logo_url: z.string().nullable().optional(),
  }),
);
export type CompanyInput = z.infer<typeof CompanyInput>;
export const CompanyList = paged("CompanyList", Company);

// ---------- Trainers ----------

export const Trainer = named(
  "Trainer",
  z.object({
    id: Id,
    name: z.string(),
    email: z.email().nullable(),
    phone: z.string().nullable(),
    organisation: z.string().nullable(),
    expertise: z.array(z.string()),
    created_at: DateTime,
    program_count: z.number().int(),
    average_rating: z.number().nullable().meta({
      description:
        "Computed: average of all trainer-rating scales answers across the trainer's programs (1 to 5). Null if no feedback yet.",
    }),
  }),
);
export type Trainer = z.infer<typeof Trainer>;

export const TrainerInput = named(
  "TrainerInput",
  z.object({
    name: z.string().trim().min(1).max(120),
    email: z.email().nullable().optional(),
    phone: z.string().trim().max(20).nullable().optional(),
    organisation: z.string().trim().max(200).nullable().optional(),
    expertise: z.array(z.string().trim().min(1).max(60)).max(20).default([]),
  }),
);
export type TrainerInput = z.infer<typeof TrainerInput>;
export const TrainerList = paged("TrainerList", Trainer);

// ---------- Programs ----------

export const ProgramTrainer = named(
  "ProgramTrainer",
  z.object({ trainer_id: Id, name: z.string(), role: TrainerRole }),
);

export const Program = named(
  "Program",
  z.object({
    id: Id,
    external_program_id: z.string().nullable(),
    title: z.string(),
    company_id: Id.nullable().meta({
      description:
        "Not used for programs that come from the MCCIA events system (always null for them). Kept so older programs keep their company.",
    }),
    company: z.object({ id: Id, name: z.string(), logo_url: z.string().nullable() }).nullable(),
    start_date: DateOnly,
    end_date: DateOnly,
    venue: z.string().nullable(),
    delivery_mode: DeliveryMode,
    status: ProgramStatus,
    show_client_logo: z
      .boolean()
      .meta({ description: "Show the client company logo next to the MCCIA logo on slides and reports" }),
    trainers: z.array(ProgramTrainer),
    participant_count: z.number().int(),
    session_count: z.number().int(),
    feedback_form: z
      .object({
        title: z.string(),
        question_count: z.number().int(),
        source_deck_id: Id.meta({ description: "The template the emailed feedback form was made from" }),
      })
      .nullable()
      .meta({
        description:
          "The emailed feedback form published for this program's event (the template and how many questions). Null until one is published.",
      }),
    created_by: Id.nullable(),
    created_at: DateTime,
  }),
);
export type Program = z.infer<typeof Program>;

export const ProgramInput = named(
  "ProgramInput",
  z
    .object({
      external_program_id: z.string().trim().max(100).nullable().optional(),
      title: z.string().trim().min(1).max(200),
      company_id: Id.nullable().optional(),
      start_date: DateOnly,
      end_date: DateOnly,
      venue: z.string().trim().max(200).nullable().optional(),
      delivery_mode: DeliveryMode.default("in_person"),
      status: ProgramStatus.default("scheduled"),
      show_client_logo: z.boolean().default(false),
      trainers: z.array(z.object({ trainer_id: Id, role: TrainerRole })).default([]),
    })
    .refine((p) => p.end_date >= p.start_date, {
      message: "End date must be on or after the start date",
      path: ["end_date"],
    }),
);
export type ProgramInput = z.infer<typeof ProgramInput>;

export const ProgramListQuery = z.object({
  company_id: Id.optional(),
  trainer_id: Id.optional(),
  status: ProgramStatus.optional(),
  from: DateOnly.optional().meta({ description: "Programs starting on or after this date" }),
  to: DateOnly.optional().meta({ description: "Programs starting on or before this date" }),
  q: z.string().optional().meta({ description: "Search in title" }),
  page: z.coerce.number().int().min(1).optional(),
  page_size: z.coerce.number().int().min(1).max(200).optional(),
});
export const ProgramList = paged("ProgramList", Program);

// ---------- Participants ----------

export const Participant = named(
  "Participant",
  z.object({
    id: Id,
    external_participant_id: z.string().nullable().meta({
      description:
        "The registration portal's id for this person, if it has one (to be confirmed with the portal team). Used by the sync to recognise the same person again. Null for walk-ins and people added by hand.",
    }),
    full_name: z.string(),
    mobile: CleanMobile,
    email: z.email().nullable(),
    company_id: Id.nullable(),
    employee_code: z.string().nullable(),
    department: z.string().nullable(),
    designation: z.string().nullable(),
    source: ParticipantSource,
    created_at: DateTime,
  }),
);
export type Participant = z.infer<typeof Participant>;

export const ProgramParticipant = named(
  "ProgramParticipant",
  z.object({
    id: Id.meta({ description: "program_participants.id (the enrolment)" }),
    program_id: Id,
    participant: Participant,
    external_registration_id: z.string().nullable().meta({
      description:
        "The portal's registration_id. One registration can include several participants, so it is a group label: it is NOT unique and is never used to recognise a person. Shown in reports.",
    }),
    enrolment_source: ParticipantSource,
    link_url: z.string().meta({ description: "Personalised link: {APP_BASE_URL}/p/{access_token}" }),
    link_status: LinkStatus,
    token_expires_at: DateTime.nullable(),
    token_revoked_at: DateTime.nullable(),
    link_sent_at: DateTime.nullable(),
    first_opened_at: DateTime.nullable(),
    wrong_person_reported_at: DateTime.nullable(),
    join_code_used_at: DateTime.nullable().meta({
      description: "Last time this person got in through a join code instead of their link",
    }),
    needs_review: z.boolean().meta({ description: "Walk-in flagged for an admin to check (see review_reason)" }),
    review_reason: ReviewReason.nullable(),
    linked_into_participant_id: Id.nullable().meta({
      description:
        "Set when an admin linked this walk-in to a registered participant: that person's participants.id. Answers were moved there and this enrolment's links stopped working.",
    }),
    linked_at: DateTime.nullable(),
    created_at: DateTime,
  }),
);
export type ProgramParticipant = z.infer<typeof ProgramParticipant>;
export const ProgramParticipantList = named(
  "ProgramParticipantList",
  z.object({ items: z.array(ProgramParticipant), total: z.number().int() }),
);

export const ParticipantSyncItem = named(
  "ParticipantSyncItem",
  z.object({
    registration_id: z.string().max(100).nullable().optional().meta({
      description:
        "The portal's registration_id: a group label, shared by everyone in one registration. Not unique, never used to match a person. Stored in program_participants.external_registration_id. Leave out for people added by hand.",
    }),
    external_participant_id: z.string().max(100).nullable().optional().meta({
      description:
        "The portal's id for this one person, if it has one (to be confirmed with the portal team). The sync uses it to recognise the same person on the next push. Stored in participants.external_participant_id.",
    }),
    full_name: z.string().trim().min(1).max(160),
    mobile: z
      .string()
      .min(1)
      .max(30)
      .meta({ description: "Any format; cleaned by the backend (see BACKEND-RULES.md)" }),
    email: z.email().nullable().optional(),
    employee_code: z.string().max(60).nullable().optional(),
    department: z.string().max(120).nullable().optional(),
    designation: z.string().max(120).nullable().optional(),
  }),
);
export const ParticipantSyncRequest = named(
  "ParticipantSyncRequest",
  z.object({
    participants: z.array(ParticipantSyncItem).min(1).max(2000),
    remove_missing: z
      .boolean()
      .default(false)
      .meta({ description: "Revoke links of enrolled participants that are not in this list" }),
  }),
);
export const ParticipantSyncResponse = named(
  "ParticipantSyncResponse",
  z.object({
    created: z.number().int(),
    updated: z.number().int(),
    unchanged: z.number().int(),
    removed: z.number().int(),
    errors: z.array(
      z.object({
        index: z.number().int(),
        registration_id: z.string().nullable(),
        code: z.string(),
        message: z.string(),
      }),
    ),
  }),
);

export const ParticipantLink = named(
  "ParticipantLink",
  z.object({
    program_participant_id: Id,
    registration_id: z.string().nullable(),
    full_name: z.string(),
    mobile: CleanMobile,
    link_url: z.string(),
    token_expires_at: DateTime.nullable(),
    link_status: LinkStatus,
  }),
);
export const ParticipantLinkList = named(
  "ParticipantLinkList",
  z.object({ program_id: Id, items: z.array(ParticipantLink) }),
);
export const MarkLinksSentRequest = named(
  "MarkLinksSentRequest",
  z.object({ program_participant_ids: z.array(Id).min(1), sent_at: DateTime.optional() }),
);
export const RegenerateTokenResponse = named("RegenerateTokenResponse", z.object({ link: ParticipantLink }));

export const LinkWalkinRequest = named(
  "LinkWalkinRequest",
  z.object({
    registered_participant_id: Id.meta({
      description: "participants.id of the registered person (enrolled in the same program) this walk-in really is",
    }),
  }),
);
export const LinkWalkinResponse = named(
  "LinkWalkinResponse",
  z.object({
    moved_responses: z.number().int().meta({ description: "Answers moved to the registered person" }),
    dropped_duplicate_responses: z.number().int().meta({
      description:
        "Walk-in answers NOT moved because the registered person had already answered the same slide (their own answer is kept). Kept in audit_log.details.",
    }),
    moved_qna_questions: z.number().int(),
    moved_upvotes: z.number().int(),
    merged_sessions: z
      .number()
      .int()
      .meta({ description: "Session participations merged into the registered person's" }),
    participant: ProgramParticipant.meta({ description: "The registered person's enrolment after the link" }),
  }),
);

// ---------- Sessions ----------

export const Session = named(
  "Session",
  z.object({
    id: Id,
    program_id: Id,
    deck_id: Id.meta({ description: "The session's own copy of the deck" }),
    source_template_id: Id.nullable(),
    title: z.string(),
    join_code: z.string().regex(/^\d{6}$/),
    pace_mode: PaceMode,
    status: SessionStatus,
    current_slide_id: Id.nullable(),
    results_hidden: z
      .boolean()
      .meta({ description: "Session-wide default: results hidden until the presenter reveals" }),
    allow_walkins: z.boolean(),
    show_join_strip: z.boolean(),
    opens_at: DateTime.nullable(),
    closes_at: DateTime.nullable(),
    started_at: DateTime.nullable(),
    ended_at: DateTime.nullable(),
    created_by: Id.nullable(),
    created_at: DateTime,
    slide_count: z.number().int(),
    participant_count: z.number().int().meta({ description: "People who joined at least once" }),
    completed_count: z.number().int().meta({ description: "Self-paced: people who pressed Submit feedback" }),
  }),
);
export type Session = z.infer<typeof Session>;

export const SessionCreateRequest = named(
  "SessionCreateRequest",
  z.object({
    title: z.string().trim().min(1).max(200),
    template_deck_id: Id.meta({ description: "Template (or any deck) to copy. The session gets its own copy." }),
    pace_mode: PaceMode,
    allow_walkins: z.boolean().default(false),
    results_hidden: z.boolean().default(false),
    opens_at: DateTime.nullable().optional(),
    closes_at: DateTime.nullable().optional(),
  }),
);
export const SessionUpdateRequest = named(
  "SessionUpdateRequest",
  z.object({
    title: z.string().trim().min(1).max(200).optional(),
    pace_mode: PaceMode.optional(),
    allow_walkins: z.boolean().optional(),
    results_hidden: z.boolean().optional(),
    show_join_strip: z.boolean().optional(),
    opens_at: DateTime.nullable().optional(),
    closes_at: DateTime.nullable().optional(),
  }),
);
export const SessionList = named("SessionList", z.object({ items: z.array(Session) }));

// ---------- Decks (themes) ----------

export const DeckTheme = named(
  "DeckTheme",
  z.object({
    name: ThemeName.default("light"),
    show_client_logo: z.boolean().default(true),
  }),
);
export type DeckTheme = z.infer<typeof DeckTheme>;

// ---------- Dashboard ----------

export const DashboardStats = named(
  "DashboardStats",
  z.object({
    programs_this_month: z.number().int(),
    average_trainer_rating: z.number().nullable(),
    response_rate: z.number().nullable().meta({ description: "0 to 1, across sessions closed in the last 90 days" }),
    live_sessions: z.array(z.object({ session: Session, program_title: z.string(), company_name: z.string() })),
    upcoming_sessions: z.array(z.object({ session: Session, program_title: z.string(), company_name: z.string() })),
    recent_programs: z.array(Program),
  }),
);
export type DashboardStats = z.infer<typeof DashboardStats>;

// ---------- Participant-facing ----------

export const MeResponse = named(
  "MeResponse",
  z.object({
    participant: z.object({ id: Id, full_name: z.string(), first_name: z.string() }),
    program: z.object({
      id: Id,
      title: z.string(),
      company_name: z.string(),
      company_logo_url: z.string().nullable(),
      show_client_logo: z.boolean(),
      start_date: DateOnly,
      end_date: DateOnly,
    }),
    token_source: JoinSource.meta({
      description: "How this token was issued: the personal WhatsApp link or the join code route",
    }),
    sessions: z.array(
      z.object({
        id: Id,
        title: z.string(),
        pace_mode: PaceMode,
        status: SessionStatus,
        opens_at: DateTime.nullable(),
        closes_at: DateTime.nullable(),
        is_open: z.boolean().meta({ description: "live, and inside opens_at/closes_at if set" }),
        completed: z.boolean(),
        my_points: z.number().int().nullable(),
      }),
    ),
  }),
);
export type MeResponse = z.infer<typeof MeResponse>;

export const JoinRequest = named(
  "JoinRequest",
  z.object({
    join_code: z.string().regex(/^\d{6}$/, "Join code is 6 digits"),
    mobile: z.string().min(1).max(30),
    name: z.string().trim().min(2).max(160),
  }),
);
export const JoinResponse = named(
  "JoinResponse",
  z.object({
    token: z.string().meta({ description: "Store and send as X-Participant-Token" }),
    session_id: Id,
    first_name: z.string(),
    is_walkin: z.boolean(),
  }),
);
export type JoinResponse = z.infer<typeof JoinResponse>;

export const ReportWrongPersonRequest = named(
  "ReportWrongPersonRequest",
  z.object({ note: z.string().max(500).optional() }),
);

// ---------- Media ----------

export const MediaAsset = named(
  "MediaAsset",
  z.object({
    id: Id,
    url: z.string(),
    file_name: z.string(),
    mime_type: z.string(),
    size_bytes: z.number().int(),
    created_at: DateTime,
  }),
);
export type MediaAsset = z.infer<typeof MediaAsset>;
