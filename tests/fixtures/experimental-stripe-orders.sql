-- Local Stripe sandbox prototype only. This is not a production order system.
create table public.experimental_stripe_orders (
  id uuid primary key references public.native_stock_holds(id),
  owner_digest text not null check (owner_digest ~ '^[0-9a-f]{64}$'),
  region text not null check (region in ('uk', 'international')),
  shipping_id uuid not null,
  reviewed_quote jsonb not null,
  snapshot jsonb not null,
  session_expires_at bigint not null,
  session_id text unique check (session_id is null or session_id ~ '^cs_test_[a-zA-Z0-9]+$')
);
alter table public.experimental_stripe_orders enable row level security;
revoke all on public.experimental_stripe_orders from public, anon, authenticated, service_role;

create function public.create_experimental_stripe_order(
  p_order_id uuid, p_owner_digest text, p_items jsonb, p_region text, p_shipping_id uuid, p_reviewed_quote jsonb
)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare existing public.experimental_stripe_orders%rowtype;
  result jsonb;
  expiry bigint;
  hold_status text;
begin
  if p_order_id is null or p_owner_digest is null or p_owner_digest !~ '^[0-9a-f]{64}$' then
    raise exception 'Invalid test order' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_order_id::text, 0));
  select * into existing from public.experimental_stripe_orders where id = p_order_id;
  if found then
    if existing.owner_digest <> p_owner_digest then raise exception 'Test order not found' using errcode = '42501'; end if;
    if existing.region is distinct from p_region or existing.shipping_id is distinct from p_shipping_id
      or existing.reviewed_quote is distinct from p_reviewed_quote then
      raise exception 'Test order identifier already used for a different order' using errcode = '22023';
    end if;
    perform public.reserve_experimental_native_stock(p_order_id, p_items);
    result := existing.snapshot;
    expiry := existing.session_expires_at;
  else
    result := public.create_experimental_test_order(p_order_id, p_owner_digest, p_items, p_region, p_shipping_id, p_reviewed_quote);
    if jsonb_array_length(result->'lines') > 99 or (result->>'total')::bigint not between 30 and 99999999 then
      raise exception 'Test order exceeds Stripe checkout limits' using errcode = '22023';
    end if;
    delete from public.experimental_test_orders where id = p_order_id;
    expiry := floor(extract(epoch from (result->>'createdAt')::timestamptz))::bigint + 2100;
    insert into public.experimental_stripe_orders
      (id, owner_digest, region, shipping_id, reviewed_quote, snapshot, session_expires_at)
    values (p_order_id, p_owner_digest, p_region, p_shipping_id, p_reviewed_quote, result, expiry);
  end if;
  select status into hold_status from public.native_stock_holds where id = p_order_id;
  return result || jsonb_build_object('sessionExpiresAt', expiry, 'holdStatus', hold_status, 'sessionId', existing.session_id);
end;
$$;

create function public.get_experimental_stripe_order(p_order_id uuid, p_owner_digest text)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare result jsonb;
begin
  select o.snapshot || jsonb_build_object('sessionId', o.session_id, 'holdStatus', h.status,
    'sessionExpiresAt', o.session_expires_at)
    into result from public.experimental_stripe_orders o
    join public.native_stock_holds h on h.id = o.id
    where o.id = p_order_id and o.owner_digest = p_owner_digest;
  if not found then raise exception 'Test order not found' using errcode = '42501'; end if;
  return result;
end;
$$;

create function public.attach_experimental_stripe_session(p_order_id uuid, p_owner_digest text, p_session_id text)
returns void language plpgsql security definer set search_path = ''
as $$
declare item public.experimental_stripe_orders%rowtype;
begin
  if p_session_id is null or p_session_id !~ '^cs_test_[a-zA-Z0-9]+$' then
    raise exception 'Invalid test session' using errcode = '22023';
  end if;
  select * into item from public.experimental_stripe_orders where id = p_order_id for update;
  if not found or item.owner_digest is distinct from p_owner_digest then
    raise exception 'Test order not found' using errcode = '42501';
  end if;
  if item.session_id is not null and item.session_id <> p_session_id then
    raise exception 'A different session is already attached' using errcode = '22023';
  end if;
  update public.experimental_stripe_orders set session_id = p_session_id where id = p_order_id;
end;
$$;

create function public.get_experimental_stripe_session(p_session_id text)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare result jsonb;
begin
  select o.snapshot || jsonb_build_object('sessionId', o.session_id, 'holdStatus', h.status,
    'sessionExpiresAt', o.session_expires_at)
    into result from public.experimental_stripe_orders o
    join public.native_stock_holds h on h.id = o.id where o.session_id = p_session_id;
  if not found then raise exception 'Test session not found' using errcode = '42501'; end if;
  return result;
end;
$$;

create function public.settle_experimental_stripe_session(p_session_id text, p_outcome text)
returns text language plpgsql security definer set search_path = ''
as $$
declare order_id uuid;
begin
  if p_outcome not in ('sold', 'released') or p_outcome is null then
    raise exception 'Invalid test outcome' using errcode = '22023';
  end if;
  select id into order_id from public.experimental_stripe_orders where session_id = p_session_id for update;
  if not found then raise exception 'Test session not found' using errcode = '42501'; end if;
  return public.settle_experimental_native_stock(order_id, p_outcome);
end;
$$;

revoke all on function public.create_experimental_stripe_order(uuid, text, jsonb, text, uuid, jsonb) from public, anon, authenticated;
revoke all on function public.get_experimental_stripe_order(uuid, text) from public, anon, authenticated;
revoke all on function public.attach_experimental_stripe_session(uuid, text, text) from public, anon, authenticated;
revoke all on function public.get_experimental_stripe_session(text) from public, anon, authenticated;
revoke all on function public.settle_experimental_stripe_session(text, text) from public, anon, authenticated;
grant execute on function public.create_experimental_stripe_order(uuid, text, jsonb, text, uuid, jsonb) to service_role;
grant execute on function public.get_experimental_stripe_order(uuid, text) to service_role;
grant execute on function public.attach_experimental_stripe_session(uuid, text, text) to service_role;
grant execute on function public.get_experimental_stripe_session(text) to service_role;
grant execute on function public.settle_experimental_stripe_session(text, text) to service_role;

-- Fictional delivery information for the local sandbox only.
create table public.experimental_stripe_deliveries (
  order_id uuid primary key references public.experimental_stripe_orders(id),
  details jsonb not null,
  fulfilment_status text not null default 'unfulfilled' check (fulfilment_status in ('unfulfilled', 'preparing', 'shipped')),
  tracking text,
  revision integer not null default 1 check (revision > 0),
  check (fulfilment_status <> 'shipped' or (tracking is not null and length(btrim(tracking)) > 0))
);
alter table public.experimental_stripe_deliveries enable row level security;
revoke all on public.experimental_stripe_deliveries from public, anon, authenticated, service_role;

create function public.create_experimental_stripe_order_with_delivery(
  p_order_id uuid, p_owner_digest text, p_items jsonb, p_region text, p_shipping_id uuid,
  p_reviewed_quote jsonb, p_delivery jsonb
)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare result jsonb;
  existing jsonb;
begin
  if jsonb_typeof(p_delivery) is distinct from 'object' or
    not (p_delivery ?& array['email', 'name', 'address', 'address2', 'city', 'postcode', 'country']) or
    jsonb_typeof(p_delivery->'email') is distinct from 'string' or
    jsonb_typeof(p_delivery->'name') is distinct from 'string' or
    jsonb_typeof(p_delivery->'address') is distinct from 'string' or
    jsonb_typeof(p_delivery->'address2') is distinct from 'string' or
    jsonb_typeof(p_delivery->'city') is distinct from 'string' or
    jsonb_typeof(p_delivery->'postcode') is distinct from 'string' or
    jsonb_typeof(p_delivery->'country') is distinct from 'string' or
    length(p_delivery::text) > 4000 then
    raise exception 'Invalid test delivery details' using errcode = '22023';
  end if;
  result := public.create_experimental_stripe_order(
    p_order_id, p_owner_digest, p_items, p_region, p_shipping_id, p_reviewed_quote
  );
  insert into public.experimental_stripe_deliveries (order_id, details)
    values (p_order_id, p_delivery) on conflict (order_id) do nothing;
  select details into existing from public.experimental_stripe_deliveries where order_id = p_order_id;
  if existing is distinct from p_delivery then
    raise exception 'Test delivery details changed' using errcode = '22023';
  end if;
  return result;
end;
$$;

create function public.list_experimental_stripe_deliveries()
returns jsonb language sql stable security definer set search_path = ''
as $$
  select coalesce(jsonb_agg(item), '[]'::jsonb) from (
    select o.id, o.snapshot, d.details, h.status, d.fulfilment_status, d.tracking, d.revision
    from public.experimental_stripe_orders o
    join public.experimental_stripe_deliveries d on d.order_id = o.id
    join public.native_stock_holds h on h.id = o.id
    order by h.created_at desc, o.id
    limit 100
  ) item;
$$;

revoke all on function public.create_experimental_stripe_order_with_delivery(uuid, text, jsonb, text, uuid, jsonb, jsonb) from public, anon, authenticated;
revoke all on function public.list_experimental_stripe_deliveries() from public, anon, authenticated;
grant execute on function public.create_experimental_stripe_order_with_delivery(uuid, text, jsonb, text, uuid, jsonb, jsonb) to service_role;
grant execute on function public.list_experimental_stripe_deliveries() to service_role;

create function public.update_experimental_stripe_fulfilment(
  p_order_id uuid, p_status text, p_tracking text, p_expected_revision integer
)
returns void language plpgsql security definer set search_path = ''
as $$
declare existing public.experimental_stripe_deliveries%rowtype;
  hold_status text;
begin
  if p_status is null or p_status not in ('preparing', 'shipped') or
    p_expected_revision is null or p_expected_revision < 1 or
    (p_tracking is not null and (length(p_tracking) > 200 or p_tracking ~ '[[:cntrl:]]')) or
    (p_status = 'shipped' and (p_tracking is null or length(btrim(p_tracking)) = 0)) then
    raise exception 'Invalid test fulfilment details' using errcode = '22023';
  end if;
  select * into existing from public.experimental_stripe_deliveries where order_id = p_order_id for update;
  if not found then raise exception 'Test order not found' using errcode = '22023'; end if;
  select status into hold_status from public.native_stock_holds where id = p_order_id;
  if hold_status <> 'sold' then raise exception 'Test payment is not confirmed' using errcode = '22023'; end if;
  if existing.revision <> p_expected_revision then raise exception 'Test order changed' using errcode = '40001'; end if;
  if existing.fulfilment_status = 'shipped' and p_status <> 'shipped' then
    raise exception 'Shipped test orders cannot move backwards' using errcode = '22023';
  end if;
  update public.experimental_stripe_deliveries set fulfilment_status = p_status,
    tracking = nullif(btrim(p_tracking), ''), revision = revision + 1 where order_id = p_order_id;
end;
$$;

revoke all on function public.update_experimental_stripe_fulfilment(uuid, text, text, integer) from public, anon, authenticated;
grant execute on function public.update_experimental_stripe_fulfilment(uuid, text, text, integer) to service_role;
