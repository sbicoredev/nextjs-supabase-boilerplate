-- Storage policies on the private `avatars` bucket. Objects are named
-- `<user id>/<file>`; a user may read, add and delete only inside their own
-- folder, an admin may read every folder, and a dead session may do nothing.
-- NOTE: when run outside the Supabase stack, storage.objects is a stand-in.
begin;
select plan(22);

-- Storage refuses direct DELETEs unless this is set, as its own API does. Set it
-- so the delete assertions below reach Row Level Security.
set local storage.allow_delete_query = 'true';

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
insert into auth.sessions (id, user_id, created_at) values
  ('a1000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-00000000000a', now()), ('b1000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-00000000000b', now()), ('c1000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-00000000000c', now()),
  ('a3000000-0000-0000-0000-000000000003', 'a0000000-0000-0000-0000-00000000000a', now() - interval '8 days');
insert into storage.buckets (id, name, public) values ('other', 'other', false)
  on conflict do nothing;
insert into storage.objects (bucket_id, name) values
  ('avatars', 'a0000000-0000-0000-0000-00000000000a/one.png'),
  ('avatars', 'b0000000-0000-0000-0000-00000000000b/two.png'),
  ('other',   'a0000000-0000-0000-0000-00000000000a/private-doc.png');

-- The bucket -----------------------------------------------------------------
select is((select public from storage.buckets where id = 'avatars'), false, 'the bucket is not public');
select is((select file_size_limit from storage.buckets where id = 'avatars'), 2097152::bigint, 'uploads are limited to 2 MiB');
select is((select allowed_mime_types from storage.buckets where id = 'avatars'),
  array['image/png', 'image/jpeg', 'image/webp'], 'only PNG, JPEG and WebP are accepted');
select is(
  (select count(*) from pg_policies where schemaname = 'storage' and tablename = 'objects'
     and policyname like 'avatars\_%' and roles <> '{authenticated}'::name[]),
  0::bigint, 'every avatars policy applies to authenticated only (none for anon)');

-- alice -----------------------------------------------------------------------
select tap.as_user('a0000000-0000-0000-0000-00000000000a', 'a1000000-0000-0000-0000-000000000001');
select results_eq($$ select name from storage.objects where bucket_id = 'avatars' $$,
  $$ values ('a0000000-0000-0000-0000-00000000000a/one.png') $$, 'a user sees only their own avatar objects');
select is_empty($$ select 1 from storage.objects where name like 'b0000000-0000-0000-0000-00000000000b/%' $$, '... not another user''s');
select lives_ok($$ insert into storage.objects (bucket_id, name) values ('avatars', 'a0000000-0000-0000-0000-00000000000a/new.webp') $$,
  'a user can add an object to their own folder');
select throws_ok($$ insert into storage.objects (bucket_id, name) values ('avatars', 'b0000000-0000-0000-0000-00000000000b/evil.png') $$,
  '42501', null, 'a user cannot add an object to someone else''s folder');
select throws_ok($$ insert into storage.objects (bucket_id, name) values ('avatars', 'loose.png') $$,
  '42501', null, 'a user cannot add an object outside any user folder');
select throws_ok($$ insert into storage.objects (bucket_id, name) values ('other', 'a0000000-0000-0000-0000-00000000000a/x.png') $$,
  '42501', null, 'the policies grant nothing in other buckets');
select is(tap.rows_changed($$ update storage.objects set name = 'a0000000-0000-0000-0000-00000000000a/renamed.png' where name = 'a0000000-0000-0000-0000-00000000000a/one.png' $$), 0::bigint,
  'a user cannot overwrite or rename an object (no update policy)');
select is(tap.rows_changed($$ delete from storage.objects where name = 'b0000000-0000-0000-0000-00000000000b/two.png' $$), 0::bigint,
  'a user cannot delete someone else''s object');
select is(tap.rows_changed($$ delete from storage.objects where name = 'a0000000-0000-0000-0000-00000000000a/new.webp' $$), 1::bigint,
  'a user can delete their own object');
reset role;

-- carol (admin) -----------------------------------------------------------------
select tap.as_user('c0000000-0000-0000-0000-00000000000c', 'c1000000-0000-0000-0000-000000000001');
select is((select count(*) from storage.objects where bucket_id = 'avatars'), 2::bigint, 'an admin can read every avatar');
select throws_ok($$ insert into storage.objects (bucket_id, name) values ('avatars', 'a0000000-0000-0000-0000-00000000000a/by-admin.png') $$,
  '42501', null, 'an admin still cannot write into a user''s folder');
select is(tap.rows_changed($$ delete from storage.objects where name = 'b0000000-0000-0000-0000-00000000000b/two.png' $$), 0::bigint,
  'an admin cannot delete a user''s avatar through Storage either');
reset role;

-- Dead sessions ----------------------------------------------------------------------
select tap.as_user('a0000000-0000-0000-0000-00000000000a', 'a9999999-0000-0000-0000-000000000009');
select is((select count(*) from storage.objects where bucket_id = 'avatars'), 0::bigint, 'a revoked session reads no avatars');
select throws_ok($$ insert into storage.objects (bucket_id, name) values ('avatars', 'a0000000-0000-0000-0000-00000000000a/late.png') $$,
  '42501', null, '... and cannot add any');
select is(tap.rows_changed($$ delete from storage.objects where name = 'a0000000-0000-0000-0000-00000000000a/one.png' $$), 0::bigint, '... or delete any');
reset role;
select tap.as_user('a0000000-0000-0000-0000-00000000000a', 'a3000000-0000-0000-0000-000000000003');
select is((select count(*) from storage.objects where bucket_id = 'avatars'), 0::bigint, 'an expired session reads no avatars');
reset role;
select tap.as_user('c0000000-0000-0000-0000-00000000000c', 'c9999999-0000-0000-0000-000000000009');
select is((select count(*) from storage.objects where bucket_id = 'avatars'), 0::bigint, 'an admin with a revoked session reads no avatars');
reset role;

-- The folder test is on the first path segment only ---------------------------------
select is(((select storage.foldername('a0000000-0000-0000-0000-00000000000a/sub/file.png'))[1]), 'a0000000-0000-0000-0000-00000000000a', 'the owner is the first path segment');

select * from finish();
rollback;
