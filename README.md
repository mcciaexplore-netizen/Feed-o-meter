# MCCIA Feed-O-Meter

Live feedback, polls and quizzes for MCCIA Capacity Building Programs. Works like Mentimeter, with one difference: **every response is tied to a registered participant**. Participants open a personal link (WhatsApp, or the emailed feedback link): no login, no OTP.

This repository is the **frontend** (Next.js) plus a **built-in backend** that runs two ways: **local testing** (demo data, throwaway) and a **real installation** (your own SQLite database, hashed passwords, empty start). To run it for real, double-click `START-APP.bat` and read [docs/RUNNING.md](docs/RUNNING.md). A separate backend (for example on MySQL) can still replace the built-in one later, built from the handover docs in [`docs/`](docs/).

## What is built

| Part                                                                                                                                                                                    | Status                                                                                              |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| 1. Foundation, mock backend, handover docs                                                                                                                                              | ✅ done                                                                                             |
| 2. Admin screens (companies, trainers, programs, participants, sessions) and the deck editor                                                                                            | ✅ done                                                                                             |
| 3. Live sessions: projector, presenter view, phones, live results                                                                                                                       | ✅ done                                                                                             |
| 4. Quiz (timer, server scoring, leaderboards, type answers) and self-paced feedback (resume, offline retry)                                                                             | ✅ done                                                                                             |
| 5. Reports (session, program, trainer, company), non-responders, Excel / CSV / print-to-PDF, trainer read-only link, team screen, add participants by hand and import from Excel or CSV | ✅ done                                                                                             |
| 6. WebSocket driver, speed check, end-to-end test, docs, deploy steps                                                                                                                   | ✅ done                                                                                             |
| Emailed feedback links through the Development Team's two APIs (`/{event_id}/{participant_id}?token=…`)                                                                                 | ✅ built and tested against a stand-in. **Needs their real API to finish**                          |
| **Sync** button (events from the MCCIA website become programs, no company) and the **main screen at the event** (live count of feedbacks, presenter's page)                            | ✅ built and tested against stand-ins. **Address set and working (14 Dec 2026); fetches by itself** |

**Run it for real.** `START-APP.bat` starts the built-in backend in production mode: a real database file (`data/mccia.db`, with a daily backup), the first admin you choose (password stored as a salted hash), no demo data, the API at `/api/v1`, the registration portal protected by its own key. See [docs/RUNNING.md](docs/RUNNING.md).

**What still depends on others.** The Development Team's two APIs (the emailed feedback links answer "not configured yet" until their address is set; locally a stand-in answers instead), the registration portal calling the sync endpoint with the key, and where it is hosted (a public address with HTTPS). A separate MySQL backend is optional: connecting one later is a settings change (see "Switch to a separate backend").

## Handover docs

| Doc                                                                                   | What                                                                                                                                                                        |
| ------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [docs/DEVTEAM-INTEGRATION.md](docs/DEVTEAM-INTEGRATION.md)                            | **The emailed feedback link and the Development Team's two APIs**: flow, error handling, what is sent, settings, test links, open questions for them                        |
| [docs/EVENTS-SYNC.md](docs/EVENTS-SYNC.md)                                            | **Events from the MCCIA website (Sync) and the live counter on the main screen at an event**: what it does, settings, what the events API must give, how to use it at a CBP |
| [docs/RUNNING.md](docs/RUNNING.md)                                                    | **Running it for real**: start, first-time setup, where data is saved, backups and restore, forgotten password, Wi-Fi and HTTPS, updating                                   |
| [docs/CHANGES.md](docs/CHANGES.md)                                                    | What changed since the first zip sent to the backend developer                                                                                                              |
| [docs/DATABASE-SCHEMA.md](docs/DATABASE-SCHEMA.md) + [db/schema.sql](db/schema.sql)   | Tables, columns, enums, indexes, ER diagram, slide JSON shapes, questions and answers                                                                                       |
| [docs/API-CONTRACT.md](docs/API-CONTRACT.md) + [docs/openapi.yaml](docs/openapi.yaml) | Every endpoint, with examples and error codes (generated from the code)                                                                                                     |
| [docs/REALTIME-EVENTS.md](docs/REALTIME-EVENTS.md)                                    | Polling endpoints, WebSocket events, and the expected load in plain numbers                                                                                                 |
| [docs/REGISTRATION-PORTAL-INTEGRATION.md](docs/REGISTRATION-PORTAL-INTEGRATION.md)    | Tokens, links, participant sync, sample WhatsApp message                                                                                                                    |
| [docs/BACKEND-RULES.md](docs/BACKEND-RULES.md)                                        | Rules the backend must enforce (tokens, scoring, privacy, mobile cleaning, rate limits, reports)                                                                            |

## Requirements

- Node.js 20.9 or newer for local testing; **22.13 or newer (24 recommended) for a real installation**, whose database is built into Node (`node -v`)
- Git
- Windows: PowerShell in the VS Code terminal. Mac: Terminal or the VS Code terminal.

## Run it locally

The commands are the same on Windows (PowerShell) and Mac:

```powershell
git clone <repo-url> mccia-pulse
cd mccia-pulse
npm install
npm run dev
```

Open http://localhost:3000. Local development uses the **mock backend** automatically (`.env.development` sets `NEXT_PUBLIC_USE_MOCK=true`).

> If the folder was copied from a Mac to Windows (or the other way), run `npm ci` once. The installed packages contain files for one kind of computer only.

- **Admin**: http://localhost:3000/admin. The test logins are shown on the sign-in page in mock mode:
  - `admin@mccia.test` / `pulse-admin-1` (super admin)
  - `presenter@mccia.test` / `pulse-present-1` (can run sessions only)
- **Admin screens**: Dashboard, Programs (Overview, Participants, Sessions, Report), Companies, Trainers, Templates, the deck editor, and **Team** (super admin only).
- **Dev tools**: http://localhost:3000/dev. The LAN address for your phone, sample participant links, join codes, the **emailed feedback test links**, and a **Reset seed data** button.
- **Design system**: http://localhost:3000/dev/ui

### Run a live session (presenter-paced: polls and quizzes)

1. **Programs → a program → Sessions → New session**: choose a template and pick **Presenter-paced**.
2. Click **Present**. This opens the presenter view (your laptop screen).
3. Click **Open projector window**, drag that window to the projector and press **F** for full screen.
4. Click **Start session**. Phones follow your slides from their own personal links; tapping the link opens the questions straight away. There is no page where people type a code, a mobile number and a name.

**Projector keys:** `→` / `Space` next slide, `←` back, `H` show or hide results, `L` lock voting, `T` start the quiz timer, `Q` full-screen QR code, `F` full screen. The presenter view has the same keys, plus the not-responded list (names, laptop only), speaker notes, moderation for open-ended answers and Q&A, **End timer now**, and reset.

**Quiz:** on a quiz question press `T` (or **Start timer**). Phones show a countdown on the _server's_ clock and coloured buttons with shapes. When the timer ends the projector shows the results with the right answer, each phone shows correct or wrong, its points and rank, and the leaderboard slide shows the top 10 (first name and last initial only). Scoring is done by the server: 500 to 1000 points by speed, and an answer later than the time plus 1 second is refused.

### Self-paced feedback (after a session)

Create a session with **Self-paced** pace, then **Open for answers** on the Sessions tab. Participants open their personal link: one question per screen, a progress bar, Back and Next, required-question checks, and a final **Submit feedback**. They can close the browser and come back to the slide where they stopped. If the connection drops, answers are kept on the phone and sent again automatically.

### Emailed feedback links (Development Team integration)

1. Open the program, check **MCCIA event ID** (digits only, for example `2868`), and press **Publish form** on the _Emailed feedback form_ card.
2. Open http://localhost:3000/dev and use the **Emailed feedback links** list (valid, already submitted, expired, revoked).

The link format is `/{event_id}/{participant_id}?token=…`. The page checks the link with the Development Team's validate API, shows the questions, and sends all answers in **one** request to their save API. In local mode a built-in stand-in answers for them. Full details: [docs/DEVTEAM-INTEGRATION.md](docs/DEVTEAM-INTEGRATION.md).

### Events from the website, and the main screen at an event

The **Sync** button (bottom right of every admin screen) turns the events filled in on the live MCCIA website into programs. Programs have no company. At an event, `/present/event/{event id}` shows a big counter that goes up by one for each emailed feedback, and `/present/event/{event id}/presenter` shows the presenter the same number and the count for each question. Both need the built-in backend on a computer that stays on, not Vercel. Settings `EVENTS_API_URL`, `EVENTS_API_KEY`, `EVENTS_SYNC_MINUTES`, `EVENTS_PAST_DAYS`. Full details and the questions for the Development Team: [docs/EVENTS-SYNC.md](docs/EVENTS-SYNC.md). The address is already set; empty `EVENTS_API_URL` in `.env.local` and local testing offers four sample events so you can try the button.

### Add participants by hand or from Excel

**Programs → a program → Participants → Add person** or **Import list**. Choose an Excel (`.xlsx`) or CSV file with a Name column and a Mobile column (Email, Employee code, Department, Designation and Registration ID are optional; **Download a sample file** shows the layout). Before anything is saved you see what happens to every row: added, updated, skipped or a problem, with the reason. Several people can share one mobile number; each stays a separate person. Listing the same person again updates them instead of adding them twice.

### Reports

- **Session report** (Sessions tab → Report): a chart per question, and a table with every answer next to the person's name, mobile, company, department, designation and employee code. Search, filter (answered, not answered, walk-ins, used the join code) and sort. Download **Excel** (a summary, the people table, one sheet per question, who has not answered, every raw answer), **CSV**, or **Print or save as PDF** (with the MCCIA and client logos).
- **Program report** (program → Report tab): trainer feedback by statement, overall score and net promoter score, quiz totals across all quiz sessions, and the written answers.
- **Trainer report** (Trainers → Report): scores across programs. **Create link** makes a read-only link for the trainer (combined scores only, never names; a new link switches the old one off).
- **Company report** (Companies → Report): a summary for the client, with a switch to include participant names.

### Check that the screens keep up with a big batch

With `npm run dev` running and a presenter-paced session created:

```powershell
npm run simulate -- --session <join code> --count 100 --advance 15 --start
```

This simulates 100 phones answering at once, moving to the next slide every 15 seconds. It prints response times and errors every 5 seconds. Simulated people are added to the program as "Sim Participant 31"…; **Reset seed data** removes them.

### Test on your phone (same Wi-Fi)

For a realistic speed on a phone, use the preview build:

```powershell
npm run preview:lan
```

This builds the app (about a minute) and prints the address for your phone, for example `http://192.168.1.20:3000`. It still uses the mock data. `npm run dev:lan` also works, but development code is slow on phones.

1. Open **Dev tools** (`/dev`) on the laptop and scan the QR code with your phone, or type the address it shows.
2. Open a sample participant link on the phone.

If the phone cannot connect:

- **Windows**: allow Node.js through the firewall when Windows asks. If you missed the prompt: Windows Security → Firewall → Allow an app → Node.js → tick _Private_. Make sure your Wi-Fi is set as a _Private_ network.
- **Mac**: System Settings → Network → Firewall → allow incoming connections for `node`.
- Some office or guest Wi-Fi networks block devices from reaching each other. A phone hotspot works as a fallback.

**Speed.** On a slow-4G profile with a 4x slower CPU (about a budget Android phone), the phone pages (emailed link, self-paced feedback, participant home) are ready in about 2.5 seconds and load about 205 to 230 KB of JavaScript (compressed). They contain no editor, Excel or chart code.

### Mock data

- Local testing keeps its data in memory and saves it to `.mock-data/store.json`, so it survives restarts. This folder is not committed. (A real installation uses `data/mccia.db` instead, see [docs/RUNNING.md](docs/RUNNING.md).)
- **Reset seed data** (Dev tools) restores the starting data: 2 companies, 3 trainers, 2 programs with 30 participants each (event IDs 2868 and 2871), both templates, a published emailed feedback form for each event, test links for the Development Team stand-in, and a completed program with closed feedback and quiz sessions full of responses.
- Personalised links change after a reset.

## Scripts

| Command                                                   | What it does                                                                                                                                                                                                 |
| --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `START-APP.bat` / `npm run app:start`                     | **Run the real installation**: first-time setup, build when needed, start, print the addresses ([docs/RUNNING.md](docs/RUNNING.md))                                                                          |
| `RESET-ADMIN-PASSWORD.bat` / `npm run app:admin-password` | Set a new password for an admin who is locked out (stop the app first)                                                                                                                                       |
| `npm run smoke:production`                                | Build first (`npx next build`). Starts the built app on a spare port with a temporary database and checks the whole real flow, including a restart                                                           |
| `npm run dev`                                             | Start the app with the mock backend on http://localhost:3000                                                                                                                                                 |
| `npm run dev:lan`                                         | Same, reachable from phones on the same Wi-Fi                                                                                                                                                                |
| `npm run typecheck`                                       | TypeScript check                                                                                                                                                                                             |
| `npm run lint`                                            | ESLint                                                                                                                                                                                                       |
| `npm test`                                                | Unit tests (Vitest): scoring, mobile cleaning, name matching, clock sync, join-code identity, shared mobiles, quiz timing, reports, exports, imports, the Development Team integration, the WebSocket driver |
| `npm run e2e`                                             | End-to-end test in a real browser (see below)                                                                                                                                                                |
| `npm run preview:lan`                                     | Production build with the mock backend, served to phones on your Wi-Fi (fast, realistic)                                                                                                                     |
| `npm run simulate -- --session <code>`                    | Simulate 50 (or `--count N`) phones answering a live session at once                                                                                                                                         |
| `npm run smoke -- http://localhost:3000`                  | Calls every mock endpoint and checks the answers (needs `npm run dev` running)                                                                                                                               |
| `npm run docs`                                            | Regenerate `docs/openapi.yaml`, `docs/API-CONTRACT.md` and the slide JSON section of `docs/DATABASE-SCHEMA.md` from the code                                                                                 |
| `npm run docs:lint`                                       | Validate `docs/openapi.yaml`                                                                                                                                                                                 |
| `npm run build`                                           | Production build                                                                                                                                                                                             |
| `npm run check`                                           | typecheck + lint + test + build                                                                                                                                                                              |

### Run the end-to-end test

It opens a real browser and runs the main flows: a quiz with two phones and a projector, self-paced feedback with resume and offline, the emailed link in all its states, reports with Excel, privacy on the projector and for trainers, an invalid link, and that no page asks for a code, mobile number and name.

```powershell
npx playwright install chromium    # once
npm run e2e
```

It starts the app itself, or uses one already running on port 3000. To use a browser you already have, set `PW_CHANNEL`: PowerShell `$env:PW_CHANNEL="msedge"; npm run e2e` (or `chrome`); Mac `PW_CHANNEL=chrome npm run e2e`.

### Check the database schema (optional, needs MySQL 8.0.16+)

PowerShell (`cmd /c` is needed because PowerShell does not support `<` redirection):

```powershell
mysql -u root -p -e "CREATE DATABASE pulse_test CHARACTER SET utf8mb4"
cmd /c "mysql -u root -p pulse_test < db\schema.sql"
cmd /c "mysql -u root -p --force --unbuffered -t pulse_test < db\schema-checks.sql"
mysql -u root -p -e "DROP DATABASE pulse_test"
```

Mac:

```bash
mysql -u root -p -e "CREATE DATABASE pulse_test CHARACTER SET utf8mb4"
mysql -u root -p pulse_test < db/schema.sql
mysql -u root -p --force --unbuffered -t pulse_test < db/schema-checks.sql
mysql -u root -p -e "DROP DATABASE pulse_test"
```

Every line under an "expect ERROR" heading should show the named constraint error; every "expect OK" should not. **The checks added after the first version (person and registration ids, event feedback forms, trainer links) have not been run on a MySQL server yet.**

## Environment variables

All variables are documented in [`.env.example`](.env.example). A real installation made by `START-APP.bat` keeps its own settings in `.env.production.local` (see [docs/RUNNING.md](docs/RUNNING.md)); you only need the table below when you connect a separate backend or deploy another way. The important ones:

| Variable                       | Local (mock)                       | Production                                                                                     |
| ------------------------------ | ---------------------------------- | ---------------------------------------------------------------------------------------------- |
| `NEXT_PUBLIC_USE_MOCK`         | `true` (from `.env.development`)   | `false`                                                                                        |
| `NEXT_PUBLIC_API_BASE_URL`     | not used                           | the real backend, e.g. `https://api.example.org/v1`                                            |
| `NEXT_PUBLIC_REALTIME`         | `poll`                             | `poll` or `ws`                                                                                 |
| `NEXT_PUBLIC_WS_URL`           | not used                           | WebSocket URL if `ws`                                                                          |
| `NEXT_PUBLIC_APP_BASE_URL`     | optional                           | the public URL of this app                                                                     |
| `DEVTEAM_API_BASE_URL`         | leave empty (the stand-in answers) | the Development Team's address, e.g. `https://mcciapune.com/events/api/feedback` (server only) |
| `DEVTEAM_APP_KEY`              | empty                              | a shared secret, if the two teams agree one                                                    |
| `NEXT_PUBLIC_DEVTEAM_API_MODE` | `proxy`                            | `proxy` (this app's server calls them, no CORS needed) or `direct`                             |

## Switch to a separate backend

The built-in backend is already a real one (see [docs/RUNNING.md](docs/RUNNING.md)). This section is only for replacing it with a different backend, for example one built on MySQL from the handover docs. Change settings only, no code:

1. Get the real API address from the backend developer (it should follow [docs/API-CONTRACT.md](docs/API-CONTRACT.md)). Ask her to allow this app's address in CORS, with the headers `Authorization`, `X-Participant-Token`, `X-Trainer-Token` and `Content-Type`.
2. Create `.env.local` in the project folder (it is not committed):

   ```
   NEXT_PUBLIC_USE_MOCK=false
   NEXT_PUBLIC_API_BASE_URL=https://her-api-address/v1
   NEXT_PUBLIC_REALTIME=poll
   DEVTEAM_API_BASE_URL=https://mcciapune.com/events/api/feedback
   ```

3. Restart `npm run dev` and sign in at `/admin` with a real admin account. The test logins only exist in local testing.
4. Do not use the Dev tools page or `npm run smoke` against the real API: they only work with the mock (the smoke test resets the mock data).

## Deploy (Vercel)

The screens go on Vercel and talk to a **separate backend** (the built-in one cannot run there: it needs a disk that lasts). The full steps, the settings table, the checks and the fixes for common errors are in [docs/DEPLOY-VERCEL.md](docs/DEPLOY-VERCEL.md). In short: import the GitHub repository on vercel.com, set `NEXT_PUBLIC_USE_MOCK=false`, `NEXT_PUBLIC_API_BASE_URL` (the separate backend), `NEXT_PUBLIC_REALTIME=poll`, `NEXT_PUBLIC_APP_BASE_URL` and `DEVTEAM_API_BASE_URL`, then deploy. Without a backend address the app answers "The built-in backend cannot run on Vercel". To host the built-in backend instead, use a Windows or Linux machine that stays on (see [docs/RUNNING.md](docs/RUNNING.md)). Vercel cannot hold WebSocket connections: keep `NEXT_PUBLIC_REALTIME=poll`, or run the WebSocket server with the backend and set `ws` (see [docs/REALTIME-EVENTS.md](docs/REALTIME-EVENTS.md)).

## How the code is organised

```
src/
  app/                    pages (Next.js App Router)
    admin/                admin screens: login; (app)/(standard)/ = dashboard, programs, companies, trainers, templates, team, session/trainer/company reports; (app)/decks/[id] = deck editor
    p/[token]/            participant home and sessions (personal WhatsApp link)
    [eventId]/[participantId]/   the emailed feedback link (?token=…)
    join/                 a message only: use your personal link (no form)
    t/[token]/            the trainer's read-only link
    present/              projector and presenter view
    dev/                  Dev tools + design system (mock mode only)
    api/mock/[...path]/   local-testing backend (demo data; switched off in a real installation)
    api/v1/[...path]/     the real installation's API (same code, SQLite database, production mode)
    api/devteam/          forwards the feedback page's two calls to the Development Team API (or the stand-in)
  components/             UI: ui/, admin/, editor/ (deck editor), participant/, feedback/, present/, reports/, slides/, brand/
  lib/
    contract/endpoints.ts THE API CONTRACT: every endpoint (path, auth, schemas, errors)
    schemas/              Zod schemas: entities, slides, results, live state, reports, event feedback, errors
    api/                  typed API client (the only place that calls fetch), incl. the Development Team client
    devteam/              how answers become the `responses` array
    realtime/             poll driver, WebSocket driver, server clock, countdown
    export/               Excel, CSV and the report tables (the screens and the files use the same tables)
    import/               reading and checking participant lists
    rules/                shared rules: mobile cleaning, scoring, text matching, answer text
    i18n/                 all participant-facing text (add Hindi/Marathi here)
  mock/                   the built-in backend: store (SQLite in production), seed data, handlers, passwords, Development Team stand-in (local testing only)
e2e/                      end-to-end test (Playwright)
db/schema.sql             MySQL 8 schema (+ schema-checks.sql, seed-templates.sql)
docs/                     handover docs
scripts/                  doc generator, mock smoke test, phone simulator
```

**Rule:** components never call `fetch` (ESLint blocks it). They use the typed functions in `src/lib/api`, which validate every response with Zod.

## Logo and theme

The official MCCIA logo is `public/brand/mccia-logo.png` (taken from mcciapune.com, with the favicon `src/app/icon.png`). To change it, replace the file with another logo of the same proportions. It only exists in colour, so on dark areas (the admin sidebar, the projector) it sits on a small white tab. The product name is in `src/lib/brand.ts`.

The look follows mcciapune.com: MCCIA blue `#146CAA` for buttons, links and selections, deep blue `#003961` for dark areas, the logo's green `#18AB56` for progress and success, white pages and pill-shaped buttons. Headings use Poppins and body text uses Nunito Sans. All colours and fonts are set in `src/app/globals.css` and `src/app/layout.tsx`; the design system page (`/dev/ui`) shows them.

## Known limits

- The real database and API are not built yet (the backend developer's part). Everything runs on the mock.
- **Sync and the main-screen counter** need the built-in backend (they do not run on Vercel), and the events API (`https://mcciapune.com/events/api/feedback/events/`, set in the app) sends every event since 2018 with only a name and dates, no venue and no Capacity Building Program marker; the app brings in the events of the last 90 days and all coming ones (`EVENTS_PAST_DAYS`) ([docs/EVENTS-SYNC.md](docs/EVENTS-SYNC.md)). The counter counts feedbacks sent through this app only.
- Reports of the **emailed** feedback need the saved answers back from the Development Team. Their two APIs only write. See question 5 in [docs/DEVTEAM-INTEGRATION.md](docs/DEVTEAM-INTEGRATION.md).
- The MySQL changes since the first version have not been run on a server.
- The WebSocket driver is built and tested with a fake socket, but there is no WebSocket server yet (it belongs with the backend). Until then keep `NEXT_PUBLIC_REALTIME=poll`.
- Texts are in English. Hindi and Marathi can be added in `src/lib/i18n`.
