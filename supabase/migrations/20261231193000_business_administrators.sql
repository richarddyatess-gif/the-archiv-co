create table public.business_administrators (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table public.business_administrators enable row level security;

revoke all on public.business_administrators from public, anon, authenticated;
grant select (user_id) on public.business_administrators to authenticated;

create policy "Administrators can read their own access"
on public.business_administrators
for select
to authenticated
using ((select auth.uid()) = user_id);
