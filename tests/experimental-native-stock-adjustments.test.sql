insert into public.native_artwork_drafts (id, title, category) values
  ('e1111111-1111-4111-8111-111111111111', 'Synthetic limited print', 'print'),
  ('e2222222-2222-4222-8222-222222222222', 'Synthetic original', 'original');
insert into public.native_publications (
  artwork_id, publication_id, title, category, description, medium, dimensions,
  price_pence, quantity, print_editions, image_names
) values (
  'e1111111-1111-4111-8111-111111111111', 'e1111111-1111-4111-8111-222222222222',
  'Synthetic limited print', 'print', '', '', '', 4500, 3,
  '[{"edition":"standard","edition_type":"limited","edition_size":3,"quantity":3,"unframed_price_pence":4500,"framed_price_pence":6500}]',
  array['synthetic.webp']
), (
  'e2222222-2222-4222-8222-222222222222', 'e2222222-2222-4222-8222-333333333333',
  'Synthetic original', 'original', '', '', '', 10000, 1, '[]', array['synthetic-original.webp']
);

set role authenticated;
do $$
begin
  begin
    perform public.get_experimental_native_stock('e1111111-1111-4111-8111-111111111111', 'standard');
    raise exception 'Customers must not read private stock balances';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.adjust_experimental_native_stock('e1111111-1111-4111-8111-111111111111', 'standard', 1, 1);
    raise exception 'Customers must not adjust stock';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.list_experimental_native_stock();
    raise exception 'Customers must not list private stock';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.adjust_experimental_published_stock('e1111111-1111-4111-8111-111111111111',
      'e1111111-1111-4111-8111-222222222222', 'standard', 1, 1);
    raise exception 'Customers must not adjust published stock';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

set role service_role;
select public.initialize_experimental_published_stock('e1111111-1111-4111-8111-111111111111', 'e1111111-1111-4111-8111-222222222222');
select public.initialize_experimental_native_stock('e2222222-2222-4222-8222-222222222222');
select * from public.reserve_experimental_native_stock('e3333333-3333-4333-8333-333333333333',
  '[{"artwork_id":"e1111111-1111-4111-8111-111111111111","variant":"standard-framed","quantity":2}]');
do $$
begin
  if not exists (
    select 1 from public.get_experimental_native_stock('e1111111-1111-4111-8111-111111111111', 'standard')
    where on_hand = 3 and held = 2 and available = 1 and sold_quantity = 0 and sale_limit = 3 and revision = 1
  ) then raise exception 'Stock summary must distinguish held stock from available stock'; end if;
  if not exists (
    select 1 from public.list_experimental_native_stock()
    where artwork_id = 'e1111111-1111-4111-8111-111111111111' and stock_key = 'standard'
      and held = 2 and available = 1 and sold_quantity = '0'
  ) then raise exception 'Stock list must reflect held stock'; end if;
  begin
    perform public.initialize_experimental_published_stock('e1111111-1111-4111-8111-111111111111',
      'e1111111-1111-4111-8111-999999999999');
    raise exception 'A stale publication must not initialize stock';
  exception when serialization_failure then null;
  end;
  begin
    perform public.adjust_experimental_native_stock('e1111111-1111-4111-8111-111111111111', 'standard', 1, 1);
    raise exception 'Adjustment cannot remove held stock';
  exception when invalid_parameter_value then null;
  end;
end $$;
select public.adjust_experimental_published_stock('e1111111-1111-4111-8111-111111111111',
  'e1111111-1111-4111-8111-222222222222', 'standard', 3, 1);
do $$
begin
  begin
    perform public.adjust_experimental_native_stock('e1111111-1111-4111-8111-111111111111', 'standard', 3, 1);
    raise exception 'Stale adjustment must be rejected';
  exception when serialization_failure then null;
  end;
end $$;
select public.settle_experimental_native_stock('e3333333-3333-4333-8333-333333333333', 'sold');
do $$
begin
  if not exists (
    select 1 from public.get_experimental_native_stock('e1111111-1111-4111-8111-111111111111', 'standard')
    where on_hand = 1 and held = 0 and available = 1 and sold_quantity = 2 and revision = 3
  ) then raise exception 'A sale must update stock, sales and revision together'; end if;
  begin
    perform public.adjust_experimental_native_stock('e1111111-1111-4111-8111-111111111111', 'standard', 3, 2);
    raise exception 'A sale must invalidate an earlier stock revision';
  exception when serialization_failure then null;
  end;
  begin
    perform public.adjust_experimental_native_stock('e1111111-1111-4111-8111-111111111111', 'standard', 2, 3);
    raise exception 'Adjustment must respect the total limited edition size';
  exception when invalid_parameter_value then null;
  end;
end $$;
select public.adjust_experimental_native_stock('e1111111-1111-4111-8111-111111111111', 'standard', 0, 3);
select public.adjust_experimental_native_stock('e1111111-1111-4111-8111-111111111111', 'standard', 1, 4);
select * from public.reserve_experimental_native_stock('e4444444-4444-4444-8444-444444444444',
  '[{"artwork_id":"e2222222-2222-4222-8222-222222222222","variant":"product","quantity":1}]');
select public.settle_experimental_native_stock('e4444444-4444-4444-8444-444444444444', 'sold');
do $$
begin
  begin
    perform public.adjust_experimental_native_stock('e2222222-2222-4222-8222-222222222222', 'product', 1, 2);
    raise exception 'Sold original must not be put back into stock';
  exception when invalid_parameter_value then null;
  end;
end $$;
reset role;

update public.native_publications
set print_editions = jsonb_set(print_editions, '{0,edition_size}', '4'::jsonb)
where artwork_id = 'e1111111-1111-4111-8111-111111111111';
set role service_role;
do $$
begin
  begin
    perform public.reserve_experimental_native_stock('e5555555-5555-4555-8555-555555555555',
      '[{"artwork_id":"e1111111-1111-4111-8111-111111111111","variant":"standard-unframed","quantity":1}]');
    raise exception 'Changed edition limits require reconciliation before another hold';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.adjust_experimental_published_stock('e1111111-1111-4111-8111-111111111111',
      'e1111111-1111-4111-8111-222222222222', 'standard', 1, 5);
    raise exception 'Changed edition limits must not be adjusted without reconciliation';
  exception when invalid_parameter_value then null;
  end;
end $$;
reset role;
