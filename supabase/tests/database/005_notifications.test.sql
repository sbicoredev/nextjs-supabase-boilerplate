-- Notifications and notification preferences: own rows only, status is the only
-- writable column, and creating one is a server-only privilege.
begin;
select plan(29);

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
-- created_at has no default on auth.sessions (Supabase Auth sets it). A NULL
-- would read as past the 7 day limit.
insert into auth.sessions (id, user_id, created_at) values ('a1000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-00000000000a', now()), ('b1000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-00000000000b', now());
-- The sign-up trigger already created one welcome notification each.
insert into app.notifications (id, user_id, title, body) values
  ('11111111-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-00000000000a', 'For alice 1', 'body'),
  ('11111111-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-00000000000a', 'For alice 2', 'body'),
  ('11111111-0000-0000-0000-000000000003', 'b0000000-0000-0000-0000-00000000000b', 'For bob', 'body');
insert into app.notification_preferences (user_id, type) values ('b0000000-0000-0000-0000-00000000000b', 'mentions');

-- alice -------------------------------------------------------------------------
select tap.as_user('a0000000-0000-0000-0000-00000000000a', 'a1000000-0000-0000-0000-000000000001');
select is((select count(*) from app.notifications), 3::bigint, 'alice sees her own notifications (welcome + two)');
select is_empty($$ select 1 from app.notifications where user_id = 'b0000000-0000-0000-0000-00000000000b' $$, 'alice does not see bob''s notifications');
select throws_ok($$ insert into app.notifications (user_id, title, body) values ('a0000000-0000-0000-0000-00000000000a', 'Self-made', 'x') $$,
  '42501', null, 'a user cannot create notifications, not even for themselves');
select throws_ok($$ update app.notifications set title = 'Edited' where id = '11111111-0000-0000-0000-000000000001' $$,
  '42501', null, 'a user cannot edit a notification''s title');
select throws_ok($$ update app.notifications set user_id = 'b0000000-0000-0000-0000-00000000000b' where id = '11111111-0000-0000-0000-000000000001' $$,
  '42501', null, 'a user cannot hand a notification to someone else');
select is(tap.rows_changed($$ update app.notifications set status = 'read' where id = '11111111-0000-0000-0000-000000000001' $$), 1::bigint,
  'a user can mark their notification read');
select throws_ok($$ update app.notifications set status = 'archived' where id = '11111111-0000-0000-0000-000000000002' $$,
  '23514', null, 'only known statuses are accepted');
select is(tap.rows_changed($$ update app.notifications set status = 'read' where id = '11111111-0000-0000-0000-000000000003' $$), 0::bigint,
  'a user cannot mark someone else''s notification read');
select is(tap.rows_changed($$ delete from app.notifications where id = '11111111-0000-0000-0000-000000000003' $$), 0::bigint,
  'a user cannot delete someone else''s notification');
select is(tap.rows_changed($$ delete from app.notifications where id = '11111111-0000-0000-0000-000000000002' $$), 1::bigint,
  'a user can delete their own notification');

-- preferences -------------------------------------------------------------------
select is_empty($$ select 1 from app.notification_preferences $$, 'alice sees no preferences of bob''s');
select lives_ok($$ insert into app.notification_preferences (user_id, type) values ('a0000000-0000-0000-0000-00000000000a', 'all') $$,
  'a user can create their own preferences');
select throws_ok($$ insert into app.notification_preferences (user_id, type) values ('c0000000-0000-0000-0000-00000000000c', 'all') $$,
  '42501', null, 'a user cannot create preferences for someone else');
select throws_ok($$ insert into app.notification_preferences (user_id, type) values ('b0000000-0000-0000-0000-00000000000b', 'all') $$,
  '42501', null, '... including a user who already has some');
select is(tap.rows_changed($$ update app.notification_preferences set marketing_emails = true where user_id = 'a0000000-0000-0000-0000-00000000000a' $$), 1::bigint,
  'a user can update their own preferences');
select is(tap.rows_changed($$ update app.notification_preferences set marketing_emails = true where user_id = 'b0000000-0000-0000-0000-00000000000b' $$), 0::bigint,
  'a user cannot update someone else''s preferences');
select throws_ok($$ update app.notification_preferences set user_id = 'b0000000-0000-0000-0000-00000000000b' where user_id = 'a0000000-0000-0000-0000-00000000000a' $$,
  '42501', null, 'a user cannot move their preferences to another account');
reset role;

-- A revoked session sees and changes nothing --------------------------------------
select tap.as_user('a0000000-0000-0000-0000-00000000000a', 'a9999999-0000-0000-0000-000000000009');
select is((select count(*) from app.notifications), 0::bigint, 'a revoked session reads no notifications');
select is(tap.rows_changed($$ delete from app.notifications where user_id = 'a0000000-0000-0000-0000-00000000000a' $$), 0::bigint,
  '... and cannot delete them');
select is((select count(*) from app.notification_preferences), 0::bigint, '... or read preferences');
reset role;
select is((select count(*) from app.notifications where user_id = 'a0000000-0000-0000-0000-00000000000a'), 2::bigint, 'alice''s notifications are still there');

-- create_notification: the server, and only the server -------------------------
select tap.as_user('a0000000-0000-0000-0000-00000000000a', 'a1000000-0000-0000-0000-000000000001');
select throws_ok($$ select private.create_notification('a0000000-0000-0000-0000-00000000000a', 'Sneaky', 'x') $$,
  '42501', null, 'a signed-in user cannot call create_notification');
reset role;
select tap.as_anon();
select throws_ok($$ select private.create_notification('a0000000-0000-0000-0000-00000000000a', 'Sneaky', 'x') $$,
  '42501', null, 'anon cannot call create_notification');
reset role;

grant app_server to postgres with set true;
set local role app_server;
do $$
declare new_id uuid;
begin
  select private.create_notification('b0000000-0000-0000-0000-00000000000b', 'From the server', 'hello', '[{"id":"a","label":"Open","href":"/dashboard","style":"primary"}]') into new_id;
  perform set_config('tap.created', coalesce(new_id::text, 'null'), true);
  begin
    perform 1 from app.notifications;
    perform set_config('tap.read', 'allowed', true);
  exception when insufficient_privilege then
    perform set_config('tap.read', 'denied', true);
  end;
  begin
    perform private.is_admin();
    perform set_config('tap.other', 'allowed', true);
  exception when insufficient_privilege then
    perform set_config('tap.other', 'denied', true);
  end;
end $$;
reset role;
select isnt(current_setting('tap.created'), 'null', 'app_server can create a notification through the function');
select is((select title from app.notifications where id = current_setting('tap.created')::uuid), 'From the server',
  '... and the row is for the user it named');
select is((select user_id from app.notifications where id = current_setting('tap.created')::uuid), 'b0000000-0000-0000-0000-00000000000b'::uuid,
  '... with the right owner');
select is((select jsonb_array_length(actions) from app.notifications where id = current_setting('tap.created')::uuid), 1,
  '... and its actions');
select is(current_setting('tap.read'), 'denied', 'app_server still cannot read notifications directly');
select is(current_setting('tap.other'), 'denied', 'app_server cannot call any other private function');

select * from finish();
rollback;
