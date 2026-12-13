-- QC-quiz-corrections-schema.sql (COMMUNITY-1, 2026-12-13): docs/pending-migrations/quiz-corrections-schema.sql (#140), rewritten so that it runs
-- after C06. Run it ONLY AFTER C06 (C06 first, then this file), and paste THIS file instead of the old one (the old one refuses after C06). Same table, same type, same gate rule.
--
-- Quiz corrections (owner, 2026-10-27): "Quiz de joueurs : ne touche pas à leurs questions. Envoie une
-- notification au créateur (creator_notifications) avec la question et la correction sourcée, délai de 14
-- jours, puis brouillon si rien n'a changé. Prépare le job et son SQL."
-- OWNER-GATED: applied in production by Claude only on the owner's go. Nothing here is applied yet.
-- Rollback: QC-quiz-corrections-schema.rollback.sql. First lot of requests: quiz-corrections-e1.sql.
-- The job: apps/quiz/src/app/api/cron/quiz-corrections/route.ts (rules in apps/quiz/src/lib/quiz-corrections/).
--
-- Three changes, one DO block:
-- 1. creator_notifications_type_check: the live types (unchanged) plus 'quiz_correction'.
-- 2. gate_notification_prefs(), the BEFORE INSERT preference gate: a 'quiz_correction' row passes before the
--    category toggles and the per-quiz mutes are read. Why: today an unmapped type already skips the category
--    check (cat is NULL), but the per-quiz mute would still drop it, and a creator who muted their own quiz
--    (the bell's "mute this quiz") would never learn that the quiz moves to draft in 14 days. A notice about
--    the creator's own content that ends in a moderation step is a service notice, like a transactional
--    email: it cannot be silenced. No settings toggle claims to control it (it is in no category of
--    lib/notification-types.ts). Every other type goes through the gate exactly as before.
-- 3. public.quiz_correction_requests: one row per wrong answer found by a fact-check, with the question and
--    the marked answer as they were when checked, the correction (1 or 2 sentences, at most 280 characters)
--    and its https source. Status: pending -> notified (notice sent, deadline = +14 days) -> resolved (the
--    question changed) or drafted (unchanged at the deadline: the quiz was moved to draft); cancelled when
--    the quiz was removed or flagged. One open (pending or notified) request per quiz and question. Service
--    role only: RLS on, no policy, nothing granted to anon or authenticated (the Supabase default
--    privileges grant them everything on a new table, so they are revoked explicitly).
--
-- Order (COMMUNITY-1, 2026-12-13): community/C06-notifications.sql goes FIRST, this file after it. Both widen the same CHECK
-- and the same gate, so this file accepts the two states it can meet and keeps whatever it finds:
--   before C06: the definitions read in production on 2026-10-27 (14 types);
--   after C06:  the same with the seven community types (21 types).
-- Applied before C06 it works too, but C06 then refuses and writes nothing: run the rollback of this file, then C06, then
-- this file again.
--
-- Guards: the CHECK and the gate function must be exactly one of these two pairs (a later migration that changed either
-- would be undone by this file): otherwise nothing is applied. Running it twice fails on the guard of the CHECK (it already
-- lists quiz_correction) and changes nothing.
-- Verify: select pg_get_constraintdef(oid) like '%quiz_correction%' from pg_constraint where conname = 'creator_notifications_type_check' and conrelid = 'public.creator_notifications'::regclass;   expect t
-- Verify: select prosrc like '%IF NEW.type = ''quiz_correction'' THEN%' from pg_proc where oid = 'public.gate_notification_prefs()'::regprocedure;   expect t
-- Verify: select convalidated from pg_constraint where conname = 'creator_notifications_type_check' and conrelid = 'public.creator_notifications'::regclass;   expect t (CM-1b SEC3: added NOT VALID, then validated)
-- Verify: select count(*) from public.quiz_correction_requests;   expect 0
-- Verify: select has_table_privilege('anon', 'public.quiz_correction_requests', 'select') or has_table_privilege('authenticated', 'public.quiz_correction_requests', 'select');   expect f
-- o1-transaction: single, ONE DO block (atomic on its own, in psql and in the Supabase SQL Editor).

do $qc$
declare
  v_def text;
  v_src text;
  v_new text;
  v_cm boolean;
begin
  perform set_config('lock_timeout', '5s', true);

  select pg_get_constraintdef(oid) into v_def from pg_constraint
  where conrelid = 'public.creator_notifications'::regclass and conname = 'creator_notifications_type_check';
  if v_def = 'CHECK ((type = ANY (ARRAY[''milestone''::text, ''rating''::text, ''comment''::text, ''admin_dm''::text, ''new_follower''::text, ''streak_milestone''::text, ''group_mastered''::text, ''followed_new_quiz''::text, ''badge_earned''::text, ''cheer''::text, ''verse_watch''::text, ''battle_beaten''::text, ''community_reply''::text, ''community_comment''::text])))' then
    v_cm := false;
  elsif v_def = 'CHECK ((type = ANY (ARRAY[''milestone''::text, ''rating''::text, ''comment''::text, ''admin_dm''::text, ''new_follower''::text, ''streak_milestone''::text, ''group_mastered''::text, ''followed_new_quiz''::text, ''badge_earned''::text, ''cheer''::text, ''verse_watch''::text, ''battle_beaten''::text, ''community_reply''::text, ''community_comment''::text, ''cm_mention''::text, ''cm_reply''::text, ''cm_comment''::text, ''cm_space''::text, ''cm_role''::text, ''cm_mod''::text, ''cm_appeal''::text])))' then
    v_cm := true;
  else
    raise exception 'quiz corrections schema: creator_notifications_type_check is neither the one of 2026-10-27 nor the one of C06, nothing applied';
  end if;

  select prosrc into v_src from pg_proc where oid = 'public.gate_notification_prefs()'::regprocedure;
  if md5(v_src) is distinct from (case when v_cm then '11d7083cec71f1e8ab68f4a399f1f9c5' else 'ec61d1465cb4016fdb26765b5ab7c88c' end) then
    raise exception 'quiz corrections schema: gate_notification_prefs() is neither the one of 2026-10-27 nor the one of C06, nothing applied';
  end if;

  -- 1. The type: every existing value, plus quiz_correction.
  alter table public.creator_notifications drop constraint creator_notifications_type_check;
  if v_cm then
    alter table public.creator_notifications add constraint creator_notifications_type_check
      check (type in ('milestone', 'rating', 'comment', 'admin_dm', 'new_follower', 'streak_milestone', 'group_mastered', 'followed_new_quiz', 'badge_earned', 'cheer', 'verse_watch', 'battle_beaten', 'community_reply', 'community_comment', 'cm_mention', 'cm_reply', 'cm_comment', 'cm_space', 'cm_role', 'cm_mod', 'cm_appeal', 'quiz_correction')) not valid;
  else
    alter table public.creator_notifications add constraint creator_notifications_type_check
      check (type in ('milestone', 'rating', 'comment', 'admin_dm', 'new_follower', 'streak_milestone', 'group_mastered', 'followed_new_quiz', 'badge_earned', 'cheer', 'verse_watch', 'battle_beaten', 'community_reply', 'community_comment', 'quiz_correction')) not valid;
  end if;

  -- CM-1b SEC3: the check went in NOT VALID; validate it (a no-op when it is already valid, so a second run changes nothing).
  if exists (select 1 from pg_constraint where conname = 'creator_notifications_type_check' and conrelid = 'public.creator_notifications'::regclass and not convalidated) then
    alter table public.creator_notifications validate constraint creator_notifications_type_check;
  end if;

  -- 2. The preference gate: the live text (its md5 was checked above) with one early return for quiz_correction.
  v_new := replace(v_src, E'BEGIN\n  cat := CASE NEW.type', E'BEGIN\n' || $n$  -- Quiz corrections (2026-10-27): a sourced correction to the recipient's own quiz always gets
  -- through. No category toggle and no per-quiz mute drops it: ignored, it ends with the quiz in
  -- draft after 14 days, so the creator must always receive it.
  IF NEW.type = 'quiz_correction' THEN
    RETURN NEW;
  END IF;

$n$ || '  cat := CASE NEW.type');
  if v_new = v_src then raise exception 'quiz corrections schema: the early return could not be added to the gate, nothing applied'; end if;
  execute format('create or replace function public.gate_notification_prefs() returns trigger language plpgsql security definer set search_path = public as %L', v_new);

  -- 3. The requests.
  create table public.quiz_correction_requests (
    id uuid primary key default gen_random_uuid(),
    quiz_id uuid not null references public.quizzes (id) on delete cascade,
    -- 0-based index in quizzes.questions (a quiz has at most 20 questions: questions_max)
    q_index smallint not null check (q_index between 0 and 19),
    -- the question text and the marked answer text exactly as they were when the fact-check ran; the job
    -- compares them with the live quiz ("True"/"False" for a true or false question)
    question text not null check (char_length(question) > 0),
    marked_answer text not null check (char_length(marked_answer) > 0),
    correction text not null check (char_length(correction) between 20 and 280),
    source_url text not null check (source_url ~ '^https://[A-Za-z0-9.-]+\.[A-Za-z]{2,}(/[^[:space:]]*)?$'),
    -- the fact-check lot that found it ('E1', ...)
    lot text not null check (char_length(lot) between 1 and 40),
    status text not null default 'pending'
      check (status in ('pending', 'notified', 'resolved', 'drafted', 'cancelled')),
    notified_at timestamptz,
    deadline_at timestamptz,
    drafted_at timestamptz,
    resolved_at timestamptz,
    created_at timestamptz not null default now(),
    constraint quiz_correction_requests_notified_dates
      check (status not in ('notified', 'drafted') or (notified_at is not null and deadline_at is not null)),
    constraint quiz_correction_requests_deadline_after
      check (deadline_at is null or notified_at is null or deadline_at > notified_at),
    constraint quiz_correction_requests_drafted_at
      check (status <> 'drafted' or drafted_at is not null)
  );

  comment on table public.quiz_correction_requests is
    'Quiz corrections 2026-10-27: a sourced correction to a player quiz question. The cron /api/cron/quiz-corrections notifies the creator, waits 14 days, then moves the quiz to draft if the question is unchanged. The quiz questions are never edited.';

  -- one open request per quiz and question
  create unique index quiz_correction_requests_one_open
    on public.quiz_correction_requests (quiz_id, q_index)
    where status in ('pending', 'notified');
  -- the job reads pending ones by age, notified ones by deadline
  create index quiz_correction_requests_open
    on public.quiz_correction_requests (status, deadline_at, created_at)
    where status in ('pending', 'notified');

  alter table public.quiz_correction_requests enable row level security;
  revoke all on table public.quiz_correction_requests from public, anon, authenticated;
  grant select, insert, update, delete on table public.quiz_correction_requests to service_role;
end $qc$;
