begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
select plan(9);
select ok(not has_function_privilege('anon','public.import_guest_ledger(uuid,jsonb,jsonb)','execute'), 'Guests cannot call import');
insert into auth.users (id,email) values
('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','a@example.invalid'),
('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','b@example.invalid');
set local role authenticated;
set local "request.jwt.claims" = '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","role":"authenticated"}';

select throws_ok(
  $$select public.import_guest_ledger('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', '[]','[]')$$,
  '42501','Account changed','Requests for another account fail');
select is(public.import_guest_ledger(auth.uid(),
  '[{"id":"d1","amount":10000,"type":"expense","category_id":"food","note":"Lunch","merchant":"Cafe","source":"manual","date":"2026-08-01"}]',
  '[{"amount":50000,"category_id":"food","month":"2026-08-01"}]'),
  '{"transactions":1,"budgets":1}'::jsonb,'Confirmed import adds both kinds');
select is(public.import_guest_ledger(auth.uid(),
  '[{"id":"d1","amount":20000,"type":"expense","category_id":"food","note":"Changed","source":"manual","date":"2026-08-01"}]',
  '[{"amount":90000,"category_id":"food","month":"2026-08-01"}]'),
  '{"transactions":0,"budgets":0}'::jsonb,'Retry skips saved rows');
select is((select amount from public.budgets),50000::bigint,'Existing budget preserved');
select is((select merchant from public.transactions),'Cafe','Existing merchant preserved');
select throws_ok(
  $$select public.import_guest_ledger(auth.uid(),
    '[{"id":"d2","amount":12000,"type":"expense","category_id":"food","note":"","source":"manual","date":"2026-08-01"}]',
    '[{"amount":-1,"category_id":"food","month":"2026-09-01"}]')$$,
  '23514',null,'Invalid budget aborts whole import');
select is((select count(*) from public.transactions),1::bigint,'No partial import');
set local "request.jwt.claims" = '{"sub":"bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb","role":"authenticated"}';
select is((select count(*) from public.transactions),0::bigint,'Other account cannot see imported data');
select * from finish();
rollback;
