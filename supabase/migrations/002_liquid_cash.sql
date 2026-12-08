begin;

create table if not exists public.liquid_cash (
  user_id uuid primary key references auth.users (id) on delete cascade,
  amount numeric(14, 2) not null check (amount >= 0),
  updated_at timestamptz not null default now()
);

create or replace function public.set_liquid_cash_updated_at()
returns trigger
language plpgsql
set search_path = pg_catalog
as $$
begin
  new.updated_at = pg_catalog.now();
  return new;
end;
$$;

revoke all on function public.set_liquid_cash_updated_at() from public, anon, authenticated;

drop trigger if exists liquid_cash_set_updated_at on public.liquid_cash;
create trigger liquid_cash_set_updated_at
  before update on public.liquid_cash
  for each row
  execute function public.set_liquid_cash_updated_at();

alter table public.liquid_cash enable row level security;

revoke all on table public.liquid_cash from public, anon, authenticated;
grant select, insert, update, delete on table public.liquid_cash to authenticated;

drop policy if exists liquid_cash_select_own on public.liquid_cash;
create policy liquid_cash_select_own
  on public.liquid_cash for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists liquid_cash_insert_own on public.liquid_cash;
create policy liquid_cash_insert_own
  on public.liquid_cash for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists liquid_cash_update_own on public.liquid_cash;
create policy liquid_cash_update_own
  on public.liquid_cash for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists liquid_cash_delete_own on public.liquid_cash;
create policy liquid_cash_delete_own
  on public.liquid_cash for delete to authenticated
  using ((select auth.uid()) = user_id);

commit;
