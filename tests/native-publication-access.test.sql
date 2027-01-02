insert into public.native_artwork_drafts (id, title, category)
values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Original title', 'sculpture');
insert into public.native_product_details (artwork_id, price_pence, quantity)
values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 4500, 3);
insert into storage.objects (bucket_id, name) values
  ('native-gallery-images-private', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb-1.webp'),
  ('native-gallery-images-private', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/cccccccc-cccc-4ccc-8ccc-cccccccccccc-1.webp');

set role anon;
do $$
begin
  if exists (select 1 from public.list_native_publications() where artwork_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa') or
    exists (select 1 from storage.objects where bucket_id = 'native-gallery-images-private' and name like 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/%') then
    raise exception 'Unpublished products and images must not be public';
  end if;
  begin
    perform public.publish_native_artwork('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 1, null,
      'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
      array['aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb-1.webp'], 1, 0, 0);
    raise exception 'Anonymous users cannot publish products';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

insert into public.native_artwork_drafts (id, title, category)
values ('dddddddd-dddd-4ddd-8ddd-dddddddddddd', 'Test print', 'print');
insert into public.native_print_editions (artwork_id, edition, edition_type, quantity, unframed_price_pence)
values ('dddddddd-dddd-4ddd-8ddd-dddddddddddd', 'standard', 'open', 0, 1000),
       ('dddddddd-dddd-4ddd-8ddd-dddddddddddd', 'collector', 'open', 2, 2200);
insert into storage.objects (bucket_id, name) values
  ('native-gallery-images-private', 'dddddddd-dddd-4ddd-8ddd-dddddddddddd/eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee-1.webp');
set role service_role;
do $$
begin
  begin
    perform public.publish_native_artwork('dddddddd-dddd-4ddd-8ddd-dddddddddddd', 1, null,
      'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
      array['dddddddd-dddd-4ddd-8ddd-dddddddddddd/eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee-1.webp'], 0, 0, 0);
    raise exception 'Stale print settings must not be published';
  exception when serialization_failure then null;
  end;
  perform public.publish_native_artwork('dddddddd-dddd-4ddd-8ddd-dddddddddddd', 1, null,
    'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
    array['dddddddd-dddd-4ddd-8ddd-dddddddddddd/eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee-1.webp'], 0, 1, 1);
end $$;
reset role;
set role anon;
do $$
begin
  if not exists (select 1 from public.list_native_publications()
    where artwork_id = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd' and price_pence = 2200 and quantity = 2
      and jsonb_array_length(print_editions) = 2
      and print_editions @> '[{"edition":"collector","quantity":2,"unframed_price_pence":2200}]'::jsonb) then
    raise exception 'Print edition stock and price must be published';
  end if;
end $$;
reset role;

set role authenticated;
do $$
begin
  begin
    perform public.publish_native_artwork('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 1, null,
      'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
      array['aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb-1.webp'], 1, 0, 0);
    raise exception 'Authenticated users cannot bypass server-side image processing';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into storage.objects (bucket_id, name)
    values ('native-gallery-images-private', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/forged.webp');
    raise exception 'Clients cannot upload public derivatives directly';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

set role service_role;
select public.publish_native_artwork('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 1, null,
  'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
  array['aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb-1.webp'], 1, 0, 0);
reset role;
set role anon;
do $$
begin
  if not exists (select 1 from public.list_native_publications() where title = 'Original title' and quantity = 3) then
    raise exception 'The published snapshot must be visible';
  end if;
  if (select count(*) from storage.objects where bucket_id = 'native-gallery-images-private' and name like 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/%') <> 1 then
    raise exception 'Only the current published derivative can be read';
  end if;
end $$;
reset role;

update public.native_artwork_drafts set title = 'Private edit', revision = 2
where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
update public.native_product_details set quantity = 0, price_pence = 5500, revision = 2
where artwork_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
set role anon;
do $$
begin
  if not exists (select 1 from public.list_native_publications() where title = 'Original title' and price_pence = 4500 and quantity = 3) then
    raise exception 'Private edits must not change the published snapshot';
  end if;
end $$;
reset role;

set role service_role;
do $$
begin
  begin
    perform public.publish_native_artwork('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 1,
      'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
      array['aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/cccccccc-cccc-4ccc-8ccc-cccccccccccc-1.webp'], 1, 0, 0);
    raise exception 'A stale draft must not be published';
  exception when serialization_failure then null;
  end;
  begin
    perform public.publish_native_artwork('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 2,
      'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
      array['aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/cccccccc-cccc-4ccc-8ccc-cccccccccccc-1.webp'], 1, 0, 0);
    raise exception 'Stale product settings must not be published';
  exception when serialization_failure then null;
  end;
  perform public.publish_native_artwork('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 2,
    'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
    array['aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/cccccccc-cccc-4ccc-8ccc-cccccccccccc-1.webp'], 2, 0, 0);
  begin
    perform public.unpublish_native_artwork('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');
    raise exception 'A stale publication must not be removed';
  exception when serialization_failure then null;
  end;
end $$;
reset role;
set role anon;
do $$
begin
  if not exists (select 1 from public.list_native_publications() where title = 'Private edit' and price_pence = 5500 and quantity = 0) then
    raise exception 'Republishing must update the public snapshot including sold-out stock';
  end if;
  if exists (select 1 from storage.objects where name like '%bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb-1.webp') then
    raise exception 'Previous publication images must no longer be publicly readable';
  end if;
end $$;
reset role;
set role service_role;
select public.unpublish_native_artwork('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'cccccccc-cccc-4ccc-8ccc-cccccccccccc');
reset role;
set role anon;
do $$
begin
  if exists (select 1 from public.list_native_publications() where artwork_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa') or
    exists (select 1 from storage.objects where bucket_id = 'native-gallery-images-private' and name like 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/%') then
    raise exception 'Unpublishing must remove public access to the snapshot and images';
  end if;
end $$;
reset role;
