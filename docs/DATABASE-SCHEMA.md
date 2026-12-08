# MCCIA Feed-O-Meter: database schema (MySQL 8)

The SQL is in [`db/schema.sql`](../db/schema.sql). It needs MySQL 8.0.16 or newer (for CHECK constraints and expression defaults), and was loaded and tested on MySQL 8.4 in the first version. **The changes listed in [CHANGES.md](CHANGES.md) (the person and registration id columns, `trainer_view_tokens` and `event_feedback_forms`) have not been run on a MySQL server yet.** Please run `schema.sql` and then `schema-checks.sql` on your server and tell us if any line under "expect ERROR" does not fail or any "expect OK" does. [`db/schema-checks.sql`](../db/schema-checks.sql) inserts sample rows and confirms each constraint does its job, including case-sensitive tokens and Hindi/Marathi text.

The frontend's mock backend (`src/mock/db.ts`) uses the same table and column names, so what you see in the mock is what this schema stores.

[`db/seed-templates.sql`](../db/seed-templates.sql) inserts the two starting templates (Standard CBP Trainer Feedback and the Effective Communication quiz). Load it after the schema. You can then run the first feedback session without building the deck editor endpoints (see "Build order" in API-CONTRACT.md).

Related: [API-CONTRACT.md](API-CONTRACT.md) (what the API returns), [BACKEND-RULES.md](BACKEND-RULES.md) (rules to enforce), [REGISTRATION-PORTAL-INTEGRATION.md](REGISTRATION-PORTAL-INTEGRATION.md).

## Questions and answers

Answered by the portal team:

1. **`registration_id`** is **one per registration**, and one registration can include several participants. So it is a **group label**, not a person. In the schema it is `program_participants.external_registration_id`: not unique, shown in reports, never used to recognise a person.
2. **Two participants can share a mobile number.** `participants.mobile` is indexed, not unique, and a mobile number is never used to say two records are the same person. When a number belongs to several people, the typed name decides at the join code (BACKEND-RULES §3). If the name does not settle it, the person is saved as a walk-in flagged `needs_review` and an admin links them (§3a). We tested 12 people on one number.
3. **MySQL 8.4** is the server version.

Still open (sent to the portal team):

1. **Does each participant have their own id inside a registration?** If yes, send it as `external_participant_id` in the sync. It is stored in `participants.external_participant_id` (unique, nullable, **to be confirmed**) and is the only thing that recognises the same person again. Without it, a person listed again in the same program is recognised by the same name and the same mobile (BACKEND-RULES §9).
2. **Can the portal make each participant's own mobile number required?** If a company contact's number is entered for everyone, every personal WhatsApp link goes to that one phone. The personal-link idea only works if each participant receives the link on their own phone.

For you:

3. **Admin login**: should tokens be stored in a table (opaque tokens, easy to revoke) or be signed JWTs? Either works with the contract. Login code in the frontend sits in one module so it can later move to MCCIA App Hub SSO.
4. **The Development Team's table** `events_event_feedback_participants` (their spec) is **not part of this schema**. Their two APIs hold it. This schema only holds the numbered form (`event_feedback_forms`) that says what each `question_id` in their stored answers means.

## MySQL notes (read first)

| Topic                                    | What the schema does                                                                                                                                                                                                           | What your code must do                                                                                                                                                                                                                                                                                                                           |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Engine and text                          | Every table is InnoDB, `utf8mb4` with `utf8mb4_0900_ai_ci`, so Hindi, Marathi and emoji are stored correctly                                                                                                                   | Connect with `charset=utf8mb4` (`SET NAMES utf8mb4`). Plain `utf8` (utf8mb3) breaks some characters                                                                                                                                                                                                                                              |
| IDs                                      | UUID strings in `CHAR(36) CHARACTER SET ascii COLLATE ascii_bin`, `DEFAULT (UUID())`. ASCII keeps keys small (36 bytes instead of 144); binary collation compares exactly                                                      | Generate UUIDs in your code or let the default fill them. Send them as lowercase strings, as the API does                                                                                                                                                                                                                                        |
| Dates and times                          | `DATETIME(3)` (milliseconds), **always UTC**. `DATE` for program start and end dates                                                                                                                                           | **Set the connection time zone to UTC** (`SET time_zone = '+00:00'`, or the driver option, e.g. `timezone: 'Z'` in mysql2). `DATETIME` does not convert time zones, and `CURRENT_TIMESTAMP(3)` uses the session time zone, so an IST connection would silently store IST. Use `UTC_TIMESTAMP(3)` in queries. The app converts to IST for display |
| JSON                                     | MySQL `JSON` type for `settings`, `answer`, `meta`, `theme`, `details` and `expertise`. Defaults use `(JSON_OBJECT())` / `(JSON_ARRAY())`. CHECKs ensure `settings` is an object and `expertise` an array                      | Read with `->>` / `JSON_EXTRACT`. Do the heavier reporting through `response_items` (plain columns), not JSON                                                                                                                                                                                                                                    |
| Fixed lists (status, role, slide type …) | **`VARCHAR` + `CHECK (col IN (...))`**, not `ENUM`                                                                                                                                                                             | Adding a value means updating the CHECK (one `ALTER TABLE`). We chose this over ENUM because ENUM sorts by position rather than text, stores `''` for unknown values in non-strict SQL mode, and reordering it is error-prone. The API strings are stored as they are                                                                            |
| Yes/no                                   | `BOOLEAN` (stored as `TINYINT(1)`)                                                                                                                                                                                             | Map 0/1 to `false`/`true` in API responses (the frontend expects JSON booleans)                                                                                                                                                                                                                                                                  |
| Tokens                                   | `access_token` and `join_tokens.token` use `utf8mb4_bin`, so `AbC` ≠ `abc`. Tested                                                                                                                                             | Never compare tokens with a case-insensitive collation or `LOWER()`                                                                                                                                                                                                                                                                              |
| Emails, names                            | Case-insensitive collation: `UNIQUE` on `admin_users.email` and `companies.name` is case-insensitive without extra code                                                                                                        |                                                                                                                                                                                                                                                                                                                                                  |
| Join code unique among open sessions     | MySQL has no partial indexes. A **generated column** `sessions.open_join_code` = `join_code` while `status <> 'closed'`, otherwise `NULL`, with a `UNIQUE` index on it. Many NULLs are allowed, so closed sessions never clash | On reopen, if the old code is taken by an open session, the update fails with a duplicate error; generate a new code first (BACKEND-RULES §4). Never write to `open_join_code`                                                                                                                                                                   |
| Unique with NULL                         | `UNIQUE (program_id, external_registration_id)` allows any number of rows with NULL                                                                                                                                            |                                                                                                                                                                                                                                                                                                                                                  |
| Reordering slides                        | `UNIQUE (deck_id, position)` cannot be deferred in MySQL                                                                                                                                                                       | Reorder in one transaction in two steps: first `position = position + 1000` for the deck, then set the final positions. Same for `slide_options`                                                                                                                                                                                                 |
| `updated_at`                             | `ON UPDATE CURRENT_TIMESTAMP(3)`, so no triggers are needed                                                                                                                                                                    | It only changes when a value actually changes                                                                                                                                                                                                                                                                                                    |
| IP addresses                             | `VARCHAR(45)` (fits IPv6 text)                                                                                                                                                                                                 |                                                                                                                                                                                                                                                                                                                                                  |
| Numbers in answers                       | `response_items.value_number` is `DECIMAL(15,4)`                                                                                                                                                                               | Ratings, points and guesses fit; round in your code (BACKEND-RULES §6)                                                                                                                                                                                                                                                                           |
| CHECK and foreign keys                   | MySQL does not allow CHECK constraints on columns that have `ON DELETE SET NULL/CASCADE`, so none do                                                                                                                           |                                                                                                                                                                                                                                                                                                                                                  |

## ER diagram

```mermaid
erDiagram
  admin_users ||--o{ programs : creates
  companies ||--o{ programs : "has"
  companies ||--o{ participants : employs
  programs ||--o{ program_trainers : ""
  trainers ||--o{ program_trainers : ""
  programs ||--o{ program_participants : enrols
  participants ||--o{ program_participants : "enrolled in"
  program_participants ||--o{ join_tokens : "join-code tokens"
  program_participants ||--o{ revoked_access_tokens : "old links"
  program_participants |o--o{ program_participants : "walk-in linked into"
  decks ||--o{ slides : contains
  decks ||--o| decks : "copied from (source_deck_id)"
  slides ||--o{ slide_options : has
  programs ||--o{ sessions : runs
  decks ||--|| sessions : "own copy (deck_id)"
  sessions ||--o{ session_slide_state : ""
  slides ||--o{ session_slide_state : ""
  sessions ||--o{ session_participations : ""
  participants ||--o{ session_participations : ""
  sessions ||--o{ responses : ""
  slides ||--o{ responses : ""
  participants ||--o{ responses : answers
  responses ||--o{ response_items : "split into"
  slide_options ||--o{ response_items : ""
  sessions ||--o{ qna_questions : ""
  slides ||--o{ qna_questions : ""
  participants ||--o{ qna_questions : asks
  qna_questions ||--o{ qna_upvotes : ""
  participants ||--o{ qna_upvotes : ""
  sessions ||--o{ join_tokens : "issued for"
  programs ||--o| event_feedback_forms : "emailed feedback form"
  decks ||--o{ event_feedback_forms : "made from"
  trainers ||--o{ trainer_view_tokens : "read-only links"

  programs { char36 id PK; varchar external_program_id UK; char36 company_id FK; date start_date; date end_date; varchar status }
  participants { char36 id PK; varchar external_participant_id UK; char10 mobile "indexed, not unique"; varchar full_name; varchar source }
  program_participants { char36 id PK; char36 program_id FK; char36 participant_id FK; varchar external_registration_id "group label, not unique"; varchar access_token UK; bool needs_review; char36 linked_into_id FK }
  event_feedback_forms { char36 id PK; bigint event_id UK; char36 program_id FK; json screens; int highest_question_id }
  trainer_view_tokens { char36 id PK; char36 trainer_id FK; char64 access_token_hash UK; datetime expires_at; datetime revoked_at }
  sessions { char36 id PK; char36 program_id FK; char36 deck_id FK; char6 join_code; char6 open_join_code UK; varchar status }
  responses { char36 id PK; char36 session_id FK; char36 slide_id FK; char36 participant_id FK; json answer; int points_awarded }
```

## Value lists (VARCHAR + CHECK)

| Column(s)                                                      | Allowed values                                                                                          |
| -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `admin_users.role`                                             | `super_admin`, `admin`, `presenter`                                                                     |
| `programs.status`                                              | `draft`, `scheduled`, `ongoing`, `completed`, `cancelled`                                               |
| `programs.delivery_mode`                                       | `in_person`, `online`                                                                                   |
| `program_trainers.role`                                        | `lead`, `co_trainer`                                                                                    |
| `participants.source`, `program_participants.enrolment_source` | `registration`, `walk_in`                                                                               |
| `program_participants.review_reason`                           | `shared_mobile_unclear`, or NULL                                                                        |
| `join_tokens.match_method`                                     | `mobile`, `mobile_and_name`, `walk_in`, `needs_review`                                                  |
| `sessions.pace_mode`, `decks.default_pace_mode`                | `presenter` (phones follow the presenter, used for quizzes), `audience` (self-paced, used for feedback) |
| `sessions.status`                                              | `draft` → `live` → `closed` (an admin can reopen: `closed` → `live`)                                    |
| `session_participations.join_source`                           | `whatsapp_link`, `join_code`                                                                            |
| `qna_questions.status`                                         | `pending` (waiting for moderation), `visible`, `answered`, `hidden`                                     |
| `responses.moderation_status`                                  | `pending`, `approved`, `rejected` (open ended answers when moderation is on), or NULL                   |
| `audit_log.actor_type`                                         | `admin`, `participant`, `portal`, `system`                                                              |
| `decks.template_category`                                      | `feedback`, `quiz`, `other`, or NULL                                                                    |
| `slides.layout`                                                | `default`, `image_left`, `image_right`, `image_background`                                              |
| `slide_options.kind`                                           | `option`, `statement`, `form_field`, `accepted_answer`                                                  |
| `slides.type`                                                  | 21 types, listed under [Slide JSON](#slide-json)                                                        |
| `response_items.dimension`                                     | `x`, `y`, or NULL                                                                                       |

In the tables below, "id" type means `CHAR(36)` ASCII binary, "time" means `DATETIME(3)` UTC, and "bool" means `BOOLEAN`.

## Reference data

### `admin_users`: MCCIA team members who use the admin screens

| Column                 | Type                                    | Notes                                                      |
| ---------------------- | --------------------------------------- | ---------------------------------------------------------- |
| id                     | id PK                                   |                                                            |
| name                   | VARCHAR(160)                            | Display name                                               |
| email                  | VARCHAR(255), unique (case-insensitive) | Zoho email; also the future App Hub SSO identity           |
| role                   | VARCHAR(16)                             | What they may do (see the roles table in the API contract) |
| is_active              | bool                                    | Disabled accounts cannot sign in (`ACCOUNT_DISABLED`)      |
| password_hash          | VARCHAR(255), nullable                  | bcrypt or argon2; NULL once SSO is used                    |
| last_login_at          | time                                    | For the audit trail                                        |
| created_at, updated_at | time                                    |                                                            |

### `companies`: client companies whose employees attend

| Column                                     | Type                                    | Notes                                                               |
| ------------------------------------------ | --------------------------------------- | ------------------------------------------------------------------- |
| id                                         | id PK                                   |                                                                     |
| name                                       | VARCHAR(200), unique (case-insensitive) | "ABC Pvt Ltd"                                                       |
| industry, city                             | VARCHAR(120)                            | For filters and reports                                             |
| contact_name, contact_email, contact_phone | VARCHAR                                 | HR or training contact at the client                                |
| logo_url                                   | VARCHAR(1000)                           | Shown next to the MCCIA logo when `programs.show_client_logo` is on |
| created_at, updated_at                     | time                                    |                                                                     |

### `trainers`: external trainers

| Column                           | Type       | Notes                                              |
| -------------------------------- | ---------- | -------------------------------------------------- |
| id                               | id PK      |                                                    |
| name, email, phone, organisation | VARCHAR    |                                                    |
| expertise                        | JSON array | Topic tags, e.g. `["Communication", "Leadership"]` |
| created_at, updated_at           | time       |                                                    |

The average rating shown in the trainer list is computed: the average of every `scales` rating on slides with `settings.report_role = "trainer_rating"`, across sessions of the trainer's programs.

### `programs`: one CBP training for one company

| Column                 | Type                           | Notes                                              |
| ---------------------- | ------------------------------ | -------------------------------------------------- |
| id                     | id PK                          |                                                    |
| external_program_id    | VARCHAR(100), unique, nullable | The program's ID in the registration portal        |
| title                  | VARCHAR(200)                   | "Effective Communication"                          |
| company_id             | id FK → companies              | The client                                         |
| start_date, end_date   | DATE                           | `CHECK end_date >= start_date`                     |
| venue                  | VARCHAR(255)                   |                                                    |
| delivery_mode          | VARCHAR(16)                    |                                                    |
| status                 | VARCHAR(16)                    |                                                    |
| show_client_logo       | bool                           | Show the client logo on slides, phones and reports |
| created_by             | id FK → admin_users            |                                                    |
| created_at, updated_at | time                           |                                                    |

### `program_trainers`: trainers of a program

| Column     | Type           | Notes                  |
| ---------- | -------------- | ---------------------- |
| program_id | id FK, PK part |                        |
| trainer_id | id FK, PK part |                        |
| role       | VARCHAR(16)    | `lead` or `co_trainer` |

### `participants`: a person

| Column                                 | Type                                     | Notes                                                                                                                                                                                                                                                          |
| -------------------------------------- | ---------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| id                                     | id PK                                    |                                                                                                                                                                                                                                                                |
| external_participant_id                | VARCHAR(100), unique, nullable           | The portal's id for **this one person**, only if it has one (see "Questions and answers", **to be confirmed**). The only thing that recognises the same person again across programs. NULL for walk-ins and people added by hand                               |
| full_name                              | VARCHAR(160)                             | As registered (any script)                                                                                                                                                                                                                                     |
| mobile                                 | CHAR(10) ASCII, indexed (**not unique**) | Cleaned (`CHECK REGEXP_LIKE(mobile, '^[6-9][0-9]{9}$')`). Can be shared by several people (an office phone), so it is **never used on its own** to say two records are the same person. At the join code it is combined with the typed name (BACKEND-RULES §3) |
| email                                  | VARCHAR(255)                             |                                                                                                                                                                                                                                                                |
| company_id                             | id FK → companies, nullable              | Employer                                                                                                                                                                                                                                                       |
| employee_code, department, designation | VARCHAR                                  | Shown in reports                                                                                                                                                                                                                                               |
| source                                 | VARCHAR(16)                              | `walk_in` if first created through a join code                                                                                                                                                                                                                 |
| created_at, updated_at                 | time                                     |                                                                                                                                                                                                                                                                |

### `program_participants`: enrolment of a person in a program, plus their personal link

| Column                   | Type                                   | Notes                                                                                                                                                                                                                    |
| ------------------------ | -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| id                       | id PK                                  | Called `program_participant_id` in the API                                                                                                                                                                               |
| program_id               | id FK → programs                       |                                                                                                                                                                                                                          |
| participant_id           | id FK → participants                   | `UNIQUE (program_id, participant_id)`                                                                                                                                                                                    |
| external_registration_id | VARCHAR(100)                           | The portal's `registration_id`: a **group label** (one registration can include several people). **Not unique**, never used to find a person, shown in reports. NULL for people added by hand. Indexed with `program_id` |
| enrolment_source         | VARCHAR(16)                            | `walk_in` if they joined this program through the join code                                                                                                                                                              |
| access_token             | VARCHAR(64) **utf8mb4_bin**, unique    | Random 32 bytes, base64url (43 characters). Contains no personal data. Goes in the WhatsApp link `/p/{token}`. Case-sensitive match. Stored in plain text because admins must be able to copy the link again later       |
| token_expires_at         | time                                   | Default: program end date (23:59 IST) + 30 days                                                                                                                                                                          |
| token_revoked_at         | time                                   | Set when the person is removed from the program (`remove_missing` sync)                                                                                                                                                  |
| link_sent_at             | time                                   | Set when the portal reports the WhatsApp message was sent                                                                                                                                                                |
| first_opened_at          | time                                   | First `GET /me` with this token. Shows link status "opened"                                                                                                                                                              |
| wrong_person_reported_at | time                                   | "Not you?" was pressed on this link                                                                                                                                                                                      |
| join_code_used_at        | time                                   | Last time this person got in with the join code instead of their link (flag for misuse)                                                                                                                                  |
| needs_review             | bool                                   | Walk-in an admin should check (shown on the Participants tab)                                                                                                                                                            |
| review_reason            | VARCHAR(32), nullable                  | `shared_mobile_unclear`: joined with a number shared by several registered people, and the typed name did not settle who                                                                                                 |
| linked_into_id           | id FK → program_participants, nullable | Set on a walk-in enrolment once an admin linked it to a registered enrolment. Its answers were moved there (BACKEND-RULES §3a)                                                                                           |
| linked_at, linked_by     | time, id FK → admin_users              | When and by whom                                                                                                                                                                                                         |
| created_at, updated_at   | time                                   |                                                                                                                                                                                                                          |

### `revoked_access_tokens`: links replaced by "Regenerate link"

| Column                 | Type              | Notes                         |
| ---------------------- | ----------------- | ----------------------------- |
| token_hash             | CHAR(64) ASCII PK | sha256 (hex) of the old token |
| program_participant_id | id FK             |                               |
| revoked_at             | time              |                               |

This table lets an old link return `TOKEN_REVOKED` ("a new link may have been sent to you") rather than the more confusing `TOKEN_INVALID`.

### `join_tokens`: tokens issued by `POST /join`

| Column                 | Type                                | Notes                                                                                                                                                                                                  |
| ---------------------- | ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| id                     | id PK                               |                                                                                                                                                                                                        |
| token                  | VARCHAR(64) **utf8mb4_bin**, unique | Same format as `access_token`. **Never** the person's WhatsApp token                                                                                                                                   |
| program_participant_id | id FK                               | The enrolment it was matched to                                                                                                                                                                        |
| session_id             | id FK → sessions                    | The session whose code was used                                                                                                                                                                        |
| name_entered           | VARCHAR(160)                        | What the person typed. Reports compare it with `participants.full_name`                                                                                                                                |
| mobile_entered         | VARCHAR(30)                         | Raw input before cleaning                                                                                                                                                                              |
| match_method           | VARCHAR(20)                         | How the person was found: `mobile` (one person has this number), `mobile_and_name` (shared number, the name decided), `walk_in` (unknown number, walk-ins on), `needs_review` (shared number, unclear) |
| ip                     | VARCHAR(45)                         | For rate limiting and misuse checks                                                                                                                                                                    |
| user_agent             | VARCHAR(500)                        |                                                                                                                                                                                                        |
| expires_at             | time                                | Same as the enrolment's token expiry                                                                                                                                                                   |
| revoked_at             | time                                | Revoked together with the enrolment's link on regenerate                                                                                                                                               |
| created_at             | time                                |                                                                                                                                                                                                        |

## Decks and slides

### `decks`: a set of slides (templates have `is_template = TRUE`)

| Column                 | Type                | Notes                                                     |
| ---------------------- | ------------------- | --------------------------------------------------------- |
| id                     | id PK               |                                                           |
| title                  | VARCHAR(200)        |                                                           |
| description            | TEXT                |                                                           |
| is_template            | bool                | Shown in the templates library                            |
| template_category      | VARCHAR(16)         | `feedback` or `quiz`                                      |
| default_pace_mode      | VARCHAR(16)         | Suggested pace when creating a session from this template |
| source_deck_id         | id FK → decks       | The template it was copied from                           |
| theme                  | JSON                | `{ "name": "light" \| "navy", "show_client_logo": true }` |
| created_by             | id FK → admin_users |                                                           |
| created_at, updated_at | time                |                                                           |

A session never points at a template. Creating a session **copies** the deck (slides and options), and `sessions.deck_id` is the copy (unique). Editing a template later never changes past sessions or their results.

### `slides`

| Column                 | Type                    | Notes                                                                                   |
| ---------------------- | ----------------------- | --------------------------------------------------------------------------------------- |
| id                     | id PK                   |                                                                                         |
| deck_id                | id FK → decks (cascade) |                                                                                         |
| position               | INT                     | 0-based order. `UNIQUE (deck_id, position)`; reorder in two steps (see the MySQL notes) |
| type                   | VARCHAR(32)             | CHECK against the 21 slide types                                                        |
| title                  | VARCHAR(500)            | Question or heading                                                                     |
| description            | TEXT                    | Subheading, paragraph text, or the quote text                                           |
| image_url              | VARCHAR(1000)           |                                                                                         |
| layout                 | VARCHAR(20)             | Where the image goes                                                                    |
| settings               | JSON object             | Depends on `type`, see [Slide JSON](#slide-json)                                        |
| speaker_notes          | TEXT                    | Presenter laptop only; never sent to phones                                             |
| time_limit_sec         | INT, 5 to 120           | Quiz slides only (default 20, type answer 30)                                           |
| created_at, updated_at | time                    |                                                                                         |

### `slide_options`

| Column     | Type                     | Notes                                                                                           |
| ---------- | ------------------------ | ----------------------------------------------------------------------------------------------- |
| id         | id PK                    | Referenced in answers (`option_ids`, `ratings` keys, and so on)                                 |
| slide_id   | id FK → slides (cascade) |                                                                                                 |
| position   | INT                      | `UNIQUE (slide_id, position)`                                                                   |
| label      | VARCHAR(500)             | Option text, scale statement, form field label, or accepted answer                              |
| image_url  | VARCHAR(1000)            | Optional image for multiple choice options                                                      |
| is_correct | bool                     | Quiz select only. **Never sent to phones before the quiz ends**                                 |
| kind       | VARCHAR(20)              | See the per-type list below                                                                     |
| meta       | JSON                     | `form_field`: `{field_type, required, choices[], placeholder}`. `quiz_select`: `{color, shape}` |

### `media_assets`: uploaded images

| Column               | Type                | Notes                              |
| -------------------- | ------------------- | ---------------------------------- |
| id                   | id PK               |                                    |
| url                  | VARCHAR(1000)       | Public URL (object storage or CDN) |
| file_name, mime_type | VARCHAR             | JPG, PNG, WEBP, GIF and SVG only   |
| size_bytes           | INT                 | Maximum 5 MB                       |
| uploaded_by          | id FK → admin_users |                                    |
| created_at           | time                |                                    |

## Sessions and responses

### `sessions`: one run of a deck inside a program

| Column                 | Type                           | Notes                                                                                                            |
| ---------------------- | ------------------------------ | ---------------------------------------------------------------------------------------------------------------- |
| id                     | id PK                          |                                                                                                                  |
| program_id             | id FK → programs               |                                                                                                                  |
| deck_id                | id FK → decks, unique          | The session's own copy of the deck                                                                               |
| source_template_id     | id FK → decks                  | The template it was copied from (for reports)                                                                    |
| title                  | VARCHAR(200)                   | "Day 1 Feedback", "Final Quiz"                                                                                   |
| join_code              | CHAR(6)                        | Digits only                                                                                                      |
| open_join_code         | CHAR(6), **generated**, unique | `IF(status <> 'closed', join_code, NULL)`. Makes join codes unique among sessions that are not closed. Read-only |
| pace_mode              | VARCHAR(16)                    |                                                                                                                  |
| status                 | VARCHAR(16)                    |                                                                                                                  |
| current_slide_id       | id FK → slides                 | Presenter pace: the slide phones show                                                                            |
| results_hidden         | bool                           | Session default: hide results on the projector until revealed                                                    |
| allow_walkins          | bool                           | Join code accepts unknown mobile numbers as walk-ins                                                             |
| show_join_strip        | bool                           | Projector top strip with the join URL and code                                                                   |
| opens_at, closes_at    | time                           | Audience pace: the window in which answers are accepted                                                          |
| started_at, ended_at   | time                           |                                                                                                                  |
| version                | BIGINT                         | Increased on every change in the session; the realtime `version`                                                 |
| created_by             | id FK → admin_users            |                                                                                                                  |
| created_at, updated_at | time                           |                                                                                                                  |

### `session_slide_state`: live state of a slide in a session

| Column               | Type   | Notes                                                                               |
| -------------------- | ------ | ----------------------------------------------------------------------------------- |
| session_id, slide_id | id, PK | Created on first use                                                                |
| results_visible      | bool   | Presenter pressed H (show results)                                                  |
| voting_locked        | bool   | Presenter pressed L                                                                 |
| quiz_started_at      | time   | Presenter started the timer (T)                                                     |
| quiz_ends_at         | time   | `quiz_started_at + time_limit_sec`. Answers are accepted until `quiz_ends_at + 1 s` |

### `session_participations`: a participant's presence in a session

| Column                     | Type           | Notes                                                                    |
| -------------------------- | -------------- | ------------------------------------------------------------------------ |
| id                         | id PK          |                                                                          |
| session_id, participant_id | id FK          | `UNIQUE (session_id, participant_id)`                                    |
| joined_at                  | time           | First visit to this session                                              |
| last_seen_at               | time           | Updated on participant-state polls. "Online" means seen in the last 30 s |
| last_slide_id              | id FK → slides | Audience pace: where to resume                                           |
| completed_at               | time           | Audience pace: "Submit feedback" pressed                                 |
| join_source                | VARCHAR(16)    | How they first got into this session                                     |
| join_code_used_at          | time           | Set if they ever entered this session with the join code                 |
| user_agent                 | VARCHAR(500)   |                                                                          |

### `responses`: one answer per participant per slide

| Column                               | Type                  | Notes                                                               |
| ------------------------------------ | --------------------- | ------------------------------------------------------------------- |
| id                                   | id PK                 |                                                                     |
| session_id, slide_id, participant_id | id FK                 | `UNIQUE (session_id, slide_id, participant_id)`                     |
| answer                               | JSON                  | Shape depends on the slide type, see [Slide JSON](#slide-json)      |
| is_correct                           | bool, nullable        | Quiz only, decided by the backend                                   |
| points_awarded                       | INT, 0 to 1000        | Quiz only, calculated by the backend (formula in BACKEND-RULES.md)  |
| response_time_ms                     | INT                   | Quiz only: server receive time minus `quiz_started_at`              |
| moderation_status                    | VARCHAR(16), nullable | Open ended answers with moderation on                               |
| client_submission_id                 | VARCHAR(64)           | Idempotency key from the phone, so a retried submission counts once |
| submitted_at, updated_at             | time                  | `updated_at` changes when a feedback answer is changed              |

### `response_items`: the answer split into rows for simple SQL

| Column          | Type                            | Notes                                                                |
| --------------- | ------------------------------- | -------------------------------------------------------------------- |
| id              | id PK                           |                                                                      |
| response_id     | id FK → responses (cascade)     |                                                                      |
| slide_option_id | id FK → slide_options, nullable | The option, statement, item or form field                            |
| value_number    | DECIMAL(15,4)                   | Rating, rank position, points, guess or grid coordinate              |
| value_text      | TEXT                            | Word (normalised: lowercase, single spaces), open text or form value |
| dimension       | CHAR(1)                         | `grid_2x2` only: `x` or `y`                                          |

Rows written per type:

| Type                         | Rows                                                                      |
| ---------------------------- | ------------------------------------------------------------------------- |
| multiple_choice, quiz_select | one per chosen option (`slide_option_id`)                                 |
| word_cloud                   | one per word (`value_text` normalised)                                    |
| open_ended, quiz_type_answer | one (`value_text`; type answers normalised)                               |
| scales                       | one per rated statement (`slide_option_id`, `value_number` = rating)      |
| ranking                      | one per item (`slide_option_id`, `value_number` = position, 1 is the top) |
| hundred_points               | one per option with more than 0 points (`value_number` = points)          |
| grid_2x2                     | two per item (`dimension` x and y, `value_number`)                        |
| guess_number                 | one (`value_number`)                                                      |
| quick_form                   | one per field (`value_text`, or `value_number` for number fields)         |

Example: the average per statement for a feedback session:

```sql
SELECT so.label, ROUND(AVG(ri.value_number), 2) AS average, COUNT(*) AS answers
FROM response_items ri
JOIN responses r      ON r.id = ri.response_id
JOIN slide_options so ON so.id = ri.slide_option_id
WHERE r.session_id = ? AND so.kind = 'statement'
GROUP BY so.slide_id, so.position, so.label
ORDER BY so.slide_id, so.position;
```

### `qna_questions` and `qna_upvotes`

| Column                                    | Type         | Notes                                                         |
| ----------------------------------------- | ------------ | ------------------------------------------------------------- |
| qna_questions.id                          | id PK        |                                                               |
| session_id, slide_id, participant_id      | id FK        | Who asked; shown to admins only, unless the slide shows names |
| text                                      | VARCHAR(500) | Up to `settings.char_limit`                                   |
| status                                    | VARCHAR(16)  | `pending` when moderation is on, otherwise `visible`          |
| upvote_count                              | INT          | Kept equal to `COUNT(qna_upvotes)`                            |
| created_at                                | time         |                                                               |
| qna_upvotes (question_id, participant_id) | PK           | One upvote per person per question                            |

### `audit_log`

| Column                 | Type            | Notes                              |
| ---------------------- | --------------- | ---------------------------------- |
| id                     | id PK           |                                    |
| actor_type, actor_id   | VARCHAR(16), id | Who                                |
| action                 | VARCHAR(64)     | Examples below                     |
| entity_type, entity_id | VARCHAR(64), id | What                               |
| details                | JSON            | Before/after values, counts, notes |
| created_at             | time            |                                    |

Actions the mock writes today: `company.create`, `company.delete`, `trainer.delete`, `program.create`, `program.delete`, `participants.sync`, `participant.regenerate_token`, `participant.join_code`, `participant.walkin_join`, `participant.join_needs_review`, `participant.link_walkin`, `participant.mark_reviewed`, `participant.report_wrong_person`. Later phases add: `session.start`, `session.end`, `session.reopen`, `slide.reset`, `slide.delete`, `response.moderate`, `qna.moderate`.

### `trainer_view_tokens`: the trainer's read-only link

| Column            | Type                      | Notes                                                                                        |
| ----------------- | ------------------------- | -------------------------------------------------------------------------------------------- |
| id                | id PK                     |                                                                                              |
| trainer_id        | id FK → trainers, cascade |                                                                                              |
| access_token_hash | CHAR(64) ASCII, unique    | sha256 (hex) of the 32-byte token. Only the hash is stored; the link is shown once           |
| expires_at        | time                      | 90 days after it was made                                                                    |
| revoked_at        | time, nullable            | Set on all earlier tokens of the trainer when a new link is made (one live link per trainer) |
| created_at        | time                      |                                                                                              |

The link `{app}/t/{token}` opens that trainer's own combined report, never participant names. It is not a login (BACKEND-RULES §14).

### `event_feedback_forms`: the numbered form of an MCCIA event

| Column                   | Type                                  | Notes                                                                                                                                                             |
| ------------------------ | ------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| id                       | id PK                                 |                                                                                                                                                                   |
| event_id                 | BIGINT UNSIGNED, **unique**           | The MCCIA event id (digits) = `programs.external_program_id`. The emailed link carries only this, so one form per event                                           |
| program_id               | id FK → programs, **unique**, cascade | One form per program                                                                                                                                              |
| title                    | VARCHAR(200)                          | The template's title                                                                                                                                              |
| source_deck_id           | id FK → decks, nullable               | The template it was copied from                                                                                                                                   |
| screens                  | JSON array                            | `EventFeedbackScreen[]` ([API-CONTRACT.md](API-CONTRACT.md#schemas)): the slide as phones see it, plus its `question_id` (or one per statement for rating slides) |
| question_count           | INT                                   |                                                                                                                                                                   |
| highest_question_id      | INT                                   | The highest number ever given. A removed question's number is never reused (BACKEND-RULES §13)                                                                    |
| published_at, updated_at | time                                  |                                                                                                                                                                   |

The Development Team stores each answer with its `question_id`; this table says what that number means. Reports of emailed feedback join through it.

## Indexes

All the indexes the build prompt asked for are included, plus a few more:

- `responses (session_id, slide_id)`, `responses (participant_id)`
- `program_participants (access_token)`: unique, case-sensitive
- `sessions (open_join_code)`: unique; the generated column stands in for a partial index on `join_code` WHERE not closed
- `response_items (response_id)`, `response_items (slide_option_id)`
- `participants (mobile)`: not unique (shared numbers); `participants (external_participant_id)`: unique; `program_participants (program_id, needs_review)` for the review list; `program_participants (program_id, external_registration_id)`: not unique (a group label)
- `event_feedback_forms (event_id)` and `(program_id)`: unique; `trainer_view_tokens (access_token_hash)`: unique
- Also: `programs (company_id)`, `programs (start_date)`, `program_trainers (trainer_id)`, `participants (company_id)`, `program_participants (participant_id)`, `session_participations (participant_id)`, `qna_questions (session_id, slide_id)`, `audit_log (entity_type, entity_id)`, `audit_log (created_at)`, `sessions (status)`, `decks (is_template)`
- InnoDB also needs an index on every foreign key column; those are included (for example `responses (slide_id)` and `join_tokens (session_id)`)

## Slide JSON

`slides.settings` defaults and `responses.answer` shapes for each slide type. Settings shared by every interactive slide:

- `required`: self-paced; the participant must answer before moving on.
- `show_results_on_phones`: the phone shows combined results after answering.
- `hide_results_until_reveal`: the projector waits for the presenter to reveal results.
- `allow_change_answer`: always `false` for quiz slides.

Validation rules for answers are in BACKEND-RULES.md.

<!-- GENERATED:slide-json START -->
<!-- generated by `npm run docs` from src/lib/schemas/slides.ts; do not edit by hand -->

| Slide type (`slides.type`) | Label               | Default `slides.settings`                                                                                                                                                                                                                                | `responses.answer` shape                      |
| -------------------------- | ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------- |
| `multiple_choice`          | Multiple choice     | `{"required":false,"show_results_on_phones":true,"hide_results_until_reveal":false,"allow_change_answer":true,"multi_select":false,"max_selections":null,"chart_type":"bars"}`                                                                           | `{"option_ids":["<option_id>"]}`              |
| `word_cloud`               | Word cloud          | `{"required":false,"show_results_on_phones":true,"hide_results_until_reveal":false,"allow_change_answer":true,"max_entries":3,"max_words_per_entry":3,"profanity_filter":true}`                                                                          | `{"words":["..."]}`                           |
| `open_ended`               | Open ended          | `{"required":false,"show_results_on_phones":true,"hide_results_until_reveal":false,"allow_change_answer":true,"char_limit":250,"display":"cards","moderation":false,"show_names_on_projector":false}`                                                    | `{"text":"..."}`                              |
| `scales`                   | Scales              | `{"required":false,"show_results_on_phones":true,"hide_results_until_reveal":false,"allow_change_answer":true,"min":1,"max":5,"min_label":"Poor","max_label":"Excellent","report_role":"none"}`                                                          | `{"ratings":{"<statement_option_id>":4}}`     |
| `ranking`                  | Ranking             | `{"required":false,"show_results_on_phones":true,"hide_results_until_reveal":false,"allow_change_answer":true}`                                                                                                                                          | `{"order":["<option_id>","..."]}`             |
| `qna`                      | Q&A                 | `{"required":false,"show_results_on_phones":true,"hide_results_until_reveal":false,"allow_change_answer":true,"moderation":false,"allow_upvotes":true,"show_names_on_projector":false,"max_questions_per_participant":5,"char_limit":200}`               | uses `qna_questions`                          |
| `hundred_points`           | 100 points          | `{"required":false,"show_results_on_phones":true,"hide_results_until_reveal":false,"allow_change_answer":true,"total_points":100}`                                                                                                                       | `{"points":{"<option_id>":40}}`               |
| `grid_2x2`                 | 2 x 2 grid          | `{"required":false,"show_results_on_phones":true,"hide_results_until_reveal":false,"allow_change_answer":true,"min":0,"max":10,"x_label":"Effort","y_label":"Impact","x_min_label":"Low","x_max_label":"High","y_min_label":"Low","y_max_label":"High"}` | `{"positions":{"<option_id>":{"x":7,"y":3}}}` |
| `guess_number`             | Guess the number    | `{"required":false,"show_results_on_phones":true,"hide_results_until_reveal":false,"allow_change_answer":true,"min":0,"max":100,"step":1,"correct_value":null}`                                                                                          | `{"value":42}`                                |
| `quick_form`               | Quick form          | `{"required":false,"show_results_on_phones":true,"hide_results_until_reveal":false,"allow_change_answer":true}`                                                                                                                                          | `{"fields":{"<field_option_id>":"value"}}`    |
| `quiz_select`              | Quiz: select answer | `{"required":false,"show_results_on_phones":true,"hide_results_until_reveal":false,"allow_change_answer":false,"points_enabled":true,"speed_bonus":true}`                                                                                                | `{"option_ids":["<option_id>"]}`              |
| `quiz_type_answer`         | Quiz: type answer   | `{"required":false,"show_results_on_phones":true,"hide_results_until_reveal":false,"allow_change_answer":false,"points_enabled":true,"speed_bonus":true,"max_length":60}`                                                                                | `{"text":"..."}`                              |
| `leaderboard`              | Leaderboard         | `{"top_n":10,"is_final":false}`                                                                                                                                                                                                                          | no answers                                    |
| `heading`                  | Heading             | `{}`                                                                                                                                                                                                                                                     | no answers                                    |
| `paragraph`                | Paragraph           | `{}`                                                                                                                                                                                                                                                     | no answers                                    |
| `bullets`                  | Bullets             | `{"items":[]}`                                                                                                                                                                                                                                           | no answers                                    |
| `image`                    | Image               | `{"caption":""}`                                                                                                                                                                                                                                         | no answers                                    |
| `video`                    | Video               | `{"video_url":""}`                                                                                                                                                                                                                                       | no answers                                    |
| `big_number`               | Big number          | `{"number":"100%","label":""}`                                                                                                                                                                                                                           | no answers                                    |
| `quote`                    | Quote               | `{"author":""}`                                                                                                                                                                                                                                          | no answers                                    |
| `join_instructions`        | Join instructions   | `{}`                                                                                                                                                                                                                                                     | no answers                                    |

Option kinds used per type (`slide_options.kind`):

- `multiple_choice`: `option`
- `scales`: `statement`
- `ranking`: `option`
- `hundred_points`: `option`
- `grid_2x2`: `option`
- `quick_form`: `form_field`
- `quiz_select`: `option`
- `quiz_type_answer`: `accepted_answer`

Settings field meanings:

- `multiple_choice`: `required` Self-paced: participant must answer before Next; `show_results_on_phones` After answering, the phone shows combined results; `hide_results_until_reveal` Projector hides results until the presenter presses H; `allow_change_answer` Participant may change the answer until the slide is locked or the session closes. Always false for quiz slides.; `max_selections` multi_select only; null = no limit
- `word_cloud`: `required` Self-paced: participant must answer before Next; `show_results_on_phones` After answering, the phone shows combined results; `hide_results_until_reveal` Projector hides results until the presenter presses H; `allow_change_answer` Participant may change the answer until the slide is locked or the session closes. Always false for quiz slides.; `max_entries` Entries per participant
- `open_ended`: `required` Self-paced: participant must answer before Next; `show_results_on_phones` After answering, the phone shows combined results; `hide_results_until_reveal` Projector hides results until the presenter presses H; `allow_change_answer` Participant may change the answer until the slide is locked or the session closes. Always false for quiz slides.
- `scales`: `required` Self-paced: participant must answer before Next; `show_results_on_phones` After answering, the phone shows combined results; `hide_results_until_reveal` Projector hides results until the presenter presses H; `allow_change_answer` Participant may change the answer until the slide is locked or the session closes. Always false for quiz slides.; `report_role` trainer_rating: counts towards the trainer's overall score. nps: 0 to 10 'would you recommend' question.
- `ranking`: `required` Self-paced: participant must answer before Next; `show_results_on_phones` After answering, the phone shows combined results; `hide_results_until_reveal` Projector hides results until the presenter presses H; `allow_change_answer` Participant may change the answer until the slide is locked or the session closes. Always false for quiz slides.
- `qna`: `required` Self-paced: participant must answer before Next; `show_results_on_phones` After answering, the phone shows combined results; `hide_results_until_reveal` Projector hides results until the presenter presses H; `allow_change_answer` Participant may change the answer until the slide is locked or the session closes. Always false for quiz slides.
- `hundred_points`: `required` Self-paced: participant must answer before Next; `show_results_on_phones` After answering, the phone shows combined results; `hide_results_until_reveal` Projector hides results until the presenter presses H; `allow_change_answer` Participant may change the answer until the slide is locked or the session closes. Always false for quiz slides.
- `grid_2x2`: `required` Self-paced: participant must answer before Next; `show_results_on_phones` After answering, the phone shows combined results; `hide_results_until_reveal` Projector hides results until the presenter presses H; `allow_change_answer` Participant may change the answer until the slide is locked or the session closes. Always false for quiz slides.
- `guess_number`: `required` Self-paced: participant must answer before Next; `show_results_on_phones` After answering, the phone shows combined results; `hide_results_until_reveal` Projector hides results until the presenter presses H; `allow_change_answer` Participant may change the answer until the slide is locked or the session closes. Always false for quiz slides.
- `quick_form`: `required` Self-paced: participant must answer before Next; `show_results_on_phones` After answering, the phone shows combined results; `hide_results_until_reveal` Projector hides results until the presenter presses H; `allow_change_answer` Participant may change the answer until the slide is locked or the session closes. Always false for quiz slides.
- `quiz_select`: `required` Self-paced: participant must answer before Next; `show_results_on_phones` After answering, the phone shows combined results; `hide_results_until_reveal` Projector hides results until the presenter presses H; `speed_bonus` On: 500 to 1000 by speed. Off: flat 1000 for a correct answer.
- `quiz_type_answer`: `required` Self-paced: participant must answer before Next; `show_results_on_phones` After answering, the phone shows combined results; `hide_results_until_reveal` Projector hides results until the presenter presses H; `speed_bonus` On: 500 to 1000 by speed. Off: flat 1000 for a correct answer.
- `video`: `video_url` YouTube link

<!-- GENERATED:slide-json END -->
