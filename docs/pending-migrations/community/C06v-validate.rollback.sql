-- C06v-validate.rollback.sql (undo of C06v-validate.sql)
--
-- Nothing to undo: a validated check accepts exactly the rows the NOT VALID one accepted, and no row, function or definition was changed by C06v.
-- To get the NOT VALID flag back, roll back C06 (and QC) instead.
-- o1-transaction: single, ONE DO block. Changes nothing.

do $cm06vr$
begin
  perform set_config('lock_timeout', '5s', true);
  raise notice 'C06v rollback: nothing to undo. A validated check accepts exactly the rows the NOT VALID one accepted.';
end $cm06vr$;
