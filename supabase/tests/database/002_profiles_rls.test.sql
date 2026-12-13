-- Row Level Security and column grants on app.profiles.
-- Identities are simulated the way the app does it: the JWT claims go into
-- request.jwt.claims and the role is switched to `authenticated`.
begin;
select plan(31);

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

-- alice, bob: ordinary users. carol: admin. dave: banned. erin: session revoked.
-- frank: session older than the 7 day limit.
insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data, banned_until) values
  ('a0000000-0000-0000-0000-00000000000a', 'alice@example.test', now(), '{"name":"Alice"}', null),
  ('b0000000-0000-0000-0000-00000000000b', 'bob@example.test',   now(), '{"name":"Bob"}', null),
  ('c0000000-0000-0000-0000-00000000000c', 'carol@example.test', now(), '{"name":"Carol"}', null),
  ('d0000000-0000-0000-0000-00000000000d', 'dave@example.test',  now(), '{"name":"Dave"}', now() + interval '1 day'),
  ('e0000000-0000-0000-0000-00000000000e', 'erin@example.test',  now(), '{"name":"Erin"}', null),
  ('f0000000-0000-0000-0000-00000000000f', 'frank@example.test', now(), '{"name":"Frank"}', null);
update app.profiles set role = 'admin' where id = 'c0000000-0000-0000-0000-00000000000c';
insert into auth.sessions (id, user_id, created_at) values
  ('a1000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-00000000000a', now()),
  ('b1000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-00000000000b', now()),
  ('c1000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-00000000000c', now()),
  ('d1000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-00000000000d', now()),
  ('f1000000-0000-0000-0000-000000000001', 'f0000000-0000-0000-0000-00000000000f', now() - interval '7 days 1 minute');
-- erin has no session row at all (it was revoked).

-- alice ---------------------------------------------------------------------
select tap.as_user('a0000000-0000-0000-0000-00000000000a', 'a1000000-0000-0000-0000-000000000001');
select is((select count(*) from app.profiles), 1::bigint, 'a user sees exactly one profile');
select is((select id from app.profiles), 'a0000000-0000-0000-0000-00000000000a'::uuid, '... their own');
select is_empty($$ select 1 from app.profiles where id = 'b0000000-0000-0000-0000-00000000000b' $$,
  'a user cannot read another user''s profile');
select is(tap.rows_changed($$update app.profiles set name = 'Alice B' where id = 'a0000000-0000-0000-0000-00000000000a'$$),
  1::bigint, 'a user can rename themselves');
select is(tap.rows_changed($$update app.profiles set name = 'Pwned' where id = 'b0000000-0000-0000-0000-00000000000b'$$),
  0::bigint, 'a user cannot rename someone else');
select throws_ok($$ update app.profiles set role = 'admin' where id = 'a0000000-0000-0000-0000-00000000000a' $$,
  '42501', null, 'a user cannot grant themselves the admin role');
select throws_ok($$ update app.profiles set email = 'x@example.test' where id = 'a0000000-0000-0000-0000-00000000000a' $$,
  '42501', null, 'a user cannot write their own email');
select throws_ok($$ update app.profiles set banned_until = null where id = 'a0000000-0000-0000-0000-00000000000a' $$,
  '42501', null, 'a user cannot write banned_until');
select throws_ok($$ update app.profiles set ban_reason = 'x' where id = 'a0000000-0000-0000-0000-00000000000a' $$,
  '42501', null, 'a user cannot write ban_reason');
select throws_ok($$ update app.profiles set id = 'b0000000-0000-0000-0000-00000000000b' where id = 'a0000000-0000-0000-0000-00000000000a' $$,
  '42501', null, 'a user cannot change their profile id');
select throws_ok($$ update app.profiles set avatar_path = 'b0000000-0000-0000-0000-00000000000b/x.png' where id = 'a0000000-0000-0000-0000-00000000000a' $$,
  '23514', null, 'an avatar path must be inside the user''s own folder');
select lives_ok($$ update app.profiles set avatar_path = 'a0000000-0000-0000-0000-00000000000a/x.png' where id = 'a0000000-0000-0000-0000-00000000000a' $$,
  'an avatar path inside the user''s own folder is accepted');
select throws_ok($$ update app.profiles set avatar_url = 'http://tracker.example.test/p.png' where id = 'a0000000-0000-0000-0000-00000000000a' $$,
  '23514', null, 'avatar_url must be https');
select throws_ok($$ update app.profiles set name = repeat('x', 101) where id = 'a0000000-0000-0000-0000-00000000000a' $$,
  '23514', null, 'a name longer than 100 characters is rejected');
select throws_ok($$ insert into app.profiles (id, email) values (gen_random_uuid(), 'new@example.test') $$,
  '42501', null, 'a user cannot insert profiles');
select throws_ok($$ delete from app.profiles where id = 'a0000000-0000-0000-0000-00000000000a' $$,
  '42501', null, 'a user cannot delete profiles');

-- Claims a user can influence never grant anything -----------------------------
reset role;
select tap.as_user('b0000000-0000-0000-0000-00000000000b', 'b1000000-0000-0000-0000-000000000001',
  '{"user_metadata":{"role":"admin"},"app_metadata":{"role":"admin"},"role_name":"admin"}');
select is((select count(*) from app.profiles), 1::bigint,
  'role claims inside the token (user_metadata etc.) do not make a user an admin');

-- carol (admin) -------------------------------------------------------------
reset role;
select tap.as_user('c0000000-0000-0000-0000-00000000000c', 'c1000000-0000-0000-0000-000000000001');
select is((select count(*) from app.profiles), 6::bigint, 'an admin can read every profile');
select is(tap.rows_changed($$update app.profiles set name = 'Hijack' where id = 'b0000000-0000-0000-0000-00000000000b'$$),
  0::bigint, 'even an admin cannot edit another user''s profile directly (only through the admin functions)');
select throws_ok($$ update app.profiles set role = 'user' where id = 'c0000000-0000-0000-0000-00000000000c' $$,
  '42501', null, 'an admin cannot write role directly either');

-- carol with a revoked / expired / banned session ----------------------------
reset role;
select tap.as_user('c0000000-0000-0000-0000-00000000000c', 'c1999999-0000-0000-0000-000000000009');
select is((select count(*) from app.profiles), 0::bigint, 'a revoked session reads nothing, even as an admin');

reset role;
select tap.as_user('a0000000-0000-0000-0000-00000000000a', 'b1000000-0000-0000-0000-000000000001');
select is((select count(*) from app.profiles), 0::bigint,
  'a token naming a session that belongs to someone else reads nothing');

reset role;
select tap.as_user('d0000000-0000-0000-0000-00000000000d', 'd1000000-0000-0000-0000-000000000001');
select is((select count(*) from app.profiles), 0::bigint, 'a banned user reads nothing');

reset role;
select tap.as_user('e0000000-0000-0000-0000-00000000000e', 'e1000000-0000-0000-0000-000000000001');
select is((select count(*) from app.profiles), 0::bigint, 'a user whose session was deleted reads nothing');

reset role;
select tap.as_user('f0000000-0000-0000-0000-00000000000f', 'f1000000-0000-0000-0000-000000000001');
select is((select count(*) from app.profiles), 0::bigint, 'a session older than 7 days reads nothing');

reset role;
select tap.as_user('a0000000-0000-0000-0000-00000000000a', null);
select is((select count(*) from app.profiles), 0::bigint, 'a token without a session_id reads nothing');
select is(tap.rows_changed($$update app.profiles set name = 'x' where id = 'a0000000-0000-0000-0000-00000000000a'$$),
  0::bigint, 'and cannot write either');

reset role;
select set_config('request.jwt.claims', '{"role":"authenticated"}', true);
select set_config('role', 'authenticated', true);
select is((select count(*) from app.profiles), 0::bigint, 'authenticated with no subject reads nothing');

-- anon ------------------------------------------------------------------------
reset role;
select tap.as_anon();
select throws_ok($$ select * from app.profiles $$, '42501', null, 'anon cannot read profiles');
select throws_ok($$ select * from app.notifications $$, '42501', null, 'anon cannot read notifications');

-- app_server without a role switch -------------------------------------------
-- app_server cannot even reach the test framework's schemas, so the attempt is
-- made in an anonymous block and the outcome is checked after switching back.
reset role;
grant app_server to postgres with set true;
set local role app_server;
do $$
begin
  begin
    perform 1 from app.profiles;
    perform set_config('tap.outcome', 'allowed', true);
  exception when insufficient_privilege then
    perform set_config('tap.outcome', 'denied', true);
  end;
end $$;
reset role;
select is(current_setting('tap.outcome'), 'denied',
  'app_server without SET ROLE authenticated cannot read profiles');

select * from finish();
rollback;
