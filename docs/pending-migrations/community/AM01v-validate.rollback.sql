-- AM01v-validate.rollback.sql (undo of AM01v-validate.sql)
--
-- Nothing to undo: a validated check accepts exactly the rows the NOT VALID one accepted, and no row, function or definition was changed by AM01v.
-- To get the NOT VALID flag back, roll back AM01 (AM01-automod.rollback.sql) and apply it again.
-- o1-transaction: single, ONE DO block. Changes nothing.

do $am01vr$
begin
  perform set_config('lock_timeout', '5s', true);
  raise notice 'AM01v rollback: nothing to undo. A validated check accepts exactly the rows the NOT VALID one accepted.';
end $am01vr$;
