#!/bin/sh
set -eu

container=supabase_db_local-supabase
database=archiv_stock_isolated_test
docker exec "$container" createdb -U postgres "$database"
child=
cleanup() {
  if [ -n "$child" ]; then wait "$child" || true; fi
  docker exec "$container" dropdb -U postgres "$database"
}
trap cleanup EXIT

docker exec -i "$container" psql -U postgres -d "$database" -v ON_ERROR_STOP=1 <<'SQL'
create table public.native_artwork_drafts (
  id uuid primary key, title text not null, category text not null
);
create table public.native_publications (
  artwork_id uuid primary key references public.native_artwork_drafts(id),
  publication_id uuid not null, title text not null, category text not null,
  description text not null, medium text not null, dimensions text not null,
  price_pence integer not null, quantity integer not null,
  print_editions jsonb not null, image_names text[] not null,
  published_at timestamptz not null default now()
);
create table public.shipping_rates (
  id uuid primary key, region text not null, name text not null,
  price_pence integer not null, enabled boolean not null
);
SQL
docker exec -i "$container" psql -U postgres -d "$database" -v ON_ERROR_STOP=1 < tests/fixtures/experimental-native-stock.sql
docker exec -i "$container" psql -U postgres -d "$database" -v ON_ERROR_STOP=1 < tests/fixtures/experimental-test-orders.sql
docker exec -i "$container" psql -U postgres -d "$database" -v ON_ERROR_STOP=1 < tests/fixtures/experimental-stripe-orders.sql
docker exec -i "$container" psql -U postgres -d "$database" -v ON_ERROR_STOP=1 < tests/fixtures/experimental-stripe-refunds.sql
docker exec -i "$container" psql -U postgres -d "$database" -v ON_ERROR_STOP=1 < tests/fixtures/experimental-stripe-tax-checkout.sql
docker exec -i "$container" psql -U postgres -d "$database" -v ON_ERROR_STOP=1 < tests/fixtures/experimental-stripe-admin-recovery.sql
(printf 'BEGIN;\n'; cat tests/experimental-native-stock.test.sql; printf '\nROLLBACK;\n') |
  docker exec -i "$container" psql -U postgres -d "$database" -v ON_ERROR_STOP=1
(printf 'BEGIN;\n'; cat tests/experimental-native-stock-adjustments.test.sql; printf '\nROLLBACK;\n') |
  docker exec -i "$container" psql -U postgres -d "$database" -v ON_ERROR_STOP=1
(printf 'BEGIN;\n'; cat tests/experimental-test-orders.test.sql; printf '\nROLLBACK;\n') |
  docker exec -i "$container" psql -U postgres -d "$database" -v ON_ERROR_STOP=1
(printf 'BEGIN;\n'; cat tests/experimental-stripe-orders.test.sql; printf '\nROLLBACK;\n') |
  docker exec -i "$container" psql -U postgres -d "$database" -v ON_ERROR_STOP=1
(printf 'BEGIN;\n'; cat tests/experimental-stripe-tax-checkout.test.sql; printf '\nROLLBACK;\n') |
  docker exec -i "$container" psql -U postgres -d "$database" -v ON_ERROR_STOP=1

docker exec -i "$container" psql -U postgres -d "$database" -v ON_ERROR_STOP=1 <<'SQL'
insert into public.native_artwork_drafts values ('f2222222-2222-4222-8222-222222222222', 'Race original', 'original');
insert into public.native_publications
  (artwork_id, publication_id, title, category, description, medium, dimensions, price_pence, quantity, print_editions, image_names)
values ('f2222222-2222-4222-8222-222222222222', 'f2222222-2222-4222-8222-333333333333',
  'Race original', 'original', '', '', '', 10000, 1, '[]', array['synthetic.webp']);
select public.initialize_experimental_native_stock('f2222222-2222-4222-8222-222222222222');
SQL

docker exec "$container" psql -U postgres -d "$database" -v ON_ERROR_STOP=1 -c "
  set application_name = 'archiv_stock_race';
  begin;
  select * from public.reserve_experimental_native_stock('f9999999-9999-4999-8999-999999999999',
    '[{\"artwork_id\":\"f2222222-2222-4222-8222-222222222222\",\"variant\":\"product\",\"quantity\":1}]');
  select pg_sleep(4);
  commit;
" > /dev/null &
child=$!

ready=false
for attempt in $(seq 1 50); do
  active=$(docker exec "$container" psql -U postgres -d "$database" -At -c \
    "select count(*) from pg_stat_activity where application_name = 'archiv_stock_race' and wait_event = 'PgSleep';")
  if [ "$active" = 1 ]; then ready=true; break; fi
  sleep 0.1
done
if [ "$ready" != true ]; then echo "First reservation did not reach the concurrency barrier" >&2; exit 1; fi

if output=$(docker exec "$container" psql -U postgres -d "$database" -v ON_ERROR_STOP=1 -c "
  set lock_timeout = '1s';
  select * from public.reserve_experimental_native_stock('faaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    '[{\"artwork_id\":\"f2222222-2222-4222-8222-222222222222\",\"variant\":\"product\",\"quantity\":1}]');
" 2>&1); then
  echo "Concurrent reservation did not wait for the stock lock" >&2
  exit 1
fi
case "$output" in
  *"lock timeout"*) ;;
  *) echo "$output" >&2; exit 1 ;;
esac
if output=$(docker exec "$container" psql -U postgres -d "$database" -v ON_ERROR_STOP=1 -c "
  set lock_timeout = '1s';
  select public.adjust_experimental_native_stock('f2222222-2222-4222-8222-222222222222', 'product', 0, 1);
" 2>&1); then
  echo "Concurrent stock adjustment did not wait for the reservation" >&2
  exit 1
fi
case "$output" in
  *"lock timeout"*) ;;
  *) echo "$output" >&2; exit 1 ;;
esac
wait "$child"
child=
if output=$(docker exec "$container" psql -U postgres -d "$database" -v ON_ERROR_STOP=1 -c "
  select public.adjust_experimental_native_stock('f2222222-2222-4222-8222-222222222222', 'product', 0, 1);
" 2>&1); then
  echo "Adjustment unexpectedly removed held stock" >&2
  exit 1
fi
case "$output" in
  *"lower than the quantity held"*) ;;
  *) echo "$output" >&2; exit 1 ;;
esac
if output=$(docker exec "$container" psql -U postgres -d "$database" -v ON_ERROR_STOP=1 -c "
  select * from public.reserve_experimental_native_stock('faaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    '[{\"artwork_id\":\"f2222222-2222-4222-8222-222222222222\",\"variant\":\"product\",\"quantity\":1}]');
" 2>&1); then
  echo "Reservation of already-held stock unexpectedly succeeded" >&2
  exit 1
fi
case "$output" in
  *"Insufficient stock"*) ;;
  *) echo "$output" >&2; exit 1 ;;
esac
count=$(docker exec "$container" psql -U postgres -d "$database" -At -c \
  "select count(*) from public.native_stock_holds where status = 'held';")
if [ "$count" != 1 ]; then echo "Expected exactly one successful hold" >&2; exit 1; fi
echo "Concurrent stock reservation test passed."

docker exec -i "$container" psql -U postgres -d "$database" -v ON_ERROR_STOP=1 <<'SQL'
insert into public.experimental_stripe_orders
  (id, owner_digest, region, shipping_id, reviewed_quote, snapshot, session_expires_at, session_id)
values ('f9999999-9999-4999-8999-999999999999', repeat('a', 64), 'uk',
  'f1111111-1111-4111-8111-111111111111', '{}', '{"total":"10000"}', 1, 'cs_test_Race');
select public.settle_experimental_stripe_session('cs_test_Race', 'sold');
SQL
docker exec "$container" psql -U postgres -d "$database" -v ON_ERROR_STOP=1 -c "
  set application_name = 'archiv_refund_race';
  begin;
  select public.reserve_experimental_stripe_refund('f3333333-3333-4333-8333-333333333333',
    'f9999999-9999-4999-8999-999999999999', 7000);
  select pg_sleep(4);
  commit;
" > /dev/null &
child=$!

ready=false
for attempt in $(seq 1 50); do
  active=$(docker exec "$container" psql -U postgres -d "$database" -At -c \
    "select count(*) from pg_stat_activity where application_name = 'archiv_refund_race' and wait_event = 'PgSleep';")
  if [ "$active" = 1 ]; then ready=true; break; fi
  sleep 0.1
done
if [ "$ready" != true ]; then echo "First refund did not reach the concurrency barrier" >&2; exit 1; fi
if output=$(docker exec "$container" psql -U postgres -d "$database" -v ON_ERROR_STOP=1 -c "
  set lock_timeout = '1s';
  select public.reserve_experimental_stripe_refund('f4444444-4444-4444-8444-444444444444',
    'f9999999-9999-4999-8999-999999999999', 7000);
" 2>&1); then
  echo "Concurrent refund did not wait for the order lock" >&2
  exit 1
fi
case "$output" in
  *"lock timeout"*) ;;
  *) echo "$output" >&2; exit 1 ;;
esac
wait "$child"
child=
if output=$(docker exec "$container" psql -U postgres -d "$database" -v ON_ERROR_STOP=1 -c "
  select public.reserve_experimental_stripe_refund('f4444444-4444-4444-8444-444444444444',
    'f9999999-9999-4999-8999-999999999999', 7000);
" 2>&1); then
  echo "An unresolved refund failed to block a second request" >&2
  exit 1
fi
case "$output" in
  *"Resolve the existing test refund first"*) ;;
  *) echo "$output" >&2; exit 1 ;;
esac
echo "Concurrent refund reservation test passed."
