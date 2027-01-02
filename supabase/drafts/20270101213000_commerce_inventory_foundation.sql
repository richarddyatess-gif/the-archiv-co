-- Unverified development draft. Do not apply to a hosted or production database.
-- Payment verification and catalogue integration are experimental; stock
-- import is not implemented. This file is outside the migrations folder.

create table public.commerce_inventory (
  artwork_id uuid not null references public.native_artwork_drafts(id),
  stock_key text not null check (stock_key in ('product', 'standard', 'collector')),
  category text not null check (category in ('original', 'print', 'sculpture', 'figurine', 'other')),
  edition_type text,
  sale_limit integer check (sale_limit between 1 and 1000000),
  on_hand integer not null check (on_hand between 0 and 1000000),
  sold_quantity bigint not null default 0 check (sold_quantity >= 0),
  revision integer not null default 1 check (revision > 0),
  updated_at timestamptz not null default now(),
  primary key (artwork_id, stock_key),
  check (sale_limit is null or on_hand::bigint + sold_quantity <= sale_limit),
  check (
    (category = 'original' and stock_key = 'product' and edition_type is null and sale_limit is not null and sale_limit = 1)
    or (category in ('sculpture', 'figurine', 'other') and stock_key = 'product'
      and edition_type is null and sale_limit is null)
    or (category = 'print' and stock_key in ('standard', 'collector') and edition_type is not null and
      ((edition_type = 'open' and sale_limit is null) or
       (edition_type = 'limited' and sale_limit is not null)))
  )
);

create table public.commerce_inventory_adjustments (
  id bigint generated always as identity primary key,
  artwork_id uuid not null,
  stock_key text not null,
  actor_id uuid references auth.users(id) on delete set null,
  action text not null check (action in ('initialized', 'adjusted')),
  previous_on_hand integer check (previous_on_hand between 0 and 1000000),
  new_on_hand integer not null check (new_on_hand between 0 and 1000000),
  reason text not null check (reason = btrim(reason) and length(reason) between 1 and 500
    and reason !~ '[[:cntrl:]]'),
  created_at timestamptz not null default now(),
  foreign key (artwork_id, stock_key) references public.commerce_inventory(artwork_id, stock_key),
  check ((action = 'initialized' and previous_on_hand is null) or
    (action = 'adjusted' and previous_on_hand is not null))
);

create table public.commerce_orders (
  id uuid primary key,
  customer_id uuid references auth.users(id) on delete set null,
  request_items jsonb not null,
  reviewed_quote jsonb not null,
  status text not null default 'held' check (status in ('held', 'paid', 'released')),
  region text not null check (region in ('uk', 'international')),
  country_code text not null check (country_code ~ '^[A-Z]{2}$'),
  shipping_id uuid not null,
  shipping_name text not null,
  shipping_price_pence integer not null check (shipping_price_pence between 0 and 999999999),
  subtotal_pence bigint not null check (subtotal_pence > 0),
  currency text not null default 'gbp' check (currency = 'gbp'),
  session_expires_at bigint not null,
  session_creation_started_at timestamptz,
  session_id text unique,
  session_livemode boolean,
  payment_intent_id text unique,
  tax_pence integer check (tax_pence >= 0),
  total_pence bigint,
  delivery jsonb,
  created_at timestamptz not null default clock_timestamp(),
  paid_at timestamptz,
  check ((region = 'uk' and country_code = 'GB') or (region = 'international' and country_code <> 'GB')),
  check ((session_id is null and session_livemode is null) or
    (session_id is not null and session_livemode is not null)),
  check (session_id is null or session_creation_started_at is not null),
  check (
    (status = 'paid' and session_id is not null and payment_intent_id is not null
      and tax_pence is not null and total_pence is not null and delivery is not null
      and paid_at is not null and total_pence = subtotal_pence + shipping_price_pence + tax_pence)
    or (status <> 'paid' and payment_intent_id is null and tax_pence is null
      and total_pence is null and delivery is null and paid_at is null)
  )
);

create table public.commerce_order_items (
  order_id uuid not null references public.commerce_orders(id),
  artwork_id uuid not null,
  stock_key text not null,
  variant text not null check (variant in ('product', 'standard-unframed', 'standard-framed',
    'collector-unframed', 'collector-framed')),
  title text not null,
  unit_price_pence integer not null check (unit_price_pence between 1 and 999999999),
  quantity integer not null check (quantity between 1 and 2000000),
  primary key (order_id, artwork_id, variant),
  foreign key (artwork_id, stock_key) references public.commerce_inventory(artwork_id, stock_key),
  check ((variant = 'product' and stock_key = 'product') or
    (variant <> 'product' and stock_key = split_part(variant, '-', 1)))
);
create index commerce_order_items_stock_idx on public.commerce_order_items (artwork_id, stock_key, order_id);

alter table public.commerce_inventory enable row level security;
alter table public.commerce_inventory_adjustments enable row level security;
alter table public.commerce_orders enable row level security;
alter table public.commerce_order_items enable row level security;
revoke all on public.commerce_inventory, public.commerce_inventory_adjustments,
  public.commerce_orders, public.commerce_order_items
  from public, anon, authenticated, service_role;
revoke all on sequence public.commerce_inventory_adjustments_id_seq
  from public, anon, authenticated, service_role;

create function public.initialize_commerce_inventory(
  p_artwork_id uuid, p_publication_id uuid, p_stock_key text, p_on_hand integer, p_reason text
)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  publication public.native_publications%rowtype;
  edition jsonb;
  stock_edition_type text;
  stock_sale_limit integer;
begin
  if auth.uid() is null or not exists (
    select 1 from public.business_administrators a where a.user_id = auth.uid()
  ) then raise exception 'Administrator access required' using errcode = '42501'; end if;
  if p_artwork_id is null or p_publication_id is null or p_stock_key is null
    or p_stock_key not in ('product', 'standard', 'collector')
    or p_on_hand is null or p_on_hand not between 0 and 1000000
    or p_reason is null or length(btrim(p_reason)) not between 1 and 500
    or p_reason ~ '[[:cntrl:]]' then
    raise exception 'Invalid inventory initialization' using errcode = '22023';
  end if;

  select * into publication from public.native_publications p
    where p.artwork_id = p_artwork_id and p.publication_id = p_publication_id for update;
  if not found then raise exception 'Publication changed; reload and try again' using errcode = '40001'; end if;
  if exists (select 1 from public.commerce_inventory b
    where b.artwork_id = p_artwork_id and b.category <> publication.category) then
    raise exception 'Published product differs from inventory' using errcode = '22023';
  end if;
  if publication.category = 'print' and p_stock_key in ('standard', 'collector') then
    select value into edition from jsonb_array_elements(publication.print_editions)
      where value->>'edition' = p_stock_key;
    if not found then raise exception 'Print edition is unavailable' using errcode = '22023'; end if;
    stock_edition_type := edition->>'edition_type';
    stock_sale_limit := (edition->>'edition_size')::integer;
    if stock_edition_type is null or stock_edition_type not in ('open', 'limited') or
      (stock_edition_type = 'open' and stock_sale_limit is not null) or
      (stock_edition_type = 'limited' and (stock_sale_limit is null or stock_sale_limit not between 1 and 1000000)) then
      raise exception 'Invalid published edition settings' using errcode = '22023';
    end if;
  elsif publication.category <> 'print' and p_stock_key = 'product' then
    stock_sale_limit := case when publication.category = 'original' then 1 else null end;
  else
    raise exception 'Product option is unavailable' using errcode = '22023';
  end if;
  if stock_sale_limit is not null and p_on_hand > stock_sale_limit then
    raise exception 'Stock exceeds the sale limit' using errcode = '22023';
  end if;

  insert into public.commerce_inventory
    (artwork_id, stock_key, category, edition_type, sale_limit, on_hand)
    values (p_artwork_id, p_stock_key, publication.category, stock_edition_type, stock_sale_limit, p_on_hand)
    on conflict (artwork_id, stock_key) do nothing;
  if not found then raise exception 'Inventory already exists; reload and try again' using errcode = '40001'; end if;
  insert into public.commerce_inventory_adjustments
    (artwork_id, stock_key, actor_id, action, previous_on_hand, new_on_hand, reason)
    values (p_artwork_id, p_stock_key, auth.uid(), 'initialized', null, p_on_hand, btrim(p_reason));
end;
$$;

create function public.adjust_commerce_inventory(
  p_artwork_id uuid, p_publication_id uuid, p_stock_key text,
  p_on_hand integer, p_expected_revision integer, p_reason text
)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  publication public.native_publications%rowtype;
  balance public.commerce_inventory%rowtype;
  edition jsonb;
  held_quantity bigint;
begin
  if auth.uid() is null or not exists (
    select 1 from public.business_administrators a where a.user_id = auth.uid()
  ) then raise exception 'Administrator access required' using errcode = '42501'; end if;
  if p_artwork_id is null or p_publication_id is null or p_stock_key is null
    or p_stock_key not in ('product', 'standard', 'collector')
    or p_on_hand is null or p_on_hand not between 0 and 1000000
    or p_expected_revision is null or p_expected_revision < 1
    or p_reason is null or length(btrim(p_reason)) not between 1 and 500
    or p_reason ~ '[[:cntrl:]]' then
    raise exception 'Invalid inventory adjustment' using errcode = '22023';
  end if;

  select * into publication from public.native_publications p
    where p.artwork_id = p_artwork_id and p.publication_id = p_publication_id for share;
  if not found then raise exception 'Publication changed; reload and try again' using errcode = '40001'; end if;
  select * into balance from public.commerce_inventory b
    where b.artwork_id = p_artwork_id and b.stock_key = p_stock_key for update;
  if not found then raise exception 'Inventory not found' using errcode = '22023'; end if;
  if balance.revision <> p_expected_revision then
    raise exception 'Inventory changed; reload and try again' using errcode = '40001';
  end if;
  if publication.category is distinct from balance.category then
    raise exception 'Published product differs from inventory' using errcode = '22023';
  end if;
  if publication.category = 'print' then
    select value into edition from jsonb_array_elements(publication.print_editions)
      where value->>'edition' = p_stock_key;
    if not found or edition->>'edition_type' is distinct from balance.edition_type
      or (edition->>'edition_size')::integer is distinct from balance.sale_limit then
      raise exception 'Published edition differs from inventory' using errcode = '22023';
    end if;
  end if;
  if balance.sale_limit is not null and p_on_hand::bigint + balance.sold_quantity > balance.sale_limit then
    raise exception 'Stock exceeds the remaining sale limit' using errcode = '22023';
  end if;
  select coalesce(sum(i.quantity), 0) into held_quantity from public.commerce_order_items i
    join public.commerce_orders o on o.id = i.order_id
    where i.artwork_id = p_artwork_id and i.stock_key = p_stock_key and o.status = 'held';
  if p_on_hand < held_quantity then
    raise exception 'Stock cannot be lower than the quantity held' using errcode = '22023';
  end if;
  if p_on_hand = balance.on_hand then raise exception 'Inventory has not changed' using errcode = '22023'; end if;

  update public.commerce_inventory set on_hand = p_on_hand, revision = revision + 1, updated_at = now()
    where artwork_id = p_artwork_id and stock_key = p_stock_key;
  insert into public.commerce_inventory_adjustments
    (artwork_id, stock_key, actor_id, action, previous_on_hand, new_on_hand, reason)
    values (p_artwork_id, p_stock_key, auth.uid(), 'adjusted', balance.on_hand, p_on_hand, btrim(p_reason));
end;
$$;

create function public.list_commerce_inventory()
returns table (artwork_id uuid, stock_key text, category text, edition_type text,
  sale_limit integer, on_hand integer, held integer, available integer, sold_quantity text, revision integer)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if auth.uid() is null or not exists (
    select 1 from public.business_administrators a where a.user_id = auth.uid()
  ) then raise exception 'Administrator access required' using errcode = '42501'; end if;
  return query select b.artwork_id, b.stock_key, b.category, b.edition_type,
    b.sale_limit, b.on_hand, h.held::integer, (b.on_hand - h.held)::integer, b.sold_quantity::text, b.revision
    from public.commerce_inventory b cross join lateral (
      select coalesce(sum(i.quantity), 0)::bigint as held from public.commerce_order_items i
      join public.commerce_orders o on o.id = i.order_id
      where i.artwork_id = b.artwork_id and i.stock_key = b.stock_key and o.status = 'held'
    ) h order by b.artwork_id, b.stock_key;
end;
$$;

create function public.list_commerce_inventory_adjustments(p_artwork_id uuid, p_stock_key text)
returns table (actor_id uuid, action text, previous_on_hand integer, new_on_hand integer,
  reason text, created_at timestamptz)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if auth.uid() is null or not exists (
    select 1 from public.business_administrators a where a.user_id = auth.uid()
  ) then raise exception 'Administrator access required' using errcode = '42501'; end if;
  if p_artwork_id is null or p_stock_key is null
    or p_stock_key not in ('product', 'standard', 'collector') then
    raise exception 'Invalid inventory selection' using errcode = '22023';
  end if;
  return query select a.actor_id, a.action, a.previous_on_hand, a.new_on_hand, a.reason, a.created_at
    from public.commerce_inventory_adjustments a
    where a.artwork_id = p_artwork_id and a.stock_key = p_stock_key
    order by a.created_at desc, a.id desc limit 100;
end;
$$;

revoke all on function public.initialize_commerce_inventory(uuid, uuid, text, integer, text) from public, anon, authenticated;
revoke all on function public.adjust_commerce_inventory(uuid, uuid, text, integer, integer, text) from public, anon, authenticated;
revoke all on function public.list_commerce_inventory() from public, anon, authenticated;
revoke all on function public.list_commerce_inventory_adjustments(uuid, text) from public, anon, authenticated;
grant execute on function public.initialize_commerce_inventory(uuid, uuid, text, integer, text) to authenticated;
grant execute on function public.adjust_commerce_inventory(uuid, uuid, text, integer, integer, text) to authenticated;
grant execute on function public.list_commerce_inventory() to authenticated;
grant execute on function public.list_commerce_inventory_adjustments(uuid, text) to authenticated;
