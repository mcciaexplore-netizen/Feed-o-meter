/**
 * THE API CONTRACT.
 *
 * One entry per endpoint. This registry is used by:
 *  - src/lib/api (typed client: paths, request and response validation)
 *  - src/mock (the mock backend routes requests by matching these paths)
 *  - scripts/generate-docs.ts (docs/openapi.yaml and docs/API-CONTRACT.md)
 *
 * Change an endpoint here and run `npm run docs` so the handover docs stay correct.
 * Relative imports only (loaded by the doc generator outside Next.js).
 */
import { z } from "zod";
import type { AdminRole } from "../schemas/common";
import { Id, Ok, ProgramStatus } from "../schemas/common";
import type { ErrorCode } from "../schemas/errors";
import * as E from "../schemas/entities";
import * as S from "../schemas/slides";
import * as L from "../schemas/live";
import * as R from "../schemas/reports";
import { Leaderboard, SlideResults } from "../schemas/results";

export type AuthKind =
  | "public"
  | "admin" // Authorization: Bearer <admin token>
  | "participant" // X-Participant-Token: <token>
  | "portal"; // X-Api-Key: <portal key>, or an admin Bearer token

export type HttpMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

export interface EndpointDef {
  method: HttpMethod;
  path: string;
  auth: AuthKind;
  roles?: readonly AdminRole[];
  tag: string;
  summary: string;
  description?: string;
  query?: z.ZodObject;
  body?: z.ZodType;
  multipart?: boolean;
  response: z.ZodType;
  status?: 200 | 201;
  errors: readonly ErrorCode[];
  /** Build phase in which the mock implements it (docs: all phases are specified now). */
  phase: 1 | 2 | 3 | 4 | 5;
  /** Backend build order (API-CONTRACT.md "Build order"): what the backend developer builds first. */
  group: BuildGroup;
}

export type BuildGroup = "feedback" | "quiz" | "reports" | "later";
export const BUILD_GROUPS: Record<BuildGroup, { title: string; text: string }> = {
  feedback: {
    title: "1. First live feedback session",
    text: "Enough to run a real self-paced or presenter-paced feedback session end to end: admin sign-in, companies, trainers, programs, participant sync and links, sessions from the seeded templates (db/seed-templates.sql), presenting, phones answering, live results. Quiz actions of POST /sessions/{id}/control (start_quiz, end_quiz) can wait for group 2.",
  },
  quiz: {
    title: "2. Quizzes",
    text: "Quiz timers (start_quiz / end_quiz in POST /sessions/{id}/control), scoring, quiz_outcome in participant-state, leaderboards and own score.",
  },
  reports: {
    title: "3. Reports",
    text: "Session, program, trainer and company reports (the reason this app exists), plus walk-in review and linking.",
  },
  later: {
    title: "4. Later",
    text: "Deck editor and image upload (until then, templates come from db/seed-templates.sql), Q&A, moderation, deletes, reopening sessions and admin user management.",
  },
};

function ep<const T extends EndpointDef>(def: T): T {
  return def;
}

const ALL_ADMIN = ["super_admin", "admin", "presenter"] as const;
const MANAGERS = ["super_admin", "admin"] as const;
const SUPER = ["super_admin"] as const;

const ReportQuery = z.object({
  include_names: z.enum(["true", "false"]).optional().meta({ description: "Company report only. Default false." }),
});

export const endpoints = {
  // ---------------- Auth ----------------
  login: ep({
    method: "POST",
    path: "/auth/login",
    auth: "public",
    tag: "Auth",
    phase: 1,
    group: "feedback",
    summary: "Admin sign in with email and password",
    description:
      "Returns a bearer token. Kept behind one module in the frontend so it can later move to MCCIA App Hub single sign-on (same Zoho email).",
    body: E.LoginRequest,
    response: E.LoginResponse,
    errors: ["INVALID_CREDENTIALS", "ACCOUNT_DISABLED", "RATE_LIMITED"],
  }),
  me_admin: ep({
    method: "GET",
    path: "/auth/me",
    auth: "admin",
    roles: ALL_ADMIN,
    tag: "Auth",
    phase: 1,
    group: "feedback",
    summary: "Current admin user",
    response: E.AdminUser,
    errors: [],
  }),
  logout: ep({
    method: "POST",
    path: "/auth/logout",
    auth: "admin",
    roles: ALL_ADMIN,
    tag: "Auth",
    phase: 1,
    group: "feedback",
    summary: "Invalidate the current bearer token",
    response: Ok,
    errors: [],
  }),

  // ---------------- Admin users ----------------
  listAdminUsers: ep({
    method: "GET",
    path: "/admin-users",
    auth: "admin",
    roles: SUPER,
    tag: "Admin users",
    phase: 2,
    group: "later",
    summary: "List admin users",
    response: E.AdminUserList,
    errors: [],
  }),
  createAdminUser: ep({
    method: "POST",
    path: "/admin-users",
    auth: "admin",
    roles: SUPER,
    tag: "Admin users",
    phase: 2,
    group: "later",
    summary: "Create an admin user",
    body: E.AdminUserInput,
    response: E.AdminUser,
    status: 201,
    errors: ["CONFLICT"],
  }),
  updateAdminUser: ep({
    method: "PATCH",
    path: "/admin-users/{id}",
    auth: "admin",
    roles: SUPER,
    tag: "Admin users",
    phase: 2,
    group: "later",
    summary: "Update role, name, active flag or reset password",
    body: E.AdminUserInput.partial(),
    response: E.AdminUser,
    errors: ["NOT_FOUND", "CONFLICT"],
  }),

  // ---------------- Dashboard ----------------
  dashboard: ep({
    method: "GET",
    path: "/dashboard",
    auth: "admin",
    roles: ALL_ADMIN,
    tag: "Dashboard",
    phase: 1,
    group: "feedback",
    summary: "Admin dashboard: live and upcoming sessions, recent programs, quick stats",
    response: E.DashboardStats,
    errors: [],
  }),

  // ---------------- Companies ----------------
  listCompanies: ep({
    method: "GET",
    path: "/companies",
    auth: "admin",
    roles: ALL_ADMIN,
    tag: "Companies",
    phase: 1,
    group: "feedback",
    summary: "List companies",
    query: z.object({
      q: z.string().optional(),
      page: z.coerce.number().int().optional(),
      page_size: z.coerce.number().int().optional(),
    }),
    response: E.CompanyList,
    errors: [],
  }),
  getCompany: ep({
    method: "GET",
    path: "/companies/{id}",
    auth: "admin",
    roles: ALL_ADMIN,
    tag: "Companies",
    phase: 1,
    group: "feedback",
    summary: "Get a company",
    response: E.Company,
    errors: ["NOT_FOUND"],
  }),
  createCompany: ep({
    method: "POST",
    path: "/companies",
    auth: "admin",
    roles: MANAGERS,
    tag: "Companies",
    phase: 1,
    group: "feedback",
    summary: "Create a company",
    body: E.CompanyInput,
    response: E.Company,
    status: 201,
    errors: ["CONFLICT"],
  }),
  updateCompany: ep({
    method: "PATCH",
    path: "/companies/{id}",
    auth: "admin",
    roles: MANAGERS,
    tag: "Companies",
    phase: 1,
    group: "feedback",
    summary: "Update a company",
    body: E.CompanyInput.partial(),
    response: E.Company,
    errors: ["NOT_FOUND", "CONFLICT"],
  }),
  deleteCompany: ep({
    method: "DELETE",
    path: "/companies/{id}",
    auth: "admin",
    roles: MANAGERS,
    tag: "Companies",
    phase: 1,
    group: "later",
    summary: "Delete a company (only if it has no programs)",
    response: Ok,
    errors: ["NOT_FOUND", "CONFLICT"],
  }),

  // ---------------- Trainers ----------------
  listTrainers: ep({
    method: "GET",
    path: "/trainers",
    auth: "admin",
    roles: ALL_ADMIN,
    tag: "Trainers",
    phase: 1,
    group: "feedback",
    summary: "List trainers with average rating",
    query: z.object({
      q: z.string().optional(),
      page: z.coerce.number().int().optional(),
      page_size: z.coerce.number().int().optional(),
    }),
    response: E.TrainerList,
    errors: [],
  }),
  getTrainer: ep({
    method: "GET",
    path: "/trainers/{id}",
    auth: "admin",
    roles: ALL_ADMIN,
    tag: "Trainers",
    phase: 1,
    group: "feedback",
    summary: "Get a trainer",
    response: E.Trainer,
    errors: ["NOT_FOUND"],
  }),
  createTrainer: ep({
    method: "POST",
    path: "/trainers",
    auth: "admin",
    roles: MANAGERS,
    tag: "Trainers",
    phase: 1,
    group: "feedback",
    summary: "Create a trainer",
    body: E.TrainerInput,
    response: E.Trainer,
    status: 201,
    errors: [],
  }),
  updateTrainer: ep({
    method: "PATCH",
    path: "/trainers/{id}",
    auth: "admin",
    roles: MANAGERS,
    tag: "Trainers",
    phase: 1,
    group: "feedback",
    summary: "Update a trainer",
    body: E.TrainerInput.partial(),
    response: E.Trainer,
    errors: ["NOT_FOUND"],
  }),
  deleteTrainer: ep({
    method: "DELETE",
    path: "/trainers/{id}",
    auth: "admin",
    roles: MANAGERS,
    tag: "Trainers",
    phase: 1,
    group: "later",
    summary: "Delete a trainer (only if not assigned to any program)",
    response: Ok,
    errors: ["NOT_FOUND", "CONFLICT"],
  }),

  // ---------------- Programs ----------------
  listPrograms: ep({
    method: "GET",
    path: "/programs",
    auth: "admin",
    roles: ALL_ADMIN,
    tag: "Programs",
    phase: 1,
    group: "feedback",
    summary: "List programs (filter by company, trainer, date, status)",
    query: E.ProgramListQuery,
    response: E.ProgramList,
    errors: [],
  }),
  getProgram: ep({
    method: "GET",
    path: "/programs/{id}",
    auth: "admin",
    roles: ALL_ADMIN,
    tag: "Programs",
    phase: 1,
    group: "feedback",
    summary: "Get a program",
    response: E.Program,
    errors: ["NOT_FOUND"],
  }),
  getProgramByExternalId: ep({
    method: "GET",
    path: "/external-programs/{externalId}",
    auth: "portal",
    tag: "Programs",
    phase: 1,
    group: "feedback",
    summary: "Find a program by the registration portal's program id (programs.external_program_id)",
    response: E.Program,
    errors: ["NOT_FOUND", "PORTAL_KEY_INVALID"],
  }),
  createProgram: ep({
    method: "POST",
    path: "/programs",
    auth: "admin",
    roles: MANAGERS,
    tag: "Programs",
    phase: 1,
    group: "feedback",
    summary: "Create a program",
    body: E.ProgramInput,
    response: E.Program,
    status: 201,
    errors: ["NOT_FOUND", "CONFLICT"],
  }),
  updateProgram: ep({
    method: "PATCH",
    path: "/programs/{id}",
    auth: "admin",
    roles: MANAGERS,
    tag: "Programs",
    phase: 1,
    group: "feedback",
    summary: "Update a program. `trainers`, when sent, replaces the list.",
    body: z
      .object({
        external_program_id: z.string().nullable().optional(),
        title: z.string().min(1).max(200).optional(),
        company_id: Id.optional(),
        start_date: z.iso.date().optional(),
        end_date: z.iso.date().optional(),
        venue: z.string().nullable().optional(),
        delivery_mode: z.enum(["in_person", "online"]).optional(),
        status: ProgramStatus.optional(),
        show_client_logo: z.boolean().optional(),
        trainers: z.array(z.object({ trainer_id: Id, role: z.enum(["lead", "co_trainer"]) })).optional(),
      })
      .meta({ id: "ProgramUpdateRequest" }),
    response: E.Program,
    errors: ["NOT_FOUND", "CONFLICT"],
  }),
  deleteProgram: ep({
    method: "DELETE",
    path: "/programs/{id}",
    auth: "admin",
    roles: SUPER,
    tag: "Programs",
    phase: 1,
    group: "later",
    summary: "Delete a program (only if it has no sessions with responses)",
    response: Ok,
    errors: ["NOT_FOUND", "CONFLICT"],
  }),

  // ---------------- Participants and links ----------------
  listProgramParticipants: ep({
    method: "GET",
    path: "/programs/{id}/participants",
    auth: "admin",
    roles: ALL_ADMIN,
    tag: "Participants",
    phase: 1,
    group: "feedback",
    summary: "Participants enrolled in a program, with link status and personalised link",
    query: z.object({ q: z.string().optional() }),
    response: E.ProgramParticipantList,
    errors: ["NOT_FOUND"],
  }),
  syncProgramParticipants: ep({
    method: "POST",
    path: "/programs/{id}/participants/sync",
    auth: "portal",
    tag: "Participants",
    phase: 1,
    group: "feedback",
    summary: "Registration portal pushes or updates participants (upsert)",
    description:
      "Matching order per row: program_participants.external_registration_id → participants.external_registration_id (person_id) → cleaned mobile + matching name (a number can be shared) → create new. See REGISTRATION-PORTAL-INTEGRATION.md.",
    body: E.ParticipantSyncRequest,
    response: E.ParticipantSyncResponse,
    errors: ["NOT_FOUND", "PORTAL_KEY_INVALID"],
  }),
  listProgramLinks: ep({
    method: "GET",
    path: "/programs/{id}/links",
    auth: "portal",
    tag: "Participants",
    phase: 1,
    group: "feedback",
    summary: "All personalised links for a program (the portal sends these on WhatsApp)",
    response: E.ParticipantLinkList,
    errors: ["NOT_FOUND", "PORTAL_KEY_INVALID"],
  }),
  markLinksSent: ep({
    method: "POST",
    path: "/programs/{id}/links/mark-sent",
    auth: "portal",
    tag: "Participants",
    phase: 1,
    group: "feedback",
    summary: "Portal reports which links were sent on WhatsApp (sets link_sent_at)",
    body: E.MarkLinksSentRequest,
    response: Ok,
    errors: ["NOT_FOUND", "PORTAL_KEY_INVALID"],
  }),
  regenerateToken: ep({
    method: "POST",
    path: "/programs/{id}/participants/{participantId}/regenerate-token",
    auth: "admin",
    roles: MANAGERS,
    tag: "Participants",
    phase: 1,
    group: "feedback",
    summary: "Revoke the current link and create a new one",
    description:
      "participantId is the participants.id. The old token stops working immediately (TOKEN_REVOKED). Writes audit_log.",
    response: E.RegenerateTokenResponse,
    errors: ["NOT_FOUND"],
  }),

  linkWalkin: ep({
    method: "POST",
    path: "/programs/{id}/participants/{participantId}/link",
    auth: "admin",
    roles: MANAGERS,
    tag: "Participants",
    phase: 2,
    group: "reports",
    summary: "Link a walk-in to the registered participant they really are",
    description:
      "participantId is the walk-in's participants.id. Moves the walk-in's answers, Q&A questions, upvotes and session participations to the registered person (an answer the registered person already gave on the same slide is kept and the walk-in's is dropped), re-points the walk-in's join-code tokens so their phone continues as the registered person, stops the walk-in enrolment's link, clears needs_review, and writes audit_log (participant.link_walkin). Reports then show one row for that person.",
    body: E.LinkWalkinRequest,
    response: E.LinkWalkinResponse,
    errors: ["NOT_FOUND", "CONFLICT"],
  }),
  markReviewed: ep({
    method: "POST",
    path: "/programs/{id}/participants/{participantId}/mark-reviewed",
    auth: "admin",
    roles: MANAGERS,
    tag: "Participants",
    phase: 2,
    group: "reports",
    summary: "Clear a walk-in's needs_review flag and keep them as a separate walk-in",
    description:
      "For a flagged walk-in who really is a different person. Writes audit_log (participant.mark_reviewed).",
    response: E.ProgramParticipant,
    errors: ["NOT_FOUND"],
  }),

  // ---------------- Decks and slides ----------------
  listDecks: ep({
    method: "GET",
    path: "/decks",
    auth: "admin",
    roles: ALL_ADMIN,
    tag: "Decks",
    phase: 1,
    group: "feedback",
    summary: "List decks. ?template=true for the templates library.",
    query: z.object({ template: z.enum(["true", "false"]).optional() }),
    response: S.DeckList,
    errors: [],
  }),
  createDeck: ep({
    method: "POST",
    path: "/decks",
    auth: "admin",
    roles: MANAGERS,
    tag: "Decks",
    phase: 2,
    group: "later",
    summary: "Create an empty deck or template",
    body: S.DeckInput,
    response: S.DeckWithSlides,
    status: 201,
    errors: [],
  }),
  getDeck: ep({
    method: "GET",
    path: "/decks/{id}",
    auth: "admin",
    roles: ALL_ADMIN,
    tag: "Decks",
    phase: 1,
    group: "feedback",
    summary: "Deck with all slides and options (admin view, includes correct answers and speaker notes)",
    response: S.DeckWithSlides,
    errors: ["NOT_FOUND"],
  }),
  updateDeck: ep({
    method: "PATCH",
    path: "/decks/{id}",
    auth: "admin",
    roles: MANAGERS,
    tag: "Decks",
    phase: 2,
    group: "later",
    summary: "Update deck title, description, theme",
    body: S.DeckUpdateRequest,
    response: S.Deck,
    errors: ["NOT_FOUND"],
  }),
  deleteDeck: ep({
    method: "DELETE",
    path: "/decks/{id}",
    auth: "admin",
    roles: MANAGERS,
    tag: "Decks",
    phase: 2,
    group: "later",
    summary: "Delete a deck",
    response: Ok,
    errors: ["NOT_FOUND", "DECK_HAS_SESSIONS"],
  }),
  duplicateDeck: ep({
    method: "POST",
    path: "/decks/{id}/duplicate",
    auth: "admin",
    roles: MANAGERS,
    tag: "Decks",
    phase: 2,
    group: "later",
    summary: "Copy a deck with all slides and options",
    body: z
      .object({ title: z.string().optional(), is_template: z.boolean().optional() })
      .meta({ id: "DeckDuplicateRequest" }),
    response: S.DeckWithSlides,
    status: 201,
    errors: ["NOT_FOUND"],
  }),
  createSlide: ep({
    method: "POST",
    path: "/decks/{id}/slides",
    auth: "admin",
    roles: MANAGERS,
    tag: "Slides",
    phase: 2,
    group: "later",
    summary: "Add a slide with default settings and options for its type",
    body: S.SlideCreateRequest,
    response: S.Slide,
    status: 201,
    errors: ["NOT_FOUND"],
  }),
  updateSlide: ep({
    method: "PATCH",
    path: "/slides/{id}",
    auth: "admin",
    roles: MANAGERS,
    tag: "Slides",
    phase: 2,
    group: "later",
    summary: "Update a slide (autosave). Options, when sent, replace the list.",
    body: S.SlideUpdateRequest,
    response: S.Slide,
    errors: ["NOT_FOUND", "CONFLICT"],
  }),
  deleteSlide: ep({
    method: "DELETE",
    path: "/slides/{id}",
    auth: "admin",
    roles: MANAGERS,
    tag: "Slides",
    phase: 2,
    group: "later",
    summary: "Delete a slide",
    response: Ok,
    errors: ["NOT_FOUND", "CONFLICT"],
  }),
  duplicateSlide: ep({
    method: "POST",
    path: "/slides/{id}/duplicate",
    auth: "admin",
    roles: MANAGERS,
    tag: "Slides",
    phase: 2,
    group: "later",
    summary: "Duplicate a slide right after itself",
    response: S.Slide,
    status: 201,
    errors: ["NOT_FOUND"],
  }),
  reorderSlides: ep({
    method: "PUT",
    path: "/decks/{id}/slides/order",
    auth: "admin",
    roles: MANAGERS,
    tag: "Slides",
    phase: 2,
    group: "later",
    summary: "Set slide order. Must contain every slide id of the deck exactly once.",
    body: S.SlideOrderRequest,
    response: S.DeckWithSlides,
    errors: ["NOT_FOUND"],
  }),
  uploadMedia: ep({
    method: "POST",
    path: "/media",
    auth: "admin",
    roles: MANAGERS,
    tag: "Media",
    phase: 2,
    group: "later",
    multipart: true,
    summary: "Upload an image (multipart/form-data, field `file`, max 5 MB)",
    body: z.object({ file: z.string().meta({ format: "binary" }) }).meta({ id: "MediaUploadRequest" }),
    response: E.MediaAsset,
    status: 201,
    errors: ["UPLOAD_TOO_LARGE", "UNSUPPORTED_MEDIA_TYPE"],
  }),

  // ---------------- Sessions ----------------
  listProgramSessions: ep({
    method: "GET",
    path: "/programs/{id}/sessions",
    auth: "admin",
    roles: ALL_ADMIN,
    tag: "Sessions",
    phase: 1,
    group: "feedback",
    summary: "Sessions of a program",
    response: E.SessionList,
    errors: ["NOT_FOUND"],
  }),
  createSession: ep({
    method: "POST",
    path: "/programs/{id}/sessions",
    auth: "admin",
    roles: MANAGERS,
    tag: "Sessions",
    phase: 2,
    group: "feedback",
    summary: "Create a session from a template. The deck is COPIED for the session.",
    description:
      "A join_instructions slide is added at position 0 if the deck has none. A unique 6-digit join code is generated.",
    body: E.SessionCreateRequest,
    response: E.Session,
    status: 201,
    errors: ["NOT_FOUND"],
  }),
  getSession: ep({
    method: "GET",
    path: "/sessions/{id}",
    auth: "admin",
    roles: ALL_ADMIN,
    tag: "Sessions",
    phase: 1,
    group: "feedback",
    summary: "Get a session",
    response: E.Session,
    errors: ["NOT_FOUND"],
  }),
  updateSession: ep({
    method: "PATCH",
    path: "/sessions/{id}",
    auth: "admin",
    roles: MANAGERS,
    tag: "Sessions",
    phase: 2,
    group: "feedback",
    summary: "Update session setup (pace mode, walk-ins, open and close time)",
    body: E.SessionUpdateRequest,
    response: E.Session,
    errors: ["NOT_FOUND"],
  }),
  startSession: ep({
    method: "POST",
    path: "/sessions/{id}/start",
    auth: "admin",
    roles: ALL_ADMIN,
    tag: "Sessions",
    phase: 3,
    group: "feedback",
    summary: "Go live (draft → live). Sets started_at and current slide = first slide.",
    response: E.Session,
    errors: ["NOT_FOUND", "SESSION_ALREADY_LIVE", "SESSION_CLOSED"],
  }),
  endSession: ep({
    method: "POST",
    path: "/sessions/{id}/end",
    auth: "admin",
    roles: ALL_ADMIN,
    tag: "Sessions",
    phase: 3,
    group: "feedback",
    summary: "Close the session (live → closed). Sets ended_at.",
    response: E.Session,
    errors: ["NOT_FOUND", "SESSION_NOT_LIVE"],
  }),
  reopenSession: ep({
    method: "POST",
    path: "/sessions/{id}/reopen",
    auth: "admin",
    roles: MANAGERS,
    tag: "Sessions",
    phase: 3,
    group: "later",
    summary: "Reopen a closed session (closed → live). Gets a new join code if its old one is taken.",
    response: E.Session,
    errors: ["NOT_FOUND", "CONFLICT"],
  }),

  // ---------------- Live control (presenter) ----------------
  controlSession: ep({
    method: "POST",
    path: "/sessions/{id}/control",
    auth: "admin",
    roles: ALL_ADMIN,
    tag: "Live control",
    phase: 3,
    group: "feedback",
    summary:
      "Presenter actions: goto_slide, show_results, hide_results, lock, unlock, start_quiz, end_quiz, reset_slide",
    body: L.ControlRequest,
    response: L.LiveState,
    errors: ["NOT_FOUND", "SESSION_NOT_LIVE", "SLIDE_NOT_FOUND"],
  }),
  liveState: ep({
    method: "GET",
    path: "/sessions/{id}/live",
    auth: "admin",
    roles: ALL_ADMIN,
    tag: "Live control",
    phase: 3,
    group: "feedback",
    summary: "Presenter live state (polled every 1.5 s by the poll driver). Includes server_now.",
    response: L.LiveState,
    errors: ["NOT_FOUND"],
  }),
  slideResults: ep({
    method: "GET",
    path: "/sessions/{id}/slides/{slideId}/results",
    auth: "admin",
    roles: ALL_ADMIN,
    tag: "Live control",
    phase: 3,
    group: "feedback",
    summary: "Combined results of one slide",
    response: SlideResults,
    errors: ["NOT_FOUND", "SLIDE_NOT_FOUND"],
  }),
  slideResponders: ep({
    method: "GET",
    path: "/sessions/{id}/slides/{slideId}/responders",
    auth: "admin",
    roles: ALL_ADMIN,
    tag: "Live control",
    phase: 3,
    group: "feedback",
    summary: "Who responded and who has not (names). Presenter laptop view only, never the projector.",
    response: L.Responders,
    errors: ["NOT_FOUND", "SLIDE_NOT_FOUND"],
  }),
  leaderboard: ep({
    method: "GET",
    path: "/sessions/{id}/leaderboard",
    auth: "admin",
    roles: ALL_ADMIN,
    tag: "Live control",
    phase: 4,
    group: "quiz",
    summary: "Session leaderboard (all players, with participant_id)",
    query: z.object({ limit: z.coerce.number().int().min(1).max(500).optional() }),
    response: Leaderboard,
    errors: ["NOT_FOUND"],
  }),
  moderateQna: ep({
    method: "PATCH",
    path: "/qna/{id}",
    auth: "admin",
    roles: ALL_ADMIN,
    tag: "Q&A",
    phase: 3,
    group: "later",
    summary: "Q&A moderation: approve (visible), mark answered, hide",
    body: L.QnaModerationRequest,
    response: L.QnaQuestion,
    errors: ["NOT_FOUND"],
  }),
  moderateResponse: ep({
    method: "PATCH",
    path: "/responses/{id}/moderation",
    auth: "admin",
    roles: ALL_ADMIN,
    tag: "Q&A",
    phase: 3,
    group: "later",
    summary: "Open ended moderation: approve or reject an answer",
    body: L.ResponseModerationRequest,
    response: Ok,
    errors: ["NOT_FOUND"],
  }),

  // ---------------- Reports ----------------
  sessionReport: ep({
    method: "GET",
    path: "/sessions/{id}/report",
    auth: "admin",
    roles: MANAGERS,
    tag: "Reports",
    phase: 5,
    group: "reports",
    summary: "Full session report with every answer against the participant",
    response: R.SessionReport,
    errors: ["NOT_FOUND"],
  }),
  programReport: ep({
    method: "GET",
    path: "/programs/{id}/report",
    auth: "admin",
    roles: MANAGERS,
    tag: "Reports",
    phase: 5,
    group: "reports",
    summary: "Program report: trainer feedback summary, quiz totals across all quiz sessions, open ended answers",
    response: R.ProgramReport,
    errors: ["NOT_FOUND"],
  }),
  trainerReport: ep({
    method: "GET",
    path: "/trainers/{id}/report",
    auth: "admin",
    roles: MANAGERS,
    tag: "Reports",
    phase: 5,
    group: "reports",
    summary: "Trainer scores across programs over time (no participant names)",
    response: R.TrainerReport,
    errors: ["NOT_FOUND"],
  }),
  companyReport: ep({
    method: "GET",
    path: "/companies/{id}/report",
    auth: "admin",
    roles: MANAGERS,
    tag: "Reports",
    phase: 5,
    group: "reports",
    summary: "Summary for the client company. ?include_names=true adds participant names.",
    query: ReportQuery,
    response: R.CompanyReport,
    errors: ["NOT_FOUND"],
  }),

  // ---------------- Participant (X-Participant-Token) ----------------
  participantMe: ep({
    method: "GET",
    path: "/me",
    auth: "participant",
    tag: "Participant",
    phase: 1,
    group: "feedback",
    summary: "Who am I: participant, program and its sessions. Sets first_opened_at the first time.",
    response: E.MeResponse,
    errors: [],
  }),
  join: ep({
    method: "POST",
    path: "/join",
    auth: "public",
    tag: "Participant",
    phase: 1,
    group: "feedback",
    summary: "Backup entry with the 6-digit join code + mobile + name. Returns a token.",
    description:
      "Mobile is cleaned, then matched to an enrolled participant of the session's program. No match: walk-in if the session allows it, else MOBILE_NOT_REGISTERED. The token returned is a NEW join-code token (never the person's WhatsApp token) so reports can flag join_code entries. Rate limited.",
    body: E.JoinRequest,
    response: E.JoinResponse,
    errors: ["JOIN_CODE_INVALID", "MOBILE_INVALID", "MOBILE_NOT_REGISTERED", "SESSION_CLOSED", "RATE_LIMITED"],
  }),
  reportWrongPerson: ep({
    method: "POST",
    path: "/me/report-wrong-person",
    auth: "participant",
    tag: "Participant",
    phase: 1,
    group: "feedback",
    summary: "'Not you?' — logs a wrong-link report for the admin",
    body: E.ReportWrongPersonRequest,
    response: Ok,
    errors: [],
  }),
  participantState: ep({
    method: "GET",
    path: "/sessions/{id}/participant-state",
    auth: "participant",
    tag: "Participant",
    phase: 3,
    group: "feedback",
    summary:
      "Phone state: current slide (presenter pace) or all slides (audience pace), own answers, server_now. Polled every 1.5 to 2 s.",
    description:
      "Also records the visit (session_participations.joined_at / last_seen_at). Draft sessions return SESSION_NOT_LIVE; the phone shows a waiting page and keeps polling. Closed sessions still return state (status=closed) so the phone can show the thank-you page and score.",
    response: L.ParticipantState,
    errors: ["NOT_FOUND", "NOT_IN_PROGRAM", "SESSION_NOT_LIVE"],
  }),
  submitResponse: ep({
    method: "POST",
    path: "/sessions/{id}/responses",
    auth: "participant",
    tag: "Participant",
    phase: 3,
    group: "feedback",
    summary: "Save an answer (one per participant per slide; feedback can be changed if the slide allows)",
    body: L.ResponseSubmitRequest,
    response: L.ResponseReceipt,
    errors: [
      "NOT_FOUND",
      "NOT_IN_PROGRAM",
      "SESSION_NOT_LIVE",
      "SESSION_NOT_OPEN_YET",
      "SESSION_CLOSED",
      "SLIDE_NOT_FOUND",
      "SLIDE_NOT_ACTIVE",
      "SLIDE_NOT_INTERACTIVE",
      "VOTING_LOCKED",
      "ANSWER_LOCKED",
      "INVALID_ANSWER",
      "QUIZ_NOT_STARTED",
      "QUIZ_TIME_UP",
    ],
  }),
  saveProgress: ep({
    method: "POST",
    path: "/sessions/{id}/progress",
    auth: "participant",
    tag: "Participant",
    phase: 4,
    group: "feedback",
    summary: "Self-paced: remember the slide the participant is on (for resume)",
    body: L.ProgressRequest,
    response: Ok,
    errors: ["NOT_FOUND", "SLIDE_NOT_FOUND", "SESSION_CLOSED"],
  }),
  completeSession: ep({
    method: "POST",
    path: "/sessions/{id}/complete",
    auth: "participant",
    tag: "Participant",
    phase: 4,
    group: "feedback",
    summary: "Self-paced: 'Submit feedback' pressed. Checks required slides.",
    body: L.CompleteRequest,
    response: Ok,
    errors: ["NOT_FOUND", "SESSION_CLOSED", "INVALID_ANSWER"],
  }),
  myScore: ep({
    method: "GET",
    path: "/sessions/{id}/my-score",
    auth: "participant",
    tag: "Participant",
    phase: 4,
    group: "quiz",
    summary: "Own points and rank in this session",
    response: L.MyScore,
    errors: ["NOT_FOUND", "NOT_IN_PROGRAM"],
  }),
  createQna: ep({
    method: "POST",
    path: "/sessions/{id}/qna",
    auth: "participant",
    tag: "Participant",
    phase: 3,
    group: "later",
    summary: "Ask a question on a Q&A slide",
    body: L.QnaCreateRequest,
    response: L.QnaQuestion,
    status: 201,
    errors: ["NOT_FOUND", "SESSION_CLOSED", "SLIDE_NOT_FOUND", "VOTING_LOCKED", "QNA_LIMIT_REACHED"],
  }),
  upvoteQna: ep({
    method: "POST",
    path: "/qna/{id}/upvote",
    auth: "participant",
    tag: "Participant",
    phase: 3,
    group: "later",
    summary: "Toggle own upvote on a question",
    response: L.UpvoteResponse,
    errors: ["NOT_FOUND", "SESSION_CLOSED"],
  }),
} as const satisfies Record<string, EndpointDef>;

export type Endpoints = typeof endpoints;
export type EndpointId = keyof Endpoints;

// ---------- type helpers for the client ----------

type ParamNames<P extends string> = P extends `${string}{${infer K}}${infer Rest}` ? K | ParamNames<Rest> : never;
export type PathParams<P extends string> = [ParamNames<P>] extends [never] ? undefined : Record<ParamNames<P>, string>;

export type BodyOf<T extends EndpointDef> = T["body"] extends z.ZodType ? z.input<T["body"]> : undefined;
export type QueryOf<T extends EndpointDef> = T["query"] extends z.ZodType ? z.input<T["query"]> : undefined;
export type ResponseOf<T extends EndpointDef> = z.output<T["response"]>;

/** Errors every endpoint of an auth kind can return, added in docs automatically. */
export function commonErrors(def: EndpointDef): ErrorCode[] {
  const codes: ErrorCode[] = [];
  if (def.body || def.query) codes.push("VALIDATION_ERROR");
  if (def.auth === "admin") codes.push("UNAUTHORIZED", "FORBIDDEN");
  if (def.auth === "portal") codes.push("UNAUTHORIZED");
  if (def.auth === "participant")
    codes.push("TOKEN_MISSING", "TOKEN_INVALID", "TOKEN_EXPIRED", "TOKEN_REVOKED", "RATE_LIMITED");
  codes.push("INTERNAL_ERROR");
  return codes;
}

export function fillPath(path: string, params?: Record<string, string>): string {
  return path.replace(/\{(\w+)\}/g, (_, k: string) => {
    const v = params?.[k];
    if (v === undefined) throw new Error(`Missing path param ${k} for ${path}`);
    return encodeURIComponent(v);
  });
}
