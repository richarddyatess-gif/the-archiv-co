insert into auth.users (id) values
  ('11111111-1111-1111-1111-111111111111'),
  ('33333333-3333-3333-3333-333333333333');

set role anon;
do $$
begin
  begin
    perform public.get_customer_basket();
    raise exception 'Anonymous users must not access account baskets';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

set role authenticated;
set request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';
do $$
begin
  perform public.set_customer_basket_item('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'product', 2, 0);
  perform public.merge_customer_basket('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
    '[{"artwork_id":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","variant":"product","quantity":3}]');
  perform public.merge_customer_basket('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
    '[{"artwork_id":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","variant":"product","quantity":3}]');
  if not exists (select 1 from public.get_customer_basket() where quantity = 5) then
    raise exception 'Guest items must merge exactly once and add to account quantities';
  end if;
  begin
    perform public.set_customer_basket_item('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'product', 1, 2);
    raise exception 'Stale basket updates must fail';
  exception when serialization_failure then null;
  end;
  begin
    perform public.merge_customer_basket('cccccccc-cccc-4ccc-8ccc-cccccccccccc',
      '[{"artwork_id":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","variant":"product","quantity":1},{"artwork_id":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","variant":"product","quantity":1}]');
    raise exception 'Duplicate guest items must fail';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform * from public.customer_basket_items;
    raise exception 'Direct table access must be denied';
  exception when insufficient_privilege then null;
  end;
end $$;

set request.jwt.claim.sub = '33333333-3333-3333-3333-333333333333';
do $$
begin
  if exists (select 1 from public.get_customer_basket()) then
    raise exception 'Another customer must not see the first customer basket';
  end if;
  perform public.set_customer_basket_item('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'product', 1, 0);
end $$;
set request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';
do $$
begin
  if not exists (select 1 from public.get_customer_basket() where quantity = 5) then
    raise exception 'Another customer must not change this basket';
  end if;
  perform public.set_customer_basket_item('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'product', 0, 5);
  if exists (select 1 from public.get_customer_basket()) then raise exception 'Removal must persist'; end if;
end $$;
reset role;
