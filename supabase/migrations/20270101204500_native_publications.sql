insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('native-gallery-images-private', 'native-gallery-images-private', false, 8000000, array['image/webp']);

create table public.native_publications (
  artwork_id uuid primary key references public.native_artwork_drafts (id),
  publication_id uuid not null unique,
  title text not null,
  category text not null check (category in ('original', 'print', 'sculpture', 'figurine', 'other')),
  description text not null,
  medium text not null,
  dimensions text not null,
  price_pence integer not null check (price_pence between 1 and 999999999),
  quantity integer not null check (quantity between 0 and 2000000),
  print_editions jsonb not null default '[]'::jsonb,
  image_names text[] not null check (cardinality(image_names) between 1 and 2),
  published_at timestamptz not null default now()
);

alter table public.native_publications enable row level security;
revoke all on public.native_publications from public, anon, authenticated;

create function public.list_native_publications()
returns table (
  artwork_id uuid, publication_id uuid, title text, category text, description text,
  medium text, dimensions text, price_pence integer, quantity integer, print_editions jsonb, image_names text[],
  published_at timestamptz
)
language sql stable security definer set search_path = ''
as $$
  select p.artwork_id, p.publication_id, p.title, p.category, p.description,
    p.medium, p.dimensions, p.price_pence, p.quantity, p.print_editions, p.image_names, p.published_at
  from public.native_publications p order by p.published_at desc, p.artwork_id
$$;

create function public.can_read_native_gallery_image(p_name text)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.native_publications p where p_name = any(p.image_names))
$$;

create policy "Published native images are readable"
on storage.objects for select to anon, authenticated
using (
  bucket_id = 'native-gallery-images-private'
  and public.can_read_native_gallery_image(name)
);

create function public.publish_native_artwork(
  p_artwork_id uuid, p_expected_revision integer, p_expected_publication_id uuid,
  p_publication_id uuid, p_image_names text[], p_product_revision integer,
  p_standard_revision integer, p_collector_revision integer
)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  draft public.native_artwork_drafts%rowtype;
  existing_publication uuid;
  product_price integer;
  product_quantity integer;
  published_editions jsonb := '[]'::jsonb;
begin
  if p_artwork_id is null or p_expected_revision is null or p_expected_revision < 1
    or p_publication_id is null or p_image_names is null
    or cardinality(p_image_names) not between 1 and 2
    or p_image_names[1] is distinct from p_artwork_id::text || '/' || p_publication_id::text || '-1.webp'
    or (cardinality(p_image_names) = 2 and
      p_image_names[2] is distinct from p_artwork_id::text || '/' || p_publication_id::text || '-2.webp')
    or exists (
      select 1 from unnest(p_image_names) n
      where not exists (select 1 from storage.objects o where o.bucket_id = 'native-gallery-images-private' and o.name = n)
    ) then
    raise exception 'Invalid publication images' using errcode = '22023';
  end if;

  select * into draft from public.native_artwork_drafts d where d.id = p_artwork_id for update;
  if not found or draft.revision <> p_expected_revision then
    raise exception 'Artwork changed; reload and try again' using errcode = '40001';
  end if;
  select p.publication_id into existing_publication from public.native_publications p
    where p.artwork_id = p_artwork_id for update;
  if existing_publication is distinct from p_expected_publication_id then
    raise exception 'Publication changed; reload and try again' using errcode = '40001';
  end if;

  if draft.category = 'print' then
    if coalesce((select e.revision from public.native_print_editions e where e.artwork_id = p_artwork_id and e.edition = 'standard'), 0) is distinct from p_standard_revision
      or coalesce((select e.revision from public.native_print_editions e where e.artwork_id = p_artwork_id and e.edition = 'collector'), 0) is distinct from p_collector_revision then
      raise exception 'Print settings changed; reload and try again' using errcode = '40001';
    end if;
    select coalesce(min(e.unframed_price_pence) filter (where e.quantity > 0), min(e.unframed_price_pence)),
      sum(e.quantity)::integer into product_price, product_quantity
      from public.native_print_editions e where e.artwork_id = p_artwork_id;
    select coalesce(jsonb_agg(jsonb_build_object(
      'edition', e.edition, 'edition_type', e.edition_type, 'edition_size', e.edition_size,
      'quantity', e.quantity, 'unframed_price_pence', e.unframed_price_pence,
      'framed_price_pence', e.framed_price_pence
    ) order by e.edition), '[]'::jsonb) into published_editions
    from public.native_print_editions e where e.artwork_id = p_artwork_id;
  else
    if coalesce((select p.revision from public.native_product_details p where p.artwork_id = p_artwork_id), 0) is distinct from p_product_revision then
      raise exception 'Product settings changed; reload and try again' using errcode = '40001';
    end if;
    select p.price_pence, p.quantity into product_price, product_quantity
      from public.native_product_details p where p.artwork_id = p_artwork_id;
  end if;
  if product_price is null or product_quantity is null then
    raise exception 'Set price and stock before publishing' using errcode = '22023';
  end if;

  insert into public.native_publications (
    artwork_id, publication_id, title, category, description, medium, dimensions,
    price_pence, quantity, print_editions, image_names, published_at
  ) values (
    draft.id, p_publication_id, draft.title, draft.category, draft.description, draft.medium,
    draft.dimensions, product_price, product_quantity, published_editions, p_image_names, now()
  ) on conflict (artwork_id) do update
  set publication_id = excluded.publication_id, title = excluded.title, category = excluded.category,
    description = excluded.description, medium = excluded.medium, dimensions = excluded.dimensions,
    price_pence = excluded.price_pence, quantity = excluded.quantity, print_editions = excluded.print_editions,
    image_names = excluded.image_names, published_at = excluded.published_at;
end;
$$;

create function public.unpublish_native_artwork(p_artwork_id uuid, p_publication_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare affected integer;
begin
  delete from public.native_publications
    where artwork_id = p_artwork_id and publication_id = p_publication_id;
  get diagnostics affected = row_count;
  if affected <> 1 then
    raise exception 'Publication changed; reload and try again' using errcode = '40001';
  end if;
end;
$$;

revoke all on function public.list_native_publications() from public, anon, authenticated;
revoke all on function public.can_read_native_gallery_image(text) from public, anon, authenticated;
revoke all on function public.publish_native_artwork(uuid, integer, uuid, uuid, text[], integer, integer, integer) from public, anon, authenticated;
revoke all on function public.unpublish_native_artwork(uuid, uuid) from public, anon, authenticated;
grant execute on function public.list_native_publications() to anon, authenticated;
grant execute on function public.can_read_native_gallery_image(text) to anon, authenticated;
grant execute on function public.publish_native_artwork(uuid, integer, uuid, uuid, text[], integer, integer, integer) to service_role;
grant execute on function public.unpublish_native_artwork(uuid, uuid) to service_role;
