-- =====================================================================================
-- MCCIA Pulse: PostgreSQL schema (PostgreSQL 14+)
-- Explained table by table in docs/DATABASE-SCHEMA.md. The mock backend in src/mock uses the same
-- table and column names (src/mock/db.ts).
--
-- Conventions
--   * ids are UUID (gen_random_uuid(), built into PostgreSQL 13+)
--   * timestamps are timestamptz (stored UTC, shown in Asia/Kolkata)
--   * JSON columns are jsonb; their shapes are documented in docs/DATABASE-SCHEMA.md
--   * updated_at is maintained by the set_updated_at() trigger
-- =====================================================================================

BEGIN;

-- ---------- enums ----------
CREATE TYPE admin_role         AS ENUM ('super_admin', 'admin', 'presenter');
CREATE TYPE program_status     AS ENUM ('draft', 'scheduled', 'ongoing', 'completed', 'cancelled');
CREATE TYPE delivery_mode      AS ENUM ('in_person', 'online');
CREATE TYPE trainer_role       AS ENUM ('lead', 'co_trainer');
CREATE TYPE participant_source AS ENUM ('registration', 'walk_in');
CREATE TYPE pace_mode          AS ENUM ('presenter', 'audience');
CREATE TYPE session_status     AS ENUM ('draft', 'live', 'closed');
CREATE TYPE join_source        AS ENUM ('whatsapp_link', 'join_code');
CREATE TYPE qna_status         AS ENUM ('pending', 'visible', 'answered', 'hidden');
CREATE TYPE moderation_status  AS ENUM ('pending', 'approved', 'rejected');
CREATE TYPE actor_type         AS ENUM ('admin', 'participant', 'portal', 'system');
CREATE TYPE template_category  AS ENUM ('feedback', 'quiz', 'other');
CREATE TYPE slide_layout       AS ENUM ('default', 'image_left', 'image_right', 'image_background');
CREATE TYPE option_kind        AS ENUM ('option', 'statement', 'form_field', 'accepted_answer');
CREATE TYPE slide_type AS ENUM (
  'multiple_choice', 'word_cloud', 'open_ended', 'scales', 'ranking', 'qna', 'hundred_points',
  'grid_2x2', 'guess_number', 'quick_form',
  'quiz_select', 'quiz_type_answer', 'leaderboard',
  'heading', 'paragraph', 'bullets', 'image', 'video', 'big_number', 'quote', 'join_instructions'
);

-- ---------- helpers ----------
CREATE FUNCTION set_updated_at() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END $$;

-- =====================================================================================
-- Reference data
-- =====================================================================================

-- MCCIA team members who use the admin screens.
CREATE TABLE admin_users (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name           text        NOT NULL,
  email          text        NOT NULL,                     -- Zoho email; also the future App Hub SSO identity
  role           admin_role  NOT NULL DEFAULT 'admin',
  is_active      boolean     NOT NULL DEFAULT true,
  password_hash  text,                                     -- null once SSO is used
  last_login_at  timestamptz,
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX admin_users_email_key ON admin_users (lower(email));

-- Client companies whose employees attend programs.
CREATE TABLE companies (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name           text        NOT NULL,
  industry       text,
  city           text,
  contact_name   text,
  contact_email  text,
  contact_phone  text,
  logo_url       text,                                     -- shown next to the MCCIA logo when programs.show_client_logo
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX companies_name_key ON companies (lower(name));

-- External trainers hired for programs.
CREATE TABLE trainers (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name           text        NOT NULL,
  email          text,
  phone          text,
  organisation   text,
  expertise      text[]      NOT NULL DEFAULT '{}',
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now()
);

-- One CBP training for one company.
CREATE TABLE programs (
  id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  external_program_id  text UNIQUE,                        -- program id in the registration portal (nullable)
  title                text           NOT NULL,
  company_id           uuid           NOT NULL REFERENCES companies (id) ON DELETE RESTRICT,
  start_date           date           NOT NULL,
  end_date             date           NOT NULL,
  venue                text,
  delivery_mode        delivery_mode  NOT NULL DEFAULT 'in_person',
  status               program_status NOT NULL DEFAULT 'scheduled',
  show_client_logo     boolean        NOT NULL DEFAULT true,
  created_by           uuid REFERENCES admin_users (id) ON DELETE SET NULL,
  created_at           timestamptz    NOT NULL DEFAULT now(),
  updated_at           timestamptz    NOT NULL DEFAULT now(),
  CONSTRAINT programs_dates_check CHECK (end_date >= start_date)
);
CREATE INDEX programs_company_id_idx ON programs (company_id);
CREATE INDEX programs_start_date_idx ON programs (start_date DESC);

-- Trainers of a program (a program can have several).
CREATE TABLE program_trainers (
  program_id  uuid         NOT NULL REFERENCES programs (id) ON DELETE CASCADE,
  trainer_id  uuid         NOT NULL REFERENCES trainers (id) ON DELETE RESTRICT,
  role        trainer_role NOT NULL DEFAULT 'lead',
  PRIMARY KEY (program_id, trainer_id)
);
CREATE INDEX program_trainers_trainer_id_idx ON program_trainers (trainer_id);

-- A person. Recognised across programs by the cleaned mobile number (see BACKEND-RULES.md).
CREATE TABLE participants (
  id                        uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  external_registration_id  text UNIQUE,                   -- person-level id from the portal, if it has one (OPEN QUESTION)
  full_name                 text               NOT NULL,
  mobile                    char(10)           NOT NULL,   -- cleaned: 10 digits, starts 6-9
  email                     text,
  company_id                uuid REFERENCES companies (id) ON DELETE SET NULL,
  employee_code             text,
  department                text,
  designation               text,
  source                    participant_source NOT NULL DEFAULT 'registration',
  created_at                timestamptz        NOT NULL DEFAULT now(),
  updated_at                timestamptz        NOT NULL DEFAULT now(),
  CONSTRAINT participants_mobile_check CHECK (mobile ~ '^[6-9][0-9]{9}$')
);
CREATE UNIQUE INDEX participants_mobile_key ON participants (mobile);   -- OPEN QUESTION: shared office numbers?
CREATE INDEX participants_company_id_idx ON participants (company_id);

-- Enrolment of a person in a program, with their personalised link token.
CREATE TABLE program_participants (
  id                        uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  program_id                uuid               NOT NULL REFERENCES programs (id) ON DELETE CASCADE,
  participant_id            uuid               NOT NULL REFERENCES participants (id) ON DELETE RESTRICT,
  external_registration_id  text,                          -- the portal's registration_id (one per person per program)
  enrolment_source          participant_source NOT NULL DEFAULT 'registration',
  access_token              text               NOT NULL,   -- random 32 bytes, base64url; goes in the WhatsApp link
  token_expires_at          timestamptz,                   -- default: program end_date + 30 days
  token_revoked_at          timestamptz,                   -- set when removed from the program
  link_sent_at              timestamptz,                   -- portal reports the WhatsApp message was sent
  first_opened_at           timestamptz,                   -- first GET /me with the link token
  wrong_person_reported_at  timestamptz,                   -- "Not you?" pressed
  join_code_used_at         timestamptz,                   -- last time this person came in through a join code
  created_at                timestamptz        NOT NULL DEFAULT now(),
  updated_at                timestamptz        NOT NULL DEFAULT now(),
  CONSTRAINT program_participants_program_participant_key UNIQUE (program_id, participant_id),
  CONSTRAINT program_participants_access_token_key UNIQUE (access_token)
);
CREATE UNIQUE INDEX program_participants_registration_key
  ON program_participants (program_id, external_registration_id) WHERE external_registration_id IS NOT NULL;
CREATE INDEX program_participants_participant_id_idx ON program_participants (participant_id);

-- Tokens replaced by "regenerate link", so an old link answers TOKEN_REVOKED instead of TOKEN_INVALID.
CREATE TABLE revoked_access_tokens (
  token_hash              text PRIMARY KEY,                -- sha256 of the old token (hex)
  program_participant_id  uuid        NOT NULL REFERENCES program_participants (id) ON DELETE CASCADE,
  revoked_at              timestamptz NOT NULL DEFAULT now()
);

-- Tokens issued by POST /join (join code + mobile). Separate from access_token so reports can flag them.
CREATE TABLE join_tokens (
  id                      uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  token                   text        NOT NULL UNIQUE,
  program_participant_id  uuid        NOT NULL REFERENCES program_participants (id) ON DELETE CASCADE,
  session_id              uuid        NOT NULL,             -- FK added after sessions is created
  name_entered            text        NOT NULL,             -- what the person typed (compare with full_name)
  mobile_entered          text        NOT NULL,             -- raw input, before cleaning
  ip                      inet,
  user_agent              text,
  expires_at              timestamptz NOT NULL,
  revoked_at              timestamptz,
  created_at              timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX join_tokens_program_participant_id_idx ON join_tokens (program_participant_id);

-- =====================================================================================
-- Decks and slides
-- =====================================================================================

-- A set of slides. Templates have is_template = true. A session always gets its own copy.
CREATE TABLE decks (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title              text        NOT NULL,
  description        text,
  is_template        boolean     NOT NULL DEFAULT false,
  template_category  template_category,
  default_pace_mode  pace_mode,                             -- suggested pace when a session is created from it
  source_deck_id     uuid REFERENCES decks (id) ON DELETE SET NULL,  -- template it was copied from
  theme              jsonb       NOT NULL DEFAULT '{"name":"light","show_client_logo":true}',
  created_by         uuid REFERENCES admin_users (id) ON DELETE SET NULL,
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX decks_is_template_idx ON decks (is_template) WHERE is_template;

-- One slide. settings jsonb shape depends on type (docs/DATABASE-SCHEMA.md §Slide JSON).
CREATE TABLE slides (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  deck_id         uuid         NOT NULL REFERENCES decks (id) ON DELETE CASCADE,
  position        integer      NOT NULL,                     -- 0-based order in the deck
  type            slide_type   NOT NULL,
  title           text         NOT NULL DEFAULT '',
  description     text,
  image_url       text,
  layout          slide_layout NOT NULL DEFAULT 'default',
  settings        jsonb        NOT NULL DEFAULT '{}',
  speaker_notes   text,
  time_limit_sec  integer,                                  -- quiz slides only
  created_at      timestamptz  NOT NULL DEFAULT now(),
  updated_at      timestamptz  NOT NULL DEFAULT now(),
  CONSTRAINT slides_time_limit_check CHECK (time_limit_sec IS NULL OR time_limit_sec BETWEEN 5 AND 120),
  CONSTRAINT slides_deck_position_key UNIQUE (deck_id, position) DEFERRABLE INITIALLY DEFERRED
);

-- Choices, scale statements, form fields and accepted quiz answers of a slide.
CREATE TABLE slide_options (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slide_id    uuid        NOT NULL REFERENCES slides (id) ON DELETE CASCADE,
  position    integer     NOT NULL,
  label       text        NOT NULL DEFAULT '',
  image_url   text,
  is_correct  boolean     NOT NULL DEFAULT false,            -- quiz_select only
  kind        option_kind NOT NULL DEFAULT 'option',
  meta        jsonb       NOT NULL DEFAULT '{}',             -- form_field: {field_type, required, choices, placeholder}; quiz: {color, shape}
  CONSTRAINT slide_options_slide_position_key UNIQUE (slide_id, position) DEFERRABLE INITIALLY DEFERRED
);

-- Uploaded images.
CREATE TABLE media_assets (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  url          text        NOT NULL,
  file_name    text        NOT NULL,
  mime_type    text        NOT NULL,
  size_bytes   integer     NOT NULL CHECK (size_bytes > 0),
  uploaded_by  uuid REFERENCES admin_users (id) ON DELETE SET NULL,
  created_at   timestamptz NOT NULL DEFAULT now()
);

-- =====================================================================================
-- Sessions and responses
-- =====================================================================================

-- One run of a deck inside a program (e.g. "Day 1 Feedback", "Final Quiz").
CREATE TABLE sessions (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  program_id          uuid           NOT NULL REFERENCES programs (id) ON DELETE CASCADE,
  deck_id             uuid           NOT NULL UNIQUE REFERENCES decks (id) ON DELETE RESTRICT,  -- the session's own copy
  source_template_id  uuid REFERENCES decks (id) ON DELETE SET NULL,
  title               text           NOT NULL,
  join_code           char(6)        NOT NULL,
  pace_mode           pace_mode      NOT NULL,
  status              session_status NOT NULL DEFAULT 'draft',
  current_slide_id    uuid REFERENCES slides (id) ON DELETE SET NULL,  -- presenter pace
  results_hidden      boolean        NOT NULL DEFAULT false,
  allow_walkins       boolean        NOT NULL DEFAULT false,
  show_join_strip     boolean        NOT NULL DEFAULT true,
  opens_at            timestamptz,                           -- audience pace: answers accepted from
  closes_at           timestamptz,                           -- audience pace: answers accepted until
  started_at          timestamptz,
  ended_at            timestamptz,
  version             bigint         NOT NULL DEFAULT 1,     -- bumped on every change; realtime "version"
  created_by          uuid REFERENCES admin_users (id) ON DELETE SET NULL,
  created_at          timestamptz    NOT NULL DEFAULT now(),
  updated_at          timestamptz    NOT NULL DEFAULT now(),
  CONSTRAINT sessions_join_code_check CHECK (join_code ~ '^[0-9]{6}$'),
  CONSTRAINT sessions_window_check CHECK (closes_at IS NULL OR opens_at IS NULL OR closes_at > opens_at)
);
CREATE UNIQUE INDEX sessions_join_code_open_key ON sessions (join_code) WHERE status <> 'closed';
CREATE INDEX sessions_program_id_idx ON sessions (program_id);
CREATE INDEX sessions_status_idx ON sessions (status) WHERE status = 'live';

ALTER TABLE join_tokens
  ADD CONSTRAINT join_tokens_session_id_fkey FOREIGN KEY (session_id) REFERENCES sessions (id) ON DELETE CASCADE;

-- Live state of each slide within a session (reveal, lock, quiz timer).
CREATE TABLE session_slide_state (
  session_id       uuid        NOT NULL REFERENCES sessions (id) ON DELETE CASCADE,
  slide_id         uuid        NOT NULL REFERENCES slides (id) ON DELETE CASCADE,
  results_visible  boolean     NOT NULL DEFAULT false,
  voting_locked    boolean     NOT NULL DEFAULT false,
  quiz_started_at  timestamptz,
  quiz_ends_at     timestamptz,
  PRIMARY KEY (session_id, slide_id),
  CONSTRAINT session_slide_state_quiz_check CHECK (quiz_ends_at IS NULL OR quiz_ends_at > quiz_started_at)
);

-- A participant's presence in a session (joined, last seen, resume point, completed).
CREATE TABLE session_participations (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id         uuid        NOT NULL REFERENCES sessions (id) ON DELETE CASCADE,
  participant_id     uuid        NOT NULL REFERENCES participants (id) ON DELETE RESTRICT,
  joined_at          timestamptz NOT NULL DEFAULT now(),
  last_seen_at       timestamptz NOT NULL DEFAULT now(),
  last_slide_id      uuid REFERENCES slides (id) ON DELETE SET NULL,   -- audience pace resume point
  completed_at       timestamptz,                                       -- "Submit feedback" pressed
  join_source        join_source NOT NULL,                              -- how they first got in
  join_code_used_at  timestamptz,                                       -- set if they ever used the join code here
  user_agent         text,
  CONSTRAINT session_participations_session_participant_key UNIQUE (session_id, participant_id)
);
CREATE INDEX session_participations_participant_id_idx ON session_participations (participant_id);

-- One answer per participant per slide per session. answer jsonb shape depends on slide type.
CREATE TABLE responses (
  id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id            uuid        NOT NULL REFERENCES sessions (id) ON DELETE CASCADE,
  slide_id              uuid        NOT NULL REFERENCES slides (id) ON DELETE CASCADE,
  participant_id        uuid        NOT NULL REFERENCES participants (id) ON DELETE RESTRICT,
  answer                jsonb       NOT NULL,
  is_correct            boolean,                             -- quiz only, set by the backend
  points_awarded        integer,                             -- quiz only, set by the backend
  response_time_ms      integer,                             -- quiz only: received_at - quiz_started_at
  moderation_status     moderation_status,                   -- open ended with moderation on
  client_submission_id  text,                                -- idempotency key from the phone
  submitted_at          timestamptz NOT NULL DEFAULT now(),
  updated_at            timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT responses_one_per_slide_key UNIQUE (session_id, slide_id, participant_id),
  CONSTRAINT responses_points_check CHECK (points_awarded IS NULL OR points_awarded BETWEEN 0 AND 1000)
);
CREATE INDEX responses_session_slide_idx ON responses (session_id, slide_id);
CREATE INDEX responses_participant_id_idx ON responses (participant_id);

-- The answer split into rows (one per chosen option, rating, word, grid axis or form field) for simple SQL reports.
CREATE TABLE response_items (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  response_id      uuid    NOT NULL REFERENCES responses (id) ON DELETE CASCADE,
  slide_option_id  uuid REFERENCES slide_options (id) ON DELETE SET NULL,
  value_number     numeric,
  value_text       text,
  dimension        char(1),                                  -- grid_2x2 only: 'x' or 'y'
  CONSTRAINT response_items_dimension_check CHECK (dimension IS NULL OR dimension IN ('x', 'y'))
);
CREATE INDEX response_items_response_id_idx ON response_items (response_id);
CREATE INDEX response_items_slide_option_id_idx ON response_items (slide_option_id);

-- Q&A questions asked on a qna slide.
CREATE TABLE qna_questions (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id      uuid        NOT NULL REFERENCES sessions (id) ON DELETE CASCADE,
  slide_id        uuid        NOT NULL REFERENCES slides (id) ON DELETE CASCADE,
  participant_id  uuid        NOT NULL REFERENCES participants (id) ON DELETE RESTRICT,
  text            text        NOT NULL,
  status          qna_status  NOT NULL DEFAULT 'visible',    -- 'pending' when moderation is on
  upvote_count    integer     NOT NULL DEFAULT 0,            -- kept in sync with qna_upvotes
  created_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX qna_questions_session_slide_idx ON qna_questions (session_id, slide_id);

-- One upvote per participant per question.
CREATE TABLE qna_upvotes (
  question_id     uuid        NOT NULL REFERENCES qna_questions (id) ON DELETE CASCADE,
  participant_id  uuid        NOT NULL REFERENCES participants (id) ON DELETE CASCADE,
  created_at      timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (question_id, participant_id)
);

-- Who did what: resets, deletes, link regenerations, session open/close, join-code entries, wrong-link reports.
CREATE TABLE audit_log (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_type   actor_type  NOT NULL,
  actor_id     uuid,
  action       text        NOT NULL,                         -- e.g. session.start, slide.reset, participant.regenerate_token
  entity_type  text        NOT NULL,
  entity_id    uuid,
  details      jsonb       NOT NULL DEFAULT '{}',
  created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX audit_log_entity_idx ON audit_log (entity_type, entity_id);
CREATE INDEX audit_log_created_at_idx ON audit_log (created_at DESC);

-- ---------- updated_at triggers ----------
CREATE TRIGGER admin_users_updated_at          BEFORE UPDATE ON admin_users          FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER companies_updated_at            BEFORE UPDATE ON companies            FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trainers_updated_at             BEFORE UPDATE ON trainers             FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER programs_updated_at             BEFORE UPDATE ON programs             FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER participants_updated_at         BEFORE UPDATE ON participants         FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER program_participants_updated_at BEFORE UPDATE ON program_participants FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER decks_updated_at                BEFORE UPDATE ON decks                FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER slides_updated_at               BEFORE UPDATE ON slides               FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER sessions_updated_at             BEFORE UPDATE ON sessions             FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER responses_updated_at            BEFORE UPDATE ON responses            FOR EACH ROW EXECUTE FUNCTION set_updated_at();

COMMIT;
