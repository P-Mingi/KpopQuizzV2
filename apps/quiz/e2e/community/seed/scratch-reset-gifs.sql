-- scratch-reset-gifs.sql: lifts the GIF blocks of the fixture provider on o1-scratch, so the picker has its whole catalog again.
-- SCRATCH ONLY: never production, never o1-dev. Idempotent. One DO block, no temp table, a WHERE on every UPDATE.
-- Why: the staff spec "Block this GIF everywhere" (S40) blocks the GIF it finds in the room with cm_gif_block, and nothing lifts that block. Every run on
-- the same database took one more GIF out of the 21 of the fixture catalog (15 were blocked on 2026-11-28), so the search of "dance" or "happy" came
-- back empty and the specs that pick a GIF ("Try again" after an error, attach, reply) found no cell. This is what "Add a GIF" did not open the picker
-- really was: a picker that opened on a list with nothing in it, not a click lost before hydration. Run it before every GIF pass, and between two projects.
-- It lifts exactly what cm_gif_unblock lifts (lifted_at on the block, blocked = false on the media row); the messages a block turned into tombstones stay so.
-- Verify: the notice says how many blocks were lifted; a second run says 0 and the active fixture blocks count is 0.
-- o1-transaction: single
do $gr$
declare v_n int; v_m int;
begin
  if not exists (select 1 from public.profiles where username = 'mingi') or not exists (select 1 from auth.users where email like 'cm-fixture-mingi-%@example.test') then
    raise exception 'scratch-reset-gifs: the fixture mingi is missing: this is not o1-scratch';
  end if;
  update public.cm_gif_blocks set lifted_at = now() where kind = 'gif' and provider = 'fixture' and lifted_at is null;
  get diagnostics v_n = row_count;
  update public.cm_gif_media set blocked = false where provider = 'fixture' and blocked;
  get diagnostics v_m = row_count;
  if exists (select 1 from public.cm_gif_blocks where kind = 'gif' and provider = 'fixture' and lifted_at is null) then
    raise exception 'scratch-reset-gifs: a fixture block is still active';
  end if;
  raise notice 'scratch-reset-gifs: lifted % block(s), % media row(s) unblocked', v_n, v_m;
end $gr$;
