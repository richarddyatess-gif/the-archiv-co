insert into auth.users (id) values
  ('11111111-1111-1111-1111-111111111111'),
  ('22222222-2222-2222-2222-222222222222'),
  ('33333333-3333-3333-3333-333333333333');
insert into public.business_administrators (user_id) values
  ('11111111-1111-1111-1111-111111111111'),
  ('22222222-2222-2222-2222-222222222222');

set role authenticated;
set request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';
do $$
begin
  if (select count(*) from public.business_administrators) <> 1
    or not exists (select 1 from public.business_administrators where user_id = auth.uid()) then
    raise exception 'An administrator must see only their own access';
  end if;
  begin
    insert into public.business_administrators (user_id)
    values ('33333333-3333-3333-3333-333333333333');
    raise exception 'Authenticated users must not grant administrator access';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.business_administrators set user_id = '33333333-3333-3333-3333-333333333333'
    where user_id = auth.uid();
    raise exception 'Authenticated users must not alter administrator access';
  exception when insufficient_privilege then null;
  end;
  begin
    perform created_at from public.business_administrators;
    raise exception 'Unnecessary administrator details must not be readable';
  exception when insufficient_privilege then null;
  end;
  begin
    delete from public.business_administrators where user_id = auth.uid();
    raise exception 'Authenticated users must not revoke administrator access';
  exception when insufficient_privilege then null;
  end;
end $$;

set request.jwt.claim.sub = '33333333-3333-3333-3333-333333333333';
do $$
begin
  if exists (select 1 from public.business_administrators) then
    raise exception 'A customer must not see administrator records';
  end if;
end $$;

reset role;
set role anon;
do $$
begin
  begin
    perform user_id from public.business_administrators;
    raise exception 'Anonymous users must not read administrator records';
  exception when insufficient_privilege then null;
  end;
end $$;
