# MCCIA Pulse: API contract

> **Generated** from `src/lib/contract/endpoints.ts` and the Zod schemas by `npm run docs`. Do not edit by hand.
> Machine-readable version: [openapi.yaml](openapi.yaml) (OpenAPI 3.1). Rules the backend must enforce: [BACKEND-RULES.md](BACKEND-RULES.md).
> The frontend validates every response against these schemas, so a response that does not match will show an error in the app.

## Build order

All 70 endpoints are specified below, but you do not need them all at once. Build them in this order; each group works on its own, and the frontend can be pointed at your API after group 1.

### 1. First live feedback session (41 endpoints)

Enough to run a real self-paced or presenter-paced feedback session end to end: admin sign-in, companies, trainers, programs, participant sync and links, sessions from the seeded templates (db/seed-templates.sql), presenting, phones answering, live results. Quiz actions of POST /sessions/{id}/control (start_quiz, end_quiz) can wait for group 2.

| Method | Path | operationId | Summary |
|---|---|---|---|
| POST | `/auth/login` | [`login`](#post-authlogin) | Admin sign in with email and password |
| GET | `/auth/me` | [`me_admin`](#get-authme) | Current admin user |
| POST | `/auth/logout` | [`logout`](#post-authlogout) | Invalidate the current bearer token |
| GET | `/dashboard` | [`dashboard`](#get-dashboard) | Admin dashboard: live and upcoming sessions, recent programs, quick stats |
| GET | `/companies` | [`listCompanies`](#get-companies) | List companies |
| GET | `/companies/{id}` | [`getCompany`](#get-companiesid) | Get a company |
| POST | `/companies` | [`createCompany`](#post-companies) | Create a company |
| PATCH | `/companies/{id}` | [`updateCompany`](#patch-companiesid) | Update a company |
| GET | `/trainers` | [`listTrainers`](#get-trainers) | List trainers with average rating |
| GET | `/trainers/{id}` | [`getTrainer`](#get-trainersid) | Get a trainer |
| POST | `/trainers` | [`createTrainer`](#post-trainers) | Create a trainer |
| PATCH | `/trainers/{id}` | [`updateTrainer`](#patch-trainersid) | Update a trainer |
| GET | `/programs` | [`listPrograms`](#get-programs) | List programs (filter by company, trainer, date, status) |
| GET | `/programs/{id}` | [`getProgram`](#get-programsid) | Get a program |
| GET | `/external-programs/{externalId}` | [`getProgramByExternalId`](#get-external-programsexternalid) | Find a program by the registration portal's program id (programs.external_program_id) |
| POST | `/programs` | [`createProgram`](#post-programs) | Create a program |
| PATCH | `/programs/{id}` | [`updateProgram`](#patch-programsid) | Update a program. `trainers`, when sent, replaces the list. |
| GET | `/programs/{id}/participants` | [`listProgramParticipants`](#get-programsidparticipants) | Participants enrolled in a program, with link status and personalised link |
| POST | `/programs/{id}/participants/sync` | [`syncProgramParticipants`](#post-programsidparticipantssync) | Registration portal pushes or updates participants (upsert) |
| GET | `/programs/{id}/links` | [`listProgramLinks`](#get-programsidlinks) | All personalised links for a program (the portal sends these on WhatsApp) |
| POST | `/programs/{id}/links/mark-sent` | [`markLinksSent`](#post-programsidlinksmark-sent) | Portal reports which links were sent on WhatsApp (sets link_sent_at) |
| POST | `/programs/{id}/participants/{participantId}/regenerate-token` | [`regenerateToken`](#post-programsidparticipantsparticipantidregenerate-token) | Revoke the current link and create a new one |
| GET | `/decks` | [`listDecks`](#get-decks) | List decks. ?template=true for the templates library. |
| GET | `/decks/{id}` | [`getDeck`](#get-decksid) | Deck with all slides and options (admin view, includes correct answers and speaker notes) |
| GET | `/programs/{id}/sessions` | [`listProgramSessions`](#get-programsidsessions) | Sessions of a program |
| POST | `/programs/{id}/sessions` | [`createSession`](#post-programsidsessions) | Create a session from a template. The deck is COPIED for the session. |
| GET | `/sessions/{id}` | [`getSession`](#get-sessionsid) | Get a session |
| PATCH | `/sessions/{id}` | [`updateSession`](#patch-sessionsid) | Update session setup (pace mode, walk-ins, open and close time) |
| POST | `/sessions/{id}/start` | [`startSession`](#post-sessionsidstart) | Go live (draft → live). Sets started_at and current slide = first slide. |
| POST | `/sessions/{id}/end` | [`endSession`](#post-sessionsidend) | Close the session (live → closed). Sets ended_at. |
| POST | `/sessions/{id}/control` | [`controlSession`](#post-sessionsidcontrol) | Presenter actions: goto_slide, show_results, hide_results, lock, unlock, start_quiz, end_quiz, reset_slide |
| GET | `/sessions/{id}/live` | [`liveState`](#get-sessionsidlive) | Presenter live state (polled every 1.5 s by the poll driver). Includes server_now. |
| GET | `/sessions/{id}/slides/{slideId}/results` | [`slideResults`](#get-sessionsidslidesslideidresults) | Combined results of one slide |
| GET | `/sessions/{id}/slides/{slideId}/responders` | [`slideResponders`](#get-sessionsidslidesslideidresponders) | Who responded and who has not (names). Presenter laptop view only, never the projector. |
| GET | `/me` | [`participantMe`](#get-me) | Who am I: participant, program and its sessions. Sets first_opened_at the first time. |
| POST | `/join` | [`join`](#post-join) | Backup entry with the 6-digit join code + mobile + name. Returns a token. |
| POST | `/me/report-wrong-person` | [`reportWrongPerson`](#post-mereport-wrong-person) | 'Not you?' — logs a wrong-link report for the admin |
| GET | `/sessions/{id}/participant-state` | [`participantState`](#get-sessionsidparticipant-state) | Phone state: current slide (presenter pace) or all slides (audience pace), own answers, server_now. Polled every 1.5 to 2 s. |
| POST | `/sessions/{id}/responses` | [`submitResponse`](#post-sessionsidresponses) | Save an answer (one per participant per slide; feedback can be changed if the slide allows) |
| POST | `/sessions/{id}/progress` | [`saveProgress`](#post-sessionsidprogress) | Self-paced: remember the slide the participant is on (for resume) |
| POST | `/sessions/{id}/complete` | [`completeSession`](#post-sessionsidcomplete) | Self-paced: 'Submit feedback' pressed. Checks required slides. |

### 2. Quizzes (2 endpoints)

Quiz timers (start_quiz / end_quiz in POST /sessions/{id}/control), scoring, quiz_outcome in participant-state, leaderboards and own score.

| Method | Path | operationId | Summary |
|---|---|---|---|
| GET | `/sessions/{id}/leaderboard` | [`leaderboard`](#get-sessionsidleaderboard) | Session leaderboard (all players, with participant_id) |
| GET | `/sessions/{id}/my-score` | [`myScore`](#get-sessionsidmy-score) | Own points and rank in this session |

### 3. Reports (6 endpoints)

Session, program, trainer and company reports (the reason this app exists), plus walk-in review and linking.

| Method | Path | operationId | Summary |
|---|---|---|---|
| POST | `/programs/{id}/participants/{participantId}/link` | [`linkWalkin`](#post-programsidparticipantsparticipantidlink) | Link a walk-in to the registered participant they really are |
| POST | `/programs/{id}/participants/{participantId}/mark-reviewed` | [`markReviewed`](#post-programsidparticipantsparticipantidmark-reviewed) | Clear a walk-in's needs_review flag and keep them as a separate walk-in |
| GET | `/sessions/{id}/report` | [`sessionReport`](#get-sessionsidreport) | Full session report with every answer against the participant |
| GET | `/programs/{id}/report` | [`programReport`](#get-programsidreport) | Program report: trainer feedback summary, quiz totals across all quiz sessions, open ended answers |
| GET | `/trainers/{id}/report` | [`trainerReport`](#get-trainersidreport) | Trainer scores across programs over time (no participant names) |
| GET | `/companies/{id}/report` | [`companyReport`](#get-companiesidreport) | Summary for the client company. ?include_names=true adds participant names. |

### 4. Later (21 endpoints)

Deck editor and image upload (until then, templates come from db/seed-templates.sql), Q&A, moderation, deletes, reopening sessions and admin user management.

| Method | Path | operationId | Summary |
|---|---|---|---|
| GET | `/admin-users` | [`listAdminUsers`](#get-admin-users) | List admin users |
| POST | `/admin-users` | [`createAdminUser`](#post-admin-users) | Create an admin user |
| PATCH | `/admin-users/{id}` | [`updateAdminUser`](#patch-admin-usersid) | Update role, name, active flag or reset password |
| DELETE | `/companies/{id}` | [`deleteCompany`](#delete-companiesid) | Delete a company (only if it has no programs) |
| DELETE | `/trainers/{id}` | [`deleteTrainer`](#delete-trainersid) | Delete a trainer (only if not assigned to any program) |
| DELETE | `/programs/{id}` | [`deleteProgram`](#delete-programsid) | Delete a program (only if it has no sessions with responses) |
| POST | `/decks` | [`createDeck`](#post-decks) | Create an empty deck or template |
| PATCH | `/decks/{id}` | [`updateDeck`](#patch-decksid) | Update deck title, description, theme |
| DELETE | `/decks/{id}` | [`deleteDeck`](#delete-decksid) | Delete a deck |
| POST | `/decks/{id}/duplicate` | [`duplicateDeck`](#post-decksidduplicate) | Copy a deck with all slides and options |
| POST | `/decks/{id}/slides` | [`createSlide`](#post-decksidslides) | Add a slide with default settings and options for its type |
| PATCH | `/slides/{id}` | [`updateSlide`](#patch-slidesid) | Update a slide (autosave). Options, when sent, replace the list. |
| DELETE | `/slides/{id}` | [`deleteSlide`](#delete-slidesid) | Delete a slide |
| POST | `/slides/{id}/duplicate` | [`duplicateSlide`](#post-slidesidduplicate) | Duplicate a slide right after itself |
| PUT | `/decks/{id}/slides/order` | [`reorderSlides`](#put-decksidslidesorder) | Set slide order. Must contain every slide id of the deck exactly once. |
| POST | `/media` | [`uploadMedia`](#post-media) | Upload an image (multipart/form-data, field `file`, max 5 MB) |
| POST | `/sessions/{id}/reopen` | [`reopenSession`](#post-sessionsidreopen) | Reopen a closed session (closed → live). Gets a new join code if its old one is taken. |
| PATCH | `/qna/{id}` | [`moderateQna`](#patch-qnaid) | Q&A moderation: approve (visible), mark answered, hide |
| PATCH | `/responses/{id}/moderation` | [`moderateResponse`](#patch-responsesidmoderation) | Open ended moderation: approve or reject an answer |
| POST | `/sessions/{id}/qna` | [`createQna`](#post-sessionsidqna) | Ask a question on a Q&A slide |
| POST | `/qna/{id}/upvote` | [`upvoteQna`](#post-qnaidupvote) | Toggle own upvote on a question |


## Conventions

- **Base URL**: everything below is relative to `NEXT_PUBLIC_API_BASE_URL` (for example `https://api.example.org/v1`). The mock uses `/api/mock`.
- **JSON** in and out (`Content-Type: application/json`), except `POST /media` (multipart).
- **Ids** are UUIDs. **Timestamps** are ISO 8601 in UTC (`2026-12-12T09:30:00.000Z`). **Dates** (program start/end) are `YYYY-MM-DD` in IST.
- **Nullable vs optional**: response fields are always present; "nullable" means the value can be `null`. In PATCH bodies, omitted fields are left unchanged.
- **Lists** that can grow large are paginated: `?page=1&page_size=50` → `{ items, total, page, page_size }`.
- **CORS**: allow the frontend origin(s), the `Authorization`, `X-Participant-Token` and `Content-Type` headers.

## Authentication

| Kind | Header | Used by |
|---|---|---|
| Admin | `Authorization: Bearer <token>` from `POST /auth/login` | Admin screens, presenter |
| Participant | `X-Participant-Token: <token>` | Phones. Token from the WhatsApp link (`/p/{token}`) or from `POST /join`. **Never** in a query string. |
| Registration portal | `X-Api-Key: <portal key>` (an admin Bearer token also works) | Portal server: participant sync and link list |
| Public | none | `POST /auth/login`, `POST /join` |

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

| Code | HTTP | Default message |
|---|---|---|
| `VALIDATION_ERROR` | 400 | Some of the information sent is not valid. |
| `UNAUTHORIZED` | 401 | Please sign in again. |
| `FORBIDDEN` | 403 | You do not have permission to do this. |
| `NOT_FOUND` | 404 | We could not find what you were looking for. |
| `CONFLICT` | 409 | This was changed by someone else. Please refresh and try again. |
| `RATE_LIMITED` | 429 | Too many attempts. Please wait a minute and try again. |
| `INTERNAL_ERROR` | 500 | Something went wrong on our side. Please try again. |
| `NOT_IMPLEMENTED` | 501 | This feature is not available yet. |
| `INVALID_CREDENTIALS` | 401 | Email or password is incorrect. |
| `ACCOUNT_DISABLED` | 403 | This account has been disabled. |
| `PORTAL_KEY_INVALID` | 401 | The registration portal API key is missing or wrong. |
| `TOKEN_MISSING` | 401 | This link is incomplete. |
| `TOKEN_INVALID` | 401 | This link is not valid. |
| `TOKEN_EXPIRED` | 401 | This link has expired. |
| `TOKEN_REVOKED` | 401 | This link is no longer active. A new link may have been sent to you. |
| `NOT_IN_PROGRAM` | 403 | This session belongs to a different program. |
| `JOIN_CODE_INVALID` | 404 | No open session uses this code. Please check the code. |
| `MOBILE_INVALID` | 400 | Please enter a valid 10 digit mobile number. |
| `MOBILE_NOT_REGISTERED` | 403 | This mobile number is not registered for this program. Please contact the MCCIA team. |
| `SESSION_NOT_LIVE` | 409 | This session has not started yet. |
| `SESSION_NOT_OPEN_YET` | 409 | This session opens later. |
| `SESSION_CLOSED` | 409 | This session has ended. |
| `SESSION_ALREADY_LIVE` | 409 | This session is already live. |
| `SLIDE_NOT_FOUND` | 404 | This question is not part of the session. |
| `SLIDE_NOT_ACTIVE` | 409 | The presenter has moved to another slide. |
| `SLIDE_NOT_INTERACTIVE` | 400 | This slide does not take answers. |
| `VOTING_LOCKED` | 409 | Voting is closed for this question. |
| `ANSWER_LOCKED` | 409 | Your answer has already been saved and cannot be changed. |
| `INVALID_ANSWER` | 400 | This answer is not valid for this question. |
| `QUIZ_NOT_STARTED` | 409 | Wait for the presenter to start this question. |
| `QUIZ_TIME_UP` | 409 | Time is up for this question. |
| `QNA_LIMIT_REACHED` | 409 | You have reached the question limit for this slide. |
| `TEMPLATE_READ_ONLY` | 409 | Templates in use cannot be changed this way. Duplicate it first. |
| `DECK_HAS_SESSIONS` | 409 | This deck is used by a session and cannot be deleted. |
| `UPLOAD_TOO_LARGE` | 413 | The file is too large. The limit is 5 MB. |
| `UNSUPPORTED_MEDIA_TYPE` | 415 | Only JPG, PNG, WEBP, GIF and SVG images can be uploaded. |

Every admin endpoint can also return `UNAUTHORIZED` and `FORBIDDEN`; every participant endpoint the `TOKEN_*` codes and `RATE_LIMITED`; every endpoint with a body or query `VALIDATION_ERROR`; and every endpoint `INTERNAL_ERROR`. These are not repeated below.

## Endpoints

| Method | Path | Auth | Summary |
|---|---|---|---|
| POST | `/auth/login` | public | Admin sign in with email and password |
| GET | `/auth/me` | admin (super_admin, admin, presenter) | Current admin user |
| POST | `/auth/logout` | admin (super_admin, admin, presenter) | Invalidate the current bearer token |
| GET | `/admin-users` | admin (super_admin) | List admin users |
| POST | `/admin-users` | admin (super_admin) | Create an admin user |
| PATCH | `/admin-users/{id}` | admin (super_admin) | Update role, name, active flag or reset password |
| GET | `/dashboard` | admin (super_admin, admin, presenter) | Admin dashboard: live and upcoming sessions, recent programs, quick stats |
| GET | `/companies` | admin (super_admin, admin, presenter) | List companies |
| GET | `/companies/{id}` | admin (super_admin, admin, presenter) | Get a company |
| POST | `/companies` | admin (super_admin, admin) | Create a company |
| PATCH | `/companies/{id}` | admin (super_admin, admin) | Update a company |
| DELETE | `/companies/{id}` | admin (super_admin, admin) | Delete a company (only if it has no programs) |
| GET | `/trainers` | admin (super_admin, admin, presenter) | List trainers with average rating |
| GET | `/trainers/{id}` | admin (super_admin, admin, presenter) | Get a trainer |
| POST | `/trainers` | admin (super_admin, admin) | Create a trainer |
| PATCH | `/trainers/{id}` | admin (super_admin, admin) | Update a trainer |
| DELETE | `/trainers/{id}` | admin (super_admin, admin) | Delete a trainer (only if not assigned to any program) |
| GET | `/programs` | admin (super_admin, admin, presenter) | List programs (filter by company, trainer, date, status) |
| GET | `/programs/{id}` | admin (super_admin, admin, presenter) | Get a program |
| GET | `/external-programs/{externalId}` | portal | Find a program by the registration portal's program id (programs.external_program_id) |
| POST | `/programs` | admin (super_admin, admin) | Create a program |
| PATCH | `/programs/{id}` | admin (super_admin, admin) | Update a program. `trainers`, when sent, replaces the list. |
| DELETE | `/programs/{id}` | admin (super_admin) | Delete a program (only if it has no sessions with responses) |
| GET | `/programs/{id}/participants` | admin (super_admin, admin, presenter) | Participants enrolled in a program, with link status and personalised link |
| POST | `/programs/{id}/participants/sync` | portal | Registration portal pushes or updates participants (upsert) |
| GET | `/programs/{id}/links` | portal | All personalised links for a program (the portal sends these on WhatsApp) |
| POST | `/programs/{id}/links/mark-sent` | portal | Portal reports which links were sent on WhatsApp (sets link_sent_at) |
| POST | `/programs/{id}/participants/{participantId}/regenerate-token` | admin (super_admin, admin) | Revoke the current link and create a new one |
| POST | `/programs/{id}/participants/{participantId}/link` | admin (super_admin, admin) | Link a walk-in to the registered participant they really are |
| POST | `/programs/{id}/participants/{participantId}/mark-reviewed` | admin (super_admin, admin) | Clear a walk-in's needs_review flag and keep them as a separate walk-in |
| GET | `/decks` | admin (super_admin, admin, presenter) | List decks. ?template=true for the templates library. |
| POST | `/decks` | admin (super_admin, admin) | Create an empty deck or template |
| GET | `/decks/{id}` | admin (super_admin, admin, presenter) | Deck with all slides and options (admin view, includes correct answers and speaker notes) |
| PATCH | `/decks/{id}` | admin (super_admin, admin) | Update deck title, description, theme |
| DELETE | `/decks/{id}` | admin (super_admin, admin) | Delete a deck |
| POST | `/decks/{id}/duplicate` | admin (super_admin, admin) | Copy a deck with all slides and options |
| POST | `/decks/{id}/slides` | admin (super_admin, admin) | Add a slide with default settings and options for its type |
| PATCH | `/slides/{id}` | admin (super_admin, admin) | Update a slide (autosave). Options, when sent, replace the list. |
| DELETE | `/slides/{id}` | admin (super_admin, admin) | Delete a slide |
| POST | `/slides/{id}/duplicate` | admin (super_admin, admin) | Duplicate a slide right after itself |
| PUT | `/decks/{id}/slides/order` | admin (super_admin, admin) | Set slide order. Must contain every slide id of the deck exactly once. |
| POST | `/media` | admin (super_admin, admin) | Upload an image (multipart/form-data, field `file`, max 5 MB) |
| GET | `/programs/{id}/sessions` | admin (super_admin, admin, presenter) | Sessions of a program |
| POST | `/programs/{id}/sessions` | admin (super_admin, admin) | Create a session from a template. The deck is COPIED for the session. |
| GET | `/sessions/{id}` | admin (super_admin, admin, presenter) | Get a session |
| PATCH | `/sessions/{id}` | admin (super_admin, admin) | Update session setup (pace mode, walk-ins, open and close time) |
| POST | `/sessions/{id}/start` | admin (super_admin, admin, presenter) | Go live (draft → live). Sets started_at and current slide = first slide. |
| POST | `/sessions/{id}/end` | admin (super_admin, admin, presenter) | Close the session (live → closed). Sets ended_at. |
| POST | `/sessions/{id}/reopen` | admin (super_admin, admin) | Reopen a closed session (closed → live). Gets a new join code if its old one is taken. |
| POST | `/sessions/{id}/control` | admin (super_admin, admin, presenter) | Presenter actions: goto_slide, show_results, hide_results, lock, unlock, start_quiz, end_quiz, reset_slide |
| GET | `/sessions/{id}/live` | admin (super_admin, admin, presenter) | Presenter live state (polled every 1.5 s by the poll driver). Includes server_now. |
| GET | `/sessions/{id}/slides/{slideId}/results` | admin (super_admin, admin, presenter) | Combined results of one slide |
| GET | `/sessions/{id}/slides/{slideId}/responders` | admin (super_admin, admin, presenter) | Who responded and who has not (names). Presenter laptop view only, never the projector. |
| GET | `/sessions/{id}/leaderboard` | admin (super_admin, admin, presenter) | Session leaderboard (all players, with participant_id) |
| PATCH | `/qna/{id}` | admin (super_admin, admin, presenter) | Q&A moderation: approve (visible), mark answered, hide |
| PATCH | `/responses/{id}/moderation` | admin (super_admin, admin, presenter) | Open ended moderation: approve or reject an answer |
| GET | `/sessions/{id}/report` | admin (super_admin, admin) | Full session report with every answer against the participant |
| GET | `/programs/{id}/report` | admin (super_admin, admin) | Program report: trainer feedback summary, quiz totals across all quiz sessions, open ended answers |
| GET | `/trainers/{id}/report` | admin (super_admin, admin) | Trainer scores across programs over time (no participant names) |
| GET | `/companies/{id}/report` | admin (super_admin, admin) | Summary for the client company. ?include_names=true adds participant names. |
| GET | `/me` | participant | Who am I: participant, program and its sessions. Sets first_opened_at the first time. |
| POST | `/join` | public | Backup entry with the 6-digit join code + mobile + name. Returns a token. |
| POST | `/me/report-wrong-person` | participant | 'Not you?' — logs a wrong-link report for the admin |
| GET | `/sessions/{id}/participant-state` | participant | Phone state: current slide (presenter pace) or all slides (audience pace), own answers, server_now. Polled every 1.5 to 2 s. |
| POST | `/sessions/{id}/responses` | participant | Save an answer (one per participant per slide; feedback can be changed if the slide allows) |
| POST | `/sessions/{id}/progress` | participant | Self-paced: remember the slide the participant is on (for resume) |
| POST | `/sessions/{id}/complete` | participant | Self-paced: 'Submit feedback' pressed. Checks required slides. |
| GET | `/sessions/{id}/my-score` | participant | Own points and rank in this session |
| POST | `/sessions/{id}/qna` | participant | Ask a question on a Q&A slide |
| POST | `/qna/{id}/upvote` | participant | Toggle own upvote on a question |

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
  "average_trainer_rating": 4.13,
  "response_rate": 0.844,
  "live_sessions": [],
  "upcoming_sessions": [
    {
      "session": {
        "id": "c534722f-d661-4636-a2a4-8ecb98d56e94",
        "program_id": "b653e04d-bd9e-4a0f-ad20-de9ea94c4da1",
        "deck_id": "5835f24c-c2ad-4b75-a113-d60fa9253f4a",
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
        "slide_count": 6,
        "participant_count": 0,
        "completed_count": 0
      },
      "program_title": "Effective Communication",
      "company_name": "ABC Pvt Ltd"
    },
    {
      "session": {
        "id": "dcb45404-9b61-4045-a535-4f36e481ba35",
        "program_id": "b653e04d-bd9e-4a0f-ad20-de9ea94c4da1",
        "deck_id": "30c82138-8631-4fe8-aeb4-fddab02491b7",
        "source_template_id": "cea0ecdf-b84f-4beb-a0fd-8f5d608e1259",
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
      "id": "b653e04d-bd9e-4a0f-ad20-de9ea94c4da1",
      "external_program_id": "CBP-2026-118",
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
      "created_by": "ece677b1-9c9f-48a5-a71a-26317ecb596c",
      "created_at": "2026-12-01T05:30:00.000Z"
    },
    {
      "id": "580fa393-24b4-4cc7-a8e4-02d552279ae9",
      "external_program_id": "CBP-2026-104",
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
  "id": "e524cbd6-f598-4904-a307-3bbb72c5748c",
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
      "expertise": [
        "Communication",
        "Presentation skills"
      ],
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
      "expertise": [
        "Negotiation",
        "Customer service"
      ],
      "created_at": "2026-12-01T05:30:00.000Z",
      "program_count": 1,
      "average_rating": 4.13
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
  "expertise": [
    "Communication",
    "Presentation skills"
  ],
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
  "expertise": [
    "Business writing"
  ]
}
```

Response example:

```json
{
  "id": "940c5311-2af7-4c3c-a0e1-5a9b1f740066",
  "name": "Nandini Gokhale",
  "email": "nandini@trainers.test",
  "phone": null,
  "organisation": "Independent",
  "expertise": [
    "Business writing"
  ],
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
- **Query**: `company_id` (UUID), `trainer_id` (UUID), `status`, `from` (Programs ending on or after this date), `to` (Programs starting on or before this date), `q` (Search in title), `page`, `page_size`
- **Response 200**: [`ProgramList`](#programlist)

Response example:

```json
{
  "items": [
    {
      "id": "b653e04d-bd9e-4a0f-ad20-de9ea94c4da1",
      "external_program_id": "CBP-2026-118",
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
  "id": "b653e04d-bd9e-4a0f-ad20-de9ea94c4da1",
  "external_program_id": "CBP-2026-118",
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
  "id": "b653e04d-bd9e-4a0f-ad20-de9ea94c4da1",
  "external_program_id": "CBP-2026-118",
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
  "id": "83cd4263-bf01-425a-a2fb-64a0c1df17f8",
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
      "id": "44536e75-0968-44c9-af42-c8f87d51c274",
      "program_id": "b653e04d-bd9e-4a0f-ad20-de9ea94c4da1",
      "participant": {
        "id": "cee121bd-5c81-4ca8-a22c-72a5fb9ad6da",
        "external_registration_id": null,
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
      "id": "34e06781-4d45-40f5-ac13-b5cda4b5dcef",
      "program_id": "b653e04d-bd9e-4a0f-ad20-de9ea94c4da1",
      "participant": {
        "id": "e87a3509-10f4-4da8-a996-41a93d3729df",
        "external_registration_id": null,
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

Registration portal pushes or updates participants (upsert). Matching order per row: program_participants.external_registration_id → participants.external_registration_id (person_id) → cleaned mobile + matching name (a number can be shared) → create new. See REGISTRATION-PORTAL-INTEGRATION.md.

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
  "program_id": "b653e04d-bd9e-4a0f-ad20-de9ea94c4da1",
  "items": [
    {
      "program_participant_id": "a3e176e8-103e-44d6-a72c-1c431e78c8f7",
      "registration_id": "REG-118-001",
      "full_name": "Vikram More",
      "mobile": "9757007613",
      "link_url": "https://pulse.example.org/p/1untLFbzAWd1qS9pg3GWiYTeQ8dIAhEPekGdJ0Gc9ZE",
      "token_expires_at": "2027-01-12T18:29:59.000Z",
      "link_status": "sent"
    },
    {
      "program_participant_id": "bf7a852d-a92a-4af0-a62f-68a1c2e39469",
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
  "program_participant_ids": [
    "a3e176e8-103e-44d6-a72c-1c431e78c8f7"
  ],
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
    "program_participant_id": "a3e176e8-103e-44d6-a72c-1c431e78c8f7",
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
      "slide_count": 6,
      "session_count": 2,
      "created_by": "ece677b1-9c9f-48a5-a71a-26317ecb596c",
      "created_at": "2026-12-01T05:30:00.000Z",
      "updated_at": "2026-12-01T05:30:00.000Z"
    },
    {
      "id": "cea0ecdf-b84f-4beb-a0fd-8f5d608e1259",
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
  "slide_count": 6,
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
      "title": "Rate the session",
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
          "label": "Content relevance to my work",
          "image_url": null,
          "is_correct": false,
          "kind": "statement",
          "meta": {}
        },
        {
          "id": "4ce093f8-27b7-4db4-a402-83fa46d4d7d1",
          "slide_id": "72c34d47-e63e-4086-ab34-9f57b9ffe436",
          "position": 1,
          "label": "Trainer's subject knowledge",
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
      "id": "792db747-a48f-44e7-a1e8-a30fbbcf0392",
      "deck_id": "a97b5f98-bedc-43cf-ad13-b243f61bbbc6",
      "position": 1,
      "type": "open_ended",
      "title": "What did you find most useful?",
      "description": null,
      "image_url": null,
      "layout": "default",
      "settings": {
        "required": false,
        "show_results_on_phones": true,
        "hide_results_until_reveal": false,
        "allow_change_answer": true,
        "char_limit": 250,
        "display": "cards",
        "moderation": false,
        "show_names_on_projector": false
      },
      "speaker_notes": null,
      "time_limit_sec": null,
      "options": [],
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
    "1159c88b-06cc-4e00-aadf-d07e361cf313",
    "3c5599d7-74fb-45ac-ae00-b36efba14cdf",
    "fd0ae23b-4cd8-4ce7-a06f-1e4ae22d8ea7",
    "fa1a1fc7-1421-44eb-a7b3-44fad8e99f46",
    "792db747-a48f-44e7-a1e8-a30fbbcf0392",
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
      "id": "a3438e2d-4e02-41c7-aa2d-4f7cbb76ab8e",
      "program_id": "580fa393-24b4-4cc7-a8e4-02d552279ae9",
      "deck_id": "58f4dba9-0e0a-42be-addd-7d871098118e",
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
      "slide_count": 6,
      "participant_count": 28,
      "completed_count": 24
    },
    {
      "id": "4455c42e-8334-41ea-aca0-b4e361c8b60e",
      "program_id": "580fa393-24b4-4cc7-a8e4-02d552279ae9",
      "deck_id": "d46b8ad9-8747-438f-a1de-c5b3416a2836",
      "source_template_id": "cea0ecdf-b84f-4beb-a0fd-8f5d608e1259",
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
  "template_deck_id": "cea0ecdf-b84f-4beb-a0fd-8f5d608e1259",
  "pace_mode": "presenter",
  "allow_walkins": true,
  "results_hidden": false
}
```

Response example:

```json
{
  "id": "dcb45404-9b61-4045-a535-4f36e481ba35",
  "program_id": "b653e04d-bd9e-4a0f-ad20-de9ea94c4da1",
  "deck_id": "30c82138-8631-4fe8-aeb4-fddab02491b7",
  "source_template_id": "cea0ecdf-b84f-4beb-a0fd-8f5d608e1259",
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
  "id": "c534722f-d661-4636-a2a4-8ecb98d56e94",
  "program_id": "b653e04d-bd9e-4a0f-ad20-de9ea94c4da1",
  "deck_id": "5835f24c-c2ad-4b75-a113-d60fa9253f4a",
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
  "slide_count": 6,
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
  "id": "dcb45404-9b61-4045-a535-4f36e481ba35",
  "program_id": "b653e04d-bd9e-4a0f-ad20-de9ea94c4da1",
  "deck_id": "30c82138-8631-4fe8-aeb4-fddab02491b7",
  "source_template_id": "cea0ecdf-b84f-4beb-a0fd-8f5d608e1259",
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
  "slide_id": "afb01843-b3d9-4db0-a325-6f01265a580f"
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
    "id": "dcb45404-9b61-4045-a535-4f36e481ba35",
    "program_id": "b653e04d-bd9e-4a0f-ad20-de9ea94c4da1",
    "deck_id": "30c82138-8631-4fe8-aeb4-fddab02491b7",
    "source_template_id": "cea0ecdf-b84f-4beb-a0fd-8f5d608e1259",
    "title": "Final Quiz",
    "join_code": "982152",
    "pace_mode": "presenter",
    "status": "live",
    "current_slide_id": "afb01843-b3d9-4db0-a325-6f01265a580f",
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
    "id": "afb01843-b3d9-4db0-a325-6f01265a580f",
    "deck_id": "30c82138-8631-4fe8-aeb4-fddab02491b7",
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
        "id": "d919d7a9-0756-4cd0-a8ca-70ecf3f2fb91",
        "slide_id": "afb01843-b3d9-4db0-a325-6f01265a580f",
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
        "id": "67ca84a3-cbe4-48e3-ac78-ba3fad80421c",
        "slide_id": "afb01843-b3d9-4db0-a325-6f01265a580f",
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
        "id": "60d1642f-30a4-4165-a5ed-51f406a660c7",
        "slide_id": "afb01843-b3d9-4db0-a325-6f01265a580f",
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
        "id": "a22badb1-f2c1-4c85-ad7a-0c99fe1319a4",
        "slide_id": "afb01843-b3d9-4db0-a325-6f01265a580f",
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
    "id": "5b560e63-a71b-4dc2-a0d4-d24e1fc28c01",
    "deck_id": "30c82138-8631-4fe8-aeb4-fddab02491b7",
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
        "id": "db982191-e457-4ef6-a689-619eb94e435d",
        "slide_id": "5b560e63-a71b-4dc2-a0d4-d24e1fc28c01",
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
        "id": "6c5e392e-803b-4b86-ae88-7461864a915e",
        "slide_id": "5b560e63-a71b-4dc2-a0d4-d24e1fc28c01",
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
        "id": "40701dc9-22ea-4fa3-add9-e252f89a743c",
        "slide_id": "5b560e63-a71b-4dc2-a0d4-d24e1fc28c01",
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
        "id": "2699accb-351f-4c47-a5e0-5e0406f21238",
        "slide_id": "5b560e63-a71b-4dc2-a0d4-d24e1fc28c01",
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
    "slide_id": "afb01843-b3d9-4db0-a325-6f01265a580f",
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
    "slide_id": "afb01843-b3d9-4db0-a325-6f01265a580f",
    "total_responses": 19,
    "options": [
      {
        "option_id": "d919d7a9-0756-4cd0-a8ca-70ecf3f2fb91",
        "label": "Paraphrasing what the speaker said",
        "count": 12,
        "percent": 63.2,
        "is_correct": null
      },
      {
        "option_id": "67ca84a3-cbe4-48e3-ac78-ba3fad80421c",
        "label": "Planning your reply while they speak",
        "count": 4,
        "percent": 21.1,
        "is_correct": null
      },
      {
        "option_id": "60d1642f-30a4-4165-a5ed-51f406a660c7",
        "label": "Checking your phone briefly",
        "count": 2,
        "percent": 10.5,
        "is_correct": null
      },
      {
        "option_id": "a22badb1-f2c1-4c85-ad7a-0c99fe1319a4",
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
  "session_id": "dcb45404-9b61-4045-a535-4f36e481ba35",
  "total_players": 27,
  "quiz_slides_counted": 2,
  "entries": [
    {
      "rank": 1,
      "participant_id": "8a961e5d-0d37-4b04-ae52-4d35e6af4e57",
      "display_name": "Vikram M.",
      "points": 1912,
      "correct_count": 2
    },
    {
      "rank": 2,
      "participant_id": "e64e62e4-86e0-4fb9-a73b-69d0a1bcc8db",
      "display_name": "Priya K.",
      "points": 1840,
      "correct_count": 2
    },
    {
      "rank": 2,
      "participant_id": "8d5908f8-9b21-45b0-a35d-c0e4d64fcf23",
      "display_name": "Amit P.",
      "points": 1840,
      "correct_count": 2
    },
    {
      "rank": 4,
      "participant_id": "8c2d19c9-361c-4b40-ad70-3c39e8fd92eb",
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


### Reports

#### `GET /sessions/{id}/report`

Full session report with every answer against the participant.

- **Auth**: Admin: `Authorization: Bearer <token>`. Roles: `super_admin`, `admin`
- **operationId**: `sessionReport` · mock from phase 5
- **Response 200**: [`SessionReport`](#sessionreport)
- **Errors**: `NOT_FOUND`

#### `GET /programs/{id}/report`

Program report: trainer feedback summary, quiz totals across all quiz sessions, open ended answers.

- **Auth**: Admin: `Authorization: Bearer <token>`. Roles: `super_admin`, `admin`
- **operationId**: `programReport` · mock from phase 5
- **Response 200**: [`ProgramReport`](#programreport)
- **Errors**: `NOT_FOUND`

#### `GET /trainers/{id}/report`

Trainer scores across programs over time (no participant names).

- **Auth**: Admin: `Authorization: Bearer <token>`. Roles: `super_admin`, `admin`
- **operationId**: `trainerReport` · mock from phase 5
- **Response 200**: [`TrainerReport`](#trainerreport)
- **Errors**: `NOT_FOUND`

#### `GET /companies/{id}/report`

Summary for the client company. ?include_names=true adds participant names.

- **Auth**: Admin: `Authorization: Bearer <token>`. Roles: `super_admin`, `admin`
- **operationId**: `companyReport` · mock from phase 5
- **Query**: `include_names` (Company report only. Default false.)
- **Response 200**: [`CompanyReport`](#companyreport)
- **Errors**: `NOT_FOUND`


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
    "id": "8a961e5d-0d37-4b04-ae52-4d35e6af4e57",
    "full_name": "Vikram More",
    "first_name": "Vikram"
  },
  "program": {
    "id": "b653e04d-bd9e-4a0f-ad20-de9ea94c4da1",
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
  "token": "u9xkQiCADr-GOto181pLVgHZNoxX3dKVvkyjYWtQ2qI",
  "session_id": "dcb45404-9b61-4045-a535-4f36e481ba35",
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
    "id": "dcb45404-9b61-4045-a535-4f36e481ba35",
    "title": "Final Quiz",
    "pace_mode": "presenter",
    "status": "live",
    "opens_at": null,
    "closes_at": null,
    "is_open": true
  },
  "participant": {
    "id": "8a961e5d-0d37-4b04-ae52-4d35e6af4e57",
    "first_name": "Vikram",
    "display_name": "Vikram M."
  },
  "join_source": "whatsapp_link",
  "current_slide": {
    "id": "afb01843-b3d9-4db0-a325-6f01265a580f",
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
        "id": "d919d7a9-0756-4cd0-a8ca-70ecf3f2fb91",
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
        "id": "67ca84a3-cbe4-48e3-ac78-ba3fad80421c",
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
        "id": "60d1642f-30a4-4165-a5ed-51f406a660c7",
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
        "id": "a22badb1-f2c1-4c85-ad7a-0c99fe1319a4",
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
    "slide_id": "afb01843-b3d9-4db0-a325-6f01265a580f",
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
      "0ce713af-2e7c-47f4-af43-4e2a92c6255d": 5,
      "4ce093f8-27b7-4db4-a402-83fa46d4d7d1": 4,
      "717e0265-95f6-4560-a666-00219d7bb707": 4,
      "53224e28-7f42-4cc8-ab92-7e6c17112cfd": 5,
      "3fb22533-d555-49a0-a644-4425b0b20ebf": 3,
      "27b75f86-5e53-4e3d-a738-2b52212ef32d": 4,
      "00d302c3-eff8-4033-a307-a6f82725bfd5": 4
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
        "0ce713af-2e7c-47f4-af43-4e2a92c6255d": 5,
        "4ce093f8-27b7-4db4-a402-83fa46d4d7d1": 4,
        "717e0265-95f6-4560-a666-00219d7bb707": 4,
        "53224e28-7f42-4cc8-ab92-7e6c17112cfd": 5,
        "3fb22533-d555-49a0-a644-4425b0b20ebf": 3,
        "27b75f86-5e53-4e3d-a738-2b52212ef32d": 4,
        "00d302c3-eff8-4033-a307-a6f82725bfd5": 4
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
  "session_id": "dcb45404-9b61-4045-a535-4f36e481ba35",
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
  "slide_id": "792db747-a48f-44e7-a1e8-a30fbbcf0392",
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

| Field | Type | Req | Notes |
|---|---|---|---|
| `id` | string (uuid) | yes | UUID |
| `name` | string | yes |  |
| `email` | string (email) | yes |  |
| `role` | [AdminRole](#adminrole) | yes |  |
| `is_active` | boolean | yes |  |
| `created_at` | string (date-time) | yes | ISO 8601 timestamp, UTC (e.g. 2026-12-12T09:30:00.000Z) |

### AdminUserInput

| Field | Type | Req | Notes |
|---|---|---|---|
| `name` | string | yes |  |
| `email` | string (email) | yes |  |
| `role` | [AdminRole](#adminrole) | yes |  |
| `is_active` | boolean |  |  |
| `password` | string |  | Only when creating or resetting |

### AdminUserList

| Field | Type | Req | Notes |
|---|---|---|---|
| `items` | [AdminUser](#adminuser)[] | yes |  |

### Answer

Shape depends on the slide type, see Answer_<type> schemas

Type: object \| object \| object \| object \| object \| object \| object \| object \| object

### Answer_grid_2x2

| Field | Type | Req | Notes |
|---|---|---|---|
| `positions` | map of object | yes |  |

### Answer_guess_number

| Field | Type | Req | Notes |
|---|---|---|---|
| `value` | number | yes |  |

### Answer_hundred_points

| Field | Type | Req | Notes |
|---|---|---|---|
| `points` | map of integer | yes |  |

### Answer_multiple_choice

| Field | Type | Req | Notes |
|---|---|---|---|
| `option_ids` | string (uuid)[] | yes |  |

### Answer_open_ended

| Field | Type | Req | Notes |
|---|---|---|---|
| `text` | string | yes |  |

### Answer_quick_form

| Field | Type | Req | Notes |
|---|---|---|---|
| `fields` | map of string \| number \| boolean | yes |  |

### Answer_quiz_select

| Field | Type | Req | Notes |
|---|---|---|---|
| `option_ids` | string (uuid)[] | yes |  |

### Answer_quiz_type_answer

| Field | Type | Req | Notes |
|---|---|---|---|
| `text` | string | yes |  |

### Answer_ranking

| Field | Type | Req | Notes |
|---|---|---|---|
| `order` | string (uuid)[] | yes |  |

### Answer_scales

| Field | Type | Req | Notes |
|---|---|---|---|
| `ratings` | map of integer | yes |  |

### Answer_word_cloud

| Field | Type | Req | Notes |
|---|---|---|---|
| `words` | string[] | yes |  |

### ApiError

Error format used by every endpoint.

| Field | Type | Req | Notes |
|---|---|---|---|
| `error` | object | yes |  |

### ChoiceResults

| Field | Type | Req | Notes |
|---|---|---|---|
| `slide_id` | string (uuid) | yes | UUID |
| `total_responses` | integer | yes |  |
| `type` | `multiple_choice` \| `quiz_select` | yes |  |
| `options` | object[] | yes |  |

### Company

| Field | Type | Req | Notes |
|---|---|---|---|
| `id` | string (uuid) | yes | UUID |
| `name` | string | yes |  |
| `industry` | string \| null | yes |  |
| `city` | string \| null | yes |  |
| `contact_name` | string \| null | yes |  |
| `contact_email` | string (email) \| null | yes |  |
| `contact_phone` | string \| null | yes |  |
| `logo_url` | string \| null | yes |  |
| `created_at` | string (date-time) | yes | ISO 8601 timestamp, UTC (e.g. 2026-12-12T09:30:00.000Z) |
| `program_count` | integer | yes | Computed: programs for this company |

### CompanyInput

| Field | Type | Req | Notes |
|---|---|---|---|
| `name` | string | yes |  |
| `industry` | string \| null |  |  |
| `city` | string \| null |  |  |
| `contact_name` | string \| null |  |  |
| `contact_email` | string (email) \| null |  |  |
| `contact_phone` | string \| null |  |  |
| `logo_url` | string \| null |  |  |

### CompanyList

| Field | Type | Req | Notes |
|---|---|---|---|
| `items` | [Company](#company)[] | yes |  |
| `total` | integer | yes |  |
| `page` | integer | yes |  |
| `page_size` | integer | yes |  |

### CompanyReport

| Field | Type | Req | Notes |
|---|---|---|---|
| `generated_at` | string (date-time) | yes | ISO 8601 timestamp, UTC (e.g. 2026-12-12T09:30:00.000Z) |
| `company` | object | yes |  |
| `include_names` | boolean | yes |  |
| `programs` | object[] | yes |  |

### CompanyReportQuery

| Field | Type | Req | Notes |
|---|---|---|---|
| `include_names` | `true` \| `false` |  | Company report only. Default false. |

### CompleteRequest

| Field | Type | Req | Notes |
|---|---|---|---|

### ControlAction

Type: `goto_slide` \| `show_results` \| `hide_results` \| `lock` \| `unlock` \| `start_quiz` \| `end_quiz` \| `reset_slide`

### ControlRequest

| Field | Type | Req | Notes |
|---|---|---|---|
| `action` | [ControlAction](#controlaction) | yes |  |
| `slide_id` | string (uuid) |  | Required for goto_slide. Other actions default to the current slide. |

### DashboardStats

| Field | Type | Req | Notes |
|---|---|---|---|
| `programs_this_month` | integer | yes |  |
| `average_trainer_rating` | number \| null | yes |  |
| `response_rate` | number \| null | yes | 0 to 1, across sessions closed in the last 90 days |
| `live_sessions` | object[] | yes |  |
| `upcoming_sessions` | object[] | yes |  |
| `recent_programs` | [Program](#program)[] | yes |  |

### Deck

| Field | Type | Req | Notes |
|---|---|---|---|
| `id` | string (uuid) | yes | UUID |
| `title` | string | yes |  |
| `description` | string \| null | yes |  |
| `is_template` | boolean | yes |  |
| `template_category` | `feedback` \| `quiz` \| `other` \| null | yes |  |
| `default_pace_mode` | `presenter` \| `audience` \| null | yes |  |
| `source_deck_id` | string (uuid) \| null | yes |  |
| `theme` | [DeckTheme](#decktheme) | yes |  |
| `slide_count` | integer | yes |  |
| `session_count` | integer | yes |  |
| `created_by` | string (uuid) \| null | yes |  |
| `created_at` | string (date-time) | yes | ISO 8601 timestamp, UTC (e.g. 2026-12-12T09:30:00.000Z) |
| `updated_at` | string (date-time) | yes | ISO 8601 timestamp, UTC (e.g. 2026-12-12T09:30:00.000Z) |

### DeckDuplicateRequest

| Field | Type | Req | Notes |
|---|---|---|---|
| `title` | string |  |  |
| `is_template` | boolean |  |  |

### DeckInput

| Field | Type | Req | Notes |
|---|---|---|---|
| `title` | string | yes |  |
| `description` | string \| null |  |  |
| `is_template` | boolean |  |  |
| `template_category` | `feedback` \| `quiz` \| `other` \| null |  |  |
| `default_pace_mode` | `presenter` \| `audience` \| null |  |  |
| `theme` | [DeckTheme](#decktheme) |  |  |

### DeckList

| Field | Type | Req | Notes |
|---|---|---|---|
| `items` | [Deck](#deck)[] | yes |  |

### DeckTheme

| Field | Type | Req | Notes |
|---|---|---|---|
| `name` | [ThemeName](#themename) | yes |  |
| `show_client_logo` | boolean | yes |  |

### DeckUpdateRequest

| Field | Type | Req | Notes |
|---|---|---|---|
| `title` | string |  |  |
| `description` | string \| null |  |  |
| `is_template` | boolean |  |  |
| `template_category` | `feedback` \| `quiz` \| `other` \| null |  |  |
| `default_pace_mode` | `presenter` \| `audience` \| null |  |  |
| `theme` | [DeckTheme](#decktheme) |  |  |

### DeckWithSlides

| Field | Type | Req | Notes |
|---|---|---|---|
| `id` | string (uuid) | yes | UUID |
| `title` | string | yes |  |
| `description` | string \| null | yes |  |
| `is_template` | boolean | yes |  |
| `template_category` | `feedback` \| `quiz` \| `other` \| null | yes |  |
| `default_pace_mode` | `presenter` \| `audience` \| null | yes |  |
| `source_deck_id` | string (uuid) \| null | yes |  |
| `theme` | [DeckTheme](#decktheme) | yes |  |
| `slide_count` | integer | yes |  |
| `session_count` | integer | yes |  |
| `created_by` | string (uuid) \| null | yes |  |
| `created_at` | string (date-time) | yes | ISO 8601 timestamp, UTC (e.g. 2026-12-12T09:30:00.000Z) |
| `updated_at` | string (date-time) | yes | ISO 8601 timestamp, UTC (e.g. 2026-12-12T09:30:00.000Z) |
| `slides` | [Slide](#slide)[] | yes |  |

### DeliveryMode

Type: `in_person` \| `online`

### ErrorCode

Type: `VALIDATION_ERROR` \| `UNAUTHORIZED` \| `FORBIDDEN` \| `NOT_FOUND` \| `CONFLICT` \| `RATE_LIMITED` \| `INTERNAL_ERROR` \| `NOT_IMPLEMENTED` \| `INVALID_CREDENTIALS` \| `ACCOUNT_DISABLED` \| `PORTAL_KEY_INVALID` \| `TOKEN_MISSING` \| `TOKEN_INVALID` \| `TOKEN_EXPIRED` \| `TOKEN_REVOKED` \| `NOT_IN_PROGRAM` \| `JOIN_CODE_INVALID` \| `MOBILE_INVALID` \| `MOBILE_NOT_REGISTERED` \| `SESSION_NOT_LIVE` \| `SESSION_NOT_OPEN_YET` \| `SESSION_CLOSED` \| `SESSION_ALREADY_LIVE` \| `SLIDE_NOT_FOUND` \| `SLIDE_NOT_ACTIVE` \| `SLIDE_NOT_INTERACTIVE` \| `VOTING_LOCKED` \| `ANSWER_LOCKED` \| `INVALID_ANSWER` \| `QUIZ_NOT_STARTED` \| `QUIZ_TIME_UP` \| `QNA_LIMIT_REACHED` \| `TEMPLATE_READ_ONLY` \| `DECK_HAS_SESSIONS` \| `UPLOAD_TOO_LARGE` \| `UNSUPPORTED_MEDIA_TYPE`

### FormFieldMeta

| Field | Type | Req | Notes |
|---|---|---|---|
| `field_type` | [FormFieldType](#formfieldtype) | yes |  |
| `required` | boolean | yes |  |
| `choices` | string[] | yes | dropdown only |
| `placeholder` | string | yes |  |

### FormFieldType

Type: `text` \| `number` \| `email` \| `dropdown` \| `checkbox`

### GridResults

| Field | Type | Req | Notes |
|---|---|---|---|
| `slide_id` | string (uuid) | yes | UUID |
| `total_responses` | integer | yes |  |
| `type` | `"grid_2x2"` | yes |  |
| `min` | number | yes |  |
| `max` | number | yes |  |
| `items` | object[] | yes |  |

### GuessNumberResults

| Field | Type | Req | Notes |
|---|---|---|---|
| `slide_id` | string (uuid) | yes | UUID |
| `total_responses` | integer | yes |  |
| `type` | `"guess_number"` | yes |  |
| `min` | number | yes |  |
| `max` | number | yes |  |
| `values` | object[] | yes |  |
| `average` | number \| null | yes |  |
| `median` | number \| null | yes |  |
| `correct_value` | number \| null | yes | Only once results are visible |

### HundredPointsResults

| Field | Type | Req | Notes |
|---|---|---|---|
| `slide_id` | string (uuid) | yes | UUID |
| `total_responses` | integer | yes |  |
| `type` | `"hundred_points"` | yes |  |
| `options` | object[] | yes |  |

### JoinRequest

| Field | Type | Req | Notes |
|---|---|---|---|
| `join_code` | string | yes |  |
| `mobile` | string | yes |  |
| `name` | string | yes |  |

### JoinResponse

| Field | Type | Req | Notes |
|---|---|---|---|
| `token` | string | yes | Store and send as X-Participant-Token |
| `session_id` | string (uuid) | yes | UUID |
| `first_name` | string | yes |  |
| `is_walkin` | boolean | yes |  |

### JoinSource

Type: `whatsapp_link` \| `join_code`

### Leaderboard

| Field | Type | Req | Notes |
|---|---|---|---|
| `session_id` | string (uuid) | yes | UUID |
| `entries` | [LeaderboardEntry](#leaderboardentry)[] | yes |  |
| `total_players` | integer | yes |  |
| `quiz_slides_counted` | integer | yes | Quiz slides whose timer has ended (or been started) so far |

### LeaderboardEntry

| Field | Type | Req | Notes |
|---|---|---|---|
| `rank` | integer | yes | Competition ranking: equal points share a rank (1, 2, 2, 4) |
| `participant_id` | string (uuid) \| null | yes | Admin endpoints only; null on projector/participant views |
| `display_name` | string | yes | First name + last name initial, e.g. 'Rahul S.' |
| `points` | integer | yes |  |
| `correct_count` | integer | yes |  |

### LeaderboardQuery

| Field | Type | Req | Notes |
|---|---|---|---|
| `limit` | integer |  |  |

### LeaderboardResults

| Field | Type | Req | Notes |
|---|---|---|---|
| `slide_id` | string (uuid) | yes | UUID |
| `total_responses` | integer | yes |  |
| `type` | `"leaderboard"` | yes |  |
| `leaderboard` | [Leaderboard](#leaderboard) | yes |  |

### LinkStatus

Derived (not stored): revoked > expired > opened (first_opened_at set) > sent (link_sent_at set) > not_sent

Type: `not_sent` \| `sent` \| `opened` \| `expired` \| `revoked`

### LinkWalkinRequest

| Field | Type | Req | Notes |
|---|---|---|---|
| `registered_participant_id` | string (uuid) | yes | participants.id of the registered person (enrolled in the same program) this walk-in really is |

### LinkWalkinResponse

| Field | Type | Req | Notes |
|---|---|---|---|
| `moved_responses` | integer | yes | Answers moved to the registered person |
| `dropped_duplicate_responses` | integer | yes | Walk-in answers NOT moved because the registered person had already answered the same slide (their own answer is kept). Kept in audit_log.details. |
| `moved_qna_questions` | integer | yes |  |
| `moved_upvotes` | integer | yes |  |
| `merged_sessions` | integer | yes | Session participations merged into the registered person's |
| `participant` | [ProgramParticipant](#programparticipant) | yes | The registered person's enrolment after the link |

### ListCompaniesQuery

| Field | Type | Req | Notes |
|---|---|---|---|
| `q` | string |  |  |
| `page` | integer |  |  |
| `page_size` | integer |  |  |

### ListDecksQuery

| Field | Type | Req | Notes |
|---|---|---|---|
| `template` | `true` \| `false` |  |  |

### ListProgramParticipantsQuery

| Field | Type | Req | Notes |
|---|---|---|---|
| `q` | string |  |  |

### ListProgramsQuery

| Field | Type | Req | Notes |
|---|---|---|---|
| `company_id` | string (uuid) |  | UUID |
| `trainer_id` | string (uuid) |  | UUID |
| `status` | [ProgramStatus](#programstatus) |  |  |
| `from` | string (date) |  | Programs ending on or after this date |
| `to` | string (date) |  | Programs starting on or before this date |
| `q` | string |  | Search in title |
| `page` | integer |  |  |
| `page_size` | integer |  |  |

### ListTrainersQuery

| Field | Type | Req | Notes |
|---|---|---|---|
| `q` | string |  |  |
| `page` | integer |  |  |
| `page_size` | integer |  |  |

### LiveState

| Field | Type | Req | Notes |
|---|---|---|---|
| `server_now` | string (date-time) | yes | Server clock. Clients compute offset = server_now - local receive time. |
| `version` | integer | yes | Increases on every change in the session. Same version = nothing changed. |
| `session` | [Session](#session) | yes |  |
| `current_slide` | [Slide](#slide) \| null | yes |  |
| `current_slide_index` | integer \| null | yes |  |
| `next_slide` | [Slide](#slide) \| null | yes |  |
| `slide_state` | [SlideState](#slidestate) \| null | yes |  |
| `expected_count` | integer | yes | Participants enrolled in the program (registered + walk-ins) |
| `joined_count` | integer | yes | Participants who opened this session |
| `online_count` | integer | yes | Participants seen in the last 30 seconds |
| `response_count` | integer | yes | Responses on the current slide |
| `results` | [SlideResults](#slideresults) \| null | yes | Combined results of the current slide. Null for content slides. Always sent to the presenter, even when hidden on the projector. |

### LoginRequest

| Field | Type | Req | Notes |
|---|---|---|---|
| `email` | string (email) | yes |  |
| `password` | string | yes |  |

### LoginResponse

| Field | Type | Req | Notes |
|---|---|---|---|
| `token` | string | yes | Bearer token for the Authorization header |
| `expires_at` | string (date-time) | yes | ISO 8601 timestamp, UTC (e.g. 2026-12-12T09:30:00.000Z) |
| `user` | [AdminUser](#adminuser) | yes |  |

### MarkLinksSentRequest

| Field | Type | Req | Notes |
|---|---|---|---|
| `program_participant_ids` | string (uuid)[] | yes |  |
| `sent_at` | string (date-time) |  | ISO 8601 timestamp, UTC (e.g. 2026-12-12T09:30:00.000Z) |

### MeResponse

| Field | Type | Req | Notes |
|---|---|---|---|
| `participant` | object | yes |  |
| `program` | object | yes |  |
| `token_source` | [JoinSource](#joinsource) | yes | How this token was issued: the personal WhatsApp link or the join code route |
| `sessions` | object[] | yes |  |

### MediaAsset

| Field | Type | Req | Notes |
|---|---|---|---|
| `id` | string (uuid) | yes | UUID |
| `url` | string | yes |  |
| `file_name` | string | yes |  |
| `mime_type` | string | yes |  |
| `size_bytes` | integer | yes |  |
| `created_at` | string (date-time) | yes | ISO 8601 timestamp, UTC (e.g. 2026-12-12T09:30:00.000Z) |

### MediaUploadRequest

| Field | Type | Req | Notes |
|---|---|---|---|
| `file` | string (binary) | yes |  |

### ModerationStatus

Only used for open ended answers when moderation is on.

Type: `pending` \| `approved` \| `rejected`

### MyResponse

| Field | Type | Req | Notes |
|---|---|---|---|
| `slide_id` | string (uuid) | yes | UUID |
| `answer` | [Answer](#answer) | yes |  |
| `submitted_at` | string (date-time) | yes | ISO 8601 timestamp, UTC (e.g. 2026-12-12T09:30:00.000Z) |
| `updated_at` | string (date-time) | yes | ISO 8601 timestamp, UTC (e.g. 2026-12-12T09:30:00.000Z) |
| `moderation_status` | [ModerationStatus](#moderationstatus) \| null | yes |  |

### MyScore

| Field | Type | Req | Notes |
|---|---|---|---|
| `session_id` | string (uuid) | yes | UUID |
| `points` | integer | yes |  |
| `rank` | integer \| null | yes |  |
| `total_players` | integer | yes |  |
| `correct_count` | integer | yes |  |
| `question_count` | integer | yes |  |

### Ok

| Field | Type | Req | Notes |
|---|---|---|---|
| `ok` | `true` | yes |  |

### OpenEndedResults

| Field | Type | Req | Notes |
|---|---|---|---|
| `slide_id` | string (uuid) | yes | UUID |
| `total_responses` | integer | yes |  |
| `type` | `"open_ended"` | yes |  |
| `entries` | object[] | yes |  |

### OptionKind

option = answer choice / ranking item / grid item / bullet; statement = scales row; form_field = quick form field; accepted_answer = quiz type answer

Type: `option` \| `statement` \| `form_field` \| `accepted_answer`

### PaceMode

presenter = phones follow the presenter's current slide (live, quizzes). audience = self-paced (feedback).

Type: `presenter` \| `audience`

### Participant

| Field | Type | Req | Notes |
|---|---|---|---|
| `id` | string (uuid) | yes | UUID |
| `external_registration_id` | string \| null | yes | Person-level id from the registration portal, if the portal has one. Null for walk-ins. |
| `full_name` | string | yes |  |
| `mobile` | string | yes | Clean 10-digit Indian mobile number (no +91, no leading 0, no spaces) |
| `email` | string (email) \| null | yes |  |
| `company_id` | string (uuid) \| null | yes |  |
| `employee_code` | string \| null | yes |  |
| `department` | string \| null | yes |  |
| `designation` | string \| null | yes |  |
| `source` | [ParticipantSource](#participantsource) | yes |  |
| `created_at` | string (date-time) | yes | ISO 8601 timestamp, UTC (e.g. 2026-12-12T09:30:00.000Z) |

### ParticipantLink

| Field | Type | Req | Notes |
|---|---|---|---|
| `program_participant_id` | string (uuid) | yes | UUID |
| `registration_id` | string \| null | yes |  |
| `full_name` | string | yes |  |
| `mobile` | string | yes | Clean 10-digit Indian mobile number (no +91, no leading 0, no spaces) |
| `link_url` | string | yes |  |
| `token_expires_at` | string (date-time) \| null | yes |  |
| `link_status` | [LinkStatus](#linkstatus) | yes |  |

### ParticipantLinkList

| Field | Type | Req | Notes |
|---|---|---|---|
| `program_id` | string (uuid) | yes | UUID |
| `items` | [ParticipantLink](#participantlink)[] | yes |  |

### ParticipantSlide

| Field | Type | Req | Notes |
|---|---|---|---|
| `id` | string (uuid) | yes | UUID |
| `position` | integer | yes |  |
| `type` | [SlideType](#slidetype) | yes |  |
| `title` | string | yes |  |
| `description` | string \| null | yes |  |
| `image_url` | string \| null | yes |  |
| `layout` | [SlideLayout](#slidelayout) | yes |  |
| `settings` | map of any | yes | Phone-safe settings only (correct_value of guess_number is removed) |
| `time_limit_sec` | integer \| null | yes |  |
| `options` | [ParticipantSlideOption](#participantslideoption)[] | yes | accepted_answer options are never included |

### ParticipantSlideOption

| Field | Type | Req | Notes |
|---|---|---|---|
| `id` | string (uuid) | yes | UUID |
| `position` | integer | yes |  |
| `label` | string | yes |  |
| `image_url` | string \| null | yes |  |
| `kind` | [OptionKind](#optionkind) | yes |  |
| `meta` | map of any | yes | Only phone-safe meta (colour, shape, form field config). Never contains correctness. |

### ParticipantSource

Type: `registration` \| `walk_in`

### ParticipantState

| Field | Type | Req | Notes |
|---|---|---|---|
| `server_now` | string (date-time) | yes | ISO 8601 timestamp, UTC (e.g. 2026-12-12T09:30:00.000Z) |
| `version` | integer | yes |  |
| `session` | object | yes |  |
| `participant` | object | yes |  |
| `join_source` | [JoinSource](#joinsource) | yes |  |
| `current_slide` | [ParticipantSlide](#participantslide) \| null | yes | presenter pace only |
| `slide_state` | [SlideState](#slidestate) \| null | yes | presenter pace only |
| `slides` | [ParticipantSlide](#participantslide)[] \| null | yes | audience pace only: every slide except join_instructions, in order |
| `last_slide_id` | string (uuid) \| null | yes | audience pace: where to resume |
| `completed_at` | string (date-time) \| null | yes |  |
| `my_responses` | [MyResponse](#myresponse)[] | yes |  |
| `results` | [SlideResults](#slideresults) \| null | yes | Combined results for current_slide, when the slide allows results on phones and they are visible |
| `quiz_outcome` | [QuizOutcome](#quizoutcome) \| null | yes |  |
| `my_score` | object \| null | yes | Sessions with quiz slides only |

### ParticipantSyncItem

| Field | Type | Req | Notes |
|---|---|---|---|
| `registration_id` | string | yes | The portal's registration_id. Stored in program_participants.external_registration_id. |
| `person_id` | string \| null |  | Optional person-level id, if the portal has one. Stored in participants.external_registration_id. |
| `full_name` | string | yes |  |
| `mobile` | string | yes | Any format; cleaned by the backend (see BACKEND-RULES.md) |
| `email` | string (email) \| null |  |  |
| `employee_code` | string \| null |  |  |
| `department` | string \| null |  |  |
| `designation` | string \| null |  |  |

### ParticipantSyncRequest

| Field | Type | Req | Notes |
|---|---|---|---|
| `participants` | [ParticipantSyncItem](#participantsyncitem)[] | yes |  |
| `remove_missing` | boolean |  | Revoke links of enrolled participants that are not in this list |

### ParticipantSyncResponse

| Field | Type | Req | Notes |
|---|---|---|---|
| `created` | integer | yes |  |
| `updated` | integer | yes |  |
| `unchanged` | integer | yes |  |
| `removed` | integer | yes |  |
| `errors` | object[] | yes |  |

### Program

| Field | Type | Req | Notes |
|---|---|---|---|
| `id` | string (uuid) | yes | UUID |
| `external_program_id` | string \| null | yes |  |
| `title` | string | yes |  |
| `company_id` | string (uuid) | yes | UUID |
| `company` | object | yes |  |
| `start_date` | string (date) | yes | Calendar date YYYY-MM-DD (Asia/Kolkata) |
| `end_date` | string (date) | yes | Calendar date YYYY-MM-DD (Asia/Kolkata) |
| `venue` | string \| null | yes |  |
| `delivery_mode` | [DeliveryMode](#deliverymode) | yes |  |
| `status` | [ProgramStatus](#programstatus) | yes |  |
| `show_client_logo` | boolean | yes | Show the client company logo next to the MCCIA logo on slides and reports |
| `trainers` | [ProgramTrainer](#programtrainer)[] | yes |  |
| `participant_count` | integer | yes |  |
| `session_count` | integer | yes |  |
| `created_by` | string (uuid) \| null | yes |  |
| `created_at` | string (date-time) | yes | ISO 8601 timestamp, UTC (e.g. 2026-12-12T09:30:00.000Z) |

### ProgramInput

| Field | Type | Req | Notes |
|---|---|---|---|
| `external_program_id` | string \| null |  |  |
| `title` | string | yes |  |
| `company_id` | string (uuid) | yes | UUID |
| `start_date` | string (date) | yes | Calendar date YYYY-MM-DD (Asia/Kolkata) |
| `end_date` | string (date) | yes | Calendar date YYYY-MM-DD (Asia/Kolkata) |
| `venue` | string \| null |  |  |
| `delivery_mode` | [DeliveryMode](#deliverymode) |  |  |
| `status` | [ProgramStatus](#programstatus) |  |  |
| `show_client_logo` | boolean |  |  |
| `trainers` | object[] |  |  |

### ProgramList

| Field | Type | Req | Notes |
|---|---|---|---|
| `items` | [Program](#program)[] | yes |  |
| `total` | integer | yes |  |
| `page` | integer | yes |  |
| `page_size` | integer | yes |  |

### ProgramParticipant

| Field | Type | Req | Notes |
|---|---|---|---|
| `id` | string (uuid) | yes | program_participants.id (the enrolment) |
| `program_id` | string (uuid) | yes | UUID |
| `participant` | [Participant](#participant) | yes |  |
| `external_registration_id` | string \| null | yes | Registration-level id from the portal (one per person per program) |
| `enrolment_source` | [ParticipantSource](#participantsource) | yes |  |
| `link_url` | string | yes | Personalised link: {APP_BASE_URL}/p/{access_token} |
| `link_status` | [LinkStatus](#linkstatus) | yes |  |
| `token_expires_at` | string (date-time) \| null | yes |  |
| `token_revoked_at` | string (date-time) \| null | yes |  |
| `link_sent_at` | string (date-time) \| null | yes |  |
| `first_opened_at` | string (date-time) \| null | yes |  |
| `wrong_person_reported_at` | string (date-time) \| null | yes |  |
| `join_code_used_at` | string (date-time) \| null | yes | Last time this person got in through a join code instead of their link |
| `needs_review` | boolean | yes | Walk-in flagged for an admin to check (see review_reason) |
| `review_reason` | [ReviewReason](#reviewreason) \| null | yes |  |
| `linked_into_participant_id` | string (uuid) \| null | yes | Set when an admin linked this walk-in to a registered participant: that person's participants.id. Answers were moved there and this enrolment's links stopped working. |
| `linked_at` | string (date-time) \| null | yes |  |
| `created_at` | string (date-time) | yes | ISO 8601 timestamp, UTC (e.g. 2026-12-12T09:30:00.000Z) |

### ProgramParticipantList

| Field | Type | Req | Notes |
|---|---|---|---|
| `items` | [ProgramParticipant](#programparticipant)[] | yes |  |
| `total` | integer | yes |  |

### ProgramReport

| Field | Type | Req | Notes |
|---|---|---|---|
| `generated_at` | string (date-time) | yes | ISO 8601 timestamp, UTC (e.g. 2026-12-12T09:30:00.000Z) |
| `program` | [Program](#program) | yes |  |
| `feedback` | object | yes |  |
| `quiz` | object | yes |  |
| `open_ended` | object[] | yes |  |

### ProgramStatus

Type: `draft` \| `scheduled` \| `ongoing` \| `completed` \| `cancelled`

### ProgramTrainer

| Field | Type | Req | Notes |
|---|---|---|---|
| `trainer_id` | string (uuid) | yes | UUID |
| `name` | string | yes |  |
| `role` | [TrainerRole](#trainerrole) | yes |  |

### ProgramUpdateRequest

| Field | Type | Req | Notes |
|---|---|---|---|
| `external_program_id` | string \| null |  |  |
| `title` | string |  |  |
| `company_id` | string (uuid) |  | UUID |
| `start_date` | string (date) |  |  |
| `end_date` | string (date) |  |  |
| `venue` | string \| null |  |  |
| `delivery_mode` | `in_person` \| `online` |  |  |
| `status` | [ProgramStatus](#programstatus) |  |  |
| `show_client_logo` | boolean |  |  |
| `trainers` | object[] |  |  |

### ProgressRequest

| Field | Type | Req | Notes |
|---|---|---|---|
| `last_slide_id` | string (uuid) | yes | UUID |

### QnaCreateRequest

| Field | Type | Req | Notes |
|---|---|---|---|
| `slide_id` | string (uuid) | yes | UUID |
| `text` | string | yes |  |

### QnaModerationRequest

| Field | Type | Req | Notes |
|---|---|---|---|
| `status` | [QnaStatus](#qnastatus) | yes |  |

### QnaQuestion

| Field | Type | Req | Notes |
|---|---|---|---|
| `id` | string (uuid) | yes | UUID |
| `session_id` | string (uuid) | yes | UUID |
| `slide_id` | string (uuid) | yes | UUID |
| `text` | string | yes |  |
| `status` | [QnaStatus](#qnastatus) | yes |  |
| `upvote_count` | integer | yes |  |
| `created_at` | string (date-time) | yes | ISO 8601 timestamp, UTC (e.g. 2026-12-12T09:30:00.000Z) |

### QnaResults

| Field | Type | Req | Notes |
|---|---|---|---|
| `slide_id` | string (uuid) | yes | UUID |
| `total_responses` | integer | yes |  |
| `type` | `"qna"` | yes |  |
| `questions` | object[] | yes |  |

### QnaStatus

Type: `pending` \| `visible` \| `answered` \| `hidden`

### QuickFormResults

| Field | Type | Req | Notes |
|---|---|---|---|
| `slide_id` | string (uuid) | yes | UUID |
| `total_responses` | integer | yes |  |
| `type` | `"quick_form"` | yes |  |
| `fields` | object[] | yes | Counts only. Form values are personal and only appear in admin reports. |

### QuizOptionMeta

| Field | Type | Req | Notes |
|---|---|---|---|
| `color` | `red` \| `blue` \| `amber` \| `green` \| `purple` \| `teal` | yes |  |
| `shape` | `triangle` \| `diamond` \| `circle` \| `square` \| `star` \| `hexagon` | yes |  |

### QuizOutcome

Only sent after the quiz timer has ended.

| Field | Type | Req | Notes |
|---|---|---|---|
| `slide_id` | string (uuid) | yes | UUID |
| `answered` | boolean | yes |  |
| `is_correct` | boolean | yes |  |
| `points_awarded` | integer | yes |  |
| `correct_option_ids` | string (uuid)[] | yes | quiz_select |
| `accepted_answers` | string[] | yes | quiz_type_answer |
| `total_points` | integer | yes |  |
| `rank` | integer \| null | yes |  |
| `total_players` | integer | yes |  |

### RankingResults

| Field | Type | Req | Notes |
|---|---|---|---|
| `slide_id` | string (uuid) | yes | UUID |
| `total_responses` | integer | yes |  |
| `type` | `"ranking"` | yes |  |
| `options` | object[] | yes |  |

### RegenerateTokenResponse

| Field | Type | Req | Notes |
|---|---|---|---|
| `link` | [ParticipantLink](#participantlink) | yes |  |

### ReportAnswer

| Field | Type | Req | Notes |
|---|---|---|---|
| `slide_id` | string (uuid) | yes | UUID |
| `answer` | [Answer](#answer) | yes |  |
| `display` | string | yes | Human readable answer as it appears in the table and the Excel export |
| `is_correct` | boolean \| null | yes |  |
| `points_awarded` | integer \| null | yes |  |
| `response_time_ms` | integer \| null | yes |  |
| `submitted_at` | string (date-time) | yes | ISO 8601 timestamp, UTC (e.g. 2026-12-12T09:30:00.000Z) |
| `updated_at` | string (date-time) | yes | ISO 8601 timestamp, UTC (e.g. 2026-12-12T09:30:00.000Z) |

### ReportParticipant

| Field | Type | Req | Notes |
|---|---|---|---|
| `id` | string (uuid) | yes | UUID |
| `full_name` | string | yes |  |
| `mobile` | string | yes | Clean 10-digit Indian mobile number (no +91, no leading 0, no spaces) |
| `email` | string (email) \| null | yes |  |
| `employee_code` | string \| null | yes |  |
| `department` | string \| null | yes |  |
| `designation` | string \| null | yes |  |
| `source` | [ParticipantSource](#participantsource) | yes |  |
| `company_name` | string \| null | yes |  |
| `registration_id` | string \| null | yes |  |

### ReportWrongPersonRequest

| Field | Type | Req | Notes |
|---|---|---|---|
| `note` | string |  |  |

### Responders

| Field | Type | Req | Notes |
|---|---|---|---|
| `slide_id` | string (uuid) | yes | UUID |
| `responded` | object[] | yes |  |
| `not_responded` | object[] | yes |  |

### ResponseModerationRequest

| Field | Type | Req | Notes |
|---|---|---|---|
| `moderation_status` | [ModerationStatus](#moderationstatus) | yes |  |

### ResponseReceipt

Quiz correctness is NOT included here; it arrives in ParticipantState.quiz_outcome after the timer ends.

| Field | Type | Req | Notes |
|---|---|---|---|
| `response` | [MyResponse](#myresponse) | yes |  |
| `accepted` | `true` | yes |  |
| `replayed` | boolean | yes | true when this client_submission_id was already stored (retry) |

### ResponseSubmitRequest

| Field | Type | Req | Notes |
|---|---|---|---|
| `slide_id` | string (uuid) | yes | UUID |
| `answer` | [Answer](#answer) | yes |  |
| `client_submission_id` | string | yes | Random id made by the phone. Retries of the same submission reuse it, so a retry never counts twice. |

### ReviewReason

Why an enrolment needs an admin's review. shared_mobile_unclear = joined with a mobile number that matches more than one registered participant, and the typed name did not settle it.

Type: `shared_mobile_unclear`

### ScalesResults

| Field | Type | Req | Notes |
|---|---|---|---|
| `slide_id` | string (uuid) | yes | UUID |
| `total_responses` | integer | yes |  |
| `type` | `"scales"` | yes |  |
| `min` | integer | yes |  |
| `max` | integer | yes |  |
| `statements` | object[] | yes |  |

### Session

| Field | Type | Req | Notes |
|---|---|---|---|
| `id` | string (uuid) | yes | UUID |
| `program_id` | string (uuid) | yes | UUID |
| `deck_id` | string (uuid) | yes | The session's own copy of the deck |
| `source_template_id` | string (uuid) \| null | yes |  |
| `title` | string | yes |  |
| `join_code` | string | yes |  |
| `pace_mode` | [PaceMode](#pacemode) | yes |  |
| `status` | [SessionStatus](#sessionstatus) | yes |  |
| `current_slide_id` | string (uuid) \| null | yes |  |
| `results_hidden` | boolean | yes | Session-wide default: results hidden until the presenter reveals |
| `allow_walkins` | boolean | yes |  |
| `show_join_strip` | boolean | yes |  |
| `opens_at` | string (date-time) \| null | yes |  |
| `closes_at` | string (date-time) \| null | yes |  |
| `started_at` | string (date-time) \| null | yes |  |
| `ended_at` | string (date-time) \| null | yes |  |
| `created_by` | string (uuid) \| null | yes |  |
| `created_at` | string (date-time) | yes | ISO 8601 timestamp, UTC (e.g. 2026-12-12T09:30:00.000Z) |
| `slide_count` | integer | yes |  |
| `participant_count` | integer | yes | People who joined at least once |
| `completed_count` | integer | yes | Self-paced: people who pressed Submit feedback |

### SessionCreateRequest

| Field | Type | Req | Notes |
|---|---|---|---|
| `title` | string | yes |  |
| `template_deck_id` | string (uuid) | yes | Template (or any deck) to copy. The session gets its own copy. |
| `pace_mode` | [PaceMode](#pacemode) | yes |  |
| `allow_walkins` | boolean |  |  |
| `results_hidden` | boolean |  |  |
| `opens_at` | string (date-time) \| null |  |  |
| `closes_at` | string (date-time) \| null |  |  |

### SessionList

| Field | Type | Req | Notes |
|---|---|---|---|
| `items` | [Session](#session)[] | yes |  |

### SessionReport

| Field | Type | Req | Notes |
|---|---|---|---|
| `generated_at` | string (date-time) | yes | ISO 8601 timestamp, UTC (e.g. 2026-12-12T09:30:00.000Z) |
| `session` | [Session](#session) | yes |  |
| `program` | [Program](#program) | yes |  |
| `slides` | object[] | yes |  |
| `rows` | object[] | yes |  |
| `non_responders` | [ReportParticipant](#reportparticipant)[] | yes | Enrolled, but no response on any interactive slide |
| `totals` | object | yes |  |
| `leaderboard` | [Leaderboard](#leaderboard) \| null | yes |  |

### SessionStatus

Type: `draft` \| `live` \| `closed`

### SessionUpdateRequest

| Field | Type | Req | Notes |
|---|---|---|---|
| `title` | string |  |  |
| `pace_mode` | [PaceMode](#pacemode) |  |  |
| `allow_walkins` | boolean |  |  |
| `results_hidden` | boolean |  |  |
| `show_join_strip` | boolean |  |  |
| `opens_at` | string (date-time) \| null |  |  |
| `closes_at` | string (date-time) \| null |  |  |

### Settings_big_number

| Field | Type | Req | Notes |
|---|---|---|---|
| `number` | string | yes |  |
| `label` | string | yes |  |

### Settings_bullets

| Field | Type | Req | Notes |
|---|---|---|---|
| `items` | string[] | yes |  |

### Settings_grid_2x2

| Field | Type | Req | Notes |
|---|---|---|---|
| `required` | boolean | yes | Self-paced: participant must answer before Next |
| `show_results_on_phones` | boolean | yes | After answering, the phone shows combined results |
| `hide_results_until_reveal` | boolean | yes | Projector hides results until the presenter presses H |
| `allow_change_answer` | boolean | yes | Participant may change the answer until the slide is locked or the session closes. Always false for quiz slides. |
| `min` | integer | yes |  |
| `max` | integer | yes |  |
| `x_label` | string | yes |  |
| `y_label` | string | yes |  |
| `x_min_label` | string | yes |  |
| `x_max_label` | string | yes |  |
| `y_min_label` | string | yes |  |
| `y_max_label` | string | yes |  |

### Settings_guess_number

| Field | Type | Req | Notes |
|---|---|---|---|
| `required` | boolean | yes | Self-paced: participant must answer before Next |
| `show_results_on_phones` | boolean | yes | After answering, the phone shows combined results |
| `hide_results_until_reveal` | boolean | yes | Projector hides results until the presenter presses H |
| `allow_change_answer` | boolean | yes | Participant may change the answer until the slide is locked or the session closes. Always false for quiz slides. |
| `min` | number | yes |  |
| `max` | number | yes |  |
| `step` | number | yes |  |
| `correct_value` | number \| null | yes |  |

### Settings_heading

| Field | Type | Req | Notes |
|---|---|---|---|

### Settings_hundred_points

| Field | Type | Req | Notes |
|---|---|---|---|
| `required` | boolean | yes | Self-paced: participant must answer before Next |
| `show_results_on_phones` | boolean | yes | After answering, the phone shows combined results |
| `hide_results_until_reveal` | boolean | yes | Projector hides results until the presenter presses H |
| `allow_change_answer` | boolean | yes | Participant may change the answer until the slide is locked or the session closes. Always false for quiz slides. |
| `total_points` | `100` | yes |  |

### Settings_image

| Field | Type | Req | Notes |
|---|---|---|---|
| `caption` | string | yes |  |

### Settings_join_instructions

| Field | Type | Req | Notes |
|---|---|---|---|

### Settings_leaderboard

| Field | Type | Req | Notes |
|---|---|---|---|
| `top_n` | integer | yes |  |
| `is_final` | boolean | yes |  |

### Settings_multiple_choice

| Field | Type | Req | Notes |
|---|---|---|---|
| `required` | boolean | yes | Self-paced: participant must answer before Next |
| `show_results_on_phones` | boolean | yes | After answering, the phone shows combined results |
| `hide_results_until_reveal` | boolean | yes | Projector hides results until the presenter presses H |
| `allow_change_answer` | boolean | yes | Participant may change the answer until the slide is locked or the session closes. Always false for quiz slides. |
| `multi_select` | boolean | yes |  |
| `max_selections` | integer \| null | yes | multi_select only; null = no limit |
| `chart_type` | `bars` \| `donut` \| `pie` \| `dots` | yes |  |

### Settings_open_ended

| Field | Type | Req | Notes |
|---|---|---|---|
| `required` | boolean | yes | Self-paced: participant must answer before Next |
| `show_results_on_phones` | boolean | yes | After answering, the phone shows combined results |
| `hide_results_until_reveal` | boolean | yes | Projector hides results until the presenter presses H |
| `allow_change_answer` | boolean | yes | Participant may change the answer until the slide is locked or the session closes. Always false for quiz slides. |
| `char_limit` | integer | yes |  |
| `display` | `cards` \| `one_at_a_time` \| `grid` | yes |  |
| `moderation` | boolean | yes |  |
| `show_names_on_projector` | boolean | yes |  |

### Settings_paragraph

| Field | Type | Req | Notes |
|---|---|---|---|

### Settings_qna

| Field | Type | Req | Notes |
|---|---|---|---|
| `required` | boolean | yes | Self-paced: participant must answer before Next |
| `show_results_on_phones` | boolean | yes | After answering, the phone shows combined results |
| `hide_results_until_reveal` | boolean | yes | Projector hides results until the presenter presses H |
| `allow_change_answer` | boolean | yes | Participant may change the answer until the slide is locked or the session closes. Always false for quiz slides. |
| `moderation` | boolean | yes |  |
| `allow_upvotes` | boolean | yes |  |
| `show_names_on_projector` | boolean | yes |  |
| `max_questions_per_participant` | integer | yes |  |
| `char_limit` | integer | yes |  |

### Settings_quick_form

| Field | Type | Req | Notes |
|---|---|---|---|
| `required` | boolean | yes | Self-paced: participant must answer before Next |
| `show_results_on_phones` | boolean | yes | After answering, the phone shows combined results |
| `hide_results_until_reveal` | boolean | yes | Projector hides results until the presenter presses H |
| `allow_change_answer` | boolean | yes | Participant may change the answer until the slide is locked or the session closes. Always false for quiz slides. |

### Settings_quiz_select

| Field | Type | Req | Notes |
|---|---|---|---|
| `required` | boolean | yes | Self-paced: participant must answer before Next |
| `show_results_on_phones` | boolean | yes | After answering, the phone shows combined results |
| `hide_results_until_reveal` | boolean | yes | Projector hides results until the presenter presses H |
| `allow_change_answer` | `false` | yes |  |
| `points_enabled` | boolean | yes |  |
| `speed_bonus` | boolean | yes | On: 500 to 1000 by speed. Off: flat 1000 for a correct answer. |

### Settings_quiz_type_answer

| Field | Type | Req | Notes |
|---|---|---|---|
| `required` | boolean | yes | Self-paced: participant must answer before Next |
| `show_results_on_phones` | boolean | yes | After answering, the phone shows combined results |
| `hide_results_until_reveal` | boolean | yes | Projector hides results until the presenter presses H |
| `allow_change_answer` | `false` | yes |  |
| `points_enabled` | boolean | yes |  |
| `speed_bonus` | boolean | yes | On: 500 to 1000 by speed. Off: flat 1000 for a correct answer. |
| `max_length` | integer | yes |  |

### Settings_quote

| Field | Type | Req | Notes |
|---|---|---|---|
| `author` | string | yes |  |

### Settings_ranking

| Field | Type | Req | Notes |
|---|---|---|---|
| `required` | boolean | yes | Self-paced: participant must answer before Next |
| `show_results_on_phones` | boolean | yes | After answering, the phone shows combined results |
| `hide_results_until_reveal` | boolean | yes | Projector hides results until the presenter presses H |
| `allow_change_answer` | boolean | yes | Participant may change the answer until the slide is locked or the session closes. Always false for quiz slides. |

### Settings_scales

| Field | Type | Req | Notes |
|---|---|---|---|
| `required` | boolean | yes | Self-paced: participant must answer before Next |
| `show_results_on_phones` | boolean | yes | After answering, the phone shows combined results |
| `hide_results_until_reveal` | boolean | yes | Projector hides results until the presenter presses H |
| `allow_change_answer` | boolean | yes | Participant may change the answer until the slide is locked or the session closes. Always false for quiz slides. |
| `min` | integer | yes |  |
| `max` | integer | yes |  |
| `min_label` | string | yes |  |
| `max_label` | string | yes |  |
| `report_role` | `none` \| `trainer_rating` \| `nps` | yes | trainer_rating: counts towards the trainer's overall score. nps: 0 to 10 'would you recommend' question. |

### Settings_video

| Field | Type | Req | Notes |
|---|---|---|---|
| `video_url` | string | yes | YouTube link |

### Settings_word_cloud

| Field | Type | Req | Notes |
|---|---|---|---|
| `required` | boolean | yes | Self-paced: participant must answer before Next |
| `show_results_on_phones` | boolean | yes | After answering, the phone shows combined results |
| `hide_results_until_reveal` | boolean | yes | Projector hides results until the presenter presses H |
| `allow_change_answer` | boolean | yes | Participant may change the answer until the slide is locked or the session closes. Always false for quiz slides. |
| `max_entries` | integer | yes | Entries per participant |
| `max_words_per_entry` | integer | yes |  |
| `profanity_filter` | boolean | yes |  |

### Slide

| Field | Type | Req | Notes |
|---|---|---|---|
| `id` | string (uuid) | yes | UUID |
| `deck_id` | string (uuid) | yes | UUID |
| `position` | integer | yes |  |
| `type` | [SlideType](#slidetype) | yes |  |
| `title` | string | yes |  |
| `description` | string \| null | yes |  |
| `image_url` | string \| null | yes |  |
| `layout` | [SlideLayout](#slidelayout) | yes |  |
| `settings` | map of any | yes | Shape depends on type, see Settings_<type> schemas |
| `speaker_notes` | string \| null | yes |  |
| `time_limit_sec` | integer \| null | yes | Quiz slides only (default 20) |
| `options` | [SlideOption](#slideoption)[] | yes |  |
| `created_at` | string (date-time) | yes | ISO 8601 timestamp, UTC (e.g. 2026-12-12T09:30:00.000Z) |
| `updated_at` | string (date-time) | yes | ISO 8601 timestamp, UTC (e.g. 2026-12-12T09:30:00.000Z) |

### SlideCreateRequest

| Field | Type | Req | Notes |
|---|---|---|---|
| `type` | [SlideType](#slidetype) | yes |  |
| `position` | integer |  | Insert position; default = end |
| `title` | string |  |  |

### SlideLayout

Type: `default` \| `image_left` \| `image_right` \| `image_background`

### SlideOption

| Field | Type | Req | Notes |
|---|---|---|---|
| `id` | string (uuid) | yes | UUID |
| `slide_id` | string (uuid) | yes | UUID |
| `position` | integer | yes |  |
| `label` | string | yes |  |
| `image_url` | string \| null | yes |  |
| `is_correct` | boolean | yes | Quiz select: correct option. Never sent to participants before the quiz ends. |
| `kind` | [OptionKind](#optionkind) | yes |  |
| `meta` | map of any | yes | Per-kind extras. form_field: { field_type, required, choices[] }. quiz_select: { color, shape }. |

### SlideOptionInput

| Field | Type | Req | Notes |
|---|---|---|---|
| `id` | string (uuid) |  | Existing option id. Omit to create a new option. |
| `label` | string | yes |  |
| `image_url` | string \| null |  |  |
| `is_correct` | boolean |  |  |
| `kind` | [OptionKind](#optionkind) |  |  |
| `meta` | map of any |  |  |

### SlideOrderRequest

| Field | Type | Req | Notes |
|---|---|---|---|
| `slide_ids` | string (uuid)[] | yes |  |

### SlideResults

Type: [ChoiceResults](#choiceresults) \| [WordCloudResults](#wordcloudresults) \| [OpenEndedResults](#openendedresults) \| [ScalesResults](#scalesresults) \| [RankingResults](#rankingresults) \| [QnaResults](#qnaresults) \| [HundredPointsResults](#hundredpointsresults) \| [GridResults](#gridresults) \| [GuessNumberResults](#guessnumberresults) \| [QuickFormResults](#quickformresults) \| [TypeAnswerResults](#typeanswerresults) \| [LeaderboardResults](#leaderboardresults)

### SlideState

| Field | Type | Req | Notes |
|---|---|---|---|
| `slide_id` | string (uuid) | yes | UUID |
| `results_visible` | boolean | yes |  |
| `voting_locked` | boolean | yes |  |
| `quiz_started_at` | string (date-time) \| null | yes |  |
| `quiz_ends_at` | string (date-time) \| null | yes |  |
| `quiz_status` | `not_started` \| `running` \| `ended` \| null | yes | Quiz slides only. ended = server_now >= quiz_ends_at |

### SlideType

Type: `multiple_choice` \| `word_cloud` \| `open_ended` \| `scales` \| `ranking` \| `qna` \| `hundred_points` \| `grid_2x2` \| `guess_number` \| `quick_form` \| `quiz_select` \| `quiz_type_answer` \| `leaderboard` \| `heading` \| `paragraph` \| `bullets` \| `image` \| `video` \| `big_number` \| `quote` \| `join_instructions`

### SlideUpdateRequest

| Field | Type | Req | Notes |
|---|---|---|---|
| `type` | [SlideType](#slidetype) |  | Changing type keeps title, image and notes; options are kept when the new type uses the same kind |
| `title` | string |  |  |
| `description` | string \| null |  |  |
| `image_url` | string \| null |  |  |
| `layout` | [SlideLayout](#slidelayout) |  |  |
| `settings` | map of any |  | Merged into existing settings |
| `speaker_notes` | string \| null |  |  |
| `time_limit_sec` | integer \| null |  |  |
| `options` | [SlideOptionInput](#slideoptioninput)[] |  | Full replacement list, in order |

### StatementSummary

| Field | Type | Req | Notes |
|---|---|---|---|
| `label` | string | yes |  |
| `average` | number \| null | yes |  |
| `count` | integer | yes |  |
| `min` | integer | yes |  |
| `max` | integer | yes |  |

### ThemeName

Type: `light` \| `navy`

### Trainer

| Field | Type | Req | Notes |
|---|---|---|---|
| `id` | string (uuid) | yes | UUID |
| `name` | string | yes |  |
| `email` | string (email) \| null | yes |  |
| `phone` | string \| null | yes |  |
| `organisation` | string \| null | yes |  |
| `expertise` | string[] | yes |  |
| `created_at` | string (date-time) | yes | ISO 8601 timestamp, UTC (e.g. 2026-12-12T09:30:00.000Z) |
| `program_count` | integer | yes |  |
| `average_rating` | number \| null | yes | Computed: average of all 'Rate the session' scales answers across the trainer's programs (1 to 5). Null if no feedback yet. |

### TrainerInput

| Field | Type | Req | Notes |
|---|---|---|---|
| `name` | string | yes |  |
| `email` | string (email) \| null |  |  |
| `phone` | string \| null |  |  |
| `organisation` | string \| null |  |  |
| `expertise` | string[] |  |  |

### TrainerList

| Field | Type | Req | Notes |
|---|---|---|---|
| `items` | [Trainer](#trainer)[] | yes |  |
| `total` | integer | yes |  |
| `page` | integer | yes |  |
| `page_size` | integer | yes |  |

### TrainerReport

Combined scores only. Never contains participant names.

| Field | Type | Req | Notes |
|---|---|---|---|
| `generated_at` | string (date-time) | yes | ISO 8601 timestamp, UTC (e.g. 2026-12-12T09:30:00.000Z) |
| `trainer` | object | yes |  |
| `overall_average` | number \| null | yes |  |
| `programs` | object[] | yes |  |

### TrainerRole

Type: `lead` \| `co_trainer`

### TypeAnswerResults

| Field | Type | Req | Notes |
|---|---|---|---|
| `slide_id` | string (uuid) | yes | UUID |
| `total_responses` | integer | yes |  |
| `type` | `"quiz_type_answer"` | yes |  |
| `correct_count` | integer | yes |  |
| `incorrect_count` | integer | yes |  |
| `accepted_answers` | string[] \| null | yes | Only after the quiz has ended |
| `top_answers` | object[] \| null | yes | Only after the quiz has ended |

### UpdateAdminUserRequest

| Field | Type | Req | Notes |
|---|---|---|---|
| `name` | string |  |  |
| `email` | string (email) |  |  |
| `role` | [AdminRole](#adminrole) |  |  |
| `is_active` | boolean |  |  |
| `password` | string |  | Only when creating or resetting |

### UpdateCompanyRequest

| Field | Type | Req | Notes |
|---|---|---|---|
| `name` | string |  |  |
| `industry` | string \| null |  |  |
| `city` | string \| null |  |  |
| `contact_name` | string \| null |  |  |
| `contact_email` | string (email) \| null |  |  |
| `contact_phone` | string \| null |  |  |
| `logo_url` | string \| null |  |  |

### UpdateTrainerRequest

| Field | Type | Req | Notes |
|---|---|---|---|
| `name` | string |  |  |
| `email` | string (email) \| null |  |  |
| `phone` | string \| null |  |  |
| `organisation` | string \| null |  |  |
| `expertise` | string[] |  |  |

### UpvoteResponse

| Field | Type | Req | Notes |
|---|---|---|---|
| `question_id` | string (uuid) | yes | UUID |
| `upvote_count` | integer | yes |  |
| `upvoted_by_me` | boolean | yes |  |

### WordCloudResults

| Field | Type | Req | Notes |
|---|---|---|---|
| `slide_id` | string (uuid) | yes | UUID |
| `total_responses` | integer | yes |  |
| `type` | `"word_cloud"` | yes |  |
| `words` | object[] | yes | Grouped ignoring case and extra spaces, sorted by count desc. Display text = most common spelling. |

