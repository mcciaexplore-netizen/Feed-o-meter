# MCCIA Pulse: rules the backend must enforce

The frontend checks many of these too, but **only the backend's checks count**: phones can be tampered with. The mock backend (`src/mock`) follows every rule below. When in doubt, compare your API's behaviour with the mock's.

Error codes and shapes are in [API-CONTRACT.md](API-CONTRACT.md). Tables are in [DATABASE-SCHEMA.md](DATABASE-SCHEMA.md).

## 1. Mobile numbers

Clean every mobile number **before matching and before storing**. The same rule applies everywhere: portal sync, `POST /join`, and admin edits.

1. Remove everything that is not a digit (spaces, dashes, brackets, dots, the leading `+`).
2. If the result has 12 digits and starts with `91`, drop the `91`.
3. If it has 13 digits and starts with `091`, drop the `091`.
4. If it has 11 digits and starts with `0`, drop the `0`.
5. The result must be exactly 10 digits, starting with 6, 7, 8 or 9. Otherwise the number is invalid: return `MOBILE_INVALID` from `POST /join`, or a per-row error in the sync response.

| Input | Stored |
|---|---|
| `+91 98765 43210` | `9876543210` |
| `+91-98765-43210` | `9876543210` |
| `919876543210` | `9876543210` |
| `09876543210` | `9876543210` |
| `(098) 765-43210` | `9876543210` |
| `12345`, `5876543210` | invalid |

Reference implementation and tests: `src/lib/rules/mobile.ts` and `src/lib/rules/rules.test.ts`.

## 2. Participant tokens

- The token comes in the `X-Participant-Token` header. **Never accept it from a query string**, and never write it to access logs.
- Tokens are 32 random bytes, base64url encoded. They must not contain or be derived from the name, mobile or any ID.
- For each request, resolve the token in this order:
  1. `program_participants.access_token`
     - `token_revoked_at` is set → `TOKEN_REVOKED`
     - `token_expires_at` has passed → `TOKEN_EXPIRED`
  2. `join_tokens.token`
     - its `revoked_at` is set, or the enrolment's `token_revoked_at` is set → `TOKEN_REVOKED`
     - its `expires_at` has passed → `TOKEN_EXPIRED`
  3. The sha256 of the token is in `revoked_access_tokens` → `TOKEN_REVOKED`
  4. Otherwise → `TOKEN_INVALID`. An empty or missing header → `TOKEN_MISSING`.
- A token only works for sessions of **its own program**. Any other session → `NOT_IN_PROGRAM`.
- Default expiry: program end date 23:59 IST + 30 days.
- **Regenerate link** (`POST /programs/{id}/participants/{participantId}/regenerate-token`):
  - store the sha256 of the old token in `revoked_access_tokens`, and revoke that person's join tokens
  - create a new token and reset `link_sent_at`, `first_opened_at` and `wrong_person_reported_at`
  - write an `audit_log` row
- `GET /me` with a WhatsApp-link token sets `first_opened_at` the first time.
- `POST /me/report-wrong-person` sets `wrong_person_reported_at` and writes `audit_log`. It does **not** revoke the token; an admin decides whether to.

## 3. Join code (`POST /join`)

1. **Rate limit**:
   - 10 requests per minute per IP
   - 5 attempts per join code + mobile number per 15 minutes
   - Over either limit → `RATE_LIMITED` with `details.retry_after_sec`
2. Find the session whose `join_code` matches **and whose status is not `closed`**. If there is none → `JOIN_CODE_INVALID`.
3. Clean the mobile number (§1). If it is invalid → `MOBILE_INVALID`.
4. Look for an enrolment (`program_participants`, not revoked) in that session's program whose participant has this mobile number.
   - **Found**: this is the registered person.
     - Issue a **new** row in `join_tokens`. **Never return the person's WhatsApp token**: anyone who knows a mobile number could then take over that link.
     - Set `program_participants.join_code_used_at`.
     - Set `session_participations.join_code_used_at` (create the row with `join_source = join_code` if needed).
   - **Not found, and `sessions.allow_walkins` is true**:
     - Reuse a `participants` row with this mobile if one exists (a person from another program); otherwise create one with `source = walk_in`.
     - Create an enrolment with `enrolment_source = walk_in`.
     - Issue a join token.
   - **Not found, walk-ins off** → `MOBILE_NOT_REGISTERED`.
5. Write `audit_log` with `action = participant.join_code` or `participant.walkin_join`. In `details`, record `name_entered`, `name_matches` (the entered name compared with `full_name`, ignoring case and spaces) and `ip`.
6. Response: `{ token, session_id, first_name, is_walkin }`.

Reports flag every participation where a join code was used (`join_code_used`), so admins can spot misuse.

## 4. Session status checks

| Status / time | Participant reads state | Participant answers |
|---|---|---|
| `draft` | `SESSION_NOT_LIVE` (the phone shows a waiting page and keeps polling) | `SESSION_NOT_LIVE` |
| `live`, before `opens_at` | state with `is_open = false` | `SESSION_NOT_OPEN_YET` |
| `live`, inside the window | normal | allowed (see §5) |
| `live`, after `closes_at` | state with `is_open = false` | `SESSION_CLOSED` |
| `closed` | state with `status = closed` (the phone shows the thank-you page and score) | `SESSION_CLOSED` |

- **Start** (`draft → live`): set `started_at`. For presenter pace, set `current_slide_id` to the first slide.
- **End** (`live → closed`): set `ended_at`. Any running quiz timer ends.
- **Reopen** (`closed → live`): allowed for `super_admin` and `admin`. If another open session now uses this session's join code, generate a new code.
- Each of these writes an `audit_log` row.
- Bump `sessions.version` on **every** change that affects what screens show: slide change, reveal, lock, timer, new response, moderation, and participant count. Realtime depends on it.

## 5. Responses

- **One response per participant per slide per session**, enforced by `UNIQUE (session_id, slide_id, participant_id)`. A second submission either updates the row (when changes are allowed) or is rejected.
- **Changing an answer** (feedback slides): allowed only when `settings.allow_change_answer` is true **and** the slide is not locked **and** the session is open. Otherwise → `ANSWER_LOCKED`. Quiz answers can never be changed.
- **Idempotent retries**: phones resend after network errors with the same `client_submission_id`. If a response with that id already exists for this participant and slide, return it with `replayed: true` and change nothing. This must not count as a change or a second answer.
- **Presenter pace**: the slide must be the session's `current_slide_id` → otherwise `SLIDE_NOT_ACTIVE`.
- **Audience pace**: any interactive slide of the session's deck may be answered, in any order.
- `voting_locked` on the slide → `VOTING_LOCKED`.
- Content slides (heading, image, leaderboard and so on) → `SLIDE_NOT_INTERACTIVE`.
- The slide must belong to the session's deck → `SLIDE_NOT_FOUND`.
- **Answer validation**: reject with `INVALID_ANSWER` and a plain-language message. Reference: `src/mock/answers.ts`.
  - **multiple_choice**: every id is an `option` of this slide, with no duplicates. Exactly one id unless `multi_select`, and at most `max_selections` ids.
  - **quiz_select**: ids are options of this slide. Exactly one id unless the slide has more than one correct option.
  - **word_cloud**: at most `max_entries` entries, each at most `max_words_per_entry` words and 60 characters. Store `value_text` normalised (lowercase, single spaces). When `profanity_filter` is on, store the answer but leave it out of projector results.
  - **open_ended**: 1 to `char_limit` characters after trimming.
  - **scales**: keys are `statement` options of this slide; values are integers from `min` to `max`. If `required`, every statement must be rated.
  - **ranking**: a permutation of every option id (each exactly once).
  - **hundred_points**: keys are options; values are integers ≥ 0 that add up to **exactly 100**.
  - **grid_2x2**: keys are options; x and y are within `min` to `max`.
  - **guess_number**: a number within `min` to `max`.
  - **quick_form**: keys are `form_field` options; values match `field_type` (a number for number fields, `true`/`false` for checkboxes, a valid email, one of the `choices` for dropdowns). Required fields must be present, and a required checkbox must be `true`.
- Write `response_items` for every response (one row per option, rating, word and so on; see DATABASE-SCHEMA.md). Replace them when an answer changes.
- Open ended answers with `moderation` on are stored with `moderation_status = pending` and appear on the projector only once approved.
- **`POST /sessions/{id}/complete`** (audience pace): every slide with `required` must have a response, otherwise `INVALID_ANSWER`. Set `completed_at`.

## 6. Quiz timing and scoring

- `start_quiz` sets `quiz_started_at = UTC_TIMESTAMP(3)` and `quiz_ends_at = quiz_started_at + time_limit_sec` (in MySQL: `DATE_ADD(UTC_TIMESTAMP(3), INTERVAL ? SECOND)`).
- Starting an already-running quiz does nothing. Starting an ended one restarts it **only** after `reset_slide`.
- Before the start → `QUIZ_NOT_STARTED`.
- Accept an answer only if it is **received by `quiz_ends_at + 1 second`** (1 s grace for network delay). Later → `QUIZ_TIME_UP`. Use the server clock, never a time sent by the phone.
- `response_time_ms` = server receive time − `quiz_started_at`.
- **Correct**:
  - quiz select: the chosen set equals the set of correct options exactly. With several correct options, all must be picked and nothing else.
  - type answer: matches any accepted answer, ignoring case and extra spaces (normalise both: trim, collapse inner spaces, lowercase, Unicode NFKC).
- **Points** (only the backend calculates them; never trust the phone):

  ```
  if not points_enabled or not correct: points = 0
  elif not speed_bonus:                 points = 1000
  else:
      t = min(max(response_time_ms, 0), time_limit_ms)
      points = round(500 + 500 * (1 - t / time_limit_ms))
  ```

  For example, with a 20 s limit, an answer at 5 s scores 875, at 10 s 750, at 20 s or in the grace second 500, and an instant answer 1000. Reference and tests: `src/lib/rules/scoring.ts`.
- Use **JavaScript-style rounding**: halves round up, so 667.5 becomes 668. Calculate points in your application code. If you calculate them in MySQL, use exact `DECIMAL` arithmetic: `ROUND()` rounds halves away from zero for exact values (the same for positive numbers), but for `DOUBLE`/`FLOAT` values it uses the platform's rounding (often round-half-to-even), so `ROUND(666.5e0)` gives 666 where the formula needs 667 (checked on MySQL 8.4).
- **Do not reveal correctness early**:
  - The submit response never says whether the answer was right.
  - `is_correct` on options, `accepted_answer` options and `correct_value` are **never** sent to phones.
  - After `quiz_ends_at`, `participant-state.quiz_outcome` carries the result: correct, points, correct options, total and rank.
- **Leaderboard** (per session):
  - Total points per participant across the session's quiz slides.
  - **Competition ranking**: equal points share a rank (1, 2, 2, 4).
  - Display name is first name + last name initial ("Rahul S.").
  - Players with 0 points still count in `total_players`.
- **Program report**: shows each participant's total quiz points across **all** quiz sessions in the program, plus a program rank.
- `reset_slide` deletes that slide's responses and items (and Q&A for a qna slide), clears the slide state, and writes `audit_log` with the number of rows removed. Ask for confirmation in the UI; the API itself just does it.

## 7. Who can see names

| Place | Names? |
|---|---|
| Projector and live results (`/sessions/{id}/live` `results`, `/slides/{id}/results`) | **No**. Exceptions: leaderboard display names (first name + initial); open ended and Q&A `author_name` only when the slide setting `show_names_on_projector` is on |
| Presenter laptop: `/slides/{id}/responders` | Yes (full names of who has and hasn't answered). Never shown on the projector |
| Phones (`participant-state`) | Only their own data. Combined results without names. Leaderboard display names |
| Admin reports (`/sessions/{id}/report`, `/programs/{id}/report`) | Full identity: name, mobile, company, department, designation, employee code |
| Trainer report and trainer view (phase 5) | **Never** participant names. Combined scores only |
| Company report | Names only with `?include_names=true` |

Speaker notes and correct answers are admin-only (`GET /decks/{id}`, `/live`).

## 8. Decks and templates

- **Creating a session from a template copies the deck**: a new `decks` row with `source_deck_id`, plus every slide and option with new ids. `sessions.deck_id` points at the copy, and `source_template_id` at the template. Editing the template later never touches existing sessions.
- When creating a session: if the deck has no `join_instructions` slide **and** `pace_mode = presenter`, insert one at position 0. Audience-paced sessions skip it.
- Join code: 6 random digits, unique among sessions whose status is not `closed`. Retry on collision.
- Do not let a deck be deleted while a session uses it (`DECK_HAS_SESSIONS`).
- Editing slides of a session that already has responses is allowed for content and wording. Changing the **type** or **removing options** that have responses should be refused with `CONFLICT`.
- `PUT /decks/{id}/slides/order` must contain every slide id of the deck exactly once. Positions are unique and MySQL cannot defer the check, so update them inside one transaction in two steps: first move every slide of the deck out of the way (`position = position + 1000`), then set the final positions. The same applies to `slide_options` when options are reordered.

## 9. Registration portal sync

See [REGISTRATION-PORTAL-INTEGRATION.md](REGISTRATION-PORTAL-INTEGRATION.md). In short:
- It is an upsert. Rows are matched in this order: `registration_id` within the program, then `person_id`, then the cleaned mobile number.
- Bad rows go in `errors` and do not fail the whole request.
- `remove_missing` revokes the links of registered (not walk-in) enrolments that are not in the list.

## 10. Rate limits (suggested)

| Endpoint | Limit |
|---|---|
| `POST /auth/login` | 10 per minute per IP |
| `POST /join` | 10 per minute per IP, and 5 per join code + mobile per 15 minutes |
| Participant endpoints | 120 per minute per token (polling every 1.5 s is 40 per minute) |
| `POST /sessions/{id}/responses` | 30 per minute per token |
| `POST /sessions/{id}/qna` | `max_questions_per_participant` per slide (`QNA_LIMIT_REACHED`), plus 10 per minute |

## 11. Timestamps and clocks

- Every response that drives a countdown includes `server_now` (`live`, `participant-state`), so phones can correct their clock. Use the same clock for `server_now`, `quiz_started_at` and `quiz_ends_at`. In a multi-server setup, use the database clock (`UTC_TIMESTAMP(3)`), not each server's own time.
- Return all timestamps in ISO 8601 UTC with milliseconds (`2026-12-12T09:30:00.000Z`).
- **MySQL stores `DATETIME(3)` without a time zone.** Every connection must use UTC (`SET time_zone = '+00:00'`, or the driver setting, e.g. `timezone: 'Z'` in mysql2), and every value written must be UTC. Otherwise `CURRENT_TIMESTAMP(3)` defaults and driver conversions silently store IST, and quiz timers and reports are off by 5 h 30 min. Convert to IST only for display.
- Return booleans as JSON `true`/`false`, not MySQL's `1`/`0`, and JSON columns as objects, not strings.

## 12. Audit log

Write `audit_log` for:
- resets, deletes and link regenerations
- session start, end and reopen
- moderation decisions
- join-code entries and walk-ins
- wrong-person reports
- participant sync

Include enough in `details` to understand later what happened (counts, names entered, before/after values).
