# Events from the MCCIA website, and the live counter at the event

Two features that belong together:

1. **Sync.** The events that Akash fills in on the live MCCIA website become programs in Feed-O-Meter by themselves, so nobody types them twice.
2. **The main screen at the event.** While participants send their feedback, a big number on the projector goes up by one for each feedback.

Programs do **not** have a company any more. A program is an MCCIA event; the company field was removed from the program screens. Programs are not made by hand either: there is no "New program" button. They arrive from the website through Sync, so until the events address is set (or in local testing, the sample events) the Programs list stays empty.

> **Where this runs.** **Sync** works on the computer that runs `START-APP.bat`, in local testing, and on Vercel once the Neon database is connected ([DEPLOY-VERCEL.md](DEPLOY-VERCEL.md)); on Vercel it runs only when someone presses the button (no timer there). The **live counter** needs the app's own storage, so it works on the office computer and in local testing, **not on Vercel**. On Vercel the emailed feedback link still works and the Development Team still saves the answers; they just are not counted on the screen.

---

## 1. Sync (events become programs)

### What people see

A round **Sync** button sits in the bottom right corner of every admin screen. It only says **Sync**. **One click syncs**: it fetches the events from the website straight away (no panel opens, nothing else to press), spins while it works, and then a short message says **"Synced just now"** and goes away by itself. If the website cannot be reached, the message says why instead. Only admins can press it; for presenters the button is switched off. What a sync changed (new, updated, skipped events) is written to the history (audit log) and is not shown on screen. Automatic syncs happen quietly in the background.

The events address is set, so the app also fetches the events **by itself**: a few seconds after it starts (the first time anyone uses it) and then every 30 minutes while it runs. Pressing **Sync** fetches straight away.

The website lists **every event since 2018** (2,781 on 14 December 2026). Only events that are not over yet, or that ended within the last 90 days, become programs (about 186 on that day); the older ones are counted ("2595 older left out") and ignored, so the Programs list is not buried under them. Change this with `EVENTS_PAST_DAYS`.

### What a sync does

For every event in the list:

| The event id is…  | What happens                                                                                                                                                                                  |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| new               | A program is made (no company, no trainers, no participants yet).                                                                                                                             |
| already a program | Its title, dates, venue and online/in-person are updated. Its status follows the dates (scheduled, ongoing, completed), and "cancelled" follows the events system. A **draft** stays a draft. |

A sync **never deletes** anything. Trainers, participants, sessions, feedback forms and reports of a program are never touched. A program that is no longer in the list stays as it is.

The **event id** is the program's "external id". It is the same number that is in the emailed feedback link (`/{event_id}/{participant_id}?token=...`), so the feedback form, the counter and the program all line up by it.

An event that cannot be used (no id, no title, or no date) is skipped, and the history says why in plain words (at most 10 are listed).

### Settings

Set these where the other secrets live: for a real installation in `.env.production.local` (next to `START-APP.bat`), for local testing in `.env.local`. See `.env.example`.

| Setting               | Meaning                                                                                                                                                                                                                                                                                        |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `EVENTS_API_URL`      | The address of the events list, **https only** (plain `http` is accepted only for this same PC, for testing). Set to `https://mcciapune.com/events/api/feedback/events/` in `.env.development` and `.env.production`. Empty = no real events system (local testing then offers sample events). |
| `EVENTS_API_KEY`      | Optional secret, sent as the header `X-App-Key`, if the Development Team asks for one. Never shown in the browser.                                                                                                                                                                             |
| `EVENTS_SYNC_MINUTES` | Minutes between automatic syncs. Default 30. `0` = only when someone presses Sync.                                                                                                                                                                                                             |
| `EVENTS_PAST_DAYS`    | Events that ended more than this many days ago are left out. Default 90. `0` = only events that are not over yet. `99999` = everything.                                                                                                                                                        |

With **no address**: local testing uses four made-up sample events so the button can be tried (the button works the same). A real installation says plainly that the address is missing and creates nothing.

### What the Development Team's events API must give us

**The real reply (seen on 14 December 2026)** is one list with no paging, and each event has only four facts:

```json
{
  "success": true,
  "events": [
    {
      "event_id": 3139,
      "event_name": "12th Module : Industry 4.0 and AI in Supply Chain Management",
      "start_time": "2027-03-20T11:00:00+05:30",
      "end_time": "2027-03-20T17:00:00+05:30"
    }
  ]
}
```

There is **no venue, no online/in-person, no status and no way to tell a Capacity Building Program from any other event** (summits, seminars and meets are in the same list). So synced programs have no venue and show as in person. If the format changes, one table has to be adjusted: `FIELDS` in [`src/lib/events/mapEvent.ts`](../src/lib/events/mapEvent.ts). Nothing else changes. Besides this shape the app also reads the usual ones:

Accepted shapes of the reply:

- a plain list: `[ {...}, {...} ]`
- a list in a wrapper: `{ "events": [...] }`, `{ "results": [...] }`, `{ "data": [...] }` or `{ "items": [...] }`
- one page of many (Django style): `{ "count": 40, "next": "https://…?page=2", "results": [...] }`. The app follows `next` (same website only, https, at most 20 pages).

Field names tried for each fact (the first one present is used):

| Fact                | Names tried                                                                                      |
| ------------------- | ------------------------------------------------------------------------------------------------ |
| Event id (digits)   | `event_id`, `id`, `pk`, `eventId`, `event_no`                                                    |
| Title               | `title`, `name`, `event_name`, `event_title`                                                     |
| Start date          | `start_date`, `start_time`, `from_date`, `start`, `event_date`, `date`, `start_datetime`, …      |
| End date            | `end_date`, `end_time`, `to_date`, `end`, `end_datetime`, `ends_at`, … (missing = start day)     |
| Venue               | `venue`, `location`, `place`, `address`                                                          |
| Online or in person | `delivery_mode`, `mode`, `event_mode`, `event_type`, `type`, `format`, or `is_online` / `online` |
| Cancelled           | `is_cancelled`, `cancelled`, or a `status` that says cancelled                                   |

Dates may be `2026-12-13`, `13-12-2026` (day first) or a full date-time (shown in India time).

### Questions for the Development Team

1. ~~The address of the events API.~~ **Given and working: `GET https://mcciapune.com/events/api/feedback/events/`**, now set in the app. It answered `HTTP 500 {"success": false, "message": "Unable to fetch events."}` earlier on 14 December 2026 and `HTTP 200` a little later, so it may fail from time to time; Sync then shows their message and changes nothing. **On 16 December 2026 it answered `HTTP 404 Not Found` every time** (also for `https://mcciapune.com/events/`), from the app and from a plain browser request, so the address seems to have been moved or switched off. Sync then says "The events list was not found on the MCCIA website (HTTP 404)…" and changes nothing. The Development Team needs to restore it or give the new address (set it in `EVENTS_API_URL`).
2. ~~Does it need a key?~~ No key was needed on 14 December 2026. Please say if one will be required.
3. ~~A sample reply.~~ Seen: 2,781 events, each with `event_id`, `event_name`, `start_time`, `end_time`.
4. ~~All events or only the coming ones? Paging?~~ **All events since 2018 in one reply (about 500 KB), no paging.** Could the list take a "from" date so that we do not have to fetch the old ones each time?
5. Which events should become programs: all, or only those marked for a Capacity Building Program? **There is no such field today.** Could one be added (for example `category` or `is_cbp`), and could `venue` and online/in-person be added too? Until then the app brings in every event of the last 90 days and all the coming ones.
6. Is the **event id** the same number as the `event_id` in the emailed feedback links?

---

## 2. The main screen at the event (the live counter)

### What people see

- **The main screen** is a page for the projector: `/present/event/{event id}` (for example `https://…/present/event/2868`). It shows the event name and one huge number, **Feedback received**, that climbs by one each time someone submits. Press **F** (or double-click) for full screen. Participants see how many have already shared their feedback.
- **The presenter's page** is `/present/event/{event id}/presenter`, made for a phone or a laptop. It shows the same live number, how many answered each question (Q1 … Q5), and has **Start the count again** (admins only, with a confirmation) to set the counter back to zero, for example after testing. There is no switch of views: the main screen always shows the big number.
- Both pages need a staff sign-in (admin, presenter or super admin). The event's card on the program page has links to both: **Open the main screen** and **Presenter's page**.

### What is counted

Each time a participant submits the emailed feedback form, the app passes it to the Development Team's API. **Only when their API accepts it** (HTTP 200 and `success: true`) the counter goes up by one, and so does the counter of every question that was answered. A refused or failed submission is not counted.

Only **numbers** are kept (`event_feedback_stats`: total and count per question). No names, no answers and no tokens. The answers stay with the Development Team.

Things to know:

- It counts the feedbacks that were sent **through this app**. Feedback sent some other way, or answered in an app session (self-paced or live), is not part of this counter.
- Questions are named from the feedback form published for the event (Admin → program → Event feedback). If none is published yet, they show as "Question 1", "Question 2", …
- The counter lives in the app's own storage, so it survives a restart. It does not exist on Vercel.

### Using it at a Capacity Building Program

1. Make sure the event is in the program list (press **Sync**) and its feedback form is published.
2. On the laptop that is connected to the projector, sign in and open **Open the main screen** from the event's card. Press **F**.
3. The presenter can open **Presenter's page** on their phone to watch the same number and the count for each question.
4. Before the event, if you tested it, press **Start the count again**.

---

## For the backend developer

The contract additions (all under the admin sign-in):

| Endpoint                                      | Who                | What                                                                      |
| --------------------------------------------- | ------------------ | ------------------------------------------------------------------------- |
| `GET /events/sync`                            | all staff          | `EventSyncStatus`: configured, source, automatic minutes, last result     |
| `POST /events/sync`                           | super admin, admin | Fetch and apply now. 503 `EVENTS_NOT_CONFIGURED`, 502 `EVENTS_API_FAILED` |
| `GET /event-feedback/{eventId}/screen`        | all staff          | `EventScreen`: mode, total, per question                                  |
| `POST /event-feedback/{eventId}/screen/reset` | super admin, admin | Counter back to zero (audited)                                            |

Also: `Program.company_id` and `Program.company` can be `null`, and `ProgramInput.company_id` is optional. The tables are in [`db/schema.sql`](../db/schema.sql) (`programs.company_id` is nullable; new table `event_feedback_stats`). Reference code: `src/mock/eventSync.ts`, `src/mock/eventStats.ts`, `src/lib/events/mapEvent.ts`; tests next to them; `scripts/smoke-production.ts` runs a whole sync and counter with stand-in servers; `e2e/events.spec.ts` checks the screens in a browser.

If the Development Team prefers to **keep the count themselves**, the alternative is an API that returns the number of completed feedbacks per event (and per question). The main screen would then read that instead of counting on this side.
