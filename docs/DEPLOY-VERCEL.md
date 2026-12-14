# Putting MCCIA Feed-O-Meter on Vercel

Plain steps. Nothing here needs coding.

## What runs where

| Part                                                                                                              | Runs on                                                            |
| ----------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| The screens (admin, projector, phones, the emailed feedback page) and the link to the Development Team's two APIs | **Vercel** (this project)                                          |
| The database and the API behind the screens (programs, sessions, answers, reports)                                | **A separate backend** (the one built from the handover documents) |
| Checking and saving emailed feedback links (API 1 and API 2)                                                      | **Development Team** (`https://mcciapune.com/events/api/feedback`) |

**The built-in backend does not run on Vercel.** It keeps its data in one file on one computer, and Vercel has no lasting disk and runs many copies of the server. If the app is opened on Vercel without a backend address, every call answers "The built-in backend cannot run on Vercel", so a missing setting is easy to spot. To run the built-in backend, use a computer that stays on ([RUNNING.md](RUNNING.md)).

**One exception: the emailed feedback link works without any backend.** The Development Team's two APIs check the link and store the answers, and the app only has to show the questions. Without a backend address, Vercel serves the five starter questions (the "Standard CBP Trainer Feedback" template) for every event id, always numbered 1 to 5. To change them, change the starter template in `src/mock/seed.ts` and the date `STANDARD_FORM_VERSION` in `src/mock/standardForm.ts`, then deploy. Once a separate backend is set, its own published forms replace this.

## What must exist before you deploy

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

   Do **not** set `MCCIA_MODE`. Settings that start with `NEXT_PUBLIC_` are written into the app while it is built, so after you change one, press **Redeploy**.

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

**Two more things that need the built-in backend, so they do not work on Vercel:** the **Sync** button (events from the MCCIA website) and the **live counter on the main screen at an event**. Both keep their data in the app's own storage ([EVENTS-SYNC.md](EVENTS-SYNC.md)). On Vercel the counter is switched off (a submission is still saved by the Development Team as usual; it just is not counted), and the screens for them need a sign-in, which also needs the backend. Run them on the computer that stays on, or build them into the separate backend (the endpoints are in the contract).

If you prefer a terminal: `npm i -g vercel`, then `vercel login`, `vercel link`, and `vercel --prod` in the project folder. The settings in step 3 can be added with `vercel env add`.

## What is deployed now

- Project **feed-o-meter** in the Vercel team **MCCIA's projects**, address **https://feed-o-meter.vercel.app** (first deployed 11 December 2026, server part in Mumbai).
- Settings already stored for Production: `NEXT_PUBLIC_USE_MOCK=false`, `NEXT_PUBLIC_REALTIME=poll`, `DEVTEAM_API_BASE_URL=https://mcciapune.com/events/api/feedback`.
- **Emailed feedback links work now** (Development Team check, the five starter questions, Development Team saves the answers). The wording on the "could not connect" page also covers a busy feedback service, and the server log (Vercel → feed-o-meter → Logs, search `[devteam]`) says why their server's reply was unusable (its status and the first words, never the token).
- **Not set yet: `NEXT_PUBLIC_API_BASE_URL`**, because the separate backend does not exist yet. Until it is set the screens open but sign-in, admin and `/p/…` personal-link pages show "The built-in backend cannot run on Vercel". When the backend is ready: Vercel → feed-o-meter → Settings → Environment Variables → add `NEXT_PUBLIC_API_BASE_URL` for Production, then **Redeploy**.
- The project is connected to the GitHub repository `mcciaexplore-netizen/Feed-o-meter`: **every push to `main` deploys automatically** and uses build minutes.
- Add an own address (for example `feedometer.mcciapune.com`) under Settings → Domains.
