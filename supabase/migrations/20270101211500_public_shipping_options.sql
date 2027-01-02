create function public.list_public_shipping_options()
returns table (id uuid, region text, name text, price_pence integer)
language sql stable security definer set search_path = ''
as $$
  select s.id, s.region, s.name, s.price_pence
  from public.shipping_rates s where s.enabled order by s.region, s.name, s.id
$$;

revoke all on function public.list_public_shipping_options() from public, anon, authenticated;
grant execute on function public.list_public_shipping_options() to anon, authenticated;
