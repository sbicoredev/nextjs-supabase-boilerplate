-- Security layer: runtime role, grants, Row Level Security, triggers,
-- privileged functions and Storage policies. See docs/operations/security.md.

-- 1. Runtime role -------------------------------------------------------------
-- The Next.js server logs in as `app_server`, never as `postgres`.
-- NOINHERIT + NOBYPASSRLS means it can do nothing with user data until it runs
-- `set role authenticated` inside a transaction (server/db/client.ts), where
-- RLS applies. A query that forgets to do so fails instead of leaking rows.
-- No password here: set one with `pnpm db:app-password`.
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'app_server') then
    create role app_server login noinherit nobypassrls;
  end if;
end $$;
grant authenticated to app_server;

-- The functions below read and delete Supabase Auth sessions. Fail the
-- migration loudly if this project does not allow that.
do $$
begin
  if not (has_table_privilege('auth.sessions', 'select')
      and has_table_privilege('auth.sessions', 'delete')) then
    raise exception 'role % needs select and delete on auth.sessions', current_user;
  end if;
end $$;

-- 2. Privileged helpers -------------------------------------------------------
-- SECURITY DEFINER functions live in `private`, which the Data API never
-- exposes. Each pins an empty search_path and checks the caller itself.
create schema if not exists private;

-- True only while the JWT's session still exists and the user is not banned.
-- Access tokens stay cryptographically valid until they expire, so this is
-- what makes sign-out, "revoke session" and bans take effect immediately.
create function private.current_session_is_active()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from auth.sessions s
    join auth.users u on u.id = s.user_id
    where s.id = nullif(auth.jwt() ->> 'session_id', '')::uuid
      and s.user_id = auth.uid()
      and (s.not_after is null or s.not_after > now())
      and (u.banned_until is null or u.banned_until <= now())
  )
$$;

create function private.is_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select private.current_session_is_active() and exists (
    select 1 from app.profiles p where p.id = auth.uid() and p.role = 'admin'
  )
$$;

create function private.record_session_device(p_user_agent text, p_ip text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.current_session_is_active() then
    return;
  end if;
  delete from app.session_devices d
  where d.user_id = auth.uid()
    and not exists (select 1 from auth.sessions s where s.id = d.session_id);
  insert into app.session_devices (session_id, user_id, user_agent, ip)
  values ((auth.jwt() ->> 'session_id')::uuid, auth.uid(),
          left(p_user_agent, 500), left(p_ip, 64))
  on conflict (session_id) do update
    set user_agent = excluded.user_agent, ip = excluded.ip;
end $$;

create function private.list_my_sessions()
returns table (id uuid, user_agent text, ip text, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select s.id, d.user_agent, d.ip, s.created_at
  from auth.sessions s
  left join app.session_devices d on d.session_id = s.id
  where s.user_id = auth.uid()
    and private.current_session_is_active()
    and (s.not_after is null or s.not_after > now())
  order by s.created_at desc
$$;

create function private.revoke_my_session(p_session_id uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  removed integer;
begin
  if not private.current_session_is_active() then
    return false;
  end if;
  delete from auth.sessions s
  where s.id = p_session_id and s.user_id = auth.uid();
  get diagnostics removed = row_count;
  return removed > 0;
end $$;

create function private.assert_admin_target(p_user_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin() then
    raise exception 'admin only' using errcode = 'insufficient_privilege';
  end if;
  if p_user_id = auth.uid() then
    raise exception 'cannot target your own account' using errcode = 'insufficient_privilege';
  end if;
end $$;

create function private.admin_set_role(p_user_id uuid, p_role text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.assert_admin_target(p_user_id);
  update app.profiles set role = p_role, updated_at = now() where id = p_user_id;
end $$;

create function private.admin_set_ban_reason(p_user_id uuid, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.assert_admin_target(p_user_id);
  update app.profiles set ban_reason = left(p_reason, 200), updated_at = now()
  where id = p_user_id;
end $$;

create function private.admin_revoke_sessions(p_user_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.assert_admin_target(p_user_id);
  delete from auth.sessions where user_id = p_user_id;
  delete from app.session_devices where user_id = p_user_id;
end $$;

-- Server-only: there is deliberately no way for a signed-in user to call this.
create function private.create_notification(
  p_user_id uuid, p_title text, p_body text, p_actions jsonb default null)
returns uuid language sql security definer set search_path = '' as $$
  insert into app.notifications (user_id, title, body, actions)
  values (p_user_id, p_title, p_body, p_actions)
  returning id
$$;

-- 3. Keep app.profiles in step with auth.users --------------------------------
create function private.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  picture text := new.raw_user_meta_data ->> 'avatar_url';
begin
  insert into app.profiles (id, email, email_verified, name, avatar_url)
  values (
    new.id,
    coalesce(new.email, ''),
    new.email_confirmed_at is not null,
    left(coalesce(
      nullif(new.raw_user_meta_data ->> 'name', ''),
      nullif(new.raw_user_meta_data ->> 'full_name', ''),
      split_part(coalesce(new.email, ''), '@', 1)
    ), 100),
    case when picture like 'https://%' then picture end
  );
  -- A welcome message must never block sign-up.
  begin
    perform private.create_notification(
      new.id,
      'Welcome!',
      'Your account is ready. Review your security and notification settings to get started.',
      '[{"id":"security","label":"Security settings","href":"/dashboard/settings/security","style":"primary"}]'::jsonb
    );
  exception when others then
    raise warning 'welcome notification failed: %', sqlerrm;
  end;
  return new;
end $$;

create function private.handle_user_updated()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update app.profiles
  set email = coalesce(new.email, ''),
      email_verified = new.email_confirmed_at is not null,
      banned_until = new.banned_until, updated_at = now()
  where id = new.id;
  return new;
end $$;

create trigger app_on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

create trigger app_on_auth_user_updated
  after update of email, email_confirmed_at, banned_until on auth.users
  for each row
  when (old.email is distinct from new.email
    or old.email_confirmed_at is distinct from new.email_confirmed_at
    or old.banned_until is distinct from new.banned_until)
  execute function private.handle_user_updated();

-- 4. Grants -------------------------------------------------------------------
-- Functions are executable by everyone by default: take that away first.
revoke all on all functions in schema private from public;

grant usage on schema app, private to authenticated;
grant usage on schema private to app_server;
grant execute on function private.create_notification(uuid, text, text, jsonb) to app_server;
grant execute on function
  private.current_session_is_active(),
  private.is_admin(),
  private.record_session_device(text, text),
  private.list_my_sessions(),
  private.revoke_my_session(uuid),
  private.assert_admin_target(uuid),
  private.admin_set_role(uuid, text),
  private.admin_set_ban_reason(uuid, text),
  private.admin_revoke_sessions(uuid)
to authenticated;

-- Column-level: a user can never write their own role, email or ban fields.
grant select on app.profiles to authenticated;
grant update (name, avatar_path, avatar_url, updated_at) on app.profiles to authenticated;
grant select, delete on app.notifications to authenticated;
grant update (status) on app.notifications to authenticated;
grant select, insert, update on app.notification_preferences to authenticated;

alter table app.profiles
  add constraint profiles_avatar_url_https
  check (avatar_url is null or avatar_url like 'https://%');

-- 5. Row Level Security -------------------------------------------------------
-- `(select ...)` makes Postgres evaluate the check once per statement.
alter table app.profiles enable row level security;
alter table app.notifications enable row level security;
alter table app.notification_preferences enable row level security;
alter table app.session_devices enable row level security; -- no policies: functions only

create policy profiles_select on app.profiles for select to authenticated
  using ((select private.current_session_is_active())
    and (id = (select auth.uid()) or (select private.is_admin())));
create policy profiles_update_own on app.profiles for update to authenticated
  using ((select private.current_session_is_active()) and id = (select auth.uid()))
  with check (id = (select auth.uid()));

create policy notifications_own on app.notifications for all to authenticated
  using ((select private.current_session_is_active()) and user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy notification_preferences_own on app.notification_preferences for all to authenticated
  using ((select private.current_session_is_active()) and user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- 6. Storage: private avatars -------------------------------------------------
-- Object names are `<user id>/<random>.<ext>`.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', false, 2097152, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create policy avatars_select on storage.objects for select to authenticated
  using (bucket_id = 'avatars' and (select private.current_session_is_active())
    and ((storage.foldername(name))[1] = (select auth.uid())::text or (select private.is_admin())));
create policy avatars_insert_own on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (select private.current_session_is_active())
    and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy avatars_delete_own on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (select private.current_session_is_active())
    and (storage.foldername(name))[1] = (select auth.uid())::text);
