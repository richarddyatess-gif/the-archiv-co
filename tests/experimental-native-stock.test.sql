insert into public.native_artwork_drafts (id, title, category) values
  ('f1111111-1111-4111-8111-111111111111', 'Synthetic print', 'print'),
  ('f2222222-2222-4222-8222-222222222222', 'Synthetic original', 'original');
insert into public.native_publications (
  artwork_id, publication_id, title, category, description, medium, dimensions,
  price_pence, quantity, print_editions, image_names
) values (
  'f1111111-1111-4111-8111-111111111111', 'f1111111-1111-4111-8111-222222222222',
  'Synthetic print', 'print', '', '', '', 4500, 3,
  '[{"edition":"standard","edition_type":"open","edition_size":null,"quantity":3,"unframed_price_pence":4500,"framed_price_pence":6500}]',
  array['synthetic.webp']
), (
  'f2222222-2222-4222-8222-222222222222', 'f2222222-2222-4222-8222-333333333333',
  'Synthetic original', 'original', '', '', '', 10000, 1, '[]', array['synthetic-original.webp']
);

set role anon;
do $$
begin
  begin
    perform public.initialize_experimental_native_stock('f1111111-1111-4111-8111-111111111111');
    raise exception 'Anonymous stock initialization must be denied';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.reserve_experimental_native_stock('f3333333-3333-4333-8333-333333333333', '[]');
    raise exception 'Anonymous stock holds must be denied';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

set role authenticated;
do $$
begin
  begin
    perform public.settle_experimental_native_stock('f3333333-3333-4333-8333-333333333333', 'sold');
    raise exception 'Customers must not settle stock holds';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

set role service_role;
select public.initialize_experimental_native_stock('f1111111-1111-4111-8111-111111111111');
select public.initialize_experimental_native_stock('f2222222-2222-4222-8222-222222222222');
select * from public.reserve_experimental_native_stock('f3333333-3333-4333-8333-333333333333',
  '[{"artwork_id":"f1111111-1111-4111-8111-111111111111","variant":"standard-unframed","quantity":1},{"artwork_id":"f1111111-1111-4111-8111-111111111111","variant":"standard-framed","quantity":1}]');
select * from public.reserve_experimental_native_stock('f3333333-3333-4333-8333-333333333333',
  '[{"artwork_id":"f1111111-1111-4111-8111-111111111111","variant":"standard-framed","quantity":1},{"artwork_id":"f1111111-1111-4111-8111-111111111111","variant":"standard-unframed","quantity":1}]');
do $$
begin
  begin
    perform public.reserve_experimental_native_stock('f3333333-3333-4333-8333-333333333333',
      '[{"artwork_id":"f1111111-1111-4111-8111-111111111111","variant":"standard-framed","quantity":2}]');
    raise exception 'A hold identifier cannot be reused for different items';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.reserve_experimental_native_stock('f4444444-4444-4444-8444-444444444444',
      '[{"artwork_id":"f1111111-1111-4111-8111-111111111111","variant":"standard-framed","quantity":2}]');
    raise exception 'Framing options must share edition stock';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.reserve_experimental_native_stock('f5555555-5555-4555-8555-555555555555',
      '[{"artwork_id":"f2222222-2222-4222-8222-222222222222","variant":"product","quantity":2}]');
    raise exception 'An original must not be oversold';
  exception when invalid_parameter_value then null;
  end;
end $$;
reset role;

do $$
begin
  if not exists (select 1 from public.native_stock_holds
    where id = 'f3333333-3333-4333-8333-333333333333' and status = 'held'
      and expires_at - created_at = interval '30 minutes') then
    raise exception 'Hold should have a 30-minute deadline';
  end if;
  if (select count(*) from public.native_stock_hold_items where hold_id = 'f3333333-3333-4333-8333-333333333333') <> 2
    or not exists (select 1 from public.native_stock_hold_items
      where hold_id = 'f3333333-3333-4333-8333-333333333333' and variant = 'standard-framed' and unit_price_pence = 6500) then
    raise exception 'Hold must retain server-side prices exactly once';
  end if;
end $$;

set role service_role;
select public.settle_experimental_native_stock('f3333333-3333-4333-8333-333333333333', 'sold');
select public.settle_experimental_native_stock('f3333333-3333-4333-8333-333333333333', 'sold');
reset role;
update public.native_publications
set print_editions = jsonb_set(print_editions, '{0,quantity}', '3'::jsonb)
where artwork_id = 'f1111111-1111-4111-8111-111111111111';
set role service_role;
select public.initialize_experimental_native_stock('f1111111-1111-4111-8111-111111111111');
select * from public.reserve_experimental_native_stock('f6666666-6666-4666-8666-666666666666',
  '[{"artwork_id":"f1111111-1111-4111-8111-111111111111","variant":"standard-framed","quantity":1}]');
select public.settle_experimental_native_stock('f6666666-6666-4666-8666-666666666666', 'released');
select * from public.reserve_experimental_native_stock('f7777777-7777-4777-8777-777777777777',
  '[{"artwork_id":"f1111111-1111-4111-8111-111111111111","variant":"standard-unframed","quantity":1}]');
reset role;
update public.native_stock_holds
  set created_at = clock_timestamp() - interval '1 hour', expires_at = clock_timestamp() - interval '30 minutes'
  where id = 'f7777777-7777-4777-8777-777777777777';
set role service_role;
do $$
begin
  begin
    perform public.settle_experimental_native_stock('f6666666-6666-4666-8666-666666666666', 'sold');
    raise exception 'A released hold cannot later be sold';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.reserve_experimental_native_stock('f8888888-8888-4888-8888-888888888888',
      '[{"artwork_id":"f1111111-1111-4111-8111-111111111111","variant":"standard-unframed","quantity":1}]');
    raise exception 'An expired hold must not be released without reconciliation';
  exception when invalid_parameter_value then null;
  end;
end $$;
reset role;
do $$
begin
  if (select on_hand from public.native_stock_balances where artwork_id = 'f1111111-1111-4111-8111-111111111111' and stock_key = 'standard') <> 1 then
    raise exception 'Retrying initialization or settlement must not restore or double-deduct stock';
  end if;
end $$;
