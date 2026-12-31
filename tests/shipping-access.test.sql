insert into auth.users (id) values
  ('11111111-1111-1111-1111-111111111111'),
  ('33333333-3333-3333-3333-333333333333');
insert into public.business_administrators (user_id)
  values ('11111111-1111-1111-1111-111111111111');

set role authenticated;
set request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';
do $$
declare rate_id uuid;
begin
  perform public.save_shipping_rate(null, 'uk', ' Standard ', 500, true, 0);
  perform public.save_shipping_rate(null, 'international', 'Standard', 0, true, 0);
  select id into rate_id from public.list_shipping_rates()
    where region = 'uk' and name = 'Standard' and price_pence = 500 and revision = 1;
  if rate_id is null or (select count(*) from public.list_shipping_rates()) <> 2 then
    raise exception 'Administrators must be able to save UK and international options';
  end if;
  if not exists (
    select 1 from public.list_shipping_rates() where region = 'international' and price_pence = 0
  ) then
    raise exception 'A free shipping option must be allowed';
  end if;
  perform public.save_shipping_rate(rate_id, 'uk', 'Standard', 650, false, 1);
  begin
    perform public.save_shipping_rate(rate_id, 'uk', 'Standard', 100, true, 1);
    raise exception 'Stale edits must not be accepted';
  exception when serialization_failure then null;
  end;
  if not exists (
    select 1 from public.list_shipping_rates()
    where id = rate_id and price_pence = 650 and not enabled and revision = 2
  ) then
    raise exception 'The latest shipping option must be preserved';
  end if;
  begin
    perform public.save_shipping_rate(null, 'uk', 'standard', 500, true, 0);
    raise exception 'Duplicate names in the same region must be rejected';
  exception when unique_violation then null;
  end;
  begin
    perform public.save_shipping_rate(null, 'invalid', 'Standard', 500, true, 0);
    raise exception 'Invalid regions must be rejected';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.save_shipping_rate(null, 'uk', 'Courier', -1, true, 0);
    raise exception 'Negative shipping prices must be rejected';
  exception when invalid_parameter_value then null;
  end;
  begin
    update public.shipping_rates set price_pence = 1;
    raise exception 'Administrators must use validated functions';
  exception when insufficient_privilege then null;
  end;
end $$;

set request.jwt.claim.sub = '33333333-3333-3333-3333-333333333333';
do $$
begin
  begin
    perform public.list_shipping_rates();
    raise exception 'Customers must not list private shipping settings';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.save_shipping_rate(null, 'uk', 'Courier', 1, true, 0);
    raise exception 'Customers must not modify shipping settings';
  exception when insufficient_privilege then null;
  end;
  begin
    perform id from public.shipping_rates;
    raise exception 'Customers must not read shipping settings directly';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

set role anon;
do $$
begin
  begin
    perform public.list_shipping_rates();
    raise exception 'Anonymous users must not list shipping settings';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.save_shipping_rate(null, 'uk', 'Courier', 1, true, 0);
    raise exception 'Anonymous users must not modify shipping settings';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
