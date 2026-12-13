-- Session lifetime, the sessions screen and per-session revocation.
-- alice has a current session, a second live one and one older than 7 days.
begin;
select plan(37);

create schema tap;
grant usage on schema tap to public;
create function tap.as_user(uid uuid, sid uuid, extra jsonb default '{}') returns void
language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    (jsonb_build_object('sub', uid, 'session_id', sid, 'role', 'authenticated') || extra)::text, true);
  perform set_config('role', 'authenticated', true);
end $$;
create function tap.as_anon() returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  perform set_config('role', 'anon', true);
end $$;
-- Rows touched by a data-changing statement, run as the current role.
create function tap.rows_changed(stmt text) returns bigint language plpgsql as $$
declare n bigint;
begin
  execute stmt;
  get diagnostics n = row_count;
  return n;
end $$;
grant execute on function tap.as_user(uuid, uuid, jsonb), tap.as_anon(), tap.rows_changed(text) to public;


insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data) values
  ('a0000000-0000-0000-0000-00000000000a', 'alice@example.test', now(), '{"name":"Alice"}'),
  ('b0000000-0000-0000-0000-00000000000b', 'bob@example.test',   now(), '{"name":"Bob"}');
insert into auth.sessions (id, user_id, created_at) values
  ('a1000000-0000-0000-0000-000000000001',  'a0000000-0000-0000-0000-00000000000a', now() - interval '1 hour'),
  ('a2000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-00000000000a', now() - interval '2 hours'),
  ('a3000000-0000-0000-0000-000000000003', 'a0000000-0000-0000-0000-00000000000a', now() - interval '7 days 1 minute'),
  ('b1000000-0000-0000-0000-000000000001',  'b0000000-0000-0000-0000-00000000000b', now()),
  ('b3000000-0000-0000-0000-000000000003', 'b0000000-0000-0000-0000-00000000000b', now() - interval '8 days');
insert into app.session_devices (session_id, user_id, user_agent, ip) values
  ('a2000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-00000000000a', 'Firefox', '198.51.100.7'),
  ('a3000000-0000-0000-0000-000000000003', 'a0000000-0000-0000-0000-00000000000a', 'Old browser', '198.51.100.8'),
  ('b3000000-0000-0000-0000-000000000003', 'b0000000-0000-0000-0000-00000000000b', 'Old browser', '198.51.100.9');

select is(private.session_max_age(), interval '7 days', 'sessions last at most 7 days');

-- current_session_is_active ----------------------------------------------------
select tap.as_user('a0000000-0000-0000-0000-00000000000a', 'a1000000-0000-0000-0000-000000000001');
select is(private.current_session_is_active(), true, 'a young session is active');
reset role;
select tap.as_user('a0000000-0000-0000-0000-00000000000a', 'a3000000-0000-0000-0000-000000000003');
select is(private.current_session_is_active(), false, 'a session past 7 days is not active');
reset role;
update auth.sessions set created_at = now() - interval '6 days 23 hours' where id = 'a3000000-0000-0000-0000-000000000003';
select tap.as_user('a0000000-0000-0000-0000-00000000000a', 'a3000000-0000-0000-0000-000000000003');
select is(private.current_session_is_active(), true, 'a session just under the limit is still active');
reset role;
update auth.sessions set created_at = now() - interval '7 days 1 minute' where id = 'a3000000-0000-0000-0000-000000000003';
select tap.as_user('a0000000-0000-0000-0000-00000000000a', 'a9999999-0000-0000-0000-000000000009');
select is(private.current_session_is_active(), false, 'a deleted session is not active');
reset role;
select tap.as_user('a0000000-0000-0000-0000-00000000000a', 'b1000000-0000-0000-0000-000000000001');
select is(private.current_session_is_active(), false, 'a session of another user is not active');
reset role;
update auth.sessions set not_after = now() - interval '1 minute' where id = 'a2000000-0000-0000-0000-000000000002';
select tap.as_user('a0000000-0000-0000-0000-00000000000a', 'a2000000-0000-0000-0000-000000000002');
select is(private.current_session_is_active(), false, 'a session past its not_after is not active');
reset role;
update auth.sessions set not_after = null where id = 'a2000000-0000-0000-0000-000000000002';
update auth.users set banned_until = now() + interval '1 day' where id = 'a0000000-0000-0000-0000-00000000000a';
select tap.as_user('a0000000-0000-0000-0000-00000000000a', 'a1000000-0000-0000-0000-000000000001');
select is(private.current_session_is_active(), false, 'a banned user''s session is not active');
reset role;
update auth.users set banned_until = now() - interval '1 minute' where id = 'a0000000-0000-0000-0000-00000000000a';
select tap.as_user('a0000000-0000-0000-0000-00000000000a', 'a1000000-0000-0000-0000-000000000001');
select is(private.current_session_is_active(), true, 'a ban that has run out no longer blocks');
reset role;
update auth.users set banned_until = null where id = 'a0000000-0000-0000-0000-00000000000a';
select tap.as_anon();
select throws_ok($$ select private.current_session_is_active() $$, '42501', null,
  'anon cannot call current_session_is_active');
reset role;

-- list_my_sessions ----------------------------------------------------------------
select tap.as_user('a0000000-0000-0000-0000-00000000000a', 'a1000000-0000-0000-0000-000000000001');
select results_eq($$ select id from private.list_my_sessions() $$,
  $$ values ('a1000000-0000-0000-0000-000000000001'::uuid), ('a2000000-0000-0000-0000-000000000002'::uuid) $$,
  'alice sees her two live sessions, newest first, and not the expired or bob''s');
select is((select user_agent from private.list_my_sessions() where id = 'a2000000-0000-0000-0000-000000000002'), 'Firefox',
  'device details are returned for a recorded session');
reset role;
select tap.as_user('a0000000-0000-0000-0000-00000000000a', 'a9999999-0000-0000-0000-000000000009');
select is_empty($$ select * from private.list_my_sessions() $$, 'a revoked session lists nothing');
reset role;
select tap.as_user('a0000000-0000-0000-0000-00000000000a', 'a3000000-0000-0000-0000-000000000003');
select is_empty($$ select * from private.list_my_sessions() $$, 'an expired session lists nothing');
reset role;
select tap.as_user('a0000000-0000-0000-0000-00000000000a', 'a1000000-0000-0000-0000-000000000001');
select throws_ok($$ select * from app.session_devices $$, '42501', null,
  'session_devices cannot be read directly');
reset role;

-- revoke_my_session ---------------------------------------------------------------
select tap.as_user('a0000000-0000-0000-0000-00000000000a', 'a1000000-0000-0000-0000-000000000001');
select is(private.revoke_my_session('b1000000-0000-0000-0000-000000000001'), false, 'a user cannot revoke another user''s session');
reset role;
select is((select count(*) from auth.sessions where id = 'b1000000-0000-0000-0000-000000000001'), 1::bigint, '... which is still there');
select tap.as_user('a0000000-0000-0000-0000-00000000000a', 'a1000000-0000-0000-0000-000000000001');
select is(private.revoke_my_session('a2000000-0000-0000-0000-000000000002'), true, 'a user can revoke one of their own other sessions');
reset role;
select is((select count(*) from auth.sessions where id = 'a2000000-0000-0000-0000-000000000002'), 0::bigint, '... which is gone');
select tap.as_user('a0000000-0000-0000-0000-00000000000a', 'a3000000-0000-0000-0000-000000000003');
select is(private.revoke_my_session('a1000000-0000-0000-0000-000000000001'), false, 'an expired session cannot revoke anything');
reset role;
select is((select count(*) from auth.sessions where id = 'a1000000-0000-0000-0000-000000000001'), 1::bigint, '... so the other session survives');

-- record_session_device -----------------------------------------------------------
select tap.as_user('a0000000-0000-0000-0000-00000000000a', 'a1000000-0000-0000-0000-000000000001');
select lives_ok($$ select private.record_session_device(repeat('u', 600), repeat('1', 100)) $$,
  'a device can be recorded');
reset role;
select is((select char_length(user_agent) from app.session_devices where session_id = 'a1000000-0000-0000-0000-000000000001'), 500,
  'the user agent is cut to 500 characters');
select is((select char_length(ip) from app.session_devices where session_id = 'a1000000-0000-0000-0000-000000000001'), 64,
  'the address is cut to 64 characters');
select tap.as_user('a0000000-0000-0000-0000-00000000000a', 'a1000000-0000-0000-0000-000000000001');
select lives_ok($$ select private.record_session_device('Chrome', '203.0.113.5') $$, 'recording again updates the row');
reset role;
select is((select count(*) from app.session_devices where session_id = 'a1000000-0000-0000-0000-000000000001'), 1::bigint, '... without duplicating it');
select is((select user_agent from app.session_devices where session_id = 'a1000000-0000-0000-0000-000000000001'), 'Chrome', '... and keeps the newest details');
select is((select count(*) from auth.sessions where id = 'a3000000-0000-0000-0000-000000000003'), 0::bigint,
  'recording a device deletes the user''s own expired sessions');
select is((select count(*) from app.session_devices where session_id = 'a3000000-0000-0000-0000-000000000003'), 0::bigint,
  '... and their device rows');
select is((select count(*) from auth.sessions where id = 'b3000000-0000-0000-0000-000000000003'), 1::bigint,
  '... but never another user''s sessions');
select tap.as_user('a0000000-0000-0000-0000-00000000000a', 'a9999999-0000-0000-0000-000000000009');
select lives_ok($$ select private.record_session_device('Ghost', '203.0.113.6') $$, 'a revoked session records nothing and does not fail');
reset role;
select is((select count(*) from app.session_devices where user_agent = 'Ghost'), 0::bigint, '... nothing was written');

-- expire_current_session -----------------------------------------------------------
-- (SAX was purged above; recreate it.)
insert into auth.sessions (id, user_id, created_at) values ('a3000000-0000-0000-0000-000000000003', 'a0000000-0000-0000-0000-00000000000a', now() - interval '9 days');
select tap.as_user('a0000000-0000-0000-0000-00000000000a', 'a1000000-0000-0000-0000-000000000001');
select is(private.expire_current_session(), false, 'a young session is not expired');
reset role;
select tap.as_user('a0000000-0000-0000-0000-00000000000a', 'a3000000-0000-0000-0000-000000000003');
select is(private.expire_current_session(), true, 'an expired session is deleted');
reset role;
select is((select count(*) from auth.sessions where id = 'a3000000-0000-0000-0000-000000000003'), 0::bigint, '... the row is gone, so its refresh token dies');
select tap.as_user('a0000000-0000-0000-0000-00000000000a', 'b3000000-0000-0000-0000-000000000003');
select is(private.expire_current_session(), false, 'a token naming someone else''s expired session deletes nothing');
reset role;
select is((select count(*) from auth.sessions where id = 'b3000000-0000-0000-0000-000000000003'), 1::bigint, '... bob''s row is still there');

select * from finish();
rollback;
