insert into auth.users (id) values
  ('11111111-1111-1111-1111-111111111111'),
  ('33333333-3333-3333-3333-333333333333');
insert into public.business_administrators (user_id)
values ('11111111-1111-1111-1111-111111111111');
insert into public.native_artwork_drafts (id, title, category) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Print', 'print'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'Original', 'original');

set role authenticated;
set request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';
do $$
begin
  perform public.save_native_print_edition('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'standard', 'open', null, 5, 4500, 6000, 0);
  perform public.save_native_print_edition('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'collector', 'limited', 10, 10, 9000, null, 0);
  if not exists (select 1 from public.list_native_print_editions()
    where edition = 'standard' and quantity = 5 and framed_price_pence = 6000 and currency = 'GBP')
    or not exists (select 1 from public.list_native_print_editions()
      where edition = 'collector' and edition_size = 10 and quantity = 10 and framed_price_pence is null) then
    raise exception 'Administrator must be able to prepare open and limited editions';
  end if;
  perform public.save_native_print_edition('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'standard', 'open', null, 4, 5000, null, 1);
  begin
    perform public.save_native_print_edition('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'standard', 'open', null, 3, 5000, null, 1);
    raise exception 'Stale changes must be rejected';
  exception when serialization_failure then null;
  end;
  begin
    perform public.save_native_print_edition('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'collector', 'limited', 5, 6, 9000, null, 1);
    raise exception 'Stock must not exceed the edition size';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.save_native_print_edition('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'standard', 'open', null, 1, 1000, null, 0);
    raise exception 'Originals must not receive print settings';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform artwork_id from public.native_print_editions;
    raise exception 'Direct table access must be denied';
  exception when insufficient_privilege then null;
  end;
end $$;

set request.jwt.claim.sub = '33333333-3333-3333-3333-333333333333';
do $$
begin
  begin
    perform public.list_native_print_editions();
    raise exception 'Customers must not read edition settings';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.save_native_print_edition('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'standard', 'open', null, 1, 1000, null, 1);
    raise exception 'Customers must not modify edition settings';
  exception when insufficient_privilege then null;
  end;
end $$;

reset role;
set role anon;
do $$
begin
  begin
    perform public.list_native_print_editions();
    raise exception 'Anonymous users must not read edition settings';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
