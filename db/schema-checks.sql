-- Behaviour checks for db/schema.sql. Run on an EMPTY database after loading the schema:
--   psql -d pulse_test -f db/schema.sql && psql -d pulse_test -f db/schema-checks.sql
-- Each '--- expect ERROR' line must be followed by the named constraint error; '--- expect OK' must not error.

\set ON_ERROR_STOP 0
\set QUIET 1
-- seed minimal data
insert into admin_users(id,name,email,role) values ('00000000-0000-4000-a000-000000000001','Admin','Admin@MCCIA.test','super_admin');
insert into companies(id,name) values ('00000000-0000-4000-a000-000000000002','ABC Pvt Ltd');
insert into trainers(id,name) values ('00000000-0000-4000-a000-000000000003','Kavita Rane');
insert into programs(id,title,company_id,start_date,end_date,created_by) values ('00000000-0000-4000-a000-000000000004','Effective Communication','00000000-0000-4000-a000-000000000002','2026-12-12','2026-12-13','00000000-0000-4000-a000-000000000001');
insert into program_trainers values ('00000000-0000-4000-a000-000000000004','00000000-0000-4000-a000-000000000003','lead');
insert into participants(id,full_name,mobile,company_id) values ('00000000-0000-4000-a000-000000000005','Rahul Sharma','9876543210','00000000-0000-4000-a000-000000000002'),('00000000-0000-4000-a000-000000000006','Priya Kulkarni','9876543211','00000000-0000-4000-a000-000000000002');
insert into program_participants(program_id,participant_id,external_registration_id,access_token) values ('00000000-0000-4000-a000-000000000004','00000000-0000-4000-a000-000000000005','REG-1','tokA'),('00000000-0000-4000-a000-000000000004','00000000-0000-4000-a000-000000000006','REG-2','tokB');
insert into decks(id,title) values ('00000000-0000-4000-a000-000000000007','Quiz copy'),('00000000-0000-4000-a000-000000000008','Second copy');
insert into slides(id,deck_id,position,type,title,time_limit_sec) values ('00000000-0000-4000-a000-000000000009','00000000-0000-4000-a000-000000000007',0,'quiz_select','Q1',20),('00000000-0000-4000-a000-000000000010','00000000-0000-4000-a000-000000000007',1,'scales','Rate',null);
insert into slide_options(id,slide_id,position,label,is_correct) values ('00000000-0000-4000-a000-000000000011','00000000-0000-4000-a000-000000000009',0,'A',true),('00000000-0000-4000-a000-000000000012','00000000-0000-4000-a000-000000000009',1,'B',false);
insert into slide_options(id,slide_id,position,label,kind) values ('00000000-0000-4000-a000-000000000013','00000000-0000-4000-a000-000000000010',0,'Clarity','statement');
insert into sessions(id,program_id,deck_id,title,join_code,pace_mode,status) values ('00000000-0000-4000-a000-000000000014','00000000-0000-4000-a000-000000000004','00000000-0000-4000-a000-000000000007','Final Quiz','123456','presenter','live');
insert into responses(id,session_id,slide_id,participant_id,answer,is_correct,points_awarded,response_time_ms) values ('00000000-0000-4000-a000-000000000015','00000000-0000-4000-a000-000000000014','00000000-0000-4000-a000-000000000009','00000000-0000-4000-a000-000000000005','{"option_ids":["00000000-0000-4000-a000-000000000011"]}',true,875,5000);
insert into response_items(response_id,slide_option_id) values ('00000000-0000-4000-a000-000000000015','00000000-0000-4000-a000-000000000011');
insert into responses(id,session_id,slide_id,participant_id,answer) values ('00000000-0000-4000-a000-000000000016','00000000-0000-4000-a000-000000000014','00000000-0000-4000-a000-000000000010','00000000-0000-4000-a000-000000000005','{"ratings":{"00000000-0000-4000-a000-000000000013":4}}'),('00000000-0000-4000-a000-000000000017','00000000-0000-4000-a000-000000000014','00000000-0000-4000-a000-000000000010','00000000-0000-4000-a000-000000000006','{"ratings":{"00000000-0000-4000-a000-000000000013":5}}');
insert into response_items(response_id,slide_option_id,value_number) values ('00000000-0000-4000-a000-000000000016','00000000-0000-4000-a000-000000000013',4),('00000000-0000-4000-a000-000000000017','00000000-0000-4000-a000-000000000013',5);
\echo 'seed rows inserted'

\echo '--- expect ERROR: duplicate admin email (case-insensitive)'
insert into admin_users(name,email) values ('X','admin@mccia.test');
\echo '--- expect ERROR: mobile not clean'
insert into participants(full_name,mobile) values ('X','+919876543');
\echo '--- expect ERROR: same mobile twice'
insert into participants(full_name,mobile) values ('X','9876543210');
\echo '--- expect ERROR: end before start'
insert into programs(title,company_id,start_date,end_date) values ('X','00000000-0000-4000-a000-000000000002','2026-12-13','2026-12-12');
\echo '--- expect ERROR: second response on same slide'
insert into responses(session_id,slide_id,participant_id,answer) values ('00000000-0000-4000-a000-000000000014','00000000-0000-4000-a000-000000000009','00000000-0000-4000-a000-000000000005','{}');
\echo '--- expect ERROR: join code reused while first session is live'
insert into sessions(program_id,deck_id,title,join_code,pace_mode) values ('00000000-0000-4000-a000-000000000004','00000000-0000-4000-a000-000000000008','Other','123456','audience');
\echo '--- expect OK: join code reusable after first session closes'
update sessions set status='closed' where id='00000000-0000-4000-a000-000000000014';
insert into sessions(program_id,deck_id,title,join_code,pace_mode) values ('00000000-0000-4000-a000-000000000004','00000000-0000-4000-a000-000000000008','Other','123456','audience');
\echo '--- expect ERROR: duplicate registration id in program'
insert into participants(id,full_name,mobile) values ('00000000-0000-4000-a000-000000000020','Amit Patil','9876543299');
insert into program_participants(program_id,participant_id,external_registration_id,access_token) values ('00000000-0000-4000-a000-000000000004','00000000-0000-4000-a000-000000000020','REG-1','tokC');
\echo '--- expect ERROR: time limit out of range'
insert into slides(deck_id,position,type,time_limit_sec) values ('00000000-0000-4000-a000-000000000008',0,'quiz_select',200);
\echo '--- expect OK: swap slide positions inside a transaction (deferred unique)'
begin;
update slides set position = 1 where id='00000000-0000-4000-a000-000000000009';
update slides set position = 0 where id='00000000-0000-4000-a000-000000000010';
commit;
select title, position from slides where deck_id='00000000-0000-4000-a000-000000000007' order by position;
\echo '--- expect: updated_at trigger moves'
select pg_sleep(0.02) \g /dev/null
update companies set city='Pune' returning (updated_at > created_at) as updated_at_moved;
\echo '--- sample report: average rating per statement + who answered'
select so.label, round(avg(ri.value_number),2) as average, count(*) as answers
from response_items ri join slide_options so on so.id = ri.slide_option_id join responses r on r.id = ri.response_id
where r.session_id='00000000-0000-4000-a000-000000000014' and so.kind='statement' group by so.label;
select p.full_name, p.mobile, c.name as company, r.points_awarded from responses r join participants p on p.id=r.participant_id left join companies c on c.id=p.company_id where r.slide_id='00000000-0000-4000-a000-000000000009';
\echo '--- explain: lookup by access token uses index'
explain (costs off) select * from program_participants where access_token='tokA';
