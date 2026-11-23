# MCCIA Pulse: database schema

The SQL is in [`db/schema.sql`](../db/schema.sql) (PostgreSQL 14+). It has been loaded and checked on PostgreSQL 15. [`db/schema-checks.sql`](../db/schema-checks.sql) inserts sample rows and confirms each constraint does its job.

The frontend's mock backend (`src/mock/db.ts`) uses the same table and column names, so what you see in the mock is what this schema stores.

Related: [API-CONTRACT.md](API-CONTRACT.md) (what the API returns), [BACKEND-RULES.md](BACKEND-RULES.md) (rules to enforce), [REGISTRATION-PORTAL-INTEGRATION.md](REGISTRATION-PORTAL-INTEGRATION.md).

## Questions for you (please answer before building the participant tables)

1. **One registration ID per person, or one per registration?** We don't know whether the registration portal's `registration_id` identifies the *person* (the same value every time Rahul registers) or the *registration* (a new value for each program).
   - The schema works either way. `program_participants.external_registration_id` always stores the portal's `registration_id`.
   - If the portal also has a person-level ID, send it as `person_id` in the sync and it goes into `participants.external_registration_id`.
   - The same person is recognised across programs by the cleaned mobile number.
   - Please confirm which one the portal sends.
2. **Can two registered people share a mobile number** (an office landline or a shared phone)? The schema makes `participants.mobile` unique, so each number is one person. If sharing happens, we need a different matching rule; tell us before building `participants`.
3. **Admin login**: should tokens be stored in a table (opaque tokens, easy to revoke) or be signed JWTs? Either works with the contract. Login code in the frontend sits in one module so it can later move to MCCIA App Hub SSO.

## Conventions

- Primary keys are `uuid` with `DEFAULT gen_random_uuid()`.
- Times are `timestamptz` (stored in UTC; the frontend shows them in IST). Program start and end dates are `date`.
- JSON columns are `jsonb`. Their shapes are listed under [Slide JSON](#slide-json).
- `updated_at` is kept current by the `set_updated_at()` trigger.
- Mobile numbers are stored **clean**: exactly 10 digits, starting with 6 to 9, with no `+91`, no leading 0, no spaces or dashes. A `CHECK` constraint enforces this. The cleaning rule is in BACKEND-RULES.md.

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

  programs { uuid id PK; text external_program_id UK; uuid company_id FK; date start_date; date end_date; program_status status }
  participants { uuid id PK; text external_registration_id UK; char10 mobile UK; text full_name; participant_source source }
  program_participants { uuid id PK; uuid program_id FK; uuid participant_id FK; text external_registration_id; text access_token UK }
  sessions { uuid id PK; uuid program_id FK; uuid deck_id FK; char6 join_code; pace_mode pace_mode; session_status status }
  responses { uuid id PK; uuid session_id FK; uuid slide_id FK; uuid participant_id FK; jsonb answer; int points_awarded }
```

## Enums

| Enum | Values |
|---|---|
| `admin_role` | `super_admin`, `admin`, `presenter` |
| `program_status` | `draft`, `scheduled`, `ongoing`, `completed`, `cancelled` |
| `delivery_mode` | `in_person`, `online` |
| `trainer_role` | `lead`, `co_trainer` |
| `participant_source` | `registration`, `walk_in` |
| `pace_mode` | `presenter` (phones follow the presenter, used for quizzes), `audience` (self-paced, used for feedback) |
| `session_status` | `draft` → `live` → `closed` (an admin can reopen: `closed` → `live`) |
| `join_source` | `whatsapp_link`, `join_code` |
| `qna_status` | `pending` (waiting for moderation), `visible`, `answered`, `hidden` |
| `moderation_status` | `pending`, `approved`, `rejected` (open ended answers when moderation is on) |
| `actor_type` | `admin`, `participant`, `portal`, `system` |
| `template_category` | `feedback`, `quiz`, `other` |
| `slide_layout` | `default`, `image_left`, `image_right`, `image_background` |
| `option_kind` | `option`, `statement`, `form_field`, `accepted_answer` |
| `slide_type` | 21 types, listed under [Slide JSON](#slide-json) |

## Reference data

### `admin_users`: MCCIA team members who use the admin screens

| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| name | text | Display name |
| email | text, unique (case-insensitive) | Zoho email; also the future App Hub SSO identity |
| role | admin_role | What they may do (see the roles table in the API contract) |
| is_active | boolean | Disabled accounts cannot sign in (`ACCOUNT_DISABLED`) |
| password_hash | text, nullable | Hashed with bcrypt or argon2; null once SSO is used |
| last_login_at | timestamptz | For the audit trail |
| created_at, updated_at | timestamptz | |

### `companies`: client companies whose employees attend

| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| name | text, unique (case-insensitive) | "ABC Pvt Ltd" |
| industry, city | text | For filters and reports |
| contact_name, contact_email, contact_phone | text | HR or training contact at the client |
| logo_url | text | Shown next to the MCCIA logo when `programs.show_client_logo` is on |
| created_at, updated_at | timestamptz | |

### `trainers`: external trainers

| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| name, email, phone, organisation | text | |
| expertise | text[] | Topic tags, e.g. `{Communication,Leadership}` |
| created_at, updated_at | timestamptz | |

The average rating shown in the trainer list is computed: the average of every `scales` rating on slides with `settings.report_role = "trainer_rating"`, across sessions of the trainer's programs.

### `programs`: one CBP training for one company

| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| external_program_id | text, unique, nullable | The program's ID in the registration portal |
| title | text | "Effective Communication" |
| company_id | uuid FK → companies | The client |
| start_date, end_date | date | `CHECK end_date >= start_date` |
| venue | text | |
| delivery_mode | delivery_mode | |
| status | program_status | |
| show_client_logo | boolean | Show the client logo on slides, phones and reports |
| created_by | uuid FK → admin_users | |
| created_at, updated_at | timestamptz | |

### `program_trainers`: trainers of a program

| Column | Type | Notes |
|---|---|---|
| program_id | uuid FK, PK part | |
| trainer_id | uuid FK, PK part | |
| role | trainer_role | `lead` or `co_trainer` |

### `participants`: a person

| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| external_registration_id | text, unique, nullable | **Person-level** ID from the portal, only if it has one (see question 1). Null for walk-ins |
| full_name | text | As registered |
| mobile | char(10), unique | Cleaned. Used to recognise the same person across programs and for join-code matching |
| email | text | |
| company_id | uuid FK → companies, nullable | Employer |
| employee_code, department, designation | text | Shown in reports |
| source | participant_source | `walk_in` if first created through a join code |
| created_at, updated_at | timestamptz | |

### `program_participants`: enrolment of a person in a program, plus their personal link

| Column | Type | Notes |
|---|---|---|
| id | uuid PK | Called `program_participant_id` in the API |
| program_id | uuid FK → programs | |
| participant_id | uuid FK → participants | `UNIQUE (program_id, participant_id)` |
| external_registration_id | text | The portal's `registration_id`. Unique within the program when not null |
| enrolment_source | participant_source | `walk_in` if they joined this program through the join code |
| access_token | text, unique | Random 32 bytes, base64url (43 characters). Contains no personal data. Goes in the WhatsApp link `/p/{token}`. Stored in plain text because admins must be able to copy the link again later |
| token_expires_at | timestamptz | Default: program end date (23:59 IST) + 30 days |
| token_revoked_at | timestamptz | Set when the person is removed from the program (`remove_missing` sync) |
| link_sent_at | timestamptz | Set when the portal reports the WhatsApp message was sent |
| first_opened_at | timestamptz | First `GET /me` with this token. Shows link status "opened" |
| wrong_person_reported_at | timestamptz | "Not you?" was pressed on this link |
| join_code_used_at | timestamptz | Last time this person got in with the join code instead of their link (flag for misuse) |
| created_at, updated_at | timestamptz | |

### `revoked_access_tokens`: links replaced by "Regenerate link"

| Column | Type | Notes |
|---|---|---|
| token_hash | text PK | sha256 (hex) of the old token |
| program_participant_id | uuid FK | |
| revoked_at | timestamptz | |

This table lets an old link return `TOKEN_REVOKED` ("a new link may have been sent to you") rather than the more confusing `TOKEN_INVALID`.

### `join_tokens`: tokens issued by `POST /join`

| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| token | text, unique | Same format as `access_token`. **Never** the person's WhatsApp token |
| program_participant_id | uuid FK | The enrolment it was matched to |
| session_id | uuid FK → sessions | The session whose code was used |
| name_entered | text | What the person typed. Reports compare it with `participants.full_name` |
| mobile_entered | text | Raw input before cleaning |
| ip | inet | For rate limiting and misuse checks |
| user_agent | text | |
| expires_at | timestamptz | Same as the enrolment's token expiry |
| revoked_at | timestamptz | Revoked together with the enrolment's link on regenerate |
| created_at | timestamptz | |

## Decks and slides

### `decks`: a set of slides (templates have `is_template = true`)

| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| title, description | text | |
| is_template | boolean | Shown in the templates library |
| template_category | template_category | `feedback` or `quiz` |
| default_pace_mode | pace_mode | Suggested pace when creating a session from this template |
| source_deck_id | uuid FK → decks | The template it was copied from |
| theme | jsonb | `{ "name": "light" \| "navy", "show_client_logo": true }` |
| created_by | uuid FK → admin_users | |
| created_at, updated_at | timestamptz | |

A session never points at a template. Creating a session **copies** the deck (slides and options), and `sessions.deck_id` is the copy (unique). Editing a template later never changes past sessions or their results.

### `slides`

| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| deck_id | uuid FK → decks (cascade) | |
| position | integer | 0-based order. `UNIQUE (deck_id, position) DEFERRABLE INITIALLY DEFERRED`, so slides can be reordered inside one transaction |
| type | slide_type | |
| title | text | Question or heading |
| description | text | Subheading, paragraph text, or the quote text |
| image_url | text | |
| layout | slide_layout | Where the image goes |
| settings | jsonb | Depends on `type`, see [Slide JSON](#slide-json) |
| speaker_notes | text | Presenter laptop only; never sent to phones |
| time_limit_sec | integer, 5 to 120 | Quiz slides only (default 20, type answer 30) |
| created_at, updated_at | timestamptz | |

### `slide_options`

| Column | Type | Notes |
|---|---|---|
| id | uuid PK | Referenced in answers (`option_ids`, `ratings` keys, and so on) |
| slide_id | uuid FK → slides (cascade) | |
| position | integer | `UNIQUE (slide_id, position)`, deferrable |
| label | text | Option text, scale statement, form field label, or accepted answer |
| image_url | text | Optional image for multiple choice options |
| is_correct | boolean | Quiz select only. **Never sent to phones before the quiz ends** |
| kind | option_kind | See the per-type list below |
| meta | jsonb | `form_field`: `{field_type, required, choices[], placeholder}`. `quiz_select`: `{color, shape}` |

### `media_assets`: uploaded images

| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| url | text | Public URL (object storage or CDN) |
| file_name, mime_type | text | JPG, PNG, WEBP, GIF and SVG only |
| size_bytes | integer | Maximum 5 MB |
| uploaded_by | uuid FK → admin_users | |
| created_at | timestamptz | |

## Sessions and responses

### `sessions`: one run of a deck inside a program

| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| program_id | uuid FK → programs | |
| deck_id | uuid FK → decks, unique | The session's own copy of the deck |
| source_template_id | uuid FK → decks | The template it was copied from (for reports) |
| title | text | "Day 1 Feedback", "Final Quiz" |
| join_code | char(6) | Digits only. **Unique among sessions that are not closed** (partial unique index) |
| pace_mode | pace_mode | |
| status | session_status | |
| current_slide_id | uuid FK → slides | Presenter pace: the slide phones show |
| results_hidden | boolean | Session default: hide results on the projector until revealed |
| allow_walkins | boolean | Join code accepts unknown mobile numbers as walk-ins |
| show_join_strip | boolean | Projector top strip with the join URL and code |
| opens_at, closes_at | timestamptz | Audience pace: the window in which answers are accepted |
| started_at, ended_at | timestamptz | |
| version | bigint | Increased on every change in the session; the realtime `version` |
| created_by | uuid FK → admin_users | |
| created_at, updated_at | timestamptz | |

### `session_slide_state`: live state of a slide in a session

| Column | Type | Notes |
|---|---|---|
| session_id, slide_id | uuid, PK | Created on first use |
| results_visible | boolean | Presenter pressed H (show results) |
| voting_locked | boolean | Presenter pressed L |
| quiz_started_at | timestamptz | Presenter started the timer (T) |
| quiz_ends_at | timestamptz | `quiz_started_at + time_limit_sec`. Answers are accepted until `quiz_ends_at + 1 s` |

### `session_participations`: a participant's presence in a session

| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| session_id, participant_id | uuid FK | `UNIQUE (session_id, participant_id)` |
| joined_at | timestamptz | First visit to this session |
| last_seen_at | timestamptz | Updated on each participant-state poll. "Online" means seen in the last 30 s |
| last_slide_id | uuid FK → slides | Audience pace: where to resume |
| completed_at | timestamptz | Audience pace: "Submit feedback" pressed |
| join_source | join_source | How they first got into this session |
| join_code_used_at | timestamptz | Set if they ever entered this session with the join code |
| user_agent | text | |

### `responses`: one answer per participant per slide

| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| session_id, slide_id, participant_id | uuid FK | `UNIQUE (session_id, slide_id, participant_id)` |
| answer | jsonb | Shape depends on the slide type, see [Slide JSON](#slide-json) |
| is_correct | boolean | Quiz only, decided by the backend |
| points_awarded | integer, 0 to 1000 | Quiz only, calculated by the backend (formula in BACKEND-RULES.md) |
| response_time_ms | integer | Quiz only: server receive time minus `quiz_started_at` |
| moderation_status | moderation_status | Open ended answers with moderation on |
| client_submission_id | text | Idempotency key from the phone, so a retried submission counts once |
| submitted_at, updated_at | timestamptz | `updated_at` changes when a feedback answer is changed |

### `response_items`: the answer split into rows for simple SQL

| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| response_id | uuid FK → responses (cascade) | |
| slide_option_id | uuid FK → slide_options, nullable | The option, statement, item or form field |
| value_number | numeric | Rating, rank position, points, guess or grid coordinate |
| value_text | text | Word (normalised: lowercase, single spaces), open text or form value |
| dimension | char(1) | `grid_2x2` only: `x` or `y` |

Rows written per type:

| Type | Rows |
|---|---|
| multiple_choice, quiz_select | one per chosen option (`slide_option_id`) |
| word_cloud | one per word (`value_text` normalised) |
| open_ended, quiz_type_answer | one (`value_text`; type answers normalised) |
| scales | one per rated statement (`slide_option_id`, `value_number` = rating) |
| ranking | one per item (`slide_option_id`, `value_number` = position, 1 is the top) |
| hundred_points | one per option with more than 0 points (`value_number` = points) |
| grid_2x2 | two per item (`dimension` x and y, `value_number`) |
| guess_number | one (`value_number`) |
| quick_form | one per field (`value_text`, or `value_number` for number fields) |

Example: the average per statement for a feedback session:

```sql
SELECT so.label, round(avg(ri.value_number), 2) AS average, count(*) AS answers
FROM response_items ri
JOIN responses r      ON r.id = ri.response_id
JOIN slide_options so ON so.id = ri.slide_option_id
WHERE r.session_id = $1 AND so.kind = 'statement'
GROUP BY so.slide_id, so.position, so.label
ORDER BY so.slide_id, so.position;
```

### `qna_questions` and `qna_upvotes`

| Column | Type | Notes |
|---|---|---|
| qna_questions.id | uuid PK | |
| session_id, slide_id, participant_id | uuid FK | Who asked; shown to admins only, unless the slide shows names |
| text | text | Up to `settings.char_limit` |
| status | qna_status | `pending` when moderation is on, otherwise `visible` |
| upvote_count | integer | Kept equal to `count(qna_upvotes)` |
| created_at | timestamptz | |
| qna_upvotes (question_id, participant_id) | PK | One upvote per person per question |

### `audit_log`

| Column | Type | Notes |
|---|---|---|
| id | uuid PK | |
| actor_type, actor_id | actor_type, uuid | Who |
| action | text | Examples below |
| entity_type, entity_id | text, uuid | What |
| details | jsonb | Before/after values, counts, notes |
| created_at | timestamptz | |

Actions the mock writes today: `company.create`, `company.delete`, `trainer.delete`, `program.create`, `program.delete`, `participants.sync`, `participant.regenerate_token`, `participant.join_code`, `participant.walkin_join`, `participant.report_wrong_person`. Later phases add: `session.start`, `session.end`, `session.reopen`, `slide.reset`, `slide.delete`, `response.moderate`, `qna.moderate`.

## Indexes

All the indexes the build prompt asked for are included, plus a few more:

- `responses (session_id, slide_id)`, `responses (participant_id)`
- `program_participants (access_token)`: unique
- `sessions (join_code) WHERE status <> 'closed'`: unique (partial)
- `response_items (response_id)`, `response_items (slide_option_id)`
- Also: `programs (company_id)`, `programs (start_date)`, `program_trainers (trainer_id)`, `participants (company_id)`, `program_participants (participant_id)`, `session_participations (participant_id)`, `qna_questions (session_id, slide_id)`, `audit_log (entity_type, entity_id)`, `audit_log (created_at)`

## Slide JSON

`slides.settings` defaults and `responses.answer` shapes for each slide type. Settings shared by every interactive slide:

- `required`: self-paced; the participant must answer before moving on.
- `show_results_on_phones`: the phone shows combined results after answering.
- `hide_results_until_reveal`: the projector waits for the presenter to reveal results.
- `allow_change_answer`: always `false` for quiz slides.

Validation rules for answers are in BACKEND-RULES.md.

<!-- GENERATED:slide-json START -->
<!-- generated by `npm run docs` from src/lib/schemas/slides.ts; do not edit by hand -->

| Slide type (`slides.type`) | Label | Default `slides.settings` | `responses.answer` shape |
|---|---|---|---|
| `multiple_choice` | Multiple choice | `{"required":false,"show_results_on_phones":true,"hide_results_until_reveal":false,"allow_change_answer":true,"multi_select":false,"max_selections":null,"chart_type":"bars"}` | `{"option_ids":["<option_id>"]}` |
| `word_cloud` | Word cloud | `{"required":false,"show_results_on_phones":true,"hide_results_until_reveal":false,"allow_change_answer":true,"max_entries":3,"max_words_per_entry":3,"profanity_filter":true}` | `{"words":["..."]}` |
| `open_ended` | Open ended | `{"required":false,"show_results_on_phones":true,"hide_results_until_reveal":false,"allow_change_answer":true,"char_limit":250,"display":"cards","moderation":false,"show_names_on_projector":false}` | `{"text":"..."}` |
| `scales` | Scales | `{"required":false,"show_results_on_phones":true,"hide_results_until_reveal":false,"allow_change_answer":true,"min":1,"max":5,"min_label":"Poor","max_label":"Excellent","report_role":"none"}` | `{"ratings":{"<statement_option_id>":4}}` |
| `ranking` | Ranking | `{"required":false,"show_results_on_phones":true,"hide_results_until_reveal":false,"allow_change_answer":true}` | `{"order":["<option_id>","..."]}` |
| `qna` | Q&A | `{"required":false,"show_results_on_phones":true,"hide_results_until_reveal":false,"allow_change_answer":true,"moderation":false,"allow_upvotes":true,"show_names_on_projector":false,"max_questions_per_participant":5,"char_limit":200}` | uses `qna_questions` |
| `hundred_points` | 100 points | `{"required":false,"show_results_on_phones":true,"hide_results_until_reveal":false,"allow_change_answer":true,"total_points":100}` | `{"points":{"<option_id>":40}}` |
| `grid_2x2` | 2 x 2 grid | `{"required":false,"show_results_on_phones":true,"hide_results_until_reveal":false,"allow_change_answer":true,"min":0,"max":10,"x_label":"Effort","y_label":"Impact","x_min_label":"Low","x_max_label":"High","y_min_label":"Low","y_max_label":"High"}` | `{"positions":{"<option_id>":{"x":7,"y":3}}}` |
| `guess_number` | Guess the number | `{"required":false,"show_results_on_phones":true,"hide_results_until_reveal":false,"allow_change_answer":true,"min":0,"max":100,"step":1,"correct_value":null}` | `{"value":42}` |
| `quick_form` | Quick form | `{"required":false,"show_results_on_phones":true,"hide_results_until_reveal":false,"allow_change_answer":true}` | `{"fields":{"<field_option_id>":"value"}}` |
| `quiz_select` | Quiz: select answer | `{"required":false,"show_results_on_phones":true,"hide_results_until_reveal":false,"allow_change_answer":false,"points_enabled":true,"speed_bonus":true}` | `{"option_ids":["<option_id>"]}` |
| `quiz_type_answer` | Quiz: type answer | `{"required":false,"show_results_on_phones":true,"hide_results_until_reveal":false,"allow_change_answer":false,"points_enabled":true,"speed_bonus":true,"max_length":60}` | `{"text":"..."}` |
| `leaderboard` | Leaderboard | `{"top_n":10,"is_final":false}` | no answers |
| `heading` | Heading | `{}` | no answers |
| `paragraph` | Paragraph | `{}` | no answers |
| `bullets` | Bullets | `{"items":[]}` | no answers |
| `image` | Image | `{"caption":""}` | no answers |
| `video` | Video | `{"video_url":""}` | no answers |
| `big_number` | Big number | `{"number":"100%","label":""}` | no answers |
| `quote` | Quote | `{"author":""}` | no answers |
| `join_instructions` | Join instructions | `{}` | no answers |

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
