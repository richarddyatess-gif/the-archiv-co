update auth.users set email = 'admin@example.test', email_confirmed_at = now()
  where id = '11111111-1111-1111-1111-111111111111';
update auth.users set email = 'customer@example.test', email_confirmed_at = now()
  where id = '33333333-3333-3333-3333-333333333333';
insert into auth.users (id, email, email_confirmed_at) values
  ('44444444-4444-4444-4444-444444444444', 'other@example.test', now()),
  ('55555555-5555-5555-5555-555555555555', 'unconfirmed@example.test', null);

set role authenticated;
set request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';
do $$
declare first_id uuid; second_id uuid; expiry timestamptz;
begin
  select invitation_id, expires_at into first_id, expiry
    from public.create_affiliate_invitation(' Customer@example.test ');
  select invitation_id into second_id
    from public.create_affiliate_invitation('customer@example.test');
  if first_id is null or first_id <> second_id or expiry <> now() + interval '7 days' then
    raise exception 'Invitations must be reusable and expire after seven days';
  end if;
  perform set_config('test.invitation', first_id::text, false);
  select invitation_id into second_id from public.create_affiliate_invitation('unconfirmed@example.test');
  perform set_config('test.unconfirmed_invitation', second_id::text, false);
  select invitation_id into second_id from public.create_affiliate_invitation('other@example.test');
  perform set_config('test.revocable_invitation', second_id::text, false);
  if (select count(*) from public.list_affiliate_invitations()) <> 3 then
    raise exception 'Administrators must be able to review invitations';
  end if;
end $$;

set request.jwt.claim.sub = '44444444-4444-4444-4444-444444444444';
do $$
begin
  begin
    perform public.create_affiliate_invitation('someone@example.test');
    raise exception 'Customers must not create invitations';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.list_affiliate_invitations();
    raise exception 'Customers must not list invitations';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.revoke_affiliate_invitation(current_setting('test.revocable_invitation')::uuid);
    raise exception 'Customers must not revoke invitations';
  exception when insufficient_privilege then null;
  end;
  if exists (select 1 from public.get_affiliate_invitation(current_setting('test.invitation')::uuid)) then
    raise exception 'Another customer must not see an invitation';
  end if;
  begin
    perform public.accept_affiliate_invitation(current_setting('test.invitation')::uuid);
    raise exception 'Another customer must not accept an invitation';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.affiliate_partners (user_id, invitation_id)
      values (auth.uid(), current_setting('test.invitation')::uuid);
    raise exception 'Customers must not grant themselves affiliate access';
  exception when insufficient_privilege then null;
  end;
end $$;

set request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';
do $$
declare replacement uuid;
begin
  perform public.revoke_affiliate_invitation(current_setting('test.revocable_invitation')::uuid);
  select invitation_id into replacement from public.create_affiliate_invitation('other@example.test');
  if replacement = current_setting('test.revocable_invitation')::uuid then
    raise exception 'A revoked invitation must not be reused';
  end if;
end $$;

set request.jwt.claim.sub = '44444444-4444-4444-4444-444444444444';
do $$
begin
  if (select status from public.get_affiliate_invitation(current_setting('test.revocable_invitation')::uuid)) <> 'unavailable' then
    raise exception 'A revoked invitation must be unavailable';
  end if;
  begin
    perform public.accept_affiliate_invitation(current_setting('test.revocable_invitation')::uuid);
    raise exception 'A revoked invitation must not be accepted';
  exception when insufficient_privilege then null;
  end;
end $$;

set request.jwt.claim.sub = '55555555-5555-5555-5555-555555555555';
do $$
begin
  if exists (select 1 from public.get_affiliate_invitation(current_setting('test.unconfirmed_invitation')::uuid)) then
    raise exception 'An unconfirmed email must not see an invitation';
  end if;
  begin
    perform public.accept_affiliate_invitation(current_setting('test.unconfirmed_invitation')::uuid);
    raise exception 'An unconfirmed email must not accept an invitation';
  exception when insufficient_privilege then null;
  end;
end $$;

set request.jwt.claim.sub = '33333333-3333-3333-3333-333333333333';
do $$
begin
  if (select status from public.get_affiliate_invitation(current_setting('test.invitation')::uuid)) <> 'pending' then
    raise exception 'The invited customer must see a pending invitation';
  end if;
  perform public.accept_affiliate_invitation(current_setting('test.invitation')::uuid);
  perform public.accept_affiliate_invitation(current_setting('test.invitation')::uuid);
  if (select status from public.get_affiliate_invitation(current_setting('test.invitation')::uuid)) <> 'accepted'
    or (select count(*) from public.affiliate_partners) <> 1 then
    raise exception 'Acceptance must grant access once and be retryable';
  end if;
end $$;

set request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';
do $$
begin
  begin
    perform public.create_affiliate_invitation('customer@example.test');
    raise exception 'An active partner must not receive another pending invitation';
  exception when unique_violation then null;
  end;
end $$;

reset role;
update public.affiliate_invitations set expires_at = now() - interval '1 second'
  where id = current_setting('test.unconfirmed_invitation')::uuid;
update auth.users set email_confirmed_at = now()
  where id = '55555555-5555-5555-5555-555555555555';
set role authenticated;
set request.jwt.claim.sub = '55555555-5555-5555-5555-555555555555';
do $$
begin
  if (select status from public.get_affiliate_invitation(current_setting('test.unconfirmed_invitation')::uuid)) <> 'unavailable' then
    raise exception 'Expired invitations must be unavailable';
  end if;
  begin
    perform public.accept_affiliate_invitation(current_setting('test.unconfirmed_invitation')::uuid);
    raise exception 'Expired invitations must not be accepted';
  exception when insufficient_privilege then null;
  end;
end $$;

set request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';
do $$
declare replacement uuid;
begin
  select invitation_id into replacement from public.create_affiliate_invitation('unconfirmed@example.test');
  if replacement = current_setting('test.unconfirmed_invitation')::uuid then
    raise exception 'An expired invitation must not be reused';
  end if;
  if not exists (
    select 1 from public.list_affiliate_invitations()
    where invitation_id = current_setting('test.unconfirmed_invitation')::uuid and status = 'expired'
  ) then
    raise exception 'Reinviting must preserve the expired status';
  end if;
end $$;

reset role;
set role anon;
do $$
begin
  begin
    perform public.get_affiliate_invitation(current_setting('test.invitation')::uuid);
    raise exception 'Anonymous users must not inspect invitations';
  exception when insufficient_privilege then null;
  end;
end $$;
