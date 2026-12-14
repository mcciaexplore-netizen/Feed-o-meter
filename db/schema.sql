-- =====================================================================================
-- MCCIA Feed-O-Meter: MySQL 8 schema (MySQL 8.0.16+; tested on 8.4)
-- Explained table by table in docs/DATABASE-SCHEMA.md. The mock backend in src/mock uses the same
-- table and column names (src/mock/db.ts).
--
-- Conventions (see "MySQL notes" in docs/DATABASE-SCHEMA.md)
--   * InnoDB, utf8mb4 / utf8mb4_0900_ai_ci (Hindi and Marathi text work)
--   * ids: CHAR(36) UUID strings, ASCII binary collation, DEFAULT (UUID())
--   * tokens: utf8mb4_bin, so matching is exact (upper and lower case differ)
--   * times: DATETIME(3), ALWAYS UTC. Every connection must run SET time_zone = '+00:00'
--   * fixed lists (status, slide type ...): VARCHAR + CHECK constraint
--   * yes/no: BOOLEAN; JSON: MySQL JSON type
--   * updated_at maintained by ON UPDATE CURRENT_TIMESTAMP(3)
-- =====================================================================================

SET NAMES utf8mb4;
SET time_zone = '+00:00';

-- =====================================================================================
-- Reference data
-- =====================================================================================

-- MCCIA team members who use the admin screens.
CREATE TABLE admin_users (
  id             CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT (UUID()),
  name           VARCHAR(160) NOT NULL,
  email          VARCHAR(255) NOT NULL,                     -- Zoho email; unique, case-insensitive (collation)
  role           VARCHAR(16)  NOT NULL DEFAULT 'admin',
  is_active      BOOLEAN      NOT NULL DEFAULT TRUE,
  password_hash  VARCHAR(255) NULL,                         -- bcrypt/argon2; NULL once SSO is used
  last_login_at  DATETIME(3)  NULL,
  created_at     DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at     DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY admin_users_email_key (email),
  CONSTRAINT admin_users_role_check CHECK (role IN ('super_admin', 'admin', 'presenter'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Client companies whose employees attend programs.
CREATE TABLE companies (
  id             CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT (UUID()),
  name           VARCHAR(200) NOT NULL,                     -- unique, case-insensitive (collation)
  industry       VARCHAR(120) NULL,
  city           VARCHAR(120) NULL,
  contact_name   VARCHAR(160) NULL,
  contact_email  VARCHAR(255) NULL,
  contact_phone  VARCHAR(20)  NULL,
  logo_url       VARCHAR(1000) NULL,
  created_at     DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at     DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY companies_name_key (name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- External trainers hired for programs.
CREATE TABLE trainers (
  id             CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT (UUID()),
  name           VARCHAR(160) NOT NULL,
  email          VARCHAR(255) NULL,
  phone          VARCHAR(20)  NULL,
  organisation   VARCHAR(200) NULL,
  expertise      JSON         NOT NULL DEFAULT (JSON_ARRAY()),   -- ["Communication", "Leadership"]
  created_at     DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at     DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  CONSTRAINT trainers_expertise_check CHECK (JSON_TYPE(expertise) = 'ARRAY')
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- One CBP training. It comes from the MCCIA events system (event id = external_program_id); a company is optional.
CREATE TABLE programs (
  id                   CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT (UUID()),
  external_program_id  VARCHAR(100) NULL,                   -- program id in the registration portal
  title                VARCHAR(200) NOT NULL,
  company_id           CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,       -- optional: programs that come from the events system have none
  start_date           DATE         NOT NULL,
  end_date             DATE         NOT NULL,
  venue                VARCHAR(255) NULL,
  delivery_mode        VARCHAR(16)  NOT NULL DEFAULT 'in_person',
  status               VARCHAR(16)  NOT NULL DEFAULT 'scheduled',
  show_client_logo     BOOLEAN      NOT NULL DEFAULT FALSE,
  created_by           CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
  created_at           DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at           DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY programs_external_program_id_key (external_program_id),
  KEY programs_company_id_idx (company_id),
  KEY programs_start_date_idx (start_date),
  CONSTRAINT programs_company_id_fkey FOREIGN KEY (company_id) REFERENCES companies (id) ON DELETE RESTRICT,   -- a NULL company is allowed
  CONSTRAINT programs_created_by_fkey FOREIGN KEY (created_by) REFERENCES admin_users (id) ON DELETE SET NULL,
  CONSTRAINT programs_dates_check CHECK (end_date >= start_date),
  CONSTRAINT programs_delivery_mode_check CHECK (delivery_mode IN ('in_person', 'online')),
  CONSTRAINT programs_status_check CHECK (status IN ('draft', 'scheduled', 'ongoing', 'completed', 'cancelled'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Trainers of a program (a program can have several).
CREATE TABLE program_trainers (
  program_id  CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  trainer_id  CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  role        VARCHAR(16) NOT NULL DEFAULT 'lead',
  PRIMARY KEY (program_id, trainer_id),
  KEY program_trainers_trainer_id_idx (trainer_id),
  CONSTRAINT program_trainers_program_id_fkey FOREIGN KEY (program_id) REFERENCES programs (id) ON DELETE CASCADE,
  CONSTRAINT program_trainers_trainer_id_fkey FOREIGN KEY (trainer_id) REFERENCES trainers (id) ON DELETE RESTRICT,
  CONSTRAINT program_trainers_role_check CHECK (role IN ('lead', 'co_trainer'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- A person. Recognised across programs ONLY by external_participant_id (the portal's per-person id, to be confirmed).
-- A mobile number is never used to say two records are the same person: offices share numbers (see BACKEND-RULES.md).
CREATE TABLE participants (
  id                        CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT (UUID()),
  external_participant_id   VARCHAR(100) NULL,              -- the portal's id for this one person, if it has one (TO BE CONFIRMED with the portal team)
  full_name                 VARCHAR(160) NOT NULL,
  mobile                    CHAR(10) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,  -- cleaned: 10 digits, starts 6-9
  email                     VARCHAR(255) NULL,
  company_id                CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
  employee_code             VARCHAR(60)  NULL,
  department                VARCHAR(120) NULL,
  designation               VARCHAR(120) NULL,
  source                    VARCHAR(16)  NOT NULL DEFAULT 'registration',
  created_at                DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at                DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY participants_external_participant_id_key (external_participant_id),   -- NULLs never clash
  KEY participants_mobile_idx (mobile),                     -- NOT unique: a number can be shared (office phone)
  KEY participants_company_id_idx (company_id),
  CONSTRAINT participants_company_id_fkey FOREIGN KEY (company_id) REFERENCES companies (id) ON DELETE SET NULL,
  CONSTRAINT participants_mobile_check CHECK (REGEXP_LIKE(mobile, '^[6-9][0-9]{9}$')),
  CONSTRAINT participants_source_check CHECK (source IN ('registration', 'walk_in'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Enrolment of a person in a program, with their personalised link token.
CREATE TABLE program_participants (
  id                        CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT (UUID()),
  program_id                CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  participant_id            CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  external_registration_id  VARCHAR(100) NULL,              -- the portal's registration_id: a GROUP label, one registration can include several people. NOT unique, never used to find a person
  enrolment_source          VARCHAR(16)  NOT NULL DEFAULT 'registration',
  access_token              VARCHAR(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,  -- exact match, case-sensitive
  token_expires_at          DATETIME(3)  NULL,              -- default: program end_date + 30 days
  token_revoked_at          DATETIME(3)  NULL,              -- set when removed from the program
  link_sent_at              DATETIME(3)  NULL,
  first_opened_at           DATETIME(3)  NULL,
  wrong_person_reported_at  DATETIME(3)  NULL,
  join_code_used_at         DATETIME(3)  NULL,
  needs_review              BOOLEAN      NOT NULL DEFAULT FALSE,   -- walk-in for an admin to check
  review_reason             VARCHAR(32)  NULL,                    -- shared_mobile_unclear
  linked_into_id            CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,  -- walk-in linked into this registered enrolment
  linked_at                 DATETIME(3)  NULL,
  linked_by                 CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
  created_at                DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at                DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY program_participants_program_participant_key (program_id, participant_id),
  UNIQUE KEY program_participants_access_token_key (access_token),
  KEY program_participants_registration_idx (program_id, external_registration_id),         -- a group label: not unique
  KEY program_participants_participant_id_idx (participant_id),
  KEY program_participants_needs_review_idx (program_id, needs_review),
  KEY program_participants_linked_into_id_idx (linked_into_id),
  KEY program_participants_linked_by_idx (linked_by),
  CONSTRAINT program_participants_program_id_fkey FOREIGN KEY (program_id) REFERENCES programs (id) ON DELETE CASCADE,
  CONSTRAINT program_participants_participant_id_fkey FOREIGN KEY (participant_id) REFERENCES participants (id) ON DELETE RESTRICT,
  CONSTRAINT program_participants_linked_into_id_fkey FOREIGN KEY (linked_into_id) REFERENCES program_participants (id) ON DELETE SET NULL,
  CONSTRAINT program_participants_linked_by_fkey FOREIGN KEY (linked_by) REFERENCES admin_users (id) ON DELETE SET NULL,
  CONSTRAINT program_participants_source_check CHECK (enrolment_source IN ('registration', 'walk_in')),
  CONSTRAINT program_participants_review_reason_check CHECK (review_reason IS NULL OR review_reason IN ('shared_mobile_unclear'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Tokens replaced by "regenerate link", so an old link answers TOKEN_REVOKED instead of TOKEN_INVALID.
CREATE TABLE revoked_access_tokens (
  token_hash              CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,   -- sha256 hex of the old token
  program_participant_id  CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  revoked_at              DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (token_hash),
  KEY revoked_access_tokens_pp_idx (program_participant_id),
  CONSTRAINT revoked_access_tokens_pp_fkey FOREIGN KEY (program_participant_id) REFERENCES program_participants (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- =====================================================================================
-- Decks and slides
-- =====================================================================================

-- A set of slides. Templates have is_template = TRUE. A session always gets its own copy.
CREATE TABLE decks (
  id                 CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT (UUID()),
  title              VARCHAR(200) NOT NULL,
  description        TEXT         NULL,
  is_template        BOOLEAN      NOT NULL DEFAULT FALSE,
  template_category  VARCHAR(16)  NULL,
  default_pace_mode  VARCHAR(16)  NULL,
  source_deck_id     CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,   -- template it was copied from
  theme              JSON         NOT NULL DEFAULT (JSON_OBJECT('name', 'light', 'show_client_logo', TRUE)),
  created_by         CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
  created_at         DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at         DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  KEY decks_is_template_idx (is_template),
  CONSTRAINT decks_source_deck_id_fkey FOREIGN KEY (source_deck_id) REFERENCES decks (id) ON DELETE SET NULL,
  CONSTRAINT decks_created_by_fkey FOREIGN KEY (created_by) REFERENCES admin_users (id) ON DELETE SET NULL,
  CONSTRAINT decks_template_category_check CHECK (template_category IS NULL OR template_category IN ('feedback', 'quiz', 'other')),
  CONSTRAINT decks_default_pace_mode_check CHECK (default_pace_mode IS NULL OR default_pace_mode IN ('presenter', 'audience'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- One slide. settings JSON shape depends on type (docs/DATABASE-SCHEMA.md "Slide JSON").
CREATE TABLE slides (
  id              CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT (UUID()),
  deck_id         CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  position        INT          NOT NULL,                    -- 0-based order in the deck
  type            VARCHAR(32)  NOT NULL,
  title           VARCHAR(500) NOT NULL DEFAULT '',
  description     TEXT         NULL,
  image_url       VARCHAR(1000) NULL,
  layout          VARCHAR(20)  NOT NULL DEFAULT 'default',
  settings        JSON         NOT NULL DEFAULT (JSON_OBJECT()),
  speaker_notes   TEXT         NULL,
  time_limit_sec  INT          NULL,                        -- quiz slides only
  created_at      DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at      DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY slides_deck_position_key (deck_id, position),  -- not deferrable in MySQL: reorder in two steps
  CONSTRAINT slides_deck_id_fkey FOREIGN KEY (deck_id) REFERENCES decks (id) ON DELETE CASCADE,
  CONSTRAINT slides_time_limit_check CHECK (time_limit_sec IS NULL OR time_limit_sec BETWEEN 5 AND 120),
  CONSTRAINT slides_layout_check CHECK (layout IN ('default', 'image_left', 'image_right', 'image_background')),
  CONSTRAINT slides_settings_check CHECK (JSON_TYPE(settings) = 'OBJECT'),
  CONSTRAINT slides_type_check CHECK (type IN (
    'multiple_choice', 'word_cloud', 'open_ended', 'scales', 'ranking', 'qna', 'hundred_points',
    'grid_2x2', 'guess_number', 'quick_form',
    'quiz_select', 'quiz_type_answer', 'leaderboard',
    'heading', 'paragraph', 'bullets', 'image', 'video', 'big_number', 'quote', 'join_instructions'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Choices, scale statements, form fields and accepted quiz answers of a slide.
CREATE TABLE slide_options (
  id          CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT (UUID()),
  slide_id    CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  position    INT          NOT NULL,
  label       VARCHAR(500) NOT NULL DEFAULT '',
  image_url   VARCHAR(1000) NULL,
  is_correct  BOOLEAN      NOT NULL DEFAULT FALSE,          -- quiz_select only
  kind        VARCHAR(20)  NOT NULL DEFAULT 'option',
  meta        JSON         NOT NULL DEFAULT (JSON_OBJECT()), -- form_field: {field_type, required, choices, placeholder}; quiz: {color, shape}
  PRIMARY KEY (id),
  UNIQUE KEY slide_options_slide_position_key (slide_id, position),
  CONSTRAINT slide_options_slide_id_fkey FOREIGN KEY (slide_id) REFERENCES slides (id) ON DELETE CASCADE,
  CONSTRAINT slide_options_kind_check CHECK (kind IN ('option', 'statement', 'form_field', 'accepted_answer'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Uploaded images.
CREATE TABLE media_assets (
  id           CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT (UUID()),
  url          VARCHAR(1000) NOT NULL,
  file_name    VARCHAR(255)  NOT NULL,
  mime_type    VARCHAR(100)  NOT NULL,
  size_bytes   INT           NOT NULL,
  uploaded_by  CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
  created_at   DATETIME(3)   NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  CONSTRAINT media_assets_uploaded_by_fkey FOREIGN KEY (uploaded_by) REFERENCES admin_users (id) ON DELETE SET NULL,
  CONSTRAINT media_assets_size_check CHECK (size_bytes > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- =====================================================================================
-- Sessions and responses
-- =====================================================================================

-- One run of a deck inside a program (e.g. "Day 1 Feedback", "Final Quiz").
CREATE TABLE sessions (
  id                  CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT (UUID()),
  program_id          CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  deck_id             CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,   -- the session's own copy
  source_template_id  CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
  title               VARCHAR(200) NOT NULL,
  join_code           CHAR(6) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  -- Holds join_code only while the session is not closed (NULL otherwise). The unique index on it
  -- makes join codes unique among open sessions; MySQL allows many NULLs in a unique index.
  open_join_code      CHAR(6) CHARACTER SET ascii COLLATE ascii_bin
                        GENERATED ALWAYS AS (IF(status <> 'closed', join_code, NULL)) STORED,
  pace_mode           VARCHAR(16)  NOT NULL,
  status              VARCHAR(16)  NOT NULL DEFAULT 'draft',
  current_slide_id    CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
  results_hidden      BOOLEAN      NOT NULL DEFAULT FALSE,
  allow_walkins       BOOLEAN      NOT NULL DEFAULT FALSE,
  show_join_strip     BOOLEAN      NOT NULL DEFAULT TRUE,
  opens_at            DATETIME(3)  NULL,                    -- audience pace: answers accepted from
  closes_at           DATETIME(3)  NULL,                    -- audience pace: answers accepted until
  started_at          DATETIME(3)  NULL,
  ended_at            DATETIME(3)  NULL,
  version             BIGINT       NOT NULL DEFAULT 1,      -- bumped on every change; realtime "version"
  created_by          CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
  created_at          DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at          DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY sessions_deck_id_key (deck_id),
  UNIQUE KEY sessions_open_join_code_key (open_join_code),
  KEY sessions_program_id_idx (program_id),
  KEY sessions_status_idx (status),
  CONSTRAINT sessions_program_id_fkey FOREIGN KEY (program_id) REFERENCES programs (id) ON DELETE CASCADE,
  CONSTRAINT sessions_deck_id_fkey FOREIGN KEY (deck_id) REFERENCES decks (id) ON DELETE RESTRICT,
  CONSTRAINT sessions_source_template_id_fkey FOREIGN KEY (source_template_id) REFERENCES decks (id) ON DELETE SET NULL,
  CONSTRAINT sessions_current_slide_id_fkey FOREIGN KEY (current_slide_id) REFERENCES slides (id) ON DELETE SET NULL,
  CONSTRAINT sessions_created_by_fkey FOREIGN KEY (created_by) REFERENCES admin_users (id) ON DELETE SET NULL,
  CONSTRAINT sessions_join_code_check CHECK (REGEXP_LIKE(join_code, '^[0-9]{6}$')),
  CONSTRAINT sessions_pace_mode_check CHECK (pace_mode IN ('presenter', 'audience')),
  CONSTRAINT sessions_status_check CHECK (status IN ('draft', 'live', 'closed')),
  CONSTRAINT sessions_window_check CHECK (closes_at IS NULL OR opens_at IS NULL OR closes_at > opens_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Tokens issued by POST /join (join code + mobile). Separate from access_token so reports can flag them.
CREATE TABLE join_tokens (
  id                      CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT (UUID()),
  token                   VARCHAR(64) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,  -- exact match, case-sensitive
  program_participant_id  CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  session_id              CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  name_entered            VARCHAR(160) NOT NULL,             -- what the person typed
  mobile_entered          VARCHAR(30)  NOT NULL,             -- raw input, before cleaning
  match_method            VARCHAR(20)  NOT NULL,             -- mobile | mobile_and_name | walk_in | needs_review
  ip                      VARCHAR(45)  NULL,                 -- IPv4 or IPv6 text
  user_agent              VARCHAR(500) NULL,
  expires_at              DATETIME(3)  NOT NULL,
  revoked_at              DATETIME(3)  NULL,
  created_at              DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY join_tokens_token_key (token),
  KEY join_tokens_program_participant_id_idx (program_participant_id),
  KEY join_tokens_session_id_idx (session_id),
  CONSTRAINT join_tokens_pp_fkey FOREIGN KEY (program_participant_id) REFERENCES program_participants (id) ON DELETE CASCADE,
  CONSTRAINT join_tokens_session_id_fkey FOREIGN KEY (session_id) REFERENCES sessions (id) ON DELETE CASCADE,
  CONSTRAINT join_tokens_match_method_check CHECK (match_method IN ('mobile', 'mobile_and_name', 'walk_in', 'needs_review'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Live state of each slide within a session (reveal, lock, quiz timer).
CREATE TABLE session_slide_state (
  session_id       CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  slide_id         CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  results_visible  BOOLEAN     NOT NULL DEFAULT FALSE,
  voting_locked    BOOLEAN     NOT NULL DEFAULT FALSE,
  quiz_started_at  DATETIME(3) NULL,
  quiz_ends_at     DATETIME(3) NULL,
  PRIMARY KEY (session_id, slide_id),
  KEY session_slide_state_slide_id_idx (slide_id),
  CONSTRAINT session_slide_state_session_id_fkey FOREIGN KEY (session_id) REFERENCES sessions (id) ON DELETE CASCADE,
  CONSTRAINT session_slide_state_slide_id_fkey FOREIGN KEY (slide_id) REFERENCES slides (id) ON DELETE CASCADE,
  CONSTRAINT session_slide_state_quiz_check CHECK (quiz_ends_at IS NULL OR quiz_ends_at > quiz_started_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- A participant's presence in a session (joined, last seen, resume point, completed).
CREATE TABLE session_participations (
  id                 CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT (UUID()),
  session_id         CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  participant_id     CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  joined_at          DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  last_seen_at       DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  last_slide_id      CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,   -- audience pace resume point
  completed_at       DATETIME(3) NULL,                                       -- "Submit feedback" pressed
  join_source        VARCHAR(16) NOT NULL,                                   -- how they first got in
  join_code_used_at  DATETIME(3) NULL,
  user_agent         VARCHAR(500) NULL,
  PRIMARY KEY (id),
  UNIQUE KEY session_participations_session_participant_key (session_id, participant_id),
  KEY session_participations_participant_id_idx (participant_id),
  CONSTRAINT session_participations_session_id_fkey FOREIGN KEY (session_id) REFERENCES sessions (id) ON DELETE CASCADE,
  CONSTRAINT session_participations_participant_id_fkey FOREIGN KEY (participant_id) REFERENCES participants (id) ON DELETE RESTRICT,
  CONSTRAINT session_participations_last_slide_id_fkey FOREIGN KEY (last_slide_id) REFERENCES slides (id) ON DELETE SET NULL,
  CONSTRAINT session_participations_join_source_check CHECK (join_source IN ('whatsapp_link', 'join_code'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- One answer per participant per slide per session. answer JSON shape depends on slide type.
CREATE TABLE responses (
  id                    CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT (UUID()),
  session_id            CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  slide_id              CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  participant_id        CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  answer                JSON        NOT NULL,
  is_correct            BOOLEAN     NULL,                    -- quiz only, set by the backend
  points_awarded        INT         NULL,                    -- quiz only, set by the backend
  response_time_ms      INT         NULL,                    -- quiz only: received_at - quiz_started_at
  moderation_status     VARCHAR(16) NULL,                    -- open ended with moderation on
  client_submission_id  VARCHAR(64) NULL,                    -- idempotency key from the phone
  submitted_at          DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at            DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY responses_one_per_slide_key (session_id, slide_id, participant_id),
  KEY responses_session_slide_idx (session_id, slide_id),
  KEY responses_participant_id_idx (participant_id),
  KEY responses_slide_id_idx (slide_id),
  CONSTRAINT responses_session_id_fkey FOREIGN KEY (session_id) REFERENCES sessions (id) ON DELETE CASCADE,
  CONSTRAINT responses_slide_id_fkey FOREIGN KEY (slide_id) REFERENCES slides (id) ON DELETE CASCADE,
  CONSTRAINT responses_participant_id_fkey FOREIGN KEY (participant_id) REFERENCES participants (id) ON DELETE RESTRICT,
  CONSTRAINT responses_points_check CHECK (points_awarded IS NULL OR points_awarded BETWEEN 0 AND 1000),
  CONSTRAINT responses_moderation_check CHECK (moderation_status IS NULL OR moderation_status IN ('pending', 'approved', 'rejected'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- The answer split into rows (one per chosen option, rating, word, grid axis or form field) for simple SQL reports.
CREATE TABLE response_items (
  id               CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT (UUID()),
  response_id      CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  slide_option_id  CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
  value_number     DECIMAL(15,4) NULL,
  value_text       TEXT          NULL,
  dimension        CHAR(1)       NULL,                       -- grid_2x2 only: 'x' or 'y'
  PRIMARY KEY (id),
  KEY response_items_response_id_idx (response_id),
  KEY response_items_slide_option_id_idx (slide_option_id),
  CONSTRAINT response_items_response_id_fkey FOREIGN KEY (response_id) REFERENCES responses (id) ON DELETE CASCADE,
  CONSTRAINT response_items_slide_option_id_fkey FOREIGN KEY (slide_option_id) REFERENCES slide_options (id) ON DELETE SET NULL,
  CONSTRAINT response_items_dimension_check CHECK (dimension IS NULL OR dimension IN ('x', 'y'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Q&A questions asked on a qna slide.
CREATE TABLE qna_questions (
  id              CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT (UUID()),
  session_id      CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  slide_id        CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  participant_id  CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  text            VARCHAR(500) NOT NULL,
  status          VARCHAR(16)  NOT NULL DEFAULT 'visible',  -- 'pending' when moderation is on
  upvote_count    INT          NOT NULL DEFAULT 0,          -- kept in sync with qna_upvotes
  created_at      DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  KEY qna_questions_session_slide_idx (session_id, slide_id),
  KEY qna_questions_slide_id_idx (slide_id),
  KEY qna_questions_participant_id_idx (participant_id),
  CONSTRAINT qna_questions_session_id_fkey FOREIGN KEY (session_id) REFERENCES sessions (id) ON DELETE CASCADE,
  CONSTRAINT qna_questions_slide_id_fkey FOREIGN KEY (slide_id) REFERENCES slides (id) ON DELETE CASCADE,
  CONSTRAINT qna_questions_participant_id_fkey FOREIGN KEY (participant_id) REFERENCES participants (id) ON DELETE RESTRICT,
  CONSTRAINT qna_questions_status_check CHECK (status IN ('pending', 'visible', 'answered', 'hidden'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- One upvote per participant per question.
CREATE TABLE qna_upvotes (
  question_id     CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  participant_id  CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  created_at      DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (question_id, participant_id),
  KEY qna_upvotes_participant_id_idx (participant_id),
  CONSTRAINT qna_upvotes_question_id_fkey FOREIGN KEY (question_id) REFERENCES qna_questions (id) ON DELETE CASCADE,
  CONSTRAINT qna_upvotes_participant_id_fkey FOREIGN KEY (participant_id) REFERENCES participants (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- The trainer's read-only link: opens the trainer's own combined report (never participant names). It is not a login.
-- One live token per trainer: making a new link sets revoked_at on the old one. Only the sha256 of the token is stored.
CREATE TABLE trainer_view_tokens (
  id                 CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT (UUID()),
  trainer_id         CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  access_token_hash  CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,   -- sha256 hex of the token; the link is shown once
  expires_at         DATETIME(3)  NOT NULL,                                     -- 90 days after it was made
  revoked_at         DATETIME(3)  NULL,
  created_at         DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY trainer_view_tokens_hash_key (access_token_hash),
  KEY trainer_view_tokens_trainer_id_idx (trainer_id),
  CONSTRAINT trainer_view_tokens_trainer_id_fkey FOREIGN KEY (trainer_id) REFERENCES trainers (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- The numbered feedback form published for one MCCIA event (the emailed links of the Development Team integration).
-- The Development Team stores the answers with each question_id; this table says what each question_id means.
-- `screens` is the EventFeedbackScreen list of API-CONTRACT.md (the slide as phones see it + its question_id(s)).
CREATE TABLE event_feedback_forms (
  id                   CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT (UUID()),
  event_id             BIGINT UNSIGNED NOT NULL,                  -- MCCIA event id = programs.external_program_id (digits only)
  program_id           CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  title                VARCHAR(200) NOT NULL,
  source_deck_id       CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,   -- the template it was made from
  screens              JSON         NOT NULL,
  question_count       INT          NOT NULL,
  highest_question_id  INT          NOT NULL DEFAULT 0,           -- the highest number ever given: a removed question's number is never reused
  published_at         DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at           DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY event_feedback_forms_event_id_key (event_id),        -- the link carries only the event id: one form per event
  UNIQUE KEY event_feedback_forms_program_id_key (program_id),
  KEY event_feedback_forms_source_deck_id_idx (source_deck_id),
  CONSTRAINT event_feedback_forms_program_id_fkey FOREIGN KEY (program_id) REFERENCES programs (id) ON DELETE CASCADE,
  CONSTRAINT event_feedback_forms_source_deck_id_fkey FOREIGN KEY (source_deck_id) REFERENCES decks (id) ON DELETE SET NULL,
  CONSTRAINT event_feedback_forms_screens_check CHECK (JSON_TYPE(screens) = 'ARRAY')
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- The live counter of an event's emailed feedback, for the main screen at the event (docs/EVENTS-SYNC.md).
-- One row per MCCIA event id. Only numbers are kept here: no names, no answers, no tokens. The answers stay with the
-- Development Team. `per_question` maps a question_id to how many feedbacks answered it, e.g. {"1": 12, "2": 12, "5": 9}.
CREATE TABLE event_feedback_stats (
  event_id             BIGINT UNSIGNED NOT NULL,                  -- MCCIA event id = programs.external_program_id (digits only)
  total                INT          NOT NULL DEFAULT 0,
  per_question         JSON         NOT NULL,
  last_submission_at   DATETIME(3)  NULL,
  updated_at           DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (event_id),
  CONSTRAINT event_feedback_stats_total_check CHECK (total >= 0),
  CONSTRAINT event_feedback_stats_per_question_check CHECK (JSON_TYPE(per_question) = 'OBJECT')
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Who did what: resets, deletes, link regenerations, session open/close, join-code entries, wrong-link reports.
CREATE TABLE audit_log (
  id           CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT (UUID()),
  actor_type   VARCHAR(16)  NOT NULL,
  actor_id     CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
  action       VARCHAR(64)  NOT NULL,                        -- e.g. session.start, slide.reset, participant.regenerate_token
  entity_type  VARCHAR(64)  NOT NULL,
  entity_id    CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
  details      JSON         NOT NULL DEFAULT (JSON_OBJECT()),
  created_at   DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  KEY audit_log_entity_idx (entity_type, entity_id),
  KEY audit_log_created_at_idx (created_at),
  CONSTRAINT audit_log_actor_type_check CHECK (actor_type IN ('admin', 'participant', 'portal', 'system'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
