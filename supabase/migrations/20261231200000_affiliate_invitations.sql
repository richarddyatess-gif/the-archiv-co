create table public.affiliate_invitations (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  invited_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '7 days'),
  revoked_at timestamptz,
  accepted_at timestamptz,
  accepted_by uuid references auth.users (id) on delete set null,
  check (email = lower(btrim(email)) and length(email) between 3 and 254),
  check (accepted_at is null or revoked_at is null)
);

create unique index affiliate_invitations_one_pending_email
  on public.affiliate_invitations (email)
  where accepted_at is null and revoked_at is null;

create table public.affiliate_partners (
  user_id uuid primary key references auth.users (id) on delete cascade,
  invitation_id uuid not null unique references public.affiliate_invitations (id),
  created_at timestamptz not null default now()
);

alter table public.affiliate_invitations enable row level security;
alter table public.affiliate_partners enable row level security;
revoke all on public.affiliate_invitations from public, anon, authenticated;
revoke all on public.affiliate_partners from public, anon, authenticated;
grant select (user_id) on public.affiliate_partners to authenticated;

create policy "Partners can read their own access"
on public.affiliate_partners for select to authenticated
using ((select auth.uid()) = user_id);

create function public.create_affiliate_invitation(p_email text)
returns table (invitation_id uuid, recipient_email text, expires_at timestamptz)
language plpgsql security definer set search_path = ''
as $$
declare
  normalized_email text := lower(btrim(p_email));
  invitation public.affiliate_invitations%rowtype;
begin
  if auth.uid() is null or not exists (
    select 1 from public.business_administrators a where a.user_id = auth.uid()
  ) then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;
  if normalized_email is null or length(normalized_email) not between 3 and 254
    or normalized_email !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$' then
    raise exception 'Invalid email address' using errcode = '22023';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(normalized_email, 0));
  update public.affiliate_invitations i set revoked_at = now()
    where i.email = normalized_email and i.accepted_at is null
      and i.revoked_at is null and i.expires_at <= now();

  select i.* into invitation from public.affiliate_invitations i
    where i.email = normalized_email and i.accepted_at is null and i.revoked_at is null
    for update;
  if exists (
    select 1 from public.affiliate_partners p
    join auth.users u on u.id = p.user_id
    where lower(u.email) = normalized_email
  ) then
    raise exception 'This account is already an affiliate' using errcode = '23505';
  end if;
  if invitation.id is null then
    insert into public.affiliate_invitations (email, invited_by)
      values (normalized_email, auth.uid()) returning * into invitation;
  end if;

  return query select invitation.id, invitation.email, invitation.expires_at;
end;
$$;

create function public.get_affiliate_invitation(p_invitation_id uuid)
returns table (invitation_id uuid, expires_at timestamptz, status text)
language sql security definer set search_path = ''
as $$
  select i.id, i.expires_at,
    case
      when i.accepted_by = auth.uid() then 'accepted'
      when i.accepted_at is not null or i.revoked_at is not null or i.expires_at <= now() then 'unavailable'
      else 'pending'
    end
  from public.affiliate_invitations i
  join auth.users u on u.id = auth.uid()
  where i.id = p_invitation_id and u.email_confirmed_at is not null
    and lower(u.email) = i.email
$$;

create function public.accept_affiliate_invitation(p_invitation_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  invitation public.affiliate_invitations%rowtype;
begin
  select i.* into invitation
    from public.affiliate_invitations i
    join auth.users u on u.id = auth.uid()
    where i.id = p_invitation_id and u.email_confirmed_at is not null
      and lower(u.email) = i.email
    for update of i;

  if not found then
    raise exception 'Invitation unavailable' using errcode = '42501';
  end if;
  if invitation.accepted_by = auth.uid() then
    return;
  end if;
  if invitation.accepted_at is not null or invitation.revoked_at is not null
    or invitation.expires_at <= now() then
    raise exception 'Invitation unavailable' using errcode = '42501';
  end if;

  insert into public.affiliate_partners (user_id, invitation_id)
    values (auth.uid(), invitation.id);
  update public.affiliate_invitations set accepted_at = now(), accepted_by = auth.uid()
    where id = invitation.id;
end;
$$;

create function public.list_affiliate_invitations()
returns table (invitation_id uuid, recipient_email text, expires_at timestamptz, status text)
language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null or not exists (
    select 1 from public.business_administrators a where a.user_id = auth.uid()
  ) then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;
  return query
    select i.id, i.email, i.expires_at,
      case
        when i.accepted_at is not null then 'accepted'
        when i.revoked_at is not null and i.revoked_at < i.expires_at then 'revoked'
        when i.expires_at <= now() then 'expired'
        when i.revoked_at is not null then 'revoked'
        else 'pending'
      end
    from public.affiliate_invitations i order by i.created_at desc limit 100;
end;
$$;

create function public.revoke_affiliate_invitation(p_invitation_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null or not exists (
    select 1 from public.business_administrators a where a.user_id = auth.uid()
  ) then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;
  update public.affiliate_invitations i set revoked_at = now()
    where i.id = p_invitation_id and i.accepted_at is null and i.revoked_at is null;
  if not found then
    raise exception 'Invitation cannot be revoked' using errcode = '22023';
  end if;
end;
$$;

revoke all on function public.create_affiliate_invitation(text) from public, anon, authenticated;
revoke all on function public.get_affiliate_invitation(uuid) from public, anon, authenticated;
revoke all on function public.accept_affiliate_invitation(uuid) from public, anon, authenticated;
revoke all on function public.list_affiliate_invitations() from public, anon, authenticated;
revoke all on function public.revoke_affiliate_invitation(uuid) from public, anon, authenticated;
grant execute on function public.create_affiliate_invitation(text) to authenticated;
grant execute on function public.get_affiliate_invitation(uuid) to authenticated;
grant execute on function public.accept_affiliate_invitation(uuid) to authenticated;
grant execute on function public.list_affiliate_invitations() to authenticated;
grant execute on function public.revoke_affiliate_invitation(uuid) to authenticated;
