-- scratch-under15.sql: declares the designated fan (o1_kpop_only) as 14 years old through the real function public.cm_onboard, so the under-15 spec finds
-- the locked screen. Run it right after scratch-reset-fresh.sql. SCRATCH ONLY. Creates no auth user. One DO block, no temp table.
-- o1-transaction: single
do $u15$
declare
  u uuid; b date;
begin
  select id into u from public.profiles where username = 'o1_kpop_only';
  if u is null then raise exception 'scratch-under15: the fixture o1_kpop_only is missing (this is not o1-scratch)'; end if;
  b := (date_trunc('month', now()) - interval '14 years' - interval '3 months')::date;
  perform public.cm_onboard(u, b, 1::smallint);
  raise notice 'scratch-under15: done';
end
$u15$;
