# What changed since the first zip (23 Nov 2026)

For the backend developer. The first zip had the Phase 1 to 3 documents. Everything below was added or changed after it. Each item says what changed, why, and what you need to do. The generated files ([API-CONTRACT.md](API-CONTRACT.md), [openapi.yaml](openapi.yaml)) already contain all of it.

> **MySQL.** The first schema was tested on MySQL 8.4. The changes in section 1 have **not** been run on a MySQL server yet. Please run `db/schema.sql` and then `db/schema-checks.sql` and tell us about any "expect ERROR" line that does not fail or any "expect OK" line that does.

## 1. Database

| Change                                                                                                                                                                                    | Why                                                                                                                                       | What to do                                         |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------- |
| `participants.external_registration_id` is now **`participants.external_participant_id`** (unique, nullable, **to be confirmed**)                                                         | You told us `registration_id` is per registration and can cover several people, so the column that recognises a person needs its own name | Use the new name. NULLs never clash                |
| `program_participants.external_registration_id` stays, but is now a **group label**: the `UNIQUE (program_id, external_registration_id)` key is **removed** and replaced by a plain index | One registration can include several participants, so it cannot be unique                                                                 | Drop the unique key if you built the first version |
| New table **`event_feedback_forms`**                                                                                                                                                      | The numbered feedback form of an MCCIA event (emailed links, see DEVTEAM-INTEGRATION.md)                                                  | Create it. One row per event id and per program    |
| New table **`trainer_view_tokens`**                                                                                                                                                       | The trainer's read-only link                                                                                                              | Create it. Only the sha256 of the token is stored  |

The Development Team's table `events_event_feedback_participants` is **theirs** and not part of this schema.

## 2. API

| Change                                                                                                                                                                                                                          | What to do                                                                                                                                                   |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Sync body**: `person_id` is renamed **`external_participant_id`**, and `registration_id` is now **optional**                                                                                                                  | Update the endpoint. See the new matching rules below                                                                                                        |
| **Sync matching changed** (BACKEND-RULES §9): `external_participant_id`, else the same name and same mobile already in this program, else a new person. A mobile number on its own, and a `registration_id`, never match anyone | Implement as written. Tests: `src/mock/sync.test.ts`                                                                                                         |
| New: `GET` and `PUT /programs/{id}/event-feedback`, `GET /event-feedback/{eventId}/form` (public)                                                                                                                               | The numbered feedback form. See DEVTEAM-INTEGRATION.md and BACKEND-RULES §13                                                                                 |
| New: `POST /trainers/{id}/view-link` and `GET /trainer-view/report`, with a new auth kind: header **`X-Trainer-Token`**                                                                                                         | The trainer's read-only link. BACKEND-RULES §14. Add the header to your CORS allow-list                                                                      |
| `ParticipantSlide.settings` for a `quiz_select` slide now carries **`multiple_correct`** (true when more than one option is right)                                                                                              | A phone-safe hint so the phone can offer "choose all the correct answers". It never says which options are right. Add it when you build the phone-safe slide |
| The Phase 4 endpoints are now implemented and tested in the mock: `saveProgress`, `completeSession`, `myScore`, `leaderboard`, `participantState.quiz_outcome`, and `start_quiz` / `end_quiz`                                   | Use `src/mock/handlers/live.ts` and `src/mock/quiz.test.ts` as the reference                                                                                 |
| The Phase 5 report endpoints are implemented in the mock                                                                                                                                                                        | Reference: `src/mock/handlers/reports.ts`, `src/mock/reports.test.ts`. Rules in BACKEND-RULES §15                                                            |
| Admin users (`/admin-users`) already existed in the contract. The admin screen for them is now built                                                                                                                            | Nothing new to build                                                                                                                                         |

> **Standard feedback template (4 Dec 2026).** `db/seed-templates.sql` now holds a **5-question** feedback form, one question per phone screen: overall rating (1 to 5), trainer rating (1 to 5), recommend (0 to 10), topics for future programs (several can be ticked), what could be improved (text). Each rating is its own question with one statement, so the emailed form sends 5 numbered answers (it used to send up to 12). The phone moves to the next question by itself after a one-tap answer (a single choice or a single rating); typed answers and multi-select still use Next, and the last screen has Submit. This is front-end behaviour only: no API or database rule changed.

> **New product name (8 Dec 2026).** The app was called "MCCIA Pulse" (briefly "MCCIA Samvad", "MCCIA Awaaz", "MCCIA Buzz" and "MCCIA Manthan") and is now **MCCIA Feed-O-Meter**. This is a display name only: table names, API paths and token formats are unchanged, so nothing in your build changes. The documents in this zip use the new name.

> **A real built-in backend (8 Dec 2026).** The built-in backend can now run as a real installation (`MCCIA_MODE=production`, started by `START-APP.bat`; see [RUNNING.md](RUNNING.md)). It serves the same contract at `/api/v1`, keeps its data in a SQLite file (one table per kind of record, written in one transaction per change, daily backups), starts empty (the two templates and one admin), stores passwords as scrypt hashes, limits sign-in attempts, and switches off the test endpoints (`/_dev/...`), the stand-in for the Development Team's APIs and the `/dev` pages. The registration portal key comes from `PORTAL_API_KEY`. **This is optional for you:** if you build the real backend, keep doing so and point the app at it with `NEXT_PUBLIC_API_BASE_URL`; nothing in the contract changed. The code (`src/mock/`) is a working reference for the rules, and `scripts/smoke-production.ts` checks a whole run, including a restart.

## 3. Rules

- **Join rate limits now count failed attempts only** (BACKEND-RULES §3 and §10). The first version limited all attempts to 10 per minute per IP and 5 per code + number per 15 minutes. That would lock out a training hall that shares one Wi-Fi address, and a company that shares one office number among many people. Now: 5 failed per code + number per 15 minutes, 30 failed per IP per 15 minutes, 300 successful joins per IP per 10 minutes.
- **A quiz timer running out is a change without a write.** The server must compute `quiz_status` from the database clock on every request. See REALTIME-EVENTS.md "Changes that happen without a write".
- **Every WhatsApp message starts with the recipient's own name** (REGISTRATION-PORTAL-INTEGRATION.md). With a shared number, the same phone gets several messages.
- Everything else in BACKEND-RULES §1 to §12 is unchanged (scoring formula, one answer per person per slide, UTC, who sees names).

## 4. New documents

- [DEVTEAM-INTEGRATION.md](DEVTEAM-INTEGRATION.md): how the feedback page uses the Development Team's two APIs, how replies are judged, how answers become the `responses` array, and **eight questions for the Development Team**.
- [REALTIME-EVENTS.md](REALTIME-EVENTS.md) now has "Expected load, in plain numbers" (a phone poll is about 2 KB; 100 phones at 1.5 s is about 67 requests a second).

## 5. Environment variables the app now reads

`DEVTEAM_API_BASE_URL`, `DEVTEAM_APP_KEY`, `NEXT_PUBLIC_DEVTEAM_API_MODE`, `NEXT_PUBLIC_DEVTEAM_API_BASE_URL`. See `.env.example`. None of them is for your backend: they are for the Development Team's API.

## 6. Open questions that block nothing yet

1. Does each participant have their own id inside a registration (`external_participant_id`)? (portal team)
2. Can the portal make each participant's own mobile number required? (portal team)
3. How will the AI team read the answers saved through the Development Team's API, for reports? (Development Team, DEVTEAM-INTEGRATION.md question 5)

## No join page with code, mobile number and name

Every participant now gets a personal link (made by the registration system, sent by WhatsApp or email), so nobody types a 6-digit code, a mobile number and a name any more.

- `/join` no longer shows a form. It shows "Please open your personal link", so an old QR code or a typed address ends on a clear message instead of an error. The "Not you?" report on a personal link ends there too, with a thank-you.
- The home page and the "This link does not work" page no longer offer "Join with a code".
- The projector, the presenter view and the join slide no longer show the 6-digit code, a join address or a QR code. They say "Open your personal link on your phone to take part".
- The setting `NEXT_PUBLIC_JOIN_DISPLAY_URL` is gone.
- Not changed: the backend call `POST /join` and the join code of each session still exist in the API and in reports (old data and walk-in rules keep working). No screen uses them now. If you want them gone too, say so.

## The personal (WhatsApp) link opens the questions straight away

A participant taps their link `/p/{token}` and lands on the questions. There is no list in between. The rules are in `src/lib/participant/landing.ts` (and its tests):

1. Open sessions, and live sessions that are about to open (the page then says "Opens at …"), are the candidates.
2. If exactly one is not finished yet, the link goes there.
3. If several are not finished, the link goes to the one self-paced feedback form (a quiz needs the presenter).
4. If everything is finished and exactly one session is open, the link shows its thank-you.
5. Only when the choice is really unclear (for example two feedback forms open at once) is the short list shown.

While it hands the person on, a short "Opening your questions…" screen shows instead of the old list.

## Ready for Vercel (screens on Vercel, separate backend)

- New guide [DEPLOY-VERCEL.md](DEPLOY-VERCEL.md): what runs where, what must exist first (the separate backend with CORS), the settings, the checks and the fixes. The old README steps were replaced by a short pointer.
- On Vercel the built-in backend now answers a clear 404 ("The built-in backend cannot run on Vercel. Set NEXT_PUBLIC_API_BASE_URL …") instead of trying to open a database. A missing backend address is therefore easy to see. Test: `src/mock/vercel.test.ts`.
- `vercel.json` runs the server part in Mumbai (`bom1`).
- Nothing was deployed: there is no separate backend address yet and the Vercel CLI on this PC is not signed in.

## Emailed links work on Vercel without a backend (11 Dec 2026)

- **Found on the live site:** an emailed link showed "No connection". The page asks two questions at once: the Development Team's server (is the link good?) and this app's own backend (what are the questions?). On Vercel the second one had no backend to ask, and the first one's failure was reported as "No connection" whatever the cause.
- **Fix 1, the questions:** on Vercel, `GET /event-feedback/{eventId}/form` now returns the five starter questions (numbered 1 to 5, the same on every start of the server) for every event id. Everything else on the built-in backend still answers "cannot run on Vercel". Code: `src/mock/standardForm.ts`, tests: `src/mock/standardForm.test.ts`. A separate backend, once set in `NEXT_PUBLIC_API_BASE_URL`, takes over with forms published per event.
- **Fix 2, finding the cause:** when the Development Team's server sends something that is not JSON, or cannot be reached, the server log now says why (`[devteam]` lines: HTTP status, the first 200 characters, or the network error), never the token or the answers. The reply to the browser says `(HTTP 500)` and similar.
- **Fix 3, the words:** "No connection / Please check your internet" became "Could not connect", which also says the service may be busy.
- Tested here with a stand-in for the Development Team's server and a Vercel-style build: wrong token → "This link is not valid"; good link → five questions → answers received under question numbers 1 to 5 → thank-you page.

## Events from the website (Sync), the main screen at an event, and programs without a company (14 Dec 2026)

Details and settings: [EVENTS-SYNC.md](EVENTS-SYNC.md).

- **Programs have no company.** `programs.company_id` is now optional (`NULL` allowed) and `show_client_logo` defaults to false. In the contract, `Program.company_id` and `Program.company` can be `null` and `ProgramInput.company_id` is optional. The program screens no longer ask for or show a company. The Companies page still exists for the participant lists. Database: `db/schema.sql`.
- **Sync.** New endpoints `GET /events/sync` (status, every staff role) and `POST /events/sync` (super admin and admin). The server reads the events list of the Development Team's events API (`EVENTS_API_URL`, optional `EVENTS_API_KEY`, `EVENTS_SYNC_MINUTES`), makes a program for each new event id and updates the title, dates, venue, delivery mode and status of the existing ones. It never deletes anything and never touches trainers, participants or sessions. Errors: 503 `EVENTS_NOT_CONFIGURED`, 502 `EVENTS_API_FAILED`. Button presses, changes and failures are written to the audit log (`events.sync`). The address is `https://mcciapune.com/events/api/feedback/events/` (set in `.env.development` and `.env.production`). Its real reply, seen on 14 December 2026 (it answered `HTTP 500` earlier that day), is `{"success": true, "events": [{"event_id", "event_name", "start_time", "end_time"}]}` with all 2,781 events since 2018 and no paging, venue, mode or status. The reader now knows `start_time` and `end_time`. Events that ended more than `EVENTS_PAST_DAYS` (default 90) days ago are left out and counted in the new field `EventSyncResult.older` (panel: "2595 older left out"). Automatic syncing is on (a few seconds after start, then every 30 minutes). On 14 December 2026 the first automatic sync in local testing made 184 programs, updated 2 and left 2,595 older events out. An error from the events system is now shown in Sync's own words (`The events system answered HTTP 500: "Unable to fetch events."`), and a `success: false` reply is treated as a refusal.
- **The main screen and the presenter's page.** New endpoints `GET /event-feedback/{eventId}/screen` (every staff role) and `POST /event-feedback/{eventId}/screen/reset` (super admin, admin). A counter goes up by one each time the Development Team API accepts a feedback sent through this app, and up by one for each question answered. New table `event_feedback_stats` (numbers only). New screens `/present/event/{eventId}` (projector, the big number) and `/present/event/{eventId}/presenter` (the same number, the count per question, and a reset).
- **One click syncs.** The round Sync button has no panel, no status dot and no second "Sync now" button: it only says "Sync". A click fetches the events at once, the button spins, and a short message says "Synced just now" and disappears. No counts, no explanatory lines; a failure shows its reason in a message. For presenters the button is off. What a sync changed stays in the history (audit log). `src/components/admin/EventSyncButton.tsx`, `e2e/events.spec.ts`.
- **New in `.env`:** `EVENTS_API_URL`, `EVENTS_API_KEY`, `EVENTS_SYNC_MINUTES`, `EVENTS_PAST_DAYS`.
- **Tested:** unit tests for the reply reader, the sync and the counter (`src/lib/events/mapEvent.test.ts`, `src/mock/eventSync.test.ts`, `src/mock/eventStats.test.ts`, `src/lib/api/devteamServer.test.ts`); `scripts/smoke-production.ts` runs a whole sync and counter on a real built installation with stand-in servers, including a restart; `e2e/events.spec.ts` checks the Sync button and both screens in a browser. The new SQL has not been run on MySQL yet (see the note at the top).
- **Counter: not on Vercel.** It needs the built-in backend's own storage, so it runs only on a computer that stays on. Sync does work on Vercel since the hosted database below ([DEPLOY-VERCEL.md](DEPLOY-VERCEL.md)).
- **Programs table.** The **Sessions** column was removed from the Programs table (the count stays in the API). A new column, **Feedback questions**, shows the template of the program's emailed feedback form and how many questions it has ("Not chosen yet" until one is published). Admins click **Choose template** / **Choose or edit** to open a window where they pick the template, see the questions now on the emailed link, press **Edit questions** (opens the template editor), make **a separate copy for this event** (so changes affect only this event), and **Publish** the result. The window warns when the template was changed after the form was published. Contract: `Program.feedback_form` (`{ title, question_count, source_deck_id }`, nullable) is new in the program list and detail. Code: `src/components/admin/ProgramFeedbackDialog.tsx`.
- **Done in the question editor.** The slide editor has a **Done** button next to "All changes saved" (it waits for the save to finish, and says why if a slide cannot be saved yet). From the Templates page it goes back to Templates. When the editor was opened from a program's **Edit questions**, the button reads **Done, back to Programs**: it returns to the Programs table (`/admin/programs?feedback=<program id>`) with that program's feedback window open again, which says when the template changed after the form was published, so one click on **Publish again** puts the new questions on the emailed link.
- **Fixes in the admin screens.** A window (dialog) that is still open when a link inside it is followed no longer stays open on top of the next page and blocks every click (`src/components/ui/Dialog.tsx`). The slide editor's side panels no longer stretch the page with about 420 px of blank space below the editor (a hidden upload box inside the settings panel; `src/components/editor/DeckEditor.tsx`).
- **No "New program" button (14 Dec 2026).** Programs are not made by hand any more: they come from the events on the MCCIA website through **Sync** ([EVENTS-SYNC.md](EVENTS-SYNC.md)). The button is gone from the Programs page (and from its empty state, which now says to press Sync). Editing a program still works, and for a program that came from the website the edit window warns that the title, dates, venue, delivery and status are refreshed at every Sync. The endpoint `POST /programs` stays in the contract (the registration portal and the smoke tests use it); only the screen to call it was removed.

## Admin sign-in on Vercel (hosted database) and Settings (14 Dec 2026)

- **The built-in backend now runs on Vercel** when a Neon database is connected to the project (`DATABASE_URL`, filled in by Vercel). The whole database of the app is one saved document with a version number: every request reads it (one tiny query for the version, the data only when it changed), works on its own copy, and saves it only when it changed. Two requests saving at the same moment cannot overwrite each other: the one that lost runs again on the newest data (up to 4 tries, then a plain "please try again"). Reads never save. `src/mock/remoteStore.ts`, `src/mock/router.ts` (`handleOnRemote`), tests `src/mock/remote.test.ts` (17, with a fake database).
- **First admin.** A new empty database is made on the first request, with one admin from `MCCIA_ADMIN_EMAIL`, `MCCIA_ADMIN_PASSWORD` and `MCCIA_ADMIN_NAME` (the same settings a real installation uses). The password is stored scrambled; delete it from the Vercel settings after the first sign-in.
- **Sign-in limits are shared.** "Too many wrong passwords, wait" used to be counted in each server copy's memory, which on Vercel would let a guesser use a new copy for every try. On Vercel they are now saved with the data (`withSharedRateLimits` in `src/mock/http.ts`, keys older than 15 minutes are dropped).
- **Emailed link.** With the database, the form published for the event (Programs → Feedback questions) is shown; an event with none, or a database that cannot be reached, shows the standard five questions as before.
- **Not on Vercel (yet):** image upload (answers "not available on the web version yet"), the live counter, the automatic sync every 30 minutes, daily backup files (Neon restore instead).
- **Settings.** The "Team" page is now **Settings** (left menu, super admin only): "Users and access" with **Add user**, an **Access level** (Super admin, Admin, Presenter) and a **Status** (Active / Switched off) for each person. Same screen and rules as before, new words.
- New dependency `@neondatabase/serverless` (the driver for the Neon database, over HTTPS).
- **Testing only, no database needed:** `MCCIA_STORAGE=memory` keeps the same data in the memory of the server copy (same code path as the Neon database, empty start with the first admin, no demo accounts). It is lost whenever the copy sleeps or restarts. A connected Neon database wins. Browser-checked on a production build: sign in, Settings → Add user, Programs → Sync (the website's events), reload.
- **Show / hide password.** Password boxes (sign-in page, Settings → Add user / Edit) have an eye button at the right end: press it to see what you typed, press again to hide it. One shared component (`PasswordField` in `src/components/ui/Field.tsx`); browser test `e2e/password.spec.ts`.
