insert into public.native_artwork_drafts (id, title, category) values
  ('d1111111-1111-4111-8111-111111111111', 'Synthetic sculpture', 'sculpture');
insert into public.native_publications (
  artwork_id, publication_id, title, category, description, medium, dimensions,
  price_pence, quantity, print_editions, image_names
) values (
  'd1111111-1111-4111-8111-111111111111', 'd2222222-2222-4222-8222-222222222222',
  'Synthetic sculpture', 'sculpture', '', '', '', 4500, 3, '[]', array['synthetic.webp']
);
insert into public.shipping_rates (id, region, name, price_pence, enabled) values
  ('d3333333-3333-4333-8333-333333333333', 'uk', 'Synthetic delivery', 550, true),
  ('d4444444-4444-4444-8444-444444444444', 'international', 'Disabled delivery', 1500, false);

set role anon;
do $$
begin
  begin
    perform public.create_experimental_test_order('d5555555-5555-4555-8555-555555555555', repeat('a', 64), '[]',
      'uk', 'd3333333-3333-4333-8333-333333333333', '{}');
    raise exception 'Anonymous clients must not call test order functions';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

set role service_role;
select public.initialize_experimental_native_stock('d1111111-1111-4111-8111-111111111111');
select * from public.reserve_experimental_native_stock('d6666666-6666-4666-8666-666666666666',
  '[{"artwork_id":"d1111111-1111-4111-8111-111111111111","variant":"product","quantity":1}]');
do $$
begin
  begin
    perform public.create_experimental_test_order('d6666666-6666-4666-8666-666666666666', repeat('a', 64),
      '[{"artwork_id":"d1111111-1111-4111-8111-111111111111","variant":"product","quantity":1}]',
      'uk', 'd3333333-3333-4333-8333-333333333333', '{"lines":[]}');
    raise exception 'An existing unrelated hold must not be adopted as an order';
  exception when invalid_parameter_value then null;
  end;
end $$;
select public.settle_experimental_native_stock('d6666666-6666-4666-8666-666666666666', 'released');
do $$
declare
  result jsonb;
  reviewed jsonb := '{"lines":[{"artworkId":"d1111111-1111-4111-8111-111111111111","variant":"product","title":"Synthetic sculpture","quantity":2,"unitPrice":4500}],"shippingName":"Synthetic delivery","shippingPrice":550,"subtotal":"9000","total":"9550"}';
  changed jsonb;
begin
  begin
    perform public.create_experimental_test_order('d5555555-5555-4555-8555-555555555555', repeat('a', 64),
      '[{"artwork_id":"d1111111-1111-4111-8111-111111111111","variant":"product","quantity":2}]',
      'international', 'd4444444-4444-4444-8444-444444444444', reviewed);
    raise exception 'Disabled delivery must not create an order';
  exception when invalid_parameter_value then null;
  end;
  if not exists (select 1 from public.get_experimental_native_stock('d1111111-1111-4111-8111-111111111111', 'product')
    where held = 0 and available = 3) then
    raise exception 'Rejected delivery must not reserve stock';
  end if;
  for changed in select unnest(array[
    jsonb_set(reviewed, '{lines,0,unitPrice}', '4400'),
    jsonb_set(reviewed, '{lines,0,title}', '"Previous title"'),
    jsonb_set(reviewed, '{lines,0,variant}', '"standard-unframed"'),
    jsonb_set(reviewed, '{lines,0,quantity}', '1'),
    jsonb_set(reviewed, '{shippingPrice}', '500'),
    jsonb_set(reviewed, '{shippingName}', '"Previous delivery"'),
    jsonb_set(reviewed, '{subtotal}', '"8900"'),
    jsonb_set(reviewed, '{total}', '"9500"')
  ]) loop
    begin
      perform public.create_experimental_test_order('d5555555-5555-4555-8555-555555555555', repeat('a', 64),
        '[{"artwork_id":"d1111111-1111-4111-8111-111111111111","variant":"product","quantity":2}]',
        'uk', 'd3333333-3333-4333-8333-333333333333', changed);
      raise exception 'A changed quote must not create an order';
    exception when serialization_failure then null;
    end;
    if not exists (select 1 from public.get_experimental_native_stock('d1111111-1111-4111-8111-111111111111', 'product')
      where held = 0 and available = 3) then
      raise exception 'A changed quote must not leave stock held';
    end if;
  end loop;
  result := public.create_experimental_test_order('d5555555-5555-4555-8555-555555555555', repeat('a', 64),
    '[{"artwork_id":"d1111111-1111-4111-8111-111111111111","variant":"product","quantity":2,"price":1}]',
    'uk', 'd3333333-3333-4333-8333-333333333333', reviewed);
  if result->>'subtotal' <> '9000' or result->>'total' <> '9550' or result->>'status' <> 'held'
    or result->'lines'->0->>'unitPrice' <> '4500' then
    raise exception 'Test order must use server-side prices and delivery';
  end if;
  begin
    perform public.create_experimental_test_order('d5555555-5555-4555-8555-555555555555', repeat('a', 64),
      '[{"artwork_id":"d1111111-1111-4111-8111-111111111111","variant":"product","quantity":2}]',
      'uk', 'd3333333-3333-4333-8333-333333333333', jsonb_set(reviewed, '{total}', '"9500"'));
    raise exception 'A retry cannot change the reviewed quote';
  exception when serialization_failure then null;
  end;
  if not exists (select 1 from public.get_experimental_native_stock('d1111111-1111-4111-8111-111111111111', 'product')
    where held = 2 and available = 1) then
    raise exception 'A rejected retry must not release an existing hold';
  end if;
  begin
    perform public.get_experimental_test_order('d5555555-5555-4555-8555-555555555555', repeat('b', 64));
    raise exception 'Another browser must not read the order';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.create_experimental_test_order('d5555555-5555-4555-8555-555555555555', repeat('b', 64),
      '[{"artwork_id":"d1111111-1111-4111-8111-111111111111","variant":"product","quantity":2}]',
      'uk', 'd3333333-3333-4333-8333-333333333333', reviewed);
    raise exception 'Another browser must not retry the order';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.settle_experimental_test_order('d5555555-5555-4555-8555-555555555555', repeat('b', 64), 'released');
    raise exception 'Another browser must not settle the order';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.create_experimental_test_order('d5555555-5555-4555-8555-555555555555', repeat('a', 64),
      '[{"artwork_id":"d1111111-1111-4111-8111-111111111111","variant":"product","quantity":1}]',
      'uk', 'd3333333-3333-4333-8333-333333333333', reviewed);
    raise exception 'A retry cannot change order items';
  exception when invalid_parameter_value then null;
  end;
end $$;
reset role;
update public.shipping_rates set price_pence = 750, enabled = false
where id = 'd3333333-3333-4333-8333-333333333333';
update public.native_publications set price_pence = 6000
where artwork_id = 'd1111111-1111-4111-8111-111111111111';
set role service_role;
do $$
declare
  result jsonb;
  reviewed jsonb := '{"lines":[{"artworkId":"d1111111-1111-4111-8111-111111111111","variant":"product","title":"Synthetic sculpture","quantity":2,"unitPrice":4500}],"shippingName":"Synthetic delivery","shippingPrice":550,"subtotal":"9000","total":"9550"}';
begin
  result := public.create_experimental_test_order('d5555555-5555-4555-8555-555555555555', repeat('a', 64),
    '[{"artwork_id":"d1111111-1111-4111-8111-111111111111","variant":"product","quantity":2}]',
    'uk', 'd3333333-3333-4333-8333-333333333333', reviewed);
  if result->>'total' <> '9550' then raise exception 'Retry must preserve the order price'; end if;
  result := public.settle_experimental_test_order('d5555555-5555-4555-8555-555555555555', repeat('a', 64), 'sold');
  result := public.settle_experimental_test_order('d5555555-5555-4555-8555-555555555555', repeat('a', 64), 'sold');
  if result->>'status' <> 'sold' then raise exception 'Simulated sale should be idempotent'; end if;
  begin
    perform public.settle_experimental_test_order('d5555555-5555-4555-8555-555555555555', repeat('a', 64), 'released');
    raise exception 'A simulated sale cannot also be released';
  exception when invalid_parameter_value then null;
  end;
  if not exists (select 1 from public.get_experimental_native_stock('d1111111-1111-4111-8111-111111111111', 'product')
    where on_hand = 1 and held = 0 and sold_quantity = 2) then
    raise exception 'Simulated sale must deduct held stock only once';
  end if;
end $$;
reset role;
