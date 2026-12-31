create table public.shipping_rates (
  id uuid primary key default gen_random_uuid(),
  region text not null check (region in ('uk', 'international')),
  name text not null check (name = btrim(name) and length(name) between 2 and 80 and name !~ '[[:cntrl:]]'),
  price_pence integer not null check (price_pence between 0 and 999999999),
  enabled boolean not null,
  revision integer not null default 1 check (revision > 0),
  updated_at timestamptz not null default now()
);

create unique index shipping_rates_unique_name
  on public.shipping_rates (region, lower(name));

alter table public.shipping_rates enable row level security;
revoke all on public.shipping_rates from public, anon, authenticated;

create function public.list_shipping_rates()
returns table (id uuid, region text, name text, price_pence integer, enabled boolean, revision integer)
language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null or not exists (
    select 1 from public.business_administrators a where a.user_id = auth.uid()
  ) then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;
  return query
    select s.id, s.region, s.name, s.price_pence, s.enabled, s.revision
    from public.shipping_rates s order by s.region, s.name, s.id;
end;
$$;

create function public.save_shipping_rate(
  p_id uuid,
  p_region text,
  p_name text,
  p_price_pence integer,
  p_enabled boolean,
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
  if p_region is null or p_region not in ('uk', 'international')
    or p_name is null or length(btrim(p_name)) not between 2 and 80 or p_name ~ '[[:cntrl:]]'
    or p_price_pence is null or p_price_pence not between 0 and 999999999
    or p_enabled is null or p_expected_revision is null or p_expected_revision < 0
    or (p_id is null and p_expected_revision <> 0)
    or (p_id is not null and p_expected_revision = 0) then
    raise exception 'Invalid shipping rate' using errcode = '22023';
  end if;

  if p_id is null then
    insert into public.shipping_rates (region, name, price_pence, enabled)
    values (p_region, btrim(p_name), p_price_pence, p_enabled);
  else
    update public.shipping_rates
    set region = p_region, name = btrim(p_name), price_pence = p_price_pence,
      enabled = p_enabled, revision = revision + 1, updated_at = now()
    where id = p_id and revision = p_expected_revision;
    get diagnostics affected = row_count;
    if affected <> 1 then
      raise exception 'Shipping rate changed; reload and try again' using errcode = '40001';
    end if;
  end if;
end;
$$;

revoke all on function public.list_shipping_rates() from public, anon, authenticated;
revoke all on function public.save_shipping_rate(uuid, text, text, integer, boolean, integer) from public, anon, authenticated;
grant execute on function public.list_shipping_rates() to authenticated;
grant execute on function public.save_shipping_rate(uuid, text, text, integer, boolean, integer) to authenticated;
