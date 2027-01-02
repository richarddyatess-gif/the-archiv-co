alter table public.native_artwork_drafts
  drop constraint native_artwork_drafts_category_check;
alter table public.native_artwork_drafts
  add constraint native_artwork_drafts_category_check
  check (category in ('original', 'print', 'sculpture', 'figurine', 'other'));

create table public.native_product_details (
  artwork_id uuid primary key references public.native_artwork_drafts (id),
  price_pence integer not null check (price_pence between 1 and 999999999),
  quantity integer not null check (quantity between 0 and 1000000),
  revision integer not null default 1 check (revision > 0),
  updated_at timestamptz not null default now()
);

alter table public.native_product_details enable row level security;
revoke all on public.native_product_details from public, anon, authenticated;

create or replace function public.save_native_artwork_draft(
  p_id uuid, p_title text, p_category text, p_description text, p_medium text,
  p_dimensions text, p_expected_revision integer
)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null or not exists (
    select 1 from public.business_administrators a where a.user_id = auth.uid()
  ) then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;
  if p_title is null or length(btrim(p_title)) not between 1 and 200 or p_title ~ '[[:cntrl:]]'
    or p_category is null or p_category not in ('original', 'print', 'sculpture', 'figurine', 'other')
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
    perform 1 from public.native_artwork_drafts d
      where d.id = p_id and d.revision = p_expected_revision for update;
    if not found then
      raise exception 'Artwork changed; reload and try again' using errcode = '40001';
    end if;
    if p_category = 'original' and exists (
      select 1 from public.native_product_details p where p.artwork_id = p_id and p.quantity > 1
    ) then
      raise exception 'Original artwork can have at most one available' using errcode = '22023';
    end if;
    update public.native_artwork_drafts
    set title = btrim(p_title), category = p_category, description = p_description,
      medium = p_medium, dimensions = p_dimensions, revision = revision + 1, updated_at = now()
    where id = p_id;
  end if;
end;
$$;

create function public.list_native_product_details()
returns table (artwork_id uuid, price_pence integer, quantity integer, revision integer)
language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null or not exists (
    select 1 from public.business_administrators a where a.user_id = auth.uid()
  ) then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;
  return query select p.artwork_id, p.price_pence, p.quantity, p.revision
    from public.native_product_details p order by p.artwork_id;
end;
$$;

create function public.save_native_product_details(
  p_artwork_id uuid, p_price_pence integer, p_quantity integer, p_expected_revision integer
)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  product_category text;
  affected integer;
begin
  if auth.uid() is null or not exists (
    select 1 from public.business_administrators a where a.user_id = auth.uid()
  ) then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;
  if p_artwork_id is null or p_price_pence is null or p_price_pence not between 1 and 999999999
    or p_quantity is null or p_quantity not between 0 and 1000000
    or p_expected_revision is null or p_expected_revision < 0 then
    raise exception 'Invalid product details' using errcode = '22023';
  end if;
  select d.category into product_category from public.native_artwork_drafts d
    where d.id = p_artwork_id for update;
  if not found or product_category = 'print' or (product_category = 'original' and p_quantity > 1) then
    raise exception 'Invalid product type or quantity' using errcode = '22023';
  end if;

  if p_expected_revision = 0 then
    insert into public.native_product_details (artwork_id, price_pence, quantity)
    values (p_artwork_id, p_price_pence, p_quantity)
    on conflict (artwork_id) do nothing;
  else
    update public.native_product_details
    set price_pence = p_price_pence, quantity = p_quantity, revision = revision + 1, updated_at = now()
    where artwork_id = p_artwork_id and revision = p_expected_revision;
  end if;
  get diagnostics affected = row_count;
  if affected <> 1 then
    raise exception 'Product details changed; reload and try again' using errcode = '40001';
  end if;
end;
$$;

revoke all on function public.list_native_product_details() from public, anon, authenticated;
revoke all on function public.save_native_product_details(uuid, integer, integer, integer) from public, anon, authenticated;
grant execute on function public.list_native_product_details() to authenticated;
grant execute on function public.save_native_product_details(uuid, integer, integer, integer) to authenticated;
