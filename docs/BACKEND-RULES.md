# MCCIA Feed-O-Meter: rules the backend must enforce

The frontend checks many of these too, but **only the backend's checks count**: phones can be tampered with. The mock backend (`src/mock`) follows every rule below. When in doubt, compare your API's behaviour with the mock's.

Error codes and shapes are in [API-CONTRACT.md](API-CONTRACT.md). Tables are in [DATABASE-SCHEMA.md](DATABASE-SCHEMA.md).

## 1. Mobile numbers

Clean every mobile number **before matching and before storing**. The same rule applies everywhere: portal sync, `POST /join`, and admin edits.

1. Remove everything that is not a digit (spaces, dashes, brackets, dots, the leading `+`).
2. If the result has 12 digits and starts with `91`, drop the `91`.
3. If it has 13 digits and starts with `091`, drop the `091`.
4. If it has 11 digits and starts with `0`, drop the `0`.
5. The result must be exactly 10 digits, starting with 6, 7, 8 or 9. Otherwise the number is invalid: return `MOBILE_INVALID` from `POST /join`, or a per-row error in the sync response.

| Input                 | Stored       |
| --------------------- | ------------ |
| `+91 98765 43210`     | `9876543210` |
| `+91-98765-43210`     | `9876543210` |
| `919876543210`        | `9876543210` |
| `09876543210`         | `9876543210` |
| `(098) 765-43210`     | `9876543210` |
| `12345`, `5876543210` | invalid      |

Reference implementation and tests: `src/lib/rules/mobile.ts` and `src/lib/rules/rules.test.ts`.

**A mobile number is not unique to one person.** Two registered people can share an office number, so `participants.mobile` is indexed but not unique. Wherever a mobile number is used to find a person (join code, portal sync), the **name** must also be checked when more than one person has that number (§3, §9).

**Name comparison** (reference: `nameMatch` and `pickByName` in `src/lib/rules/text.ts`):

- Normalise both names: Unicode NFKC, lowercase, replace `. , ' - _` with spaces, then trim and collapse spaces. "Rahul S. Sharma" becomes "rahul s sharma".
- **Exact**: the normalised full names are equal.
- **First name**: the first words are equal.
- To pick one person from several: if exactly one has an exact match, pick them. Otherwise, if exactly one has a first-name match, pick them. Otherwise it is unclear.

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

1. **Rate limit** (only **failed** attempts count: an unknown code, an invalid number, or a number that is not registered. People joining successfully never use up the allowance, because a training hall shares one Wi-Fi address and a company often shares one office number among many colleagues. We tested 12 people on one number and 40 joins from one address):
   - 5 failed attempts per join code + mobile number per 15 minutes
   - 30 failed attempts per IP per 15 minutes
   - 300 successful joins per IP per 10 minutes (only to stop a flood)
   - Over a limit → `RATE_LIMITED` with `details.retry_after_sec`
2. Find the session whose `join_code` matches **and whose status is not `closed`**. If there is none → `JOIN_CODE_INVALID`.
3. Clean the mobile number (§1). If it is invalid → `MOBILE_INVALID`.
4. Find the **candidates**: active enrolments in that session's program (not revoked, not linked) whose person has this cleaned mobile number. If any of them are registered (`enrolment_source = registration`), use only the registered ones.
   - **Exactly one candidate**: that is the person (`match_method = mobile`).
   - **Several candidates** (a shared number): pick by the typed name (§1, name comparison).
     - Name settles it → that person (`match_method = mobile_and_name`).
     - Still unclear → **create a walk-in flagged for review**: a new `participants` row (`source = walk_in`, the typed name, this mobile) and an enrolment with `enrolment_source = walk_in`, `needs_review = TRUE`, `review_reason = shared_mobile_unclear` (`match_method = needs_review`). Do this **even if walk-ins are off** for the session, because the number does belong to this program. An admin links them to the right person later (§3a).
     - If an earlier walk-in enrolment in this program has this number and exactly the typed name, reuse it rather than creating another.
   - **No candidate, and `sessions.allow_walkins` is true**: a walk-in (`match_method = walk_in`). Reuse a `participants` row with this number only if the name also picks it (a person from another program); otherwise create one with `source = walk_in`. Create an enrolment with `enrolment_source = walk_in`.
   - **No candidate, walk-ins off** → `MOBILE_NOT_REGISTERED`.
5. Then, for whoever was chosen:
   - Issue a **new** row in `join_tokens` (with `match_method`). **Never return the person's WhatsApp token**: anyone who knows a mobile number could then take over that link.
   - Set `program_participants.join_code_used_at`.
   - Set `session_participations.join_code_used_at`, creating the row with `join_source = join_code` if this person has none for the session.
6. Write `audit_log`:
   - `action` = `participant.join_code`, `participant.walkin_join` or `participant.join_needs_review`
   - `details`: `name_entered`, `match_method`, `name_matches` (the typed name equals `full_name` after normalising), `mobile_shared_by` (number of candidates) and `ip`
7. Response: `{ token, session_id, first_name, is_walkin }`.
   - **Never show other people's names on the join screen.** No registered name appears in the response or in any error.
   - For a walk-in (including a flagged one), `first_name` comes from the name **they typed**.
   - The errors for an unknown or shared number are the same whoever owns it.

Reports flag every participation where a join code was used (`join_code_used`), so admins can spot misuse.

### One person, one identity

A join-code token is **not** a second identity: it belongs to the same enrolment, and so the same `participants.id`, as the person's WhatsApp link.

- **Store every answer, Q&A question, upvote and participation under `participants.id`**, never under a token or enrolment. When a phone asks for its saved answers, look them up by `participant_id`. So whether someone answers through the code and later opens their WhatsApp link, or the other way round, they see the same answers.
- `UNIQUE (session_id, participant_id)` on `session_participations` and `UNIQUE (session_id, slide_id, participant_id)` on `responses` keep it to **one row per person** in every report.
- Mock tests that check this: `src/mock/identity.test.ts`.

## 3a. Walk-in review and linking

Flagged walk-ins (`needs_review = TRUE`) are listed on the program's Participants tab. An admin either links them to the registered person they really are, or keeps them as a separate walk-in.

**Link** (`POST /programs/{id}/participants/{participantId}/link` with `{ registered_participant_id }`). In one transaction:

1. Checks:
   - both people are enrolled in this program
   - the first is a walk-in (`enrolment_source = walk_in`) that is not already linked
   - the second is an active registered enrolment (not revoked, not linked)
   - otherwise → `NOT_FOUND` or `CONFLICT`
2. **Responses**: move each of the walk-in's responses in this program's sessions to the registered person's `participant_id`. **If the registered person already answered the same slide in the same session, keep their answer** and delete the walk-in's (with its `response_items`). Record the dropped answers in the audit details.
3. **Q&A**: move questions. Move upvotes, except where the registered person already upvoted the same question; there, delete the walk-in's upvote and reduce `upvote_count`.
4. **Session participations**: if both have a row for the same session, merge them into the registered person's row:
   - earliest `joined_at`, latest `last_seen_at`
   - keep their own `completed_at` and `last_slide_id` if set
   - latest `join_code_used_at`

   Then delete the walk-in's row. Otherwise, move the row.

5. **Join tokens**: point the walk-in's `join_tokens.program_participant_id` at the registered enrolment, so their phone carries on as the registered person. Copy over the latest `join_code_used_at`.
6. **Walk-in enrolment**: set `linked_into_id` (the registered enrolment), `linked_at`, `linked_by` and `token_revoked_at`. Clear `needs_review` and `review_reason`. Keep the walk-in's `participants` row; it may be enrolled in other programs.
7. Bump `sessions.version` for the program's sessions, so open screens refresh.
8. `audit_log` with `action = participant.link_walkin`. In `details`: both participant ids and names, the counts, and the dropped duplicates.
9. Response: the counts and the registered person's enrolment.

**Keep as walk-in** (`POST /programs/{id}/participants/{participantId}/mark-reviewed`): clear `needs_review` and `review_reason`, and write `audit_log` (`participant.mark_reviewed`).

Reference: `src/mock/handlers/walkins.ts`, tests in `src/mock/identity.test.ts`.

## 4. Session status checks

| Status / time             | Participant reads state                                                     | Participant answers    |
| ------------------------- | --------------------------------------------------------------------------- | ---------------------- |
| `draft`                   | `SESSION_NOT_LIVE` (the phone shows a waiting page and keeps polling)       | `SESSION_NOT_LIVE`     |
| `live`, before `opens_at` | state with `is_open = false`                                                | `SESSION_NOT_OPEN_YET` |
| `live`, inside the window | normal                                                                      | allowed (see §5)       |
| `live`, after `closes_at` | state with `is_open = false`                                                | `SESSION_CLOSED`       |
| `closed`                  | state with `status = closed` (the phone shows the thank-you page and score) | `SESSION_CLOSED`       |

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
- **Points** (only the backend calculates them; never trust the phone). With `t` = `response_time_ms` and `L` = `time_limit_sec × 1000`, both whole milliseconds:

  ```
  if not points_enabled or not correct:  points = 0
  elif t > L + 1000:                     points = 0        (late; the answer is rejected anyway)
  elif not speed_bonus:                  points = 1000
  else:
      t = min(max(t, 0), L)              # an answer in the grace second counts as t = L
      points = floor((1000 * (2*L - t) + L) / (2*L))      # integer arithmetic only
  ```

  The last line is exactly `500 + 500 × (1 − t / L)` **rounded half up: .5 always rounds up** (666.5 → 667, 999.5 → 1000). It uses whole numbers only, so it gives the same answer in every language. Do not write it with floating point:
  - the algebraically equal `500 * (2 - t/L)` in floating point gives 871.4999… and so 871 instead of 872 for t = 1285 ms, L = 5 s (4,756 such cases across the allowed limits)
  - **Python's built-in `round()` rounds halves to even**: `round(666.5)` is 666. Do not use it as-is. With integers, use the floor formula above (`//` in Python)
  - in MySQL, `ROUND()` rounds exact `DECIMAL` values half up (`ROUND(666.5)` = 667), but approximate `DOUBLE` values use the platform's rounding (`ROUND(666.5e0)` = 666). Both checked on MySQL 8.4. Calculate points in your application code, not in SQL

  Reference and tests: `src/lib/rules/scoring.ts` (checked against exact rounding for every millisecond of the allowed limits).

  **Worked examples**: your code must give exactly these points:

  | Time limit | Response time | Correct | Speed bonus | Points on | Exact value | Points   | Note                                      |
  | ---------- | ------------- | ------- | ----------- | --------- | ----------- | -------- | ----------------------------------------- |
  | 20 s       | 0 ms          | yes     | on          | on        | 1000        | **1000** | instant answer                            |
  | 20 s       | 20 ms         | yes     | on          | on        | 999.5       | **1000** | .5 rounds up                              |
  | 20 s       | 5000 ms       | yes     | on          | on        | 875         | **875**  |                                           |
  | 20 s       | 10000 ms      | yes     | on          | on        | 750         | **750**  |                                           |
  | 20 s       | 13340 ms      | yes     | on          | on        | 666.5       | **667**  | .5 rounds up (Python `round()` gives 666) |
  | 20 s       | 13360 ms      | yes     | on          | on        | 666         | **666**  |                                           |
  | 20 s       | 20000 ms      | yes     | on          | on        | 500         | **500**  | at the limit                              |
  | 20 s       | 20900 ms      | yes     | on          | on        | 500         | **500**  | inside the 1 s grace (t counts as 20000)  |
  | 20 s       | 21001 ms      | yes     | on          | on        |             | **0**    | late: rejected with `QUIZ_TIME_UP`        |
  | 5 s        | 1285 ms       | yes     | on          | on        | 871.5       | **872**  | .5 rounds up (floating-point trap)        |
  | 30 s       | 29970 ms      | yes     | on          | on        | 500.5       | **501**  | .5 rounds up                              |
  | 20 s       | 4000 ms       | no      | on          | on        |             | **0**    | wrong answer                              |
  | 20 s       | 19000 ms      | yes     | off         | on        |             | **1000** | speed bonus off: flat 1000                |
  | 20 s       | 4000 ms       | yes     | on          | off       |             | **0**    | points off (correctness still stored)     |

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

| Place                                                                                | Names?                                                                                                                                                             |
| ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Projector and live results (`/sessions/{id}/live` `results`, `/slides/{id}/results`) | **No**. Exceptions: leaderboard display names (first name + initial); open ended and Q&A `author_name` only when the slide setting `show_names_on_projector` is on |
| Presenter laptop: `/slides/{id}/responders`                                          | Yes (full names of who has and hasn't answered). Never shown on the projector                                                                                      |
| Phones (`participant-state`)                                                         | Only their own data. Combined results without names. Leaderboard display names                                                                                     |
| Admin reports (`/sessions/{id}/report`, `/programs/{id}/report`)                     | Full identity: name, mobile, company, department, designation, employee code                                                                                       |
| Trainer report and trainer view (phase 5)                                            | **Never** participant names. Combined scores only                                                                                                                  |
| Company report                                                                       | Names only with `?include_names=true`                                                                                                                              |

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

- It is an upsert. Rows are matched in this order:
  1. `external_participant_id` (the portal's per-person id, when sent): the same person, also across programs
  2. otherwise, the same name (exact, after the §1 normalisation) **and** the same cleaned mobile number already enrolled in **this program**: the same person listed again, so a second push or a re-imported list never creates duplicates
  3. otherwise a **new person**

  A mobile number on its own never matches anyone, and `registration_id` is only a group label stored on the enrolment (one registration can include several people). Shared office numbers must never merge two people. The same endpoint serves "Add participant" and the Excel/CSV import in the admin screens, where `registration_id` and `external_participant_id` are usually empty.

- Bad rows go in `errors` and do not fail the whole request.
- `remove_missing` revokes the links of registered (not walk-in) enrolments that are not in the list.

## 10. Rate limits (suggested)

| Endpoint                                                             | Limit                                                                                                                                                 |
| -------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST /auth/login`                                                   | 10 per minute per IP                                                                                                                                  |
| `POST /join`                                                         | **Failed attempts only**: 5 per join code + mobile per 15 minutes, 30 per IP per 15 minutes; plus 300 successful joins per IP per 10 minutes (see §3) |
| `POST /api/devteam/*` (this app's forwarder to the Development Team) | 30 failed (400 or 403) per IP per 15 minutes, plus 1200 calls per IP per minute                                                                       |
| Participant endpoints                                                | 120 per minute per token (polling every 1.5 s is 40 per minute)                                                                                       |
| `POST /sessions/{id}/responses`                                      | 30 per minute per token                                                                                                                               |
| `POST /sessions/{id}/qna`                                            | `max_questions_per_participant` per slide (`QNA_LIMIT_REACHED`), plus 10 per minute                                                                   |

## 11. Timestamps and clocks

- Every response that drives a countdown includes `server_now` (`live`, `participant-state`), so phones can correct their clock. Use the same clock for `server_now`, `quiz_started_at` and `quiz_ends_at`. In a multi-server setup, use the database clock (`UTC_TIMESTAMP(3)`), not each server's own time.
- Return all timestamps in ISO 8601 UTC with milliseconds (`2026-12-12T09:30:00.000Z`).
- **MySQL stores `DATETIME(3)` without a time zone, so every connection must be in UTC.** We tested it: on a connection set to IST, `CURRENT_TIMESTAMP(3)` defaults stored times 5 h 30 min ahead. That silently breaks quiz timers, `opens_at`/`closes_at` and reports.

  You need **both** of these, on **every** connection, including each new connection a pool opens and each reconnect:
  1. **Session time zone**: run `SET time_zone = '+00:00'` when the connection opens. This makes `CURRENT_TIMESTAMP(3)` and `NOW(3)` UTC.
  2. **Driver conversion**: tell the driver that `DATETIME` values are UTC, so it neither shifts values it writes from your language's date objects nor shifts values it reads.

  | Stack                         | Setting                                                                                                                                                                                                              |
  | ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
  | Node.js, `mysql2`             | `createPool({ ..., timezone: 'Z', dateStrings: false })` **and** `pool.on('connection', (c) => c.query("SET time_zone = '+00:00'"))`                                                                                 |
  | Node.js, Prisma               | Prisma reads and writes `DateTime` as UTC. Also set the server default (below), because Prisma has no per-connection hook for `CURRENT_TIMESTAMP` defaults                                                           |
  | PHP, PDO                      | `new PDO($dsn, $u, $p, [PDO::MYSQL_ATTR_INIT_COMMAND => "SET NAMES utf8mb4, time_zone = '+00:00'"])` (PHP 8.4+: `Pdo\Mysql::ATTR_INIT_COMMAND`); keep PHP's own time zone at UTC: `date_default_timezone_set('UTC')` |
  | PHP, Laravel                  | `config/database.php` → `mysql` → `'timezone' => '+00:00'`, and `config/app.php` → `'timezone' => 'UTC'`                                                                                                             |
  | Python, PyMySQL / mysqlclient | `connect(..., init_command="SET time_zone = '+00:00'")`; use timezone-aware UTC datetimes in your code                                                                                                               |
  | Python, SQLAlchemy            | `create_engine(url, connect_args={"init_command": "SET time_zone = '+00:00'"})`                                                                                                                                      |
  | Java, Connector/J 8+          | JDBC URL `...?connectionTimeZone=UTC&forceConnectionTimeZoneToSession=true`                                                                                                                                          |
  | Go, go-sql-driver/mysql       | DSN `...?parseTime=true&loc=UTC&time_zone=%27%2B00%3A00%27`                                                                                                                                                          |

  **Also set the server default** as a safety net for tools and scripts, in `my.cnf` under `[mysqld]`: `default-time-zone = '+00:00'`. This alone is **not** enough, because a client can still change its session time zone.

  **Check it** at startup, on a connection from the pool, and refuse to start if it is wrong:

  ```sql
  SELECT @@session.time_zone AS tz, TIMESTAMPDIFF(SECOND, UTC_TIMESTAMP(), NOW()) AS offset_sec;
  -- must return tz = '+00:00' (or 'UTC') and offset_sec = 0
  ```

  Convert to IST only when displaying (the frontend already does this).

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

## 13. Emailed feedback (Development Team integration)

Full description: [DEVTEAM-INTEGRATION.md](DEVTEAM-INTEGRATION.md). What this backend must do:

- **Publish** (`PUT /programs/{id}/event-feedback`): the program's `external_program_id` must be digits only (it is the MCCIA `event_id`), otherwise `VALIDATION_ERROR`. One form per event id: if another program already has a form for it, `CONFLICT`.
- **Numbering**: give every answerable question a whole number starting at 1, in form order. A rating slide gets one number per statement. Quiz, Q&A and content slides are not in the form.
- **Publishing again keeps numbers.** A question that is still in the template (same `screen_id`, a rating statement by its option id) keeps its number. New questions get `highest_question_id + 1`. **A number is never reused**: keep `highest_question_id` on the form row and raise it, never lower it.
- `GET /event-feedback/{event_id}/form` is public (the page calls it after the Development Team's API accepted the link). It must carry **only** what phones may see: no `is_correct`, no accepted answers, no speaker notes (it uses the same phone-safe slide as `participant-state`).
- Reference: `src/mock/eventForm.ts`, `src/mock/handlers/eventFeedback.ts`, tests in `src/mock/devteam.test.ts`.

## 14. Trainer read-only link

- `POST /trainers/{id}/view-link` makes a token (32 random bytes, base64url), stores **only its sha256**, sets `expires_at` to 90 days from now, and sets `revoked_at` on every earlier token of that trainer (one live link per trainer). The URL `{app}/t/{token}` is returned **once**. Write `audit_log` (`trainer.view_link`).
- `GET /trainer-view/report` reads the token from the `X-Trainer-Token` header (**never a query string**, never in logs). Unknown → `TOKEN_INVALID`, revoked → `TOKEN_REVOKED`, past `expires_at` → `TOKEN_EXPIRED`. It returns the **trainer report for that token's trainer only**: combined scores, **never a participant name**.
- It is not a login: no session, no other endpoint accepts this token.
- Reference: `src/mock/handlers/reports.ts`, tests in `src/mock/reports.test.ts`.

## 15. Reports

The shapes are in [API-CONTRACT.md](API-CONTRACT.md) (`SessionReport`, `ProgramReport`, `TrainerReport`, `CompanyReport`). Rules the mock follows and tests (`src/mock/reports.test.ts`):

- **Session report**: one row per enrolled person (registered and walk-ins, not revoked, not linked into someone else), plus anyone who took part. Each row holds that person's own answers. `display` is the answer as one readable line (`src/lib/rules/answerText.ts`). `non_responders` = enrolled people with no response on any slide. `join_code_used` flags anyone who got in with the join code. Quiz sessions add `total_points`, `rank` and the `leaderboard`.
- **Response rate** is a fraction from 0 to 1, rounded to 3 decimals.
- **Program report**: feedback statements are grouped by label across the program's sessions; `overall_score` averages the `trainer_rating` rating slides; `nps` = % promoters (9 to 10) minus % detractors (0 to 6) on the slide marked `nps`; quiz totals add points across all quiz sessions and rank with competition ranking.
- **Trainer report**: never contains participant names. **Company report**: names only with `?include_names=true`.
- Excel and CSV exports are made in the browser from the same tables the screens show (`src/lib/export/`), so they always match.
