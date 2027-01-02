-- Local sandbox prototype only. Never apply this fixture to a hosted database.
create or replace function public.settle_experimental_stripe_session(p_session_id text, p_outcome text)
returns text language plpgsql security definer set search_path = ''
as $$
declare item public.experimental_stripe_orders%rowtype;
begin
  if p_outcome not in ('sold', 'released') or p_outcome is null then
    raise exception 'Invalid test outcome' using errcode = '22023';
  end if;
  select * into item from public.experimental_stripe_orders where session_id = p_session_id for update;
  if not found then raise exception 'Test session not found' using errcode = '42501'; end if;
  if p_outcome = 'sold' and item.snapshot->>'taxCountry' is not null then
    raise exception 'Test tax orders require tax settlement' using errcode = '22023';
  end if;
  return public.settle_experimental_native_stock(item.id, p_outcome);
end;
$$;

create function public.create_experimental_stripe_tax_order(
  p_order_id uuid, p_owner_digest text, p_items jsonb, p_region text, p_shipping_id uuid,
  p_reviewed_quote jsonb, p_delivery jsonb, p_tax_country text
)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare result jsonb;
  existed boolean;
begin
  if p_tax_country is null or p_tax_country !~ '^[A-Z]{2}$' or
    (p_region = 'uk' and p_tax_country <> 'GB') or
    (p_region = 'international' and p_tax_country = 'GB') or
    p_delivery->>'countryCode' is distinct from p_tax_country then
    raise exception 'Invalid test tax country' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_order_id::text, 0));
  select exists(select 1 from public.experimental_stripe_orders where id = p_order_id) into existed;
  result := public.create_experimental_stripe_order_with_delivery(
    p_order_id, p_owner_digest, p_items, p_region, p_shipping_id, p_reviewed_quote, p_delivery
  );
  if existed then
    if result->>'taxCountry' is distinct from p_tax_country then
      raise exception 'Test tax checkout does not match the existing order' using errcode = '22023';
    end if;
  else
    update public.experimental_stripe_orders set snapshot = snapshot || jsonb_build_object('taxCountry', p_tax_country)
      where id = p_order_id;
    result := result || jsonb_build_object('taxCountry', p_tax_country);
  end if;
  return result;
end;
$$;

create function public.settle_experimental_stripe_tax_session(
  p_session_id text, p_tax integer, p_total integer, p_delivery jsonb
)
returns text language plpgsql security definer set search_path = ''
as $$
declare item public.experimental_stripe_orders%rowtype;
  old_status text;
  old_delivery jsonb;
  base_total bigint;
begin
  select * into item from public.experimental_stripe_orders where session_id = p_session_id for update;
  if not found or item.snapshot->>'taxCountry' is null or p_tax is null or p_tax < 0 or
    p_total is null or p_total < 1 or jsonb_typeof(p_delivery) is distinct from 'object' or
    p_delivery->>'countryCode' is distinct from item.snapshot->>'taxCountry' then
    raise exception 'Invalid test tax settlement' using errcode = '22023';
  end if;
  base_total := (item.snapshot->>'subtotal')::bigint + (item.snapshot->>'shippingPrice')::bigint;
  if base_total + p_tax <> p_total then
    raise exception 'Test tax total does not match the order' using errcode = '22023';
  end if;
  select status into old_status from public.native_stock_holds where id = item.id;
  if old_status = 'sold' then
    select details into old_delivery from public.experimental_stripe_deliveries where order_id = item.id;
    if (item.snapshot->>'tax')::integer is distinct from p_tax or
      (item.snapshot->>'total')::integer is distinct from p_total or old_delivery is distinct from p_delivery then
      raise exception 'Test tax order already settled differently' using errcode = '22023';
    end if;
    return 'sold';
  end if;
  if old_status <> 'held' then raise exception 'Test stock is already settled' using errcode = '22023'; end if;
  perform public.settle_experimental_native_stock(item.id, 'sold');
  update public.experimental_stripe_orders
    set snapshot = snapshot || jsonb_build_object('tax', p_tax, 'total', p_total::text) where id = item.id;
  update public.experimental_stripe_deliveries set details = p_delivery where order_id = item.id;
  if not found then raise exception 'Test delivery is missing' using errcode = '22023'; end if;
  return 'sold';
end;
$$;

revoke all on function public.create_experimental_stripe_tax_order(uuid, text, jsonb, text, uuid, jsonb, jsonb, text) from public, anon, authenticated;
revoke all on function public.settle_experimental_stripe_tax_session(text, integer, integer, jsonb) from public, anon, authenticated;
grant execute on function public.create_experimental_stripe_tax_order(uuid, text, jsonb, text, uuid, jsonb, jsonb, text) to service_role;
grant execute on function public.settle_experimental_stripe_tax_session(text, integer, integer, jsonb) to service_role;
