# MCCIA Feed-O-Meter: Development Team integration (emailed feedback links)

How the feedback page of this app works with the two APIs of the Development Team (their spec: `MCCIA_Feedback_Integration`). Read this with that spec. If this page and the spec disagree, the spec wins and this page needs fixing.

## Who does what

| Activity                                                                  | Team               |
| ------------------------------------------------------------------------- | ------------------ |
| Choosing participants, creating the token, building and emailing the link | Development Team   |
| Checking the link (API 1) and storing the answers (API 2)                 | Development Team   |
| The feedback page, the questions, the answers on screen, the messages     | AI team (this app) |

Our app never touches their database. It only calls the two APIs.

**Live counter.** When API 2 accepts a feedback (HTTP 200 and `success: true`), our server adds one to a counter for that event and to the counter of each question that was answered, for the main screen at the event ([EVENTS-SYNC.md](EVENTS-SYNC.md)). Only the numbers are kept, never the answers or the token. A refused or failed save is not counted.

## The link

```
https://<this app>/{event_id}/{participant_id}?token={unique_token}
```

Example: `https://<this app>/2868/101?token=UNIQUE_SECRET_TOKEN`. The page (`src/app/[eventId]/[participantId]/page.tsx`) reads all three values.

- **The token is the credential.** `event_id` and `participant_id` alone prove nothing: the page shows no question until API 1 accepts the token.
- `event_id` is the MCCIA event id. In this app it is the **program's `external_program_id`**, which must be digits only.
- Both ids must be digits. Anything else shows the "page not found" screen. A link with no token shows "This link is incomplete".

## What happens, step by step

```mermaid
sequenceDiagram
  participant P as Participant's phone
  participant A as This app (server)
  participant D as Development Team API
  P->>A: opens /2868/101?token=...
  A->>D: API 1  POST /session/validate/  {event_id, participant_id, token}
  D-->>A: 200 valid | 200 Completed | 400 | 403 | 410
  A-->>P: questions, or the matching message
  Note over P: answers, one question per screen
  P->>A: Submit
  A->>D: API 2  POST /response/save/  {event_id, participant_id, token, responses[all]}
  D-->>A: 200 success | 400 | 403 | 410 | already completed
  A-->>P: "Thank you!" only after a real success
```

1. **Open.** The page calls API 1 once. It also fetches the questions at the same time (our own `GET /event-feedback/{event_id}/form`), but shows nothing until API 1 says the link is good.
2. **Fill in.** One question per screen with a progress bar, Back and Next, and required-question checks. Answers are kept on the phone only (never sent) so a closed browser does not lose them. The draft never contains the token and is deleted after a successful save.
3. **Submit.** All answers go in **one** request to API 2. There is never a request per question.
4. **Confirm.** "Thank you! Your feedback has been submitted successfully." appears **only** after API 2 answered HTTP 200 **and** `success = true`.

## How replies are judged

The spec says never to assume a request worked. Every reply is judged by the HTTP status **and** the JSON body (`src/lib/api/devteam.ts`, covered by `src/lib/devteam/devteam.test.ts`).

| API 1 reply                                                                  | What the participant sees                                                                        |
| ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| 200, `success: true`, `valid: true`                                          | The questions                                                                                    |
| 200 with `status: "Completed"` (or 409 with it)                              | "You have already submitted your feedback. Thank you for your response!" The form is never shown |
| 200 with anything else (for example `valid: false`, an empty body)           | "This link is not valid"                                                                         |
| 400                                                                          | "We could not open this link. Please check that you copied the whole link"                       |
| 403 (invalid or revoked)                                                     | "This link is not valid"                                                                         |
| 410                                                                          | "This feedback link has expired"                                                                 |
| No connection, timeout, or our server could not reach theirs (502, 503, 504) | "Could not connect" (check the internet, or the service may be busy) with a **Try again** button |
| Any other status                                                             | "Something went wrong" with **Try again**                                                        |

| API 2 reply                                                 | What happens                                                                                                                                                            |
| ----------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 200 and `success: true`                                     | Thank-you screen. The draft on the phone is deleted                                                                                                                     |
| 200 with `success: false`, or an empty body                 | Error message. Answers are kept. The thank-you is **not** shown                                                                                                         |
| 409, or any reply with `status: "Completed"` and no success | "You have already submitted your feedback"                                                                                                                              |
| 403 / 410                                                   | "Not valid" / "Expired" screen. The draft stays on the phone                                                                                                            |
| 400                                                         | "Some answers could not be accepted. Please check them and press Submit feedback again"                                                                                 |
| No connection                                               | "Not sent yet. Your answers are kept on this phone. Trying again…" It retries by itself (up to 5 times, with longer pauses), then asks the person to press Submit again |

A retry after a lost reply is safe: the Development Team prevents duplicates, and a second save is shown as "already submitted".

## What we send in `responses`

```json
{ "question_id": 1, "question": "How was the trainer?", "answer": "Very Good" }
```

- `question_id` is a whole number from the numbered form of the event (next section). `answer` is **always a string**. The array is never empty.
- `question` is the text the participant read, so a saved answer can be understood without the form. It is the slide title; on a rating slide with several statements it is `title: statement`. **This field is an addition to the agreed spec** (see question 12 below).
- Questions the person left empty are not sent. Required questions cannot be skipped.
- A **rating slide** has several statements. Each statement has its own `question_id` and its answer is the rating as text, for example `"4"`.
- Other types are written as plain text (`src/lib/rules/answerText.ts`, the same text the reports use):

| Question type    | `answer`                                |
| ---------------- | --------------------------------------- |
| Multiple choice  | The chosen labels joined with `; `      |
| Word cloud       | The words joined with `, `              |
| Open ended       | The text                                |
| Ranking          | `1. Item; 2. Item; …`                   |
| 100 points       | `Option: 40; Option: 60`                |
| 2x2 grid         | `Item (x, y); …`                        |
| Guess the number | The number as text                      |
| Quick form       | `Field: value; …` (checkbox: Yes or No) |

## The numbered form (questions are managed here)

An admin opens the program, checks that **MCCIA event ID** is set (digits, for example `2868`), and presses **Publish form** on the _Emailed feedback form_ card. That copies a template into a numbered form for the event.

- Question numbers start at 1 and are given in the order of the form. A rating slide uses one number per statement.
- **Publishing again keeps the number of every question that is still in the template**, so answers already saved stay correct. New questions get the next number. **A number is never reused**, even after its question was removed (`highest_question_id`).
- Only answerable types are in the form. Quiz, Q&A and content slides are left out.
- One event has one form, and one form belongs to one program: two programs cannot share an event id.
- Our API for this: `GET` and `PUT /programs/{id}/event-feedback` (admin) and `GET /event-feedback/{event_id}/form` (public, questions only). See [API-CONTRACT.md](API-CONTRACT.md). Table: `event_feedback_forms` in [DATABASE-SCHEMA.md](DATABASE-SCHEMA.md).

## Settings

All in `.env.example`.

| Variable                           | Meaning                                                                                                                                                                                             |
| ---------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `NEXT_PUBLIC_DEVTEAM_API_MODE`     | `proxy` (default): this app's **server** calls the Development Team, so **no CORS setting is needed on their side**. `direct`: the browser calls them, so they must allow this app's domain in CORS |
| `DEVTEAM_API_BASE_URL`             | Their address, for example `https://mcciapune.com/events/api/feedback`. The app adds `/session/validate/` and `/response/save/` (with the trailing slash, as in their spec). **Server only**        |
| `DEVTEAM_APP_KEY`                  | Optional shared secret sent as `X-App-Key` in proxy mode (spec section 8D asks the teams to agree an application-level check for server-to-server calls)                                            |
| `NEXT_PUBLIC_DEVTEAM_API_BASE_URL` | Their address for `direct` mode only                                                                                                                                                                |

If `DEVTEAM_API_BASE_URL` is empty and `NEXT_PUBLIC_USE_MOCK=true`, the built-in stand-in answers instead (local testing). On Vercel set `NEXT_PUBLIC_USE_MOCK=false` and `DEVTEAM_API_BASE_URL`.

**Proxy mode** (`src/lib/api/devteamServer.ts`) also: checks the body shape before forwarding, limits guessing (30 failed attempts per 15 minutes per address; people opening good links never use this up, so a hall sharing one Wi-Fi is fine), never logs the token or the answers, and replies with `Cache-Control: no-store`.

## Token handling (spec section 8A)

- The token is read from the URL and sent **unchanged** in both calls. It is never changed, never shown, and never put in a URL we call (it is in the JSON body only).
- It is not written to logs, analytics or the saved draft. The page sends no referrer to other sites and asks search engines not to index it.
- **HTTPS only.** The app refuses to send anything to a `DEVTEAM_API_BASE_URL` that does not start with `https://` (only `http://localhost` is allowed, for testing a copy of their API on this PC), and the first-time setup asks again if such an address is typed. The link that reaches the participant is https once the app is hosted behind a certificate (see RUNNING.md).

## Testing without their API

In local mock mode (`npm run dev`) the app contains a stand-in that follows their spec: the same two endpoints, JSON and status codes (`src/mock/devteam.ts`). Open **http://localhost:3000/dev** and use the _Emailed feedback links_ list:

| Link                                           | Result                                             |
| ---------------------------------------------- | -------------------------------------------------- |
| Valid links (events 2868 and 2871)             | The form. Submitting saves and shows the thank-you |
| Already submitted                              | The "already submitted" message                    |
| Expired link                                   | The expiry message (410)                           |
| Revoked link                                   | The "not valid" message (403)                      |
| Wrong token, token of another person, no token | "Not valid" / "incomplete"                         |

A link is used up after a successful save. **Reset seed data** on the Dev tools page makes them fresh again.

## Questions for the Development Team

Things the spec does not say. The app handles each possibility, but please confirm.

1. **Second save.** What does API 2 return when feedback is already `Completed`? We treat HTTP 409, or any reply with `status: "Completed"` and no `success: true`, as "already submitted".
2. **Is `answer` always text?** We always send a string, even for ratings (`"4"`). Can it be a number or a list instead?
3. **Error bodies.** We read `message`, then `error`, then `detail` for the text. Which field do you use?
4. **Checks on `question_id`.** Does API 2 check the ids, or store whatever it gets? (Our numbers are per event and start at 1.)
5. **How do we read the saved answers?** The two APIs only write. Reports of emailed feedback (every answer next to the person) need the data back: an export, a read API, or a copy. Please tell us which you will provide. Until then the reports cover the answers collected inside Feed-O-Meter (live and self-paced sessions), not the emailed ones.
6. **Server-to-server check.** Do you want an `X-App-Key` header (or something else) in proxy mode?
7. **Event id.** We use the program's `external_program_id` as `event_id`. Is that the right mapping?
8. **Languages.** Should the form follow the language the email was sent in? (All text is in one strings file, ready for Hindi and Marathi.)
9. **The address.** Their document says `https://mcciapune.com/api/feedback/session/validate/` and `.../response/save/`. The address we were later given is `https://mcciapune.com/events/api/feedback` (so `https://mcciapune.com/events/api/feedback/session/validate/` and `.../response/save/`), and that is what the app is set to use. On 11 December 2026 a test request with an invented token to both addresses answered `404 Not Found`, so please confirm the exact address and that the two endpoints are live.
10. **Events API.** The address `GET https://mcciapune.com/events/api/feedback/events/` is set in the app for the Sync button and works (no key; one answer of `HTTP 500 Unable to fetch events.` earlier on 14 December 2026, then `HTTP 200` with 2,781 events: `event_id`, `event_name`, `start_time`, `end_time`). Still open: which events are Capacity Building Programs (there is no field for it), the venue and online/in-person, and whether the list can take a "from" date so that the old events need not be sent each time. The full list of questions is in [EVENTS-SYNC.md](EVENTS-SYNC.md).
11. **A count of completed feedbacks (optional).** Instead of counting on our side, we could read from you how many feedbacks are completed per event (and per question). That would also count feedbacks that did not pass through our server.
12. **Extra field `question`.** Each item in `responses` now also carries `question` (the question text, a string of up to 1000 characters). Does API 2 accept an item with a field it does not list, and will you store it? If it rejects unknown fields (HTTP 400), the saves fail until this is removed from `src/lib/devteam/responses.ts`.

## Checklist from the spec (section 9)

- [x] Validation API endpoint configured (`DEVTEAM_API_BASE_URL`)
- [x] Save API endpoint configured
- [x] `event_id`, `participant_id` and `token` read from the URL
- [x] Validation called when the link opens, before any question
- [x] Questions shown only after validation succeeds
- [x] Expired, invalid, revoked and already-completed links handled
- [x] Question ids and answers captured
- [x] All answers sent in one request
- [x] API success and failure handled by status and body
- [x] Confirmation shown only after a successful save
- [ ] Complete integration tested with their real sample event and participant IDs: needs their API (tested here against the stand-in)
- [ ] Hosted application URL and test results shared with the Development Team
