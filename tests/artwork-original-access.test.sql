insert into auth.users (id) values
  ('11111111-1111-1111-1111-111111111111'),
  ('33333333-3333-3333-3333-333333333333');
insert into public.business_administrators (user_id)
values ('11111111-1111-1111-1111-111111111111');
insert into public.native_artwork_drafts (id, title, category)
values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Test', 'print');

do $$
begin
  if not exists (
    select 1 from storage.buckets where id = 'artwork-originals-private'
      and not public and file_size_limit = 50000000
      and allowed_mime_types = array['image/jpeg', 'image/png']
  ) then
    raise exception 'Artwork originals must use the restricted private bucket';
  end if;
end $$;

set role authenticated;
set request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';
insert into storage.objects (bucket_id, name) values
  ('artwork-originals-private', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb-art.jpg');
do $$
declare affected integer;
begin
  if (select count(*) from storage.objects) <> 1 then
    raise exception 'Administrators must be able to read artwork originals';
  end if;
  begin
    insert into storage.objects values ('artwork-originals-private', 'cccccccc-cccc-4ccc-8ccc-cccccccccccc/bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb-art.jpg');
    raise exception 'Uploads must belong to an existing draft';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into storage.objects values ('other-bucket', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb-art.jpg');
    raise exception 'Artwork policies must not allow other buckets';
  exception when insufficient_privilege then null;
  end;
  if (select count(*) from storage.objects where name like '%art.jpg') <> 1 then
    raise exception 'Artwork policies must not expose other objects';
  end if;
  delete from storage.objects;
  get diagnostics affected = row_count;
  if affected <> 0 then
    raise exception 'Artwork originals must not be deleted by these policies';
  end if;
end $$;

set request.jwt.claim.sub = '33333333-3333-3333-3333-333333333333';
do $$
begin
  if exists (select 1 from storage.objects) then
    raise exception 'Customers must not read artwork originals';
  end if;
  begin
    insert into storage.objects values ('artwork-originals-private', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb-art.jpg');
    raise exception 'Customers must not upload artwork originals';
  exception when insufficient_privilege then null;
  end;
end $$;

reset role;
set role anon;
do $$
begin
  if exists (select 1 from storage.objects) then
    raise exception 'Anonymous users must not read artwork originals';
  end if;
  begin
    insert into storage.objects values ('artwork-originals-private', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb-art.jpg');
    raise exception 'Anonymous users must not upload artwork originals';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
