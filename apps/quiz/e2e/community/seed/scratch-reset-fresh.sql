-- scratch-reset-fresh.sql: returns the designated fresh fixture (o1_kpop_only) to "never onboarded", for the onboarding spec and again
-- for the under-15 spec. (The fixture o1_unconfirmed has no profile row and no stamp on scratch, so it cannot onboard; o1_kpop_only is the NEW
-- member of the other specs: run its reset last and put it back with scratch-seed.sql, which is idempotent.) SCRATCH ONLY: never production, never o1-dev. Idempotent. One DO block, no temp table. Creates and deletes no auth user.
-- o1-transaction: single
--
-- Removes the community rows of that one fan: cm_profiles (onboarding, rules, age band), cm_age (the declared month), cm_members (and their
-- reads and notifications), then recounts the member counters of the spaces it left. A passport deletion started by the under-13 path is
-- cancelled through the existing function public.passport_cancel_deletion (never a raw delete of passport rows). The world stamps and the
-- profile stay: the fixture is a signed-in fan with a passport who has not joined the community yet.
do $reset$
declare
  u uuid; n int;
begin
  select id into u from public.profiles where username = 'o1_kpop_only';
  if u is null then raise exception 'scratch-reset-fresh: the fixture o1_kpop_only is missing (this is not o1-scratch)'; end if;
  if exists (select 1 from public.editorial_accounts e where e.user_id = u) or exists (select 1 from public.cm_staff s where s.user_id = u) then
    raise exception 'scratch-reset-fresh: refused, the fixture is staff or a Team account';
  end if;

  -- 1. a passport deletion the under-13 path started
  if to_regprocedure('public.passport_cancel_deletion(uuid)') is not null then
    perform public.passport_cancel_deletion(u);
  end if;

  -- 2. the community rows of the fan
  -- the posts and comments this fan wrote today (the new member is limited to 1 post a day, so a rerun the same day starts clean); WHERE on the fan
  delete from public.cm_comments where author_id = u and created_at >= date_trunc('day', now());
  delete from public.cm_posts where author_id = u and created_at >= date_trunc('day', now());
  delete from public.cm_reads where user_id = u;
  delete from public.creator_notifications where user_id = u and type like 'cm\_%';
  delete from public.cm_members where user_id = u;
  delete from public.cm_age where user_id = u;
  delete from public.cm_profiles where user_id = u;

  -- 3. the counters of the spaces it was in
  update public.cm_spaces s set member_count = (select count(*) from public.cm_members m where m.space_id = s.id and m.status = 'active')
   where s.member_count <> (select count(*) from public.cm_members m where m.space_id = s.id and m.status = 'active');
  get diagnostics n = row_count;
  raise notice 'scratch-reset-fresh: done (% space counters recounted)', n;
end
$reset$;
