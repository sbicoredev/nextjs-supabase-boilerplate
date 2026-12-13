-- Session lifetime. Supabase sessions never expire on their own (the time-box
-- setting is a paid-plan feature and, per the docs, rows can outlive it), so the
-- database enforces an absolute limit itself. Every RLS policy, Storage policy
-- and admin function already goes through private.current_session_is_active(),
-- so one change here covers all of them. See docs/operations/security.md.

-- The one place the limit is defined. Change it with a new migration, and keep
-- `auth.sessions.timebox` in supabase/config.jsonc and the dashboard in step.
create function private.session_max_age()
returns interval language sql immutable set search_path = '' as $$
  select interval '7 days'
$$;

-- True only while the JWT's session still exists, is younger than
-- session_max_age(), and the user is not banned. Access tokens stay
-- cryptographically valid until they expire, so this is what makes sign-out,
-- "revoke session", bans and the lifetime limit take effect immediately.
create or replace function private.current_session_is_active()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from auth.sessions s
    join auth.users u on u.id = s.user_id
    where s.id = nullif(auth.jwt() ->> 'session_id', '')::uuid
      and s.user_id = auth.uid()
      and (s.not_after is null or s.not_after > now())
      and s.created_at > now() - private.session_max_age()
      and (u.banned_until is null or u.banned_until <= now())
  )
$$;

-- Deletes the caller's own session row when it is past the limit, so the
-- refresh token dies with it (refresh tokens cascade from the session).
-- Returns true when a row was removed. Harmless for any other session: it only
-- ever touches the caller's session and only once that is expired.
create function private.expire_current_session()
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  removed integer;
begin
  delete from auth.sessions s
  where s.id = nullif(auth.jwt() ->> 'session_id', '')::uuid
    and s.user_id = auth.uid()
    and s.created_at <= now() - private.session_max_age();
  get diagnostics removed = row_count;
  return removed > 0;
end $$;

-- Expired sessions are hidden from the sessions screen, and the caller's own
-- expired rows are purged whenever a new session is recorded.
create or replace function private.record_session_device(p_user_agent text, p_ip text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.current_session_is_active() then
    return;
  end if;
  delete from auth.sessions s
  where s.user_id = auth.uid()
    and s.created_at <= now() - private.session_max_age();
  delete from app.session_devices d
  where d.user_id = auth.uid()
    and not exists (select 1 from auth.sessions s where s.id = d.session_id);
  insert into app.session_devices (session_id, user_id, user_agent, ip)
  values ((auth.jwt() ->> 'session_id')::uuid, auth.uid(),
          left(p_user_agent, 500), left(p_ip, 64))
  on conflict (session_id) do update
    set user_agent = excluded.user_agent, ip = excluded.ip;
end $$;

create or replace function private.list_my_sessions()
returns table (id uuid, user_agent text, ip text, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select s.id, d.user_agent, d.ip, s.created_at
  from auth.sessions s
  left join app.session_devices d on d.session_id = s.id
  where s.user_id = auth.uid()
    and private.current_session_is_active()
    and (s.not_after is null or s.not_after > now())
    and s.created_at > now() - private.session_max_age()
  order by s.created_at desc
$$;

-- Same rule as the rest of `private`: nobody gets EXECUTE by default.
revoke all on function private.session_max_age() from public;
revoke all on function private.expire_current_session() from public;
grant execute on function private.expire_current_session() to authenticated;
-- session_max_age() is called by SECURITY DEFINER functions only.
