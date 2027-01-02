insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'artwork-previews-private', 'artwork-previews-private', false, 2000000,
  array['image/jpeg']
);

create function public.can_access_artwork_preview(p_name text)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select auth.uid() is not null
    and exists (
      select 1 from public.business_administrators a where a.user_id = auth.uid()
    )
    and p_name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.jpg$'
    and exists (
      select 1 from public.native_artwork_drafts d
      where d.id::text = split_part(p_name, '/', 1)
    )
$$;

revoke all on function public.can_access_artwork_preview(text) from public, anon, authenticated;
grant execute on function public.can_access_artwork_preview(text) to authenticated;

create policy "Administrators can upload artwork previews"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'artwork-previews-private'
  and public.can_access_artwork_preview(name)
);

create policy "Administrators can read artwork previews"
on storage.objects for select to authenticated
using (
  bucket_id = 'artwork-previews-private'
  and public.can_access_artwork_preview(name)
);
