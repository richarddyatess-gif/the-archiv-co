insert into auth.users (id) values
  ('11111111-1111-1111-1111-111111111111'),
  ('33333333-3333-3333-3333-333333333333');
insert into public.business_administrators (user_id)
values ('11111111-1111-1111-1111-111111111111');

set role authenticated;
set request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';
do $$
declare draft_id uuid; copied_id uuid;
begin
  perform public.save_native_artwork_draft(null, 'Sculpture', 'sculpture', '', '', '', 0);
  select id into draft_id from public.list_native_artwork_drafts() where title = 'Sculpture';
  perform public.save_native_product_details(draft_id, 4500, 5, 0);
  if not exists (select 1 from public.list_native_product_details()
    where artwork_id = draft_id and price_pence = 4500 and quantity = 5 and revision = 1) then
    raise exception 'Product price and stock must be saved';
  end if;
  copied_id := public.duplicate_native_artwork_draft(draft_id, 1);
  if exists (select 1 from public.list_native_product_details() where artwork_id = copied_id) then
    raise exception 'Duplicating a product must not copy price or stock';
  end if;
  begin
    perform public.save_native_product_details(draft_id, 5000, 4, 0);
    raise exception 'Stale product writes must be rejected';
  exception when serialization_failure then null;
  end;
  begin
    perform public.save_native_artwork_draft(draft_id, 'Sculpture', 'original', '', '', '', 1);
    raise exception 'Originals must not inherit more than one in stock';
  exception when invalid_parameter_value then null;
  end;
  perform public.save_native_product_details(draft_id, 5000, 1, 1);
  perform public.save_native_artwork_draft(draft_id, 'Original', 'original', '', '', '', 1);
  begin
    perform public.save_native_product_details(draft_id, 5000, 2, 2);
    raise exception 'Originals must have at most one in stock';
  exception when invalid_parameter_value then null;
  end;
  perform public.save_native_artwork_draft(draft_id, 'Print', 'print', '', '', '', 2);
  begin
    perform public.save_native_product_details(draft_id, 5000, 1, 2);
    raise exception 'Prints must use edition stock';
  exception when invalid_parameter_value then null;
  end;
  if not exists (select 1 from public.list_native_product_details() where artwork_id = draft_id and quantity = 1) then
    raise exception 'Changing type must retain existing product details';
  end if;
  begin
    perform artwork_id from public.native_product_details;
    raise exception 'Direct table access must be denied';
  exception when insufficient_privilege then null;
  end;
end $$;

set request.jwt.claim.sub = '33333333-3333-3333-3333-333333333333';
do $$
begin
  begin
    perform public.list_native_product_details();
    raise exception 'Customers must not read product drafts';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.save_native_product_details('11111111-1111-1111-1111-111111111111', 4500, 1, 0);
    raise exception 'Customers must not update product drafts';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
set role anon;
do $$
begin
  begin
    perform public.list_native_product_details();
    raise exception 'Anonymous users must not read product drafts';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
