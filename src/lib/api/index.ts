/**
 * Typed API functions. Components and hooks use these, never fetch() directly.
 * Paths, methods and shapes come from the contract in src/lib/contract/endpoints.ts.
 */
import type { BodyOf, Endpoints, QueryOf } from "@/lib/contract/endpoints";
import { call } from "./client";

type B<K extends keyof Endpoints> = BodyOf<Endpoints[K]>;
type Q<K extends keyof Endpoints> = QueryOf<Endpoints[K]>;

export const authApi = {
  login: (body: B<"login">) => call("login", { body }),
  me: () => call("me_admin", {}),
  logout: () => call("logout", {}),
};

export const dashboardApi = {
  get: () => call("dashboard", {}),
};

export const companiesApi = {
  list: (query?: Q<"listCompanies">) => call("listCompanies", { query }),
  get: (id: string) => call("getCompany", { params: { id } }),
  create: (body: B<"createCompany">) => call("createCompany", { body }),
  update: (id: string, body: B<"updateCompany">) => call("updateCompany", { params: { id }, body }),
  remove: (id: string) => call("deleteCompany", { params: { id } }),
};

export const trainersApi = {
  list: (query?: Q<"listTrainers">) => call("listTrainers", { query }),
  get: (id: string) => call("getTrainer", { params: { id } }),
  create: (body: B<"createTrainer">) => call("createTrainer", { body }),
  update: (id: string, body: B<"updateTrainer">) => call("updateTrainer", { params: { id }, body }),
  remove: (id: string) => call("deleteTrainer", { params: { id } }),
};

export const programsApi = {
  list: (query?: Q<"listPrograms">) => call("listPrograms", { query }),
  get: (id: string) => call("getProgram", { params: { id } }),
  create: (body: B<"createProgram">) => call("createProgram", { body }),
  update: (id: string, body: B<"updateProgram">) => call("updateProgram", { params: { id }, body }),
  remove: (id: string) => call("deleteProgram", { params: { id } }),
  participants: (id: string, query?: Q<"listProgramParticipants">) =>
    call("listProgramParticipants", { params: { id }, query }),
  links: (id: string) => call("listProgramLinks", { params: { id } }),
  regenerateToken: (id: string, participantId: string) => call("regenerateToken", { params: { id, participantId } }),
  linkWalkin: (id: string, participantId: string, registeredParticipantId: string) =>
    call("linkWalkin", { params: { id, participantId }, body: { registered_participant_id: registeredParticipantId } }),
  markReviewed: (id: string, participantId: string) => call("markReviewed", { params: { id, participantId } }),
  /** Add or update people (the same endpoint the registration portal uses). Used by "Add participant" and the Excel/CSV import. */
  syncParticipants: (id: string, body: B<"syncProgramParticipants">) =>
    call("syncProgramParticipants", { params: { id }, body }),
  sessions: (id: string) => call("listProgramSessions", { params: { id } }),
  createSession: (id: string, body: B<"createSession">) => call("createSession", { params: { id }, body }),
};

export const decksApi = {
  list: (query?: Q<"listDecks">) => call("listDecks", { query }),
  get: (id: string) => call("getDeck", { params: { id } }),
  create: (body: B<"createDeck">) => call("createDeck", { body }),
  update: (id: string, body: B<"updateDeck">) => call("updateDeck", { params: { id }, body }),
  remove: (id: string) => call("deleteDeck", { params: { id } }),
  duplicate: (id: string, body: B<"duplicateDeck"> = {}) => call("duplicateDeck", { params: { id }, body }),
  reorder: (id: string, slideIds: string[]) => call("reorderSlides", { params: { id }, body: { slide_ids: slideIds } }),
};

export const slidesApi = {
  create: (deckId: string, body: B<"createSlide">) => call("createSlide", { params: { id: deckId }, body }),
  update: (id: string, body: B<"updateSlide">) => call("updateSlide", { params: { id }, body }),
  remove: (id: string) => call("deleteSlide", { params: { id } }),
  duplicate: (id: string) => call("duplicateSlide", { params: { id } }),
};

export const mediaApi = {
  /** Upload an image (multipart). Returns the stored asset with its public URL. */
  upload: (file: File) => {
    const form = new FormData();
    form.append("file", file);
    return call("uploadMedia", { body: form as unknown as B<"uploadMedia"> });
  },
};

export const eventFeedbackApi = {
  /** The questions of an event's feedback form (public). Call it after the Development Team API accepted the link. */
  form: (eventId: number, signal?: AbortSignal) =>
    call("eventFeedbackForm", { params: { eventId: String(eventId) }, signal }),
  /** Admin: the form published for a program's event. */
  get: (programId: string) => call("getEventFeedback", { params: { id: programId } }),
  /** Admin and presenter: the live counter shown on the main screen at the event. */
  screen: (eventId: number, signal?: AbortSignal) =>
    call("eventScreen", { params: { eventId: String(eventId) }, signal }),
  /** Admin: start the counter again from zero. */
  resetScreen: (eventId: number) => call("resetEventScreen", { params: { eventId: String(eventId) } }),
  /** Admin: publish (or update) the form from a template. */
  publish: (programId: string, templateDeckId: string) =>
    call("publishEventFeedback", { params: { id: programId }, body: { template_deck_id: templateDeckId } }),
};

export const eventSyncApi = {
  status: () => call("eventSyncStatus", {}),
  /** Fetch the events of the MCCIA website now. */
  run: () => call("runEventSync", {}),
};

export const reportsApi = {
  session: (id: string) => call("sessionReport", { params: { id } }),
  program: (id: string) => call("programReport", { params: { id } }),
  trainer: (id: string) => call("trainerReport", { params: { id } }),
  company: (id: string, includeNames = false) =>
    call("companyReport", { params: { id }, query: includeNames ? { include_names: "true" } : undefined }),
  /** Make (or replace) the trainer's read-only link. */
  trainerViewLink: (id: string) => call("createTrainerViewLink", { params: { id } }),
  /** What the trainer sees when they open their link. */
  trainerView: (token: string, signal?: AbortSignal) => call("trainerViewReport", { trainerToken: token, signal }),
};

export const teamApi = {
  list: () => call("listAdminUsers", {}),
  create: (body: B<"createAdminUser">) => call("createAdminUser", { body }),
  update: (id: string, body: B<"updateAdminUser">) => call("updateAdminUser", { params: { id }, body }),
};

export const sessionsApi = {
  get: (id: string) => call("getSession", { params: { id } }),
  update: (id: string, body: B<"updateSession">) => call("updateSession", { params: { id }, body }),
  start: (id: string) => call("startSession", { params: { id } }),
  end: (id: string) => call("endSession", { params: { id } }),
  reopen: (id: string) => call("reopenSession", { params: { id } }),
  control: (id: string, body: B<"controlSession">) => call("controlSession", { params: { id }, body }),
  responders: (id: string, slideId: string) => call("slideResponders", { params: { id, slideId } }),
  leaderboard: (id: string) => call("leaderboard", { params: { id } }),
  moderateQna: (questionId: string, status: B<"moderateQna">["status"]) =>
    call("moderateQna", { params: { id: questionId }, body: { status } }),
  moderateResponse: (responseId: string, moderation_status: B<"moderateResponse">["moderation_status"]) =>
    call("moderateResponse", { params: { id: responseId }, body: { moderation_status } }),
  live: (id: string, signal?: AbortSignal) => call("liveState", { params: { id }, signal }),
};

export const participantApi = {
  me: (participantToken?: string) => call("participantMe", { participantToken }),
  join: (body: B<"join">) => call("join", { body }),
  reportWrongPerson: (body: B<"reportWrongPerson">, participantToken?: string) =>
    call("reportWrongPerson", { body, participantToken }),
  state: (sessionId: string, signal?: AbortSignal) => call("participantState", { params: { id: sessionId }, signal }),
  submit: (sessionId: string, body: B<"submitResponse">) => call("submitResponse", { params: { id: sessionId }, body }),
  ask: (sessionId: string, body: B<"createQna">) => call("createQna", { params: { id: sessionId }, body }),
  upvote: (questionId: string) => call("upvoteQna", { params: { id: questionId } }),
  /** Self-paced: remember the slide the person is on, so reopening the link resumes there. */
  saveProgress: (sessionId: string, lastSlideId: string) =>
    call("saveProgress", { params: { id: sessionId }, body: { last_slide_id: lastSlideId } }),
  /** Self-paced: "Submit feedback". The server checks that every required slide has an answer. */
  complete: (sessionId: string) => call("completeSession", { params: { id: sessionId }, body: {} }),
  myScore: (sessionId: string) => call("myScore", { params: { id: sessionId } }),
};

export { ApiError, isApiError } from "./errors";
