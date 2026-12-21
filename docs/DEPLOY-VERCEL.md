# Putting MCCIA Feed-O-Meter on Vercel

Plain steps. Nothing here needs coding.

## What runs where

| Part                                                                                                              | Runs on                                                                                       |
| ----------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| The screens (admin, projector, phones, the emailed feedback page) and the link to the Development Team's two APIs | **Vercel** (this project)                                                                     |
| The database and the API behind the screens (programs, sessions, answers, reports, users)                         | **The built-in backend on Vercel, with a Neon database** (below), or a separate backend later |
| Checking and saving emailed feedback links (API 1 and API 2)                                                      | **Development Team** (`https://mcciapune.com/events/api/feedback`)                            |

## Admin sign-in on Vercel: the built-in backend with a Neon database

Vercel has no lasting disk and runs several copies of the server, so the app keeps its data in a hosted **Neon** database (a Postgres service, free plan is enough to start) instead of a file. The whole database of the app is one saved document with a version number; every request reads it, and a request that changes something saves it again. Two people saving at the same moment never overwrite each other: the second request simply runs again on the newest data. The sign-in limits ("too many wrong passwords, wait") are saved with the data too, so every copy of the server counts the same tries. How it works: [`src/mock/remoteStore.ts`](../src/mock/remoteStore.ts).

**One-time setup (about 5 minutes):**

1. **Create the database.** vercel.com → the **feed-o-meter** project → **Storage** → **Create Database** → **Neon** → plan **Free** → region **Mumbai (ap-south-1)** (the same place as the server part) → **Connect to project** for **Production**. Vercel then adds the setting `DATABASE_URL` by itself. Nothing else to copy.
2. **Choose the first admin.** Project → **Settings → Environment Variables** → add for **Production**:

   | Name                   | Value                                                        |
   | ---------------------- | ------------------------------------------------------------ |
   | `MCCIA_ADMIN_EMAIL`    | the first admin's email                                      |
   | `MCCIA_ADMIN_PASSWORD` | a long password, 8 characters or more. Mark it **Sensitive** |
   | `MCCIA_ADMIN_NAME`     | the name shown in the app (optional)                         |

3. **Redeploy** (Deployments → the latest → ⋯ → Redeploy). The first request makes the database with that one admin (an empty start: the three starting templates, nothing else).
4. **Sign in** at `https://<your address>/admin/login`. Then **delete `MCCIA_ADMIN_PASSWORD`** from the settings: it is only read when the database is new, and the password is kept scrambled in the database from then on.
5. Add the rest of the team in **Settings** (left menu, super admin only): **Add user**, choose the access level (Super admin, Admin, Presenter), and switch someone's access off whenever needed.

**What works on Vercel with the database:** sign-in and users, Programs, **Sync** (events from the MCCIA website, press the button), templates and their questions, publishing a feedback form per event (the emailed link then shows that form; an event with none shows the standard five questions), sessions, participants and reports.

**What does not, yet:**

- **Uploading images** (the editor says so). Images by web address still work.
- **The live counter on the main screen at an event** (needs the app's own storage; use the office computer).
- **Sync every 30 minutes by itself.** A web server that is only awake while someone uses it cannot keep a timer; press **Sync**.
- **Big live quizzes with hundreds of phones** are slower (each tap reads the database). Run them on the office computer ([RUNNING.md](RUNNING.md)).
- **Backups.** Neon keeps a recent history you can restore from (free plan: a few hours; see Neon → Branches → Restore). There is no daily copy file like on the office computer.

**For testing only, before the database exists:** set `MCCIA_STORAGE=memory` (plus the first-admin settings of step 2) and the same backend runs on Vercel with its data in the memory of the server copy. It starts empty (only the first admin, no demo accounts) and **everything is gone whenever that copy sleeps or restarts** (after some minutes without visitors, or at each deploy): sign in again and press **Sync** again. A second copy of the server, started when it is busy, has its own empty data, **and does not know who is signed in**: a page that asks for several things at once (the Dashboard, the Programs list) can be answered by two copies, and the app showed the sign-in page again (measured on 16 December 2026: 16 to 29 of 40 simultaneous requests were refused). **Fix: set `MCCIA_SESSION_SECRET`** (a long random text, 32 characters or more, marked **Sensitive**). Sign-ins are then signed with it and **every copy accepts them** (`src/mock/signedSession.ts`). Limits: signing out cannot cancel the token on other copies (it ends by itself after 12 hours), and a person added in Settings exists only on the copy where they were added, so only the first admin works on every copy. The data (programs, users, ...) is still separate per copy. So this mode is only good for a quick look; for real use, connect the database (it then also uses normal, revocable sign-ins and `MCCIA_SESSION_SECRET` can be removed). Nobody should type real data into it, and the first-admin settings must stay in place (each new copy needs them). When the Neon database is connected, it is used instead and `MCCIA_STORAGE` can be removed.

**If it does not start:** the message "No database is connected yet" means step 1 is not done (or the project was not redeployed after it). "The server could not open its database" means the first admin settings (step 2) are missing; the server log (Vercel → feed-o-meter → Logs, search `[mccia]`) says which.

**Other ways:** the office computer ([RUNNING.md](RUNNING.md)) works as before, with its own database file. A separate backend built from [API-CONTRACT.md](API-CONTRACT.md) can still be used instead: set `NEXT_PUBLIC_API_BASE_URL` to it (see below), and this section is not needed.

## Only if you use a separate backend instead: what must exist

1. **The separate backend, with a web address.** It must follow [API-CONTRACT.md](API-CONTRACT.md) (also as [openapi.yaml](openapi.yaml)), with the database in [DATABASE-SCHEMA.md](DATABASE-SCHEMA.md) and the rules in [BACKEND-RULES.md](BACKEND-RULES.md). This is the large piece of work. The address looks like `https://api.example.org/v1`.
2. **CORS on that backend**, so the browser may call it from the Vercel address. Allow the Vercel address and these headers: `Authorization`, `X-Participant-Token`, `X-Trainer-Token`, `Content-Type`. Ask the backend developer to add the final address once you know it (step 6).
3. **The registration portal** sends participants to the backend with the key described in [REGISTRATION-PORTAL-INTEGRATION.md](REGISTRATION-PORTAL-INTEGRATION.md). Personal links are made by the backend and have the form `https://<this app>/p/{token}`.
4. **A Vercel account.** Vercel's free _Hobby_ plan is meant for personal, non-commercial use. An organisation such as MCCIA would normally use the **Pro** plan. Please check Vercel's current terms.

## Steps

1. **Code.** It is on GitHub: `mcciaexplore-netizen/Feed-o-meter`. That repository is currently **Public**. Before you import it, consider making it Private (GitHub → the repository → Settings → Danger Zone → Change visibility). Vercel can import private repositories once you allow it.
2. On vercel.com: **Add New → Project**, choose the GitHub repository, press **Import**. The Next.js settings are detected by themselves. Do not change the build command.
3. Open **Environment Variables** and add these for **Production** (copy the names exactly):

   | Name                       | Value                                                                    |
   | -------------------------- | ------------------------------------------------------------------------ |
   | `NEXT_PUBLIC_USE_MOCK`     | `false`                                                                  |
   | `NEXT_PUBLIC_API_BASE_URL` | the separate backend, for example `https://api.example.org/v1`           |
   | `NEXT_PUBLIC_REALTIME`     | `poll` (Vercel cannot hold WebSocket connections)                        |
   | `NEXT_PUBLIC_APP_BASE_URL` | the address of this app, for example `https://feedometer.mcciapune.com`  |
   | `DEVTEAM_API_BASE_URL`     | `https://mcciapune.com/events/api/feedback` (must start with `https://`) |
   | `DEVTEAM_APP_KEY`          | the shared secret, only if the two teams agreed one                      |

   With the built-in backend (the section above) **leave `NEXT_PUBLIC_API_BASE_URL` out**: the app then uses its own backend at `/api/v1`. Do **not** set `MCCIA_MODE`. Settings that start with `NEXT_PUBLIC_` are written into the app while it is built, so after you change one, press **Redeploy**.

4. Press **Deploy**. Vercel gives an address like `feed-o-meter.vercel.app`.
5. **Own address (optional).** Settings → Domains → add for example `feedometer.mcciapune.com` and follow the instructions (HTTPS is automatic). Then set `NEXT_PUBLIC_APP_BASE_URL` to it and redeploy.
6. **Tell the backend developer the final address** so she can allow it in CORS.
7. **Check it:**
   - `https://<your address>/admin/login` opens, and a real admin account signs in. (The test logins only exist in local testing.)
   - A participant's personal link `https://<your address>/p/{token}` goes straight to the feedback questions.
   - An emailed test link `https://<your address>/{event_id}/{participant_id}?token=...` shows the form. Ask the Development Team for a sample event, participant and token.

## Where the server part runs

`vercel.json` asks Vercel to run the server part in **Mumbai (`bom1`)**, close to Pune and to the Development Team's server. That part only forwards the two emailed-link calls, so most pages are not affected.

## If something goes wrong

| What you see                                                                 | What to do                                                                                              |
| ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| "The built-in backend cannot run on Vercel"                                  | `NEXT_PUBLIC_API_BASE_URL` is missing or was changed after the build. Set it, then **Redeploy**         |
| Sign-in fails with a network or "blocked by CORS" error                      | The backend does not yet allow the Vercel address. Ask the backend developer (see "What must exist", 2) |
| An emailed link says "The feedback service is not configured yet"            | Set `DEVTEAM_API_BASE_URL`, then redeploy                                                               |
| An emailed link says "The feedback service address must start with https://" | The address in `DEVTEAM_API_BASE_URL` is `http://`. Use `https://`                                      |
| "The feedback form is not ready yet" on an emailed link                      | In the admin screen open the program and press **Publish form** on the _Emailed feedback form_ card     |

## Command line (optional)

If you prefer a terminal: `npm i -g vercel`, then `vercel login`, `vercel link`, and `vercel --prod` in the project folder. The settings in step 3 can be added with `vercel env add`.

## What is deployed now

- Project **feed-o-meter** in the Vercel team **MCCIA's projects**, address **https://feed-o-meter.vercel.app** (first deployed 11 December 2026, server part in Mumbai).
- Settings already stored for Production: `NEXT_PUBLIC_USE_MOCK=false`, `NEXT_PUBLIC_REALTIME=poll`, `DEVTEAM_API_BASE_URL=https://mcciapune.com/events/api/feedback`.
- **Emailed feedback links work now** (Development Team check, the five starter questions, Development Team saves the answers). The wording on the "could not connect" page also covers a busy feedback service, and the server log (Vercel → feed-o-meter → Logs, search `[devteam]`) says why their server's reply was unusable (its status and the first words, never the token).
- **Not set yet: `NEXT_PUBLIC_API_BASE_URL`**, because the separate backend does not exist yet. Until it is set the screens open but sign-in, admin and `/p/…` personal-link pages show "The built-in backend cannot run on Vercel". When the backend is ready: Vercel → feed-o-meter → Settings → Environment Variables → add `NEXT_PUBLIC_API_BASE_URL` for Production, then **Redeploy**.
- The project is connected to the GitHub repository `mcciaexplore-netizen/Feed-o-meter`: **every push to `main` deploys automatically** and uses build minutes.
- Add an own address (for example `feedometer.mcciapune.com`) under Settings → Domains.
