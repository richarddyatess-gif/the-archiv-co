insert into public.native_artwork_drafts (id, title, category) values
  ('c1111111-1111-4111-8111-111111111111', 'Stripe test sculpture', 'sculpture'),
  ('c5555555-5555-4555-8555-555555555555', 'Oversized test item', 'sculpture');
insert into public.native_publications (
  artwork_id, publication_id, title, category, description, medium, dimensions,
  price_pence, quantity, print_editions, image_names
) values (
  'c1111111-1111-4111-8111-111111111111', 'c2222222-2222-4222-8222-222222222222',
  'Stripe test sculpture', 'sculpture', '', '', '', 4500, 2, '[]', array['synthetic.webp']
), (
  'c5555555-5555-4555-8555-555555555555', 'c6666666-6666-4666-8666-666666666666',
  'Oversized test item', 'sculpture', '', '', '', 100000000, 1, '[]', array['synthetic.webp']
);
insert into public.shipping_rates (id, region, name, price_pence, enabled) values
  ('c3333333-3333-4333-8333-333333333333', 'uk', 'Test delivery', 550, true);

set role anon;
do $$
begin
  begin
    perform public.get_experimental_stripe_admin_order('c4444444-4444-4444-8444-444444444444');
    raise exception 'Anonymous clients must not access administrator recovery';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.get_experimental_stripe_session('cs_test_fake');
    raise exception 'Anonymous clients must not access test payment functions';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.list_experimental_stripe_deliveries();
    raise exception 'Anonymous clients must not access fictional delivery details';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.list_experimental_stripe_refunds(array[]::uuid[]);
    raise exception 'Anonymous clients must not access sandbox refunds';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.reserve_experimental_stripe_refund('c8888888-8888-4888-8888-888888888888',
      'c4444444-4444-4444-8444-444444444444', 1000);
    raise exception 'Anonymous clients must not create sandbox refunds';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

set role authenticated;
do $$ begin
  begin
    perform public.get_experimental_stripe_admin_order('c4444444-4444-4444-8444-444444444444');
    raise exception 'Authenticated clients must not access administrator recovery directly';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

set role service_role;
select public.initialize_experimental_native_stock('c1111111-1111-4111-8111-111111111111');
select public.initialize_experimental_native_stock('c5555555-5555-4555-8555-555555555555');
do $$
declare
  reviewed jsonb := '{"lines":[{"artworkId":"c1111111-1111-4111-8111-111111111111","variant":"product","title":"Stripe test sculpture","quantity":1,"unitPrice":4500}],"shippingName":"Test delivery","shippingPrice":550,"subtotal":"4500","total":"5050"}';
  items jsonb := '[{"artwork_id":"c1111111-1111-4111-8111-111111111111","variant":"product","quantity":1}]';
  delivery jsonb := '{"email":"test@example.com","name":"Test Customer","address":"1 Test Street","address2":"","city":"Testville","postcode":"TE1 1ST","country":"United Kingdom"}';
  result jsonb;
begin
  begin
    perform public.create_experimental_stripe_order('c7777777-7777-4777-8777-777777777777', repeat('a',64),
      '[{"artwork_id":"c5555555-5555-4555-8555-555555555555","variant":"product","quantity":1}]',
      'uk', 'c3333333-3333-4333-8333-333333333333',
      '{"lines":[{"artworkId":"c5555555-5555-4555-8555-555555555555","variant":"product","title":"Oversized test item","quantity":1,"unitPrice":100000000}],"shippingName":"Test delivery","shippingPrice":550,"subtotal":"100000000","total":"100000550"}');
    raise exception 'An unsupported amount must not reserve stock';
  exception when invalid_parameter_value then null;
  end;
  if not exists (select 1 from public.get_experimental_native_stock('c5555555-5555-4555-8555-555555555555', 'product')
    where held = 0 and available = 1) then raise exception 'Rejected amount left stock held'; end if;
  begin
    perform public.create_experimental_stripe_order('c4444444-4444-4444-8444-444444444444', repeat('a',64),
      items, 'uk', 'c3333333-3333-4333-8333-333333333333', jsonb_set(reviewed, '{total}', '"5000"'));
    raise exception 'Changed prices must not create a test payment order';
  exception when serialization_failure then null;
  end;
  result := public.create_experimental_stripe_order_with_delivery('c4444444-4444-4444-8444-444444444444', repeat('a',64),
    items, 'uk', 'c3333333-3333-4333-8333-333333333333', reviewed, delivery);
  perform public.create_experimental_stripe_order_with_delivery('c4444444-4444-4444-8444-444444444444', repeat('a',64),
    items, 'uk', 'c3333333-3333-4333-8333-333333333333', reviewed, delivery);
  begin
    perform public.create_experimental_stripe_order_with_delivery('c4444444-4444-4444-8444-444444444444', repeat('a',64),
      items, 'uk', 'c3333333-3333-4333-8333-333333333333', reviewed, jsonb_set(delivery, '{city}', '"Other"'));
    raise exception 'Delivery details must not change on retry';
  exception when invalid_parameter_value then null;
  end;
  if jsonb_array_length(public.list_experimental_stripe_deliveries()) <> 1 then
    raise exception 'Delivery details should be available for local administration';
  end if;
  begin
    perform public.update_experimental_stripe_fulfilment('c4444444-4444-4444-8444-444444444444', 'shipped', 'TEST123', 1);
    raise exception 'Unpaid test orders must not be fulfilled';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.reserve_experimental_stripe_refund('c8888888-8888-4888-8888-888888888888',
      'c4444444-4444-4444-8444-444444444444', 1000);
    raise exception 'Unpaid orders must not be refunded';
  exception when invalid_parameter_value then null;
  end;
  if result->>'holdStatus' <> 'held' or result->>'total' <> '5050'
    or (result->>'sessionExpiresAt')::bigint - floor(extract(epoch from (result->>'createdAt')::timestamptz))::bigint <> 2100 then
    raise exception 'Test payment reservation has invalid prices or expiry';
  end if;
  begin
    perform public.settle_experimental_test_order('c4444444-4444-4444-8444-444444444444', repeat('a',64), 'sold');
    raise exception 'Simulated-sale controls must not settle a Stripe order';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.attach_experimental_stripe_session('c4444444-4444-4444-8444-444444444444', repeat('b',64), 'cs_test_Synthetic');
    raise exception 'Another browser must not attach a session';
  exception when insufficient_privilege then null;
  end;
  perform public.attach_experimental_stripe_session('c4444444-4444-4444-8444-444444444444', repeat('a',64), 'cs_test_Synthetic');
  perform public.attach_experimental_stripe_session('c4444444-4444-4444-8444-444444444444', repeat('a',64), 'cs_test_Synthetic');
  result := public.get_experimental_stripe_admin_order('c4444444-4444-4444-8444-444444444444');
  if result->>'sessionId' <> 'cs_test_Synthetic' or result->>'holdStatus' <> 'held' then
    raise exception 'Administrator recovery must load the reserved order and session';
  end if;
  begin
    perform public.attach_experimental_stripe_session('c4444444-4444-4444-8444-444444444444', repeat('a',64), 'cs_test_Different');
    raise exception 'A different session must not replace the first';
  exception when invalid_parameter_value then null;
  end;
  if public.get_experimental_stripe_session('cs_test_Synthetic')->>'total' <> '5050' then
    raise exception 'Session must retain the server-calculated total';
  end if;
  perform public.settle_experimental_stripe_session('cs_test_Synthetic', 'sold');
  perform public.settle_experimental_stripe_session('cs_test_Synthetic', 'sold');
  result := public.reserve_experimental_stripe_refund('c8888888-8888-4888-8888-888888888888',
    'c4444444-4444-4444-8444-444444444444', 1000);
  if result->>'status' <> 'requested' or (result->>'amount')::integer <> 1000 then
    raise exception 'Test refund reservation is invalid';
  end if;
  perform public.reserve_experimental_stripe_refund('c8888888-8888-4888-8888-888888888888',
    'c4444444-4444-4444-8444-444444444444', 1000);
  begin
    perform public.reserve_experimental_stripe_refund('c8888888-8888-4888-8888-888888888888',
      'c4444444-4444-4444-8444-444444444444', 500);
    raise exception 'Refund retry must not change its amount';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.reserve_experimental_stripe_refund('c9999999-9999-4999-8999-999999999999',
      'c4444444-4444-4444-8444-444444444444', 1000);
    raise exception 'An unresolved refund must block another';
  exception when serialization_failure then null;
  end;
  perform public.update_experimental_stripe_refund('c8888888-8888-4888-8888-888888888888', 're_Synthetic', 'pending');
  perform public.update_experimental_stripe_refund('c8888888-8888-4888-8888-888888888888', 're_Synthetic', 'succeeded');
  begin
    perform public.update_experimental_stripe_refund('c8888888-8888-4888-8888-888888888888', 're_Synthetic', 'failed');
    raise exception 'Conflicting terminal outcomes need manual review';
  exception when serialization_failure then null;
  end;
  begin
    perform public.reserve_experimental_stripe_refund('c9999999-9999-4999-8999-999999999999',
      'c4444444-4444-4444-8444-444444444444', 4051);
    raise exception 'Refunds must not exceed the order total';
  exception when invalid_parameter_value then null;
  end;
  perform public.reserve_experimental_stripe_refund('c9999999-9999-4999-8999-999999999999',
    'c4444444-4444-4444-8444-444444444444', 4050);
  perform public.update_experimental_stripe_refund('c9999999-9999-4999-8999-999999999999', 're_Second', 'failed');
  if jsonb_array_length(public.list_experimental_stripe_refunds(
    array['c4444444-4444-4444-8444-444444444444'::uuid])) <> 2 then
    raise exception 'Sandbox refund history must be available to the administrator';
  end if;
  perform public.update_experimental_stripe_fulfilment('c4444444-4444-4444-8444-444444444444', 'preparing', null, 1);
  begin
    perform public.update_experimental_stripe_fulfilment('c4444444-4444-4444-8444-444444444444', 'shipped', 'TEST123', 1);
    raise exception 'Stale fulfilment updates must fail';
  exception when serialization_failure then null;
  end;
  begin
    perform public.update_experimental_stripe_fulfilment('c4444444-4444-4444-8444-444444444444', 'shipped', '', 2);
    raise exception 'Shipped orders require tracking';
  exception when invalid_parameter_value then null;
  end;
  perform public.update_experimental_stripe_fulfilment('c4444444-4444-4444-8444-444444444444', 'shipped', 'TEST123', 2);
  begin
    perform public.update_experimental_stripe_fulfilment('c4444444-4444-4444-8444-444444444444', 'preparing', null, 3);
    raise exception 'Shipped orders must not move backwards';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.settle_experimental_stripe_session('cs_test_Synthetic', 'released');
    raise exception 'A paid order must not also be released';
  exception when invalid_parameter_value then null;
  end;
  result := public.create_experimental_stripe_order('c4444444-4444-4444-8444-444444444444', repeat('a',64),
    items, 'uk', 'c3333333-3333-4333-8333-333333333333', reviewed);
  if result->>'holdStatus' <> 'sold' then raise exception 'A retry must observe settlement'; end if;
  if not exists (select 1 from public.get_experimental_native_stock('c1111111-1111-4111-8111-111111111111', 'product')
    where on_hand = 1 and held = 0 and sold_quantity = 1) then
    raise exception 'Payment settlement must deduct stock exactly once';
  end if;
end $$;
reset role;
