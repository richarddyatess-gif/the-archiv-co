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
  perform public.save_native_artwork_draft(null, '  Test artwork  ', 'print', 'Description', 'Ink', '30 cm', 0);
  select id into draft_id from public.list_native_artwork_drafts()
    where title = 'Test artwork' and category = 'print' and revision = 1;
  if draft_id is null then
    raise exception 'Administrator must be able to create and read a draft';
  end if;
  perform public.save_native_artwork_draft(draft_id, 'Updated', 'original', '', '', '', 1);
  if not exists (select 1 from public.list_native_artwork_drafts()
    where id = draft_id and title = 'Updated' and revision = 2) then
    raise exception 'Administrator must be able to update a draft';
  end if;
  copied_id := public.duplicate_native_artwork_draft(draft_id, 2);
  if copied_id = draft_id or not exists (select 1 from public.list_native_artwork_drafts()
    where id = copied_id and title = 'Updated (copy)' and category = 'original' and revision = 1) then
    raise exception 'Administrator must be able to duplicate saved details into a new draft';
  end if;
  begin
    perform public.duplicate_native_artwork_draft(draft_id, 1);
    raise exception 'Stale draft copies must be rejected';
  exception when serialization_failure then null;
  end;
  perform public.save_native_artwork_draft(null, repeat('x', 200), 'print', '', '', '', 0);
  select id into draft_id from public.list_native_artwork_drafts() where title = repeat('x', 200);
  copied_id := public.duplicate_native_artwork_draft(draft_id, 1);
  if not exists (select 1 from public.list_native_artwork_drafts()
    where id = copied_id and length(title) = 200 and right(title, 7) = ' (copy)') then
    raise exception 'Copied titles must fit the title length limit';
  end if;
  select id into draft_id from public.list_native_artwork_drafts() where title = 'Updated';
  begin
    perform public.save_native_artwork_draft(draft_id, 'Stale', 'print', '', '', '', 1);
    raise exception 'Stale draft updates must be rejected';
  exception when serialization_failure then null;
  end;
  begin
    perform public.save_native_artwork_draft(null, ' ', 'print', '', '', '', 0);
    raise exception 'Invalid drafts must be rejected';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform id from public.native_artwork_drafts;
    raise exception 'Direct table access must be denied';
  exception when insufficient_privilege then null;
  end;
end $$;

set request.jwt.claim.sub = '33333333-3333-3333-3333-333333333333';
do $$
begin
  begin
    perform public.list_native_artwork_drafts();
    raise exception 'Customers must not read drafts';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.save_native_artwork_draft(null, 'Test', 'print', '', '', '', 0);
    raise exception 'Customers must not create drafts';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.duplicate_native_artwork_draft('11111111-1111-1111-1111-111111111111', 1);
    raise exception 'Customers must not duplicate drafts';
  exception when insufficient_privilege then null;
  end;
end $$;

reset role;
set role anon;
do $$
begin
  begin
    perform public.list_native_artwork_drafts();
    raise exception 'Anonymous users must not read drafts';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.save_native_artwork_draft(null, 'Test', 'print', '', '', '', 0);
    raise exception 'Anonymous users must not create drafts';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.duplicate_native_artwork_draft('11111111-1111-1111-1111-111111111111', 1);
    raise exception 'Anonymous users must not duplicate drafts';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
