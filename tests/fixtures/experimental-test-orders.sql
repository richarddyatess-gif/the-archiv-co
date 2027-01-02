-- Local simulation only. This is not a payment or production order system.
create table public.experimental_test_orders (
  id uuid primary key references public.native_stock_holds(id),
  owner_digest text not null check (owner_digest ~ '^[0-9a-f]{64}$'),
  region text not null check (region in ('uk', 'international')),
  shipping_id uuid not null,
  shipping_name text not null,
  shipping_price_pence integer not null check (shipping_price_pence between 0 and 999999999),
  subtotal_pence bigint not null check (subtotal_pence >= 0),
  total_pence bigint not null check (total_pence = subtotal_pence + shipping_price_pence)
);
alter table public.experimental_test_orders enable row level security;
revoke all on public.experimental_test_orders from public, anon, authenticated, service_role;

create function public.get_experimental_test_order(p_order_id uuid, p_owner_digest text)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare result jsonb;
begin
  if p_order_id is null or p_owner_digest is null or p_owner_digest !~ '^[0-9a-f]{64}$' then
    raise exception 'Invalid test order' using errcode = '22023';
  end if;
  select jsonb_build_object(
    'id', o.id, 'status', h.status, 'createdAt', h.created_at, 'expiresAt', h.expires_at,
    'region', o.region, 'shippingName', o.shipping_name, 'shippingPrice', o.shipping_price_pence,
    'subtotal', o.subtotal_pence::text, 'total', o.total_pence::text,
    'lines', (select jsonb_agg(jsonb_build_object(
      'artworkId', i.artwork_id, 'variant', i.variant, 'title', i.title,
      'unitPrice', i.unit_price_pence, 'quantity', i.quantity
    ) order by i.artwork_id, i.variant) from public.native_stock_hold_items i where i.hold_id = o.id)
  ) into result
  from public.experimental_test_orders o join public.native_stock_holds h on h.id = o.id
  where o.id = p_order_id and o.owner_digest = p_owner_digest;
  if not found then raise exception 'Test order not found' using errcode = '42501'; end if;
  return result;
end;
$$;

create or replace function public.create_experimental_test_order(
  p_order_id uuid, p_owner_digest text, p_items jsonb, p_region text, p_shipping_id uuid,
  p_reviewed_quote jsonb
)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  existing public.experimental_test_orders%rowtype;
  rate public.shipping_rates%rowtype;
  subtotal bigint;
  result jsonb;
  reviewed_lines jsonb;
  order_lines jsonb;
begin
  if p_order_id is null or p_owner_digest is null or p_owner_digest !~ '^[0-9a-f]{64}$'
    or p_region is null or p_region not in ('uk', 'international') or p_shipping_id is null
    or jsonb_typeof(p_reviewed_quote) is distinct from 'object'
    or jsonb_typeof(p_reviewed_quote->'lines') is distinct from 'array' then
    raise exception 'Invalid test order' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_order_id::text, 0));
  select * into existing from public.experimental_test_orders where id = p_order_id;
  if found then
    if existing.owner_digest <> p_owner_digest then raise exception 'Test order not found' using errcode = '42501'; end if;
    if existing.region <> p_region or existing.shipping_id <> p_shipping_id then
      raise exception 'Test order identifier already used for a different order' using errcode = '22023';
    end if;
    perform public.reserve_experimental_native_stock(p_order_id, p_items);
  else
    if exists (select 1 from public.native_stock_holds where id = p_order_id) then
      raise exception 'Test order identifier is already in use' using errcode = '22023';
    end if;

    select * into rate from public.shipping_rates s
      where s.id = p_shipping_id and s.region = p_region and s.enabled for share;
    if not found then raise exception 'Delivery option is unavailable' using errcode = '22023'; end if;
    perform public.reserve_experimental_native_stock(p_order_id, p_items);
    select sum(i.unit_price_pence::bigint * i.quantity) into subtotal
      from public.native_stock_hold_items i where i.hold_id = p_order_id;
    insert into public.experimental_test_orders (
      id, owner_digest, region, shipping_id, shipping_name, shipping_price_pence, subtotal_pence, total_pence
    ) values (p_order_id, p_owner_digest, p_region, rate.id, rate.name, rate.price_pence,
      subtotal, subtotal + rate.price_pence);
  end if;
  result := public.get_experimental_test_order(p_order_id, p_owner_digest);
  select jsonb_agg(value order by value->>'artworkId', value->>'variant') into reviewed_lines
    from jsonb_array_elements(p_reviewed_quote->'lines');
  select jsonb_agg(value order by value->>'artworkId', value->>'variant') into order_lines
    from jsonb_array_elements(result->'lines');
  if reviewed_lines is distinct from order_lines
    or p_reviewed_quote->'shippingName' is distinct from result->'shippingName'
    or p_reviewed_quote->'shippingPrice' is distinct from result->'shippingPrice'
    or p_reviewed_quote->'subtotal' is distinct from result->'subtotal'
    or p_reviewed_quote->'total' is distinct from result->'total' then
    raise exception 'Reviewed quote changed' using errcode = '40001';
  end if;
  return result;
end;
$$;

create function public.settle_experimental_test_order(p_order_id uuid, p_owner_digest text, p_outcome text)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
begin
  perform public.get_experimental_test_order(p_order_id, p_owner_digest);
  perform public.settle_experimental_native_stock(p_order_id, p_outcome);
  return public.get_experimental_test_order(p_order_id, p_owner_digest);
end;
$$;

revoke all on function public.get_experimental_test_order(uuid, text) from public, anon, authenticated;
revoke all on function public.create_experimental_test_order(uuid, text, jsonb, text, uuid, jsonb) from public, anon, authenticated;
revoke all on function public.settle_experimental_test_order(uuid, text, text) from public, anon, authenticated;
grant execute on function public.get_experimental_test_order(uuid, text) to service_role;
grant execute on function public.create_experimental_test_order(uuid, text, jsonb, text, uuid, jsonb) to service_role;
grant execute on function public.settle_experimental_test_order(uuid, text, text) to service_role;
