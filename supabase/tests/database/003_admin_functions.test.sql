-- The private.admin_* functions: only a live admin session may use them, and
-- never on the admin's own account. alice and bob are users, carol is an admin.
begin;
select plan(27);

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
  ('b0000000-0000-0000-0000-00000000000b', 'bob@example.test',   now(), '{"name":"Bob"}'),
  ('c0000000-0000-0000-0000-00000000000c', 'carol@example.test', now(), '{"name":"Carol"}');
update app.profiles set role = 'admin' where id = 'c0000000-0000-0000-0000-00000000000c';
-- created_at has no default on auth.sessions (Supabase Auth sets it). A NULL
-- would read as past the 7 day limit.
insert into auth.sessions (id, user_id, created_at) values
  ('a1000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-00000000000a', now()), ('b1000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-00000000000b', now()), ('c1000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-00000000000c', now()),
  ('b2000000-0000-0000-0000-000000000002', 'b0000000-0000-0000-0000-00000000000b', now());
insert into app.session_devices (session_id, user_id, user_agent, ip) values
  ('b1000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-00000000000b', 'UA', '203.0.113.1'),
  ('b2000000-0000-0000-0000-000000000002', 'b0000000-0000-0000-0000-00000000000b', 'UA2', '203.0.113.2'),
  ('c1000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-00000000000c', 'UA3', '203.0.113.3');

-- A non-admin -------------------------------------------------------------------
select tap.as_user('a0000000-0000-0000-0000-00000000000a', 'a1000000-0000-0000-0000-000000000001');
select is(private.is_admin(), false, 'is_admin() is false for a user');
select throws_ok($$ select private.admin_set_role('b0000000-0000-0000-0000-00000000000b', 'admin') $$,
  '42501', 'admin only', 'a user cannot change roles');
select throws_ok($$ select private.admin_set_ban_reason('b0000000-0000-0000-0000-00000000000b', 'x') $$,
  '42501', 'admin only', 'a user cannot set a ban reason');
select throws_ok($$ select private.admin_revoke_sessions('b0000000-0000-0000-0000-00000000000b') $$,
  '42501', 'admin only', 'a user cannot revoke other people''s sessions');
select throws_ok($$ select private.assert_admin_target('b0000000-0000-0000-0000-00000000000b') $$,
  '42501', 'admin only', 'a user fails the admin check');

reset role;
select is((select role from app.profiles where id = 'b0000000-0000-0000-0000-00000000000b'), 'user', 'bob''s role was not changed');
select is((select count(*) from auth.sessions where user_id = 'b0000000-0000-0000-0000-00000000000b'), 2::bigint, 'bob''s sessions are intact');

-- A user whose token claims to be an admin ---------------------------------------
select tap.as_user('a0000000-0000-0000-0000-00000000000a', 'a1000000-0000-0000-0000-000000000001', '{"user_metadata":{"role":"admin"},"app_metadata":{"role":"admin"}}');
select throws_ok($$ select private.admin_set_role('b0000000-0000-0000-0000-00000000000b', 'admin') $$,
  '42501', 'admin only', 'admin claims inside the token do not count');
reset role;

-- The admin ----------------------------------------------------------------------
select tap.as_user('c0000000-0000-0000-0000-00000000000c', 'c1000000-0000-0000-0000-000000000001');
select is(private.is_admin(), true, 'is_admin() is true for an admin with a live session');
select throws_ok($$ select private.admin_set_role('c0000000-0000-0000-0000-00000000000c', 'user') $$,
  '42501', 'cannot target your own account', 'an admin cannot change their own role');
select throws_ok($$ select private.admin_set_ban_reason('c0000000-0000-0000-0000-00000000000c', 'x') $$,
  '42501', 'cannot target your own account', 'an admin cannot set a ban reason on themselves');
select throws_ok($$ select private.admin_revoke_sessions('c0000000-0000-0000-0000-00000000000c') $$,
  '42501', 'cannot target your own account', 'an admin cannot revoke their own sessions');
select lives_ok($$ select private.admin_set_role('b0000000-0000-0000-0000-00000000000b', 'admin') $$, 'an admin can promote another user');
reset role;
select is((select role from app.profiles where id = 'b0000000-0000-0000-0000-00000000000b'), 'admin', '... and the role changed');
select tap.as_user('c0000000-0000-0000-0000-00000000000c', 'c1000000-0000-0000-0000-000000000001');
select throws_ok($$ select private.admin_set_role('b0000000-0000-0000-0000-00000000000b', 'superuser') $$,
  '23514', null, 'a role outside the allowed set is rejected');
select lives_ok($$ select private.admin_set_role('b0000000-0000-0000-0000-00000000000b', 'user') $$, 'an admin can demote another user');
select lives_ok($$ select private.admin_set_ban_reason('b0000000-0000-0000-0000-00000000000b', repeat('x', 300)) $$, 'an admin can set a ban reason');
reset role;
select is((select char_length(ban_reason) from app.profiles where id = 'b0000000-0000-0000-0000-00000000000b'), 200, 'the ban reason is cut to 200 characters');
select tap.as_user('c0000000-0000-0000-0000-00000000000c', 'c1000000-0000-0000-0000-000000000001');
select lives_ok($$ select private.admin_set_ban_reason('b0000000-0000-0000-0000-00000000000b', null) $$, 'an admin can clear a ban reason');
select lives_ok($$ select private.admin_revoke_sessions('b0000000-0000-0000-0000-00000000000b') $$, 'an admin can revoke every session of another user');
reset role;
select is((select count(*) from auth.sessions where user_id = 'b0000000-0000-0000-0000-00000000000b'), 0::bigint, '... bob''s sessions are gone');
select is((select count(*) from app.session_devices where user_id = 'b0000000-0000-0000-0000-00000000000b'), 0::bigint, '... and so are his device records');
select is((select count(*) from auth.sessions where user_id = 'c0000000-0000-0000-0000-00000000000c'), 1::bigint, '... carol''s own session is untouched');

-- The admin's own session no longer counts -------------------------------------
-- (revoked session, then banned user, then a demoted admin)
select tap.as_user('c0000000-0000-0000-0000-00000000000c', 'c9999999-0000-0000-0000-000000000009');
select throws_ok($$ select private.admin_set_role('a0000000-0000-0000-0000-00000000000a', 'admin') $$,
  '42501', 'admin only', 'an admin with a revoked session is refused');
reset role;
update auth.users set banned_until = now() + interval '1 day' where id = 'c0000000-0000-0000-0000-00000000000c';
select tap.as_user('c0000000-0000-0000-0000-00000000000c', 'c1000000-0000-0000-0000-000000000001');
select throws_ok($$ select private.admin_set_role('a0000000-0000-0000-0000-00000000000a', 'admin') $$,
  '42501', 'admin only', 'a banned admin is refused');
reset role;
update auth.users set banned_until = null where id = 'c0000000-0000-0000-0000-00000000000c';
update app.profiles set role = 'user' where id = 'c0000000-0000-0000-0000-00000000000c';
select tap.as_user('c0000000-0000-0000-0000-00000000000c', 'c1000000-0000-0000-0000-000000000001');
select throws_ok($$ select private.admin_set_role('a0000000-0000-0000-0000-00000000000a', 'admin') $$,
  '42501', 'admin only', 'a demoted admin is refused straight away');
reset role;

-- anon -----------------------------------------------------------------------
select tap.as_anon();
select throws_ok($$ select private.admin_set_role('b0000000-0000-0000-0000-00000000000b', 'admin') $$,
  '42501', null, 'anon cannot reach the admin functions');
reset role;

select * from finish();
rollback;
