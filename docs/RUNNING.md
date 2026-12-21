# Running MCCIA Feed-O-Meter for real

This guide is for the person who runs the app at MCCIA. No programming is needed. It covers the **real installation**: your own database, your own admin sign-in, no demo data. (For trying things out with demo data, see "Run it locally" in the [README](../README.md).)

## What you need once

- A Windows PC (or a server) that stays on during sessions.
- **Node.js 24** from nodejs.org (22.13 or newer also works). Check with `node -v` in a terminal.
- The project folder, with its packages installed: run `npm ci` once inside the folder.

That is all. The database is built into Node, so there is no database program to install.

## Start it

Double-click **START-APP.bat**.

**The first time** it asks a few questions:

1. Your name, your email and a password (8 characters or more). This becomes the first administrator. The password is saved only in scrambled form (a salted hash): nobody, including you, can read it back from the database.
2. The web address people will use, if you know it (for example `https://feedometer.mcciapune.com`). Press Enter to skip; the app then uses the address you open it with.
3. The port (press Enter for 3000).
4. The Development Team's address for the emailed feedback links, if you have it. Press Enter to skip; the emailed links then say "not configured yet" until you add it.

It then builds the app (about a minute, only when something changed) and prints the addresses:

```
Admin sign-in (this PC):   http://localhost:3000/admin
On the same Wi-Fi:         http://192.168.1.20:3000/admin
```

**Leave the window open** while people use the app. Close it (or press Ctrl+C) to stop. The next start picks up exactly where you left off.

## What is empty and what is not

A new installation starts **empty**: no companies, trainers, programs, people or sessions. It has the three starting templates (the 5-question trainer feedback form, the quiz template and the Pune Expo visitor feedback form) and your one admin. Everything else you create in the admin screens, or the registration portal sends.

## Where things are saved

| What                                             | Where                                              |
| ------------------------------------------------ | -------------------------------------------------- |
| Everything (people, programs, sessions, answers) | `data\mccia.db` (one file, a real SQLite database) |
| A copy of it, once a day (the last 14 are kept)  | `data\backups\mccia-2026-12-08.db`                 |
| Your settings and keys                           | `.env.production.local` (keep it private)          |

Every change is written to the database within a fraction of a second, so a power cut loses at most the last moment's answer.

### Back up

Copy the whole **data** folder to a USB drive or a shared drive now and then. The daily copies in `data\backups` protect you from mistakes; a copy somewhere else protects you from a broken PC.

### Restore a backup

1. Stop the app (close its window).
2. In the `data` folder, delete `mccia.db`, and `mccia.db-wal` and `mccia.db-shm` if they exist.
3. Copy the backup you want (for example `data\backups\mccia-2026-12-08.db`) into `data` and rename it to `mccia.db`.
4. Start the app.

## Forgot the admin password

Stop the app, then double-click **RESET-ADMIN-PASSWORD.bat**. It lists who can sign in, asks which person and for a new password, and signs that person out everywhere. It never shows the old password (nobody can).

## Letting other people reach it

- **Phones on the same Wi-Fi** use the second address printed at the start. If a phone cannot connect: Windows Security → Firewall → Allow an app → Node.js → tick _Private_, and make sure the Wi-Fi is a _Private_ network. Some office or guest Wi-Fi networks block devices from reaching each other; a phone hotspot works as a fallback.
- **Over the internet** (participants at home, emailed links): the app needs a public web address with **HTTPS**. Run it on a server and put a reverse proxy in front (for example Caddy or Nginx with a free Let's Encrypt certificate) that passes requests to `http://127.0.0.1:3000`. Then set the public address in `.env.production.local` (`NEXT_PUBLIC_APP_BASE_URL=https://...`) and start again so the app is rebuilt with it. Ask your IT person; this is a standard setup.
- Do not open the app to the internet without HTTPS: personal links carry a secret.

## The registration portal

The portal sends participants to the app and fetches their personal links. It must send the key from `.env.production.local` (`PORTAL_API_KEY`) in the `X-API-Key` header. The setup printed the key once; it is in that file. The endpoints are in [REGISTRATION-PORTAL-INTEGRATION.md](REGISTRATION-PORTAL-INTEGRATION.md). A wrong or missing key is refused.

## The settings file

`.env.production.local` is plain text, one `NAME=value` per line. After changing it, close the app and start it again.

| Name                       | What                                                                                                         |
| -------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `MCCIA_PORT`               | The port (default 3000)                                                                                      |
| `PORTAL_API_KEY`           | The key the registration portal sends. Change it to switch the old key off                                   |
| `NEXT_PUBLIC_APP_BASE_URL` | The public web address, used in personal links                                                               |
| `DEVTEAM_API_BASE_URL`     | The Development Team's address for emailed feedback links ([DEVTEAM-INTEGRATION.md](DEVTEAM-INTEGRATION.md)) |
| `DEVTEAM_APP_KEY`          | A shared secret for those calls, if the two teams agree one                                                  |
| `MCCIA_DATA_DIR`           | A different folder for the database and backups (default `data`)                                             |

## Updating to a new version

Stop the app, copy the new project files over the old ones (keep the `data` folder and `.env.production.local`), run `npm ci` if the packages changed, and double-click START-APP.bat. It rebuilds by itself. Your data is never thrown away: if a new version needs the database changed, it upgrades it, and if it cannot it refuses to start and leaves the database untouched (restore a backup and ask the developer).

## If something goes wrong

| What you see                                                   | What to do                                                                                                                                            |
| -------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| "Node.js ... is too old"                                       | Install Node 24 from nodejs.org                                                                                                                       |
| "The packages are not installed"                               | Run `npm ci` in the project folder                                                                                                                    |
| "Port 3000 is in use"                                          | Another copy is running (look for another window), or set a different `MCCIA_PORT`                                                                    |
| "The database ... was made by a newer version"                 | You started an older copy of the app on newer data. Use the newer version                                                                             |
| The admin sign-in says "Too many attempts"                     | Wait 15 minutes, or restart the app                                                                                                                   |
| Emailed links say "The feedback service is not configured yet" | Set `DEVTEAM_API_BASE_URL=https://mcciapune.com/events/api/feedback` (the address the Development Team gave) in `.env.production.local`, then restart |

## For the developer: how it works

The built-in backend is the same code as the local-testing mock, run in **production mode** (`MCCIA_MODE=production`, set by START-APP.bat):

- The API is served at `/api/v1` and follows [API-CONTRACT.md](API-CONTRACT.md). The test-only endpoints (`/_dev/...`), the `/api/mock` route and the `/dev` pages are switched off.
- Data lives in memory (fast for 100 phones polling every 1.5 s) and every change is written to SQLite in one transaction (`src/mock/sqlite.ts`). One table per kind of record, one row per record, in WAL mode. This is the same data model as [db/schema.sql](../db/schema.sql); a MySQL backend can replace it later through the contract (`NEXT_PUBLIC_API_BASE_URL`) without changing any screen.
- It is a **single-process** server: run one copy only. Two copies on one database would overwrite each other's changes.
- Passwords are scrypt hashes. Sign-in is limited per email and per address. The portal key is `PORTAL_API_KEY`; the local-testing key does not work.
- To change the shape of the data, raise `MOCK_SCHEMA_VERSION` in `src/mock/db.ts` **and add a step to `MIGRATIONS` in `src/mock/sqlite.ts`**; otherwise a real database refuses to start (on purpose).
- Check a build end to end with `npx next build` followed by `npm run smoke:production`: it starts the built app on a spare port with a temporary database, runs the whole flow (sign in, portal sync, session, answers, report), restarts it and checks everything survived.
