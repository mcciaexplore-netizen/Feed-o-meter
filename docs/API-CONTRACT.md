# MCCIA Feed-O-Meter: API contract

> **Generated** from `src/lib/contract/endpoints.ts` and the Zod schemas by `npm run docs`. Do not edit by hand.
> Machine-readable version: [openapi.yaml](openapi.yaml) (OpenAPI 3.1). Rules the backend must enforce: [BACKEND-RULES.md](BACKEND-RULES.md).
> The frontend validates every response against these schemas, so a response that does not match will show an error in the app.

## Build order

All 79 endpoints are specified below, but you do not need them all at once. Build them in this order; each group works on its own, and the frontend can be pointed at your API after group 1.

### 1. First live feedback session (48 endpoints)

Enough to run a real self-paced or presenter-paced feedback session end to end: admin sign-in, companies, trainers, programs, participant sync and links, sessions from the seeded templates (db/seed-templates.sql), presenting, phones answering, live results. Quiz actions of POST /sessions/{id}/control (start_quiz, end_quiz) can wait for group 2.

| Method | Path                                                           | operationId                                                                    | Summary                                                                                                                      |
| ------ | -------------------------------------------------------------- | ------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------- |
| POST   | `/auth/login`                                                  | [`login`](#post-authlogin)                                                     | Admin sign in with email and password                                                                                        |
| GET    | `/auth/me`                                                     | [`me_admin`](#get-authme)                                                      | Current admin user                                                                                                           |
| POST   | `/auth/logout`                                                 | [`logout`](#post-authlogout)                                                   | Invalidate the current bearer token                                                                                          |
| GET    | `/dashboard`                                                   | [`dashboard`](#get-dashboard)                                                  | Admin dashboard: live and upcoming sessions, recent programs, quick stats                                                    |
| GET    | `/companies`                                                   | [`listCompanies`](#get-companies)                                              | List companies                                                                                                               |
| GET    | `/companies/{id}`                                              | [`getCompany`](#get-companiesid)                                               | Get a company                                                                                                                |
| POST   | `/companies`                                                   | [`createCompany`](#post-companies)                                             | Create a company                                                                                                             |
| PATCH  | `/companies/{id}`                                              | [`updateCompany`](#patch-companiesid)                                          | Update a company                                                                                                             |
| GET    | `/trainers`                                                    | [`listTrainers`](#get-trainers)                                                | List trainers with average rating                                                                                            |
| GET    | `/trainers/{id}`                                               | [`getTrainer`](#get-trainersid)                                                | Get a trainer                                                                                                                |
| POST   | `/trainers`                                                    | [`createTrainer`](#post-trainers)                                              | Create a trainer                                                                                                             |
| PATCH  | `/trainers/{id}`                                               | [`updateTrainer`](#patch-trainersid)                                           | Update a trainer                                                                                                             |
| GET    | `/programs`                                                    | [`listPrograms`](#get-programs)                                                | List programs (filter by company, trainer, date, status)                                                                     |
| GET    | `/programs/{id}`                                               | [`getProgram`](#get-programsid)                                                | Get a program                                                                                                                |
| GET    | `/external-programs/{externalId}`                              | [`getProgramByExternalId`](#get-external-programsexternalid)                   | Find a program by the registration portal's program id (programs.external_program_id)                                        |
| POST   | `/programs`                                                    | [`createProgram`](#post-programs)                                              | Create a program                                                                                                             |
| PATCH  | `/programs/{id}`                                               | [`updateProgram`](#patch-programsid)                                           | Update a program. `trainers`, when sent, replaces the list.                                                                  |
| GET    | `/programs/{id}/participants`                                  | [`listProgramParticipants`](#get-programsidparticipants)                       | Participants enrolled in a program, with link status and personalised link                                                   |
| POST   | `/programs/{id}/participants/sync`                             | [`syncProgramParticipants`](#post-programsidparticipantssync)                  | Registration portal pushes or updates participants (upsert)                                                                  |
| GET    | `/programs/{id}/links`                                         | [`listProgramLinks`](#get-programsidlinks)                                     | All personalised links for a program (the portal sends these on WhatsApp)                                                    |
| POST   | `/programs/{id}/links/mark-sent`                               | [`markLinksSent`](#post-programsidlinksmark-sent)                              | Portal reports which links were sent on WhatsApp (sets link_sent_at)                                                         |
| POST   | `/programs/{id}/participants/{participantId}/regenerate-token` | [`regenerateToken`](#post-programsidparticipantsparticipantidregenerate-token) | Revoke the current link and create a new one                                                                                 |
| GET    | `/decks`                                                       | [`listDecks`](#get-decks)                                                      | List decks. ?template=true for the templates library.                                                                        |
| GET    | `/decks/{id}`                                                  | [`getDeck`](#get-decksid)                                                      | Deck with all slides and options (admin view, includes correct answers and speaker notes)                                    |
| GET    | `/programs/{id}/sessions`                                      | [`listProgramSessions`](#get-programsidsessions)                               | Sessions of a program                                                                                                        |
| POST   | `/programs/{id}/sessions`                                      | [`createSession`](#post-programsidsessions)                                    | Create a session from a template. The deck is COPIED for the session.                                                        |
| GET    | `/sessions/{id}`                                               | [`getSession`](#get-sessionsid)                                                | Get a session                                                                                                                |
| PATCH  | `/sessions/{id}`                                               | [`updateSession`](#patch-sessionsid)                                           | Update session setup (pace mode, walk-ins, open and close time)                                                              |
| POST   | `/sessions/{id}/start`                                         | [`startSession`](#post-sessionsidstart)                                        | Go live (draft → live). Sets started_at and current slide = first slide.                                                     |
| POST   | `/sessions/{id}/end`                                           | [`endSession`](#post-sessionsidend)                                            | Close the session (live → closed). Sets ended_at.                                                                            |
| POST   | `/sessions/{id}/control`                                       | [`controlSession`](#post-sessionsidcontrol)                                    | Presenter actions: goto_slide, show_results, hide_results, lock, unlock, start_quiz, end_quiz, reset_slide                   |
| GET    | `/sessions/{id}/live`                                          | [`liveState`](#get-sessionsidlive)                                             | Presenter live state (polled every 1.5 s by the poll driver). Includes server_now.                                           |
| GET    | `/sessions/{id}/slides/{slideId}/results`                      | [`slideResults`](#get-sessionsidslidesslideidresults)                          | Combined results of one slide                                                                                                |
| GET    | `/sessions/{id}/slides/{slideId}/responders`                   | [`slideResponders`](#get-sessionsidslidesslideidresponders)                    | Who responded and who has not (names). Presenter laptop view only, never the projector.                                      |
| GET    | `/events/sync`                                                 | [`eventSyncStatus`](#get-eventssync)                                           | Where the events sync stands: is an address set, when did it last run, what did it change                                    |
| POST   | `/events/sync`                                                 | [`runEventSync`](#post-eventssync)                                             | Fetch the events of the MCCIA website now and create or update programs from them                                            |
| GET    | `/programs/{id}/event-feedback`                                | [`getEventFeedback`](#get-programsidevent-feedback)                            | The feedback form published for the program's MCCIA event (form is null until published)                                     |
| PUT    | `/programs/{id}/event-feedback`                                | [`publishEventFeedback`](#put-programsidevent-feedback)                        | Publish (or update) the emailed feedback form from a template                                                                |
| GET    | `/event-feedback/{eventId}/form`                               | [`eventFeedbackForm`](#get-event-feedbackeventidform)                          | The questions of an event's feedback form (public)                                                                           |
| GET    | `/event-feedback/{eventId}/screen`                             | [`eventScreen`](#get-event-feedbackeventidscreen)                              | The live counter of an event's emailed feedback (for the main screen and the presenter)                                      |
| POST   | `/event-feedback/{eventId}/screen/reset`                       | [`resetEventScreen`](#post-event-feedbackeventidscreenreset)                   | Start the counter of an event again from zero (for example after testing)                                                    |
| GET    | `/me`                                                          | [`participantMe`](#get-me)                                                     | Who am I: participant, program and its sessions. Sets first_opened_at the first time.                                        |
| POST   | `/join`                                                        | [`join`](#post-join)                                                           | Backup entry with the 6-digit join code + mobile + name. Returns a token.                                                    |
| POST   | `/me/report-wrong-person`                                      | [`reportWrongPerson`](#post-mereport-wrong-person)                             | 'Not you?' — logs a wrong-link report for the admin                                                                          |
| GET    | `/sessions/{id}/participant-state`                             | [`participantState`](#get-sessionsidparticipant-state)                         | Phone state: current slide (presenter pace) or all slides (audience pace), own answers, server_now. Polled every 1.5 to 2 s. |
| POST   | `/sessions/{id}/responses`                                     | [`submitResponse`](#post-sessionsidresponses)                                  | Save an answer (one per participant per slide; feedback can be changed if the slide allows)                                  |
| POST   | `/sessions/{id}/progress`                                      | [`saveProgress`](#post-sessionsidprogress)                                     | Self-paced: remember the slide the participant is on (for resume)                                                            |
| POST   | `/sessions/{id}/complete`                                      | [`completeSession`](#post-sessionsidcomplete)                                  | Self-paced: 'Submit feedback' pressed. Checks required slides.                                                               |

### 2. Quizzes (2 endpoints)

Quiz timers (start_quiz / end_quiz in POST /sessions/{id}/control), scoring, quiz_outcome in participant-state, leaderboards and own score.

| Method | Path                         | operationId                                 | Summary                                                |
| ------ | ---------------------------- | ------------------------------------------- | ------------------------------------------------------ |
| GET    | `/sessions/{id}/leaderboard` | [`leaderboard`](#get-sessionsidleaderboard) | Session leaderboard (all players, with participant_id) |
| GET    | `/sessions/{id}/my-score`    | [`myScore`](#get-sessionsidmy-score)        | Own points and rank in this session                    |

### 3. Reports (8 endpoints)

Session, program, trainer and company reports (the reason this app exists), plus walk-in review and linking.

| Method | Path                                                        | operationId                                                              | Summary                                                                                            |
| ------ | ----------------------------------------------------------- | ------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------- |
| POST   | `/programs/{id}/participants/{participantId}/link`          | [`linkWalkin`](#post-programsidparticipantsparticipantidlink)            | Link a walk-in to the registered participant they really are                                       |
| POST   | `/programs/{id}/participants/{participantId}/mark-reviewed` | [`markReviewed`](#post-programsidparticipantsparticipantidmark-reviewed) | Clear a walk-in's needs_review flag and keep them as a separate walk-in                            |
| GET    | `/sessions/{id}/report`                                     | [`sessionReport`](#get-sessionsidreport)                                 | Full session report with every answer against the participant                                      |
| GET    | `/programs/{id}/report`                                     | [`programReport`](#get-programsidreport)                                 | Program report: trainer feedback summary, quiz totals across all quiz sessions, open ended answers |
| GET    | `/trainers/{id}/report`                                     | [`trainerReport`](#get-trainersidreport)                                 | Trainer scores across programs over time (no participant names)                                    |
| POST   | `/trainers/{id}/view-link`                                  | [`createTrainerViewLink`](#post-trainersidview-link)                     | Create the trainer's read-only link (replaces the previous one)                                    |
| GET    | `/trainer-view/report`                                      | [`trainerViewReport`](#get-trainer-viewreport)                           | The trainer's own report, opened through their read-only link                                      |
| GET    | `/companies/{id}/report`                                    | [`companyReport`](#get-companiesidreport)                                | Summary for the client company. ?include_names=true adds participant names.                        |

### 4. Later (21 endpoints)

Deck editor and image upload (until then, templates come from db/seed-templates.sql), Q&A, moderation, deletes, reopening sessions and admin user management.

| Method | Path                         | operationId                                        | Summary                                                                                |
| ------ | ---------------------------- | -------------------------------------------------- | -------------------------------------------------------------------------------------- |
| GET    | `/admin-users`               | [`listAdminUsers`](#get-admin-users)               | List admin users                                                                       |
| POST   | `/admin-users`               | [`createAdminUser`](#post-admin-users)             | Create an admin user                                                                   |
| PATCH  | `/admin-users/{id}`          | [`updateAdminUser`](#patch-admin-usersid)          | Update role, name, active flag or reset password                                       |
| DELETE | `/companies/{id}`            | [`deleteCompany`](#delete-companiesid)             | Delete a company (only if it has no programs)                                          |
| DELETE | `/trainers/{id}`             | [`deleteTrainer`](#delete-trainersid)              | Delete a trainer (only if not assigned to any program)                                 |
| DELETE | `/programs/{id}`             | [`deleteProgram`](#delete-programsid)              | Delete a program (only if it has no sessions with responses)                           |
| POST   | `/decks`                     | [`createDeck`](#post-decks)                        | Create an empty deck or template                                                       |
| PATCH  | `/decks/{id}`                | [`updateDeck`](#patch-decksid)                     | Update deck title, description, theme                                                  |
| DELETE | `/decks/{id}`                | [`deleteDeck`](#delete-decksid)                    | Delete a deck                                                                          |
| POST   | `/decks/{id}/duplicate`      | [`duplicateDeck`](#post-decksidduplicate)          | Copy a deck with all slides and options                                                |
| POST   | `/decks/{id}/slides`         | [`createSlide`](#post-decksidslides)               | Add a slide with default settings and options for its type                             |
| PATCH  | `/slides/{id}`               | [`updateSlide`](#patch-slidesid)                   | Update a slide (autosave). Options, when sent, replace the list.                       |
| DELETE | `/slides/{id}`               | [`deleteSlide`](#delete-slidesid)                  | Delete a slide                                                                         |
| POST   | `/slides/{id}/duplicate`     | [`duplicateSlide`](#post-slidesidduplicate)        | Duplicate a slide right after itself                                                   |
| PUT    | `/decks/{id}/slides/order`   | [`reorderSlides`](#put-decksidslidesorder)         | Set slide order. Must contain every slide id of the deck exactly once.                 |
| POST   | `/media`                     | [`uploadMedia`](#post-media)                       | Upload an image (multipart/form-data, field `file`, max 5 MB)                          |
| POST   | `/sessions/{id}/reopen`      | [`reopenSession`](#post-sessionsidreopen)          | Reopen a closed session (closed → live). Gets a new join code if its old one is taken. |
| PATCH  | `/qna/{id}`                  | [`moderateQna`](#patch-qnaid)                      | Q&A moderation: approve (visible), mark answered, hide                                 |
| PATCH  | `/responses/{id}/moderation` | [`moderateResponse`](#patch-responsesidmoderation) | Open ended moderation: approve or reject an answer                                     |
| POST   | `/sessions/{id}/qna`         | [`createQna`](#post-sessionsidqna)                 | Ask a question on a Q&A slide                                                          |
| POST   | `/qna/{id}/upvote`           | [`upvoteQna`](#post-qnaidupvote)                   | Toggle own upvote on a question                                                        |

## Conventions

- **Base URL**: everything below is relative to `NEXT_PUBLIC_API_BASE_URL` (for example `https://api.example.org/v1`). The mock uses `/api/mock`.
- **JSON** in and out (`Content-Type: application/json`), except `POST /media` (multipart).
- **Ids** are UUIDs. **Timestamps** are ISO 8601 in UTC (`2026-12-12T09:30:00.000Z`). **Dates** (program start/end) are `YYYY-MM-DD` in IST.
- **Nullable vs optional**: response fields are always present; "nullable" means the value can be `null`. In PATCH bodies, omitted fields are left unchanged.
- **Lists** that can grow large are paginated: `?page=1&page_size=50` → `{ items, total, page, page_size }`.
- **CORS**: allow the frontend origin(s), the `Authorization`, `X-Participant-Token`, `X-Trainer-Token` and `Content-Type` headers.

## Authentication

| Kind                | Header                                                       | Used by                                                                                                                              |
| ------------------- | ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------ |
| Admin               | `Authorization: Bearer <token>` from `POST /auth/login`      | Admin screens, presenter                                                                                                             |
| Participant         | `X-Participant-Token: <token>`                               | Phones. Token from the WhatsApp link (`/p/{token}`) or from `POST /join`. **Never** in a query string.                               |
| Trainer link        | `X-Trainer-Token: <token>`                                   | The trainer's read-only page (`/t/{token}`). Not a login: it opens that trainer's combined scores only. **Never** in a query string. |
| Registration portal | `X-Api-Key: <portal key>` (an admin Bearer token also works) | Portal server: participant sync and link list                                                                                        |
| Public              | none                                                         | `POST /auth/login`, `POST /join`                                                                                                     |

Admin roles: `super_admin` (everything, including admin users), `admin` (everything except admin users and deleting programs), `presenter` (read, run sessions, see live results). Each endpoint lists the roles allowed.

## Errors

Every error has this shape and an HTTP status that matches the code:

```json
{
  "error": {
    "code": "SESSION_CLOSED",
    "message": "This session has ended.",
    "details": {}
  }
}
```

`message` is shown to users as is, so keep it plain. `details.fields` is present for `VALIDATION_ERROR` (one entry per invalid field, `path` like `trainers.0.trainer_id`); `details.retry_after_sec` for `RATE_LIMITED`.

| Code                     | HTTP | Default message                                                                       |
| ------------------------ | ---- | ------------------------------------------------------------------------------------- |
| `VALIDATION_ERROR`       | 400  | Some of the information sent is not valid.                                            |
| `UNAUTHORIZED`           | 401  | Please sign in again.                                                                 |
| `FORBIDDEN`              | 403  | You do not have permission to do this.                                                |
| `NOT_FOUND`              | 404  | We could not find what you were looking for.                                          |
| `CONFLICT`               | 409  | This was changed by someone else. Please refresh and try again.                       |
| `RATE_LIMITED`           | 429  | Too many attempts. Please wait a minute and try again.                                |
| `INTERNAL_ERROR`         | 500  | Something went wrong on our side. Please try again.                                   |
| `NOT_IMPLEMENTED`        | 501  | This feature is not available yet.                                                    |
| `INVALID_CREDENTIALS`    | 401  | Email or password is incorrect.                                                       |
| `ACCOUNT_DISABLED`       | 403  | This account has been disabled.                                                       |
| `PORTAL_KEY_INVALID`     | 401  | The registration portal API key is missing or wrong.                                  |
| `TOKEN_MISSING`          | 401  | This link is incomplete.                                                              |
| `TOKEN_INVALID`          | 401  | This link is not valid.                                                               |
| `TOKEN_EXPIRED`          | 401  | This link has expired.                                                                |
| `TOKEN_REVOKED`          | 401  | This link is no longer active. A new link may have been sent to you.                  |
| `NOT_IN_PROGRAM`         | 403  | This session belongs to a different program.                                          |
| `JOIN_CODE_INVALID`      | 404  | No open session uses this code. Please check the code.                                |
| `MOBILE_INVALID`         | 400  | Please enter a valid 10 digit mobile number.                                          |
| `MOBILE_NOT_REGISTERED`  | 403  | This mobile number is not registered for this program. Please contact the MCCIA team. |
| `SESSION_NOT_LIVE`       | 409  | This session has not started yet.                                                     |
| `SESSION_NOT_OPEN_YET`   | 409  | This session opens later.                                                             |
| `SESSION_CLOSED`         | 409  | This session has ended.                                                               |
| `SESSION_ALREADY_LIVE`   | 409  | This session is already live.                                                         |
| `SLIDE_NOT_FOUND`        | 404  | This question is not part of the session.                                             |
| `SLIDE_NOT_ACTIVE`       | 409  | The presenter has moved to another slide.                                             |
| `SLIDE_NOT_INTERACTIVE`  | 400  | This slide does not take answers.                                                     |
| `VOTING_LOCKED`          | 409  | Voting is closed for this question.                                                   |
| `ANSWER_LOCKED`          | 409  | Your answer has already been saved and cannot be changed.                             |
| `INVALID_ANSWER`         | 400  | This answer is not valid for this question.                                           |
| `QUIZ_NOT_STARTED`       | 409  | Wait for the presenter to start this question.                                        |
| `QUIZ_TIME_UP`           | 409  | Time is up for this question.                                                         |
| `QNA_LIMIT_REACHED`      | 409  | You have reached the question limit for this slide.                                   |
| `TEMPLATE_READ_ONLY`     | 409  | Templates in use cannot be changed this way. Duplicate it first.                      |
| `DECK_HAS_SESSIONS`      | 409  | This deck is used by a session and cannot be deleted.                                 |
| `UPLOAD_TOO_LARGE`       | 413  | The file is too large. The limit is 5 MB.                                             |
| `UNSUPPORTED_MEDIA_TYPE` | 415  | Only JPG, PNG, WEBP, GIF and SVG images can be uploaded.                              |
| `EVENTS_NOT_CONFIGURED`  | 503  | The address of the MCCIA events system has not been set yet.                          |
| `EVENTS_API_FAILED`      | 502  | The MCCIA events system did not answer correctly. Please try again later.             |

Every admin endpoint can also return `UNAUTHORIZED` and `FORBIDDEN`; every participant endpoint the `TOKEN_*` codes and `RATE_LIMITED`; every endpoint with a body or query `VALIDATION_ERROR`; and every endpoint `INTERNAL_ERROR`. These are not repeated below.

## Endpoints

| Method | Path                                                           | Auth                                  | Summary                                                                                                                      |
| ------ | -------------------------------------------------------------- | ------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| POST   | `/auth/login`                                                  | public                                | Admin sign in with email and password                                                                                        |
| GET    | `/auth/me`                                                     | admin (super_admin, admin, presenter) | Current admin user                                                                                                           |
| POST   | `/auth/logout`                                                 | admin (super_admin, admin, presenter) | Invalidate the current bearer token                                                                                          |
| GET    | `/admin-users`                                                 | admin (super_admin)                   | List admin users                                                                                                             |
| POST   | `/admin-users`                                                 | admin (super_admin)                   | Create an admin user                                                                                                         |
| PATCH  | `/admin-users/{id}`                                            | admin (super_admin)                   | Update role, name, active flag or reset password                                                                             |
| GET    | `/dashboard`                                                   | admin (super_admin, admin, presenter) | Admin dashboard: live and upcoming sessions, recent programs, quick stats                                                    |
| GET    | `/companies`                                                   | admin (super_admin, admin, presenter) | List companies                                                                                                               |
| GET    | `/companies/{id}`                                              | admin (super_admin, admin, presenter) | Get a company                                                                                                                |
| POST   | `/companies`                                                   | admin (super_admin, admin)            | Create a company                                                                                                             |
| PATCH  | `/companies/{id}`                                              | admin (super_admin, admin)            | Update a company                                                                                                             |
| DELETE | `/companies/{id}`                                              | admin (super_admin, admin)            | Delete a company (only if it has no programs)                                                                                |
| GET    | `/trainers`                                                    | admin (super_admin, admin, presenter) | List trainers with average rating                                                                                            |
| GET    | `/trainers/{id}`                                               | admin (super_admin, admin, presenter) | Get a trainer                                                                                                                |
| POST   | `/trainers`                                                    | admin (super_admin, admin)            | Create a trainer                                                                                                             |
| PATCH  | `/trainers/{id}`                                               | admin (super_admin, admin)            | Update a trainer                                                                                                             |
| DELETE | `/trainers/{id}`                                               | admin (super_admin, admin)            | Delete a trainer (only if not assigned to any program)                                                                       |
| GET    | `/programs`                                                    | admin (super_admin, admin, presenter) | List programs (filter by company, trainer, date, status)                                                                     |
| GET    | `/programs/{id}`                                               | admin (super_admin, admin, presenter) | Get a program                                                                                                                |
| GET    | `/external-programs/{externalId}`                              | portal                                | Find a program by the registration portal's program id (programs.external_program_id)                                        |
| POST   | `/programs`                                                    | admin (super_admin, admin)            | Create a program                                                                                                             |
| PATCH  | `/programs/{id}`                                               | admin (super_admin, admin)            | Update a program. `trainers`, when sent, replaces the list.                                                                  |
| DELETE | `/programs/{id}`                                               | admin (super_admin)                   | Delete a program (only if it has no sessions with responses)                                                                 |
| GET    | `/programs/{id}/participants`                                  | admin (super_admin, admin, presenter) | Participants enrolled in a program, with link status and personalised link                                                   |
| POST   | `/programs/{id}/participants/sync`                             | portal                                | Registration portal pushes or updates participants (upsert)                                                                  |
| GET    | `/programs/{id}/links`                                         | portal                                | All personalised links for a program (the portal sends these on WhatsApp)                                                    |
| POST   | `/programs/{id}/links/mark-sent`                               | portal                                | Portal reports which links were sent on WhatsApp (sets link_sent_at)                                                         |
| POST   | `/programs/{id}/participants/{participantId}/regenerate-token` | admin (super_admin, admin)            | Revoke the current link and create a new one                                                                                 |
| POST   | `/programs/{id}/participants/{participantId}/link`             | admin (super_admin, admin)            | Link a walk-in to the registered participant they really are                                                                 |
| POST   | `/programs/{id}/participants/{participantId}/mark-reviewed`    | admin (super_admin, admin)            | Clear a walk-in's needs_review flag and keep them as a separate walk-in                                                      |
| GET    | `/decks`                                                       | admin (super_admin, admin, presenter) | List decks. ?template=true for the templates library.                                                                        |
| POST   | `/decks`                                                       | admin (super_admin, admin)            | Create an empty deck or template                                                                                             |
| GET    | `/decks/{id}`                                                  | admin (super_admin, admin, presenter) | Deck with all slides and options (admin view, includes correct answers and speaker notes)                                    |
| PATCH  | `/decks/{id}`                                                  | admin (super_admin, admin)            | Update deck title, description, theme                                                                                        |
| DELETE | `/decks/{id}`                                                  | admin (super_admin, admin)            | Delete a deck                                                                                                                |
| POST   | `/decks/{id}/duplicate`                                        | admin (super_admin, admin)            | Copy a deck with all slides and options                                                                                      |
| POST   | `/decks/{id}/slides`                                           | admin (super_admin, admin)            | Add a slide with default settings and options for its type                                                                   |
| PATCH  | `/slides/{id}`                                                 | admin (super_admin, admin)            | Update a slide (autosave). Options, when sent, replace the list.                                                             |
| DELETE | `/slides/{id}`                                                 | admin (super_admin, admin)            | Delete a slide                                                                                                               |
| POST   | `/slides/{id}/duplicate`                                       | admin (super_admin, admin)            | Duplicate a slide right after itself                                                                                         |
| PUT    | `/decks/{id}/slides/order`                                     | admin (super_admin, admin)            | Set slide order. Must contain every slide id of the deck exactly once.                                                       |
| POST   | `/media`                                                       | admin (super_admin, admin)            | Upload an image (multipart/form-data, field `file`, max 5 MB)                                                                |
| GET    | `/programs/{id}/sessions`                                      | admin (super_admin, admin, presenter) | Sessions of a program                                                                                                        |
| POST   | `/programs/{id}/sessions`                                      | admin (super_admin, admin)            | Create a session from a template. The deck is COPIED for the session.                                                        |
| GET    | `/sessions/{id}`                                               | admin (super_admin, admin, presenter) | Get a session                                                                                                                |
| PATCH  | `/sessions/{id}`                                               | admin (super_admin, admin)            | Update session setup (pace mode, walk-ins, open and close time)                                                              |
| POST   | `/sessions/{id}/start`                                         | admin (super_admin, admin, presenter) | Go live (draft → live). Sets started_at and current slide = first slide.                                                     |
| POST   | `/sessions/{id}/end`                                           | admin (super_admin, admin, presenter) | Close the session (live → closed). Sets ended_at.                                                                            |
| POST   | `/sessions/{id}/reopen`                                        | admin (super_admin, admin)            | Reopen a closed session (closed → live). Gets a new join code if its old one is taken.                                       |
| POST   | `/sessions/{id}/control`                                       | admin (super_admin, admin, presenter) | Presenter actions: goto_slide, show_results, hide_results, lock, unlock, start_quiz, end_quiz, reset_slide                   |
| GET    | `/sessions/{id}/live`                                          | admin (super_admin, admin, presenter) | Presenter live state (polled every 1.5 s by the poll driver). Includes server_now.                                           |
| GET    | `/sessions/{id}/slides/{slideId}/results`                      | admin (super_admin, admin, presenter) | Combined results of one slide                                                                                                |
| GET    | `/sessions/{id}/slides/{slideId}/responders`                   | admin (super_admin, admin, presenter) | Who responded and who has not (names). Presenter laptop view only, never the projector.                                      |
| GET    | `/sessions/{id}/leaderboard`                                   | admin (super_admin, admin, presenter) | Session leaderboard (all players, with participant_id)                                                                       |
| PATCH  | `/qna/{id}`                                                    | admin (super_admin, admin, presenter) | Q&A moderation: approve (visible), mark answered, hide                                                                       |
| PATCH  | `/responses/{id}/moderation`                                   | admin (super_admin, admin, presenter) | Open ended moderation: approve or reject an answer                                                                           |
| GET    | `/events/sync`                                                 | admin (super_admin, admin, presenter) | Where the events sync stands: is an address set, when did it last run, what did it change                                    |
| POST   | `/events/sync`                                                 | admin (super_admin, admin)            | Fetch the events of the MCCIA website now and create or update programs from them                                            |
| GET    | `/programs/{id}/event-feedback`                                | admin (super_admin, admin)            | The feedback form published for the program's MCCIA event (form is null until published)                                     |
| PUT    | `/programs/{id}/event-feedback`                                | admin (super_admin, admin)            | Publish (or update) the emailed feedback form from a template                                                                |
| GET    | `/event-feedback/{eventId}/form`                               | public                                | The questions of an event's feedback form (public)                                                                           |
| GET    | `/event-feedback/{eventId}/screen`                             | admin (super_admin, admin, presenter) | The live counter of an event's emailed feedback (for the main screen and the presenter)                                      |
| POST   | `/event-feedback/{eventId}/screen/reset`                       | admin (super_admin, admin)            | Start the counter of an event again from zero (for example after testing)                                                    |
| GET    | `/sessions/{id}/report`                                        | admin (super_admin, admin)            | Full session report with every answer against the participant                                                                |
| GET    | `/programs/{id}/report`                                        | admin (super_admin, admin)            | Program report: trainer feedback summary, quiz totals across all quiz sessions, open ended answers                           |
| GET    | `/trainers/{id}/report`                                        | admin (super_admin, admin)            | Trainer scores across programs over time (no participant names)                                                              |
| POST   | `/trainers/{id}/view-link`                                     | admin (super_admin, admin)            | Create the trainer's read-only link (replaces the previous one)                                                              |
| GET    | `/trainer-view/report`                                         | trainer                               | The trainer's own report, opened through their read-only link                                                                |
| GET    | `/companies/{id}/report`                                       | admin (super_admin, admin)            | Summary for the client company. ?include_names=true adds participant names.                                                  |
| GET    | `/me`                                                          | participant                           | Who am I: participant, program and its sessions. Sets first_opened_at the first time.                                        |
| POST   | `/join`                                                        | public                                | Backup entry with the 6-digit join code + mobile + name. Returns a token.                                                    |
| POST   | `/me/report-wrong-person`                                      | participant                           | 'Not you?' — logs a wrong-link report for the admin                                                                          |
| GET    | `/sessions/{id}/participant-state`                             | participant                           | Phone state: current slide (presenter pace) or all slides (audience pace), own answers, server_now. Polled every 1.5 to 2 s. |
| POST   | `/sessions/{id}/responses`                                     | participant                           | Save an answer (one per participant per slide; feedback can be changed if the slide allows)                                  |
| POST   | `/sessions/{id}/progress`                                      | participant                           | Self-paced: remember the slide the participant is on (for resume)                                                            |
| POST   | `/sessions/{id}/complete`                                      | participant                           | Self-paced: 'Submit feedback' pressed. Checks required slides.                                                               |
| GET    | `/sessions/{id}/my-score`                                      | participant                           | Own points and rank in this session                                                                                          |
| POST   | `/sessions/{id}/qna`                                           | participant                           | Ask a question on a Q&A slide                                                                                                |
| POST   | `/qna/{id}/upvote`                                             | participant                           | Toggle own upvote on a question                                                                                              |

### Auth

#### `POST /auth/login`

Admin sign in with email and password. Returns a bearer token. Kept behind one module in the frontend so it can later move to MCCIA App Hub single sign-on (same Zoho email).

- **Auth**: Public (no auth)
- **operationId**: `login` · mock from phase 1
- **Body**: [`LoginRequest`](#loginrequest)
- **Response 200**: [`LoginResponse`](#loginresponse)
- **Errors**: `INVALID_CREDENTIALS`, `ACCOUNT_DISABLED`, `RATE_LIMITED`

Request example:

```json
{
  "email": "admin@mccia.test",
  "password": "pulse-admin-1"
}
```

Response example:

```json
{
  "token": "fqRdX7KPZcIUVBfEkLXkBLZyIS-ApehXH8uUcQtRKP4",
  "expires_at": "2026-12-01T17:30:00.000Z",
  "user": {
    "id": "ece677b1-9c9f-48a5-a71a-26317ecb596c",
    "name": "CBP Admin",
    "email": "admin@mccia.test",
    "role": "super_admin",
    "is_active": true,
    "created_at": "2026-12-01T05:30:00.000Z"
  }
}
```

#### `GET /auth/me`

Current admin user.

- **Auth**: Admin: `Authorization: Bearer <token>`. Roles: `super_admin`, `admin`, `presenter`
- **operationId**: `me_admin` · mock from phase 1
- **Response 200**: [`AdminUser`](#adminuser)

Response example:

```json
{
  "id": "ece677b1-9c9f-48a5-a71a-26317ecb596c",
  "name": "CBP Admin",
  "email": "admin@mccia.test",
  "role": "super_admin",
  "is_active": true,
  "created_at": "2026-12-01T05:30:00.000Z"
}
```

#### `POST /auth/logout`

Invalidate the current bearer token.

- **Auth**: Admin: `Authorization: Bearer <token>`. Roles: `super_admin`, `admin`, `presenter`
- **operationId**: `logout` · mock from phase 1
- **Response 200**: [`Ok`](#ok)

Response example:

```json
{
  "ok": true
}
```

### Admin users

#### `GET /admin-users`

List admin users.

- **Auth**: Admin: `Authorization: Bearer <token>`. Roles: `super_admin`
- **operationId**: `listAdminUsers` · mock from phase 2
- **Response 200**: [`AdminUserList`](#adminuserlist)

#### `POST /admin-users`

Create an admin user.

- **Auth**: Admin: `Authorization: Bearer <token>`. Roles: `super_admin`
- **operationId**: `createAdminUser` · mock from phase 2
- **Body**: [`AdminUserInput`](#adminuserinput)
- **Response 201**: [`AdminUser`](#adminuser)
- **Errors**: `CONFLICT`

#### `PATCH /admin-users/{id}`

Update role, name, active flag or reset password.

- **Auth**: Admin: `Authorization: Bearer <token>`. Roles: `super_admin`
- **operationId**: `updateAdminUser` · mock from phase 2
- **Body**: [`UpdateAdminUserRequest`](#updateadminuserrequest)
- **Response 200**: [`AdminUser`](#adminuser)
- **Errors**: `NOT_FOUND`, `CONFLICT`

### Dashboard

#### `GET /dashboard`

Admin dashboard: live and upcoming sessions, recent programs, quick stats.

- **Auth**: Admin: `Authorization: Bearer <token>`. Roles: `super_admin`, `admin`, `presenter`
- **operationId**: `dashboard` · mock from phase 1
- **Response 200**: [`DashboardStats`](#dashboardstats)

Response example:

```json
{
  "programs_this_month": 1,
  "average_trainer_rating": 4.25,
  "response_rate": 0.844,
  "live_sessions": [],
  "upcoming_sessions": [
    {
      "session": {
        "id": "16da5bfd-ad3f-4175-ae57-2da15aaea551",
        "program_id": "81c1468f-5967-4c8d-accb-9f5de3087108",
        "deck_id": "05cee685-6964-4102-a018-4760faa425bd",
        "source_template_id": "a97b5f98-bedc-43cf-ad13-b243f61bbbc6",
        "title": "Day 1 Feedback",
        "join_code": "886026",
        "pace_mode": "audience",
        "status": "draft",
        "current_slide_id": null,
        "results_hidden": false,
        "allow_walkins": false,
        "show_join_strip": true,
        "opens_at": null,
        "closes_at": null,
        "started_at": null,
        "ended_at": null,
        "created_by": "ece677b1-9c9f-48a5-a71a-26317ecb596c",
        "created_at": "2026-12-01T05:30:00.000Z",
        "slide_count": 5,
        "participant_count": 0,
        "completed_count": 0
      },
      "program_title": "Effective Communication",
      "company_name": "ABC Pvt Ltd"
    },
    {
      "session": {
        "id": "0e363056-e22c-4800-abee-50a10c0ad017",
        "program_id": "81c1468f-5967-4c8d-accb-9f5de3087108",
        "deck_id": "1933e482-84c9-41db-a8aa-6e76ae0eb615",
        "source_template_id": "fe0d7394-9836-426c-a43f-8aedb306b069",
        "title": "Final Quiz",
        "join_code": "982152",
        "pace_mode": "presenter",
        "status": "draft",
        "current_slide_id": null,
        "results_hidden": false,
        "allow_walkins": true,
        "show_join_strip": true,
        "opens_at": null,
        "closes_at": null,
        "started_at": null,
        "ended_at": null,
        "created_by": "ece677b1-9c9f-48a5-a71a-26317ecb596c",
        "created_at": "2026-12-01T05:30:00.000Z",
        "slide_count": 10,
        "participant_count": 0,
        "completed_count": 0
      },
      "program_title": "Effective Communication",
      "company_name": "ABC Pvt Ltd"
    }
  ],
  "recent_programs": [
    {
      "id": "81c1468f-5967-4c8d-accb-9f5de3087108",
      "external_program_id": "2868",
      "title": "Effective Communication",
      "company_id": "6b9eaf03-ccb3-4023-a7ac-f0f741ec65ae",
      "company": {
        "id": "6b9eaf03-ccb3-4023-a7ac-f0f741ec65ae",
        "name": "ABC Pvt Ltd",
        "logo_url": null
      },
      "start_date": "2026-12-12",
      "end_date": "2026-12-13",
      "venue": "MCCIA Trade Tower, Senapati Bapat Road, Pune",
      "delivery_mode": "in_person",
      "status": "scheduled",
      "show_client_logo": true,
      "trainers": [
        {
          "trainer_id": "874f516c-8c2b-4e2d-ae0f-58309d947fc8",
          "name": "Dr. Kavita Rane",
          "role": "lead"
        }
      ],
      "participant_count": 30,
      "session_count": 2,
      "feedback_form": {
        "title": "Standard CBP Trainer Feedback",
        "question_count": 5,
        "source_deck_id": "a97b5f98-bedc-43cf-ad13-b243f61bbbc6"
      },
      "created_by": "ece677b1-9c9f-48a5-a71a-26317ecb596c",
      "created_at": "2026-12-01T05:30:00.000Z"
    },
    {
      "id": "3fe6e9ee-f868-4d7d-a293-85e438c0a32a",
      "external_program_id": "2871",
      "title": "Leadership Essentials for First-Time Managers",
      "company_id": "35ea0f2d-d7ab-478b-a6e8-c12037ebf9df",
      "company": {
        "id": "35ea0f2d-d7ab-478b-a6e8-c12037ebf9df",
        "name": "Sahyadri Auto Components Ltd",
        "logo_url": null
      },
      "start_date": "2026-11-16",
      "end_date": "2026-11-17",
      "venue": "MCCIA Trade Tower, Senapati Bapat Road, Pune",
      "delivery_mode": "in_person",
      "status": "completed",
      "show_client_logo": true,
      "trainers": [
        {
          "trainer_id": "27ca66d2-1fe0-4b78-a934-2ae29e256bc2",
          "name": "Sameer Wagh",
          "role": "lead"
        },
        {
          "trainer_id": "e9a9fc35-fb5b-478c-aff1-6e8ff6d0e9c8",
          "name": "Farah Sayed",
          "role": "co_trainer"
        }
      ],
      "participant_count": 32,
      "session_count": 2,
      "feedback_form": {
        "title": "Standard CBP Trainer Feedback",
        "question_count": 5,
        "source_deck_id": "a97b5f98-bedc-43cf-ad13-b243f61bbbc6"
      },
      "created_by": "ece677b1-9c9f-48a5-a71a-26317ecb596c",
      "created_at": "2026-12-01T05:30:00.000Z"
    }
  ]
}
```

### Companies

#### `GET /companies`

List companies.

- **Auth**: Admin: `Authorization: Bearer <token>`. Roles: `super_admin`, `admin`, `presenter`
- **operationId**: `listCompanies` · mock from phase 1
- **Query**: `q`, `page`, `page_size`
- **Response 200**: [`CompanyList`](#companylist)

Response example:

```json
{
  "items": [
    {
      "id": "6b9eaf03-ccb3-4023-a7ac-f0f741ec65ae",
      "name": "ABC Pvt Ltd",
      "industry": "Manufacturing",
      "city": "Pune",
      "contact_name": "Meera Kulkarni",
      "contact_email": "hr@abc-pvt.test",
      "contact_phone": "9822000001",
      "logo_url": null,
      "created_at": "2026-12-01T05:30:00.000Z",
      "program_count": 1
    },
    {
      "id": "35ea0f2d-d7ab-478b-a6e8-c12037ebf9df",
      "name": "Sahyadri Auto Components Ltd",
      "industry": "Automotive",
      "city": "Chakan",
      "contact_name": "Anil Bhosale",
      "contact_email": "training@sahyadri-auto.test",
      "contact_phone": "9822000002",
      "logo_url": null,
      "created_at": "2026-12-01T05:30:00.000Z",
      "program_count": 1
    }
  ],
  "total": 2,
  "page": 1,
  "page_size": 50
}
```

#### `GET /companies/{id}`

Get a company.

- **Auth**: Admin: `Authorization: Bearer <token>`. Roles: `super_admin`, `admin`, `presenter`
- **operationId**: `getCompany` · mock from phase 1
- **Response 200**: [`Company`](#company)
- **Errors**: `NOT_FOUND`

Response example:

```json
{
  "id": "6b9eaf03-ccb3-4023-a7ac-f0f741ec65ae",
  "name": "ABC Pvt Ltd",
  "industry": "Manufacturing",
  "city": "Pune",
  "contact_name": "Meera Kulkarni",
  "contact_email": "hr@abc-pvt.test",
  "contact_phone": "9822000001",
  "logo_url": null,
  "created_at": "2026-12-01T05:30:00.000Z",
  "program_count": 1
}
```

#### `POST /companies`

Create a company.

- **Auth**: Admin: `Authorization: Bearer <token>`. Roles: `super_admin`, `admin`
- **operationId**: `createCompany` · mock from phase 1
- **Body**: [`CompanyInput`](#companyinput)
- **Response 201**: [`Company`](#company)
- **Errors**: `CONFLICT`

Request example:

```json
{
  "name": "Deccan Precision Tools Pvt Ltd",
  "industry": "Engineering",
  "city": "Pune",
  "contact_name": "Rohit Apte",
  "contact_email": "hr@deccan-tools.test",
  "contact_phone": "9822000010"
}
```

Response example:

```json
{
  "id": "76421ae4-f880-444a-a3b8-23987c36e7f2",
  "name": "Deccan Precision Tools Pvt Ltd",
  "industry": "Engineering",
  "city": "Pune",
  "contact_name": "Rohit Apte",
  "contact_email": "hr@deccan-tools.test",
  "contact_phone": "9822000010",
  "logo_url": null,
  "created_at": "2026-12-01T05:30:00.000Z",
  "program_count": 0
}
```

#### `PATCH /companies/{id}`

Update a company.

- **Auth**: Admin: `Authorization: Bearer <token>`. Roles: `super_admin`, `admin`
- **operationId**: `updateCompany` · mock from phase 1
- **Body**: [`UpdateCompanyRequest`](#updatecompanyrequest)
- **Response 200**: [`Company`](#company)
- **Errors**: `NOT_FOUND`, `CONFLICT`

Request example:

```json
{
  "city": "Pimpri-Chinchwad"
}
```

Response example:

```json
{
  "id": "6b9eaf03-ccb3-4023-a7ac-f0f741ec65ae",
  "name": "ABC Pvt Ltd",
  "industry": "Manufacturing",
  "city": "Pimpri-Chinchwad",
  "contact_name": "Meera Kulkarni",
  "contact_email": "hr@abc-pvt.test",
  "contact_phone": "9822000001",
  "logo_url": null,
  "created_at": "2026-12-01T05:30:00.000Z",
  "program_count": 1
}
```

#### `DELETE /companies/{id}`

Delete a company (only if it has no programs).

- **Auth**: Admin: `Authorization: Bearer <token>`. Roles: `super_admin`, `admin`
- **operationId**: `deleteCompany` · mock from phase 1
- **Response 200**: [`Ok`](#ok)
- **Errors**: `NOT_FOUND`, `CONFLICT`

### Trainers

#### `GET /trainers`

List trainers with average rating.

- **Auth**: Admin: `Authorization: Bearer <token>`. Roles: `super_admin`, `admin`, `presenter`
- **operationId**: `listTrainers` · mock from phase 1
- **Query**: `q`, `page`, `page_size`
- **Response 200**: [`TrainerList`](#trainerlist)

Response example (long arrays shortened):

```json
{
  "items": [
    {
      "id": "874f516c-8c2b-4e2d-ae0f-58309d947fc8",
      "name": "Dr. Kavita Rane",
      "email": "kavita.rane@trainers.test",
      "phone": "9890000011",
      "organisation": "Rane Learning Studio",
      "expertise": ["Communication", "Presentation skills"],
      "created_at": "2026-12-01T05:30:00.000Z",
      "program_count": 1,
      "average_rating": null
    },
    {
      "id": "e9a9fc35-fb5b-478c-aff1-6e8ff6d0e9c8",
      "name": "Farah Sayed",
      "email": "farah.sayed@trainers.test",
      "phone": "9890000013",
      "organisation": "ClearPath Consulting",
      "expertise": ["Negotiation", "Customer service"],
      "created_at": "2026-12-01T05:30:00.000Z",
      "program_count": 1,
      "average_rating": 4.25
    }
  ],
  "total": 3,
  "page": 1,
  "page_size": 50
}
```

#### `GET /trainers/{id}`

Get a trainer.

- **Auth**: Admin: `Authorization: Bearer <token>`. Roles: `super_admin`, `admin`, `presenter`
- **operationId**: `getTrainer` · mock from phase 1
- **Response 200**: [`Trainer`](#trainer)
- **Errors**: `NOT_FOUND`

Response example:

```json
{
  "id": "874f516c-8c2b-4e2d-ae0f-58309d947fc8",
  "name": "Dr. Kavita Rane",
  "email": "kavita.rane@trainers.test",
  "phone": "9890000011",
  "organisation": "Rane Learning Studio",
  "expertise": ["Communication", "Presentation skills"],
  "created_at": "2026-12-01T05:30:00.000Z",
  "program_count": 1,
  "average_rating": null
}
```

#### `POST /trainers`

Create a trainer.

- **Auth**: Admin: `Authorization: Bearer <token>`. Roles: `super_admin`, `admin`
- **operationId**: `createTrainer` · mock from phase 1
- **Body**: [`TrainerInput`](#trainerinput)
- **Response 201**: [`Trainer`](#trainer)

Request example:

```json
{
  "name": "Nandini Gokhale",
  "email": "nandini@trainers.test",
  "organisation": "Independent",
  "expertise": ["Business writing"]
}
```

Response example:

```json
{
  "id": "8ee8bd06-ceaf-44ec-afe3-ae33e8782887",
  "name": "Nandini Gokhale",
  "email": "nandini@trainers.test",
  "phone": null,
  "organisation": "Independent",
  "expertise": ["Business writing"],
  "created_at": "2026-12-01T05:30:00.000Z",
  "program_count": 0,
  "average_rating": null
}
```

#### `PATCH /trainers/{id}`

Update a trainer.

- **Auth**: Admin: `Authorization: Bearer <token>`. Roles: `super_admin`, `admin`
- **operationId**: `updateTrainer` · mock from phase 1
- **Body**: [`UpdateTrainerRequest`](#updatetrainerrequest)
- **Response 200**: [`Trainer`](#trainer)
- **Errors**: `NOT_FOUND`

#### `DELETE /trainers/{id}`

Delete a trainer (only if not assigned to any program).

- **Auth**: Admin: `Authorization: Bearer <token>`. Roles: `super_admin`, `admin`
- **operationId**: `deleteTrainer` · mock from phase 1
- **Response 200**: [`Ok`](#ok)
- **Errors**: `NOT_FOUND`, `CONFLICT`

### Programs

#### `GET /programs`

List programs (filter by company, trainer, date, status).

- **Auth**: Admin: `Authorization: Bearer <token>`. Roles: `super_admin`, `admin`, `presenter`
- **operationId**: `listPrograms` · mock from phase 1
- **Query**: `company_id` (UUID), `trainer_id` (UUID), `status`, `from` (Programs starting on or after this date), `to` (Programs starting on or before this date), `q` (Search in title), `page`, `page_size`
- **Response 200**: [`ProgramList`](#programlist)

Response example:

```json
{
  "items": [
    {
      "id": "81c1468f-5967-4c8d-accb-9f5de3087108",
      "external_program_id": "2868",
      "title": "Effective Communication",
      "company_id": "6b9eaf03-ccb3-4023-a7ac-f0f741ec65ae",
      "company": {
        "id": "6b9eaf03-ccb3-4023-a7ac-f0f741ec65ae",
        "name": "ABC Pvt Ltd",
        "logo_url": null
      },
      "start_date": "2026-12-12",
      "end_date": "2026-12-13",
      "venue": "MCCIA Trade Tower, Senapati Bapat Road, Pune",
      "delivery_mode": "in_person",
      "status": "scheduled",
      "show_client_logo": true,
      "trainers": [
        {
          "trainer_id": "874f516c-8c2b-4e2d-ae0f-58309d947fc8",
          "name": "Dr. Kavita Rane",
          "role": "lead"
        }
      ],
      "participant_count": 30,
      "session_count": 2,
      "feedback_form": {
        "title": "Standard CBP Trainer Feedback",
        "question_count": 5,
        "source_deck_id": "a97b5f98-bedc-43cf-ad13-b243f61bbbc6"
      },
      "created_by": "ece677b1-9c9f-48a5-a71a-26317ecb596c",
      "created_at": "2026-12-01T05:30:00.000Z"
    }
  ],
  "total": 1,
  "page": 1,
  "page_size": 50
}
```

#### `GET /programs/{id}`

Get a program.

- **Auth**: Admin: `Authorization: Bearer <token>`. Roles: `super_admin`, `admin`, `presenter`
- **operationId**: `getProgram` · mock from phase 1
- **Response 200**: [`Program`](#program)
- **Errors**: `NOT_FOUND`

Response example:

```json
{
  "id": "81c1468f-5967-4c8d-accb-9f5de3087108",
  "external_program_id": "2868",
  "title": "Effective Communication",
  "company_id": "6b9eaf03-ccb3-4023-a7ac-f0f741ec65ae",
  "company": {
    "id": "6b9eaf03-ccb3-4023-a7ac-f0f741ec65ae",
    "name": "ABC Pvt Ltd",
    "logo_url": null
  },
  "start_date": "2026-12-12",
  "end_date": "2026-12-13",
  "venue": "MCCIA Trade Tower, Senapati Bapat Road, Pune",
  "delivery_mode": "in_person",
  "status": "scheduled",
  "show_client_logo": true,
  "trainers": [
    {
      "trainer_id": "874f516c-8c2b-4e2d-ae0f-58309d947fc8",
      "name": "Dr. Kavita Rane",
      "role": "lead"
    }
  ],
  "participant_count": 30,
  "session_count": 2,
  "feedback_form": {
    "title": "Standard CBP Trainer Feedback",
    "question_count": 5,
    "source_deck_id": "a97b5f98-bedc-43cf-ad13-b243f61bbbc6"
  },
  "created_by": "ece677b1-9c9f-48a5-a71a-26317ecb596c",
  "created_at": "2026-12-01T05:30:00.000Z"
}
```

#### `GET /external-programs/{externalId}`

Find a program by the registration portal's program id (programs.external_program_id).

- **Auth**: Registration portal: `X-Api-Key: <portal key>` (or an admin Bearer token, not presenter)
- **operationId**: `getProgramByExternalId` · mock from phase 1
- **Response 200**: [`Program`](#program)
- **Errors**: `NOT_FOUND`, `PORTAL_KEY_INVALID`

Response example:

```json
{
  "id": "81c1468f-5967-4c8d-accb-9f5de3087108",
  "external_program_id": "2868",
  "title": "Effective Communication",
  "company_id": "6b9eaf03-ccb3-4023-a7ac-f0f741ec65ae",
  "company": {
    "id": "6b9eaf03-ccb3-4023-a7ac-f0f741ec65ae",
    "name": "ABC Pvt Ltd",
    "logo_url": null
  },
  "start_date": "2026-12-12",
  "end_date": "2026-12-13",
  "venue": "MCCIA Trade Tower, Senapati Bapat Road, Pune",
  "delivery_mode": "in_person",
  "status": "scheduled",
  "show_client_logo": true,
  "trainers": [
    {
      "trainer_id": "874f516c-8c2b-4e2d-ae0f-58309d947fc8",
      "name": "Dr. Kavita Rane",
      "role": "lead"
    }
  ],
  "participant_count": 30,
  "session_count": 2,
  "feedback_form": {
    "title": "Standard CBP Trainer Feedback",
    "question_count": 5,
    "source_deck_id": "a97b5f98-bedc-43cf-ad13-b243f61bbbc6"
  },
  "created_by": "ece677b1-9c9f-48a5-a71a-26317ecb596c",
  "created_at": "2026-12-01T05:30:00.000Z"
}
```

#### `POST /programs`

Create a program.

- **Auth**: Admin: `Authorization: Bearer <token>`. Roles: `super_admin`, `admin`
- **operationId**: `createProgram` · mock from phase 1
- **Body**: [`ProgramInput`](#programinput)
- **Response 201**: [`Program`](#program)
- **Errors**: `NOT_FOUND`, `CONFLICT`

Request example:

```json
{
  "title": "Effective Communication",
  "company_id": "6b9eaf03-ccb3-4023-a7ac-f0f741ec65ae",
  "start_date": "2027-01-08",
  "end_date": "2027-01-09",
  "venue": "MCCIA Trade Tower, Pune",
  "delivery_mode": "in_person",
  "status": "scheduled",
  "show_client_logo": true,
  "external_program_id": "CBP-2027-007",
  "trainers": [
    {
      "trainer_id": "874f516c-8c2b-4e2d-ae0f-58309d947fc8",
      "role": "lead"
    }
  ]
}
```

Response example:

```json
{
  "id": "6424b579-b149-4440-ae99-29ffb90d0cd1",
  "external_program_id": "CBP-2027-007",
  "title": "Effective Communication",
  "company_id": "6b9eaf03-ccb3-4023-a7ac-f0f741ec65ae",
  "company": {
    "id": "6b9eaf03-ccb3-4023-a7ac-f0f741ec65ae",
    "name": "ABC Pvt Ltd",
    "logo_url": null
  },
  "start_date": "2027-01-08",
  "end_date": "2027-01-09",
  "venue": "MCCIA Trade Tower, Pune",
  "delivery_mode": "in_person",
  "status": "scheduled",
  "show_client_logo": true,
  "trainers": [
    {
      "trainer_id": "874f516c-8c2b-4e2d-ae0f-58309d947fc8",
      "name": "Dr. Kavita Rane",
      "role": "lead"
    }
  ],
  "participant_count": 0,
  "session_count": 0,
  "feedback_form": null,
  "created_by": "ece677b1-9c9f-48a5-a71a-26317ecb596c",
  "created_at": "2026-12-01T05:30:00.000Z"
}
```

#### `PATCH /programs/{id}`

Update a program. `trainers`, when sent, replaces the list.

- **Auth**: Admin: `Authorization: Bearer <token>`. Roles: `super_admin`, `admin`
- **operationId**: `updateProgram` · mock from phase 1
- **Body**: [`ProgramUpdateRequest`](#programupdaterequest)
- **Response 200**: [`Program`](#program)
- **Errors**: `NOT_FOUND`, `CONFLICT`

#### `DELETE /programs/{id}`

Delete a program (only if it has no sessions with responses).

- **Auth**: Admin: `Authorization: Bearer <token>`. Roles: `super_admin`
- **operationId**: `deleteProgram` · mock from phase 1
- **Response 200**: [`Ok`](#ok)
- **Errors**: `NOT_FOUND`, `CONFLICT`

### Participants

#### `GET /programs/{id}/participants`

Participants enrolled in a program, with link status and personalised link.

- **Auth**: Admin: `Authorization: Bearer <token>`. Roles: `super_admin`, `admin`, `presenter`
- **operationId**: `listProgramParticipants` · mock from phase 1
- **Query**: `q`
- **Response 200**: [`ProgramParticipantList`](#programparticipantlist)
- **Errors**: `NOT_FOUND`

Response example (long arrays shortened):

```json
{
  "items": [
    {
      "id": "7d93606f-75be-4fd4-a95f-6b8530f219d3",
      "program_id": "81c1468f-5967-4c8d-accb-9f5de3087108",
      "participant": {
        "id": "cf9d635a-0706-44f4-a3dd-e9103e67794d",
        "external_participant_id": null,
        "full_name": "Aditya Chavan",
        "mobile": "9689163099",
        "email": "aditya.chavan@abc-pvt.test",
        "company_id": "6b9eaf03-ccb3-4023-a7ac-f0f741ec65ae",
        "employee_code": "ABC1026",
        "department": "Production",
        "designation": "Manager",
        "source": "registration",
        "created_at": "2026-12-01T05:30:00.000Z"
      },
      "external_registration_id": "REG-118-026",
      "enrolment_source": "registration",
      "link_url": "https://pulse.example.org/p/_RiASCe5ED5qESlEV1S452e7FofLAZCCo26l5iJKFYE",
      "link_status": "not_sent",
      "token_expires_at": "2027-01-12T18:29:59.000Z",
      "token_revoked_at": null,
      "link_sent_at": null,
      "first_opened_at": null,
      "wrong_person_reported_at": null,
      "join_code_used_at": null,
      "needs_review": false,
      "review_reason": null,
      "linked_into_participant_id": null,
      "linked_at": null,
      "created_at": "2026-12-01T05:30:00.000Z"
    },
    {
      "id": "b1555a25-f23f-4c73-a099-c40909bba876",
      "program_id": "81c1468f-5967-4c8d-accb-9f5de3087108",
      "participant": {
        "id": "64d989fd-7214-4c0a-af9d-747fa61ff726",
        "external_participant_id": null,
        "full_name": "Akash Kapoor",
        "mobile": "9034005590",
        "email": "akash.kapoor@abc-pvt.test",
        "company_id": "6b9eaf03-ccb3-4023-a7ac-f0f741ec65ae",
        "employee_code": "ABC1021",
        "department": "HR",
        "designation": "Team Lead",
        "source": "registration",
        "created_at": "2026-12-01T05:30:00.000Z"
      },
      "external_registration_id": "REG-118-021",
      "enrolment_source": "registration",
      "link_url": "https://pulse.example.org/p/GaEdomv0XaaSwRhb9WXWcwrZnh-LlD1stFEmZ4E0wq0",
      "link_status": "sent",
      "token_expires_at": "2027-01-12T18:29:59.000Z",
      "token_revoked_at": null,
      "link_sent_at": "2026-12-01T05:30:00.000Z",
      "first_opened_at": null,
      "wrong_person_reported_at": null,
      "join_code_used_at": null,
      "needs_review": false,
      "review_reason": null,
      "linked_into_participant_id": null,
      "linked_at": null,
      "created_at": "2026-12-01T05:30:00.000Z"
    }
  ],
  "total": 30
}
```

#### `POST /programs/{id}/participants/sync`

Registration portal pushes or updates participants (upsert). Matching per row: external_participant_id (the portal's per-person id) → otherwise the same name and the same cleaned mobile already enrolled in THIS program (the same person listed again) → otherwise a new person. A mobile number alone never matches anyone, because several people can share one number. registration_id is only a group label. See REGISTRATION-PORTAL-INTEGRATION.md.

- **Auth**: Registration portal: `X-Api-Key: <portal key>` (or an admin Bearer token, not presenter)
- **operationId**: `syncProgramParticipants` · mock from phase 1
- **Body**: [`ParticipantSyncRequest`](#participantsyncrequest)
- **Response 200**: [`ParticipantSyncResponse`](#participantsyncresponse)
- **Errors**: `NOT_FOUND`, `PORTAL_KEY_INVALID`

Request example:

```json
{
  "participants": [
    {
      "registration_id": "REG-118-001",
      "full_name": "Vikram More",
      "mobile": "+91 97570 07613",
      "department": "Sales"
    },
    {
      "registration_id": "REG-118-031",
      "full_name": "Neha Joshi",
      "mobile": "098220 11223",
      "email": "neha.joshi@abc-pvt.test",
      "employee_code": "ABC1031",
      "department": "HR",
      "designation": "Executive"
    },
    {
      "registration_id": "REG-118-032",
      "full_name": "Ravi Kale",
      "mobile": "12345"
    }
  ],
  "remove_missing": false
}
```

Response example:

```json
{
  "created": 1,
  "updated": 1,
  "unchanged": 0,
  "removed": 0,
  "errors": [
    {
      "index": 2,
      "registration_id": "REG-118-032",
      "code": "MOBILE_INVALID",
      "message": "Mobile \"12345\" is not a valid 10 digit number"
    }
  ]
}
```

#### `GET /programs/{id}/links`

All personalised links for a program (the portal sends these on WhatsApp).

- **Auth**: Registration portal: `X-Api-Key: <portal key>` (or an admin Bearer token, not presenter)
- **operationId**: `listProgramLinks` · mock from phase 1
- **Response 200**: [`ParticipantLinkList`](#participantlinklist)
- **Errors**: `NOT_FOUND`, `PORTAL_KEY_INVALID`

Response example (long arrays shortened):

```json
{
  "program_id": "81c1468f-5967-4c8d-accb-9f5de3087108",
  "items": [
    {
      "program_participant_id": "ab90aa8c-64b9-4c17-a439-b782a2494833",
      "registration_id": "REG-118-001",
      "full_name": "Vikram More",
      "mobile": "9757007613",
      "link_url": "https://pulse.example.org/p/1untLFbzAWd1qS9pg3GWiYTeQ8dIAhEPekGdJ0Gc9ZE",
      "token_expires_at": "2027-01-12T18:29:59.000Z",
      "link_status": "sent"
    },
    {
      "program_participant_id": "2cd33f32-da52-4846-a116-4af596b00cb7",
      "registration_id": "REG-118-002",
      "full_name": "Neha Kulkarni",
      "mobile": "9675340243",
      "link_url": "https://pulse.example.org/p/44_hQpm8z9AtUqmnbUke-PmbzfVNsbNr_ZOJnBpiaow",
      "token_expires_at": "2027-01-12T18:29:59.000Z",
      "link_status": "sent"
    }
  ]
}
```

#### `POST /programs/{id}/links/mark-sent`

Portal reports which links were sent on WhatsApp (sets link_sent_at).

- **Auth**: Registration portal: `X-Api-Key: <portal key>` (or an admin Bearer token, not presenter)
- **operationId**: `markLinksSent` · mock from phase 1
- **Body**: [`MarkLinksSentRequest`](#marklinkssentrequest)
- **Response 200**: [`Ok`](#ok)
- **Errors**: `NOT_FOUND`, `PORTAL_KEY_INVALID`

Request example:

```json
{
  "program_participant_ids": ["ab90aa8c-64b9-4c17-a439-b782a2494833"],
  "sent_at": "2026-12-12T11:00:00.000Z"
}
```

Response example:

```json
{
  "ok": true
}
```

#### `POST /programs/{id}/participants/{participantId}/regenerate-token`

Revoke the current link and create a new one. participantId is the participants.id. The old token stops working immediately (TOKEN_REVOKED). Writes audit_log.

- **Auth**: Admin: `Authorization: Bearer <token>`. Roles: `super_admin`, `admin`
- **operationId**: `regenerateToken` · mock from phase 1
- **Response 200**: [`RegenerateTokenResponse`](#regeneratetokenresponse)
- **Errors**: `NOT_FOUND`

Response example:

```json
{
  "link": {
    "program_participant_id": "ab90aa8c-64b9-4c17-a439-b782a2494833",
    "registration_id": "REG-118-001",
    "full_name": "Vikram More",
    "mobile": "9757007613",
    "link_url": "https://pulse.example.org/p/kY-tipxzPw0hzL38m7LTV5wcCGUcvbJD-bGBnOtJ2LA",
    "token_expires_at": "2027-01-12T18:29:59.000Z",
    "link_status": "not_sent"
  }
}
```

#### `POST /programs/{id}/participants/{participantId}/link`

Link a walk-in to the registered participant they really are. participantId is the walk-in's participants.id. Moves the walk-in's answers, Q&A questions, upvotes and session participations to the registered person (an answer the registered person already gave on the same slide is kept and the walk-in's is dropped), re-points the walk-in's join-code tokens so their phone continues as the registered person, stops the walk-in enrolment's link, clears needs_review, and writes audit_log (participant.link_walkin). Reports then show one row for that person.

- **Auth**: Admin: `Authorization: Bearer <token>`. Roles: `super_admin`, `admin`
- **operationId**: `linkWalkin` · mock from phase 2
- **Body**: [`LinkWalkinRequest`](#linkwalkinrequest)
- **Response 200**: [`LinkWalkinResponse`](#linkwalkinresponse)
- **Errors**: `NOT_FOUND`, `CONFLICT`

#### `POST /programs/{id}/participants/{participantId}/mark-reviewed`

Clear a walk-in's needs_review flag and keep them as a separate walk-in. For a flagged walk-in who really is a different person. Writes audit_log (participant.mark_reviewed).

- **Auth**: Admin: `Authorization: Bearer <token>`. Roles: `super_admin`, `admin`
- **operationId**: `markReviewed` · mock from phase 2
- **Response 200**: [`ProgramParticipant`](#programparticipant)
- **Errors**: `NOT_FOUND`

### Decks

#### `GET /decks`

List decks. ?template=true for the templates library.

- **Auth**: Admin: `Authorization: Bearer <token>`. Roles: `super_admin`, `admin`, `presenter`
- **operationId**: `listDecks` · mock from phase 1
- **Query**: `template`
- **Response 200**: [`DeckList`](#decklist)

Response example:

```json
{
  "items": [
    {
      "id": "a97b5f98-bedc-43cf-ad13-b243f61bbbc6",
      "title": "Standard CBP Trainer Feedback",
      "description": "Self-paced feedback form sent after each session.",
      "is_template": true,
      "template_category": "feedback",
      "default_pace_mode": "audience",
      "source_deck_id": null,
      "theme": {
        "name": "light",
        "show_client_logo": true
      },
      "slide_count": 5,
      "session_count": 2,
      "created_by": "ece677b1-9c9f-48a5-a71a-26317ecb596c",
      "created_at": "2026-12-01T05:30:00.000Z",
      "updated_at": "2026-12-01T05:30:00.000Z"
    },
    {
      "id": "fe0d7394-9836-426c-a43f-8aedb306b069",
      "title": "Quiz template: Effective Communication",
      "description": "Presenter-paced quiz with leaderboards.",
      "is_template": true,
      "template_category": "quiz",
      "default_pace_mode": "presenter",
      "source_deck_id": null,
      "theme": {
        "name": "navy",
        "show_client_logo": true
      },
      "slide_count": 10,
      "session_count": 2,
      "created_by": "ece677b1-9c9f-48a5-a71a-26317ecb596c",
      "created_at": "2026-12-01T05:30:00.000Z",
      "updated_at": "2026-12-01T05:30:00.000Z"
    }
  ]
}
```

#### `POST /decks`

Create an empty deck or template.

- **Auth**: Admin: `Authorization: Bearer <token>`. Roles: `super_admin`, `admin`
- **operationId**: `createDeck` · mock from phase 2
- **Body**: [`DeckInput`](#deckinput)
- **Response 201**: [`DeckWithSlides`](#deckwithslides)

#### `GET /decks/{id}`

Deck with all slides and options (admin view, includes correct answers and speaker notes).

- **Auth**: Admin: `Authorization: Bearer <token>`. Roles: `super_admin`, `admin`, `presenter`
- **operationId**: `getDeck` · mock from phase 1
- **Response 200**: [`DeckWithSlides`](#deckwithslides)
- **Errors**: `NOT_FOUND`

Response example (long arrays shortened):

```json
{
  "id": "a97b5f98-bedc-43cf-ad13-b243f61bbbc6",
  "title": "Standard CBP Trainer Feedback",
  "description": "Self-paced feedback form sent after each session.",
  "is_template": true,
  "template_category": "feedback",
  "default_pace_mode": "audience",
  "source_deck_id": null,
  "theme": {
    "name": "light",
    "show_client_logo": true
  },
  "slide_count": 5,
  "session_count": 2,
  "created_by": "ece677b1-9c9f-48a5-a71a-26317ecb596c",
  "created_at": "2026-12-01T05:30:00.000Z",
  "updated_at": "2026-12-01T05:30:00.000Z",
  "slides": [
    {
      "id": "72c34d47-e63e-4086-ab34-9f57b9ffe436",
      "deck_id": "a97b5f98-bedc-43cf-ad13-b243f61bbbc6",
      "position": 0,
      "type": "scales",
      "title": "How would you rate this session overall?",
      "description": null,
      "image_url": null,
      "layout": "default",
      "settings": {
        "required": true,
        "show_results_on_phones": true,
        "hide_results_until_reveal": false,
        "allow_change_answer": true,
        "min": 1,
        "max": 5,
        "min_label": "Poor",
        "max_label": "Excellent",
        "report_role": "trainer_rating"
      },
      "speaker_notes": null,
      "time_limit_sec": null,
      "options": [
        {
          "id": "0ce713af-2e7c-47f4-af43-4e2a92c6255d",
          "slide_id": "72c34d47-e63e-4086-ab34-9f57b9ffe436",
          "position": 0,
          "label": "Overall satisfaction",
          "image_url": null,
          "is_correct": false,
          "kind": "statement",
          "meta": {}
        }
      ],
      "created_at": "2026-12-01T05:30:00.000Z",
      "updated_at": "2026-12-01T05:30:00.000Z"
    },
    {
      "id": "4ce093f8-27b7-4db4-a402-83fa46d4d7d1",
      "deck_id": "a97b5f98-bedc-43cf-ad13-b243f61bbbc6",
      "position": 1,
      "type": "scales",
      "title": "How would you rate the trainer's knowledge and delivery?",
      "description": null,
      "image_url": null,
      "layout": "default",
      "settings": {
        "required": true,
        "show_results_on_phones": true,
        "hide_results_until_reveal": false,
        "allow_change_answer": true,
        "min": 1,
        "max": 5,
        "min_label": "Poor",
        "max_label": "Excellent",
        "report_role": "trainer_rating"
      },
      "speaker_notes": null,
      "time_limit_sec": null,
      "options": [
        {
          "id": "717e0265-95f6-4560-a666-00219d7bb707",
          "slide_id": "4ce093f8-27b7-4db4-a402-83fa46d4d7d1",
          "position": 0,
          "label": "Trainer's knowledge and delivery",
          "image_url": null,
          "is_correct": false,
          "kind": "statement",
          "meta": {}
        }
      ],
      "created_at": "2026-12-01T05:30:00.000Z",
      "updated_at": "2026-12-01T05:30:00.000Z"
    }
  ]
}
```

#### `PATCH /decks/{id}`

Update deck title, description, theme.

- **Auth**: Admin: `Authorization: Bearer <token>`. Roles: `super_admin`, `admin`
- **operationId**: `updateDeck` · mock from phase 2
- **Body**: [`DeckUpdateRequest`](#deckupdaterequest)
- **Response 200**: [`Deck`](#deck)
- **Errors**: `NOT_FOUND`

#### `DELETE /decks/{id}`

Delete a deck.

- **Auth**: Admin: `Authorization: Bearer <token>`. Roles: `super_admin`, `admin`
- **operationId**: `deleteDeck` · mock from phase 2
- **Response 200**: [`Ok`](#ok)
- **Errors**: `NOT_FOUND`, `DECK_HAS_SESSIONS`

#### `POST /decks/{id}/duplicate`

Copy a deck with all slides and options.

- **Auth**: Admin: `Authorization: Bearer <token>`. Roles: `super_admin`, `admin`
- **operationId**: `duplicateDeck` · mock from phase 2
- **Body**: [`DeckDuplicateRequest`](#deckduplicaterequest)
- **Response 201**: [`DeckWithSlides`](#deckwithslides)
- **Errors**: `NOT_FOUND`

### Slides

#### `POST /decks/{id}/slides`

Add a slide with default settings and options for its type.

- **Auth**: Admin: `Authorization: Bearer <token>`. Roles: `super_admin`, `admin`
- **operationId**: `createSlide` · mock from phase 2
- **Body**: [`SlideCreateRequest`](#slidecreaterequest)
- **Response 201**: [`Slide`](#slide)
- **Errors**: `NOT_FOUND`

Request example:

```json
{
  "type": "multiple_choice",
  "position": 3
}
```

#### `PATCH /slides/{id}`

Update a slide (autosave). Options, when sent, replace the list.

- **Auth**: Admin: `Authorization: Bearer <token>`. Roles: `super_admin`, `admin`
- **operationId**: `updateSlide` · mock from phase 2
- **Body**: [`SlideUpdateRequest`](#slideupdaterequest)
- **Response 200**: [`Slide`](#slide)
- **Errors**: `NOT_FOUND`, `CONFLICT`

Request example:

```json
{
  "title": "Which topics would you like in future programs?",
  "settings": {
    "multi_select": true,
    "chart_type": "bars"
  },
  "options": [
    {
      "label": "Presentation skills"
    },
    {
      "label": "Negotiation"
    },
    {
      "label": "Time management"
    }
  ]
}
```

#### `DELETE /slides/{id}`

Delete a slide.

- **Auth**: Admin: `Authorization: Bearer <token>`. Roles: `super_admin`, `admin`
- **operationId**: `deleteSlide` · mock from phase 2
- **Response 200**: [`Ok`](#ok)
- **Errors**: `NOT_FOUND`, `CONFLICT`

#### `POST /slides/{id}/duplicate`

Duplicate a slide right after itself.

- **Auth**: Admin: `Authorization: Bearer <token>`. Roles: `super_admin`, `admin`
- **operationId**: `duplicateSlide` · mock from phase 2
- **Response 201**: [`Slide`](#slide)
- **Errors**: `NOT_FOUND`

#### `PUT /decks/{id}/slides/order`

Set slide order. Must contain every slide id of the deck exactly once.

- **Auth**: Admin: `Authorization: Bearer <token>`. Roles: `super_admin`, `admin`
- **operationId**: `reorderSlides` · mock from phase 2
- **Body**: [`SlideOrderRequest`](#slideorderrequest)
- **Response 200**: [`DeckWithSlides`](#deckwithslides)
- **Errors**: `NOT_FOUND`

Request example:

```json
{
  "slide_ids": [
    "3f7a975a-8054-4bc0-a470-db6d3a7a2eb6",
    "27b75f86-5e53-4e3d-a738-2b52212ef32d",
    "53224e28-7f42-4cc8-ab92-7e6c17112cfd",
    "4ce093f8-27b7-4db4-a402-83fa46d4d7d1",
    "72c34d47-e63e-4086-ab34-9f57b9ffe436"
  ]
}
```

### Media

#### `POST /media`

Upload an image (multipart/form-data, field `file`, max 5 MB).

- **Auth**: Admin: `Authorization: Bearer <token>`. Roles: `super_admin`, `admin`
- **operationId**: `uploadMedia` · mock from phase 2
- **Body**: [`MediaUploadRequest`](#mediauploadrequest) as multipart/form-data
- **Response 201**: [`MediaAsset`](#mediaasset)
- **Errors**: `UPLOAD_TOO_LARGE`, `UNSUPPORTED_MEDIA_TYPE`

### Sessions

#### `GET /programs/{id}/sessions`

Sessions of a program.

- **Auth**: Admin: `Authorization: Bearer <token>`. Roles: `super_admin`, `admin`, `presenter`
- **operationId**: `listProgramSessions` · mock from phase 1
- **Response 200**: [`SessionList`](#sessionlist)
- **Errors**: `NOT_FOUND`

Response example:

```json
{
  "items": [
    {
      "id": "ef24d8a0-71a7-4b1a-a073-b414a10d2170",
      "program_id": "3fe6e9ee-f868-4d7d-a293-85e438c0a32a",
      "deck_id": "62525b04-0daf-42c5-a141-3cac42ca9c7e",
      "source_template_id": "a97b5f98-bedc-43cf-ad13-b243f61bbbc6",
      "title": "Day 2 Feedback",
      "join_code": "296059",
      "pace_mode": "audience",
      "status": "closed",
      "current_slide_id": null,
      "results_hidden": false,
      "allow_walkins": false,
      "show_join_strip": true,
      "opens_at": "2026-11-17T11:15:00.000Z",
      "closes_at": "2026-11-19T12:30:00.000Z",
      "started_at": "2026-11-17T11:15:00.000Z",
      "ended_at": "2026-11-19T12:30:00.000Z",
      "created_by": "ece677b1-9c9f-48a5-a71a-26317ecb596c",
      "created_at": "2026-12-01T05:30:00.000Z",
      "slide_count": 5,
      "participant_count": 28,
      "completed_count": 24
    },
    {
      "id": "94995b90-ab5a-4420-abfa-3b941ee00c64",
      "program_id": "3fe6e9ee-f868-4d7d-a293-85e438c0a32a",
      "deck_id": "26507e1e-723d-4772-ac8d-d61053219aee",
      "source_template_id": "fe0d7394-9836-426c-a43f-8aedb306b069",
      "title": "Final Quiz",
      "join_code": "344235",
      "pace_mode": "presenter",
      "status": "closed",
      "current_slide_id": null,
      "results_hidden": false,
      "allow_walkins": true,
      "show_join_strip": true,
      "opens_at": null,
      "closes_at": null,
      "started_at": "2026-11-17T10:30:00.000Z",
      "ended_at": "2026-11-17T11:00:00.000Z",
      "created_by": "ece677b1-9c9f-48a5-a71a-26317ecb596c",
      "created_at": "2026-12-01T05:30:00.000Z",
      "slide_count": 10,
      "participant_count": 28,
      "completed_count": 0
    }
  ]
}
```

#### `POST /programs/{id}/sessions`

Create a session from a template. The deck is COPIED for the session. A join_instructions slide is added at position 0 if the deck has none. A unique 6-digit join code is generated.

- **Auth**: Admin: `Authorization: Bearer <token>`. Roles: `super_admin`, `admin`
- **operationId**: `createSession` · mock from phase 2
- **Body**: [`SessionCreateRequest`](#sessioncreaterequest)
- **Response 201**: [`Session`](#session)
- **Errors**: `NOT_FOUND`

Request example:

```json
{
  "title": "Final Quiz",
  "template_deck_id": "fe0d7394-9836-426c-a43f-8aedb306b069",
  "pace_mode": "presenter",
  "allow_walkins": true,
  "results_hidden": false
}
```

Response example:

```json
{
  "id": "0e363056-e22c-4800-abee-50a10c0ad017",
  "program_id": "81c1468f-5967-4c8d-accb-9f5de3087108",
  "deck_id": "1933e482-84c9-41db-a8aa-6e76ae0eb615",
  "source_template_id": "fe0d7394-9836-426c-a43f-8aedb306b069",
  "title": "Final Quiz",
  "join_code": "982152",
  "pace_mode": "presenter",
  "status": "draft",
  "current_slide_id": null,
  "results_hidden": false,
  "allow_walkins": true,
  "show_join_strip": true,
  "opens_at": null,
  "closes_at": null,
  "started_at": null,
  "ended_at": null,
  "created_by": "ece677b1-9c9f-48a5-a71a-26317ecb596c",
  "created_at": "2026-12-01T05:30:00.000Z",
  "slide_count": 10,
  "participant_count": 0,
  "completed_count": 0
}
```

#### `GET /sessions/{id}`

Get a session.

- **Auth**: Admin: `Authorization: Bearer <token>`. Roles: `super_admin`, `admin`, `presenter`
- **operationId**: `getSession` · mock from phase 1
- **Response 200**: [`Session`](#session)
- **Errors**: `NOT_FOUND`

Response example:

```json
{
  "id": "16da5bfd-ad3f-4175-ae57-2da15aaea551",
  "program_id": "81c1468f-5967-4c8d-accb-9f5de3087108",
  "deck_id": "05cee685-6964-4102-a018-4760faa425bd",
  "source_template_id": "a97b5f98-bedc-43cf-ad13-b243f61bbbc6",
  "title": "Day 1 Feedback",
  "join_code": "886026",
  "pace_mode": "audience",
  "status": "draft",
  "current_slide_id": null,
  "results_hidden": false,
  "allow_walkins": false,
  "show_join_strip": true,
  "opens_at": null,
  "closes_at": null,
  "started_at": null,
  "ended_at": null,
  "created_by": "ece677b1-9c9f-48a5-a71a-26317ecb596c",
  "created_at": "2026-12-01T05:30:00.000Z",
  "slide_count": 5,
  "participant_count": 0,
  "completed_count": 0
}
```

#### `PATCH /sessions/{id}`

Update session setup (pace mode, walk-ins, open and close time).

- **Auth**: Admin: `Authorization: Bearer <token>`. Roles: `super_admin`, `admin`
- **operationId**: `updateSession` · mock from phase 2
- **Body**: [`SessionUpdateRequest`](#sessionupdaterequest)
- **Response 200**: [`Session`](#session)
- **Errors**: `NOT_FOUND`

#### `POST /sessions/{id}/start`

Go live (draft → live). Sets started_at and current slide = first slide.

- **Auth**: Admin: `Authorization: Bearer <token>`. Roles: `super_admin`, `admin`, `presenter`
- **operationId**: `startSession` · mock from phase 3
- **Response 200**: [`Session`](#session)
- **Errors**: `NOT_FOUND`, `SESSION_ALREADY_LIVE`, `SESSION_CLOSED`

Response example:

```json
{
  "id": "0e363056-e22c-4800-abee-50a10c0ad017",
  "program_id": "81c1468f-5967-4c8d-accb-9f5de3087108",
  "deck_id": "1933e482-84c9-41db-a8aa-6e76ae0eb615",
  "source_template_id": "fe0d7394-9836-426c-a43f-8aedb306b069",
  "title": "Final Quiz",
  "join_code": "982152",
  "pace_mode": "presenter",
  "status": "live",
  "current_slide_id": null,
  "results_hidden": false,
  "allow_walkins": true,
  "show_join_strip": true,
  "opens_at": null,
  "closes_at": null,
  "started_at": "2026-12-13T10:30:00.000Z",
  "ended_at": null,
  "created_by": "ece677b1-9c9f-48a5-a71a-26317ecb596c",
  "created_at": "2026-12-01T05:30:00.000Z",
  "slide_count": 10,
  "participant_count": 27,
  "completed_count": 0
}
```

#### `POST /sessions/{id}/end`

Close the session (live → closed). Sets ended_at.

- **Auth**: Admin: `Authorization: Bearer <token>`. Roles: `super_admin`, `admin`, `presenter`
- **operationId**: `endSession` · mock from phase 3
- **Response 200**: [`Session`](#session)
- **Errors**: `NOT_FOUND`, `SESSION_NOT_LIVE`

#### `POST /sessions/{id}/reopen`

Reopen a closed session (closed → live). Gets a new join code if its old one is taken.

- **Auth**: Admin: `Authorization: Bearer <token>`. Roles: `super_admin`, `admin`
- **operationId**: `reopenSession` · mock from phase 3
- **Response 200**: [`Session`](#session)
- **Errors**: `NOT_FOUND`, `CONFLICT`

### Live control

#### `POST /sessions/{id}/control`

Presenter actions: goto_slide, show_results, hide_results, lock, unlock, start_quiz, end_quiz, reset_slide.

- **Auth**: Admin: `Authorization: Bearer <token>`. Roles: `super_admin`, `admin`, `presenter`
- **operationId**: `controlSession` · mock from phase 3
- **Body**: [`ControlRequest`](#controlrequest)
- **Response 200**: [`LiveState`](#livestate)
- **Errors**: `NOT_FOUND`, `SESSION_NOT_LIVE`, `SLIDE_NOT_FOUND`

Request example:

```json
{
  "action": "start_quiz",
  "slide_id": "e9f1fdba-6e09-4e0a-ad3e-92271de198dd"
}
```

#### `GET /sessions/{id}/live`

Presenter live state (polled every 1.5 s by the poll driver). Includes server_now.

- **Auth**: Admin: `Authorization: Bearer <token>`. Roles: `super_admin`, `admin`, `presenter`
- **operationId**: `liveState` · mock from phase 3
- **Response 200**: [`LiveState`](#livestate)
- **Errors**: `NOT_FOUND`

Response example:

```json
{
  "server_now": "2026-12-13T10:30:06.200Z",
  "version": 42,
  "session": {
    "id": "0e363056-e22c-4800-abee-50a10c0ad017",
    "program_id": "81c1468f-5967-4c8d-accb-9f5de3087108",
    "deck_id": "1933e482-84c9-41db-a8aa-6e76ae0eb615",
    "source_template_id": "fe0d7394-9836-426c-a43f-8aedb306b069",
    "title": "Final Quiz",
    "join_code": "982152",
    "pace_mode": "presenter",
    "status": "live",
    "current_slide_id": "e9f1fdba-6e09-4e0a-ad3e-92271de198dd",
    "results_hidden": false,
    "allow_walkins": true,
    "show_join_strip": true,
    "opens_at": null,
    "closes_at": null,
    "started_at": "2026-12-13T10:30:00.000Z",
    "ended_at": null,
    "created_by": "ece677b1-9c9f-48a5-a71a-26317ecb596c",
    "created_at": "2026-12-01T05:30:00.000Z",
    "slide_count": 10,
    "participant_count": 27,
    "completed_count": 0
  },
  "current_slide": {
    "id": "e9f1fdba-6e09-4e0a-ad3e-92271de198dd",
    "deck_id": "1933e482-84c9-41db-a8aa-6e76ae0eb615",
    "position": 1,
    "type": "quiz_select",
    "title": "Which of these is a sign of active listening?",
    "description": null,
    "image_url": null,
    "layout": "default",
    "settings": {
      "required": false,
      "show_results_on_phones": true,
      "hide_results_until_reveal": false,
      "allow_change_answer": false,
      "points_enabled": true,
      "speed_bonus": true
    },
    "speaker_notes": "Link back to the listening exercise from the morning.",
    "time_limit_sec": 20,
    "created_at": "2026-12-01T05:30:00.000Z",
    "updated_at": "2026-12-01T05:30:00.000Z",
    "options": [
      {
        "id": "0f9e5f05-afb8-4c98-a285-a226892b2a39",
        "slide_id": "e9f1fdba-6e09-4e0a-ad3e-92271de198dd",
        "position": 0,
        "label": "Paraphrasing what the speaker said",
        "image_url": null,
        "is_correct": true,
        "kind": "option",
        "meta": {
          "color": "red",
          "shape": "triangle"
        }
      },
      {
        "id": "bef1248b-f304-49df-ac32-ffad8a398d74",
        "slide_id": "e9f1fdba-6e09-4e0a-ad3e-92271de198dd",
        "position": 1,
        "label": "Planning your reply while they speak",
        "image_url": null,
        "is_correct": false,
        "kind": "option",
        "meta": {
          "color": "blue",
          "shape": "diamond"
        }
      },
      {
        "id": "e2c2bade-119a-494d-a603-ff0d1fb59549",
        "slide_id": "e9f1fdba-6e09-4e0a-ad3e-92271de198dd",
        "position": 2,
        "label": "Checking your phone briefly",
        "image_url": null,
        "is_correct": false,
        "kind": "option",
        "meta": {
          "color": "amber",
          "shape": "circle"
        }
      },
      {
        "id": "39e50f1b-8c13-4fb9-a71e-3b286008e9ff",
        "slide_id": "e9f1fdba-6e09-4e0a-ad3e-92271de198dd",
        "position": 3,
        "label": "Finishing their sentences",
        "image_url": null,
        "is_correct": false,
        "kind": "option",
        "meta": {
          "color": "green",
          "shape": "square"
        }
      }
    ]
  },
  "current_slide_index": 1,
  "next_slide": {
    "id": "859dedd2-5771-434b-a92d-f46bbc997afb",
    "deck_id": "1933e482-84c9-41db-a8aa-6e76ae0eb615",
    "position": 2,
    "type": "quiz_select",
    "title": "What is the best first step when giving feedback to a colleague?",
    "description": null,
    "image_url": null,
    "layout": "default",
    "settings": {
      "required": false,
      "show_results_on_phones": true,
      "hide_results_until_reveal": false,
      "allow_change_answer": false,
      "points_enabled": true,
      "speed_bonus": true
    },
    "speaker_notes": null,
    "time_limit_sec": 20,
    "created_at": "2026-12-01T05:30:00.000Z",
    "updated_at": "2026-12-01T05:30:00.000Z",
    "options": [
      {
        "id": "e90417a0-051c-4e66-a3e4-73079d74725a",
        "slide_id": "859dedd2-5771-434b-a92d-f46bbc997afb",
        "position": 0,
        "label": "Describe the specific behaviour you saw",
        "image_url": null,
        "is_correct": true,
        "kind": "option",
        "meta": {
          "color": "red",
          "shape": "triangle"
        }
      },
      {
        "id": "cbc78ca9-373b-48c8-a962-c4202065673a",
        "slide_id": "859dedd2-5771-434b-a92d-f46bbc997afb",
        "position": 1,
        "label": "Start with your opinion of them",
        "image_url": null,
        "is_correct": false,
        "kind": "option",
        "meta": {
          "color": "blue",
          "shape": "diamond"
        }
      },
      {
        "id": "e16190ac-43c9-41d4-a888-f005b0d30365",
        "slide_id": "859dedd2-5771-434b-a92d-f46bbc997afb",
        "position": 2,
        "label": "Compare them with others",
        "image_url": null,
        "is_correct": false,
        "kind": "option",
        "meta": {
          "color": "amber",
          "shape": "circle"
        }
      },
      {
        "id": "c534722f-d661-4636-a2a4-8ecb98d56e94",
        "slide_id": "859dedd2-5771-434b-a92d-f46bbc997afb",
        "position": 3,
        "label": "Send it by email only",
        "image_url": null,
        "is_correct": false,
        "kind": "option",
        "meta": {
          "color": "green",
          "shape": "square"
        }
      }
    ]
  },
  "slide_state": {
    "slide_id": "e9f1fdba-6e09-4e0a-ad3e-92271de198dd",
    "results_visible": false,
    "voting_locked": false,
    "quiz_started_at": "2026-12-13T10:30:00.000Z",
    "quiz_ends_at": "2026-12-13T10:30:20.000Z",
    "quiz_status": "running"
  },
  "expected_count": 30,
  "joined_count": 27,
  "online_count": 26,
  "response_count": 19,
  "results": {
    "type": "quiz_select",
    "slide_id": "e9f1fdba-6e09-4e0a-ad3e-92271de198dd",
    "total_responses": 19,
    "options": [
      {
        "option_id": "0f9e5f05-afb8-4c98-a285-a226892b2a39",
        "label": "Paraphrasing what the speaker said",
        "count": 12,
        "percent": 63.2,
        "is_correct": null
      },
      {
        "option_id": "bef1248b-f304-49df-ac32-ffad8a398d74",
        "label": "Planning your reply while they speak",
        "count": 4,
        "percent": 21.1,
        "is_correct": null
      },
      {
        "option_id": "e2c2bade-119a-494d-a603-ff0d1fb59549",
        "label": "Checking your phone briefly",
        "count": 2,
        "percent": 10.5,
        "is_correct": null
      },
      {
        "option_id": "39e50f1b-8c13-4fb9-a71e-3b286008e9ff",
        "label": "Finishing their sentences",
        "count": 1,
        "percent": 5.3,
        "is_correct": null
      }
    ]
  }
}
```

#### `GET /sessions/{id}/slides/{slideId}/results`

Combined results of one slide.

- **Auth**: Admin: `Authorization: Bearer <token>`. Roles: `super_admin`, `admin`, `presenter`
- **operationId**: `slideResults` · mock from phase 3
- **Response 200**: [`SlideResults`](#slideresults)
- **Errors**: `NOT_FOUND`, `SLIDE_NOT_FOUND`

#### `GET /sessions/{id}/slides/{slideId}/responders`

Who responded and who has not (names). Presenter laptop view only, never the projector.

- **Auth**: Admin: `Authorization: Bearer <token>`. Roles: `super_admin`, `admin`, `presenter`
- **operationId**: `slideResponders` · mock from phase 3
- **Response 200**: [`Responders`](#responders)
- **Errors**: `NOT_FOUND`, `SLIDE_NOT_FOUND`

#### `GET /sessions/{id}/leaderboard`

Session leaderboard (all players, with participant_id).

- **Auth**: Admin: `Authorization: Bearer <token>`. Roles: `super_admin`, `admin`, `presenter`
- **operationId**: `leaderboard` · mock from phase 4
- **Query**: `limit`
- **Response 200**: [`Leaderboard`](#leaderboard)
- **Errors**: `NOT_FOUND`

Response example:

```json
{
  "session_id": "0e363056-e22c-4800-abee-50a10c0ad017",
  "total_players": 27,
  "quiz_slides_counted": 2,
  "entries": [
    {
      "rank": 1,
      "participant_id": "1843281e-e127-4eb3-ac43-49b4c745d047",
      "display_name": "Vikram M.",
      "points": 1912,
      "correct_count": 2
    },
    {
      "rank": 2,
      "participant_id": "6399183a-5375-4654-a976-d3c488b99bec",
      "display_name": "Priya K.",
      "points": 1840,
      "correct_count": 2
    },
    {
      "rank": 2,
      "participant_id": "fc9833bf-e12e-4a09-a198-74c796324bda",
      "display_name": "Amit P.",
      "points": 1840,
      "correct_count": 2
    },
    {
      "rank": 4,
      "participant_id": "8a961e5d-0d37-4b04-ae52-4d35e6af4e57",
      "display_name": "Sneha D.",
      "points": 913,
      "correct_count": 1
    }
  ]
}
```

### Q&A

#### `PATCH /qna/{id}`

Q&A moderation: approve (visible), mark answered, hide.

- **Auth**: Admin: `Authorization: Bearer <token>`. Roles: `super_admin`, `admin`, `presenter`
- **operationId**: `moderateQna` · mock from phase 3
- **Body**: [`QnaModerationRequest`](#qnamoderationrequest)
- **Response 200**: [`QnaQuestion`](#qnaquestion)
- **Errors**: `NOT_FOUND`

Request example:

```json
{
  "status": "answered"
}
```

#### `PATCH /responses/{id}/moderation`

Open ended moderation: approve or reject an answer.

- **Auth**: Admin: `Authorization: Bearer <token>`. Roles: `super_admin`, `admin`, `presenter`
- **operationId**: `moderateResponse` · mock from phase 3
- **Body**: [`ResponseModerationRequest`](#responsemoderationrequest)
- **Response 200**: [`Ok`](#ok)
- **Errors**: `NOT_FOUND`

### Events sync

#### `GET /events/sync`

Where the events sync stands: is an address set, when did it last run, what did it change.

- **Auth**: Admin: `Authorization: Bearer <token>`. Roles: `super_admin`, `admin`, `presenter`
- **operationId**: `eventSyncStatus` · mock from phase 5
- **Response 200**: [`EventSyncStatus`](#eventsyncstatus)

#### `POST /events/sync`

Fetch the events of the MCCIA website now and create or update programs from them. Programs are matched by the event id (external_program_id). New events become programs without a company. For an existing program the title, dates, venue, delivery mode and status are updated; trainers, participants and sessions are never touched, and nothing is deleted. The backend also runs this by itself every few minutes (see docs/EVENTS-SYNC.md).

- **Auth**: Admin: `Authorization: Bearer <token>`. Roles: `super_admin`, `admin`
- **operationId**: `runEventSync` · mock from phase 5
- **Response 200**: [`EventSyncResult`](#eventsyncresult)
- **Errors**: `EVENTS_NOT_CONFIGURED`, `EVENTS_API_FAILED`, `CONFLICT`

### Event feedback

#### `GET /programs/{id}/event-feedback`

The feedback form published for the program's MCCIA event (form is null until published).

- **Auth**: Admin: `Authorization: Bearer <token>`. Roles: `super_admin`, `admin`
- **operationId**: `getEventFeedback` · mock from phase 5
- **Response 200**: [`EventFeedbackSetup`](#eventfeedbacksetup)
- **Errors**: `NOT_FOUND`

Response example (long arrays shortened):

```json
{
  "program_id": "81c1468f-5967-4c8d-accb-9f5de3087108",
  "event_id": 2868,
  "form": {
    "event_id": 2868,
    "title": "Standard CBP Trainer Feedback",
    "event_title": "Effective Communication",
    "source_deck_id": "a97b5f98-bedc-43cf-ad13-b243f61bbbc6",
    "published_at": "2026-12-01T05:30:00.000Z",
    "question_count": 5,
    "screens": [
      {
        "screen_id": "72c34d47-e63e-4086-ab34-9f57b9ffe436",
        "required": true,
        "slide": {
          "id": "72c34d47-e63e-4086-ab34-9f57b9ffe436",
          "position": 0,
          "type": "scales",
          "title": "How would you rate this session overall?",
          "description": null,
          "image_url": null,
          "layout": "default",
          "settings": {
            "required": true,
            "show_results_on_phones": true,
            "hide_results_until_reveal": false,
            "allow_change_answer": true,
            "min": 1,
            "max": 5,
            "min_label": "Poor",
            "max_label": "Excellent",
            "report_role": "trainer_rating"
          },
          "time_limit_sec": null,
          "options": [
            {
              "id": "0ce713af-2e7c-47f4-af43-4e2a92c6255d",
              "position": 0,
              "label": "Overall satisfaction",
              "image_url": null,
              "kind": "statement",
              "meta": {}
            }
          ]
        },
        "question_id": null,
        "statement_question_ids": {
          "0ce713af-2e7c-47f4-af43-4e2a92c6255d": 1
        }
      },
      {
        "screen_id": "4ce093f8-27b7-4db4-a402-83fa46d4d7d1",
        "required": true,
        "slide": {
          "id": "4ce093f8-27b7-4db4-a402-83fa46d4d7d1",
          "position": 1,
          "type": "scales",
          "title": "How would you rate the trainer's knowledge and delivery?",
          "description": null,
          "image_url": null,
          "layout": "default",
          "settings": {
            "required": true,
            "show_results_on_phones": true,
            "hide_results_until_reveal": false,
            "allow_change_answer": true,
            "min": 1,
            "max": 5,
            "min_label": "Poor",
            "max_label": "Excellent",
            "report_role": "trainer_rating"
          },
          "time_limit_sec": null,
          "options": [
            {
              "id": "717e0265-95f6-4560-a666-00219d7bb707",
              "position": 0,
              "label": "Trainer's knowledge and delivery",
              "image_url": null,
              "kind": "statement",
              "meta": {}
            }
          ]
        },
        "question_id": null,
        "statement_question_ids": {
          "717e0265-95f6-4560-a666-00219d7bb707": 2
        }
      }
    ]
  }
}
```

#### `PUT /programs/{id}/event-feedback`

Publish (or update) the emailed feedback form from a template. The program's external_program_id must be the numeric MCCIA event id. Every question gets a number (question_id). Publishing again keeps the numbers of questions that are still in the template, so answers already saved stay valid.

- **Auth**: Admin: `Authorization: Bearer <token>`. Roles: `super_admin`, `admin`
- **operationId**: `publishEventFeedback` · mock from phase 5
- **Body**: [`EventFeedbackPublishRequest`](#eventfeedbackpublishrequest)
- **Response 200**: [`EventFeedbackSetup`](#eventfeedbacksetup)
- **Errors**: `NOT_FOUND`, `VALIDATION_ERROR`

Request example:

```json
{
  "template_deck_id": "a97b5f98-bedc-43cf-ad13-b243f61bbbc6"
}
```

Response example (long arrays shortened):

```json
{
  "program_id": "81c1468f-5967-4c8d-accb-9f5de3087108",
  "event_id": 2868,
  "form": {
    "event_id": 2868,
    "title": "Standard CBP Trainer Feedback",
    "event_title": "Effective Communication",
    "source_deck_id": "a97b5f98-bedc-43cf-ad13-b243f61bbbc6",
    "published_at": "2026-12-01T05:30:00.000Z",
    "question_count": 5,
    "screens": [
      {
        "screen_id": "72c34d47-e63e-4086-ab34-9f57b9ffe436",
        "required": true,
        "slide": {
          "id": "72c34d47-e63e-4086-ab34-9f57b9ffe436",
          "position": 0,
          "type": "scales",
          "title": "How would you rate this session overall?",
          "description": null,
          "image_url": null,
          "layout": "default",
          "settings": {
            "required": true,
            "show_results_on_phones": true,
            "hide_results_until_reveal": false,
            "allow_change_answer": true,
            "min": 1,
            "max": 5,
            "min_label": "Poor",
            "max_label": "Excellent",
            "report_role": "trainer_rating"
          },
          "time_limit_sec": null,
          "options": [
            {
              "id": "0ce713af-2e7c-47f4-af43-4e2a92c6255d",
              "position": 0,
              "label": "Overall satisfaction",
              "image_url": null,
              "kind": "statement",
              "meta": {}
            }
          ]
        },
        "question_id": null,
        "statement_question_ids": {
          "0ce713af-2e7c-47f4-af43-4e2a92c6255d": 1
        }
      },
      {
        "screen_id": "4ce093f8-27b7-4db4-a402-83fa46d4d7d1",
        "required": true,
        "slide": {
          "id": "4ce093f8-27b7-4db4-a402-83fa46d4d7d1",
          "position": 1,
          "type": "scales",
          "title": "How would you rate the trainer's knowledge and delivery?",
          "description": null,
          "image_url": null,
          "layout": "default",
          "settings": {
            "required": true,
            "show_results_on_phones": true,
            "hide_results_until_reveal": false,
            "allow_change_answer": true,
            "min": 1,
            "max": 5,
            "min_label": "Poor",
            "max_label": "Excellent",
            "report_role": "trainer_rating"
          },
          "time_limit_sec": null,
          "options": [
            {
              "id": "717e0265-95f6-4560-a666-00219d7bb707",
              "position": 0,
              "label": "Trainer's knowledge and delivery",
              "image_url": null,
              "kind": "statement",
              "meta": {}
            }
          ]
        },
        "question_id": null,
        "statement_question_ids": {
          "717e0265-95f6-4560-a666-00219d7bb707": 2
        }
      }
    ]
  }
}
```

#### `GET /event-feedback/{eventId}/form`

The questions of an event's feedback form (public). Called by the feedback page after the Development Team validation API accepted the link. It carries no answers and no names.

- **Auth**: Public (no auth)
- **operationId**: `eventFeedbackForm` · mock from phase 5
- **Response 200**: [`EventFeedbackForm`](#eventfeedbackform)
- **Errors**: `NOT_FOUND`

Response example (long arrays shortened):

```json
{
  "event_id": 2868,
  "title": "Standard CBP Trainer Feedback",
  "event_title": "Effective Communication",
  "source_deck_id": "a97b5f98-bedc-43cf-ad13-b243f61bbbc6",
  "published_at": "2026-12-01T05:30:00.000Z",
  "question_count": 5,
  "screens": [
    {
      "screen_id": "72c34d47-e63e-4086-ab34-9f57b9ffe436",
      "required": true,
      "slide": {
        "id": "72c34d47-e63e-4086-ab34-9f57b9ffe436",
        "position": 0,
        "type": "scales",
        "title": "How would you rate this session overall?",
        "description": null,
        "image_url": null,
        "layout": "default",
        "settings": {
          "required": true,
          "show_results_on_phones": true,
          "hide_results_until_reveal": false,
          "allow_change_answer": true,
          "min": 1,
          "max": 5,
          "min_label": "Poor",
          "max_label": "Excellent",
          "report_role": "trainer_rating"
        },
        "time_limit_sec": null,
        "options": [
          {
            "id": "0ce713af-2e7c-47f4-af43-4e2a92c6255d",
            "position": 0,
            "label": "Overall satisfaction",
            "image_url": null,
            "kind": "statement",
            "meta": {}
          }
        ]
      },
      "question_id": null,
      "statement_question_ids": {
        "0ce713af-2e7c-47f4-af43-4e2a92c6255d": 1
      }
    },
    {
      "screen_id": "4ce093f8-27b7-4db4-a402-83fa46d4d7d1",
      "required": true,
      "slide": {
        "id": "4ce093f8-27b7-4db4-a402-83fa46d4d7d1",
        "position": 1,
        "type": "scales",
        "title": "How would you rate the trainer's knowledge and delivery?",
        "description": null,
        "image_url": null,
        "layout": "default",
        "settings": {
          "required": true,
          "show_results_on_phones": true,
          "hide_results_until_reveal": false,
          "allow_change_answer": true,
          "min": 1,
          "max": 5,
          "min_label": "Poor",
          "max_label": "Excellent",
          "report_role": "trainer_rating"
        },
        "time_limit_sec": null,
        "options": [
          {
            "id": "717e0265-95f6-4560-a666-00219d7bb707",
            "position": 0,
            "label": "Trainer's knowledge and delivery",
            "image_url": null,
            "kind": "statement",
            "meta": {}
          }
        ]
      },
      "question_id": null,
      "statement_question_ids": {
        "717e0265-95f6-4560-a666-00219d7bb707": 2
      }
    }
  ]
}
```

#### `GET /event-feedback/{eventId}/screen`

The live counter of an event's emailed feedback (for the main screen and the presenter). How many feedbacks were submitted, and for each numbered question how many answered it, The screens ask again every two seconds. It is counted from the feedbacks the app sent to the Development Team API and were accepted (HTTP 200 and success = true).

- **Auth**: Admin: `Authorization: Bearer <token>`. Roles: `super_admin`, `admin`, `presenter`
- **operationId**: `eventScreen` · mock from phase 5
- **Response 200**: [`EventScreen`](#eventscreen)
- **Errors**: `NOT_FOUND`

#### `POST /event-feedback/{eventId}/screen/reset`

Start the counter of an event again from zero (for example after testing). Only this app's counter is reset. The answers kept by the Development Team are not touched.

- **Auth**: Admin: `Authorization: Bearer <token>`. Roles: `super_admin`, `admin`
- **operationId**: `resetEventScreen` · mock from phase 5
- **Response 200**: [`EventScreen`](#eventscreen)
- **Errors**: `NOT_FOUND`

### Reports

#### `GET /sessions/{id}/report`

Full session report with every answer against the participant.

- **Auth**: Admin: `Authorization: Bearer <token>`. Roles: `super_admin`, `admin`
- **operationId**: `sessionReport` · mock from phase 5
- **Response 200**: [`SessionReport`](#sessionreport)
- **Errors**: `NOT_FOUND`

Response example (long arrays shortened):

```json
{
  "generated_at": "2026-12-01T05:30:00.000Z",
  "session": {
    "id": "16da5bfd-ad3f-4175-ae57-2da15aaea551",
    "program_id": "81c1468f-5967-4c8d-accb-9f5de3087108",
    "deck_id": "05cee685-6964-4102-a018-4760faa425bd",
    "source_template_id": "a97b5f98-bedc-43cf-ad13-b243f61bbbc6",
    "title": "Day 1 Feedback",
    "join_code": "886026",
    "pace_mode": "audience",
    "status": "draft",
    "current_slide_id": null,
    "results_hidden": false,
    "allow_walkins": false,
    "show_join_strip": true,
    "opens_at": null,
    "closes_at": null,
    "started_at": null,
    "ended_at": null,
    "created_by": "ece677b1-9c9f-48a5-a71a-26317ecb596c",
    "created_at": "2026-12-01T05:30:00.000Z",
    "slide_count": 5,
    "participant_count": 0,
    "completed_count": 0
  },
  "program": {
    "id": "81c1468f-5967-4c8d-accb-9f5de3087108",
    "external_program_id": "2868",
    "title": "Effective Communication",
    "company_id": "6b9eaf03-ccb3-4023-a7ac-f0f741ec65ae",
    "company": {
      "id": "6b9eaf03-ccb3-4023-a7ac-f0f741ec65ae",
      "name": "ABC Pvt Ltd",
      "logo_url": null
    },
    "start_date": "2026-12-12",
    "end_date": "2026-12-13",
    "venue": "MCCIA Trade Tower, Senapati Bapat Road, Pune",
    "delivery_mode": "in_person",
    "status": "scheduled",
    "show_client_logo": true,
    "trainers": [
      {
        "trainer_id": "874f516c-8c2b-4e2d-ae0f-58309d947fc8",
        "name": "Dr. Kavita Rane",
        "role": "lead"
      }
    ],
    "participant_count": 31,
    "session_count": 2,
    "feedback_form": {
      "title": "Standard CBP Trainer Feedback",
      "question_count": 5,
      "source_deck_id": "a97b5f98-bedc-43cf-ad13-b243f61bbbc6"
    },
    "created_by": "ece677b1-9c9f-48a5-a71a-26317ecb596c",
    "created_at": "2026-12-01T05:30:00.000Z"
  },
  "slides": [
    {
      "slide": {
        "id": "fa588537-6ac3-412b-aea0-255e370b2bd8",
        "deck_id": "05cee685-6964-4102-a018-4760faa425bd",
        "position": 0,
        "type": "scales",
        "title": "How would you rate this session overall?",
        "description": null,
        "image_url": null,
        "layout": "default",
        "settings": {
          "required": true,
          "show_results_on_phones": true,
          "hide_results_until_reveal": false,
          "allow_change_answer": true,
          "min": 1,
          "max": 5,
          "min_label": "Poor",
          "max_label": "Excellent",
          "report_role": "trainer_rating"
        },
        "speaker_notes": null,
        "time_limit_sec": null,
        "options": [
          {
            "id": "0faae65b-1f67-4e1b-a2d0-6470665d0ec9",
            "slide_id": "fa588537-6ac3-412b-aea0-255e370b2bd8",
            "position": 0,
            "label": "Overall satisfaction",
            "image_url": null,
            "is_correct": false,
            "kind": "statement",
            "meta": {}
          }
        ],
        "created_at": "2026-12-01T05:30:00.000Z",
        "updated_at": "2026-12-01T05:30:00.000Z"
      },
      "results": {
        "slide_id": "fa588537-6ac3-412b-aea0-255e370b2bd8",
        "total_responses": 0,
        "type": "scales",
        "min": 1,
        "max": 5,
        "statements": [
          {
            "option_id": "0faae65b-1f67-4e1b-a2d0-6470665d0ec9",
            "label": "Overall satisfaction",
            "count": 0,
            "average": null,
            "distribution": [0, 0]
          }
        ]
      }
    },
    {
      "slide": {
        "id": "6f371730-bef8-46c1-ae55-9c0c401f08e7",
        "deck_id": "05cee685-6964-4102-a018-4760faa425bd",
        "position": 1,
        "type": "scales",
        "title": "How would you rate the trainer's knowledge and delivery?",
        "description": null,
        "image_url": null,
        "layout": "default",
        "settings": {
          "required": true,
          "show_results_on_phones": true,
          "hide_results_until_reveal": false,
          "allow_change_answer": true,
          "min": 1,
          "max": 5,
          "min_label": "Poor",
          "max_label": "Excellent",
          "report_role": "trainer_rating"
        },
        "speaker_notes": null,
        "time_limit_sec": null,
        "options": [
          {
            "id": "a7669f2b-fe2f-4116-a4db-345f4c2a2be6",
            "slide_id": "6f371730-bef8-46c1-ae55-9c0c401f08e7",
            "position": 0,
            "label": "Trainer's knowledge and delivery",
            "image_url": null,
            "is_correct": false,
            "kind": "statement",
            "meta": {}
          }
        ],
        "created_at": "2026-12-01T05:30:00.000Z",
        "updated_at": "2026-12-01T05:30:00.000Z"
      },
      "results": {
        "slide_id": "6f371730-bef8-46c1-ae55-9c0c401f08e7",
        "total_responses": 0,
        "type": "scales",
        "min": 1,
        "max": 5,
        "statements": [
          {
            "option_id": "a7669f2b-fe2f-4116-a4db-345f4c2a2be6",
            "label": "Trainer's knowledge and delivery",
            "count": 0,
            "average": null,
            "distribution": [0, 0]
          }
        ]
      }
    }
  ],
  "rows": [
    {
      "participant": {
        "id": "cf9d635a-0706-44f4-a3dd-e9103e67794d",
        "full_name": "Aditya Chavan",
        "mobile": "9689163099",
        "email": "aditya.chavan@abc-pvt.test",
        "employee_code": "ABC1026",
        "department": "Production",
        "designation": "Manager",
        "source": "registration",
        "company_name": "ABC Pvt Ltd",
        "registration_id": "REG-118-026"
      },
      "join_source": null,
      "join_code_used": false,
      "joined_at": null,
      "completed_at": null,
      "answers": [],
      "total_points": null,
      "rank": null
    },
    {
      "participant": {
        "id": "64d989fd-7214-4c0a-af9d-747fa61ff726",
        "full_name": "Akash Kapoor",
        "mobile": "9034005590",
        "email": "akash.kapoor@abc-pvt.test",
        "employee_code": "ABC1021",
        "department": "HR",
        "designation": "Team Lead",
        "source": "registration",
        "company_name": "ABC Pvt Ltd",
        "registration_id": "REG-118-021"
      },
      "join_source": null,
      "join_code_used": false,
      "joined_at": null,
      "completed_at": null,
      "answers": [],
      "total_points": null,
      "rank": null
    }
  ],
  "non_responders": [
    {
      "id": "1843281e-e127-4eb3-ac43-49b4c745d047",
      "full_name": "Vikram More",
      "mobile": "9757007613",
      "email": null,
      "employee_code": null,
      "department": "Sales",
      "designation": null,
      "source": "registration",
      "company_name": "ABC Pvt Ltd",
      "registration_id": "REG-118-001"
    },
    {
      "id": "6399183a-5375-4654-a976-d3c488b99bec",
      "full_name": "Neha Kulkarni",
      "mobile": "9675340243",
      "email": "neha.kulkarni@abc-pvt.test",
      "employee_code": "ABC1002",
      "department": "Purchase",
      "designation": "Engineer",
      "source": "registration",
      "company_name": "ABC Pvt Ltd",
      "registration_id": "REG-118-002"
    }
  ],
  "totals": {
    "expected": 31,
    "joined": 0,
    "responded": 0,
    "completed": 0,
    "response_rate": 0,
    "walkins": 0,
    "join_code_entries": 0
  },
  "leaderboard": null
}
```

#### `GET /programs/{id}/report`

Program report: trainer feedback summary, quiz totals across all quiz sessions, open ended answers.

- **Auth**: Admin: `Authorization: Bearer <token>`. Roles: `super_admin`, `admin`
- **operationId**: `programReport` · mock from phase 5
- **Response 200**: [`ProgramReport`](#programreport)
- **Errors**: `NOT_FOUND`

Response example (long arrays shortened):

```json
{
  "generated_at": "2026-12-01T05:30:00.000Z",
  "program": {
    "id": "3fe6e9ee-f868-4d7d-a293-85e438c0a32a",
    "external_program_id": "2871",
    "title": "Leadership Essentials for First-Time Managers",
    "company_id": "35ea0f2d-d7ab-478b-a6e8-c12037ebf9df",
    "company": {
      "id": "35ea0f2d-d7ab-478b-a6e8-c12037ebf9df",
      "name": "Sahyadri Auto Components Ltd",
      "logo_url": null
    },
    "start_date": "2026-11-16",
    "end_date": "2026-11-17",
    "venue": "MCCIA Trade Tower, Senapati Bapat Road, Pune",
    "delivery_mode": "in_person",
    "status": "completed",
    "show_client_logo": true,
    "trainers": [
      {
        "trainer_id": "27ca66d2-1fe0-4b78-a934-2ae29e256bc2",
        "name": "Sameer Wagh",
        "role": "lead"
      },
      {
        "trainer_id": "e9a9fc35-fb5b-478c-aff1-6e8ff6d0e9c8",
        "name": "Farah Sayed",
        "role": "co_trainer"
      }
    ],
    "participant_count": 32,
    "session_count": 2,
    "feedback_form": {
      "title": "Standard CBP Trainer Feedback",
      "question_count": 5,
      "source_deck_id": "a97b5f98-bedc-43cf-ad13-b243f61bbbc6"
    },
    "created_by": "ece677b1-9c9f-48a5-a71a-26317ecb596c",
    "created_at": "2026-12-01T05:30:00.000Z"
  },
  "feedback": {
    "statements": [
      {
        "label": "Overall satisfaction",
        "average": 4.35,
        "count": 26,
        "min": 1,
        "max": 5
      },
      {
        "label": "Trainer's knowledge and delivery",
        "average": 4.15,
        "count": 26,
        "min": 1,
        "max": 5
      }
    ],
    "overall_score": 4.25,
    "nps": 38.5,
    "response_rate": 0.813,
    "responded": 26,
    "expected": 32
  },
  "quiz": {
    "sessions": [
      {
        "session_id": "94995b90-ab5a-4420-abfa-3b941ee00c64",
        "title": "Final Quiz",
        "question_count": 6
      }
    ],
    "participants": [
      {
        "participant": {
          "id": "7bc87f5c-d51e-41b6-a268-1609a07bc6f9",
          "full_name": "Varun Rao",
          "mobile": "9302462003",
          "email": "varun.rao@sahyadri-auto.test",
          "employee_code": "SAC1026",
          "department": "Quality",
          "designation": "Manager",
          "source": "registration",
          "company_name": "Sahyadri Auto Components Ltd",
          "registration_id": "REG-104-026"
        },
        "by_session": {
          "94995b90-ab5a-4420-abfa-3b941ee00c64": {
            "points": 4785,
            "rank": 1,
            "correct": 6
          }
        },
        "total_points": 4785,
        "program_rank": 1,
        "accuracy": 1
      },
      {
        "participant": {
          "id": "d082a5d0-7e47-403f-af2f-eb7104945682",
          "full_name": "Anjali Rao",
          "mobile": "9111853884",
          "email": "anjali.rao@sahyadri-auto.test",
          "employee_code": "SAC1017",
          "department": "Quality",
          "designation": "Executive",
          "source": "registration",
          "company_name": "Sahyadri Auto Components Ltd",
          "registration_id": "REG-104-017"
        },
        "by_session": {
          "94995b90-ab5a-4420-abfa-3b941ee00c64": {
            "points": 4635,
            "rank": 2,
            "correct": 6
          }
        },
        "total_points": 4635,
        "program_rank": 2,
        "accuracy": 1
      }
    ],
    "questions": [
      {
        "session_id": "94995b90-ab5a-4420-abfa-3b941ee00c64",
        "slide_id": "9162bf2d-97a9-4b82-a761-b95950ec0cdd",
        "title": "Which of these is a sign of active listening?",
        "answered": 26,
        "correct": 14,
        "accuracy": 0.538
      },
      {
        "session_id": "94995b90-ab5a-4420-abfa-3b941ee00c64",
        "slide_id": "b310765f-92f7-40aa-a0d5-3bab2bf30106",
        "title": "What is the best first step when giving feedback to a colleague?",
        "answered": 26,
        "correct": 15,
        "accuracy": 0.577
      }
    ]
  },
  "open_ended": [
    {
      "session_id": "ef24d8a0-71a7-4b1a-a073-b414a10d2170",
      "slide_id": "e069f84f-31a1-4510-acf2-1acaaf9a8de2",
      "question": "What could be improved?",
      "answers": [
        {
          "text": "AC was too cold",
          "participant_name": "Varun Rao",
          "submitted_at": "2026-11-17T11:58:07.688Z"
        },
        {
          "text": "Fewer theory slides",
          "participant_name": "Yash Deshpande",
          "submitted_at": "2026-11-17T11:56:52.841Z"
        }
      ]
    }
  ]
}
```

#### `GET /trainers/{id}/report`

Trainer scores across programs over time (no participant names).

- **Auth**: Admin: `Authorization: Bearer <token>`. Roles: `super_admin`, `admin`
- **operationId**: `trainerReport` · mock from phase 5
- **Response 200**: [`TrainerReport`](#trainerreport)
- **Errors**: `NOT_FOUND`

Response example:

```json
{
  "generated_at": "2026-12-01T05:30:00.000Z",
  "trainer": {
    "id": "874f516c-8c2b-4e2d-ae0f-58309d947fc8",
    "name": "Dr. Kavita Rane",
    "organisation": "Rane Learning Studio"
  },
  "overall_average": null,
  "programs": [
    {
      "program_id": "81c1468f-5967-4c8d-accb-9f5de3087108",
      "title": "Effective Communication",
      "company_name": "ABC Pvt Ltd",
      "start_date": "2026-12-12",
      "end_date": "2026-12-13",
      "role": "lead",
      "overall_score": null,
      "response_rate": 0,
      "statements": [
        {
          "label": "Overall satisfaction",
          "average": null,
          "count": 0,
          "min": 1,
          "max": 5
        },
        {
          "label": "Trainer's knowledge and delivery",
          "average": null,
          "count": 0,
          "min": 1,
          "max": 5
        }
      ]
    },
    {
      "program_id": "6424b579-b149-4440-ae99-29ffb90d0cd1",
      "title": "Effective Communication",
      "company_name": "ABC Pvt Ltd",
      "start_date": "2027-01-08",
      "end_date": "2027-01-09",
      "role": "lead",
      "overall_score": null,
      "response_rate": null,
      "statements": []
    }
  ]
}
```

#### `POST /trainers/{id}/view-link`

Create the trainer's read-only link (replaces the previous one). The trainer opens the link and sees their own combined scores, never participant names. It is not a login. A new link revokes the old one. It expires after 90 days.

- **Auth**: Admin: `Authorization: Bearer <token>`. Roles: `super_admin`, `admin`
- **operationId**: `createTrainerViewLink` · mock from phase 5
- **Response 201**: [`TrainerViewLink`](#trainerviewlink)
- **Errors**: `NOT_FOUND`

Response example:

```json
{
  "link_url": "https://pulse.example.org/t/u9xkQiCADr-GOto181pLVgHZNoxX3dKVvkyjYWtQ2qI",
  "token_expires_at": "2027-03-01T05:30:00.000Z"
}
```

#### `GET /trainer-view/report`

The trainer's own report, opened through their read-only link. Same content as GET /trainers/{id}/report for the trainer the token belongs to. Combined scores only.

- **Auth**: Trainer read-only link: `X-Trainer-Token: <token>` (from the link `/t/{token}`, not a login)
- **operationId**: `trainerViewReport` · mock from phase 5
- **Response 200**: [`TrainerReport`](#trainerreport)
- **Errors**: `TOKEN_MISSING`, `TOKEN_INVALID`, `TOKEN_EXPIRED`, `TOKEN_REVOKED`

Response example:

```json
{
  "generated_at": "2026-12-01T05:30:00.000Z",
  "trainer": {
    "id": "874f516c-8c2b-4e2d-ae0f-58309d947fc8",
    "name": "Dr. Kavita Rane",
    "organisation": "Rane Learning Studio"
  },
  "overall_average": null,
  "programs": [
    {
      "program_id": "81c1468f-5967-4c8d-accb-9f5de3087108",
      "title": "Effective Communication",
      "company_name": "ABC Pvt Ltd",
      "start_date": "2026-12-12",
      "end_date": "2026-12-13",
      "role": "lead",
      "overall_score": null,
      "response_rate": 0,
      "statements": [
        {
          "label": "Overall satisfaction",
          "average": null,
          "count": 0,
          "min": 1,
          "max": 5
        },
        {
          "label": "Trainer's knowledge and delivery",
          "average": null,
          "count": 0,
          "min": 1,
          "max": 5
        }
      ]
    },
    {
      "program_id": "6424b579-b149-4440-ae99-29ffb90d0cd1",
      "title": "Effective Communication",
      "company_name": "ABC Pvt Ltd",
      "start_date": "2027-01-08",
      "end_date": "2027-01-09",
      "role": "lead",
      "overall_score": null,
      "response_rate": null,
      "statements": []
    }
  ]
}
```

#### `GET /companies/{id}/report`

Summary for the client company. ?include_names=true adds participant names.

- **Auth**: Admin: `Authorization: Bearer <token>`. Roles: `super_admin`, `admin`
- **operationId**: `companyReport` · mock from phase 5
- **Query**: `include_names` (Company report only. Default false.)
- **Response 200**: [`CompanyReport`](#companyreport)
- **Errors**: `NOT_FOUND`

Response example (long arrays shortened):

```json
{
  "generated_at": "2026-12-01T05:30:00.000Z",
  "company": {
    "id": "6b9eaf03-ccb3-4023-a7ac-f0f741ec65ae",
    "name": "ABC Pvt Ltd",
    "logo_url": null
  },
  "include_names": true,
  "programs": [
    {
      "program_id": "6424b579-b149-4440-ae99-29ffb90d0cd1",
      "title": "Effective Communication",
      "start_date": "2027-01-08",
      "end_date": "2027-01-09",
      "trainers": ["Dr. Kavita Rane"],
      "participant_count": 0,
      "attendance": 0,
      "overall_score": null,
      "average_quiz_accuracy": null,
      "participants": []
    },
    {
      "program_id": "81c1468f-5967-4c8d-accb-9f5de3087108",
      "title": "Effective Communication",
      "start_date": "2026-12-12",
      "end_date": "2026-12-13",
      "trainers": ["Dr. Kavita Rane"],
      "participant_count": 31,
      "attendance": 0,
      "overall_score": null,
      "average_quiz_accuracy": null,
      "participants": [
        {
          "full_name": "Aditya Chavan",
          "employee_code": "ABC1026",
          "department": "Production",
          "quiz_points": 0,
          "feedback_submitted": false
        },
        {
          "full_name": "Akash Kapoor",
          "employee_code": "ABC1021",
          "department": "HR",
          "quiz_points": 0,
          "feedback_submitted": false
        }
      ]
    }
  ]
}
```

### Participant

#### `GET /me`

Who am I: participant, program and its sessions. Sets first_opened_at the first time.

- **Auth**: Participant: `X-Participant-Token: <token>`
- **operationId**: `participantMe` · mock from phase 1
- **Response 200**: [`MeResponse`](#meresponse)

Response example:

```json
{
  "participant": {
    "id": "1843281e-e127-4eb3-ac43-49b4c745d047",
    "full_name": "Vikram More",
    "first_name": "Vikram"
  },
  "program": {
    "id": "81c1468f-5967-4c8d-accb-9f5de3087108",
    "title": "Effective Communication",
    "company_name": "ABC Pvt Ltd",
    "company_logo_url": null,
    "show_client_logo": true,
    "start_date": "2026-12-12",
    "end_date": "2026-12-13"
  },
  "token_source": "whatsapp_link",
  "sessions": []
}
```

#### `POST /join`

Backup entry with the 6-digit join code + mobile + name. Returns a token. Mobile is cleaned, then matched to an enrolled participant of the session's program. No match: walk-in if the session allows it, else MOBILE_NOT_REGISTERED. The token returned is a NEW join-code token (never the person's WhatsApp token) so reports can flag join_code entries. Rate limited.

- **Auth**: Public (no auth)
- **operationId**: `join` · mock from phase 1
- **Body**: [`JoinRequest`](#joinrequest)
- **Response 200**: [`JoinResponse`](#joinresponse)
- **Errors**: `JOIN_CODE_INVALID`, `MOBILE_INVALID`, `MOBILE_NOT_REGISTERED`, `SESSION_CLOSED`, `RATE_LIMITED`

Request example:

```json
{
  "join_code": "982152",
  "mobile": "09757007613",
  "name": "Vikram More"
}
```

Response example:

```json
{
  "token": "1SjqwO6CkoUksOeGvgY-fVsXP0ZOgWkn5YsBFrmKyRk",
  "session_id": "0e363056-e22c-4800-abee-50a10c0ad017",
  "first_name": "Vikram",
  "is_walkin": false
}
```

#### `POST /me/report-wrong-person`

'Not you?' — logs a wrong-link report for the admin.

- **Auth**: Participant: `X-Participant-Token: <token>`
- **operationId**: `reportWrongPerson` · mock from phase 1
- **Body**: [`ReportWrongPersonRequest`](#reportwrongpersonrequest)
- **Response 200**: [`Ok`](#ok)

Request example:

```json
{
  "note": "This is my colleague's link"
}
```

Response example:

```json
{
  "ok": true
}
```

#### `GET /sessions/{id}/participant-state`

Phone state: current slide (presenter pace) or all slides (audience pace), own answers, server_now. Polled every 1.5 to 2 s. Also records the visit (session_participations.joined_at / last_seen_at). Draft sessions return SESSION_NOT_LIVE; the phone shows a waiting page and keeps polling. Closed sessions still return state (status=closed) so the phone can show the thank-you page and score.

- **Auth**: Participant: `X-Participant-Token: <token>`
- **operationId**: `participantState` · mock from phase 3
- **Response 200**: [`ParticipantState`](#participantstate)
- **Errors**: `NOT_FOUND`, `NOT_IN_PROGRAM`, `SESSION_NOT_LIVE`

Response example:

```json
{
  "server_now": "2026-12-13T10:30:06.200Z",
  "version": 42,
  "session": {
    "id": "0e363056-e22c-4800-abee-50a10c0ad017",
    "title": "Final Quiz",
    "pace_mode": "presenter",
    "status": "live",
    "opens_at": null,
    "closes_at": null,
    "is_open": true
  },
  "participant": {
    "id": "1843281e-e127-4eb3-ac43-49b4c745d047",
    "first_name": "Vikram",
    "display_name": "Vikram M."
  },
  "join_source": "whatsapp_link",
  "current_slide": {
    "id": "e9f1fdba-6e09-4e0a-ad3e-92271de198dd",
    "position": 1,
    "type": "quiz_select",
    "title": "Which of these is a sign of active listening?",
    "description": null,
    "image_url": null,
    "layout": "default",
    "settings": {
      "required": false,
      "show_results_on_phones": true,
      "hide_results_until_reveal": false,
      "allow_change_answer": false,
      "points_enabled": true,
      "speed_bonus": true
    },
    "time_limit_sec": 20,
    "options": [
      {
        "id": "0f9e5f05-afb8-4c98-a285-a226892b2a39",
        "position": 0,
        "label": "Paraphrasing what the speaker said",
        "image_url": null,
        "kind": "option",
        "meta": {
          "color": "red",
          "shape": "triangle"
        }
      },
      {
        "id": "bef1248b-f304-49df-ac32-ffad8a398d74",
        "position": 1,
        "label": "Planning your reply while they speak",
        "image_url": null,
        "kind": "option",
        "meta": {
          "color": "blue",
          "shape": "diamond"
        }
      },
      {
        "id": "e2c2bade-119a-494d-a603-ff0d1fb59549",
        "position": 2,
        "label": "Checking your phone briefly",
        "image_url": null,
        "kind": "option",
        "meta": {
          "color": "amber",
          "shape": "circle"
        }
      },
      {
        "id": "39e50f1b-8c13-4fb9-a71e-3b286008e9ff",
        "position": 3,
        "label": "Finishing their sentences",
        "image_url": null,
        "kind": "option",
        "meta": {
          "color": "green",
          "shape": "square"
        }
      }
    ]
  },
  "slide_state": {
    "slide_id": "e9f1fdba-6e09-4e0a-ad3e-92271de198dd",
    "results_visible": false,
    "voting_locked": false,
    "quiz_started_at": "2026-12-13T10:30:00.000Z",
    "quiz_ends_at": "2026-12-13T10:30:20.000Z",
    "quiz_status": "running"
  },
  "slides": null,
  "last_slide_id": null,
  "completed_at": null,
  "my_responses": [],
  "results": null,
  "quiz_outcome": null,
  "my_score": {
    "points": 0,
    "rank": null,
    "total_players": 27
  }
}
```

#### `POST /sessions/{id}/responses`

Save an answer (one per participant per slide; feedback can be changed if the slide allows).

- **Auth**: Participant: `X-Participant-Token: <token>`
- **operationId**: `submitResponse` · mock from phase 3
- **Body**: [`ResponseSubmitRequest`](#responsesubmitrequest)
- **Response 200**: [`ResponseReceipt`](#responsereceipt)
- **Errors**: `NOT_FOUND`, `NOT_IN_PROGRAM`, `SESSION_NOT_LIVE`, `SESSION_NOT_OPEN_YET`, `SESSION_CLOSED`, `SLIDE_NOT_FOUND`, `SLIDE_NOT_ACTIVE`, `SLIDE_NOT_INTERACTIVE`, `VOTING_LOCKED`, `ANSWER_LOCKED`, `INVALID_ANSWER`, `QUIZ_NOT_STARTED`, `QUIZ_TIME_UP`

Request example:

```json
{
  "slide_id": "72c34d47-e63e-4086-ab34-9f57b9ffe436",
  "answer": {
    "ratings": {
      "0ce713af-2e7c-47f4-af43-4e2a92c6255d": 5
    }
  },
  "client_submission_id": "c0f3a9d2-7b1e-4a8a-9f1b-2c5d8e7a1b33"
}
```

Response example:

```json
{
  "response": {
    "slide_id": "72c34d47-e63e-4086-ab34-9f57b9ffe436",
    "answer": {
      "ratings": {
        "0ce713af-2e7c-47f4-af43-4e2a92c6255d": 5
      }
    },
    "submitted_at": "2026-12-13T10:30:02.000Z",
    "updated_at": "2026-12-13T10:30:02.000Z",
    "moderation_status": null
  },
  "accepted": true,
  "replayed": false
}
```

#### `POST /sessions/{id}/progress`

Self-paced: remember the slide the participant is on (for resume).

- **Auth**: Participant: `X-Participant-Token: <token>`
- **operationId**: `saveProgress` · mock from phase 4
- **Body**: [`ProgressRequest`](#progressrequest)
- **Response 200**: [`Ok`](#ok)
- **Errors**: `NOT_FOUND`, `SLIDE_NOT_FOUND`, `SESSION_CLOSED`

#### `POST /sessions/{id}/complete`

Self-paced: 'Submit feedback' pressed. Checks required slides.

- **Auth**: Participant: `X-Participant-Token: <token>`
- **operationId**: `completeSession` · mock from phase 4
- **Body**: [`CompleteRequest`](#completerequest)
- **Response 200**: [`Ok`](#ok)
- **Errors**: `NOT_FOUND`, `SESSION_CLOSED`, `INVALID_ANSWER`

#### `GET /sessions/{id}/my-score`

Own points and rank in this session.

- **Auth**: Participant: `X-Participant-Token: <token>`
- **operationId**: `myScore` · mock from phase 4
- **Response 200**: [`MyScore`](#myscore)
- **Errors**: `NOT_FOUND`, `NOT_IN_PROGRAM`

Response example:

```json
{
  "session_id": "0e363056-e22c-4800-abee-50a10c0ad017",
  "points": 3410,
  "rank": 4,
  "total_players": 27,
  "correct_count": 4,
  "question_count": 6
}
```

#### `POST /sessions/{id}/qna`

Ask a question on a Q&A slide.

- **Auth**: Participant: `X-Participant-Token: <token>`
- **operationId**: `createQna` · mock from phase 3
- **Body**: [`QnaCreateRequest`](#qnacreaterequest)
- **Response 201**: [`QnaQuestion`](#qnaquestion)
- **Errors**: `NOT_FOUND`, `SESSION_CLOSED`, `SLIDE_NOT_FOUND`, `VOTING_LOCKED`, `QNA_LIMIT_REACHED`

Request example:

```json
{
  "slide_id": "4ce093f8-27b7-4db4-a402-83fa46d4d7d1",
  "text": "How do I give feedback to my manager?"
}
```

#### `POST /qna/{id}/upvote`

Toggle own upvote on a question.

- **Auth**: Participant: `X-Participant-Token: <token>`
- **operationId**: `upvoteQna` · mock from phase 3
- **Response 200**: [`UpvoteResponse`](#upvoteresponse)
- **Errors**: `NOT_FOUND`, `SESSION_CLOSED`

## Schemas

Field tables for every schema. "req" = always present in responses / required in requests. Full JSON Schema in [openapi.yaml](openapi.yaml).

### ActorType

Type: `admin` \| `participant` \| `portal` \| `system`

### AdminRole

Type: `super_admin` \| `admin` \| `presenter`

### AdminUser

| Field        | Type                    | Req | Notes                                                   |
| ------------ | ----------------------- | --- | ------------------------------------------------------- |
| `id`         | string (uuid)           | yes | UUID                                                    |
| `name`       | string                  | yes |                                                         |
| `email`      | string (email)          | yes |                                                         |
| `role`       | [AdminRole](#adminrole) | yes |                                                         |
| `is_active`  | boolean                 | yes |                                                         |
| `created_at` | string (date-time)      | yes | ISO 8601 timestamp, UTC (e.g. 2026-12-12T09:30:00.000Z) |

### AdminUserInput

| Field       | Type                    | Req | Notes                           |
| ----------- | ----------------------- | --- | ------------------------------- |
| `name`      | string                  | yes |                                 |
| `email`     | string (email)          | yes |                                 |
| `role`      | [AdminRole](#adminrole) | yes |                                 |
| `is_active` | boolean                 |     |                                 |
| `password`  | string                  |     | Only when creating or resetting |

### AdminUserList

| Field   | Type                      | Req | Notes |
| ------- | ------------------------- | --- | ----- |
| `items` | [AdminUser](#adminuser)[] | yes |       |

### Answer

Shape depends on the slide type, see Answer_<type> schemas

Type: object \| object \| object \| object \| object \| object \| object \| object \| object

### Answer_grid_2x2

| Field       | Type          | Req | Notes |
| ----------- | ------------- | --- | ----- |
| `positions` | map of object | yes |       |

### Answer_guess_number

| Field   | Type   | Req | Notes |
| ------- | ------ | --- | ----- |
| `value` | number | yes |       |

### Answer_hundred_points

| Field    | Type           | Req | Notes |
| -------- | -------------- | --- | ----- |
| `points` | map of integer | yes |       |

### Answer_multiple_choice

| Field        | Type            | Req | Notes |
| ------------ | --------------- | --- | ----- |
| `option_ids` | string (uuid)[] | yes |       |

### Answer_open_ended

| Field  | Type   | Req | Notes |
| ------ | ------ | --- | ----- |
| `text` | string | yes |       |

### Answer_quick_form

| Field    | Type                               | Req | Notes |
| -------- | ---------------------------------- | --- | ----- |
| `fields` | map of string \| number \| boolean | yes |       |

### Answer_quiz_select

| Field        | Type            | Req | Notes |
| ------------ | --------------- | --- | ----- |
| `option_ids` | string (uuid)[] | yes |       |

### Answer_quiz_type_answer

| Field  | Type   | Req | Notes |
| ------ | ------ | --- | ----- |
| `text` | string | yes |       |

### Answer_ranking

| Field   | Type            | Req | Notes |
| ------- | --------------- | --- | ----- |
| `order` | string (uuid)[] | yes |       |

### Answer_scales

| Field     | Type           | Req | Notes |
| --------- | -------------- | --- | ----- |
| `ratings` | map of integer | yes |       |

### Answer_word_cloud

| Field   | Type     | Req | Notes |
| ------- | -------- | --- | ----- |
| `words` | string[] | yes |       |

### ApiError

Error format used by every endpoint.

| Field   | Type   | Req | Notes |
| ------- | ------ | --- | ----- |
| `error` | object | yes |       |

### ChoiceResults

| Field             | Type                               | Req | Notes |
| ----------------- | ---------------------------------- | --- | ----- |
| `slide_id`        | string (uuid)                      | yes | UUID  |
| `total_responses` | integer                            | yes |       |
| `type`            | `multiple_choice` \| `quiz_select` | yes |       |
| `options`         | object[]                           | yes |       |

### Company

| Field           | Type                   | Req | Notes                                                   |
| --------------- | ---------------------- | --- | ------------------------------------------------------- |
| `id`            | string (uuid)          | yes | UUID                                                    |
| `name`          | string                 | yes |                                                         |
| `industry`      | string \| null         | yes |                                                         |
| `city`          | string \| null         | yes |                                                         |
| `contact_name`  | string \| null         | yes |                                                         |
| `contact_email` | string (email) \| null | yes |                                                         |
| `contact_phone` | string \| null         | yes |                                                         |
| `logo_url`      | string \| null         | yes |                                                         |
| `created_at`    | string (date-time)     | yes | ISO 8601 timestamp, UTC (e.g. 2026-12-12T09:30:00.000Z) |
| `program_count` | integer                | yes | Computed: programs for this company                     |

### CompanyInput

| Field           | Type                   | Req | Notes |
| --------------- | ---------------------- | --- | ----- |
| `name`          | string                 | yes |       |
| `industry`      | string \| null         |     |       |
| `city`          | string \| null         |     |       |
| `contact_name`  | string \| null         |     |       |
| `contact_email` | string (email) \| null |     |       |
| `contact_phone` | string \| null         |     |       |
| `logo_url`      | string \| null         |     |       |

### CompanyList

| Field       | Type                  | Req | Notes |
| ----------- | --------------------- | --- | ----- |
| `items`     | [Company](#company)[] | yes |       |
| `total`     | integer               | yes |       |
| `page`      | integer               | yes |       |
| `page_size` | integer               | yes |       |

### CompanyReport

| Field           | Type               | Req | Notes                                                   |
| --------------- | ------------------ | --- | ------------------------------------------------------- |
| `generated_at`  | string (date-time) | yes | ISO 8601 timestamp, UTC (e.g. 2026-12-12T09:30:00.000Z) |
| `company`       | object             | yes |                                                         |
| `include_names` | boolean            | yes |                                                         |
| `programs`      | object[]           | yes |                                                         |

### CompanyReportQuery

| Field           | Type              | Req | Notes                               |
| --------------- | ----------------- | --- | ----------------------------------- |
| `include_names` | `true` \| `false` |     | Company report only. Default false. |

### CompleteRequest

| Field | Type | Req | Notes |
| ----- | ---- | --- | ----- |

### ControlAction

Type: `goto_slide` \| `show_results` \| `hide_results` \| `lock` \| `unlock` \| `start_quiz` \| `end_quiz` \| `reset_slide`

### ControlRequest

| Field      | Type                            | Req | Notes                                                                |
| ---------- | ------------------------------- | --- | -------------------------------------------------------------------- |
| `action`   | [ControlAction](#controlaction) | yes |                                                                      |
| `slide_id` | string (uuid)                   |     | Required for goto_slide. Other actions default to the current slide. |

### DashboardStats

| Field                    | Type                  | Req | Notes                                              |
| ------------------------ | --------------------- | --- | -------------------------------------------------- |
| `programs_this_month`    | integer               | yes |                                                    |
| `average_trainer_rating` | number \| null        | yes |                                                    |
| `response_rate`          | number \| null        | yes | 0 to 1, across sessions closed in the last 90 days |
| `live_sessions`          | object[]              | yes |                                                    |
| `upcoming_sessions`      | object[]              | yes |                                                    |
| `recent_programs`        | [Program](#program)[] | yes |                                                    |

### Deck

| Field               | Type                                    | Req | Notes                                                   |
| ------------------- | --------------------------------------- | --- | ------------------------------------------------------- |
| `id`                | string (uuid)                           | yes | UUID                                                    |
| `title`             | string                                  | yes |                                                         |
| `description`       | string \| null                          | yes |                                                         |
| `is_template`       | boolean                                 | yes |                                                         |
| `template_category` | `feedback` \| `quiz` \| `other` \| null | yes |                                                         |
| `default_pace_mode` | `presenter` \| `audience` \| null       | yes |                                                         |
| `source_deck_id`    | string (uuid) \| null                   | yes |                                                         |
| `theme`             | [DeckTheme](#decktheme)                 | yes |                                                         |
| `slide_count`       | integer                                 | yes |                                                         |
| `session_count`     | integer                                 | yes |                                                         |
| `created_by`        | string (uuid) \| null                   | yes |                                                         |
| `created_at`        | string (date-time)                      | yes | ISO 8601 timestamp, UTC (e.g. 2026-12-12T09:30:00.000Z) |
| `updated_at`        | string (date-time)                      | yes | ISO 8601 timestamp, UTC (e.g. 2026-12-12T09:30:00.000Z) |

### DeckDuplicateRequest

| Field         | Type    | Req | Notes |
| ------------- | ------- | --- | ----- |
| `title`       | string  |     |       |
| `is_template` | boolean |     |       |

### DeckInput

| Field               | Type                                    | Req | Notes |
| ------------------- | --------------------------------------- | --- | ----- |
| `title`             | string                                  | yes |       |
| `description`       | string \| null                          |     |       |
| `is_template`       | boolean                                 |     |       |
| `template_category` | `feedback` \| `quiz` \| `other` \| null |     |       |
| `default_pace_mode` | `presenter` \| `audience` \| null       |     |       |
| `theme`             | [DeckTheme](#decktheme)                 |     |       |

### DeckList

| Field   | Type            | Req | Notes |
| ------- | --------------- | --- | ----- |
| `items` | [Deck](#deck)[] | yes |       |

### DeckTheme

| Field              | Type                    | Req | Notes |
| ------------------ | ----------------------- | --- | ----- |
| `name`             | [ThemeName](#themename) | yes |       |
| `show_client_logo` | boolean                 | yes |       |

### DeckUpdateRequest

| Field               | Type                                    | Req | Notes |
| ------------------- | --------------------------------------- | --- | ----- |
| `title`             | string                                  |     |       |
| `description`       | string \| null                          |     |       |
| `is_template`       | boolean                                 |     |       |
| `template_category` | `feedback` \| `quiz` \| `other` \| null |     |       |
| `default_pace_mode` | `presenter` \| `audience` \| null       |     |       |
| `theme`             | [DeckTheme](#decktheme)                 |     |       |

### DeckWithSlides

| Field               | Type                                    | Req | Notes                                                   |
| ------------------- | --------------------------------------- | --- | ------------------------------------------------------- |
| `id`                | string (uuid)                           | yes | UUID                                                    |
| `title`             | string                                  | yes |                                                         |
| `description`       | string \| null                          | yes |                                                         |
| `is_template`       | boolean                                 | yes |                                                         |
| `template_category` | `feedback` \| `quiz` \| `other` \| null | yes |                                                         |
| `default_pace_mode` | `presenter` \| `audience` \| null       | yes |                                                         |
| `source_deck_id`    | string (uuid) \| null                   | yes |                                                         |
| `theme`             | [DeckTheme](#decktheme)                 | yes |                                                         |
| `slide_count`       | integer                                 | yes |                                                         |
| `session_count`     | integer                                 | yes |                                                         |
| `created_by`        | string (uuid) \| null                   | yes |                                                         |
| `created_at`        | string (date-time)                      | yes | ISO 8601 timestamp, UTC (e.g. 2026-12-12T09:30:00.000Z) |
| `updated_at`        | string (date-time)                      | yes | ISO 8601 timestamp, UTC (e.g. 2026-12-12T09:30:00.000Z) |
| `slides`            | [Slide](#slide)[]                       | yes |                                                         |

### DeliveryMode

Type: `in_person` \| `online`

### ErrorCode

Type: `VALIDATION_ERROR` \| `UNAUTHORIZED` \| `FORBIDDEN` \| `NOT_FOUND` \| `CONFLICT` \| `RATE_LIMITED` \| `INTERNAL_ERROR` \| `NOT_IMPLEMENTED` \| `INVALID_CREDENTIALS` \| `ACCOUNT_DISABLED` \| `PORTAL_KEY_INVALID` \| `TOKEN_MISSING` \| `TOKEN_INVALID` \| `TOKEN_EXPIRED` \| `TOKEN_REVOKED` \| `NOT_IN_PROGRAM` \| `JOIN_CODE_INVALID` \| `MOBILE_INVALID` \| `MOBILE_NOT_REGISTERED` \| `SESSION_NOT_LIVE` \| `SESSION_NOT_OPEN_YET` \| `SESSION_CLOSED` \| `SESSION_ALREADY_LIVE` \| `SLIDE_NOT_FOUND` \| `SLIDE_NOT_ACTIVE` \| `SLIDE_NOT_INTERACTIVE` \| `VOTING_LOCKED` \| `ANSWER_LOCKED` \| `INVALID_ANSWER` \| `QUIZ_NOT_STARTED` \| `QUIZ_TIME_UP` \| `QNA_LIMIT_REACHED` \| `TEMPLATE_READ_ONLY` \| `DECK_HAS_SESSIONS` \| `UPLOAD_TOO_LARGE` \| `UNSUPPORTED_MEDIA_TYPE` \| `EVENTS_NOT_CONFIGURED` \| `EVENTS_API_FAILED`

### EventFeedbackForm

Questions are public (no answers or names in here). The participant is checked by the Development Team API, not by this endpoint.

| Field            | Type                                          | Req | Notes                                                   |
| ---------------- | --------------------------------------------- | --- | ------------------------------------------------------- |
| `event_id`       | integer                                       | yes | MCCIA event id (the program's external id).             |
| `title`          | string                                        | yes |                                                         |
| `event_title`    | string                                        | yes |                                                         |
| `source_deck_id` | string (uuid)                                 | yes | The template this form was made from.                   |
| `published_at`   | string (date-time)                            | yes | ISO 8601 timestamp, UTC (e.g. 2026-12-12T09:30:00.000Z) |
| `question_count` | integer                                       | yes | How many question_ids the form uses.                    |
| `screens`        | [EventFeedbackScreen](#eventfeedbackscreen)[] | yes |                                                         |

### EventFeedbackPublishRequest

| Field              | Type          | Req | Notes                                                        |
| ------------------ | ------------- | --- | ------------------------------------------------------------ |
| `template_deck_id` | string (uuid) | yes | A feedback template. Its questions are copied into the form. |

### EventFeedbackScreen

| Field                    | Type                                  | Req | Notes                                                                                           |
| ------------------------ | ------------------------------------- | --- | ----------------------------------------------------------------------------------------------- |
| `screen_id`              | string (uuid)                         | yes | The slide this screen comes from. It does not change when the form is published again.          |
| `required`               | boolean                               | yes |                                                                                                 |
| `slide`                  | [ParticipantSlide](#participantslide) | yes |                                                                                                 |
| `question_id`            | integer \| null                       | yes | The id sent to the Development Team API. Null on rating slides: they have one id per statement. |
| `statement_question_ids` | map of integer \| null                | yes | Rating slides only: statement option id → the question_id of that statement.                    |

### EventFeedbackSetup

| Field        | Type                                            | Req | Notes                                           |
| ------------ | ----------------------------------------------- | --- | ----------------------------------------------- |
| `program_id` | string (uuid)                                   | yes | UUID                                            |
| `event_id`   | integer \| null                                 | yes | Null while the program has no numeric event id. |
| `form`       | [EventFeedbackForm](#eventfeedbackform) \| null | yes |                                                 |

### EventScreen

What the main screen at an event shows, counted from the feedbacks this app sent to the Development Team API.

| Field                | Type                                          | Req | Notes                                                                  |
| -------------------- | --------------------------------------------- | --- | ---------------------------------------------------------------------- |
| `event_id`           | integer                                       | yes |                                                                        |
| `event_title`        | string                                        | yes | The program's title, or the event id when no program has this event id |
| `total`              | integer                                       | yes | Feedbacks submitted and accepted by the Development Team API           |
| `questions`          | [EventScreenQuestion](#eventscreenquestion)[] | yes | In question order. Empty until the form is known.                      |
| `last_submission_at` | string (date-time) \| null                    | yes |                                                                        |
| `updated_at`         | string (date-time)                            | yes | ISO 8601 timestamp, UTC (e.g. 2026-12-12T09:30:00.000Z)                |

### EventScreenQuestion

| Field         | Type    | Req | Notes                                                  |
| ------------- | ------- | --- | ------------------------------------------------------ |
| `question_id` | integer | yes |                                                        |
| `label`       | string  | yes | The question as the participant sees it                |
| `count`       | integer | yes | How many feedbacks included an answer to this question |

### EventSyncResult

| Field       | Type                                | Req | Notes                                                                                                            |
| ----------- | ----------------------------------- | --- | ---------------------------------------------------------------------------------------------------------------- |
| `at`        | string (date-time)                  | yes | ISO 8601 timestamp, UTC (e.g. 2026-12-12T09:30:00.000Z)                                                          |
| `ok`        | boolean                             | yes |                                                                                                                  |
| `source`    | [EventSyncSource](#eventsyncsource) | yes |                                                                                                                  |
| `trigger`   | `button` \| `automatic`             | yes |                                                                                                                  |
| `by`        | string \| null                      | yes | Name of the person who pressed Sync. Null for an automatic sync.                                                 |
| `fetched`   | integer                             | yes | Events received                                                                                                  |
| `created`   | integer                             | yes | New programs made                                                                                                |
| `updated`   | integer                             | yes | Existing programs whose details changed                                                                          |
| `unchanged` | integer                             | yes |                                                                                                                  |
| `older`     | integer                             | yes | Events that were already over for longer than EVENTS_PAST_DAYS (default 90 days) and were left out. 0 when none. |
| `skipped`   | integer                             | yes | Events that could not be used (no id, no title or no date)                                                       |
| `problems`  | string[]                            | yes | Plain-language notes about skipped events (at most 10)                                                           |
| `error`     | string \| null                      | yes | Why the sync failed. Null when ok.                                                                               |

### EventSyncSource

events_api = the real MCCIA events system (EVENTS_API_URL). sample = a few made-up events for local testing, used only when no address is set.

Type: `events_api` \| `sample`

### EventSyncStatus

| Field          | Type                                        | Req | Notes                                                      |
| -------------- | ------------------------------------------- | --- | ---------------------------------------------------------- |
| `configured`   | boolean                                     | yes | False when there is no events address and no sample events |
| `source`       | [EventSyncSource](#eventsyncsource) \| null | yes |                                                            |
| `auto_minutes` | integer \| null                             | yes | Minutes between automatic syncs. Null = no automatic sync. |
| `last`         | [EventSyncResult](#eventsyncresult) \| null | yes | The latest attempt, successful or not                      |

### FormFieldMeta

| Field         | Type                            | Req | Notes         |
| ------------- | ------------------------------- | --- | ------------- |
| `field_type`  | [FormFieldType](#formfieldtype) | yes |               |
| `required`    | boolean                         | yes |               |
| `choices`     | string[]                        | yes | dropdown only |
| `placeholder` | string                          | yes |               |

### FormFieldType

Type: `text` \| `number` \| `email` \| `dropdown` \| `checkbox`

### GridResults

| Field             | Type          | Req | Notes |
| ----------------- | ------------- | --- | ----- |
| `slide_id`        | string (uuid) | yes | UUID  |
| `total_responses` | integer       | yes |       |
| `type`            | `"grid_2x2"`  | yes |       |
| `min`             | number        | yes |       |
| `max`             | number        | yes |       |
| `items`           | object[]      | yes |       |

### GuessNumberResults

| Field             | Type             | Req | Notes                         |
| ----------------- | ---------------- | --- | ----------------------------- |
| `slide_id`        | string (uuid)    | yes | UUID                          |
| `total_responses` | integer          | yes |                               |
| `type`            | `"guess_number"` | yes |                               |
| `min`             | number           | yes |                               |
| `max`             | number           | yes |                               |
| `values`          | object[]         | yes |                               |
| `average`         | number \| null   | yes |                               |
| `median`          | number \| null   | yes |                               |
| `correct_value`   | number \| null   | yes | Only once results are visible |

### HundredPointsResults

| Field             | Type               | Req | Notes |
| ----------------- | ------------------ | --- | ----- |
| `slide_id`        | string (uuid)      | yes | UUID  |
| `total_responses` | integer            | yes |       |
| `type`            | `"hundred_points"` | yes |       |
| `options`         | object[]           | yes |       |

### JoinRequest

| Field       | Type   | Req | Notes |
| ----------- | ------ | --- | ----- |
| `join_code` | string | yes |       |
| `mobile`    | string | yes |       |
| `name`      | string | yes |       |

### JoinResponse

| Field        | Type          | Req | Notes                                 |
| ------------ | ------------- | --- | ------------------------------------- |
| `token`      | string        | yes | Store and send as X-Participant-Token |
| `session_id` | string (uuid) | yes | UUID                                  |
| `first_name` | string        | yes |                                       |
| `is_walkin`  | boolean       | yes |                                       |

### JoinSource

Type: `whatsapp_link` \| `join_code`

### Leaderboard

| Field                 | Type                                    | Req | Notes                                                      |
| --------------------- | --------------------------------------- | --- | ---------------------------------------------------------- |
| `session_id`          | string (uuid)                           | yes | UUID                                                       |
| `entries`             | [LeaderboardEntry](#leaderboardentry)[] | yes |                                                            |
| `total_players`       | integer                                 | yes |                                                            |
| `quiz_slides_counted` | integer                                 | yes | Quiz slides whose timer has ended (or been started) so far |

### LeaderboardEntry

| Field            | Type                  | Req | Notes                                                       |
| ---------------- | --------------------- | --- | ----------------------------------------------------------- |
| `rank`           | integer               | yes | Competition ranking: equal points share a rank (1, 2, 2, 4) |
| `participant_id` | string (uuid) \| null | yes | Admin endpoints only; null on projector/participant views   |
| `display_name`   | string                | yes | First name + last name initial, e.g. 'Rahul S.'             |
| `points`         | integer               | yes |                                                             |
| `correct_count`  | integer               | yes |                                                             |

### LeaderboardQuery

| Field   | Type    | Req | Notes |
| ------- | ------- | --- | ----- |
| `limit` | integer |     |       |

### LeaderboardResults

| Field             | Type                        | Req | Notes |
| ----------------- | --------------------------- | --- | ----- |
| `slide_id`        | string (uuid)               | yes | UUID  |
| `total_responses` | integer                     | yes |       |
| `type`            | `"leaderboard"`             | yes |       |
| `leaderboard`     | [Leaderboard](#leaderboard) | yes |       |

### LinkStatus

Derived (not stored): revoked > expired > opened (first_opened_at set) > sent (link_sent_at set) > not_sent

Type: `not_sent` \| `sent` \| `opened` \| `expired` \| `revoked`

### LinkWalkinRequest

| Field                       | Type          | Req | Notes                                                                                          |
| --------------------------- | ------------- | --- | ---------------------------------------------------------------------------------------------- |
| `registered_participant_id` | string (uuid) | yes | participants.id of the registered person (enrolled in the same program) this walk-in really is |

### LinkWalkinResponse

| Field                         | Type                                      | Req | Notes                                                                                                                                              |
| ----------------------------- | ----------------------------------------- | --- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `moved_responses`             | integer                                   | yes | Answers moved to the registered person                                                                                                             |
| `dropped_duplicate_responses` | integer                                   | yes | Walk-in answers NOT moved because the registered person had already answered the same slide (their own answer is kept). Kept in audit_log.details. |
| `moved_qna_questions`         | integer                                   | yes |                                                                                                                                                    |
| `moved_upvotes`               | integer                                   | yes |                                                                                                                                                    |
| `merged_sessions`             | integer                                   | yes | Session participations merged into the registered person's                                                                                         |
| `participant`                 | [ProgramParticipant](#programparticipant) | yes | The registered person's enrolment after the link                                                                                                   |

### ListCompaniesQuery

| Field       | Type    | Req | Notes |
| ----------- | ------- | --- | ----- |
| `q`         | string  |     |       |
| `page`      | integer |     |       |
| `page_size` | integer |     |       |

### ListDecksQuery

| Field      | Type              | Req | Notes |
| ---------- | ----------------- | --- | ----- |
| `template` | `true` \| `false` |     |       |

### ListProgramParticipantsQuery

| Field | Type   | Req | Notes |
| ----- | ------ | --- | ----- |
| `q`   | string |     |       |

### ListProgramsQuery

| Field        | Type                            | Req | Notes                                    |
| ------------ | ------------------------------- | --- | ---------------------------------------- |
| `company_id` | string (uuid)                   |     | UUID                                     |
| `trainer_id` | string (uuid)                   |     | UUID                                     |
| `status`     | [ProgramStatus](#programstatus) |     |                                          |
| `from`       | string (date)                   |     | Programs starting on or after this date  |
| `to`         | string (date)                   |     | Programs starting on or before this date |
| `q`          | string                          |     | Search in title                          |
| `page`       | integer                         |     |                                          |
| `page_size`  | integer                         |     |                                          |

### ListTrainersQuery

| Field       | Type    | Req | Notes |
| ----------- | ------- | --- | ----- |
| `q`         | string  |     |       |
| `page`      | integer |     |       |
| `page_size` | integer |     |       |

### LiveState

| Field                 | Type                                  | Req | Notes                                                                                                                            |
| --------------------- | ------------------------------------- | --- | -------------------------------------------------------------------------------------------------------------------------------- |
| `server_now`          | string (date-time)                    | yes | Server clock. Clients compute offset = server_now - local receive time.                                                          |
| `version`             | integer                               | yes | Increases on every change in the session. Same version = nothing changed.                                                        |
| `session`             | [Session](#session)                   | yes |                                                                                                                                  |
| `current_slide`       | [Slide](#slide) \| null               | yes |                                                                                                                                  |
| `current_slide_index` | integer \| null                       | yes |                                                                                                                                  |
| `next_slide`          | [Slide](#slide) \| null               | yes |                                                                                                                                  |
| `slide_state`         | [SlideState](#slidestate) \| null     | yes |                                                                                                                                  |
| `expected_count`      | integer                               | yes | Participants enrolled in the program (registered + walk-ins)                                                                     |
| `joined_count`        | integer                               | yes | Participants who opened this session                                                                                             |
| `online_count`        | integer                               | yes | Participants seen in the last 30 seconds                                                                                         |
| `response_count`      | integer                               | yes | Responses on the current slide                                                                                                   |
| `results`             | [SlideResults](#slideresults) \| null | yes | Combined results of the current slide. Null for content slides. Always sent to the presenter, even when hidden on the projector. |

### LoginRequest

| Field      | Type           | Req | Notes |
| ---------- | -------------- | --- | ----- |
| `email`    | string (email) | yes |       |
| `password` | string         | yes |       |

### LoginResponse

| Field        | Type                    | Req | Notes                                                   |
| ------------ | ----------------------- | --- | ------------------------------------------------------- |
| `token`      | string                  | yes | Bearer token for the Authorization header               |
| `expires_at` | string (date-time)      | yes | ISO 8601 timestamp, UTC (e.g. 2026-12-12T09:30:00.000Z) |
| `user`       | [AdminUser](#adminuser) | yes |                                                         |

### MarkLinksSentRequest

| Field                     | Type               | Req | Notes                                                   |
| ------------------------- | ------------------ | --- | ------------------------------------------------------- |
| `program_participant_ids` | string (uuid)[]    | yes |                                                         |
| `sent_at`                 | string (date-time) |     | ISO 8601 timestamp, UTC (e.g. 2026-12-12T09:30:00.000Z) |

### MeResponse

| Field          | Type                      | Req | Notes                                                                        |
| -------------- | ------------------------- | --- | ---------------------------------------------------------------------------- |
| `participant`  | object                    | yes |                                                                              |
| `program`      | object                    | yes |                                                                              |
| `token_source` | [JoinSource](#joinsource) | yes | How this token was issued: the personal WhatsApp link or the join code route |
| `sessions`     | object[]                  | yes |                                                                              |

### MediaAsset

| Field        | Type               | Req | Notes                                                   |
| ------------ | ------------------ | --- | ------------------------------------------------------- |
| `id`         | string (uuid)      | yes | UUID                                                    |
| `url`        | string             | yes |                                                         |
| `file_name`  | string             | yes |                                                         |
| `mime_type`  | string             | yes |                                                         |
| `size_bytes` | integer            | yes |                                                         |
| `created_at` | string (date-time) | yes | ISO 8601 timestamp, UTC (e.g. 2026-12-12T09:30:00.000Z) |

### MediaUploadRequest

| Field  | Type            | Req | Notes |
| ------ | --------------- | --- | ----- |
| `file` | string (binary) | yes |       |

### ModerationStatus

Only used for open ended answers when moderation is on.

Type: `pending` \| `approved` \| `rejected`

### MyResponse

| Field               | Type                                          | Req | Notes                                                   |
| ------------------- | --------------------------------------------- | --- | ------------------------------------------------------- |
| `slide_id`          | string (uuid)                                 | yes | UUID                                                    |
| `answer`            | [Answer](#answer)                             | yes |                                                         |
| `submitted_at`      | string (date-time)                            | yes | ISO 8601 timestamp, UTC (e.g. 2026-12-12T09:30:00.000Z) |
| `updated_at`        | string (date-time)                            | yes | ISO 8601 timestamp, UTC (e.g. 2026-12-12T09:30:00.000Z) |
| `moderation_status` | [ModerationStatus](#moderationstatus) \| null | yes |                                                         |

### MyScore

| Field            | Type            | Req | Notes |
| ---------------- | --------------- | --- | ----- |
| `session_id`     | string (uuid)   | yes | UUID  |
| `points`         | integer         | yes |       |
| `rank`           | integer \| null | yes |       |
| `total_players`  | integer         | yes |       |
| `correct_count`  | integer         | yes |       |
| `question_count` | integer         | yes |       |

### Ok

| Field | Type   | Req | Notes |
| ----- | ------ | --- | ----- |
| `ok`  | `true` | yes |       |

### OpenEndedResults

| Field             | Type           | Req | Notes |
| ----------------- | -------------- | --- | ----- |
| `slide_id`        | string (uuid)  | yes | UUID  |
| `total_responses` | integer        | yes |       |
| `type`            | `"open_ended"` | yes |       |
| `entries`         | object[]       | yes |       |

### OptionKind

option = answer choice / ranking item / grid item / bullet; statement = scales row; form_field = quick form field; accepted_answer = quiz type answer

Type: `option` \| `statement` \| `form_field` \| `accepted_answer`

### PaceMode

presenter = phones follow the presenter's current slide (live, quizzes). audience = self-paced (feedback).

Type: `presenter` \| `audience`

### Participant

| Field                     | Type                                    | Req | Notes                                                                                                                                                                                                |
| ------------------------- | --------------------------------------- | --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `id`                      | string (uuid)                           | yes | UUID                                                                                                                                                                                                 |
| `external_participant_id` | string \| null                          | yes | The registration portal's id for this person, if it has one (to be confirmed with the portal team). Used by the sync to recognise the same person again. Null for walk-ins and people added by hand. |
| `full_name`               | string                                  | yes |                                                                                                                                                                                                      |
| `mobile`                  | string                                  | yes | Clean 10-digit Indian mobile number (no +91, no leading 0, no spaces)                                                                                                                                |
| `email`                   | string (email) \| null                  | yes |                                                                                                                                                                                                      |
| `company_id`              | string (uuid) \| null                   | yes |                                                                                                                                                                                                      |
| `employee_code`           | string \| null                          | yes |                                                                                                                                                                                                      |
| `department`              | string \| null                          | yes |                                                                                                                                                                                                      |
| `designation`             | string \| null                          | yes |                                                                                                                                                                                                      |
| `source`                  | [ParticipantSource](#participantsource) | yes |                                                                                                                                                                                                      |
| `created_at`              | string (date-time)                      | yes | ISO 8601 timestamp, UTC (e.g. 2026-12-12T09:30:00.000Z)                                                                                                                                              |

### ParticipantLink

| Field                    | Type                       | Req | Notes                                                                 |
| ------------------------ | -------------------------- | --- | --------------------------------------------------------------------- |
| `program_participant_id` | string (uuid)              | yes | UUID                                                                  |
| `registration_id`        | string \| null             | yes |                                                                       |
| `full_name`              | string                     | yes |                                                                       |
| `mobile`                 | string                     | yes | Clean 10-digit Indian mobile number (no +91, no leading 0, no spaces) |
| `link_url`               | string                     | yes |                                                                       |
| `token_expires_at`       | string (date-time) \| null | yes |                                                                       |
| `link_status`            | [LinkStatus](#linkstatus)  | yes |                                                                       |

### ParticipantLinkList

| Field        | Type                                  | Req | Notes |
| ------------ | ------------------------------------- | --- | ----- |
| `program_id` | string (uuid)                         | yes | UUID  |
| `items`      | [ParticipantLink](#participantlink)[] | yes |       |

### ParticipantSlide

| Field            | Type                                                | Req | Notes                                                               |
| ---------------- | --------------------------------------------------- | --- | ------------------------------------------------------------------- |
| `id`             | string (uuid)                                       | yes | UUID                                                                |
| `position`       | integer                                             | yes |                                                                     |
| `type`           | [SlideType](#slidetype)                             | yes |                                                                     |
| `title`          | string                                              | yes |                                                                     |
| `description`    | string \| null                                      | yes |                                                                     |
| `image_url`      | string \| null                                      | yes |                                                                     |
| `layout`         | [SlideLayout](#slidelayout)                         | yes |                                                                     |
| `settings`       | map of any                                          | yes | Phone-safe settings only (correct_value of guess_number is removed) |
| `time_limit_sec` | integer \| null                                     | yes |                                                                     |
| `options`        | [ParticipantSlideOption](#participantslideoption)[] | yes | accepted_answer options are never included                          |

### ParticipantSlideOption

| Field       | Type                      | Req | Notes                                                                                |
| ----------- | ------------------------- | --- | ------------------------------------------------------------------------------------ |
| `id`        | string (uuid)             | yes | UUID                                                                                 |
| `position`  | integer                   | yes |                                                                                      |
| `label`     | string                    | yes |                                                                                      |
| `image_url` | string \| null            | yes |                                                                                      |
| `kind`      | [OptionKind](#optionkind) | yes |                                                                                      |
| `meta`      | map of any                | yes | Only phone-safe meta (colour, shape, form field config). Never contains correctness. |

### ParticipantSource

Type: `registration` \| `walk_in`

### ParticipantState

| Field           | Type                                            | Req | Notes                                                                                            |
| --------------- | ----------------------------------------------- | --- | ------------------------------------------------------------------------------------------------ |
| `server_now`    | string (date-time)                              | yes | ISO 8601 timestamp, UTC (e.g. 2026-12-12T09:30:00.000Z)                                          |
| `version`       | integer                                         | yes |                                                                                                  |
| `session`       | object                                          | yes |                                                                                                  |
| `participant`   | object                                          | yes |                                                                                                  |
| `join_source`   | [JoinSource](#joinsource)                       | yes |                                                                                                  |
| `current_slide` | [ParticipantSlide](#participantslide) \| null   | yes | presenter pace only                                                                              |
| `slide_state`   | [SlideState](#slidestate) \| null               | yes | presenter pace only                                                                              |
| `slides`        | [ParticipantSlide](#participantslide)[] \| null | yes | audience pace only: every slide except join_instructions, in order                               |
| `last_slide_id` | string (uuid) \| null                           | yes | audience pace: where to resume                                                                   |
| `completed_at`  | string (date-time) \| null                      | yes |                                                                                                  |
| `my_responses`  | [MyResponse](#myresponse)[]                     | yes |                                                                                                  |
| `results`       | [SlideResults](#slideresults) \| null           | yes | Combined results for current_slide, when the slide allows results on phones and they are visible |
| `quiz_outcome`  | [QuizOutcome](#quizoutcome) \| null             | yes |                                                                                                  |
| `my_score`      | object \| null                                  | yes | Sessions with quiz slides only                                                                   |

### ParticipantSyncItem

| Field                     | Type                   | Req | Notes                                                                                                                                                                                                                       |
| ------------------------- | ---------------------- | --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `registration_id`         | string \| null         |     | The portal's registration_id: a group label, shared by everyone in one registration. Not unique, never used to match a person. Stored in program_participants.external_registration_id. Leave out for people added by hand. |
| `external_participant_id` | string \| null         |     | The portal's id for this one person, if it has one (to be confirmed with the portal team). The sync uses it to recognise the same person on the next push. Stored in participants.external_participant_id.                  |
| `full_name`               | string                 | yes |                                                                                                                                                                                                                             |
| `mobile`                  | string                 | yes | Any format; cleaned by the backend (see BACKEND-RULES.md)                                                                                                                                                                   |
| `email`                   | string (email) \| null |     |                                                                                                                                                                                                                             |
| `employee_code`           | string \| null         |     |                                                                                                                                                                                                                             |
| `department`              | string \| null         |     |                                                                                                                                                                                                                             |
| `designation`             | string \| null         |     |                                                                                                                                                                                                                             |

### ParticipantSyncRequest

| Field            | Type                                          | Req | Notes                                                           |
| ---------------- | --------------------------------------------- | --- | --------------------------------------------------------------- |
| `participants`   | [ParticipantSyncItem](#participantsyncitem)[] | yes |                                                                 |
| `remove_missing` | boolean                                       |     | Revoke links of enrolled participants that are not in this list |

### ParticipantSyncResponse

| Field       | Type     | Req | Notes |
| ----------- | -------- | --- | ----- |
| `created`   | integer  | yes |       |
| `updated`   | integer  | yes |       |
| `unchanged` | integer  | yes |       |
| `removed`   | integer  | yes |       |
| `errors`    | object[] | yes |       |

### Program

| Field                 | Type                                | Req | Notes                                                                                                                            |
| --------------------- | ----------------------------------- | --- | -------------------------------------------------------------------------------------------------------------------------------- |
| `id`                  | string (uuid)                       | yes | UUID                                                                                                                             |
| `external_program_id` | string \| null                      | yes |                                                                                                                                  |
| `title`               | string                              | yes |                                                                                                                                  |
| `company_id`          | string (uuid) \| null               | yes | Not used for programs that come from the MCCIA events system (always null for them). Kept so older programs keep their company.  |
| `company`             | object \| null                      | yes |                                                                                                                                  |
| `start_date`          | string (date)                       | yes | Calendar date YYYY-MM-DD (Asia/Kolkata)                                                                                          |
| `end_date`            | string (date)                       | yes | Calendar date YYYY-MM-DD (Asia/Kolkata)                                                                                          |
| `venue`               | string \| null                      | yes |                                                                                                                                  |
| `delivery_mode`       | [DeliveryMode](#deliverymode)       | yes |                                                                                                                                  |
| `status`              | [ProgramStatus](#programstatus)     | yes |                                                                                                                                  |
| `show_client_logo`    | boolean                             | yes | Show the client company logo next to the MCCIA logo on slides and reports                                                        |
| `trainers`            | [ProgramTrainer](#programtrainer)[] | yes |                                                                                                                                  |
| `participant_count`   | integer                             | yes |                                                                                                                                  |
| `session_count`       | integer                             | yes |                                                                                                                                  |
| `feedback_form`       | object \| null                      | yes | The emailed feedback form published for this program's event (the template and how many questions). Null until one is published. |
| `created_by`          | string (uuid) \| null               | yes |                                                                                                                                  |
| `created_at`          | string (date-time)                  | yes | ISO 8601 timestamp, UTC (e.g. 2026-12-12T09:30:00.000Z)                                                                          |

### ProgramInput

| Field                 | Type                            | Req | Notes                                   |
| --------------------- | ------------------------------- | --- | --------------------------------------- |
| `external_program_id` | string \| null                  |     |                                         |
| `title`               | string                          | yes |                                         |
| `company_id`          | string (uuid) \| null           |     |                                         |
| `start_date`          | string (date)                   | yes | Calendar date YYYY-MM-DD (Asia/Kolkata) |
| `end_date`            | string (date)                   | yes | Calendar date YYYY-MM-DD (Asia/Kolkata) |
| `venue`               | string \| null                  |     |                                         |
| `delivery_mode`       | [DeliveryMode](#deliverymode)   |     |                                         |
| `status`              | [ProgramStatus](#programstatus) |     |                                         |
| `show_client_logo`    | boolean                         |     |                                         |
| `trainers`            | object[]                        |     |                                         |

### ProgramList

| Field       | Type                  | Req | Notes |
| ----------- | --------------------- | --- | ----- |
| `items`     | [Program](#program)[] | yes |       |
| `total`     | integer               | yes |       |
| `page`      | integer               | yes |       |
| `page_size` | integer               | yes |       |

### ProgramParticipant

| Field                        | Type                                    | Req | Notes                                                                                                                                                                                |
| ---------------------------- | --------------------------------------- | --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `id`                         | string (uuid)                           | yes | program_participants.id (the enrolment)                                                                                                                                              |
| `program_id`                 | string (uuid)                           | yes | UUID                                                                                                                                                                                 |
| `participant`                | [Participant](#participant)             | yes |                                                                                                                                                                                      |
| `external_registration_id`   | string \| null                          | yes | The portal's registration_id. One registration can include several participants, so it is a group label: it is NOT unique and is never used to recognise a person. Shown in reports. |
| `enrolment_source`           | [ParticipantSource](#participantsource) | yes |                                                                                                                                                                                      |
| `link_url`                   | string                                  | yes | Personalised link: {APP_BASE_URL}/p/{access_token}                                                                                                                                   |
| `link_status`                | [LinkStatus](#linkstatus)               | yes |                                                                                                                                                                                      |
| `token_expires_at`           | string (date-time) \| null              | yes |                                                                                                                                                                                      |
| `token_revoked_at`           | string (date-time) \| null              | yes |                                                                                                                                                                                      |
| `link_sent_at`               | string (date-time) \| null              | yes |                                                                                                                                                                                      |
| `first_opened_at`            | string (date-time) \| null              | yes |                                                                                                                                                                                      |
| `wrong_person_reported_at`   | string (date-time) \| null              | yes |                                                                                                                                                                                      |
| `join_code_used_at`          | string (date-time) \| null              | yes | Last time this person got in through a join code instead of their link                                                                                                               |
| `needs_review`               | boolean                                 | yes | Walk-in flagged for an admin to check (see review_reason)                                                                                                                            |
| `review_reason`              | [ReviewReason](#reviewreason) \| null   | yes |                                                                                                                                                                                      |
| `linked_into_participant_id` | string (uuid) \| null                   | yes | Set when an admin linked this walk-in to a registered participant: that person's participants.id. Answers were moved there and this enrolment's links stopped working.               |
| `linked_at`                  | string (date-time) \| null              | yes |                                                                                                                                                                                      |
| `created_at`                 | string (date-time)                      | yes | ISO 8601 timestamp, UTC (e.g. 2026-12-12T09:30:00.000Z)                                                                                                                              |

### ProgramParticipantList

| Field   | Type                                        | Req | Notes |
| ------- | ------------------------------------------- | --- | ----- |
| `items` | [ProgramParticipant](#programparticipant)[] | yes |       |
| `total` | integer                                     | yes |       |

### ProgramReport

| Field          | Type                | Req | Notes                                                   |
| -------------- | ------------------- | --- | ------------------------------------------------------- |
| `generated_at` | string (date-time)  | yes | ISO 8601 timestamp, UTC (e.g. 2026-12-12T09:30:00.000Z) |
| `program`      | [Program](#program) | yes |                                                         |
| `feedback`     | object              | yes |                                                         |
| `quiz`         | object              | yes |                                                         |
| `open_ended`   | object[]            | yes |                                                         |

### ProgramStatus

Type: `draft` \| `scheduled` \| `ongoing` \| `completed` \| `cancelled`

### ProgramTrainer

| Field        | Type                        | Req | Notes |
| ------------ | --------------------------- | --- | ----- |
| `trainer_id` | string (uuid)               | yes | UUID  |
| `name`       | string                      | yes |       |
| `role`       | [TrainerRole](#trainerrole) | yes |       |

### ProgramUpdateRequest

| Field                 | Type                            | Req | Notes |
| --------------------- | ------------------------------- | --- | ----- |
| `external_program_id` | string \| null                  |     |       |
| `title`               | string                          |     |       |
| `company_id`          | string (uuid) \| null           |     |       |
| `start_date`          | string (date)                   |     |       |
| `end_date`            | string (date)                   |     |       |
| `venue`               | string \| null                  |     |       |
| `delivery_mode`       | `in_person` \| `online`         |     |       |
| `status`              | [ProgramStatus](#programstatus) |     |       |
| `show_client_logo`    | boolean                         |     |       |
| `trainers`            | object[]                        |     |       |

### ProgressRequest

| Field           | Type          | Req | Notes |
| --------------- | ------------- | --- | ----- |
| `last_slide_id` | string (uuid) | yes | UUID  |

### QnaCreateRequest

| Field      | Type          | Req | Notes |
| ---------- | ------------- | --- | ----- |
| `slide_id` | string (uuid) | yes | UUID  |
| `text`     | string        | yes |       |

### QnaModerationRequest

| Field    | Type                    | Req | Notes |
| -------- | ----------------------- | --- | ----- |
| `status` | [QnaStatus](#qnastatus) | yes |       |

### QnaQuestion

| Field          | Type                    | Req | Notes                                                   |
| -------------- | ----------------------- | --- | ------------------------------------------------------- |
| `id`           | string (uuid)           | yes | UUID                                                    |
| `session_id`   | string (uuid)           | yes | UUID                                                    |
| `slide_id`     | string (uuid)           | yes | UUID                                                    |
| `text`         | string                  | yes |                                                         |
| `status`       | [QnaStatus](#qnastatus) | yes |                                                         |
| `upvote_count` | integer                 | yes |                                                         |
| `created_at`   | string (date-time)      | yes | ISO 8601 timestamp, UTC (e.g. 2026-12-12T09:30:00.000Z) |

### QnaResults

| Field             | Type          | Req | Notes |
| ----------------- | ------------- | --- | ----- |
| `slide_id`        | string (uuid) | yes | UUID  |
| `total_responses` | integer       | yes |       |
| `type`            | `"qna"`       | yes |       |
| `questions`       | object[]      | yes |       |

### QnaStatus

Type: `pending` \| `visible` \| `answered` \| `hidden`

### QuickFormResults

| Field             | Type           | Req | Notes                                                                   |
| ----------------- | -------------- | --- | ----------------------------------------------------------------------- |
| `slide_id`        | string (uuid)  | yes | UUID                                                                    |
| `total_responses` | integer        | yes |                                                                         |
| `type`            | `"quick_form"` | yes |                                                                         |
| `fields`          | object[]       | yes | Counts only. Form values are personal and only appear in admin reports. |

### QuizOptionMeta

| Field   | Type                                                                   | Req | Notes |
| ------- | ---------------------------------------------------------------------- | --- | ----- |
| `color` | `red` \| `blue` \| `amber` \| `green` \| `purple` \| `teal`            | yes |       |
| `shape` | `triangle` \| `diamond` \| `circle` \| `square` \| `star` \| `hexagon` | yes |       |

### QuizOutcome

Only sent after the quiz timer has ended.

| Field                | Type            | Req | Notes            |
| -------------------- | --------------- | --- | ---------------- |
| `slide_id`           | string (uuid)   | yes | UUID             |
| `answered`           | boolean         | yes |                  |
| `is_correct`         | boolean         | yes |                  |
| `points_awarded`     | integer         | yes |                  |
| `correct_option_ids` | string (uuid)[] | yes | quiz_select      |
| `accepted_answers`   | string[]        | yes | quiz_type_answer |
| `total_points`       | integer         | yes |                  |
| `rank`               | integer \| null | yes |                  |
| `total_players`      | integer         | yes |                  |

### RankingResults

| Field             | Type          | Req | Notes |
| ----------------- | ------------- | --- | ----- |
| `slide_id`        | string (uuid) | yes | UUID  |
| `total_responses` | integer       | yes |       |
| `type`            | `"ranking"`   | yes |       |
| `options`         | object[]      | yes |       |

### RegenerateTokenResponse

| Field  | Type                                | Req | Notes |
| ------ | ----------------------------------- | --- | ----- |
| `link` | [ParticipantLink](#participantlink) | yes |       |

### ReportAnswer

| Field              | Type               | Req | Notes                                                                 |
| ------------------ | ------------------ | --- | --------------------------------------------------------------------- |
| `slide_id`         | string (uuid)      | yes | UUID                                                                  |
| `answer`           | [Answer](#answer)  | yes |                                                                       |
| `display`          | string             | yes | Human readable answer as it appears in the table and the Excel export |
| `is_correct`       | boolean \| null    | yes |                                                                       |
| `points_awarded`   | integer \| null    | yes |                                                                       |
| `response_time_ms` | integer \| null    | yes |                                                                       |
| `submitted_at`     | string (date-time) | yes | ISO 8601 timestamp, UTC (e.g. 2026-12-12T09:30:00.000Z)               |
| `updated_at`       | string (date-time) | yes | ISO 8601 timestamp, UTC (e.g. 2026-12-12T09:30:00.000Z)               |

### ReportParticipant

| Field             | Type                                    | Req | Notes                                                                 |
| ----------------- | --------------------------------------- | --- | --------------------------------------------------------------------- |
| `id`              | string (uuid)                           | yes | UUID                                                                  |
| `full_name`       | string                                  | yes |                                                                       |
| `mobile`          | string                                  | yes | Clean 10-digit Indian mobile number (no +91, no leading 0, no spaces) |
| `email`           | string (email) \| null                  | yes |                                                                       |
| `employee_code`   | string \| null                          | yes |                                                                       |
| `department`      | string \| null                          | yes |                                                                       |
| `designation`     | string \| null                          | yes |                                                                       |
| `source`          | [ParticipantSource](#participantsource) | yes |                                                                       |
| `company_name`    | string \| null                          | yes |                                                                       |
| `registration_id` | string \| null                          | yes |                                                                       |

### ReportWrongPersonRequest

| Field  | Type   | Req | Notes |
| ------ | ------ | --- | ----- |
| `note` | string |     |       |

### Responders

| Field           | Type          | Req | Notes |
| --------------- | ------------- | --- | ----- |
| `slide_id`      | string (uuid) | yes | UUID  |
| `responded`     | object[]      | yes |       |
| `not_responded` | object[]      | yes |       |

### ResponseModerationRequest

| Field               | Type                                  | Req | Notes |
| ------------------- | ------------------------------------- | --- | ----- |
| `moderation_status` | [ModerationStatus](#moderationstatus) | yes |       |

### ResponseReceipt

Quiz correctness is NOT included here; it arrives in ParticipantState.quiz_outcome after the timer ends.

| Field      | Type                      | Req | Notes                                                          |
| ---------- | ------------------------- | --- | -------------------------------------------------------------- |
| `response` | [MyResponse](#myresponse) | yes |                                                                |
| `accepted` | `true`                    | yes |                                                                |
| `replayed` | boolean                   | yes | true when this client_submission_id was already stored (retry) |

### ResponseSubmitRequest

| Field                  | Type              | Req | Notes                                                                                                |
| ---------------------- | ----------------- | --- | ---------------------------------------------------------------------------------------------------- |
| `slide_id`             | string (uuid)     | yes | UUID                                                                                                 |
| `answer`               | [Answer](#answer) | yes |                                                                                                      |
| `client_submission_id` | string            | yes | Random id made by the phone. Retries of the same submission reuse it, so a retry never counts twice. |

### ReviewReason

Why an enrolment needs an admin's review. shared_mobile_unclear = joined with a mobile number that matches more than one registered participant, and the typed name did not settle it.

Type: `shared_mobile_unclear`

### ScalesResults

| Field             | Type          | Req | Notes |
| ----------------- | ------------- | --- | ----- |
| `slide_id`        | string (uuid) | yes | UUID  |
| `total_responses` | integer       | yes |       |
| `type`            | `"scales"`    | yes |       |
| `min`             | integer       | yes |       |
| `max`             | integer       | yes |       |
| `statements`      | object[]      | yes |       |

### Session

| Field                | Type                            | Req | Notes                                                            |
| -------------------- | ------------------------------- | --- | ---------------------------------------------------------------- |
| `id`                 | string (uuid)                   | yes | UUID                                                             |
| `program_id`         | string (uuid)                   | yes | UUID                                                             |
| `deck_id`            | string (uuid)                   | yes | The session's own copy of the deck                               |
| `source_template_id` | string (uuid) \| null           | yes |                                                                  |
| `title`              | string                          | yes |                                                                  |
| `join_code`          | string                          | yes |                                                                  |
| `pace_mode`          | [PaceMode](#pacemode)           | yes |                                                                  |
| `status`             | [SessionStatus](#sessionstatus) | yes |                                                                  |
| `current_slide_id`   | string (uuid) \| null           | yes |                                                                  |
| `results_hidden`     | boolean                         | yes | Session-wide default: results hidden until the presenter reveals |
| `allow_walkins`      | boolean                         | yes |                                                                  |
| `show_join_strip`    | boolean                         | yes |                                                                  |
| `opens_at`           | string (date-time) \| null      | yes |                                                                  |
| `closes_at`          | string (date-time) \| null      | yes |                                                                  |
| `started_at`         | string (date-time) \| null      | yes |                                                                  |
| `ended_at`           | string (date-time) \| null      | yes |                                                                  |
| `created_by`         | string (uuid) \| null           | yes |                                                                  |
| `created_at`         | string (date-time)              | yes | ISO 8601 timestamp, UTC (e.g. 2026-12-12T09:30:00.000Z)          |
| `slide_count`        | integer                         | yes |                                                                  |
| `participant_count`  | integer                         | yes | People who joined at least once                                  |
| `completed_count`    | integer                         | yes | Self-paced: people who pressed Submit feedback                   |

### SessionCreateRequest

| Field              | Type                       | Req | Notes                                                          |
| ------------------ | -------------------------- | --- | -------------------------------------------------------------- |
| `title`            | string                     | yes |                                                                |
| `template_deck_id` | string (uuid)              | yes | Template (or any deck) to copy. The session gets its own copy. |
| `pace_mode`        | [PaceMode](#pacemode)      | yes |                                                                |
| `allow_walkins`    | boolean                    |     |                                                                |
| `results_hidden`   | boolean                    |     |                                                                |
| `opens_at`         | string (date-time) \| null |     |                                                                |
| `closes_at`        | string (date-time) \| null |     |                                                                |

### SessionList

| Field   | Type                  | Req | Notes |
| ------- | --------------------- | --- | ----- |
| `items` | [Session](#session)[] | yes |       |

### SessionReport

| Field            | Type                                      | Req | Notes                                                   |
| ---------------- | ----------------------------------------- | --- | ------------------------------------------------------- |
| `generated_at`   | string (date-time)                        | yes | ISO 8601 timestamp, UTC (e.g. 2026-12-12T09:30:00.000Z) |
| `session`        | [Session](#session)                       | yes |                                                         |
| `program`        | [Program](#program)                       | yes |                                                         |
| `slides`         | object[]                                  | yes |                                                         |
| `rows`           | object[]                                  | yes |                                                         |
| `non_responders` | [ReportParticipant](#reportparticipant)[] | yes | Enrolled, but no response on any interactive slide      |
| `totals`         | object                                    | yes |                                                         |
| `leaderboard`    | [Leaderboard](#leaderboard) \| null       | yes |                                                         |

### SessionStatus

Type: `draft` \| `live` \| `closed`

### SessionUpdateRequest

| Field             | Type                       | Req | Notes |
| ----------------- | -------------------------- | --- | ----- |
| `title`           | string                     |     |       |
| `pace_mode`       | [PaceMode](#pacemode)      |     |       |
| `allow_walkins`   | boolean                    |     |       |
| `results_hidden`  | boolean                    |     |       |
| `show_join_strip` | boolean                    |     |       |
| `opens_at`        | string (date-time) \| null |     |       |
| `closes_at`       | string (date-time) \| null |     |       |

### Settings_big_number

| Field    | Type   | Req | Notes |
| -------- | ------ | --- | ----- |
| `number` | string | yes |       |
| `label`  | string | yes |       |

### Settings_bullets

| Field   | Type     | Req | Notes |
| ------- | -------- | --- | ----- |
| `items` | string[] | yes |       |

### Settings_grid_2x2

| Field                       | Type    | Req | Notes                                                                                                            |
| --------------------------- | ------- | --- | ---------------------------------------------------------------------------------------------------------------- |
| `required`                  | boolean | yes | Self-paced: participant must answer before Next                                                                  |
| `show_results_on_phones`    | boolean | yes | After answering, the phone shows combined results                                                                |
| `hide_results_until_reveal` | boolean | yes | Projector hides results until the presenter presses H                                                            |
| `allow_change_answer`       | boolean | yes | Participant may change the answer until the slide is locked or the session closes. Always false for quiz slides. |
| `min`                       | integer | yes |                                                                                                                  |
| `max`                       | integer | yes |                                                                                                                  |
| `x_label`                   | string  | yes |                                                                                                                  |
| `y_label`                   | string  | yes |                                                                                                                  |
| `x_min_label`               | string  | yes |                                                                                                                  |
| `x_max_label`               | string  | yes |                                                                                                                  |
| `y_min_label`               | string  | yes |                                                                                                                  |
| `y_max_label`               | string  | yes |                                                                                                                  |

### Settings_guess_number

| Field                       | Type           | Req | Notes                                                                                                            |
| --------------------------- | -------------- | --- | ---------------------------------------------------------------------------------------------------------------- |
| `required`                  | boolean        | yes | Self-paced: participant must answer before Next                                                                  |
| `show_results_on_phones`    | boolean        | yes | After answering, the phone shows combined results                                                                |
| `hide_results_until_reveal` | boolean        | yes | Projector hides results until the presenter presses H                                                            |
| `allow_change_answer`       | boolean        | yes | Participant may change the answer until the slide is locked or the session closes. Always false for quiz slides. |
| `min`                       | number         | yes |                                                                                                                  |
| `max`                       | number         | yes |                                                                                                                  |
| `step`                      | number         | yes |                                                                                                                  |
| `correct_value`             | number \| null | yes |                                                                                                                  |

### Settings_heading

| Field | Type | Req | Notes |
| ----- | ---- | --- | ----- |

### Settings_hundred_points

| Field                       | Type    | Req | Notes                                                                                                            |
| --------------------------- | ------- | --- | ---------------------------------------------------------------------------------------------------------------- |
| `required`                  | boolean | yes | Self-paced: participant must answer before Next                                                                  |
| `show_results_on_phones`    | boolean | yes | After answering, the phone shows combined results                                                                |
| `hide_results_until_reveal` | boolean | yes | Projector hides results until the presenter presses H                                                            |
| `allow_change_answer`       | boolean | yes | Participant may change the answer until the slide is locked or the session closes. Always false for quiz slides. |
| `total_points`              | `100`   | yes |                                                                                                                  |

### Settings_image

| Field     | Type   | Req | Notes |
| --------- | ------ | --- | ----- |
| `caption` | string | yes |       |

### Settings_join_instructions

| Field | Type | Req | Notes |
| ----- | ---- | --- | ----- |

### Settings_leaderboard

| Field      | Type    | Req | Notes |
| ---------- | ------- | --- | ----- |
| `top_n`    | integer | yes |       |
| `is_final` | boolean | yes |       |

### Settings_multiple_choice

| Field                       | Type                                 | Req | Notes                                                                                                            |
| --------------------------- | ------------------------------------ | --- | ---------------------------------------------------------------------------------------------------------------- |
| `required`                  | boolean                              | yes | Self-paced: participant must answer before Next                                                                  |
| `show_results_on_phones`    | boolean                              | yes | After answering, the phone shows combined results                                                                |
| `hide_results_until_reveal` | boolean                              | yes | Projector hides results until the presenter presses H                                                            |
| `allow_change_answer`       | boolean                              | yes | Participant may change the answer until the slide is locked or the session closes. Always false for quiz slides. |
| `multi_select`              | boolean                              | yes |                                                                                                                  |
| `max_selections`            | integer \| null                      | yes | multi_select only; null = no limit                                                                               |
| `chart_type`                | `bars` \| `donut` \| `pie` \| `dots` | yes |                                                                                                                  |

### Settings_open_ended

| Field                       | Type                                 | Req | Notes                                                                                                            |
| --------------------------- | ------------------------------------ | --- | ---------------------------------------------------------------------------------------------------------------- |
| `required`                  | boolean                              | yes | Self-paced: participant must answer before Next                                                                  |
| `show_results_on_phones`    | boolean                              | yes | After answering, the phone shows combined results                                                                |
| `hide_results_until_reveal` | boolean                              | yes | Projector hides results until the presenter presses H                                                            |
| `allow_change_answer`       | boolean                              | yes | Participant may change the answer until the slide is locked or the session closes. Always false for quiz slides. |
| `char_limit`                | integer                              | yes |                                                                                                                  |
| `display`                   | `cards` \| `one_at_a_time` \| `grid` | yes |                                                                                                                  |
| `moderation`                | boolean                              | yes |                                                                                                                  |
| `show_names_on_projector`   | boolean                              | yes |                                                                                                                  |

### Settings_paragraph

| Field | Type | Req | Notes |
| ----- | ---- | --- | ----- |

### Settings_qna

| Field                           | Type    | Req | Notes                                                                                                            |
| ------------------------------- | ------- | --- | ---------------------------------------------------------------------------------------------------------------- |
| `required`                      | boolean | yes | Self-paced: participant must answer before Next                                                                  |
| `show_results_on_phones`        | boolean | yes | After answering, the phone shows combined results                                                                |
| `hide_results_until_reveal`     | boolean | yes | Projector hides results until the presenter presses H                                                            |
| `allow_change_answer`           | boolean | yes | Participant may change the answer until the slide is locked or the session closes. Always false for quiz slides. |
| `moderation`                    | boolean | yes |                                                                                                                  |
| `allow_upvotes`                 | boolean | yes |                                                                                                                  |
| `show_names_on_projector`       | boolean | yes |                                                                                                                  |
| `max_questions_per_participant` | integer | yes |                                                                                                                  |
| `char_limit`                    | integer | yes |                                                                                                                  |

### Settings_quick_form

| Field                       | Type    | Req | Notes                                                                                                            |
| --------------------------- | ------- | --- | ---------------------------------------------------------------------------------------------------------------- |
| `required`                  | boolean | yes | Self-paced: participant must answer before Next                                                                  |
| `show_results_on_phones`    | boolean | yes | After answering, the phone shows combined results                                                                |
| `hide_results_until_reveal` | boolean | yes | Projector hides results until the presenter presses H                                                            |
| `allow_change_answer`       | boolean | yes | Participant may change the answer until the slide is locked or the session closes. Always false for quiz slides. |

### Settings_quiz_select

| Field                       | Type    | Req | Notes                                                          |
| --------------------------- | ------- | --- | -------------------------------------------------------------- |
| `required`                  | boolean | yes | Self-paced: participant must answer before Next                |
| `show_results_on_phones`    | boolean | yes | After answering, the phone shows combined results              |
| `hide_results_until_reveal` | boolean | yes | Projector hides results until the presenter presses H          |
| `allow_change_answer`       | `false` | yes |                                                                |
| `points_enabled`            | boolean | yes |                                                                |
| `speed_bonus`               | boolean | yes | On: 500 to 1000 by speed. Off: flat 1000 for a correct answer. |

### Settings_quiz_type_answer

| Field                       | Type    | Req | Notes                                                          |
| --------------------------- | ------- | --- | -------------------------------------------------------------- |
| `required`                  | boolean | yes | Self-paced: participant must answer before Next                |
| `show_results_on_phones`    | boolean | yes | After answering, the phone shows combined results              |
| `hide_results_until_reveal` | boolean | yes | Projector hides results until the presenter presses H          |
| `allow_change_answer`       | `false` | yes |                                                                |
| `points_enabled`            | boolean | yes |                                                                |
| `speed_bonus`               | boolean | yes | On: 500 to 1000 by speed. Off: flat 1000 for a correct answer. |
| `max_length`                | integer | yes |                                                                |

### Settings_quote

| Field    | Type   | Req | Notes |
| -------- | ------ | --- | ----- |
| `author` | string | yes |       |

### Settings_ranking

| Field                       | Type    | Req | Notes                                                                                                            |
| --------------------------- | ------- | --- | ---------------------------------------------------------------------------------------------------------------- |
| `required`                  | boolean | yes | Self-paced: participant must answer before Next                                                                  |
| `show_results_on_phones`    | boolean | yes | After answering, the phone shows combined results                                                                |
| `hide_results_until_reveal` | boolean | yes | Projector hides results until the presenter presses H                                                            |
| `allow_change_answer`       | boolean | yes | Participant may change the answer until the slide is locked or the session closes. Always false for quiz slides. |

### Settings_scales

| Field                       | Type                                | Req | Notes                                                                                                            |
| --------------------------- | ----------------------------------- | --- | ---------------------------------------------------------------------------------------------------------------- |
| `required`                  | boolean                             | yes | Self-paced: participant must answer before Next                                                                  |
| `show_results_on_phones`    | boolean                             | yes | After answering, the phone shows combined results                                                                |
| `hide_results_until_reveal` | boolean                             | yes | Projector hides results until the presenter presses H                                                            |
| `allow_change_answer`       | boolean                             | yes | Participant may change the answer until the slide is locked or the session closes. Always false for quiz slides. |
| `min`                       | integer                             | yes |                                                                                                                  |
| `max`                       | integer                             | yes |                                                                                                                  |
| `min_label`                 | string                              | yes |                                                                                                                  |
| `max_label`                 | string                              | yes |                                                                                                                  |
| `report_role`               | `none` \| `trainer_rating` \| `nps` | yes | trainer_rating: counts towards the trainer's overall score. nps: 0 to 10 'would you recommend' question.         |

### Settings_video

| Field       | Type   | Req | Notes        |
| ----------- | ------ | --- | ------------ |
| `video_url` | string | yes | YouTube link |

### Settings_word_cloud

| Field                       | Type    | Req | Notes                                                                                                            |
| --------------------------- | ------- | --- | ---------------------------------------------------------------------------------------------------------------- |
| `required`                  | boolean | yes | Self-paced: participant must answer before Next                                                                  |
| `show_results_on_phones`    | boolean | yes | After answering, the phone shows combined results                                                                |
| `hide_results_until_reveal` | boolean | yes | Projector hides results until the presenter presses H                                                            |
| `allow_change_answer`       | boolean | yes | Participant may change the answer until the slide is locked or the session closes. Always false for quiz slides. |
| `max_entries`               | integer | yes | Entries per participant                                                                                          |
| `max_words_per_entry`       | integer | yes |                                                                                                                  |
| `profanity_filter`          | boolean | yes |                                                                                                                  |

### Slide

| Field            | Type                          | Req | Notes                                                   |
| ---------------- | ----------------------------- | --- | ------------------------------------------------------- |
| `id`             | string (uuid)                 | yes | UUID                                                    |
| `deck_id`        | string (uuid)                 | yes | UUID                                                    |
| `position`       | integer                       | yes |                                                         |
| `type`           | [SlideType](#slidetype)       | yes |                                                         |
| `title`          | string                        | yes |                                                         |
| `description`    | string \| null                | yes |                                                         |
| `image_url`      | string \| null                | yes |                                                         |
| `layout`         | [SlideLayout](#slidelayout)   | yes |                                                         |
| `settings`       | map of any                    | yes | Shape depends on type, see Settings_<type> schemas      |
| `speaker_notes`  | string \| null                | yes |                                                         |
| `time_limit_sec` | integer \| null               | yes | Quiz slides only (default 20)                           |
| `options`        | [SlideOption](#slideoption)[] | yes |                                                         |
| `created_at`     | string (date-time)            | yes | ISO 8601 timestamp, UTC (e.g. 2026-12-12T09:30:00.000Z) |
| `updated_at`     | string (date-time)            | yes | ISO 8601 timestamp, UTC (e.g. 2026-12-12T09:30:00.000Z) |

### SlideCreateRequest

| Field      | Type                    | Req | Notes                          |
| ---------- | ----------------------- | --- | ------------------------------ |
| `type`     | [SlideType](#slidetype) | yes |                                |
| `position` | integer                 |     | Insert position; default = end |
| `title`    | string                  |     |                                |

### SlideLayout

Type: `default` \| `image_left` \| `image_right` \| `image_background`

### SlideOption

| Field        | Type                      | Req | Notes                                                                                            |
| ------------ | ------------------------- | --- | ------------------------------------------------------------------------------------------------ |
| `id`         | string (uuid)             | yes | UUID                                                                                             |
| `slide_id`   | string (uuid)             | yes | UUID                                                                                             |
| `position`   | integer                   | yes |                                                                                                  |
| `label`      | string                    | yes |                                                                                                  |
| `image_url`  | string \| null            | yes |                                                                                                  |
| `is_correct` | boolean                   | yes | Quiz select: correct option. Never sent to participants before the quiz ends.                    |
| `kind`       | [OptionKind](#optionkind) | yes |                                                                                                  |
| `meta`       | map of any                | yes | Per-kind extras. form_field: { field_type, required, choices[] }. quiz_select: { color, shape }. |

### SlideOptionInput

| Field        | Type                      | Req | Notes                                            |
| ------------ | ------------------------- | --- | ------------------------------------------------ |
| `id`         | string (uuid)             |     | Existing option id. Omit to create a new option. |
| `label`      | string                    | yes |                                                  |
| `image_url`  | string \| null            |     |                                                  |
| `is_correct` | boolean                   |     |                                                  |
| `kind`       | [OptionKind](#optionkind) |     |                                                  |
| `meta`       | map of any                |     |                                                  |

### SlideOrderRequest

| Field       | Type            | Req | Notes |
| ----------- | --------------- | --- | ----- |
| `slide_ids` | string (uuid)[] | yes |       |

### SlideResults

Type: [ChoiceResults](#choiceresults) \| [WordCloudResults](#wordcloudresults) \| [OpenEndedResults](#openendedresults) \| [ScalesResults](#scalesresults) \| [RankingResults](#rankingresults) \| [QnaResults](#qnaresults) \| [HundredPointsResults](#hundredpointsresults) \| [GridResults](#gridresults) \| [GuessNumberResults](#guessnumberresults) \| [QuickFormResults](#quickformresults) \| [TypeAnswerResults](#typeanswerresults) \| [LeaderboardResults](#leaderboardresults)

### SlideState

| Field             | Type                                          | Req | Notes                                                |
| ----------------- | --------------------------------------------- | --- | ---------------------------------------------------- |
| `slide_id`        | string (uuid)                                 | yes | UUID                                                 |
| `results_visible` | boolean                                       | yes |                                                      |
| `voting_locked`   | boolean                                       | yes |                                                      |
| `quiz_started_at` | string (date-time) \| null                    | yes |                                                      |
| `quiz_ends_at`    | string (date-time) \| null                    | yes |                                                      |
| `quiz_status`     | `not_started` \| `running` \| `ended` \| null | yes | Quiz slides only. ended = server_now >= quiz_ends_at |

### SlideType

Type: `multiple_choice` \| `word_cloud` \| `open_ended` \| `scales` \| `ranking` \| `qna` \| `hundred_points` \| `grid_2x2` \| `guess_number` \| `quick_form` \| `quiz_select` \| `quiz_type_answer` \| `leaderboard` \| `heading` \| `paragraph` \| `bullets` \| `image` \| `video` \| `big_number` \| `quote` \| `join_instructions`

### SlideUpdateRequest

| Field            | Type                                    | Req | Notes                                                                                             |
| ---------------- | --------------------------------------- | --- | ------------------------------------------------------------------------------------------------- |
| `type`           | [SlideType](#slidetype)                 |     | Changing type keeps title, image and notes; options are kept when the new type uses the same kind |
| `title`          | string                                  |     |                                                                                                   |
| `description`    | string \| null                          |     |                                                                                                   |
| `image_url`      | string \| null                          |     |                                                                                                   |
| `layout`         | [SlideLayout](#slidelayout)             |     |                                                                                                   |
| `settings`       | map of any                              |     | Merged into existing settings                                                                     |
| `speaker_notes`  | string \| null                          |     |                                                                                                   |
| `time_limit_sec` | integer \| null                         |     |                                                                                                   |
| `options`        | [SlideOptionInput](#slideoptioninput)[] |     | Full replacement list, in order                                                                   |

### StatementSummary

| Field     | Type           | Req | Notes |
| --------- | -------------- | --- | ----- |
| `label`   | string         | yes |       |
| `average` | number \| null | yes |       |
| `count`   | integer        | yes |       |
| `min`     | integer        | yes |       |
| `max`     | integer        | yes |       |

### ThemeName

Type: `light` \| `navy`

### Trainer

| Field            | Type                   | Req | Notes                                                                                                                   |
| ---------------- | ---------------------- | --- | ----------------------------------------------------------------------------------------------------------------------- |
| `id`             | string (uuid)          | yes | UUID                                                                                                                    |
| `name`           | string                 | yes |                                                                                                                         |
| `email`          | string (email) \| null | yes |                                                                                                                         |
| `phone`          | string \| null         | yes |                                                                                                                         |
| `organisation`   | string \| null         | yes |                                                                                                                         |
| `expertise`      | string[]               | yes |                                                                                                                         |
| `created_at`     | string (date-time)     | yes | ISO 8601 timestamp, UTC (e.g. 2026-12-12T09:30:00.000Z)                                                                 |
| `program_count`  | integer                | yes |                                                                                                                         |
| `average_rating` | number \| null         | yes | Computed: average of all trainer-rating scales answers across the trainer's programs (1 to 5). Null if no feedback yet. |

### TrainerInput

| Field          | Type                   | Req | Notes |
| -------------- | ---------------------- | --- | ----- |
| `name`         | string                 | yes |       |
| `email`        | string (email) \| null |     |       |
| `phone`        | string \| null         |     |       |
| `organisation` | string \| null         |     |       |
| `expertise`    | string[]               |     |       |

### TrainerList

| Field       | Type                  | Req | Notes |
| ----------- | --------------------- | --- | ----- |
| `items`     | [Trainer](#trainer)[] | yes |       |
| `total`     | integer               | yes |       |
| `page`      | integer               | yes |       |
| `page_size` | integer               | yes |       |

### TrainerReport

Combined scores only. Never contains participant names.

| Field             | Type               | Req | Notes                                                   |
| ----------------- | ------------------ | --- | ------------------------------------------------------- |
| `generated_at`    | string (date-time) | yes | ISO 8601 timestamp, UTC (e.g. 2026-12-12T09:30:00.000Z) |
| `trainer`         | object             | yes |                                                         |
| `overall_average` | number \| null     | yes |                                                         |
| `programs`        | object[]           | yes |                                                         |

### TrainerRole

Type: `lead` \| `co_trainer`

### TrainerViewLink

Creating a new link revokes the previous one.

| Field              | Type               | Req | Notes                                                                        |
| ------------------ | ------------------ | --- | ---------------------------------------------------------------------------- |
| `link_url`         | string             | yes | Read-only link to send to the trainer. Opens their own report, nothing else. |
| `token_expires_at` | string (date-time) | yes | ISO 8601 timestamp, UTC (e.g. 2026-12-12T09:30:00.000Z)                      |

### TypeAnswerResults

| Field              | Type                 | Req | Notes                         |
| ------------------ | -------------------- | --- | ----------------------------- |
| `slide_id`         | string (uuid)        | yes | UUID                          |
| `total_responses`  | integer              | yes |                               |
| `type`             | `"quiz_type_answer"` | yes |                               |
| `correct_count`    | integer              | yes |                               |
| `incorrect_count`  | integer              | yes |                               |
| `accepted_answers` | string[] \| null     | yes | Only after the quiz has ended |
| `top_answers`      | object[] \| null     | yes | Only after the quiz has ended |

### UpdateAdminUserRequest

| Field       | Type                    | Req | Notes                           |
| ----------- | ----------------------- | --- | ------------------------------- |
| `name`      | string                  |     |                                 |
| `email`     | string (email)          |     |                                 |
| `role`      | [AdminRole](#adminrole) |     |                                 |
| `is_active` | boolean                 |     |                                 |
| `password`  | string                  |     | Only when creating or resetting |

### UpdateCompanyRequest

| Field           | Type                   | Req | Notes |
| --------------- | ---------------------- | --- | ----- |
| `name`          | string                 |     |       |
| `industry`      | string \| null         |     |       |
| `city`          | string \| null         |     |       |
| `contact_name`  | string \| null         |     |       |
| `contact_email` | string (email) \| null |     |       |
| `contact_phone` | string \| null         |     |       |
| `logo_url`      | string \| null         |     |       |

### UpdateTrainerRequest

| Field          | Type                   | Req | Notes |
| -------------- | ---------------------- | --- | ----- |
| `name`         | string                 |     |       |
| `email`        | string (email) \| null |     |       |
| `phone`        | string \| null         |     |       |
| `organisation` | string \| null         |     |       |
| `expertise`    | string[]               |     |       |

### UpvoteResponse

| Field           | Type          | Req | Notes |
| --------------- | ------------- | --- | ----- |
| `question_id`   | string (uuid) | yes | UUID  |
| `upvote_count`  | integer       | yes |       |
| `upvoted_by_me` | boolean       | yes |       |

### WordCloudResults

| Field             | Type           | Req | Notes                                                                                              |
| ----------------- | -------------- | --- | -------------------------------------------------------------------------------------------------- |
| `slide_id`        | string (uuid)  | yes | UUID                                                                                               |
| `total_responses` | integer        | yes |                                                                                                    |
| `type`            | `"word_cloud"` | yes |                                                                                                    |
| `words`           | object[]       | yes | Grouped ignoring case and extra spaces, sorted by count desc. Display text = most common spelling. |
