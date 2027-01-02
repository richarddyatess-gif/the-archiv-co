insert into auth.users (id) values
  ('11111111-1111-1111-1111-111111111111'),
  ('33333333-3333-3333-3333-333333333333');
insert into public.business_administrators (user_id)
values ('11111111-1111-1111-1111-111111111111');
insert into public.native_artwork_drafts (id, title, category)
values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Preview test', 'print');

do $$
begin
  if not exists (
    select 1 from storage.buckets where id = 'artwork-previews-private'
      and not public and file_size_limit = 2000000 and allowed_mime_types = array['image/jpeg']
  ) then
    raise exception 'Artwork previews must use a restricted private bucket';
  end if;
end $$;

set role authenticated;
set request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';
insert into storage.objects (bucket_id, name) values
  ('artwork-previews-private', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb.jpg');
do $$
begin
  if not exists (select 1 from storage.objects
    where bucket_id = 'artwork-previews-private' and name = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb.jpg') then
    raise exception 'Administrators must be able to read previews';
  end if;
  begin
    insert into storage.objects (bucket_id, name) values
      ('artwork-previews-private', 'cccccccc-cccc-4ccc-8ccc-cccccccccccc/bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb.jpg');
    raise exception 'Previews must belong to an existing draft';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into storage.objects (bucket_id, name) values
      ('artwork-previews-private', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb.svg');
    raise exception 'Unexpected preview paths must be rejected';
  exception when insufficient_privilege then null;
  end;
end $$;

set request.jwt.claim.sub = '33333333-3333-3333-3333-333333333333';
do $$
begin
  if exists (select 1 from storage.objects where bucket_id = 'artwork-previews-private') then
    raise exception 'Customers must not read previews';
  end if;
  begin
    insert into storage.objects (bucket_id, name) values
      ('artwork-previews-private', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbc.jpg');
    raise exception 'Customers must not upload previews';
  exception when insufficient_privilege then null;
  end;
end $$;

reset role;
set role anon;
do $$
begin
  if exists (select 1 from storage.objects where bucket_id = 'artwork-previews-private') then
    raise exception 'Anonymous users must not read previews';
  end if;
  begin
    insert into storage.objects (bucket_id, name) values
      ('artwork-previews-private', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbc.jpg');
    raise exception 'Anonymous users must not upload previews';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
