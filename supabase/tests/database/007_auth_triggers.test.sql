-- Triggers on auth.users keep app.profiles in step. Whatever a user puts into
-- their own user_metadata must never become a role.
begin;
select plan(22);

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


-- Sign-ups ---------------------------------------------------------------------
insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data, raw_app_meta_data) values
  ('a0000000-0000-0000-0000-00000000000a', 'alice@example.test', null,
    '{"name":"Alice","avatar_url":"https://cdn.example.test/a.png"}', '{}'),
  ('b0000000-0000-0000-0000-00000000000b', 'bob.builder@example.test', now(),
    '{"full_name":"Bob Builder","avatar_url":"http://insecure.example.test/b.png"}', '{}'),
  ('c0000000-0000-0000-0000-00000000000c', 'carol@example.test', now(),
    '{"role":"admin","name":"xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"}', '{"role":"admin"}'),
  ('d0000000-0000-0000-0000-00000000000d', 'dave@example.test', now(), '{}', '{}');

select is((select count(*) from app.profiles), 4::bigint, 'every new auth user gets a profile');
select is((select email from app.profiles where id = 'a0000000-0000-0000-0000-00000000000a'), 'alice@example.test', 'the profile copies the email');
select is((select email_verified from app.profiles where id = 'a0000000-0000-0000-0000-00000000000a'), false, 'an unconfirmed address is not verified');
select is((select email_verified from app.profiles where id = 'b0000000-0000-0000-0000-00000000000b'), true, 'a confirmed address is verified');
select is((select name from app.profiles where id = 'a0000000-0000-0000-0000-00000000000a'), 'Alice', 'the name comes from user_metadata.name');
select is((select name from app.profiles where id = 'b0000000-0000-0000-0000-00000000000b'), 'Bob Builder', '... or full_name');
select is((select name from app.profiles where id = 'd0000000-0000-0000-0000-00000000000d'), 'dave', '... or the part of the email before the @');
select is((select char_length(name) from app.profiles where id = 'c0000000-0000-0000-0000-00000000000c'), 100, 'a long name is cut to 100 characters');
select is((select avatar_url from app.profiles where id = 'a0000000-0000-0000-0000-00000000000a'), 'https://cdn.example.test/a.png', 'an https picture is kept');
select is((select avatar_url from app.profiles where id = 'b0000000-0000-0000-0000-00000000000b'), null, 'a non-https picture is dropped');
select is((select role from app.profiles where id = 'c0000000-0000-0000-0000-00000000000c'), 'user',
  'a role in user_metadata or app_metadata does not make an admin');
select is((select count(*) from app.profiles where role <> 'user'), 0::bigint, 'every new profile starts as a plain user');
select is((select count(*) from app.notifications where title = 'Welcome!'), 4::bigint, 'each new user gets exactly one welcome notification');

-- Updates are mirrored ---------------------------------------------------------
update auth.users set email = 'alice.new@example.test', email_confirmed_at = now()
  where id = 'a0000000-0000-0000-0000-00000000000a';
select is((select email from app.profiles where id = 'a0000000-0000-0000-0000-00000000000a'), 'alice.new@example.test', 'an email change is mirrored');
select is((select email_verified from app.profiles where id = 'a0000000-0000-0000-0000-00000000000a'), true, 'a confirmation is mirrored');
update auth.users set banned_until = now() + interval '2 days' where id = 'b0000000-0000-0000-0000-00000000000b';
select isnt((select banned_until from app.profiles where id = 'b0000000-0000-0000-0000-00000000000b'), null, 'a ban is mirrored');
update auth.users set banned_until = null where id = 'b0000000-0000-0000-0000-00000000000b';
select is((select banned_until from app.profiles where id = 'b0000000-0000-0000-0000-00000000000b'), null, 'lifting a ban is mirrored');
update auth.users set raw_user_meta_data = '{"role":"admin","name":"Changed"}'
  where id = 'd0000000-0000-0000-0000-00000000000d';
select is((select role from app.profiles where id = 'd0000000-0000-0000-0000-00000000000d'), 'user', 'editing user_metadata later never changes the role');
select is((select name from app.profiles where id = 'd0000000-0000-0000-0000-00000000000d'), 'dave', '... or the name (the profile owns it)');

-- Deleting a user removes everything that hangs off them ---------------------
insert into auth.sessions (id, user_id) values ('d1000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-00000000000d');
insert into app.session_devices (session_id, user_id) values ('d1000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-00000000000d');
insert into app.notification_preferences (user_id) values ('d0000000-0000-0000-0000-00000000000d');
delete from auth.users where id = 'd0000000-0000-0000-0000-00000000000d';
select is(
  (select (select count(*) from app.profiles where id = 'd0000000-0000-0000-0000-00000000000d')
        + (select count(*) from app.notifications where user_id = 'd0000000-0000-0000-0000-00000000000d')
        + (select count(*) from app.notification_preferences where user_id = 'd0000000-0000-0000-0000-00000000000d')
        + (select count(*) from app.session_devices where user_id = 'd0000000-0000-0000-0000-00000000000d')),
  0::bigint, 'deleting the user removes profile, notifications, preferences and device records');

-- A failing welcome message must never block a sign-up ------------------------
alter table app.notifications add constraint zz_force_failure check (false) not valid;
select lives_ok($$ insert into auth.users (id, email, email_confirmed_at) values ('e0000000-0000-0000-0000-00000000000e', 'erin@example.test', now()) $$,
  'sign-up succeeds even when the welcome notification cannot be written');
select is((select count(*) from app.profiles where id = 'e0000000-0000-0000-0000-00000000000e'), 1::bigint, '... and the profile exists');

select * from finish();
rollback;
