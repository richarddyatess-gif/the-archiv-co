create function public.duplicate_native_artwork_draft(p_id uuid, p_expected_revision integer)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  copied_id uuid;
begin
  if auth.uid() is null or not exists (
    select 1 from public.business_administrators a where a.user_id = auth.uid()
  ) then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;
  if p_id is null or p_expected_revision is null or p_expected_revision < 1 then
    raise exception 'Invalid artwork draft' using errcode = '22023';
  end if;

  insert into public.native_artwork_drafts (title, category, description, medium, dimensions)
    select left(d.title, 193) || ' (copy)', d.category, d.description, d.medium, d.dimensions
    from public.native_artwork_drafts d
    where d.id = p_id and d.revision = p_expected_revision
    returning id into copied_id;
  if copied_id is null then
    raise exception 'Artwork changed; reload and try again' using errcode = '40001';
  end if;
  return copied_id;
end;
$$;

revoke all on function public.duplicate_native_artwork_draft(uuid, integer) from public, anon, authenticated;
grant execute on function public.duplicate_native_artwork_draft(uuid, integer) to authenticated;
