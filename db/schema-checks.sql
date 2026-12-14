-- Behaviour checks for db/schema.sql (MySQL 8). Run on an EMPTY database after loading the schema:
--   mysql -u root -e "CREATE DATABASE pulse_test CHARACTER SET utf8mb4"
--   mysql -u root pulse_test < db/schema.sql
--   mysql -u root --force --unbuffered pulse_test < db/schema-checks.sql
-- Each "expect ERROR" line must be followed by the named constraint error; "expect OK" must not error.
SET NAMES utf8mb4;
SET time_zone = '+00:00';

-- ---------- seed minimal data ----------
INSERT INTO admin_users (id, name, email, role) VALUES ('00000000-0000-4000-a000-000000000001', 'Admin', 'Admin@MCCIA.test', 'super_admin');
INSERT INTO companies (id, name) VALUES ('00000000-0000-4000-a000-000000000002', 'ABC Pvt Ltd');
INSERT INTO trainers (id, name, expertise) VALUES ('00000000-0000-4000-a000-000000000003', 'Kavita Rane', JSON_ARRAY('Communication'));
INSERT INTO programs (id, title, company_id, start_date, end_date, created_by) VALUES ('00000000-0000-4000-a000-000000000004', 'Effective Communication', '00000000-0000-4000-a000-000000000002', '2026-12-12', '2026-12-13', '00000000-0000-4000-a000-000000000001');
INSERT INTO program_trainers VALUES ('00000000-0000-4000-a000-000000000004', '00000000-0000-4000-a000-000000000003', 'lead');
INSERT INTO participants (id, full_name, mobile, company_id) VALUES
  ('00000000-0000-4000-a000-000000000005', 'Rahul Sharma', '9876543210', '00000000-0000-4000-a000-000000000002'),
  ('00000000-0000-4000-a000-000000000006', 'प्रिया कुलकर्णी', '9876543211', '00000000-0000-4000-a000-000000000002');
INSERT INTO program_participants (program_id, participant_id, external_registration_id, access_token) VALUES
  ('00000000-0000-4000-a000-000000000004', '00000000-0000-4000-a000-000000000005', 'REG-1', 'AbCdEf_token-1'),
  ('00000000-0000-4000-a000-000000000004', '00000000-0000-4000-a000-000000000006', 'REG-2', 'tokB');
INSERT INTO decks (id, title) VALUES ('00000000-0000-4000-a000-000000000007', 'Quiz copy'), ('00000000-0000-4000-a000-000000000008', 'Second copy');
INSERT INTO slides (id, deck_id, position, type, title, time_limit_sec) VALUES
  ('00000000-0000-4000-a000-000000000009', '00000000-0000-4000-a000-000000000007', 0, 'quiz_select', 'Q1', 20),
  ('00000000-0000-4000-a000-000000000010', '00000000-0000-4000-a000-000000000007', 1, 'scales', 'सत्राचे मूल्यांकन करा', NULL);
INSERT INTO slide_options (id, slide_id, position, label, is_correct) VALUES
  ('00000000-0000-4000-a000-000000000011', '00000000-0000-4000-a000-000000000009', 0, 'A', TRUE),
  ('00000000-0000-4000-a000-000000000012', '00000000-0000-4000-a000-000000000009', 1, 'B', FALSE);
INSERT INTO slide_options (id, slide_id, position, label, kind) VALUES ('00000000-0000-4000-a000-000000000013', '00000000-0000-4000-a000-000000000010', 0, 'Clarity', 'statement');
INSERT INTO sessions (id, program_id, deck_id, title, join_code, pace_mode, status) VALUES ('00000000-0000-4000-a000-000000000014', '00000000-0000-4000-a000-000000000004', '00000000-0000-4000-a000-000000000007', 'Final Quiz', '123456', 'presenter', 'live');
INSERT INTO responses (id, session_id, slide_id, participant_id, answer, is_correct, points_awarded, response_time_ms) VALUES ('00000000-0000-4000-a000-000000000015', '00000000-0000-4000-a000-000000000014', '00000000-0000-4000-a000-000000000009', '00000000-0000-4000-a000-000000000005', JSON_OBJECT('option_ids', JSON_ARRAY('00000000-0000-4000-a000-000000000011')), TRUE, 875, 5000);
INSERT INTO response_items (response_id, slide_option_id) VALUES ('00000000-0000-4000-a000-000000000015', '00000000-0000-4000-a000-000000000011');
INSERT INTO responses (id, session_id, slide_id, participant_id, answer) VALUES
  ('00000000-0000-4000-a000-000000000016', '00000000-0000-4000-a000-000000000014', '00000000-0000-4000-a000-000000000010', '00000000-0000-4000-a000-000000000005', '{"ratings": {"00000000-0000-4000-a000-000000000013": 4}}'),
  ('00000000-0000-4000-a000-000000000017', '00000000-0000-4000-a000-000000000014', '00000000-0000-4000-a000-000000000010', '00000000-0000-4000-a000-000000000006', '{"ratings": {"00000000-0000-4000-a000-000000000013": 5}}');
INSERT INTO response_items (response_id, slide_option_id, value_number) VALUES
  ('00000000-0000-4000-a000-000000000016', '00000000-0000-4000-a000-000000000013', 4),
  ('00000000-0000-4000-a000-000000000017', '00000000-0000-4000-a000-000000000013', 5);
SELECT 'seed rows inserted' AS `check`;

SELECT '--- expect ERROR: duplicate admin email (case-insensitive collation)' AS `check`;
INSERT INTO admin_users (name, email) VALUES ('X', 'admin@mccia.test');
SELECT '--- expect ERROR: role not in the list (CHECK)' AS `check`;
INSERT INTO admin_users (name, email, role) VALUES ('X', 'x@mccia.test', 'owner');
SELECT '--- expect ERROR: mobile not clean' AS `check`;
INSERT INTO participants (full_name, mobile) VALUES ('X', '+919876543');
SELECT '--- expect OK: two people may share a mobile number (office phone)' AS `check`;
INSERT INTO participants (full_name, mobile) VALUES ('Office Colleague', '9876543210');
SELECT COUNT(*) AS people_on_9876543210 FROM participants WHERE mobile = '9876543210';
SELECT '--- expect ERROR: end before start' AS `check`;
INSERT INTO programs (title, company_id, start_date, end_date) VALUES ('X', '00000000-0000-4000-a000-000000000002', '2026-12-13', '2026-12-12');
SELECT '--- expect ERROR: second response on same slide' AS `check`;
INSERT INTO responses (session_id, slide_id, participant_id, answer) VALUES ('00000000-0000-4000-a000-000000000014', '00000000-0000-4000-a000-000000000009', '00000000-0000-4000-a000-000000000005', '{}');
SELECT '--- expect ERROR: unknown slide type (CHECK)' AS `check`;
INSERT INTO slides (deck_id, position, type) VALUES ('00000000-0000-4000-a000-000000000008', 0, 'poll');
SELECT '--- expect ERROR: settings must be a JSON object' AS `check`;
INSERT INTO slides (deck_id, position, type, settings) VALUES ('00000000-0000-4000-a000-000000000008', 0, 'heading', JSON_ARRAY(1));
SELECT '--- expect ERROR: time limit out of range' AS `check`;
INSERT INTO slides (deck_id, position, type, time_limit_sec) VALUES ('00000000-0000-4000-a000-000000000008', 0, 'quiz_select', 200);
SELECT '--- expect ERROR: join code reused while the first session is live (generated column + unique index)' AS `check`;
INSERT INTO sessions (program_id, deck_id, title, join_code, pace_mode) VALUES ('00000000-0000-4000-a000-000000000004', '00000000-0000-4000-a000-000000000008', 'Other', '123456', 'audience');
SELECT '--- expect OK: join code reusable after the first session closes' AS `check`;
UPDATE sessions SET status = 'closed' WHERE id = '00000000-0000-4000-a000-000000000014';
INSERT INTO sessions (program_id, deck_id, title, join_code, pace_mode) VALUES ('00000000-0000-4000-a000-000000000004', '00000000-0000-4000-a000-000000000008', 'Other', '123456', 'audience');
SELECT title, status, join_code, open_join_code FROM sessions ORDER BY title;
SELECT '--- expect ERROR: reopening the closed session while its code is taken' AS `check`;
UPDATE sessions SET status = 'live' WHERE id = '00000000-0000-4000-a000-000000000014';
SELECT '--- expect OK: several people share one registration_id (it is a group label, not unique)' AS `check`;
INSERT INTO participants (id, full_name, mobile) VALUES ('00000000-0000-4000-a000-000000000020', 'Amit Patil', '9876543299');
INSERT INTO program_participants (program_id, participant_id, external_registration_id, access_token) VALUES ('00000000-0000-4000-a000-000000000004', '00000000-0000-4000-a000-000000000020', 'REG-1', 'tokC');
SELECT '--- expect OK: two enrolments without registration id (NULLs do not clash)' AS `check`;
INSERT INTO participants (id, full_name, mobile) VALUES ('00000000-0000-4000-a000-000000000022', 'Neha Gupta', '9876543294'), ('00000000-0000-4000-a000-000000000023', 'Omkar Jadhav', '9876543293');
INSERT INTO program_participants (program_id, participant_id, access_token) VALUES ('00000000-0000-4000-a000-000000000004', '00000000-0000-4000-a000-000000000022', 'tokD'), ('00000000-0000-4000-a000-000000000004', '00000000-0000-4000-a000-000000000023', 'tokE');

SELECT '--- expect OK: flag a walk-in for review, then link it into a registered enrolment' AS `check`;
INSERT INTO participants (id, full_name, mobile, source) VALUES ('00000000-0000-4000-a000-000000000030', 'Sonali S', '9876543210', 'walk_in');
INSERT INTO program_participants (id, program_id, participant_id, enrolment_source, access_token, needs_review, review_reason) VALUES ('00000000-0000-4000-a000-000000000031', '00000000-0000-4000-a000-000000000004', '00000000-0000-4000-a000-000000000030', 'walk_in', 'tokW', TRUE, 'shared_mobile_unclear');
UPDATE program_participants SET needs_review = FALSE, review_reason = NULL, linked_into_id = (SELECT id FROM (SELECT id FROM program_participants WHERE access_token = 'AbCdEf_token-1') t), linked_at = UTC_TIMESTAMP(3), linked_by = '00000000-0000-4000-a000-000000000001', token_revoked_at = UTC_TIMESTAMP(3) WHERE id = '00000000-0000-4000-a000-000000000031';
SELECT enrolment_source, needs_review, linked_into_id IS NOT NULL AS linked FROM program_participants WHERE id = '00000000-0000-4000-a000-000000000031';
SELECT '--- expect ERROR: unknown review reason' AS `check`;
UPDATE program_participants SET review_reason = 'other' WHERE id = '00000000-0000-4000-a000-000000000031';
SELECT '--- expect ERROR: unknown join-token match method' AS `check`;
INSERT INTO join_tokens (token, program_participant_id, session_id, name_entered, mobile_entered, match_method, expires_at) VALUES ('jt1', '00000000-0000-4000-a000-000000000031', '00000000-0000-4000-a000-000000000014', 'Sonali', '9876543210', 'guess', UTC_TIMESTAMP(3));

SELECT '--- tokens match exactly: only the exact-case token finds Rahul' AS `check`;
SELECT access_token, (SELECT COUNT(*) FROM program_participants WHERE access_token = 'abcdef_TOKEN-1') AS wrong_case_matches,
       (SELECT COUNT(*) FROM program_participants WHERE access_token = 'AbCdEf_token-1') AS exact_matches
FROM program_participants WHERE participant_id = '00000000-0000-4000-a000-000000000005';
SELECT '--- expect OK: tokens differing only by case are different tokens' AS `check`;
INSERT INTO participants (id, full_name, mobile) VALUES ('00000000-0000-4000-a000-000000000021', 'Sneha Joshi', '9876543298');
INSERT INTO program_participants (program_id, participant_id, access_token) VALUES ('00000000-0000-4000-a000-000000000004', '00000000-0000-4000-a000-000000000021', 'abcdef_TOKEN-1');

SELECT '--- Hindi and Marathi text round-trips' AS `check`;
SELECT full_name, CHAR_LENGTH(full_name) AS chars FROM participants WHERE id = '00000000-0000-4000-a000-000000000006';
SELECT title FROM slides WHERE id = '00000000-0000-4000-a000-000000000010';

SELECT '--- expect OK: reorder slides in two steps (unique position, no deferred constraints in MySQL)' AS `check`;
START TRANSACTION;
UPDATE slides SET position = position + 1000 WHERE deck_id = '00000000-0000-4000-a000-000000000007';
UPDATE slides SET position = 1 WHERE id = '00000000-0000-4000-a000-000000000009';
UPDATE slides SET position = 0 WHERE id = '00000000-0000-4000-a000-000000000010';
COMMIT;
SELECT title, position FROM slides WHERE deck_id = '00000000-0000-4000-a000-000000000007' ORDER BY position;

SELECT '--- defaults: UUID id, JSON defaults, UTC timestamps' AS `check`;
INSERT INTO decks (title) VALUES ('Defaults deck');
SELECT CHAR_LENGTH(id) AS id_len, theme, created_at, TIMESTAMPDIFF(SECOND, created_at, UTC_TIMESTAMP(3)) BETWEEN 0 AND 5 AS created_at_is_utc FROM decks WHERE title = 'Defaults deck';

SELECT '--- updated_at moves on update (ON UPDATE CURRENT_TIMESTAMP)' AS `check`;
DO SLEEP(0.02);
UPDATE companies SET city = 'Pune' WHERE id = '00000000-0000-4000-a000-000000000002';
SELECT updated_at > created_at AS updated_at_moved FROM companies WHERE id = '00000000-0000-4000-a000-000000000002';

SELECT '--- sample report: average rating per statement, and who answered' AS `check`;
SELECT so.label, ROUND(AVG(ri.value_number), 2) AS average, COUNT(*) AS answers
FROM response_items ri
JOIN responses r ON r.id = ri.response_id
JOIN slide_options so ON so.id = ri.slide_option_id
WHERE r.session_id = '00000000-0000-4000-a000-000000000014' AND so.kind = 'statement'
GROUP BY so.slide_id, so.position, so.label;
SELECT p.full_name, p.mobile, c.name AS company, r.points_awarded
FROM responses r JOIN participants p ON p.id = r.participant_id LEFT JOIN companies c ON c.id = p.company_id
WHERE r.slide_id = '00000000-0000-4000-a000-000000000009';

SELECT '--- expect OK: the portal gives each person an id' AS `check`;
INSERT INTO participants (id, external_participant_id, full_name, mobile) VALUES ('00000000-0000-4000-a000-000000000040', 'P-9001', 'Kiran Joshi', '9876543297');
SELECT '--- expect ERROR: the same portal person id on two people' AS `check`;
INSERT INTO participants (id, external_participant_id, full_name, mobile) VALUES ('00000000-0000-4000-a000-000000000041', 'P-9001', 'Someone Else', '9876543296');
SELECT '--- expect OK: many people with no portal id (NULLs do not clash)' AS `check`;
INSERT INTO participants (full_name, mobile) VALUES ('No Id One', '9876543295'), ('No Id Two', '9876543295');

SELECT '--- expect OK: publish the numbered feedback form of an event' AS `check`;
INSERT INTO event_feedback_forms (event_id, program_id, title, screens, question_count, highest_question_id)
VALUES (2868, '00000000-0000-4000-a000-000000000004', 'Standard CBP Trainer Feedback', JSON_ARRAY(JSON_OBJECT('screen_id', 's1', 'question_id', 1)), 1, 1);
SELECT '--- expect ERROR: a second form for the same event id' AS `check`;
INSERT INTO event_feedback_forms (event_id, program_id, title, screens, question_count)
VALUES (2868, '00000000-0000-4000-a000-000000000004', 'Duplicate', JSON_ARRAY(), 0);
SELECT '--- expect ERROR: screens must be a JSON array' AS `check`;
INSERT INTO event_feedback_forms (event_id, program_id, title, screens, question_count)
VALUES (2999, '00000000-0000-4000-a000-000000000004', 'Not an array', JSON_OBJECT('a', 1), 0);

SELECT '--- expect OK: a program that came from the events system, with no company' AS `check`;
INSERT INTO programs (external_program_id, title, start_date, end_date) VALUES ('3172', 'Event without a company', '2026-12-13', '2026-12-14');
SELECT company_id IS NULL AS no_company, show_client_logo FROM programs WHERE external_program_id = '3172';

SELECT '--- expect OK: the live counter of an event' AS `check`;
INSERT INTO event_feedback_stats (event_id, total, per_question) VALUES (3172, 2, JSON_OBJECT('1', 2, '2', 2));
SELECT '--- expect ERROR: a counter that is not a JSON object' AS `check`;
INSERT INTO event_feedback_stats (event_id, per_question) VALUES (3173, JSON_ARRAY(1));
SELECT '--- expect ERROR: the counter of one event twice' AS `check`;
INSERT INTO event_feedback_stats (event_id, per_question) VALUES (3172, JSON_OBJECT());

SELECT '--- expect OK: a trainer read-only link, then a new one revokes the old' AS `check`;
INSERT INTO trainer_view_tokens (trainer_id, access_token_hash, expires_at) VALUES ('00000000-0000-4000-a000-000000000003', SHA2('first-token', 256), DATE_ADD(UTC_TIMESTAMP(3), INTERVAL 90 DAY));
UPDATE trainer_view_tokens SET revoked_at = UTC_TIMESTAMP(3) WHERE trainer_id = '00000000-0000-4000-a000-000000000003' AND revoked_at IS NULL;
INSERT INTO trainer_view_tokens (trainer_id, access_token_hash, expires_at) VALUES ('00000000-0000-4000-a000-000000000003', SHA2('second-token', 256), DATE_ADD(UTC_TIMESTAMP(3), INTERVAL 90 DAY));
SELECT revoked_at IS NOT NULL AS revoked FROM trainer_view_tokens WHERE access_token_hash = SHA2('first-token', 256);
SELECT '--- expect ERROR: the same token hash twice' AS `check`;
INSERT INTO trainer_view_tokens (trainer_id, access_token_hash, expires_at) VALUES ('00000000-0000-4000-a000-000000000003', SHA2('second-token', 256), DATE_ADD(UTC_TIMESTAMP(3), INTERVAL 90 DAY));

SELECT '--- lookups use indexes' AS `check`;
EXPLAIN FORMAT=TREE SELECT * FROM program_participants WHERE access_token = 'AbCdEf_token-1';
EXPLAIN FORMAT=TREE SELECT id FROM sessions WHERE open_join_code = '123456';
