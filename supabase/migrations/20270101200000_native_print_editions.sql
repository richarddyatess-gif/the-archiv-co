create table public.native_print_editions (
  artwork_id uuid not null references public.native_artwork_drafts (id),
  edition text not null check (edition in ('standard', 'collector')),
  edition_type text not null check (edition_type in ('open', 'limited')),
  edition_size integer,
  quantity integer not null check (quantity between 0 and 1000000),
  unframed_price_pence integer not null check (unframed_price_pence between 1 and 999999999),
  framed_price_pence integer check (framed_price_pence between 1 and 999999999),
  currency text not null default 'GBP' check (currency = 'GBP'),
  revision integer not null default 1 check (revision > 0),
  updated_at timestamptz not null default now(),
  primary key (artwork_id, edition),
  check (
    (edition_type = 'open' and edition_size is null)
    or (edition_type = 'limited' and edition_size is not null and edition_size between 1 and 1000000 and quantity <= edition_size)
  )
);

alter table public.native_print_editions enable row level security;
revoke all on public.native_print_editions from public, anon, authenticated;

create function public.list_native_print_editions()
returns table (
  artwork_id uuid, edition text, edition_type text, edition_size integer, quantity integer,
  unframed_price_pence integer, framed_price_pence integer, currency text, revision integer
)
language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null or not exists (
    select 1 from public.business_administrators a where a.user_id = auth.uid()
  ) then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;
  return query
    select e.artwork_id, e.edition, e.edition_type, e.edition_size, e.quantity,
      e.unframed_price_pence, e.framed_price_pence, e.currency, e.revision
    from public.native_print_editions e order by e.artwork_id, e.edition;
end;
$$;

create function public.save_native_print_edition(
  p_artwork_id uuid,
  p_edition text,
  p_edition_type text,
  p_edition_size integer,
  p_quantity integer,
  p_unframed_price_pence integer,
  p_framed_price_pence integer,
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
  if p_artwork_id is null or p_edition is null or p_edition not in ('standard', 'collector')
    or p_edition_type is null or p_edition_type not in ('open', 'limited')
    or p_quantity is null or p_quantity not between 0 and 1000000
    or p_unframed_price_pence is null or p_unframed_price_pence not between 1 and 999999999
    or (p_framed_price_pence is not null and p_framed_price_pence not between 1 and 999999999)
    or p_expected_revision is null or p_expected_revision < 0
    or (p_edition_type = 'open' and p_edition_size is not null)
    or (p_edition_type = 'limited' and (p_edition_size is null
      or p_edition_size not between 1 and 1000000 or p_quantity > p_edition_size)) then
    raise exception 'Invalid print edition' using errcode = '22023';
  end if;

  perform 1 from public.native_artwork_drafts d
    where d.id = p_artwork_id and d.category = 'print' for share;
  if not found then
    raise exception 'Print artwork required' using errcode = '22023';
  end if;

  if p_expected_revision = 0 then
    insert into public.native_print_editions (
      artwork_id, edition, edition_type, edition_size, quantity, unframed_price_pence, framed_price_pence
    ) values (
      p_artwork_id, p_edition, p_edition_type, p_edition_size, p_quantity,
      p_unframed_price_pence, p_framed_price_pence
    ) on conflict (artwork_id, edition) do nothing;
  else
    update public.native_print_editions
    set edition_type = p_edition_type, edition_size = p_edition_size, quantity = p_quantity,
      unframed_price_pence = p_unframed_price_pence, framed_price_pence = p_framed_price_pence,
      revision = revision + 1, updated_at = now()
    where artwork_id = p_artwork_id and edition = p_edition and revision = p_expected_revision;
  end if;
  get diagnostics affected = row_count;
  if affected <> 1 then
    raise exception 'Print edition changed; reload and try again' using errcode = '40001';
  end if;
end;
$$;

revoke all on function public.list_native_print_editions() from public, anon, authenticated;
revoke all on function public.save_native_print_edition(uuid, text, text, integer, integer, integer, integer, integer) from public, anon, authenticated;
grant execute on function public.list_native_print_editions() to authenticated;
grant execute on function public.save_native_print_edition(uuid, text, text, integer, integer, integer, integer, integer) to authenticated;
