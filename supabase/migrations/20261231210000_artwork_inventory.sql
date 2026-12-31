create table public.artwork_inventory (
  artwork_id text primary key,
  category text not null check (category in ('original', 'print')),
  price_pence integer not null check (price_pence between 1 and 999999999),
  quantity integer not null check (quantity between 0 and 1000000),
  revision integer not null default 1 check (revision > 0),
  updated_at timestamptz not null default now(),
  check (length(artwork_id) between 1 and 200),
  check (category <> 'original' or quantity <= 1)
);

alter table public.artwork_inventory enable row level security;
revoke all on public.artwork_inventory from public, anon, authenticated;

create function public.list_artwork_inventory()
returns table (artwork_id text, category text, price_pence integer, quantity integer, revision integer)
language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null or not exists (
    select 1 from public.business_administrators a where a.user_id = auth.uid()
  ) then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;
  return query
    select i.artwork_id, i.category, i.price_pence, i.quantity, i.revision
    from public.artwork_inventory i order by i.artwork_id;
end;
$$;

create function public.save_artwork_inventory(
  p_artwork_id text,
  p_category text,
  p_price_pence integer,
  p_quantity integer,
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
  if p_artwork_id is null or length(p_artwork_id) not between 1 and 200
    or p_category is null or p_category not in ('original', 'print')
    or p_price_pence is null or p_price_pence not between 1 and 999999999
    or p_quantity is null or p_quantity not between 0 and 1000000
    or (p_category = 'original' and p_quantity > 1)
    or p_expected_revision is null or p_expected_revision < 0 then
    raise exception 'Invalid artwork inventory' using errcode = '22023';
  end if;

  if p_expected_revision = 0 then
    insert into public.artwork_inventory (artwork_id, category, price_pence, quantity)
    values (p_artwork_id, p_category, p_price_pence, p_quantity)
    on conflict (artwork_id) do nothing;
  else
    update public.artwork_inventory
    set category = p_category, price_pence = p_price_pence, quantity = p_quantity,
      revision = revision + 1, updated_at = now()
    where artwork_id = p_artwork_id and revision = p_expected_revision;
  end if;
  get diagnostics affected = row_count;
  if affected <> 1 then
    raise exception 'Inventory changed; reload and try again' using errcode = '40001';
  end if;
end;
$$;

revoke all on function public.list_artwork_inventory() from public, anon, authenticated;
revoke all on function public.save_artwork_inventory(text, text, integer, integer, integer) from public, anon, authenticated;
grant execute on function public.list_artwork_inventory() to authenticated;
grant execute on function public.save_artwork_inventory(text, text, integer, integer, integer) to authenticated;
