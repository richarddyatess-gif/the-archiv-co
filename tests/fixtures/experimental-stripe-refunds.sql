-- Local sandbox prototype only. Never apply this fixture to a hosted database.
create table public.experimental_stripe_refunds (
  id uuid primary key,
  order_id uuid not null references public.experimental_stripe_orders(id),
  amount integer not null check (amount > 0),
  status text not null default 'requested' check (status in ('requested', 'pending', 'succeeded', 'failed', 'canceled')),
  refund_id text unique check (refund_id is null or refund_id ~ '^re_[a-zA-Z0-9]+$'),
  created_at timestamptz not null default clock_timestamp()
);
alter table public.experimental_stripe_refunds enable row level security;
revoke all on public.experimental_stripe_refunds from public, anon, authenticated, service_role;

create function public.get_experimental_stripe_refund(p_id uuid)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare result jsonb;
begin
  select jsonb_build_object(
    'id', r.id, 'orderId', r.order_id, 'amount', r.amount, 'status', r.status,
    'refundId', r.refund_id, 'createdAt', floor(extract(epoch from r.created_at))::bigint,
    'order', o.snapshot || jsonb_build_object('sessionId', o.session_id, 'holdStatus', h.status,
      'sessionExpiresAt', o.session_expires_at)
  ) into result
  from public.experimental_stripe_refunds r
  join public.experimental_stripe_orders o on o.id = r.order_id
  join public.native_stock_holds h on h.id = o.id where r.id = p_id;
  if not found then raise exception 'Test refund not found' using errcode = '22023'; end if;
  return result;
end;
$$;

create function public.reserve_experimental_stripe_refund(p_id uuid, p_order_id uuid, p_amount integer)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare existing public.experimental_stripe_refunds%rowtype;
  order_total bigint;
  held_status text;
  attached_session text;
  allocated bigint;
begin
  if p_id is null or p_order_id is null or p_amount is null or p_amount <= 0 then
    raise exception 'Invalid test refund' using errcode = '22023';
  end if;
  select (o.snapshot->>'total')::bigint, o.session_id, h.status
    into order_total, attached_session, held_status
    from public.experimental_stripe_orders o join public.native_stock_holds h on h.id = o.id
    where o.id = p_order_id for update of o;
  if not found or held_status <> 'sold' or attached_session is null then
    raise exception 'Paid test order not found' using errcode = '22023';
  end if;
  select * into existing from public.experimental_stripe_refunds where id = p_id;
  if found then
    if existing.order_id <> p_order_id or existing.amount <> p_amount then
      raise exception 'Test refund reference already used' using errcode = '22023';
    end if;
    return public.get_experimental_stripe_refund(p_id);
  end if;
  if exists (select 1 from public.experimental_stripe_refunds
    where order_id = p_order_id and status in ('requested', 'pending')) then
    raise exception 'Resolve the existing test refund first' using errcode = '40001';
  end if;
  select coalesce(sum(amount), 0) into allocated from public.experimental_stripe_refunds
    where order_id = p_order_id and status in ('requested', 'pending', 'succeeded');
  if allocated + p_amount > order_total then
    raise exception 'Test refund exceeds the order total' using errcode = '22023';
  end if;
  insert into public.experimental_stripe_refunds (id, order_id, amount) values (p_id, p_order_id, p_amount);
  return public.get_experimental_stripe_refund(p_id);
end;
$$;

create function public.update_experimental_stripe_refund(p_id uuid, p_refund_id text, p_status text)
returns void language plpgsql security definer set search_path = ''
as $$
declare existing public.experimental_stripe_refunds%rowtype;
begin
  if p_refund_id is null or p_refund_id !~ '^re_[a-zA-Z0-9]+$' or
    p_status is null or p_status not in ('pending', 'succeeded', 'failed', 'canceled') then
    raise exception 'Invalid test refund outcome' using errcode = '22023';
  end if;
  select * into existing from public.experimental_stripe_refunds where id = p_id for update;
  if not found or (existing.refund_id is not null and existing.refund_id <> p_refund_id) then
    raise exception 'Test refund reference does not match' using errcode = '22023';
  end if;
  if existing.status in ('succeeded', 'failed', 'canceled') and existing.status <> p_status then
    raise exception 'Test refund outcome changed; manual review required' using errcode = '40001';
  end if;
  update public.experimental_stripe_refunds set refund_id = p_refund_id, status = p_status where id = p_id;
end;
$$;

create function public.list_experimental_stripe_refunds(p_order_ids uuid[])
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
begin
  if p_order_ids is null or cardinality(p_order_ids) > 100 then
    raise exception 'Invalid test order list' using errcode = '22023';
  end if;
  return (select coalesce(jsonb_agg(jsonb_build_object(
    'id', r.id, 'orderId', r.order_id, 'amount', r.amount, 'status', r.status
  ) order by r.created_at, r.id), '[]'::jsonb)
    from public.experimental_stripe_refunds r where r.order_id = any(p_order_ids));
end;
$$;

revoke all on function public.get_experimental_stripe_refund(uuid) from public, anon, authenticated;
revoke all on function public.reserve_experimental_stripe_refund(uuid, uuid, integer) from public, anon, authenticated;
revoke all on function public.update_experimental_stripe_refund(uuid, text, text) from public, anon, authenticated;
revoke all on function public.list_experimental_stripe_refunds(uuid[]) from public, anon, authenticated;
grant execute on function public.get_experimental_stripe_refund(uuid) to service_role;
grant execute on function public.reserve_experimental_stripe_refund(uuid, uuid, integer) to service_role;
grant execute on function public.update_experimental_stripe_refund(uuid, text, text) to service_role;
grant execute on function public.list_experimental_stripe_refunds(uuid[]) to service_role;
