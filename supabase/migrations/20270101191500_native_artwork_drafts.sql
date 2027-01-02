create table public.native_artwork_drafts (
  id uuid primary key default gen_random_uuid(),
  title text not null check (title = btrim(title) and length(title) between 1 and 200 and title !~ '[[:cntrl:]]'),
  category text not null check (category in ('original', 'print')),
  description text not null default '' check (length(description) <= 10000),
  medium text not null default '' check (length(medium) <= 500),
  dimensions text not null default '' check (length(dimensions) <= 500),
  revision integer not null default 1 check (revision > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.native_artwork_drafts enable row level security;
revoke all on public.native_artwork_drafts from public, anon, authenticated;

create function public.list_native_artwork_drafts()
returns table (
  id uuid, title text, category text, description text, medium text,
  dimensions text, revision integer
)
language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null or not exists (
    select 1 from public.business_administrators a where a.user_id = auth.uid()
  ) then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;
  return query
    select a.id, a.title, a.category, a.description, a.medium, a.dimensions, a.revision
    from public.native_artwork_drafts a order by a.updated_at desc, a.id;
end;
$$;

create function public.save_native_artwork_draft(
  p_id uuid,
  p_title text,
  p_category text,
  p_description text,
  p_medium text,
  p_dimensions text,
  p_expected_revision integer
)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  affected integer;
begin
  if auth.uid() is null or not exists (
    select 1 from public.business_administrators a where a.user_id = auth.uid()
  ) then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;
  if p_title is null or length(btrim(p_title)) not between 1 and 200 or p_title ~ '[[:cntrl:]]'
    or p_category is null or p_category not in ('original', 'print')
    or p_description is null or length(p_description) > 10000
    or p_medium is null or length(p_medium) > 500
    or p_dimensions is null or length(p_dimensions) > 500
    or p_expected_revision is null or p_expected_revision < 0
    or (p_id is null and p_expected_revision <> 0)
    or (p_id is not null and p_expected_revision = 0) then
    raise exception 'Invalid artwork draft' using errcode = '22023';
  end if;

  if p_id is null then
    insert into public.native_artwork_drafts (title, category, description, medium, dimensions)
    values (btrim(p_title), p_category, p_description, p_medium, p_dimensions);
  else
    update public.native_artwork_drafts
    set title = btrim(p_title), category = p_category, description = p_description,
      medium = p_medium, dimensions = p_dimensions, revision = revision + 1, updated_at = now()
    where id = p_id and revision = p_expected_revision;
    get diagnostics affected = row_count;
    if affected <> 1 then
      raise exception 'Artwork changed; reload and try again' using errcode = '40001';
    end if;
  end if;
end;
$$;

revoke all on function public.list_native_artwork_drafts() from public, anon, authenticated;
revoke all on function public.save_native_artwork_draft(uuid, text, text, text, text, text, integer) from public, anon, authenticated;
grant execute on function public.list_native_artwork_drafts() to authenticated;
grant execute on function public.save_native_artwork_draft(uuid, text, text, text, text, text, integer) to authenticated;
