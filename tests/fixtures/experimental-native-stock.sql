-- Local experimental fixture only. Do not connect this to payments or apply it to production.
create table public.native_stock_products (
  artwork_id uuid primary key references public.native_artwork_drafts(id),
  category text not null check (category in ('original', 'print', 'sculpture', 'figurine', 'other'))
);

create table public.native_stock_balances (
  artwork_id uuid not null references public.native_stock_products(artwork_id),
  stock_key text not null check (stock_key in ('product', 'standard', 'collector')),
  on_hand integer not null check (on_hand between 0 and 1000000),
  sold_quantity bigint not null default 0 check (sold_quantity >= 0),
  edition_type text,
  sale_limit integer check (sale_limit between 1 and 1000000),
  revision integer not null default 1 check (revision > 0),
  check (sale_limit is null or on_hand + sold_quantity <= sale_limit),
  check (
    (stock_key = 'product' and edition_type is null)
    or (stock_key in ('standard', 'collector') and edition_type is not null and
      ((edition_type = 'open' and sale_limit is null) or (edition_type = 'limited' and sale_limit is not null)))
  ),
  primary key (artwork_id, stock_key)
);

create table public.native_stock_holds (
  id uuid primary key,
  request_items jsonb not null,
  status text not null default 'held' check (status in ('held', 'released', 'sold')),
  created_at timestamptz not null default clock_timestamp(),
  expires_at timestamptz not null,
  check (expires_at > created_at)
);

create table public.native_stock_hold_items (
  hold_id uuid not null references public.native_stock_holds(id),
  artwork_id uuid not null,
  stock_key text not null,
  variant text not null,
  title text not null,
  unit_price_pence integer not null check (unit_price_pence between 1 and 999999999),
  quantity integer not null check (quantity between 1 and 2000000),
  primary key (hold_id, artwork_id, variant),
  foreign key (artwork_id, stock_key) references public.native_stock_balances(artwork_id, stock_key)
);
create index native_stock_hold_items_stock_idx
  on public.native_stock_hold_items (artwork_id, stock_key, hold_id);

alter table public.native_stock_products enable row level security;
alter table public.native_stock_balances enable row level security;
alter table public.native_stock_holds enable row level security;
alter table public.native_stock_hold_items enable row level security;
revoke all on public.native_stock_products, public.native_stock_balances,
  public.native_stock_holds, public.native_stock_hold_items from public, anon, authenticated, service_role;

create function public.initialize_experimental_native_stock(p_artwork_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  publication public.native_publications%rowtype;
  edition jsonb;
  inserted integer;
begin
  select * into publication from public.native_publications
    where artwork_id = p_artwork_id for share;
  if not found then raise exception 'Published artwork required' using errcode = '22023'; end if;

  insert into public.native_stock_products (artwork_id, category)
    values (publication.artwork_id, publication.category) on conflict do nothing;
  get diagnostics inserted = row_count;
  if inserted = 0 then return; end if;

  if publication.category = 'print' then
    if jsonb_typeof(publication.print_editions) <> 'array'
      or jsonb_array_length(publication.print_editions) not between 1 and 2 then
      raise exception 'Published print editions required' using errcode = '22023';
    end if;
    for edition in select value from jsonb_array_elements(publication.print_editions) loop
      insert into public.native_stock_balances (artwork_id, stock_key, on_hand, edition_type, sale_limit)
        values (publication.artwork_id, edition->>'edition', (edition->>'quantity')::integer,
          edition->>'edition_type', (edition->>'edition_size')::integer);
    end loop;
  else
    if publication.category = 'original' and publication.quantity > 1 then
      raise exception 'Original artwork must have at most one available' using errcode = '22023';
    end if;
    insert into public.native_stock_balances (artwork_id, stock_key, on_hand, sale_limit)
      values (publication.artwork_id, 'product', publication.quantity,
        case when publication.category = 'original' then 1 else null end);
  end if;
end;
$$;

create function public.get_experimental_native_stock(p_artwork_id uuid, p_stock_key text)
returns table (on_hand integer, held bigint, available bigint, sold_quantity bigint,
  edition_type text, sale_limit integer, revision integer)
language plpgsql stable security definer set search_path = ''
as $$
begin
  return query
    select b.on_hand, h.held, b.on_hand - h.held, b.sold_quantity,
      b.edition_type, b.sale_limit, b.revision
    from public.native_stock_balances b
    cross join lateral (
      select coalesce(sum(i.quantity), 0)::bigint as held
      from public.native_stock_hold_items i join public.native_stock_holds s on s.id = i.hold_id
      where i.artwork_id = b.artwork_id and i.stock_key = b.stock_key and s.status = 'held'
    ) h
    where b.artwork_id = p_artwork_id and b.stock_key = p_stock_key;
  if not found then raise exception 'Stock balance not found' using errcode = '22023'; end if;
end;
$$;

create or replace function public.list_experimental_native_stock()
returns table (artwork_id uuid, category text, stock_key text, on_hand integer,
  held integer, available integer, sold_quantity text, edition_type text, sale_limit integer, revision integer)
language sql stable security definer set search_path = ''
as $$
  select b.artwork_id, p.category, b.stock_key, b.on_hand,
    h.held::integer, (b.on_hand - h.held)::integer, b.sold_quantity::text,
    b.edition_type, b.sale_limit, b.revision
  from public.native_stock_balances b
  join public.native_stock_products p on p.artwork_id = b.artwork_id
  cross join lateral (
    select coalesce(sum(i.quantity), 0) as held
    from public.native_stock_hold_items i join public.native_stock_holds s on s.id = i.hold_id
    where i.artwork_id = b.artwork_id and i.stock_key = b.stock_key and s.status = 'held'
  ) h
  order by b.artwork_id, b.stock_key
$$;

create function public.adjust_experimental_native_stock(
  p_artwork_id uuid, p_stock_key text, p_on_hand integer, p_expected_revision integer
)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  balance public.native_stock_balances%rowtype;
  held_quantity bigint;
begin
  if p_artwork_id is null or p_stock_key is null
    or p_stock_key not in ('product', 'standard', 'collector')
    or p_on_hand is null or p_on_hand not between 0 and 1000000
    or p_expected_revision is null or p_expected_revision < 1 then
    raise exception 'Invalid stock adjustment' using errcode = '22023';
  end if;
  select * into balance from public.native_stock_balances b
    where b.artwork_id = p_artwork_id and b.stock_key = p_stock_key for update;
  if not found then raise exception 'Stock balance not found' using errcode = '22023'; end if;
  if balance.revision <> p_expected_revision then
    raise exception 'Stock changed; reload and try again' using errcode = '40001';
  end if;
  select coalesce(sum(i.quantity), 0) into held_quantity from public.native_stock_hold_items i
    join public.native_stock_holds h on h.id = i.hold_id
    where i.artwork_id = p_artwork_id and i.stock_key = p_stock_key and h.status = 'held';
  if p_on_hand < held_quantity then
    raise exception 'Stock cannot be lower than the quantity held' using errcode = '22023';
  end if;
  if balance.sale_limit is not null and p_on_hand + balance.sold_quantity > balance.sale_limit then
    raise exception 'Stock exceeds the remaining sale limit' using errcode = '22023';
  end if;
  update public.native_stock_balances b set on_hand = p_on_hand, revision = revision + 1
    where b.artwork_id = p_artwork_id and b.stock_key = p_stock_key;
end;
$$;

create or replace function public.initialize_experimental_published_stock(p_artwork_id uuid, p_publication_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform 1 from public.native_publications p
    where p.artwork_id = p_artwork_id and p.publication_id = p_publication_id for share;
  if not found then raise exception 'Publication changed; reload and try again' using errcode = '40001'; end if;
  perform public.initialize_experimental_native_stock(p_artwork_id);
end;
$$;

create or replace function public.adjust_experimental_published_stock(
  p_artwork_id uuid, p_publication_id uuid, p_stock_key text, p_on_hand integer, p_expected_revision integer
)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  publication public.native_publications%rowtype;
  stock_category text;
  stock_edition_type text;
  stock_sale_limit integer;
  edition jsonb;
begin
  select * into publication from public.native_publications p
    where p.artwork_id = p_artwork_id and p.publication_id = p_publication_id for share;
  if not found then raise exception 'Publication changed; reload and try again' using errcode = '40001'; end if;
  select p.category, b.edition_type, b.sale_limit into stock_category, stock_edition_type, stock_sale_limit
    from public.native_stock_products p join public.native_stock_balances b using (artwork_id)
    where p.artwork_id = p_artwork_id and b.stock_key = p_stock_key;
  if not found or stock_category <> publication.category then
    raise exception 'Published product differs from stock' using errcode = '22023';
  end if;
  if publication.category = 'print' and p_stock_key in ('standard', 'collector') then
    select value into edition from jsonb_array_elements(publication.print_editions)
      where value->>'edition' = p_stock_key;
    if not found or edition->>'edition_type' is distinct from stock_edition_type
      or (edition->>'edition_size')::integer is distinct from stock_sale_limit then
      raise exception 'Published print edition differs from stock' using errcode = '22023';
    end if;
  elsif publication.category = 'print' or p_stock_key <> 'product' then
    raise exception 'Published product differs from stock' using errcode = '22023';
  end if;
  perform public.adjust_experimental_native_stock(p_artwork_id, p_stock_key, p_on_hand, p_expected_revision);
end;
$$;

create function public.reserve_experimental_native_stock(p_hold_id uuid, p_items jsonb)
returns table (hold_id uuid, hold_status text, hold_expires_at timestamptz)
language plpgsql security definer set search_path = ''
as $$
declare
  canonical jsonb;
  previous public.native_stock_holds%rowtype;
  entry record;
  publication public.native_publications%rowtype;
  stock_category text;
  stock_quantity integer;
  stock_edition_type text;
  stock_sale_limit integer;
  held_quantity bigint;
  requested_quantity bigint;
  edition jsonb;
  item_price integer;
  hold_started_at timestamptz;
begin
  if p_hold_id is null or p_items is null or jsonb_typeof(p_items) <> 'array' then
    raise exception 'Invalid stock hold' using errcode = '22023';
  end if;
  if jsonb_array_length(p_items) not between 1 and 100 then
    raise exception 'Invalid stock hold size' using errcode = '22023';
  end if;
  if exists (
    select 1 from jsonb_to_recordset(p_items) as x(artwork_id uuid, variant text, quantity integer)
    where x.artwork_id is null or x.variant is null
      or x.variant not in ('product', 'standard-unframed', 'standard-framed', 'collector-unframed', 'collector-framed')
      or x.quantity is null or x.quantity not between 1 and 2000000
  ) or exists (
    select 1 from jsonb_to_recordset(p_items) as x(artwork_id uuid, variant text, quantity integer)
    group by x.artwork_id, x.variant having count(*) > 1
  ) then raise exception 'Invalid stock hold items' using errcode = '22023'; end if;

  select jsonb_agg(jsonb_build_object('artwork_id', x.artwork_id, 'variant', x.variant, 'quantity', x.quantity)
    order by x.artwork_id, x.variant) into canonical
  from jsonb_to_recordset(p_items) as x(artwork_id uuid, variant text, quantity integer);

  perform pg_advisory_xact_lock(hashtextextended(p_hold_id::text, 0));
  select * into previous from public.native_stock_holds h where h.id = p_hold_id;
  if found then
    if previous.request_items <> canonical then
      raise exception 'Hold identifier already used for different items' using errcode = '22023';
    end if;
    return query select previous.id, previous.status, previous.expires_at;
    return;
  end if;

  perform 1 from public.native_publications p
    where p.artwork_id in (select x.artwork_id from jsonb_to_recordset(canonical) as x(artwork_id uuid))
    order by p.artwork_id for share;
  perform 1 from public.native_stock_balances b
    where (b.artwork_id, b.stock_key) in (
      select x.artwork_id, case when x.variant = 'product' then 'product' else split_part(x.variant, '-', 1) end
      from jsonb_to_recordset(canonical) as x(artwork_id uuid, variant text)
    ) order by b.artwork_id, b.stock_key for update;

  hold_started_at := clock_timestamp();
  insert into public.native_stock_holds (id, request_items, created_at, expires_at)
    values (p_hold_id, canonical, hold_started_at, hold_started_at + interval '30 minutes');
  for entry in
    select x.artwork_id, x.variant, x.quantity,
      case when x.variant = 'product' then 'product' else split_part(x.variant, '-', 1) end as stock_key
    from jsonb_to_recordset(canonical) as x(artwork_id uuid, variant text, quantity integer)
    order by x.artwork_id, x.variant
  loop
    select * into publication from public.native_publications p where p.artwork_id = entry.artwork_id;
    if not found then raise exception 'Artwork is not published' using errcode = '22023'; end if;
    select p.category, b.on_hand, b.edition_type, b.sale_limit
      into stock_category, stock_quantity, stock_edition_type, stock_sale_limit
      from public.native_stock_products p join public.native_stock_balances b using (artwork_id)
      where p.artwork_id = entry.artwork_id and b.stock_key = entry.stock_key;
    if not found or stock_category <> publication.category then
      raise exception 'Stock is not initialized for this published product' using errcode = '22023';
    end if;
    if entry.variant = 'product' and publication.category <> 'print' then
      item_price := publication.price_pence;
    elsif entry.variant <> 'product' and publication.category = 'print' then
      select value into edition from jsonb_array_elements(publication.print_editions)
        where value->>'edition' = entry.stock_key;
      if not found then raise exception 'Print edition is unavailable' using errcode = '22023'; end if;
      if edition->>'edition_type' is distinct from stock_edition_type
        or (edition->>'edition_size')::integer is distinct from stock_sale_limit then
        raise exception 'Published print edition settings differ from stock' using errcode = '22023';
      end if;
      item_price := (edition->>case when entry.variant like '%-unframed' then 'unframed_price_pence' else 'framed_price_pence' end)::integer;
    else
      raise exception 'Product option is unavailable' using errcode = '22023';
    end if;
    if item_price is null then raise exception 'Product option is unavailable' using errcode = '22023'; end if;

    select coalesce(sum(i.quantity), 0) into held_quantity from public.native_stock_hold_items i
      join public.native_stock_holds h on h.id = i.hold_id
      where i.artwork_id = entry.artwork_id and i.stock_key = entry.stock_key
        and h.status = 'held' and h.id <> p_hold_id;
    select sum(x.quantity) into requested_quantity
      from jsonb_to_recordset(canonical) as x(artwork_id uuid, variant text, quantity integer)
      where x.artwork_id = entry.artwork_id
        and (case when x.variant = 'product' then 'product' else split_part(x.variant, '-', 1) end) = entry.stock_key;
    if held_quantity + requested_quantity > stock_quantity then
      raise exception 'Insufficient stock' using errcode = '22023';
    end if;
    insert into public.native_stock_hold_items (hold_id, artwork_id, stock_key, variant, title, unit_price_pence, quantity)
      values (p_hold_id, entry.artwork_id, entry.stock_key, entry.variant, publication.title, item_price, entry.quantity);
  end loop;
  return query select h.id, h.status, h.expires_at from public.native_stock_holds h where h.id = p_hold_id;
end;
$$;

create function public.settle_experimental_native_stock(p_hold_id uuid, p_outcome text)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  current_status text;
  entry record;
begin
  if p_hold_id is null or p_outcome is null or p_outcome not in ('released', 'sold') then
    raise exception 'Invalid stock outcome' using errcode = '22023';
  end if;
  select h.status into current_status from public.native_stock_holds h where h.id = p_hold_id for update;
  if not found then raise exception 'Stock hold not found' using errcode = '22023'; end if;
  if current_status = p_outcome then return current_status; end if;
  if current_status <> 'held' then
    raise exception 'Stock hold already settled differently' using errcode = '22023';
  end if;

  perform 1 from public.native_stock_balances b
    where (b.artwork_id, b.stock_key) in (
      select i.artwork_id, i.stock_key from public.native_stock_hold_items i where i.hold_id = p_hold_id
    ) order by b.artwork_id, b.stock_key for update;
  if p_outcome = 'sold' then
    for entry in select i.artwork_id, i.stock_key, sum(i.quantity)::integer as quantity
      from public.native_stock_hold_items i where i.hold_id = p_hold_id
      group by i.artwork_id, i.stock_key order by i.artwork_id, i.stock_key
    loop
      update public.native_stock_balances b set on_hand = b.on_hand - entry.quantity,
        sold_quantity = b.sold_quantity + entry.quantity, revision = b.revision + 1
        where b.artwork_id = entry.artwork_id and b.stock_key = entry.stock_key;
    end loop;
  end if;
  update public.native_stock_holds set status = p_outcome where id = p_hold_id;
  return p_outcome;
end;
$$;

revoke all on function public.initialize_experimental_native_stock(uuid) from public, anon, authenticated;
revoke all on function public.get_experimental_native_stock(uuid, text) from public, anon, authenticated;
revoke all on function public.list_experimental_native_stock() from public, anon, authenticated;
revoke all on function public.adjust_experimental_native_stock(uuid, text, integer, integer) from public, anon, authenticated;
revoke all on function public.initialize_experimental_published_stock(uuid, uuid) from public, anon, authenticated;
revoke all on function public.adjust_experimental_published_stock(uuid, uuid, text, integer, integer) from public, anon, authenticated;
revoke all on function public.reserve_experimental_native_stock(uuid, jsonb) from public, anon, authenticated;
revoke all on function public.settle_experimental_native_stock(uuid, text) from public, anon, authenticated;
grant execute on function public.initialize_experimental_native_stock(uuid) to service_role;
grant execute on function public.get_experimental_native_stock(uuid, text) to service_role;
grant execute on function public.list_experimental_native_stock() to service_role;
grant execute on function public.adjust_experimental_native_stock(uuid, text, integer, integer) to service_role;
grant execute on function public.initialize_experimental_published_stock(uuid, uuid) to service_role;
grant execute on function public.adjust_experimental_published_stock(uuid, uuid, text, integer, integer) to service_role;
grant execute on function public.reserve_experimental_native_stock(uuid, jsonb) to service_role;
grant execute on function public.settle_experimental_native_stock(uuid, text) to service_role;
