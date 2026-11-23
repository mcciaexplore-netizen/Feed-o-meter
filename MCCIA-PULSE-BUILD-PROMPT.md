# Build Prompt: MCCIA Pulse (live feedback, polls and quiz app for CBP sessions)

> Save this file in an empty project folder and tell Claude Code: "Read MCCIA-PULSE-BUILD-PROMPT.md and follow it." (Or paste the whole thing into Claude Code.)

## Quick settings (edit before you start if needed)
- App name: **MCCIA Pulse**
- Database for the schema we hand over: **MySQL 8** (InnoDB, utf8mb4)
- ID field our registration portal uses for each registered participant: **registration_id**
- Hosting: **Vercel** (frontend), code on GitHub
- My machine: **Windows, PowerShell in the VS Code terminal**. Every command you run or give me must work in PowerShell.

---

## 1. What we are building and why

MCCIA runs paid Capacity Building Programs (CBP): training sessions for employees of different client companies, delivered by external trainers we hire. At the end of each session we show feedback slides and then run a quiz, the way Mentimeter works.

The problem: with the tool we used, we could not tell which feedback or quiz answer came from which participant.

We want our own app that works like Mentimeter (same kinds of slides, same presenter and audience flow) with one key difference: **every response is tied to a registered participant.**

How identity works:
- Participants already register on our registration portal.
- At the end of the session, the portal sends each participant a **personalised WhatsApp link**. The link opens our app (or goes straight to the quiz) and already knows who they are. No login, no OTP.
- All data is stored in our backend.

Split of work:
- **You (Claude Code) build the complete frontend application**, plus a mock backend so the full app runs and can be tested before the real APIs exist.
- **Our backend developer builds the real APIs and database.** You must give her the database schema, API contract and realtime spec described in section 9. The frontend must switch to her APIs by changing only environment variables.

Branding rule: match Mentimeter's features and ease of use, but use our own name, logo and visual design. Do not copy Mentimeter's name, logo, illustrations or exact screens.

## 2. Users and roles

| Role | Device | What they do |
|---|---|---|
| Admin (MCCIA CBP team) | Laptop | Manage companies, trainers, programs; build decks; run sessions; view and export reports |
| Presenter | Laptop + projector | Present the deck, move slides, reveal results, run quiz timers. Usually an admin, can be the trainer |
| Participant | Phone (opened from WhatsApp) | Answer feedback and quiz. No login |
| Trainer (phase 5, optional) | Laptop or phone | Read-only summary of their own feedback, no participant names |

Admin roles: `super_admin`, `admin`, `presenter`. Admin login uses the backend auth API. Keep all login code in one module so it can later switch to the MCCIA App Hub single sign-on (same Zoho email).

## 3. Tech stack
- Next.js (App Router) + TypeScript (strict) + Tailwind CSS
- TanStack Query for API calls and caching
- Zod to validate every API response
- Framer Motion for slide transitions and animated results
- dnd-kit for drag and drop (reordering slides, ranking answers)
- d3-cloud (or similar) for word clouds, qrcode.react for QR codes
- SheetJS or ExcelJS for Excel export in the browser; a print-friendly page for PDF reports
- ESLint + Prettier, Vitest for unit tests, Playwright for one end-to-end test of the main flow

Do not add a separate backend framework. The only server code you write is the mock API (section 8).

## 4. Core concepts (use these names everywhere)

- **Company**: client company whose employees attend.
- **Trainer**: external trainer.
- **Program**: one CBP training for a company, e.g. "Effective Communication for ABC Pvt Ltd, 12 to 13 Dec". Has a company, one or more trainers, dates, venue and participants.
- **Participant**: a registered person from the registration portal.
- **Deck**: a set of slides. Templates are decks with `is_template = true`.
- **Session**: one run of a deck inside a program, e.g. "Day 1 Feedback" or "Final Quiz". Each session has a 6-digit join code, a pace mode and a status.
  - When a session is created from a template, the deck is **copied** for that session. Editing a template later never changes past results.
  - Pace mode: `presenter` (live, phones follow the presenter's current slide, used for quizzes) or `audience` (self-paced, participants move through slides on their own, used for feedback sent after the session).
  - Status: `draft` → `live` → `closed`. Admin can reopen a closed session.
- **Access token**: one random, unguessable token per participant per program, created by the backend. It goes in the WhatsApp link. It must not contain the name or mobile number.

## 5. Participant links and identity (most important part)

Link formats:
- `/p/{token}`: participant home. "Hi Rahul, Effective Communication, ABC Pvt Ltd". Lists open sessions for this program. If only one is open, go straight into it.
- `/p/{token}/s/{sessionId}`: opens one session directly (e.g. the quiz link).
- `/join`: backup entry with the 6-digit code (like menti.com) for anyone whose link failed. Asks mobile number and name. Backend matches the mobile number to a registered participant of that program. If there is no match and the session allows walk-ins, the person is saved as a walk-in and flagged in reports. Admin turns walk-ins on or off per session.

Rules:
- The frontend reads the token from the URL, keeps it in localStorage, and sends it to the API in an `X-Participant-Token` header (never in query strings).
- Refreshing or reopening the link later keeps the same identity and shows saved answers.
- One response per participant per slide. Feedback answers can be changed until the slide is locked or the session closes (setting per slide). Quiz answers cannot be changed.
- "Not you?" link on the participant home: logs a wrong-link report for admin, then offers the join code route.
- Invalid, expired or revoked token: friendly page with the join code option.
- Session not live yet: waiting page that refreshes on its own. Session closed: "This session has ended. Thank you." plus their quiz score if there is one.

Privacy on screen:
- The projector shows only combined results. Names never appear on the projector, except the quiz leaderboard (first name + last name initial).
- Open-ended and Q&A answers show without names on the projector by default (setting to show names).
- Admin reports show full identity. The trainer view shows combined results only.

## 6. Slide types (match Mentimeter)

Every slide type needs: an editor panel, a presenter display, a phone view, a results display, report columns, and an answer shape in the API contract.

### Feedback and poll slides
1. **Multiple choice**: single or multiple select, 2 to 10 options, optional images. Results as bars, donut, pie or dots (presenter can switch).
2. **Word cloud**: 1 to 3 words per entry, up to N entries per participant (setting). Groups the same word regardless of case. Profanity filter toggle.
3. **Open ended**: free text, character limit setting (default 250). Display as card wall, one at a time, or flowing grid. Optional moderation (admin approves before it shows).
4. **Scales**: several statements rated on a scale (default 1 to 5, custom range, custom end labels like "Poor" and "Excellent"). Results: average per statement with spread of answers. This is our main trainer feedback slide.
5. **Ranking**: drag options into order. Results ranked by average position.
6. **Q&A**: participants submit questions and upvote others. Presenter sorts by votes or newest, marks answered, hides. Optional moderation.
7. **100 points**: split 100 points across options.
8. **2x2 grid**: place each item on two axes (e.g. effort vs impact).
9. **Guess the number**: number within a range, shows spread of guesses and the correct number (optional).
10. **Quick form**: short fields (text, number, email, dropdown, checkbox), e.g. "Name as it should appear on your certificate".

### Quiz slides
11. **Quiz: select answer**: 2 to 6 options, one or more correct, time limit 5 to 120 seconds (default 20), each option has a colour and a shape. When time ends: correct answer and % per option shown.
12. **Quiz: type answer**: list of accepted answers, matched ignoring case and extra spaces.
13. **Leaderboard**: top 10 with animation. Can appear after each question or only at the end. Each phone shows the participant's own points and rank.

Scoring is calculated by the backend, never trusted from the phone. Correct answer within time:
`points = round(500 + 500 * (1 - response_time / time_limit))`. Wrong or late = 0.
Settings per quiz slide: points on/off, speed bonus on/off (flat 1000 when off). The mock API must use the same formula.

### Content slides
14. Heading, paragraph, bullets, image, video (YouTube link), big number, quote.
15. **Join instructions** slide (added as the first slide automatically): big join code, QR code, short URL.

### Settings on every interactive slide
Required or optional (self-paced), show results on phones after voting, hide results until presenter reveals, lock voting, allow changing answer, image with layout (left, right, background), speaker notes.

### Seed templates
- **Standard CBP Trainer Feedback** (self-paced):
  - Scales "Rate the session" (1 to 5): Content relevance to my work, Trainer's subject knowledge, Clarity of delivery, Interaction and engagement, Time management, Venue and arrangements, Overall satisfaction
  - Open ended "What did you find most useful?"
  - Open ended "What could be improved?"
  - Scales "How likely are you to recommend this program to a colleague?" (0 to 10)
  - Multiple choice (multi-select) "Which topics would you like in future programs?"
  - Word cloud "Describe today's session in one word"
- **Quiz template** (presenter-paced): join slide, 5 sample select-answer questions, 1 type-answer question, leaderboard after every 2 questions, final leaderboard.

## 7. Screens

### Admin
- Login.
- Dashboard: live and upcoming sessions, recent programs, quick stats (programs this month, average trainer rating, response rate).
- Companies list and form. Trainers list and form (shows average rating across programs).
- Programs list (filter by company, trainer, date, status). Program detail with tabs: Overview, Participants (from backend, with link status, "Copy link" per person, regenerate link), Sessions, Report.
- Deck editor like Mentimeter. Left: slide thumbnails (drag to reorder, duplicate, delete). Centre: live 16:9 preview. Right: slide type picker, content fields, settings. Autosave with a "Saving... / Saved" indicator.
- Templates library.
- Session setup before going live: pace mode, walk-ins on/off, open and close time (self-paced), "Copy all personalised links".

### Present mode (projector)
- Fullscreen 16:9, readable from the back of a training hall: big text, high contrast.
- Top strip: join URL + code (can hide), live participant count.
- Keyboard: arrows or space = next/previous, H = hide/show results, L = lock voting, Q = full-screen QR, T = start quiz timer, F = fullscreen.
- Response counter per slide: "24 of 30 responded".
- Results animate as answers arrive.
- **Presenter view** in a second window (laptop screen): current and next slide, speaker notes, response count, timer controls, and a **"not responded yet" list with names** (laptop only, never on the projector). Both windows stay in sync.

### Participant (phone)
- Mobile-first. Must run smoothly inside WhatsApp's in-app browser on low-end Android phones. Keep participant pages light: do not load editor or admin chart code there.
- Large tap targets, one question per screen, clear Submit button.
- Presenter-paced: phone shows the presenter's current slide. Content slides show "Look at the screen". Quiz shows a countdown and coloured answer buttons, then correct or wrong, points and rank.
- Audience-paced: progress bar ("3 of 9"), Back and Next, required-answer check, final "Submit feedback", thank-you screen. Each answer is saved as soon as it is given, so leaving and coming back resumes where they stopped.
- If the network drops: keep the answer, show "Not sent yet, retrying" and retry automatically.
- All text in one strings file so Hindi and Marathi can be added later.

### Reports (this fixes our main problem)
- **Session report**: chart per slide plus a full table: participant name, mobile, company, department, designation, employee code, each answer, submitted time. Search, filter, sort. Non-responders list.
- **Program report**: trainer feedback summary (average per statement, overall score, response rate), quiz results (score, rank, accuracy per question), open-ended answers grouped by question.
- **Trainer report**: scores across all their programs over time.
- **Company report**: summary for the client company, with a toggle to include or hide participant names.
- Export: Excel (summary sheet, one sheet per slide, raw responses sheet), CSV, and a print-to-PDF summary with the MCCIA logo and client company logo.

## 8. API layer and mock backend

- All API calls live in `src/lib/api/` as typed functions. No direct `fetch` calls inside components.
- Base URL from `NEXT_PUBLIC_API_BASE_URL`. Mock mode with `NEXT_PUBLIC_USE_MOCK=true`.
- Build the mock backend as Next.js route handlers under `/api/mock/...` that follow **exactly the same contract** as section 9 (same paths, JSON, error codes, scoring). In-memory store with seed data: 2 companies, 3 trainers, 2 programs, 30 participants per program, both templates, and one closed session with realistic responses so reports have data. A seeded admin login is shown on the login page in mock mode only.
- Mock mode is for local testing only (not for Vercel).
- I must be able to run it locally, open the presenter on my laptop and open participant links on my phone on the same Wi-Fi. In mock mode, add a "Dev tools" page that shows the LAN URL and sample participant links.
- Realtime goes through one module, `src/lib/realtime/`, with two drivers:
  - `poll`: calls the live-state endpoint every 1.5 to 2 seconds (default, used in mock mode).
  - `ws`: WebSocket client following the events in section 9.
  - Chosen with `NEXT_PUBLIC_REALTIME=poll|ws`.
- Quiz countdowns use server time: every live-state response includes `server_now`, and quiz slides include `started_at` and `ends_at`. Phones correct for any clock difference.
- `.env.example` documenting every variable.

## 9. Documents to hand over to the backend developer

Create these in `/docs`. They must match what the frontend and mock API actually do. Update them whenever the code changes.

1. `docs/DATABASE-SCHEMA.md` + `db/schema.sql` (MySQL 8): every table, column, type, primary key, foreign key, unique constraint, index and enum, with a one-line purpose for each table and column. Include an ER diagram in Mermaid.
2. `docs/API-CONTRACT.md` + `docs/openapi.yaml` (OpenAPI 3.1): every endpoint with method, path, who can call it, request body, response body, example JSON and error codes.
3. `docs/REALTIME-EVENTS.md`: WebSocket connection, channels, events and payloads, plus the polling endpoint used as fallback.
4. `docs/REGISTRATION-PORTAL-INTEGRATION.md`: how tokens are created, link formats, how the portal gets the links to send, a sample WhatsApp message, token expiry and revoking.
5. `docs/BACKEND-RULES.md`: rules the backend must enforce: token checks, session status checks, one response per participant per slide, quiz answers rejected after `ends_at` (1 second grace), scoring formula, rate limits, who can see names, deck copy on session create.

### Starting schema (refine it, keep the intent)

Reference data
- `admin_users`: id, name, email (unique), role, is_active, created_at
- `companies`: id, name, industry, city, contact_name, contact_email, contact_phone, logo_url, created_at
- `trainers`: id, name, email, phone, organisation, expertise, created_at
- `programs`: id, external_program_id (from registration portal, nullable, unique), title, company_id, start_date, end_date, venue, delivery_mode (in_person / online), status, created_by, created_at
- `program_trainers`: program_id, trainer_id, role (lead / co_trainer); primary key on both
- `participants`: id, external_registration_id (unique, null for walk-ins), full_name, mobile, email, company_id, employee_code, department, designation, source (registration / walk_in), created_at
- `program_participants`: id, program_id, participant_id, access_token (unique), token_expires_at, token_revoked_at, link_sent_at, wrong_person_reported_at, created_at; unique(program_id, participant_id)

Decks and slides
- `decks`: id, title, description, is_template, template_category, source_deck_id (template it was copied from), theme (JSON), created_by, created_at, updated_at
- `slides`: id, deck_id, position, type (enum of all slide types), title, description, image_url, layout, settings (JSON, documented per type), speaker_notes, time_limit_sec, created_at, updated_at
- `slide_options`: id, slide_id, position, label, image_url, is_correct, kind (option / statement / form_field / accepted_answer), meta (JSON)
- `media_assets`: id, url, file_name, mime_type, size_bytes, uploaded_by, created_at

Sessions and responses
- `sessions`: id, program_id, deck_id (the session's own copy), title, join_code (6 digits, unique among sessions that are not closed), pace_mode, status, current_slide_id, results_hidden, allow_walkins, opens_at, closes_at, started_at, ended_at, created_by, created_at
- `session_slide_state`: session_id, slide_id, results_visible, voting_locked, quiz_started_at, quiz_ends_at; primary key on both
- `session_participations`: id, session_id, participant_id, joined_at, last_seen_at, last_slide_id, completed_at, join_source (whatsapp_link / join_code), user_agent; unique(session_id, participant_id)
- `responses`: id, session_id, slide_id, participant_id, answer (JSON, shape per slide type), is_correct, points_awarded, response_time_ms, submitted_at, updated_at; unique(session_id, slide_id, participant_id)
- `response_items`: id, response_id, slide_option_id (nullable), value_number, value_text. One row per chosen option, rated statement, word or form field, so reports work with simple SQL.
- `qna_questions`: id, session_id, slide_id, participant_id, text, status (pending / visible / answered / hidden), upvote_count, created_at
- `qna_upvotes`: question_id, participant_id, created_at; primary key on both
- `audit_log`: id, actor_type, actor_id, action, entity_type, entity_id, details (JSON), created_at. Records resets, deletes, link regenerations, session open and close.

Answer JSON shapes (document all of them in the schema doc)
- Multiple choice / quiz select: `{ "option_ids": ["..."] }`
- Word cloud: `{ "words": ["..."] }`
- Open ended / quiz type answer: `{ "text": "..." }`
- Scales: `{ "ratings": { "<statement_option_id>": 4 } }`
- Ranking: `{ "order": ["<option_id>", "..."] }`
- 100 points: `{ "points": { "<option_id>": 40 } }`
- 2x2 grid: `{ "positions": { "<option_id>": { "x": 7, "y": 3 } } }`
- Guess the number: `{ "value": 42 }`
- Quick form: `{ "fields": { "<field_option_id>": "value" } }`

Indexes at minimum: responses(session_id, slide_id), responses(participant_id), program_participants(access_token), sessions(join_code) for sessions not closed, response_items(response_id), response_items(slide_option_id).

### Starting API list (refine it)

Admin (Bearer token)
- `POST /auth/login`, `GET /auth/me`, `POST /auth/logout`
- CRUD: `/companies`, `/trainers`, `/programs`
- `GET /programs/{id}/participants`
- `POST /programs/{id}/participants/sync` (registration portal pushes or updates participants)
- `GET /programs/{id}/links` (all personalised links; the portal uses this to send WhatsApp messages)
- `POST /programs/{id}/participants/{participantId}/regenerate-token`
- Decks: `GET /decks?template=true`, `POST /decks`, `GET/PATCH/DELETE /decks/{id}`, `POST /decks/{id}/duplicate`
- Slides: `POST /decks/{id}/slides`, `PATCH /slides/{id}`, `DELETE /slides/{id}`, `PUT /decks/{id}/slides/order`
- `POST /media` (image upload, returns URL)
- Sessions: `POST /programs/{id}/sessions` (from a template, copies the deck), `GET/PATCH /sessions/{id}`, `POST /sessions/{id}/start`, `POST /sessions/{id}/end`, `POST /sessions/{id}/reopen`
- Live control: `POST /sessions/{id}/control` with `{ "action": "...", "slide_id": "..." }`. Actions: goto_slide, show_results, hide_results, lock, unlock, start_quiz, reset_slide
- `GET /sessions/{id}/live` (current slide, counts, combined results, server_now) for the presenter
- `GET /sessions/{id}/slides/{slideId}/results`, `GET /sessions/{id}/slides/{slideId}/responders`, `GET /sessions/{id}/leaderboard`
- `PATCH /qna/{id}` (moderation)
- Reports: `GET /sessions/{id}/report`, `GET /programs/{id}/report`, `GET /trainers/{id}/report`, `GET /companies/{id}/report`

Participant (`X-Participant-Token` header)
- `GET /me` (participant, program, open sessions)
- `POST /join` with `{ "join_code": "...", "mobile": "...", "name": "..." }`, returns a token
- `GET /sessions/{id}/participant-state` (current slide or full slide list, own saved answers, server_now)
- `POST /sessions/{id}/responses` with `{ "slide_id": "...", "answer": { } }`
- `GET /sessions/{id}/my-score`
- `POST /sessions/{id}/qna`, `POST /qna/{id}/upvote`
- `POST /me/report-wrong-person`

Error format for every endpoint: `{ "error": { "code": "SESSION_CLOSED", "message": "This session has ended." } }`. List every code in the contract.

Realtime events (WebSocket): `session.updated`, `slide.changed`, `results.updated` (at most once per second), `quiz.started` (with ends_at), `quiz.ended`, `leaderboard.updated`, `qna.updated`, `participants.count`.

## 10. Design
- Brand colours: navy `#0B1F3A`, green `#2E8B57`, amber `#E8A33D`. Fonts: Bricolage Grotesque (headings), Outfit (body).
- Slide themes: Light and Navy (dark). Per-program option to show the client company logo next to the MCCIA logo.
- Result animations smooth but quick. Quiz answer buttons use colour and shape so colour-blind participants can play.
- Clean, calm admin screens. Proper empty states, loading skeletons, error messages in plain language, confirm dialogs for destructive actions (reset results, delete slide, close session).
- Accessibility: keyboard use in admin and presenter screens, visible focus, good contrast, labels on all inputs.

## 11. Build in phases

Work phase by phase. At the end of each phase: run typecheck, lint and build, test the flow in the browser yourself, fix what breaks, then give me a short summary and exact steps to try it. Wait for my OK before the next phase.

1. **Foundation + handover docs first**: project setup, design system, API client, Zod types, mock API skeleton with seed data, and the first full version of the schema, API contract and realtime docs (section 9). Stop here so I can send the docs to our developer early.
2. **Admin basics + deck editor**: login, companies, trainers, programs, participants, templates, editor with all slide types (edit + preview).
3. **Live sessions**: present mode, presenter view, phone view, token links, join code, realtime (poll driver), feedback slide results.
4. **Quiz + self-paced**: quiz timer, scoring, leaderboards, type answer, audience-paced mode with resume, offline retry.
5. **Reports**: session, program, trainer and company reports, non-responders, Excel/CSV/PDF export, optional trainer view.
6. **Polish and handover**: WebSocket driver, speed check of participant pages on a throttled mobile profile, edge cases, Playwright end-to-end test, final docs update, README with PowerShell setup steps and Vercel deploy steps.

## 12. Acceptance test (must pass by the end)
1. Admin creates program "Effective Communication, ABC Pvt Ltd" with 30 participants.
2. Creates "Day 1 Feedback" (self-paced, from the feedback template) and "Final Quiz" (presenter-paced, 5 questions).
3. Presenter opens Final Quiz on the laptop. Three participant links are opened on a phone and two incognito windows.
4. Phones follow the slides, the timer counts down in sync, late answers are rejected, points match the formula, leaderboard is correct.
5. Feedback link: participant answers 3 slides, closes the browser, reopens the link and resumes on slide 4 with earlier answers kept.
6. Projector never shows names except on the leaderboard.
7. Session report shows each answer against the right participant name, company and mobile. Excel export matches the screen.
8. Non-responders list is correct. An invalid token shows the friendly page. Join code with a registered mobile number maps to the right participant.

## 13. Do not
- Do not build the real backend. Only the mock API.
- Do not add participant login or OTP.
- Do not treat a score calculated on the phone as final.
- Do not hardcode API URLs or keys.
- Do not show participant names on the projector (except the leaderboard).
- Do not copy Mentimeter's name, logo or exact screens.

Start by reading this whole file, then reply with your folder structure, any questions or gaps you see, and your plan for Phase 1. Wait for my go-ahead before writing code.
