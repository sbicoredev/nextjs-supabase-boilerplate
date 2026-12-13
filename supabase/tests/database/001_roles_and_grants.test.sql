-- Who may do what, read from the catalogs: roles, schema and table grants,
-- function EXECUTE rights and RLS flags. No data is needed.
begin;
select plan(30);

-- app_server: the role the Next.js server logs in as ---------------------------
select is((select rolcanlogin from pg_roles where rolname = 'app_server'), true,
  'app_server can log in');
select is((select rolinherit from pg_roles where rolname = 'app_server'), false,
  'app_server is NOINHERIT');
select is((select rolbypassrls from pg_roles where rolname = 'app_server'), false,
  'app_server does not bypass RLS');
select is((select rolsuper from pg_roles where rolname = 'app_server'), false,
  'app_server is not a superuser');
select is(pg_has_role('app_server', 'authenticated', 'SET'), true,
  'app_server may switch to authenticated (SET ROLE)');
select is(pg_has_role('app_server', 'authenticated', 'USAGE'), false,
  'app_server does not inherit authenticated''s privileges');

-- Without a role switch app_server can touch nothing ---------------------------
select is(has_schema_privilege('app_server', 'app', 'USAGE'), false,
  'app_server has no USAGE on schema app');
select is(
  (select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'app' and c.relkind = 'r'
     and (has_table_privilege('app_server', c.oid, 'select')
       or has_table_privilege('app_server', c.oid, 'insert')
       or has_table_privilege('app_server', c.oid, 'update')
       or has_table_privilege('app_server', c.oid, 'delete'))),
  0::bigint, 'app_server has no table privileges in schema app');
select is(
  (select array_agg(p.proname::text order by p.proname) from pg_proc p
   join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'private' and has_function_privilege('app_server', p.oid, 'execute')),
  array['create_notification'],
  'the only private function app_server can run is create_notification');

-- Tables ----------------------------------------------------------------------
select is(
  (select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'app' and c.relkind = 'r' and not c.relrowsecurity),
  0::bigint, 'RLS is enabled on every table in schema app');
select is(
  (select array_agg(c.relname::text order by c.relname) from pg_class c
   join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'app' and c.relkind = 'r'),
  array['notification_preferences', 'notifications', 'profiles', 'session_devices'],
  'schema app holds exactly the expected tables (new tables need grants and policies on purpose)');
select is(has_schema_privilege('anon', 'app', 'USAGE'), false,
  'anon has no USAGE on schema app');
select is(has_schema_privilege('anon', 'private', 'USAGE'), false,
  'anon has no USAGE on schema private');
select is(
  (select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'app' and c.relkind = 'r'
     and (has_table_privilege('anon', c.oid, 'select')
       or has_table_privilege('service_role', c.oid, 'select'))),
  0::bigint, 'anon and service_role have no table privileges in schema app');
select is(has_table_privilege('authenticated', 'app.session_devices', 'select'), false,
  'authenticated cannot read session_devices directly');
select is(has_table_privilege('authenticated', 'app.profiles', 'insert'), false,
  'authenticated cannot insert profiles');
select is(has_table_privilege('authenticated', 'app.profiles', 'delete'), false,
  'authenticated cannot delete profiles');
select is(has_table_privilege('authenticated', 'app.notifications', 'insert'), false,
  'authenticated cannot insert notifications');

-- Column grants: a user can never write their own role, email or ban fields ---
select is(
  (select array_agg(a.attname::text order by a.attname)
   from pg_attribute a
   where a.attrelid = 'app.profiles'::regclass and a.attnum > 0 and not a.attisdropped
     and has_column_privilege('authenticated', 'app.profiles', a.attname, 'update')),
  array['avatar_path', 'avatar_url', 'name', 'updated_at'],
  'authenticated can update only name, avatar_path, avatar_url and updated_at on profiles');
select is(
  (select array_agg(a.attname::text order by a.attname)
   from pg_attribute a
   where a.attrelid = 'app.notifications'::regclass and a.attnum > 0 and not a.attisdropped
     and has_column_privilege('authenticated', 'app.notifications', a.attname, 'update')),
  array['status'],
  'authenticated can update only status on notifications');

-- Functions in `private` -----------------------------------------------------
select is(
  (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   cross join lateral aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) acl
   where n.nspname = 'private' and acl.grantee = 0 and acl.privilege_type = 'EXECUTE'),
  0::bigint, 'no function in schema private is executable by PUBLIC');
select is(
  (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'private' and has_function_privilege('anon', p.oid, 'execute')),
  0::bigint, 'anon can execute nothing in schema private');
select is(has_function_privilege('authenticated', 'private.create_notification(uuid, text, text, jsonb)', 'execute'), false,
  'authenticated cannot call create_notification');
select is(has_function_privilege('authenticated', 'private.handle_new_user()', 'execute'), false,
  'authenticated cannot call the sign-up trigger function');
select is(has_function_privilege('authenticated', 'private.handle_user_updated()', 'execute'), false,
  'authenticated cannot call the user-update trigger function');
select is(has_function_privilege('authenticated', 'private.session_max_age()', 'execute'), false,
  'authenticated cannot call session_max_age directly');
select is(
  (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'private' and p.prosecdef and not coalesce(p.proconfig, '{}') @> array['search_path=""'] and p.prokind = 'f'),
  0::bigint, 'every SECURITY DEFINER function in private pins an empty search_path');
select is(
  (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'private' and p.proname like 'admin\_%' and not p.prosecdef),
  0::bigint, 'admin functions are SECURITY DEFINER');
select is(
  (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'private' and p.proowner <> 'postgres'::regrole),
  0::bigint, 'functions in private are owned by postgres, not by a broader role');

-- Storage ---------------------------------------------------------------------
select is((select public from storage.buckets where id = 'avatars'), false,
  'the avatars bucket is private');

select * from finish();
rollback;
