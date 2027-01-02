insert into public.shipping_rates (id, region, name, price_pence, enabled) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'uk', 'Synthetic enabled', 550, true),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'international', 'Synthetic disabled', 1200, false);

set role anon;
do $$
begin
  if not exists (select 1 from public.list_public_shipping_options()
    where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' and price_pence = 550) then
    raise exception 'Enabled delivery options should be visible';
  end if;
  if exists (select 1 from public.list_public_shipping_options()
    where id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb') then
    raise exception 'Disabled delivery options must not be visible';
  end if;
  begin
    perform * from public.shipping_rates;
    raise exception 'Direct access to shipping settings must remain denied';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
