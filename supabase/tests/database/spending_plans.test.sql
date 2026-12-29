begin;
create extension if not exists pgtap with schema extensions;
set search_path=public,extensions;
select plan(5);
select ok(not has_table_privilege('anon','public.spending_plans','select'),'Anonymous access blocked');
insert into auth.users(id,email) values
 ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','a@example.invalid'),
 ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','b@example.invalid');
set local role authenticated;
set local "request.jwt.claims" = '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","role":"authenticated"}';
insert into public.spending_plans values (auth.uid(),'{"funds":100}');
select is((select count(*) from spending_plans),1::bigint,'Owner can read');
set local "request.jwt.claims" = '{"sub":"bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb","role":"authenticated"}';
select is((select count(*) from spending_plans),0::bigint,'Other account cannot read');
delete from spending_plans;
select throws_ok($$insert into spending_plans values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','{}')$$,'42501',null,'Cannot write another account');
set local "request.jwt.claims" = '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","role":"authenticated"}';
select is((select plan->>'funds' from spending_plans),'100','Other account cannot delete');
select * from finish();
rollback;
