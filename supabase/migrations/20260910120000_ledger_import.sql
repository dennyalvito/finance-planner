-- Existing rows are manually entered and already confirmed.
alter table public.transactions
  add column merchant text check (char_length(merchant) between 1 and 120),
  add column source text not null default 'manual'
    check (source in ('manual', 'email', 'receipt', 'screenshot', 'csv', 'recurring')),
  add column reference text check (char_length(reference) between 1 and 160),
  add column guest_id text check (char_length(guest_id) between 1 and 120),
  add constraint transactions_guest_key unique (user_id, guest_id),
  add constraint transactions_source_reference unique (user_id, source, reference);

-- One request, one transaction. The caller cannot redirect a stale preview
-- to another account. RLS and the existing category checks still apply.
create function public.import_guest_ledger(
  expected_user uuid, entries jsonb, limits jsonb
) returns jsonb
language plpgsql security invoker set search_path = ''
as $$
declare
  owner_id uuid := auth.uid();
  entry_count integer;
  budget_count integer;
begin
  if owner_id is null or owner_id is distinct from expected_user then
    raise exception 'Account changed' using errcode = '42501';
  end if;

  insert into public.transactions
    (user_id, guest_id, type, amount, date, category_id, note, merchant, source, reference)
  select owner_id, t.id, t.type, t.amount, t.date, t.category_id, t.note,
         t.merchant, t.source, t.reference
  from jsonb_to_recordset(entries) as t(
    id text, type public.transaction_type, amount bigint, date date,
    category_id text, note text, merchant text, source text, reference text
  )
  where t.id is not null
  on conflict do nothing;
  get diagnostics entry_count = row_count;

  insert into public.budgets (user_id, category_id, month, amount)
  select owner_id, b.category_id, b.month, b.amount
  from jsonb_to_recordset(limits) as b(category_id text, month date, amount bigint)
  on conflict (user_id, month, category_id) do nothing;
  get diagnostics budget_count = row_count;

  return jsonb_build_object('transactions', entry_count, 'budgets', budget_count);
end;
$$;

revoke all on function public.import_guest_ledger(uuid,jsonb,jsonb) from public, anon;
grant execute on function public.import_guest_ledger(uuid,jsonb,jsonb) to authenticated;
