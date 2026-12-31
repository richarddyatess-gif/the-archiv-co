insert into auth.users (id) values
  ('11111111-1111-1111-1111-111111111111'),
  ('33333333-3333-3333-3333-333333333333');
insert into public.business_administrators (user_id)
  values ('11111111-1111-1111-1111-111111111111');

set role authenticated;
set request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';
do $$
begin
  perform public.save_artwork_inventory('original-1', 'original', 4500, 1, 0);
  perform public.save_artwork_inventory('print-1', 'print', 12345, 50, 0);
  if not exists (
    select 1 from public.list_artwork_inventory()
    where artwork_id = 'original-1' and price_pence = 4500 and quantity = 1 and revision = 1
  ) then
    raise exception 'Administrator must be able to save and read inventory';
  end if;
  perform public.save_artwork_inventory('original-1', 'original', 5000, 0, 1);
  begin
    perform public.save_artwork_inventory('original-1', 'original', 6000, 1, 1);
    raise exception 'Stale updates must be rejected';
  exception when serialization_failure then null;
  end;
  begin
    perform public.save_artwork_inventory('original-1', 'original', 6000, 1, 0);
    raise exception 'Duplicate creation must be rejected';
  exception when serialization_failure then null;
  end;
  if not exists (
    select 1 from public.list_artwork_inventory()
    where artwork_id = 'original-1' and price_pence = 5000 and quantity = 0 and revision = 2
  ) then
    raise exception 'Stale writes must not overwrite current inventory';
  end if;
  begin
    perform public.save_artwork_inventory('original-2', 'original', 100, 2, 0);
    raise exception 'An original must never have quantity greater than one';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.save_artwork_inventory('print-2', 'print', 0, 1, 0);
    raise exception 'A price must be positive';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.save_artwork_inventory('print-2', 'print', 100, -1, 0);
    raise exception 'A quantity must not be negative';
  exception when invalid_parameter_value then null;
  end;
  begin
    update public.artwork_inventory set quantity = 100;
    raise exception 'Administrators must use validated functions';
  exception when insufficient_privilege then null;
  end;
end $$;

set request.jwt.claim.sub = '33333333-3333-3333-3333-333333333333';
do $$
begin
  begin
    perform public.list_artwork_inventory();
    raise exception 'Customers must not list inventory';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.save_artwork_inventory('print-1', 'print', 1, 10, 1);
    raise exception 'Customers must not change inventory';
  exception when insufficient_privilege then null;
  end;
  begin
    select quantity from public.artwork_inventory limit 1;
    raise exception 'Customers must not read inventory directly';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

set role anon;
do $$
begin
  begin
    perform public.list_artwork_inventory();
    raise exception 'Anonymous users must not list inventory';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.save_artwork_inventory('print-1', 'print', 1, 10, 1);
    raise exception 'Anonymous users must not change inventory';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
