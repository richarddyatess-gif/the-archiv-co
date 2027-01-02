insert into public.native_artwork_drafts (id, title, category)
values ('fbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'Synthetic original', 'original');
insert into public.native_product_details (artwork_id, price_pence, quantity)
values ('fbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 10000, 1);
insert into storage.objects (bucket_id, name) values
  ('native-gallery-images-private', 'fbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb/fccccccc-cccc-4ccc-8ccc-cccccccccccc-1.webp'),
  ('native-gallery-images-private', 'fbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb/fddddddd-dddd-4ddd-8ddd-dddddddddddd-1.webp');

set role service_role;
select public.publish_native_artwork('fbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 1, null,
  'fccccccc-cccc-4ccc-8ccc-cccccccccccc',
  array['fbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb/fccccccc-cccc-4ccc-8ccc-cccccccccccc-1.webp'], 1, 0, 0);
select public.initialize_experimental_native_stock('fbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');
select * from public.reserve_experimental_native_stock('feeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
  '[{"artwork_id":"fbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb","variant":"product","quantity":1}]');
select public.settle_experimental_native_stock('feeeeeee-eeee-4eee-8eee-eeeeeeeeeeee', 'sold');
select public.publish_native_artwork('fbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 1,
  'fccccccc-cccc-4ccc-8ccc-cccccccccccc', 'fddddddd-dddd-4ddd-8ddd-dddddddddddd',
  array['fbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb/fddddddd-dddd-4ddd-8ddd-dddddddddddd-1.webp'], 1, 0, 0);
select public.initialize_experimental_native_stock('fbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');
do $$
begin
  begin
    perform public.reserve_experimental_native_stock('ffffffff-ffff-4fff-8fff-ffffffffffff',
      '[{"artwork_id":"fbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb","variant":"product","quantity":1}]');
    raise exception 'Republishing a stale draft must not restore sold stock';
  exception when invalid_parameter_value then null;
  end;
end $$;
reset role;
