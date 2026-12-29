create table public.spending_plans (
 user_id uuid primary key references auth.users(id) on delete cascade,
 plan jsonb not null check (jsonb_typeof(plan) = 'object' and octet_length(plan::text) <= 32768)
);
alter table public.spending_plans enable row level security;
revoke all on public.spending_plans from public, anon, authenticated;
grant select, insert, update, delete on public.spending_plans to authenticated;
create policy "Own spending plan" on public.spending_plans for all to authenticated
 using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
