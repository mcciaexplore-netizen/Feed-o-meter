/**
 * Mock database. Row types mirror the MySQL tables in db/schema.sql one to one
 * (same table and column names), so the mock behaves like the real backend will.
 */
import type {
  ActorType,
  AdminRole,
  DeliveryMode,
  JoinSource,
  ModerationStatus,
  OptionKind,
  PaceMode,
  ParticipantSource,
  ProgramStatus,
  QnaStatus,
  SessionStatus,
  SlideLayout,
  SlideType,
  TrainerRole,
} from "@/lib/schemas";
import type { DeckTheme, EventFeedbackForm } from "@/lib/schemas";

type ISO = string;

export interface AdminUserRow {
  id: string;
  name: string;
  email: string;
  role: AdminRole;
  is_active: boolean;
  password_hash: string | null; // mock: "plain:<password>"
  created_at: ISO;
}
export interface AdminTokenRow {
  token: string;
  admin_user_id: string;
  expires_at: ISO;
  created_at: ISO;
}
export interface CompanyRow {
  id: string;
  name: string;
  industry: string | null;
  city: string | null;
  contact_name: string | null;
  contact_email: string | null;
  contact_phone: string | null;
  logo_url: string | null;
  created_at: ISO;
}
export interface TrainerRow {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  organisation: string | null;
  expertise: string[];
  created_at: ISO;
}
export interface ProgramRow {
  id: string;
  external_program_id: string | null;
  title: string;
  company_id: string | null;
  start_date: string;
  end_date: string;
  venue: string | null;
  delivery_mode: DeliveryMode;
  status: ProgramStatus;
  show_client_logo: boolean;
  created_by: string | null;
  created_at: ISO;
}
export interface ProgramTrainerRow {
  program_id: string;
  trainer_id: string;
  role: TrainerRole;
}
export interface ParticipantRow {
  id: string;
  external_participant_id: string | null;
  full_name: string;
  mobile: string;
  email: string | null;
  company_id: string | null;
  employee_code: string | null;
  department: string | null;
  designation: string | null;
  source: ParticipantSource;
  created_at: ISO;
}
export interface ProgramParticipantRow {
  id: string;
  program_id: string;
  participant_id: string;
  external_registration_id: string | null;
  enrolment_source: ParticipantSource;
  access_token: string;
  token_expires_at: ISO | null;
  token_revoked_at: ISO | null;
  link_sent_at: ISO | null;
  first_opened_at: ISO | null;
  wrong_person_reported_at: ISO | null;
  join_code_used_at: ISO | null;
  needs_review: boolean;
  review_reason: "shared_mobile_unclear" | null;
  linked_into_id: string | null; // program_participants.id of the registered enrolment it was linked into
  linked_at: ISO | null;
  linked_by: string | null;
  created_at: ISO;
}
export interface RevokedTokenRow {
  token_hash: string; // sha256 hex of the old token
  program_participant_id: string;
  revoked_at: ISO;
}
export interface JoinTokenRow {
  id: string;
  token: string;
  program_participant_id: string;
  session_id: string;
  name_entered: string;
  mobile_entered: string;
  match_method: "mobile" | "mobile_and_name" | "walk_in" | "needs_review";
  ip: string | null;
  user_agent: string | null;
  expires_at: ISO;
  revoked_at: ISO | null;
  created_at: ISO;
}
export interface DeckRow {
  id: string;
  title: string;
  description: string | null;
  is_template: boolean;
  template_category: "feedback" | "quiz" | "other" | null;
  default_pace_mode: PaceMode | null;
  source_deck_id: string | null;
  theme: DeckTheme;
  created_by: string | null;
  created_at: ISO;
  updated_at: ISO;
}
export interface SlideRow {
  id: string;
  deck_id: string;
  position: number;
  type: SlideType;
  title: string;
  description: string | null;
  image_url: string | null;
  layout: SlideLayout;
  settings: Record<string, unknown>;
  speaker_notes: string | null;
  time_limit_sec: number | null;
  created_at: ISO;
  updated_at: ISO;
}
export interface SlideOptionRow {
  id: string;
  slide_id: string;
  position: number;
  label: string;
  image_url: string | null;
  is_correct: boolean;
  kind: OptionKind;
  meta: Record<string, unknown>;
}
export interface MediaAssetRow {
  id: string;
  url: string;
  file_name: string;
  mime_type: string;
  size_bytes: number;
  uploaded_by: string | null;
  created_at: ISO;
}
export interface SessionRow {
  id: string;
  program_id: string;
  deck_id: string;
  source_template_id: string | null;
  title: string;
  join_code: string;
  pace_mode: PaceMode;
  status: SessionStatus;
  current_slide_id: string | null;
  results_hidden: boolean;
  allow_walkins: boolean;
  show_join_strip: boolean;
  opens_at: ISO | null;
  closes_at: ISO | null;
  started_at: ISO | null;
  ended_at: ISO | null;
  created_by: string | null;
  created_at: ISO;
  version: number;
}
export interface SessionSlideStateRow {
  session_id: string;
  slide_id: string;
  results_visible: boolean;
  voting_locked: boolean;
  quiz_started_at: ISO | null;
  quiz_ends_at: ISO | null;
}
export interface SessionParticipationRow {
  id: string;
  session_id: string;
  participant_id: string;
  joined_at: ISO;
  last_seen_at: ISO;
  last_slide_id: string | null;
  completed_at: ISO | null;
  join_source: JoinSource;
  join_code_used_at: ISO | null;
  user_agent: string | null;
}
export interface ResponseRow {
  id: string;
  session_id: string;
  slide_id: string;
  participant_id: string;
  answer: Record<string, unknown>;
  is_correct: boolean | null;
  points_awarded: number | null;
  response_time_ms: number | null;
  moderation_status: ModerationStatus | null;
  client_submission_id: string | null;
  submitted_at: ISO;
  updated_at: ISO;
}
export interface ResponseItemRow {
  id: string;
  response_id: string;
  slide_option_id: string | null;
  value_number: number | null;
  value_text: string | null;
}
export interface QnaQuestionRow {
  id: string;
  session_id: string;
  slide_id: string;
  participant_id: string;
  text: string;
  status: QnaStatus;
  upvote_count: number;
  created_at: ISO;
}
export interface QnaUpvoteRow {
  question_id: string;
  participant_id: string;
  created_at: ISO;
}
/** The trainer's read-only link: one live token per trainer (a new one revokes the old). */
export interface TrainerViewTokenRow {
  id: string;
  trainer_id: string;
  token: string;
  expires_at: ISO;
  revoked_at: ISO | null;
  created_at: ISO;
}
/** The numbered feedback form published for one MCCIA event (docs/DATABASE-SCHEMA.md: event_feedback_forms). */
export interface EventFeedbackFormRow extends EventFeedbackForm {
  program_id: string;
  /** The highest question number ever given for this event. A removed question's number is never reused. */
  highest_question_id: number;
}
/**
 * MOCK OF THE DEVELOPMENT TEAM'S TABLE `events_event_feedback_participants`. It is their data, not ours:
 * the real one is behind their two APIs and this app never reads it. Only the mock uses this.
 */
export interface DevTeamFeedbackParticipantRow {
  id: number;
  event_id: number;
  participant_id: number;
  access_token_hash: string; // sha256 hex of the emailed token
  token_expiry: ISO;
  link_sent_at: ISO | null;
  first_opened_at: ISO | null;
  completed_at: ISO | null;
  status: "Pending" | "Opened" | "In Progress" | "Completed" | "Revoked";
  responses: { question_id: number; question?: string; answer: string }[] | null;
  created_at: ISO;
  updated_at: ISO;
}
/** The live counter of an event's emailed feedback (counted when this app sends a feedback to the Development Team). */
export interface EventFeedbackStatsRow {
  event_id: number;
  total: number;
  /** question_id → how many feedbacks answered it */
  per_question: Record<string, number>;
  last_submission_at: ISO | null;
  updated_at: ISO;
}
export interface AuditLogRow {
  id: string;
  actor_type: ActorType;
  actor_id: string | null;
  action: string;
  entity_type: string;
  entity_id: string | null;
  details: Record<string, unknown>;
  created_at: ISO;
}

export interface MockDb {
  schema_version: number;
  seeded_at: ISO;
  admin_users: AdminUserRow[];
  admin_tokens: AdminTokenRow[];
  companies: CompanyRow[];
  trainers: TrainerRow[];
  programs: ProgramRow[];
  program_trainers: ProgramTrainerRow[];
  participants: ParticipantRow[];
  program_participants: ProgramParticipantRow[];
  revoked_access_tokens: RevokedTokenRow[];
  join_tokens: JoinTokenRow[];
  decks: DeckRow[];
  slides: SlideRow[];
  slide_options: SlideOptionRow[];
  media_assets: MediaAssetRow[];
  sessions: SessionRow[];
  session_slide_state: SessionSlideStateRow[];
  session_participations: SessionParticipationRow[];
  responses: ResponseRow[];
  response_items: ResponseItemRow[];
  qna_questions: QnaQuestionRow[];
  qna_upvotes: QnaUpvoteRow[];
  trainer_view_tokens: TrainerViewTokenRow[];
  event_feedback_forms: EventFeedbackFormRow[];
  devteam_feedback_participants: DevTeamFeedbackParticipantRow[];
  event_feedback_stats: EventFeedbackStatsRow[];
  audit_log: AuditLogRow[];
}

/** Bump when MockDb changes shape; an older store.json is then replaced with fresh seed data. */
export const MOCK_SCHEMA_VERSION = 5;
