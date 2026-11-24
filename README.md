# MCCIA Pulse

Live feedback, polls and quizzes for MCCIA Capacity Building Programs. Works like Mentimeter, with one difference: **every response is tied to a registered participant**. Participants open a personal WhatsApp link: no login, no OTP.

This repository is the **frontend** (Next.js) plus a **mock backend** for local testing. The real API and database are built separately from the handover docs in [`docs/`](docs/).

| Build phase | Status |
|---|---|
| 1. Foundation + handover docs | ✅ done |
| 2. Admin basics + deck editor | ✅ done |
| 3. Live sessions | ✅ done |
| 4. Quiz + self-paced | next |
| 5. Reports | |
| 6. Polish and handover | |

## Handover docs for the backend developer

| Doc | What |
|---|---|
| [docs/DATABASE-SCHEMA.md](docs/DATABASE-SCHEMA.md) + [db/schema.sql](db/schema.sql) | Tables, columns, enums, indexes, ER diagram, slide JSON shapes, **open questions** |
| [docs/API-CONTRACT.md](docs/API-CONTRACT.md) + [docs/openapi.yaml](docs/openapi.yaml) | Every endpoint, with examples and error codes (generated from the code) |
| [docs/REALTIME-EVENTS.md](docs/REALTIME-EVENTS.md) | Polling endpoints and WebSocket events |
| [docs/REGISTRATION-PORTAL-INTEGRATION.md](docs/REGISTRATION-PORTAL-INTEGRATION.md) | Tokens, links, sync, sample WhatsApp message |
| [docs/BACKEND-RULES.md](docs/BACKEND-RULES.md) | Rules the backend must enforce (tokens, scoring, privacy, mobile cleaning) |

## Requirements

- Node.js 20.9 or newer (`node -v`)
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

- **Admin**: http://localhost:3000/admin. The seeded logins are shown on the sign-in page in mock mode:
  - `admin@mccia.test` / `pulse-admin-1`
  - `presenter@mccia.test` / `pulse-present-1`
- **Admin screens**: Dashboard, Programs (Overview, Participants, Sessions tabs), Companies, Trainers, Templates, and the deck editor (open a template, or "Edit slides" on a session).
- **Dev tools**: http://localhost:3000/dev. Shows the LAN address for your phone, sample participant links, join codes, and a **Reset seed data** button.
- **Design system**: http://localhost:3000/dev/ui

### Run a live session

1. **Programs → a program → Sessions → New session**: choose a template and pick **Presenter-paced**.
2. Click **Present**. This opens the presenter view (your laptop screen).
3. Click **Open projector window**, drag that window to the projector and press **F** for full screen.
4. Click **Start session**. Phones on their links, or on the join page with the code, follow your slides.

**Projector keys:**
- `→` / `Space`: next slide; `←`: back
- `H`: show or hide results
- `L`: lock voting
- `Q`: full-screen QR code
- `F`: full screen

The presenter view has the same keys, plus:
- the not-responded list (names, laptop only)
- speaker notes
- moderation for open-ended answers and Q&A
- reset and end session

**Self-paced sessions** open and close from the Sessions tab ("Open for answers" / "Close"). Their phone screens arrive in Phase 4.

### Check that the screens keep up with a big batch

With `npm run dev` running and a presenter-paced session created:

```powershell
npm run simulate -- --session <join code> --count 100 --advance 15 --start
```

- This simulates 100 phones answering at the same time, moving to the next slide every 15 seconds.
- Watch the projector and presenter view while it runs.
- It prints response times and any errors every 5 seconds.
- Simulated people are added to the program as "Sim Participant 31"…; **Reset seed data** removes them.

### Test on your phone (same Wi-Fi)

For a realistic speed on a phone, use the preview build:

```powershell
npm run preview:lan
```

This builds the app (about a minute) and prints the address for your phone, e.g. `http://192.168.1.20:3000`. It still uses the mock data. `npm run dev:lan` also works, but development code is slow on phones.

1. Open **Dev tools** (`/dev`) on the laptop and scan the QR code with your phone, or type the address it shows.
2. Open a sample participant link on the phone.

If the phone cannot connect:
- **Windows**: allow Node.js through the firewall when Windows asks. If you missed the prompt: Windows Security → Firewall → Allow an app → Node.js → tick *Private*. Make sure your Wi-Fi is set as a *Private* network.
- **Mac**: System Settings → Network → Firewall → allow incoming connections for `node`.
- Some office or guest Wi-Fi networks block devices from reaching each other. A phone hotspot works as a fallback.

### Mock data

- The mock keeps its data in memory and saves it to `.mock-data/store.json`, so it survives restarts. This folder is not committed.
- **Reset seed data** (Dev tools) restores the starting data: 2 companies, 3 trainers, 2 programs with 30 participants each, both templates, and a completed program with closed feedback and quiz sessions full of responses.
- Personalised links change after a reset.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Start the app with the mock backend on http://localhost:3000 |
| `npm run dev:lan` | Same, reachable from phones on the same Wi-Fi |
| `npm run typecheck` | TypeScript check |
| `npm run lint` | ESLint |
| `npm test` | Unit tests (Vitest): scoring formula, mobile cleaning, name matching, clock sync, join-code identity, walk-in linking |
| `npm run preview:lan` | Production build with the mock backend, served to phones on your Wi-Fi (fast, realistic) |
| `npm run simulate -- --session <code>` | Simulate 50 (or `--count N`) phones answering a live session at once |
| `npm run smoke -- http://localhost:3000` | Calls every mock endpoint built so far and checks the answers (needs `npm run dev` running) |
| `npm run docs` | Regenerate `docs/openapi.yaml`, `docs/API-CONTRACT.md` and the slide JSON section of `docs/DATABASE-SCHEMA.md` from the code |
| `npm run docs:lint` | Validate `docs/openapi.yaml` |
| `npm run build` | Production build |
| `npm run check` | typecheck + lint + test + build |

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

Every line under an "expect ERROR" heading should show the named constraint error; every "expect OK" should not.

## Environment variables

All variables are documented in [`.env.example`](.env.example). The important ones:

| Variable | Local (mock) | Production |
|---|---|---|
| `NEXT_PUBLIC_USE_MOCK` | `true` (from `.env.development`) | `false` |
| `NEXT_PUBLIC_API_BASE_URL` | not used | the real backend, e.g. `https://api.example.org/v1` |
| `NEXT_PUBLIC_REALTIME` | `poll` | `poll` or `ws` |
| `NEXT_PUBLIC_WS_URL` | not used | WebSocket URL if `ws` |
| `NEXT_PUBLIC_APP_BASE_URL` | optional | the public URL of this app |

To switch to the real backend, change only these variables. No code changes are needed.

## Deploy (Vercel)

Full steps are written in Phase 6. In short: import the GitHub repo in Vercel and set the variables above in Project Settings → Environment Variables, with `NEXT_PUBLIC_USE_MOCK=false`. The mock backend does not run on Vercel: it keeps data in one server's memory.

## How the code is organised

```
src/
  app/                    pages (Next.js App Router)
    admin/                admin screens: login; (app)/(standard)/ = dashboard, programs, companies, trainers, templates; (app)/decks/[id] = deck editor
    p/[token]/            participant home (personal link)
    join/                 join with a 6-digit code
    dev/                  Dev tools + design system (mock mode only)
    api/mock/[...path]/   mock backend (one route handler, follows the contract)
  components/             UI: ui/ (buttons, fields, dialogs, tabs), admin/, editor/ (deck editor), participant/, slides/ (SlideView for every slide type), brand/
  lib/
    contract/endpoints.ts THE API CONTRACT: every endpoint (path, auth, schemas, errors)
    schemas/              Zod schemas: entities, slides, results, live state, reports, errors
    api/                  typed API client (the only place that calls fetch)
    realtime/             poll driver (ws driver in phase 6) + server clock
    auth/                 admin login (one module, ready for App Hub SSO)
    participant/          participant token storage
    rules/                shared rules: mobile cleaning, scoring, text matching (+ tests)
    i18n/                 all participant-facing text (add Hindi/Marathi here)
    slides/defaults.ts    default content for each slide type
  mock/                   mock backend: store, seed data, handlers
db/schema.sql             MySQL 8 schema (+ schema-checks.sql)
docs/                     handover docs
scripts/                  doc generator, mock smoke test
```

**Rule:** components never call `fetch` (ESLint blocks it). They use the typed functions in `src/lib/api`, which validate every response with Zod.

## Logo

Put the official logo at `public/brand/mccia-logo.svg` and restart `npm run dev`. Until then, a text wordmark is shown.
