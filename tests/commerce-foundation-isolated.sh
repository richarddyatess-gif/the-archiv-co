#!/bin/sh
set -eu

container=supabase_db_local-supabase
database="archiv_commerce_isolated_test_$$"
docker exec "$container" createdb -U postgres "$database"
child=
cleanup() {
  if [ -n "$child" ]; then wait "$child" || true; fi
  docker exec "$container" dropdb -U postgres "$database"
}
trap cleanup EXIT

docker exec -i "$container" psql -U postgres -d "$database" -v ON_ERROR_STOP=1 <<'SQL'
create schema auth;
create table auth.users (id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;
grant usage on schema auth to authenticated;
create table public.business_administrators (user_id uuid primary key references auth.users(id));
create table public.native_artwork_drafts (id uuid primary key);
create table public.native_publications (
  artwork_id uuid primary key references public.native_artwork_drafts(id),
  publication_id uuid not null, title text not null, category text not null,
  price_pence integer not null, print_editions jsonb not null
);
create table public.shipping_rates (
  id uuid primary key, region text not null, name text not null,
  price_pence integer not null, enabled boolean not null
);
SQL
docker exec -i "$container" psql -U postgres -d "$database" -v ON_ERROR_STOP=1 < supabase/drafts/20270101213000_commerce_inventory_foundation.sql
docker exec -i "$container" psql -U postgres -d "$database" -v ON_ERROR_STOP=1 < supabase/drafts/20270101214500_commerce_orders_foundation.sql
(printf 'BEGIN;\n'; cat tests/commerce-foundation.test.sql; printf '\nROLLBACK;\n') |
  docker exec -i "$container" psql -U postgres -d "$database" -v ON_ERROR_STOP=1

docker exec -i "$container" psql -U postgres -d "$database" -v ON_ERROR_STOP=1 <<'SQL'
insert into auth.users values ('a0000000-0000-4000-8000-000000000002'), ('a0000000-0000-4000-8000-000000000003');
insert into public.native_artwork_drafts values ('b0000000-0000-4000-8000-000000000003');
insert into public.native_publications values ('b0000000-0000-4000-8000-000000000003',
  'b0000000-0000-4000-8000-000000000004', 'Race original', 'original', 4500, '[]');
insert into public.shipping_rates values ('c0000000-0000-4000-8000-000000000001', 'uk', 'Test delivery', 550, true);
insert into public.commerce_inventory (artwork_id, stock_key, category, sale_limit, on_hand)
  values ('b0000000-0000-4000-8000-000000000003', 'product', 'original', 1, 1);
SQL

docker exec "$container" psql -U postgres -d "$database" -v ON_ERROR_STOP=1 -c "
  set application_name = 'archiv_commerce_stock_race';
  begin;
  set role service_role;
  select public.reserve_commerce_order('d0000000-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000002',
    '[{\"artwork_id\":\"b0000000-0000-4000-8000-000000000003\",\"variant\":\"product\",\"quantity\":1}]',
    'uk', 'GB', 'c0000000-0000-4000-8000-000000000001',
    '{\"lines\":[{\"artworkId\":\"b0000000-0000-4000-8000-000000000003\",\"variant\":\"product\",\"title\":\"Race original\",\"quantity\":1,\"unitPrice\":4500}],\"shippingName\":\"Test delivery\",\"shippingPrice\":550,\"subtotal\":\"4500\",\"total\":\"5050\"}');
  select pg_sleep(4);
  commit;
" > /dev/null &
child=$!

ready=false
for attempt in $(seq 1 50); do
  active=$(docker exec "$container" psql -U postgres -d "$database" -At -c \
    "select count(*) from pg_stat_activity where application_name = 'archiv_commerce_stock_race' and wait_event = 'PgSleep';")
  if [ "$active" = 1 ]; then ready=true; break; fi
  sleep 0.1
done
if [ "$ready" != true ]; then echo "First commerce reservation did not reach the concurrency barrier" >&2; exit 1; fi

reserve_other="
  set role service_role;
  select public.reserve_commerce_order('d0000000-0000-4000-8000-000000000004', 'a0000000-0000-4000-8000-000000000003',
    '[{\"artwork_id\":\"b0000000-0000-4000-8000-000000000003\",\"variant\":\"product\",\"quantity\":1}]',
    'uk', 'GB', 'c0000000-0000-4000-8000-000000000001',
    '{\"lines\":[{\"artworkId\":\"b0000000-0000-4000-8000-000000000003\",\"variant\":\"product\",\"title\":\"Race original\",\"quantity\":1,\"unitPrice\":4500}],\"shippingName\":\"Test delivery\",\"shippingPrice\":550,\"subtotal\":\"4500\",\"total\":\"5050\"}');"
if output=$(docker exec "$container" psql -U postgres -d "$database" -v ON_ERROR_STOP=1 -c "set lock_timeout = '1s'; $reserve_other" 2>&1); then
  echo "Concurrent commerce reservation did not wait for the stock lock" >&2
  exit 1
fi
case "$output" in
  *"lock timeout"*) ;;
  *) echo "$output" >&2; exit 1 ;;
esac
wait "$child"
child=
if output=$(docker exec "$container" psql -U postgres -d "$database" -v ON_ERROR_STOP=1 -c "$reserve_other" 2>&1); then
  echo "A held original was oversold" >&2
  exit 1
fi
case "$output" in
  *"Insufficient stock"*) ;;
  *) echo "$output" >&2; exit 1 ;;
esac

docker exec "$container" psql -U postgres -d "$database" -v ON_ERROR_STOP=1 -c "
  set application_name = 'archiv_commerce_cancel_race';
  begin;
  set role service_role;
  select public.begin_commerce_checkout_session('d0000000-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000002');
  select pg_sleep(4);
  commit;
" > /dev/null &
child=$!

ready=false
for attempt in $(seq 1 50); do
  active=$(docker exec "$container" psql -U postgres -d "$database" -At -c \
    "select count(*) from pg_stat_activity where application_name = 'archiv_commerce_cancel_race' and wait_event = 'PgSleep';")
  if [ "$active" = 1 ]; then ready=true; break; fi
  sleep 0.1
done
if [ "$ready" != true ]; then echo "Session creation did not reach the concurrency barrier" >&2; exit 1; fi
release_order="set role service_role; select public.release_commerce_order('d0000000-0000-4000-8000-000000000003', null);"
if output=$(docker exec "$container" psql -U postgres -d "$database" -v ON_ERROR_STOP=1 -c "set lock_timeout = '1s'; $release_order" 2>&1); then
  echo "Concurrent cancellation did not wait for session creation" >&2
  exit 1
fi
case "$output" in
  *"lock timeout"*) ;;
  *) echo "$output" >&2; exit 1 ;;
esac
wait "$child"
child=
if output=$(docker exec "$container" psql -U postgres -d "$database" -v ON_ERROR_STOP=1 -c "$release_order" 2>&1); then
  echo "Uncertain session was released" >&2
  exit 1
fi
case "$output" in
  *"Session does not match"*) ;;
  *) echo "$output" >&2; exit 1 ;;
esac
