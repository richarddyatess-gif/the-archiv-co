insert into auth.users values
  ('a0000000-0000-4000-8000-000000000001'),
  ('a0000000-0000-4000-8000-000000000002'),
  ('a0000000-0000-4000-8000-000000000003');
insert into public.business_administrators values ('a0000000-0000-4000-8000-000000000001');
insert into public.native_artwork_drafts values ('b0000000-0000-4000-8000-000000000001');
insert into public.native_publications values (
  'b0000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000002',
  'Synthetic print', 'print', 4500,
  '[{"edition":"standard","edition_type":"limited","edition_size":5,"quantity":3,"unframed_price_pence":4500,"framed_price_pence":6500}]'
);
insert into public.shipping_rates values ('c0000000-0000-4000-8000-000000000001', 'uk', 'Test delivery', 550, true);

set role anon;
do $$ begin
  begin
    perform public.list_commerce_catalogue_stock();
    raise exception 'Anonymous stock access must be denied';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.get_commerce_customer_order('d0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000002');
    raise exception 'Anonymous order access must be denied';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

set role authenticated;
select set_config('request.jwt.claim.sub', 'a0000000-0000-4000-8000-000000000002', true);
do $$ begin
  begin
    perform public.list_commerce_catalogue_stock();
    raise exception 'Customers must not access the service stock function';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.initialize_commerce_inventory('b0000000-0000-4000-8000-000000000001',
      'b0000000-0000-4000-8000-000000000002', 'standard', 3, 'Synthetic setup');
    raise exception 'Non-administrators must not initialize stock';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.list_commerce_inventory_adjustments('b0000000-0000-4000-8000-000000000001', 'standard');
    raise exception 'Non-administrators must not read stock history';
  exception when insufficient_privilege then null;
  end;
end $$;
select set_config('request.jwt.claim.sub', 'a0000000-0000-4000-8000-000000000001', true);
select public.initialize_commerce_inventory('b0000000-0000-4000-8000-000000000001',
  'b0000000-0000-4000-8000-000000000002', 'standard', 3, 'Synthetic setup');
do $$ begin
  if not exists (select 1 from public.list_commerce_inventory()
    where stock_key = 'standard' and held = 0 and available = 3 and sold_quantity = '0' and revision = 1) then
    raise exception 'Administrator inventory did not return expected stock';
  end if;
  if not exists (select 1 from public.list_commerce_inventory_adjustments('b0000000-0000-4000-8000-000000000001', 'standard')
    where action = 'initialized' and actor_id = 'a0000000-0000-4000-8000-000000000001'
      and previous_on_hand is null and new_on_hand = 3 and reason = 'Synthetic setup') then
    raise exception 'Initialization must be audited with the authenticated actor';
  end if;
  perform public.adjust_commerce_inventory('b0000000-0000-4000-8000-000000000001',
    'b0000000-0000-4000-8000-000000000002', 'standard', 4, 1, 'Synthetic adjustment');
  begin
    perform public.adjust_commerce_inventory('b0000000-0000-4000-8000-000000000001',
      'b0000000-0000-4000-8000-000000000002', 'standard', 3, 1, 'Stale adjustment');
    raise exception 'Stale revision must be rejected';
  exception when serialization_failure then null;
  end;
  begin
    perform public.adjust_commerce_inventory('b0000000-0000-4000-8000-000000000001',
      'b0000000-0000-4000-8000-000000000002', 'standard', 6, 2, 'Too many');
    raise exception 'Edition limit must be enforced';
  exception when invalid_parameter_value then null;
  end;
  perform public.adjust_commerce_inventory('b0000000-0000-4000-8000-000000000001',
    'b0000000-0000-4000-8000-000000000002', 'standard', 3, 2, 'Restore synthetic quantity');
  if (select count(*) from public.list_commerce_inventory_adjustments('b0000000-0000-4000-8000-000000000001', 'standard')) <> 3 then
    raise exception 'Only successful changes should be audited';
  end if;
end $$;
reset role;

set role service_role;
do $$
declare
  owner_id uuid := 'a0000000-0000-4000-8000-000000000002';
  other_id uuid := 'a0000000-0000-4000-8000-000000000003';
  first_id uuid := 'd0000000-0000-4000-8000-000000000001';
  second_id uuid := 'd0000000-0000-4000-8000-000000000002';
  shipping_id uuid := 'c0000000-0000-4000-8000-000000000001';
  items jsonb := '[{"artwork_id":"b0000000-0000-4000-8000-000000000001","variant":"standard-unframed","quantity":1},{"artwork_id":"b0000000-0000-4000-8000-000000000001","variant":"standard-framed","quantity":1}]';
  quote jsonb := '{"lines":[{"artworkId":"b0000000-0000-4000-8000-000000000001","variant":"standard-unframed","title":"Synthetic print","quantity":1,"unitPrice":4500},{"artworkId":"b0000000-0000-4000-8000-000000000001","variant":"standard-framed","title":"Synthetic print","quantity":1,"unitPrice":6500}],"shippingName":"Test delivery","shippingPrice":550,"subtotal":"11000","total":"11550"}';
  delivery jsonb := '{"email":"test@example.com","name":"Test Customer","address":"1 Test Street","address2":"","city":"Testville","postcode":"TE1 1ST","country":"GB","countryCode":"GB","state":""}';
  expiry bigint;
begin
  perform public.reserve_commerce_order(first_id, owner_id, items, 'uk', 'GB', shipping_id, quote);
  perform public.reserve_commerce_order(first_id, owner_id, items, 'uk', 'GB', shipping_id, quote);
  if not exists (select 1 from public.list_commerce_catalogue_stock()
    where stock_key = 'standard' and on_hand = 3 and held = 2 and available = 1) then
    raise exception 'Catalogue must subtract both framed and unframed holds';
  end if;
  begin
    perform public.reserve_commerce_order(second_id, owner_id, items, 'uk', 'GB', shipping_id, quote);
    raise exception 'Only one held order per account is allowed';
  exception when unique_violation then null;
  end;
  begin
    perform public.get_commerce_customer_order(first_id, other_id);
    raise exception 'Other customers must not recover this order';
  exception when insufficient_privilege then null;
  end;
  if jsonb_array_length(public.list_commerce_customer_orders(other_id)) <> 0 then
    raise exception 'Other customers must not list this order';
  end if;
  perform public.release_commerce_order(first_id, null);
  perform public.release_commerce_order(first_id, null);
  if not exists (select 1 from public.list_commerce_catalogue_stock() where held = 0 and available = 3) then
    raise exception 'Unstarted cancellation must restore availability';
  end if;

  perform public.reserve_commerce_order(second_id, owner_id, items, 'uk', 'GB', shipping_id, quote);
  perform public.begin_commerce_checkout_session(second_id, owner_id);
  begin
    perform public.release_commerce_order(second_id, null);
    raise exception 'An uncertain Stripe session must remain held';
  exception when invalid_parameter_value then null;
  end;
  expiry := (public.get_commerce_customer_order(second_id, owner_id)->>'sessionExpiresAt')::bigint;
  perform public.attach_commerce_checkout_session(second_id, 'cs_test_Synthetic', expiry);
  begin
    perform public.settle_commerce_order_paid(second_id, 'cs_test_Synthetic', 'pi_Synthetic',
      'gbp', 11550, 0, 11549, delivery);
    raise exception 'Mismatched total must not settle';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.settle_commerce_order_paid(second_id, 'cs_test_Synthetic', 'pi_Synthetic',
      'gbp', 11550, 0, 11550, jsonb_set(delivery, '{countryCode}', '"FR"'));
    raise exception 'Mismatched delivery must not settle';
  exception when invalid_parameter_value then null;
  end;
  perform public.settle_commerce_order_paid(second_id, 'cs_test_Synthetic', 'pi_Synthetic',
    'gbp', 11550, 0, 11550, delivery);
  perform public.settle_commerce_order_paid(second_id, 'cs_test_Synthetic', 'pi_Synthetic',
    'gbp', 11550, 0, 11550, delivery);
  if not exists (select 1 from public.list_commerce_catalogue_stock()
    where on_hand = 1 and held = 0 and available = 1 and sold_quantity = '2') then
    raise exception 'Paid settlement must decrement stock exactly once';
  end if;
  begin
    perform public.release_commerce_order(second_id, 'cs_test_Synthetic');
    raise exception 'Paid stock must not be released';
  exception when invalid_parameter_value then null;
  end;
end $$;
reset role;

set role service_role;
select public.reserve_commerce_order('d0000000-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000002',
  '[{"artwork_id":"b0000000-0000-4000-8000-000000000001","variant":"standard-unframed","quantity":1}]',
  'uk', 'GB', 'c0000000-0000-4000-8000-000000000001',
  '{"lines":[{"artworkId":"b0000000-0000-4000-8000-000000000001","variant":"standard-unframed","title":"Synthetic print","quantity":1,"unitPrice":4500}],"shippingName":"Test delivery","shippingPrice":550,"subtotal":"4500","total":"5050"}');
reset role;
set role authenticated;
do $$
declare current_revision integer;
begin
  select revision into current_revision from public.list_commerce_inventory()
    where artwork_id = 'b0000000-0000-4000-8000-000000000001' and stock_key = 'standard';
  begin
    perform public.adjust_commerce_inventory('b0000000-0000-4000-8000-000000000001',
      'b0000000-0000-4000-8000-000000000002', 'standard', 0, current_revision, 'Remove held stock');
    raise exception 'Held stock cannot be removed';
  exception when invalid_parameter_value then null;
  end;
  perform public.adjust_commerce_inventory('b0000000-0000-4000-8000-000000000001',
    'b0000000-0000-4000-8000-000000000002', 'standard', 2, current_revision, 'Add synthetic stock');
  if not exists (select 1 from public.list_commerce_inventory_adjustments('b0000000-0000-4000-8000-000000000001', 'standard')
    where action = 'adjusted' and previous_on_hand = 1 and new_on_hand = 2 and reason = 'Add synthetic stock') then
    raise exception 'Adjustment audit is missing';
  end if;
end $$;
reset role;
