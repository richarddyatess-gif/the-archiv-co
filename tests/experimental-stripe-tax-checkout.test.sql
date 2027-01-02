insert into public.native_artwork_drafts (id, title, category) values
  ('a1111111-1111-4111-8111-111111111111', 'Tax test sculpture', 'sculpture');
insert into public.native_publications
  (artwork_id, publication_id, title, category, description, medium, dimensions,
   price_pence, quantity, print_editions, image_names)
values ('a1111111-1111-4111-8111-111111111111', 'a2222222-2222-4222-8222-222222222222',
  'Tax test sculpture', 'sculpture', '', '', '', 4500, 1, '[]', array['synthetic.webp']);
insert into public.shipping_rates (id, region, name, price_pence, enabled) values
  ('a3333333-3333-4333-8333-333333333333', 'uk', 'Test delivery', 550, true);

set role anon;
do $$ begin
  begin
    perform public.settle_experimental_stripe_tax_session('cs_test_Fake', 1, 2, '{}');
    raise exception 'Anonymous users must not settle test tax';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

set role service_role;
select public.initialize_experimental_native_stock('a1111111-1111-4111-8111-111111111111');
do $$
declare
  items jsonb := '[{"artwork_id":"a1111111-1111-4111-8111-111111111111","variant":"product","quantity":1}]';
  reviewed jsonb := '{"lines":[{"artworkId":"a1111111-1111-4111-8111-111111111111","variant":"product","title":"Tax test sculpture","quantity":1,"unitPrice":4500}],"shippingName":"Test delivery","shippingPrice":550,"subtotal":"4500","total":"5050"}';
  input_delivery jsonb := '{"email":"test@example.com","name":"Test Customer","address":"1 Test Street","address2":"","city":"Testville","postcode":"TE1 1ST","country":"United Kingdom","countryCode":"GB"}';
  stripe_delivery jsonb := '{"email":"test@example.com","name":"Test Customer","address":"2 Stripe Street","address2":"","city":"Testville","postcode":"TE1 1ST","country":"GB","countryCode":"GB","state":""}';
  result jsonb;
begin
  result := public.create_experimental_stripe_tax_order('a4444444-4444-4444-8444-444444444444', repeat('a',64),
    items, 'uk', 'a3333333-3333-4333-8333-333333333333', reviewed, input_delivery, 'GB');
  if result->>'taxCountry' <> 'GB' or result->>'total' <> '5050' then
    raise exception 'Pre-tax test order did not retain its country and reviewed subtotal';
  end if;
  perform public.create_experimental_stripe_tax_order('a4444444-4444-4444-8444-444444444444', repeat('a',64),
    items, 'uk', 'a3333333-3333-4333-8333-333333333333', reviewed, input_delivery, 'GB');
  perform public.attach_experimental_stripe_session('a4444444-4444-4444-8444-444444444444', repeat('a',64), 'cs_test_Tax');
  begin
    perform public.settle_experimental_stripe_session('cs_test_Tax', 'sold');
    raise exception 'Tax orders must not use legacy sale settlement';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.settle_experimental_stripe_tax_session('cs_test_Tax', 600, 5649, stripe_delivery);
    raise exception 'A changed test total must not settle';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.settle_experimental_stripe_tax_session('cs_test_Tax', 600, 5650,
      jsonb_set(stripe_delivery, '{countryCode}', '"FR"'));
    raise exception 'A different delivery country must not settle';
  exception when invalid_parameter_value then null;
  end;
  if not exists (select 1 from public.get_experimental_native_stock('a1111111-1111-4111-8111-111111111111', 'product')
    where on_hand = 1 and held = 1 and sold_quantity = 0) then
    raise exception 'Rejected tax settlement changed stock';
  end if;
  perform public.settle_experimental_stripe_tax_session('cs_test_Tax', 600, 5650, stripe_delivery);
  perform public.settle_experimental_stripe_tax_session('cs_test_Tax', 600, 5650, stripe_delivery);
  result := public.get_experimental_stripe_session('cs_test_Tax');
  if result->>'holdStatus' <> 'sold' or result->>'tax' <> '600' or result->>'total' <> '5650' then
    raise exception 'Tax-inclusive total was not stored';
  end if;
  if public.list_experimental_stripe_deliveries()->0->'details' is distinct from stripe_delivery then
    raise exception 'Stripe delivery details were not stored';
  end if;
  if not exists (select 1 from public.get_experimental_native_stock('a1111111-1111-4111-8111-111111111111', 'product')
    where on_hand = 0 and held = 0 and sold_quantity = 1) then
    raise exception 'Tax settlement did not deduct stock exactly once';
  end if;
  begin
    perform public.settle_experimental_stripe_tax_session('cs_test_Tax', 599, 5649, stripe_delivery);
    raise exception 'A conflicting duplicate must fail';
  exception when invalid_parameter_value then null;
  end;
  perform public.reserve_experimental_stripe_refund('a5555555-5555-4555-8555-555555555555',
    'a4444444-4444-4444-8444-444444444444', 5650);
end $$;
reset role;
