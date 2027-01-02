-- Unverified development draft. Apply only after the inventory draft and only
-- in an isolated local database. No live payment integration exists.
-- These service-only functions do not verify Stripe; the separate, unverified
-- server layer must independently validate each authoritative payment outcome.
-- A started session is released only after the server verifies it is expired
-- and unpaid; the database cannot establish that fact by itself.

create function public.reserve_commerce_order(
  p_order_id uuid, p_customer_id uuid, p_items jsonb, p_region text, p_country_code text,
  p_shipping_id uuid, p_reviewed_quote jsonb
)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  canonical jsonb;
  existing public.commerce_orders%rowtype;
  rate public.shipping_rates%rowtype;
  publication public.native_publications%rowtype;
  balance public.commerce_inventory%rowtype;
  entry record;
  edition jsonb;
  item_price integer;
  held_quantity bigint;
  requested_quantity bigint;
  subtotal bigint := 0;
  lines jsonb := '[]'::jsonb;
  reviewed_lines jsonb;
  order_lines jsonb;
  started_at timestamptz;
  expiry bigint;
begin
  if p_order_id is null or p_customer_id is null or p_items is null or jsonb_typeof(p_items) is distinct from 'array'
    or p_region is null or p_region not in ('uk', 'international')
    or p_country_code is null or p_country_code !~ '^[A-Z]{2}$'
    or (p_region = 'uk' and p_country_code <> 'GB')
    or (p_region = 'international' and p_country_code = 'GB')
    or p_shipping_id is null or jsonb_typeof(p_reviewed_quote) is distinct from 'object'
    or jsonb_typeof(p_reviewed_quote->'lines') is distinct from 'array' then
    raise exception 'Invalid order request' using errcode = '22023';
  end if;
  if jsonb_array_length(p_items) not between 1 and 99 then
    raise exception 'Invalid order size' using errcode = '22023';
  end if;
  if exists (
    select 1 from jsonb_to_recordset(p_items) as x(artwork_id uuid, variant text, quantity integer)
    where x.artwork_id is null or x.variant is null
      or x.variant not in ('product', 'standard-unframed', 'standard-framed', 'collector-unframed', 'collector-framed')
      or x.quantity is null or x.quantity not between 1 and 2000000
  ) or exists (
    select 1 from jsonb_to_recordset(p_items) as x(artwork_id uuid, variant text, quantity integer)
    group by x.artwork_id, x.variant having count(*) > 1
  ) then raise exception 'Invalid order items' using errcode = '22023'; end if;
  select jsonb_agg(jsonb_build_object('artwork_id', x.artwork_id, 'variant', x.variant, 'quantity', x.quantity)
    order by x.artwork_id, x.variant) into canonical
    from jsonb_to_recordset(p_items) as x(artwork_id uuid, variant text, quantity integer);

  perform pg_advisory_xact_lock(hashtextextended('commerce_customer:' || p_customer_id::text, 0));
  perform pg_advisory_xact_lock(hashtextextended(p_order_id::text, 0));
  select * into existing from public.commerce_orders o where o.id = p_order_id for update;
  if found then
    if existing.customer_id is distinct from p_customer_id or existing.request_items is distinct from canonical
      or existing.region is distinct from p_region or existing.country_code is distinct from p_country_code
      or existing.shipping_id is distinct from p_shipping_id
      or existing.reviewed_quote is distinct from p_reviewed_quote then
      raise exception 'Order identifier already used for a different request' using errcode = '22023';
    end if;
    return jsonb_build_object('id', existing.id, 'status', existing.status,
      'sessionExpiresAt', existing.session_expires_at, 'subtotal', existing.subtotal_pence::text,
      'shippingPrice', existing.shipping_price_pence);
  end if;
  if exists (select 1 from public.commerce_orders o where o.customer_id = p_customer_id and o.status = 'held') then
    raise exception 'Customer already has a held order' using errcode = '23505';
  end if;

  select * into rate from public.shipping_rates s
    where s.id = p_shipping_id and s.region = p_region and s.enabled for share;
  if not found then raise exception 'Delivery option is unavailable' using errcode = '22023'; end if;
  perform 1 from public.native_publications p
    where p.artwork_id in (select x.artwork_id from jsonb_to_recordset(canonical) as x(artwork_id uuid))
    order by p.artwork_id for share;
  perform 1 from public.commerce_inventory b
    where (b.artwork_id, b.stock_key) in (
      select x.artwork_id, case when x.variant = 'product' then 'product' else split_part(x.variant, '-', 1) end
      from jsonb_to_recordset(canonical) as x(artwork_id uuid, variant text)
    ) order by b.artwork_id, b.stock_key for update;

  for entry in select x.artwork_id, x.variant, x.quantity,
    case when x.variant = 'product' then 'product' else split_part(x.variant, '-', 1) end as stock_key
    from jsonb_to_recordset(canonical) as x(artwork_id uuid, variant text, quantity integer)
    order by x.artwork_id, x.variant
  loop
    select * into publication from public.native_publications p where p.artwork_id = entry.artwork_id;
    if not found then raise exception 'Artwork is not published' using errcode = '22023'; end if;
    select * into balance from public.commerce_inventory b
      where b.artwork_id = entry.artwork_id and b.stock_key = entry.stock_key;
    if not found or balance.category is distinct from publication.category then
      raise exception 'Published artwork differs from inventory' using errcode = '22023';
    end if;
    if entry.variant = 'product' and publication.category <> 'print' then
      item_price := publication.price_pence;
    elsif entry.variant <> 'product' and publication.category = 'print' then
      select value into edition from jsonb_array_elements(publication.print_editions)
        where value->>'edition' = entry.stock_key;
      if not found or edition->>'edition_type' is distinct from balance.edition_type
        or (edition->>'edition_size')::integer is distinct from balance.sale_limit then
        raise exception 'Published edition differs from inventory' using errcode = '22023';
      end if;
      item_price := (edition->>case when entry.variant like '%-unframed'
        then 'unframed_price_pence' else 'framed_price_pence' end)::integer;
    else
      raise exception 'Product option is unavailable' using errcode = '22023';
    end if;
    if item_price is null or item_price not between 1 and 999999999 then
      raise exception 'Product option is unavailable' using errcode = '22023';
    end if;
    select coalesce(sum(i.quantity), 0) into held_quantity from public.commerce_order_items i
      join public.commerce_orders o on o.id = i.order_id
      where i.artwork_id = entry.artwork_id and i.stock_key = entry.stock_key and o.status = 'held';
    select sum(x.quantity) into requested_quantity
      from jsonb_to_recordset(canonical) as x(artwork_id uuid, variant text, quantity integer)
      where x.artwork_id = entry.artwork_id
        and (case when x.variant = 'product' then 'product' else split_part(x.variant, '-', 1) end) = entry.stock_key;
    if held_quantity + requested_quantity > balance.on_hand then
      raise exception 'Insufficient stock' using errcode = '22023';
    end if;
    subtotal := subtotal + item_price::bigint * entry.quantity;
    lines := lines || jsonb_build_array(jsonb_build_object('artworkId', entry.artwork_id,
      'variant', entry.variant, 'title', publication.title, 'quantity', entry.quantity, 'unitPrice', item_price));
  end loop;
  if subtotal + rate.price_pence not between 30 and 99999999 then
    raise exception 'Order exceeds supported checkout limits' using errcode = '22023';
  end if;
  select jsonb_agg(value order by value->>'artworkId', value->>'variant') into reviewed_lines
    from jsonb_array_elements(p_reviewed_quote->'lines');
  select jsonb_agg(value order by value->>'artworkId', value->>'variant') into order_lines
    from jsonb_array_elements(lines);
  if reviewed_lines is distinct from order_lines
    or p_reviewed_quote->'shippingName' is distinct from to_jsonb(rate.name)
    or p_reviewed_quote->'shippingPrice' is distinct from to_jsonb(rate.price_pence)
    or p_reviewed_quote->'subtotal' is distinct from to_jsonb(subtotal::text)
    or p_reviewed_quote->'total' is distinct from to_jsonb((subtotal + rate.price_pence)::text) then
    raise exception 'Reviewed quote changed' using errcode = '40001';
  end if;

  started_at := clock_timestamp();
  expiry := floor(extract(epoch from started_at))::bigint + 2100;
  insert into public.commerce_orders (id, customer_id, request_items, reviewed_quote, region, country_code,
    shipping_id, shipping_name, shipping_price_pence, subtotal_pence, session_expires_at, created_at)
  values (p_order_id, p_customer_id, canonical, p_reviewed_quote, p_region, p_country_code,
    rate.id, rate.name, rate.price_pence, subtotal, expiry, started_at);
  insert into public.commerce_order_items (order_id, artwork_id, stock_key, variant, title, quantity, unit_price_pence)
    select p_order_id, x."artworkId",
      case when x.variant = 'product' then 'product' else split_part(x.variant, '-', 1) end,
      x.variant, x.title, x.quantity, x."unitPrice"
    from jsonb_to_recordset(lines) as x("artworkId" uuid, variant text, title text, quantity integer, "unitPrice" integer);
  return jsonb_build_object('id', p_order_id, 'status', 'held',
    'sessionExpiresAt', expiry, 'subtotal', subtotal::text, 'shippingPrice', rate.price_pence);
end;
$$;

create function public.begin_commerce_checkout_session(p_order_id uuid, p_customer_id uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare item public.commerce_orders%rowtype;
begin
  if p_order_id is null or p_customer_id is null then
    raise exception 'Customer order not found' using errcode = '42501';
  end if;
  select * into item from public.commerce_orders
    where id = p_order_id and customer_id = p_customer_id for update;
  if not found then raise exception 'Customer order not found' using errcode = '42501'; end if;
  if item.status <> 'held' then raise exception 'Order is already settled' using errcode = '22023'; end if;
  if item.session_creation_started_at is null then
    update public.commerce_orders set session_creation_started_at = clock_timestamp() where id = p_order_id;
  end if;
end;
$$;

create function public.attach_commerce_checkout_session(
  p_order_id uuid, p_session_id text, p_expires_at bigint
)
returns void language plpgsql security definer set search_path = ''
as $$
declare item public.commerce_orders%rowtype;
begin
  if p_order_id is null or p_session_id is null or p_session_id !~ '^cs_test_[a-zA-Z0-9]+$'
    or p_expires_at is null then
    raise exception 'Invalid sandbox checkout session' using errcode = '22023';
  end if;
  select * into item from public.commerce_orders where id = p_order_id for update;
  if not found then raise exception 'Order not found' using errcode = '22023'; end if;
  if item.session_id is not null then
    if item.session_id is distinct from p_session_id or item.session_livemode is distinct from false
      or item.session_expires_at is distinct from p_expires_at then
      raise exception 'A different session is already attached' using errcode = '22023';
    end if;
    return;
  end if;
  if item.status <> 'held' or item.session_creation_started_at is null
    or item.session_expires_at is distinct from p_expires_at then
    raise exception 'Session does not match the held order' using errcode = '22023';
  end if;
  update public.commerce_orders set session_id = p_session_id, session_livemode = false where id = p_order_id;
end;
$$;

create function public.get_commerce_customer_order(p_order_id uuid, p_customer_id uuid)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare result jsonb;
begin
  if p_order_id is null or p_customer_id is null then
    raise exception 'Customer order not found' using errcode = '42501';
  end if;
  select jsonb_build_object(
    'id', o.id, 'status', o.status, 'countryCode', o.country_code,
    'shippingName', o.shipping_name, 'shippingPrice', o.shipping_price_pence,
    'subtotal', o.subtotal_pence::text, 'sessionExpiresAt', o.session_expires_at,
    'sessionId', o.session_id, 'createdAt', o.created_at,
    'lines', (select jsonb_agg(jsonb_build_object(
      'artworkId', i.artwork_id, 'variant', i.variant, 'title', i.title,
      'quantity', i.quantity, 'unitPrice', i.unit_price_pence)
      order by i.artwork_id, i.variant)
      from public.commerce_order_items i where i.order_id = o.id)
  ) into result from public.commerce_orders o
    where o.id = p_order_id and o.customer_id = p_customer_id;
  if not found then raise exception 'Customer order not found' using errcode = '42501'; end if;
  return result;
end;
$$;

create function public.list_commerce_customer_orders(p_customer_id uuid)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare result jsonb;
begin
  if p_customer_id is null then raise exception 'Customer required' using errcode = '42501'; end if;
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', selected.id, 'status', selected.status, 'createdAt', selected.created_at,
    'total', (selected.subtotal_pence + selected.shipping_price_pence)::text)
    order by (selected.status = 'held') desc, selected.created_at desc, selected.id), '[]'::jsonb)
    into result from (
      select o.id, o.status, o.created_at, o.subtotal_pence, o.shipping_price_pence
      from public.commerce_orders o where o.customer_id = p_customer_id
      order by (o.status = 'held') desc, o.created_at desc, o.id limit 50
    ) selected;
  return result;
end;
$$;

create function public.get_commerce_order_session(p_session_id text)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare result jsonb;
begin
  if p_session_id is null or p_session_id !~ '^cs_test_[a-zA-Z0-9]+$' then
    raise exception 'Invalid sandbox session' using errcode = '22023';
  end if;
  select jsonb_build_object('id', o.id, 'status', o.status, 'countryCode', o.country_code,
    'shippingPrice', o.shipping_price_pence, 'subtotal', o.subtotal_pence::text,
    'sessionExpiresAt', o.session_expires_at, 'sessionId', o.session_id)
    into result from public.commerce_orders o
    where o.session_id = p_session_id and o.session_livemode = false;
  if not found then raise exception 'Sandbox session not found' using errcode = '42501'; end if;
  return result;
end;
$$;

create function public.list_commerce_catalogue_stock()
returns table (artwork_id uuid, category text, stock_key text, on_hand integer,
  held integer, available integer, sold_quantity text, edition_type text, sale_limit integer, revision integer)
language sql stable security definer set search_path = ''
as $$
  select b.artwork_id, b.category, b.stock_key, b.on_hand,
    h.held::integer, (b.on_hand - h.held)::integer, b.sold_quantity::text,
    b.edition_type, b.sale_limit, b.revision
  from public.commerce_inventory b
  cross join lateral (
    select coalesce(sum(i.quantity), 0) as held
    from public.commerce_order_items i
    join public.commerce_orders o on o.id = i.order_id
    where i.artwork_id = b.artwork_id and i.stock_key = b.stock_key and o.status = 'held'
  ) h
  order by b.artwork_id, b.stock_key
$$;

create function public.settle_commerce_order_paid(
  p_order_id uuid, p_session_id text, p_payment_intent_id text,
  p_currency text, p_amount_subtotal bigint, p_tax integer, p_total bigint, p_delivery jsonb
)
returns text language plpgsql security definer set search_path = ''
as $$
declare
  item public.commerce_orders%rowtype;
  entry record;
begin
  if p_order_id is null or p_session_id is null or p_session_id !~ '^cs_test_[a-zA-Z0-9]+$'
    or p_payment_intent_id is null or p_payment_intent_id !~ '^pi_[a-zA-Z0-9]+$'
    or p_currency is distinct from 'gbp' or p_amount_subtotal is null or p_amount_subtotal not between 1 and 99999999
    or p_tax is null or p_tax < 0 or p_total is null or p_total not between 1 and 99999999
    or jsonb_typeof(p_delivery) is distinct from 'object' or length(p_delivery::text) > 4000
    or not (p_delivery ?& array['email', 'name', 'address', 'address2', 'city', 'postcode', 'country', 'countryCode'])
    or jsonb_typeof(p_delivery->'email') is distinct from 'string'
    or jsonb_typeof(p_delivery->'name') is distinct from 'string'
    or jsonb_typeof(p_delivery->'address') is distinct from 'string'
    or jsonb_typeof(p_delivery->'address2') is distinct from 'string'
    or jsonb_typeof(p_delivery->'city') is distinct from 'string'
    or jsonb_typeof(p_delivery->'postcode') is distinct from 'string'
    or jsonb_typeof(p_delivery->'country') is distinct from 'string'
    or jsonb_typeof(p_delivery->'countryCode') is distinct from 'string' then
    raise exception 'Invalid sandbox payment settlement' using errcode = '22023';
  end if;
  select * into item from public.commerce_orders where id = p_order_id for update;
  if not found or item.session_id is distinct from p_session_id or item.session_livemode is distinct from false
    or p_amount_subtotal <> item.subtotal_pence + item.shipping_price_pence
    or p_total <> p_amount_subtotal + p_tax or p_delivery->>'countryCode' is distinct from item.country_code then
    raise exception 'Sandbox payment does not match the order' using errcode = '22023';
  end if;
  if item.status = 'paid' then
    if item.payment_intent_id is distinct from p_payment_intent_id or item.tax_pence is distinct from p_tax
      or item.total_pence is distinct from p_total or item.delivery is distinct from p_delivery then
      raise exception 'Order was settled differently' using errcode = '22023';
    end if;
    return 'paid';
  end if;
  if item.status <> 'held' then raise exception 'Order is already released' using errcode = '22023'; end if;
  perform 1 from public.commerce_inventory b
    where (b.artwork_id, b.stock_key) in (
      select i.artwork_id, i.stock_key from public.commerce_order_items i where i.order_id = p_order_id
    ) order by b.artwork_id, b.stock_key for update;
  for entry in select i.artwork_id, i.stock_key, sum(i.quantity)::integer as quantity
    from public.commerce_order_items i where i.order_id = p_order_id
    group by i.artwork_id, i.stock_key order by i.artwork_id, i.stock_key
  loop
    update public.commerce_inventory b set on_hand = b.on_hand - entry.quantity,
      sold_quantity = b.sold_quantity + entry.quantity, revision = b.revision + 1, updated_at = now()
      where b.artwork_id = entry.artwork_id and b.stock_key = entry.stock_key;
  end loop;
  update public.commerce_orders set status = 'paid', payment_intent_id = p_payment_intent_id,
    tax_pence = p_tax, total_pence = p_total, delivery = p_delivery, paid_at = clock_timestamp()
    where id = p_order_id;
  return 'paid';
end;
$$;

create function public.release_commerce_order(p_order_id uuid, p_session_id text)
returns text language plpgsql security definer set search_path = ''
as $$
declare item public.commerce_orders%rowtype;
begin
  if p_order_id is null or (p_session_id is not null and p_session_id !~ '^cs_test_[a-zA-Z0-9]+$') then
    raise exception 'Invalid sandbox session' using errcode = '22023';
  end if;
  select * into item from public.commerce_orders where id = p_order_id for update;
  if not found or (p_session_id is null and
      (item.session_id is not null or item.session_creation_started_at is not null))
    or (p_session_id is not null and
      (item.session_id is distinct from p_session_id or item.session_livemode is distinct from false)) then
    raise exception 'Session does not match the order' using errcode = '22023';
  end if;
  if item.status = 'released' then return 'released'; end if;
  if item.status <> 'held' then raise exception 'A paid order cannot be released' using errcode = '22023'; end if;
  perform 1 from public.commerce_inventory b
    where (b.artwork_id, b.stock_key) in (
      select i.artwork_id, i.stock_key from public.commerce_order_items i where i.order_id = p_order_id
    ) order by b.artwork_id, b.stock_key for update;
  update public.commerce_orders set status = 'released' where id = p_order_id;
  return 'released';
end;
$$;

revoke all on function public.reserve_commerce_order(uuid, uuid, jsonb, text, text, uuid, jsonb) from public, anon, authenticated;
revoke all on function public.begin_commerce_checkout_session(uuid, uuid) from public, anon, authenticated;
revoke all on function public.attach_commerce_checkout_session(uuid, text, bigint) from public, anon, authenticated;
revoke all on function public.get_commerce_customer_order(uuid, uuid) from public, anon, authenticated;
revoke all on function public.list_commerce_customer_orders(uuid) from public, anon, authenticated;
revoke all on function public.get_commerce_order_session(text) from public, anon, authenticated;
revoke all on function public.list_commerce_catalogue_stock() from public, anon, authenticated;
revoke all on function public.settle_commerce_order_paid(uuid, text, text, text, bigint, integer, bigint, jsonb) from public, anon, authenticated;
revoke all on function public.release_commerce_order(uuid, text) from public, anon, authenticated;
grant execute on function public.reserve_commerce_order(uuid, uuid, jsonb, text, text, uuid, jsonb) to service_role;
grant execute on function public.begin_commerce_checkout_session(uuid, uuid) to service_role;
grant execute on function public.attach_commerce_checkout_session(uuid, text, bigint) to service_role;
grant execute on function public.get_commerce_customer_order(uuid, uuid) to service_role;
grant execute on function public.list_commerce_customer_orders(uuid) to service_role;
grant execute on function public.get_commerce_order_session(text) to service_role;
grant execute on function public.list_commerce_catalogue_stock() to service_role;
grant execute on function public.settle_commerce_order_paid(uuid, text, text, text, bigint, integer, bigint, jsonb) to service_role;
grant execute on function public.release_commerce_order(uuid, text) to service_role;
