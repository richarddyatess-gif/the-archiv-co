create table public.customer_basket_owners (
  user_id uuid primary key references auth.users(id) on delete cascade
);
create table public.customer_basket_items (
  user_id uuid not null references public.customer_basket_owners(user_id) on delete cascade,
  artwork_id uuid not null,
  variant text not null check (variant in ('product', 'standard-unframed', 'standard-framed', 'collector-unframed', 'collector-framed')),
  quantity integer not null check (quantity between 1 and 2000000),
  primary key (user_id, artwork_id, variant)
);
create table public.customer_basket_merges (
  user_id uuid not null references public.customer_basket_owners(user_id) on delete cascade,
  batch_id uuid not null,
  primary key (user_id, batch_id)
);

alter table public.customer_basket_owners enable row level security;
alter table public.customer_basket_items enable row level security;
alter table public.customer_basket_merges enable row level security;
revoke all on public.customer_basket_owners, public.customer_basket_items, public.customer_basket_merges from public, anon, authenticated;

create function public.get_customer_basket()
returns table (artwork_id uuid, variant text, quantity integer)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if auth.uid() is null then raise exception 'Sign in required' using errcode = '42501'; end if;
  return query select i.artwork_id, i.variant, i.quantity
    from public.customer_basket_items i where i.user_id = auth.uid() order by i.artwork_id, i.variant;
end;
$$;

create function public.set_customer_basket_item(
  p_artwork_id uuid, p_variant text, p_quantity integer, p_expected_quantity integer
)
returns void
language plpgsql security definer set search_path = ''
as $$
declare current_quantity integer;
begin
  if auth.uid() is null then raise exception 'Sign in required' using errcode = '42501'; end if;
  if p_artwork_id is null or p_variant is null
    or p_variant not in ('product', 'standard-unframed', 'standard-framed', 'collector-unframed', 'collector-framed')
    or p_quantity is null or p_quantity not between 0 and 2000000
    or p_expected_quantity is null or p_expected_quantity not between 0 and 2000000 then
    raise exception 'Invalid basket item' using errcode = '22023';
  end if;
  insert into public.customer_basket_owners(user_id) values (auth.uid()) on conflict do nothing;
  perform 1 from public.customer_basket_owners where user_id = auth.uid() for update;
  select coalesce((select i.quantity from public.customer_basket_items i
    where i.user_id = auth.uid() and i.artwork_id = p_artwork_id and i.variant = p_variant), 0) into current_quantity;
  if current_quantity <> p_expected_quantity then
    raise exception 'Basket changed; reload and try again' using errcode = '40001';
  end if;
  if p_quantity = 0 then
    delete from public.customer_basket_items where user_id = auth.uid() and artwork_id = p_artwork_id and variant = p_variant;
  else
    if current_quantity = 0 and (select count(*) from public.customer_basket_items where user_id = auth.uid()) >= 100 then
      raise exception 'Basket has too many items' using errcode = '22023';
    end if;
    insert into public.customer_basket_items(user_id, artwork_id, variant, quantity)
    values (auth.uid(), p_artwork_id, p_variant, p_quantity)
    on conflict (user_id, artwork_id, variant) do update set quantity = excluded.quantity;
  end if;
end;
$$;

create function public.merge_customer_basket(p_batch_id uuid, p_items jsonb)
returns void
language plpgsql security definer set search_path = ''
as $$
declare item record;
begin
  if auth.uid() is null then raise exception 'Sign in required' using errcode = '42501'; end if;
  if p_batch_id is null or p_items is null or jsonb_typeof(p_items) <> 'array' then
    raise exception 'Invalid basket' using errcode = '22023';
  end if;
  if jsonb_array_length(p_items) not between 1 and 100 then
    raise exception 'Invalid basket size' using errcode = '22023';
  end if;
  insert into public.customer_basket_owners(user_id) values (auth.uid()) on conflict do nothing;
  perform 1 from public.customer_basket_owners where user_id = auth.uid() for update;
  if exists (select 1 from public.customer_basket_merges where user_id = auth.uid() and batch_id = p_batch_id) then return; end if;
  if exists (
    select 1 from jsonb_to_recordset(p_items) as x(artwork_id uuid, variant text, quantity integer)
    where x.artwork_id is null or x.variant is null
      or x.variant not in ('product', 'standard-unframed', 'standard-framed', 'collector-unframed', 'collector-framed')
      or x.quantity is null or x.quantity not between 1 and 2000000
  ) or exists (
    select 1 from jsonb_to_recordset(p_items) as x(artwork_id uuid, variant text, quantity integer)
    group by x.artwork_id, x.variant having count(*) > 1
  ) then raise exception 'Invalid basket items' using errcode = '22023'; end if;
  for item in select * from jsonb_to_recordset(p_items) as x(artwork_id uuid, variant text, quantity integer) loop
    insert into public.customer_basket_items(user_id, artwork_id, variant, quantity)
    values (auth.uid(), item.artwork_id, item.variant, item.quantity)
    on conflict (user_id, artwork_id, variant) do update
      set quantity = public.customer_basket_items.quantity + excluded.quantity;
  end loop;
  if (select count(*) from public.customer_basket_items where user_id = auth.uid()) > 100 then
    raise exception 'Basket has too many items' using errcode = '22023';
  end if;
  insert into public.customer_basket_merges(user_id, batch_id) values (auth.uid(), p_batch_id);
end;
$$;

revoke all on function public.get_customer_basket() from public, anon, authenticated;
revoke all on function public.set_customer_basket_item(uuid, text, integer, integer) from public, anon, authenticated;
revoke all on function public.merge_customer_basket(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.get_customer_basket() to authenticated;
grant execute on function public.set_customer_basket_item(uuid, text, integer, integer) to authenticated;
grant execute on function public.merge_customer_basket(uuid, jsonb) to authenticated;
