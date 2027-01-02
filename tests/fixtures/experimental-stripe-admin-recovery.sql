-- Local sandbox prototype only. Never apply this fixture to a hosted database.
create or replace function public.get_experimental_stripe_admin_order(p_order_id uuid)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare result jsonb;
begin
  select o.snapshot || jsonb_build_object('sessionId', o.session_id, 'holdStatus', h.status,
    'sessionExpiresAt', o.session_expires_at)
    into result from public.experimental_stripe_orders o
    join public.native_stock_holds h on h.id = o.id where o.id = p_order_id;
  if not found then raise exception 'Test order not found' using errcode = '42501'; end if;
  return result;
end;
$$;
revoke all on function public.get_experimental_stripe_admin_order(uuid) from public, anon, authenticated;
grant execute on function public.get_experimental_stripe_admin_order(uuid) to service_role;
