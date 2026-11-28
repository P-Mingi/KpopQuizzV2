-- C02-chat.sql (COMMUNITY-1, lane A, step S2; plan 11.2, 11.4, 11.5, 11.12 and 17.5; docs/community/CONTRACT.md sections 2, 4 and 7)
--
-- What:   creates the chat tables cm_messages (with the gif column, its three constraints and wipe_at), cm_message_edits, cm_reactions (a trigger
--         keeps reaction_counts), cm_pins, cm_reads, cm_events, cm_event_reminders and cm_gif_media (RLS on, no policy), their indexes; the chat RPCs
--         cm_send, cm_edit_message, cm_delete_message, cm_react, cm_pin, cm_mark_read, cm_history (with the synthetic join line of correction 7),
--         cm_around, cm_member_search, cm_reactors; the Realtime function cm_topic_ok and the policy cm_receive on realtime.messages (the Live
--         mode policy live_rooms_receive is left alone); the event RPCs cm_event_upsert, cm_event_remind, cm_list_events; the chat side of GIFs:
--         cm_gif_gate, cm_gif_media_upsert and the helpers cm_gif_check, cm_gif_stamps, cm_gif_duplicate used by the comment and post RPCs of C03.
-- Why:    D-13 and D-14: chat is members only, written by the server through a service-role RPC after the TypeScript filter, read through a
--         redacting RPC (RLS cannot hide one column of a hidden message), pushed over private Broadcast topics whose join is checked by cm_topic_ok.
-- Rows:   none inserted. Adds tables, functions and one policy. Touches no existing table.
-- Needs:  C01 (cm_staff, cm_spaces, cm_channels, cm_members, cm_profiles, cm_sanctions, cm_mod_actions and the helpers), public.profiles,
--         public.is_editorial, public.creator_notifications, the schema realtime (realtime.messages, realtime.topic()).
--         C04 supplies cm_filter_report and C03 the comment tables at run time (PL/pgSQL binds late).
-- Verify: select count(*) from pg_class where relname in ('cm_messages','cm_message_edits','cm_reactions','cm_pins','cm_reads','cm_events','cm_event_reminders','cm_gif_media') and relrowsecurity;   expect 8
-- Verify: select count(*) from pg_policies where schemaname = 'realtime' and policyname = 'cm_receive';   expect 1
-- Verify: select count(*) from information_schema.columns where table_name = 'cm_events' and column_name in ('cancelled_by', 'cancel_note');   expect 2
-- Verify: select count(*), max(pronargs) from pg_proc where pronamespace = 'public'::regnamespace and proname = 'cm_event_upsert';   expect 1, 13
-- Verify: select count(*) from pg_policies where schemaname = 'realtime' and policyname = 'live_rooms_receive';   expect 1 (the Live mode policy is still there)
-- Verify: select data_type from information_schema.columns where table_name = 'cm_messages' and column_name = 'gif';   expect jsonb
-- Verify: select count(*) from pg_constraint where conname in ('cm_messages_gif_shape','cm_messages_gif_kind','cm_messages_has_content');   expect 3
-- Verify: select count(*) from pg_policies where tablename = 'cm_gif_media';   expect 0
-- Verify: select has_function_privilege('anon', 'public.cm_topic_ok(text)', 'execute'), has_function_privilege('authenticated', 'public.cm_topic_ok(text)', 'execute');   expect f, t
-- Verify: select has_function_privilege('authenticated', 'public.cm_send(uuid,bigint,text,uuid,text,jsonb,jsonb,bigint,text,text,jsonb)', 'execute');   expect f
-- Verify: select bool_and(has_function_privilege('service_role', p.oid, 'execute') and not has_function_privilege('authenticated', p.oid, 'execute') and not has_function_privilege('anon', p.oid, 'execute')) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('cm_message_ctx', 'cm_message_out', 'cm_room_state');   expect t
-- Verify: inside a rolled-back block an insert into cm_messages with gif = '{"p":"klipy","id":"a1","w":200,"h":200,"url":"https://x"}' raises cm_messages_gif_shape (tests/t05-gifs.sql).
-- Undo:   C02-chat.rollback.sql (refused while a chat row, a reaction, a pin, a read marker, an event or a GIF row exists)
-- o1-transaction: single, ONE DO block (atomic on its own, in psql and in the Supabase SQL Editor). Idempotent: a second run changes nothing.

do $cm02$
declare
  v_fn text;
  v_oid oid;
begin
  perform set_config('lock_timeout', '5s', true);

  -- ---- preconditions
  if to_regclass('public.cm_channels') is null or to_regclass('public.cm_spaces') is null or to_regclass('public.cm_members') is null
     or to_regclass('public.cm_profiles') is null or to_regclass('public.cm_sanctions') is null or to_regclass('public.cm_mod_actions') is null then
    raise exception 'C02: C01 is not applied (cm_spaces, cm_channels, cm_members, cm_profiles, cm_sanctions, cm_mod_actions)';
  end if;
  foreach v_fn in array array['cm_raise', 'cm_pre', 'cm_role_in', 'cm_tier', 'cm_assert_not_restricted', 'cm_notify', 'cm_can_read_channel', 'cm_window_retry',
                              'cm_limit_windows', 'cm_limit_num', 'cm_const', 'cm_min_rank', 'cm_fx_add', 'cm_author', 'cm_blocked', 'cm_iso', 'cm_grant_fn',
                              'cm_is_staff_of_site', 'cm_rank', 'cm_audit_write', 'cm_active_sanction'] loop
    if not exists (select 1 from pg_proc where pronamespace = 'public'::regnamespace and proname = v_fn) then
      raise exception 'C02: the helper % of C01 is missing', v_fn;
    end if;
  end loop;
  if to_regclass('public.profiles') is null or to_regclass('public.creator_notifications') is null then raise exception 'C02: public.profiles or public.creator_notifications is missing'; end if;
  if to_regprocedure('public.is_editorial(uuid)') is null then raise exception 'C02: public.is_editorial(uuid) is missing'; end if;
  if to_regclass('realtime.messages') is null or to_regprocedure('realtime.topic()') is null then raise exception 'C02: realtime.messages or realtime.topic() is missing'; end if;

  -- ---- the shape of a GIF object (17.5): a stored GIF, or the tombstone left by "block everywhere"
  execute $f$
    create or replace function public.cm_gif_shape_ok(g jsonb) returns boolean language sql immutable as $$
      select g is null or (jsonb_typeof(g) = 'object' and (
        (jsonb_exists(g, 'removed') and g->'removed' = 'true'::jsonb and jsonb_exists(g, 'p') and jsonb_exists(g, 'id')
           and not exists (select 1 from jsonb_object_keys(g) k where k not in ('removed', 'p', 'id'))
           and g->>'p' in ('klipy', 'fixture') and g->>'id' ~ '^[A-Za-z0-9_-]{1,64}$')
        or (not jsonb_exists(g, 'removed') and jsonb_exists(g, 'p') and jsonb_exists(g, 'id') and jsonb_exists(g, 'w') and jsonb_exists(g, 'h')
           and not exists (select 1 from jsonb_object_keys(g) k where k not in ('p', 'id', 'w', 'h', 'alt', 'spoiler'))
           and g->>'p' in ('klipy', 'fixture') and g->>'id' ~ '^[A-Za-z0-9_-]{1,64}$'
           and jsonb_typeof(g->'w') = 'number' and jsonb_typeof(g->'h') = 'number'
           and case when (g->>'w') ~ '^[0-9]{1,4}$' then (g->>'w')::int between 16 and 4000 else false end
           and case when (g->>'h') ~ '^[0-9]{1,4}$' then (g->>'h')::int between 16 and 4000 else false end
           and (not jsonb_exists(g, 'alt') or (jsonb_typeof(g->'alt') = 'string' and char_length(g->>'alt') <= 100))
           and (not jsonb_exists(g, 'spoiler') or jsonb_typeof(g->'spoiler') = 'boolean'))))
    $$;
  $f$;

  -- ---- tables
  if to_regclass('public.cm_messages') is null then
    create table public.cm_messages (
      id bigint generated always as identity primary key,
      channel_id bigint not null references public.cm_channels(id) on delete cascade,
      space_id bigint not null,
      site_id text not null,
      seq bigint not null,
      author_id uuid references public.profiles(id) on delete set null,
      kind text not null default 'text' constraint cm_messages_kind_check check (kind in ('text', 'quiz_card', 'result_card', 'system')),
      body text constraint cm_messages_body_len check (char_length(body) <= 1000),
      entities jsonb,
      embed jsonb,
      gif jsonb,
      reply_to_id bigint references public.cm_messages(id) on delete set null,
      client_nonce uuid,
      status text not null default 'visible' constraint cm_messages_status_check check (status in ('visible', 'held', 'hidden', 'deleted')),
      moderation jsonb,
      reaction_counts jsonb not null default '{}'::jsonb,
      edited_at timestamptz,
      created_at timestamptz not null default now(),
      legal_hold boolean not null default false,
      wipe_at timestamptz,
      constraint cm_messages_gif_shape check (public.cm_gif_shape_ok(gif)),
      constraint cm_messages_gif_kind check (gif is null or kind = 'text'),
      constraint cm_messages_has_content check (status in ('deleted', 'hidden') or kind <> 'text' or body is not null or gif is not null)
    );
  end if;
  create unique index if not exists cm_messages_channel_seq_uq on public.cm_messages (channel_id, seq);
  create unique index if not exists cm_messages_author_nonce_uq on public.cm_messages (author_id, client_nonce);
  create index if not exists cm_messages_channel_seq_idx on public.cm_messages (channel_id, seq desc);
  create index if not exists cm_messages_author_idx on public.cm_messages (author_id, created_at desc);
  create index if not exists cm_messages_space_idx on public.cm_messages (space_id, created_at desc);
  create index if not exists cm_messages_held_idx on public.cm_messages (space_id, created_at) where status = 'held';
  create index if not exists cm_messages_gif_idx on public.cm_messages (author_id, created_at desc) where gif is not null;
  alter table public.cm_messages enable row level security;

  if to_regclass('public.cm_message_edits') is null then
    create table public.cm_message_edits (
      id bigint generated always as identity primary key,
      message_id bigint not null references public.cm_messages(id) on delete cascade,
      old_body text,
      edited_at timestamptz not null default now()
    );
  end if;
  create index if not exists cm_message_edits_message_idx on public.cm_message_edits (message_id);
  alter table public.cm_message_edits enable row level security;

  if to_regclass('public.cm_reactions') is null then
    create table public.cm_reactions (
      id bigint generated always as identity primary key,
      message_id bigint not null references public.cm_messages(id) on delete cascade,
      user_id uuid not null references public.profiles(id) on delete cascade,
      reaction text not null constraint cm_reactions_reaction_check check (reaction in ('love', 'haha', 'shook', 'crying', 'fire', 'cheer')),
      created_at timestamptz not null default now(),
      constraint cm_reactions_uq unique (message_id, user_id, reaction)
    );
  end if;
  create index if not exists cm_reactions_message_idx on public.cm_reactions (message_id);
  create index if not exists cm_reactions_user_idx on public.cm_reactions (user_id, created_at desc);
  alter table public.cm_reactions enable row level security;

  if to_regclass('public.cm_pins') is null then
    create table public.cm_pins (
      id bigint generated always as identity primary key,
      channel_id bigint not null references public.cm_channels(id) on delete cascade,
      message_id bigint not null references public.cm_messages(id) on delete cascade,
      pinned_by uuid references public.profiles(id) on delete set null,
      pinned_at timestamptz not null default now(),
      constraint cm_pins_message_uq unique (message_id)
    );
  end if;
  create index if not exists cm_pins_channel_idx on public.cm_pins (channel_id);
  alter table public.cm_pins enable row level security;

  if to_regclass('public.cm_reads') is null then
    create table public.cm_reads (
      id bigint generated always as identity primary key,
      user_id uuid not null references public.profiles(id) on delete cascade,
      channel_id bigint not null references public.cm_channels(id) on delete cascade,
      last_read_seq bigint not null default 0,
      updated_at timestamptz not null default now(),
      constraint cm_reads_uq unique (user_id, channel_id)
    );
  end if;
  alter table public.cm_reads enable row level security;

  if to_regclass('public.cm_events') is null then
    create table public.cm_events (
      id bigint generated always as identity primary key,
      space_id bigint not null references public.cm_spaces(id) on delete cascade,
      channel_id bigint references public.cm_channels(id) on delete set null,
      kind text not null constraint cm_events_kind_check check (kind in ('office_hours', 'quiz_night', 'comeback', 'episode', 'other')),
      title text not null constraint cm_events_title_len check (char_length(title) between 1 and 80),
      body text constraint cm_events_body_len check (char_length(body) <= 500),
      starts_at timestamptz not null,
      ends_at timestamptz not null,
      live_room_code text,
      status text not null default 'scheduled' constraint cm_events_status_check check (status in ('scheduled', 'cancelled', 'done')),
      created_by uuid references public.profiles(id) on delete set null,
      created_at timestamptz not null default now(),
      constraint cm_events_dates_check check (ends_at > starts_at)
    );
  end if;
  -- COMMUNITY-1 train round (R-C-23): who cancelled an event and the note they left. Added apart from the create so a database that already has the table gets them too.
  alter table public.cm_events add column if not exists cancelled_by uuid constraint cm_events_cancelled_by_fkey references public.profiles(id) on delete set null;
  alter table public.cm_events add column if not exists cancel_note text;
  if not exists (select 1 from pg_constraint where conname = 'cm_events_cancel_note_len' and conrelid = 'public.cm_events'::regclass) then
    alter table public.cm_events add constraint cm_events_cancel_note_len check (char_length(cancel_note) <= 140);
  end if;
  create index if not exists cm_events_space_idx on public.cm_events (space_id, starts_at);
  alter table public.cm_events enable row level security;

  if to_regclass('public.cm_event_reminders') is null then
    create table public.cm_event_reminders (
      id bigint generated always as identity primary key,
      event_id bigint not null references public.cm_events(id) on delete cascade,
      user_id uuid not null references public.profiles(id) on delete cascade,
      created_at timestamptz not null default now(),
      constraint cm_event_reminders_uq unique (event_id, user_id)
    );
  end if;
  alter table public.cm_event_reminders enable row level security;

  if to_regclass('public.cm_gif_media') is null then
    create table public.cm_gif_media (
      id bigint generated always as identity primary key,
      provider text not null constraint cm_gif_media_provider_check check (provider in ('klipy', 'fixture')),
      gif_id text not null constraint cm_gif_media_id_check check (gif_id ~ '^[A-Za-z0-9_-]{1,64}$'),
      title text constraint cm_gif_media_title_len check (char_length(title) <= 200),
      tags text[] not null default '{}' constraint cm_gif_media_tags_len check (cardinality(tags) <= 20),
      rating text,
      w smallint not null constraint cm_gif_media_w_check check (w between 16 and 4000),
      h smallint not null constraint cm_gif_media_h_check check (h between 16 and 4000),
      thumb_url text not null,
      thumb_loop_url text not null,
      still_url text not null,
      loop_url text not null,
      webm_url text,
      resolved_at timestamptz not null default now(),
      sent_count integer not null default 0,
      last_sent_at timestamptz,
      blocked boolean not null default false,
      gone_at timestamptz,
      constraint cm_gif_media_uq unique (provider, gif_id)
    );
  end if;
  create index if not exists cm_gif_media_unsent_idx on public.cm_gif_media (resolved_at) where sent_count = 0;
  alter table public.cm_gif_media enable row level security;

  -- Policies (11.3): events are public to read, reminders are the fan's own; everything else has no policy and is read through the RPCs.
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'cm_events' and policyname = 'cm_events_select') then
    create policy cm_events_select on public.cm_events for select to anon, authenticated using (status = 'scheduled');
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'cm_event_reminders' and policyname = 'cm_event_reminders_own') then
    create policy cm_event_reminders_own on public.cm_event_reminders for select to authenticated using (user_id = auth.uid());
  end if;

  -- ---- small helpers (internal, granted to nobody)
  execute $f$
    create or replace function public.cm_norm(t text) returns text language sql immutable as $$
      select lower(regexp_replace(btrim(normalize(coalesce(t, ''), NFKC)), '\s+', ' ', 'g'))
    $$;
  $f$;

  execute $f$
    create or replace function public.cm_eff_status(c public.cm_channels) returns text language sql stable as $$
      select case when c.status = 'locked' and c.locked_until is not null and c.locked_until <= now() then 'open' else c.status end
    $$;
  $f$;

  execute $f$
    create or replace function public.cm_slow_active(c public.cm_channels) returns boolean language sql stable as $$
      select coalesce(c.slow_temp_s, 0) > 0 and c.slow_temp_until is not null and c.slow_temp_until > now()
    $$;
  $f$;

  execute $f$
    create or replace function public.cm_reactions_count_trg() returns trigger language plpgsql as $$
    declare v_msg bigint := coalesce(new.message_id, old.message_id);
    begin
      update public.cm_messages m
         set reaction_counts = coalesce((select jsonb_object_agg(r.reaction, r.n) from (select reaction, count(*) as n from public.cm_reactions where message_id = v_msg group by reaction) r), '{}'::jsonb)
       where m.id = v_msg;
      return null;
    end $$;
  $f$;
  if not exists (select 1 from pg_trigger where tgrelid = 'public.cm_reactions'::regclass and tgname = 'cm_reactions_count') then
    create trigger cm_reactions_count after insert or delete on public.cm_reactions for each row execute function public.cm_reactions_count_trg();
  end if;

  -- The raid guard (6.3): 30 messages in 30 s put slow mode 30 s for new members on the room for 30 minutes and alert staff.
  execute $f$
    create or replace function public.cm_chat_raid_slow(p_channel bigint, p_fx jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
    declare c public.cm_channels%rowtype;
    begin
      select * into c from public.cm_channels where id = p_channel;
      if not found or public.cm_slow_active(c) then return p_fx; end if;
      update public.cm_channels set slow_temp_s = 30, slow_temp_until = now() + interval '30 minutes', slow_temp_new_only = true where id = p_channel;
      return public.cm_fx_add(p_fx, 'room_state', jsonb_build_object('channel_id', p_channel));
    end $$;
  $f$;

  -- ---- GIF helpers (used by cm_send here and by cm_comment and the post RPCs of C03)
  execute $f$
    create or replace function public.cm_gif_stamps(p_uid uuid) returns timestamptz[] language plpgsql stable security definer set search_path = public as $$
    declare v timestamptz[]; w timestamptz[] := '{}';
    begin
      select coalesce(array_agg(created_at), '{}') into v from public.cm_messages where author_id = p_uid and gif is not null and not jsonb_exists(gif, 'removed') and created_at > now() - interval '1 day';
      if to_regclass('public.cm_comments') is not null then
        execute 'select coalesce(array_agg(created_at), ''{}'') from public.cm_comments where author_id = $1 and gif is not null and not jsonb_exists(gif, ''removed'') and created_at > now() - interval ''1 day''' into w using p_uid;
      end if;
      return v || w;
    end $$;
  $f$;

  execute $f$
    create or replace function public.cm_gif_duplicate(p_uid uuid, p_gif jsonb) returns boolean language plpgsql stable security definer set search_path = public as $$
    declare v boolean; w boolean := false; win int := public.cm_const('duplicateWindow');
    begin
      select exists (select 1 from public.cm_messages where author_id = p_uid and gif ->> 'p' = p_gif ->> 'p' and gif ->> 'id' = p_gif ->> 'id' and created_at > now() - make_interval(secs => win)) into v;
      if not v and to_regclass('public.cm_comments') is not null then
        execute 'select exists (select 1 from public.cm_comments where author_id = $1 and gif ->> ''p'' = $2 ->> ''p'' and gif ->> ''id'' = $2 ->> ''id'' and created_at > now() - make_interval(secs => $3))' into w using p_uid, p_gif, win;
      end if;
      return v or w;
    end $$;
  $f$;

  -- The checks every write that carries a GIF shares (gifCheck of the fake store); returns the object to store (w and h come from the media row, never the client).
  execute $f$
    create or replace function public.cm_gif_check(p_input jsonb, p_tier text, p_channel_kind text) returns jsonb language plpgsql stable security definer set search_path = public as $$
    declare m public.cm_gif_media%rowtype; out jsonb;
    begin
      if exists (select 1 from jsonb_object_keys(p_input) k where k not in ('p', 'id', 'alt', 'spoiler')) then perform public.cm_raise('gif_invalid'); end if;
      if p_channel_kind = 'mod' then perform public.cm_raise('gif_not_here'); end if;
      if p_tier = 'new' then perform public.cm_raise('gif_locked', jsonb_build_object('reason', 'new_member')); end if;
      if jsonb_typeof(p_input->'p') is distinct from 'string' or jsonb_typeof(p_input->'id') is distinct from 'string'
         or (p_input->>'id') !~ '^[A-Za-z0-9_-]{1,64}$' or (p_input->>'p') not in ('klipy', 'fixture') then perform public.cm_raise('gif_invalid'); end if;
      select * into m from public.cm_gif_media where provider = p_input->>'p' and gif_id = p_input->>'id';
      if not found then perform public.cm_raise('gif_invalid'); end if;
      if m.gone_at is not null or now() - m.resolved_at > interval '24 hours' then perform public.cm_raise('gif_invalid'); end if;
      if m.blocked then perform public.cm_raise('gif_blocked'); end if;
      if jsonb_typeof(p_input->'alt') = 'string' and char_length(p_input->>'alt') > 100 then perform public.cm_raise('body_invalid'); end if;
      out := jsonb_build_object('p', m.provider, 'id', m.gif_id, 'w', m.w, 'h', m.h);
      if jsonb_typeof(p_input->'alt') = 'string' and (p_input->>'alt') <> '' then out := out || jsonb_build_object('alt', p_input->>'alt'); end if;
      if p_input->'spoiler' = 'true'::jsonb then out := out || jsonb_build_object('spoiler', true); end if;
      return out;
    end $$;
  $f$;

  -- ---- redaction: a hidden or deleted row has no text, no author, no GIF and no embed in any read
  execute $f$
    create or replace function public.cm_msg_out(m public.cm_messages, p_viewer uuid) returns jsonb language plpgsql stable security definer set search_path = public as $$
    declare gone boolean := m.status in ('hidden', 'deleted'); rm public.cm_messages%rowtype; live boolean; rep jsonb := null;
    begin
      if m.reply_to_id is not null then
        select * into rm from public.cm_messages where id = m.reply_to_id;
        if found then
          live := rm.status = 'visible' or (rm.status = 'held' and rm.author_id is not distinct from p_viewer);
          rep := jsonb_build_object(
            'id', rm.id,
            'handle', case when live then (select username from public.profiles where id = rm.author_id) else null end,
            'snippet', case when live then left(coalesce(rm.body, ''), 80) else '' end,
            'gif', live and rm.gif is not null and not jsonb_exists(rm.gif, 'removed'));
        end if;
      end if;
      return jsonb_build_object(
        'id', m.id, 'channel_id', m.channel_id, 'seq', m.seq, 'kind', m.kind,
        'author', case when gone then null else public.cm_author(m.author_id, m.space_id) end,
        'body', case when gone then null else m.body end,
        'entities', case when gone then null else m.entities end,
        'embed', case when gone then null else m.embed end,
        'gif', case when gone then null else m.gif end,
        'reply', rep, 'status', m.status,
        'reaction_counts', case when gone then '{}'::jsonb else m.reaction_counts end,
        'edited_at', public.cm_iso(m.edited_at), 'at', public.cm_iso(m.created_at));
    end $$;
  $f$;

  execute $f$
    create or replace function public.cm_msg_view(m public.cm_messages, p_viewer uuid) returns jsonb language sql stable security definer set search_path = public as $$
      select public.cm_msg_out(m, p_viewer) || jsonb_build_object(
        'mine_reactions', coalesce((select jsonb_agg(r.reaction order by r.id) from public.cm_reactions r where r.message_id = m.id and r.user_id = p_viewer), '[]'::jsonb),
        'notice_id', case when m.author_id is not distinct from p_viewer and m.status = 'hidden' then (m.moderation->>'bundle_id')::bigint else null end,
        'rule', case when m.author_id is not distinct from p_viewer and m.status = 'hidden' then m.moderation->>'rule' else null end,
        'pinned', exists (select 1 from public.cm_pins p where p.message_id = m.id))
    $$;
  $f$;

  -- Correction 7: the synthetic "3 fans joined today" line, never stored. One per UTC day, in the first chat room of the space only,
  -- from 3 joiners (leaving out fans who blocked the reader), at most 3 handles in join order then `more`, only when join notices are on.
  execute $f$
    create or replace function public.cm_join_lines(p_channel bigint, p_viewer uuid) returns jsonb language plpgsql stable security definer set search_path = public as $$
    declare ch public.cm_channels%rowtype; sp public.cm_spaces%rowtype; v_primary bigint; out jsonb := '[]'::jsonb; d record; v_at timestamptz; v_after bigint;
    begin
      select * into ch from public.cm_channels where id = p_channel;
      select * into sp from public.cm_spaces where id = ch.space_id;
      if not coalesce((sp.settings->>'join_notices')::boolean, false) then return out; end if;
      select id into v_primary from public.cm_channels where space_id = sp.id and kind = 'chat' order by sort, id limit 1;
      if v_primary is distinct from ch.id then return out; end if;
      for d in
        select to_char(m.joined_at at time zone 'UTC', 'YYYY-MM-DD') as day, count(*) as n, max(m.joined_at) as last_join,
               (array_agg(pr.username order by m.joined_at, m.id))[1:3] as handles
          from public.cm_members m join public.profiles pr on pr.id = m.user_id
         where m.space_id = sp.id and m.status = 'active' and not public.cm_blocked(m.user_id, p_viewer)
         group by 1 having count(*) >= 3 order by 1
      loop
        v_at := d.last_join;
        select coalesce(max(seq), 0) into v_after from public.cm_messages where channel_id = ch.id and created_at <= v_at;
        out := out || jsonb_build_array(jsonb_build_object('kind', 'join_line', 'id', 'join:' || ch.id || ':' || d.day, 'day', d.day, 'at', public.cm_iso(v_at),
                 'after_seq', v_after, 'handles', to_jsonb(d.handles), 'more', greatest(0, d.n - 3), 'count', d.n));
      end loop;
      return out;
    end $$;
  $f$;

  -- The common tail of cm_history and cm_around: the messages with a seq in [p_min, p_max] the viewer may see, plus the join lines that fall in the window.
  execute $f$
    create or replace function public.cm_history_build(p_channel bigint, p_viewer uuid, p_min bigint, p_max bigint, p_before boolean, p_after boolean) returns jsonb
      language plpgsql stable security definer set search_path = public as $$
    declare ch public.cm_channels%rowtype; lo numeric; hi numeric; lines jsonb; items jsonb;
    begin
      select * into ch from public.cm_channels where id = p_channel;
      lo := case when p_before then coalesce(p_min, 0) else 0 end;
      hi := case when p_after and p_max is not null then p_max else 1e30 end;
      select coalesce(jsonb_agg(l), '[]'::jsonb) into lines from jsonb_array_elements(public.cm_join_lines(p_channel, p_viewer)) l
       where (l->>'after_seq')::numeric >= lo and (l->>'after_seq')::numeric < hi;
      select coalesce(jsonb_agg(x.j order by x.k, x.o, x.s), '[]'::jsonb) into items from (
        select m.seq::numeric as k, 1 as o, m.seq as s, public.cm_msg_view(m, p_viewer) as j
          from public.cm_messages m
         where m.channel_id = p_channel and p_min is not null and m.seq between p_min and p_max and (m.status <> 'held' or m.author_id is not distinct from p_viewer)
        union all
        select (greatest((l->>'after_seq')::numeric, coalesce(p_min, 1) - 1) + 0.5), 0, (l->>'after_seq')::bigint, l
          from jsonb_array_elements(lines) l
      ) x;
      return jsonb_build_object(
        'items', items, 'has_more_before', p_before, 'has_more_after', p_after, 'last_seq', ch.last_seq,
        'pins', coalesce((select jsonb_agg(p.message_id order by p.id) from public.cm_pins p where p.channel_id = ch.id), '[]'::jsonb),
        'channel', jsonb_build_object('id', ch.id, 'status', public.cm_eff_status(ch), 'slow_mode_s', ch.slow_mode_s,
          'slow_temp_s', case when public.cm_slow_active(ch) then ch.slow_temp_s else null end,
          'slow_temp_until', case when public.cm_slow_active(ch) then public.cm_iso(ch.slow_temp_until) else null end,
          'last_seq', ch.last_seq, 'last_message_at', public.cm_iso(ch.last_message_at)));
    end $$;
  $f$;

  -- ---- RPCs: writes (service role)
  execute $f$
    create or replace function public.cm_send(p_actor uuid, p_channel bigint, p_kind text, p_nonce uuid, p_body text default null, p_entities jsonb default null,
      p_embed jsonb default null, p_reply_to bigint default null, p_hold text default null, p_flag text default null, p_gif jsonb default null) returns jsonb
      language plpgsql security definer set search_path = public as $$
    declare
      ch public.cm_channels%rowtype; sp public.cm_spaces%rowtype; same public.cm_messages%rowtype; reply public.cm_messages%rowtype; msg public.cm_messages%rowtype;
      fx jsonb := '{}'::jsonb; v_role text; v_tier text; v_staff boolean; v_created timestamptz; v_body text; v_gif jsonb := null; v_retry int; v_stamps timestamptz[];
      v_slow int; v_last timestamptz; v_ments jsonb; v_seq bigint; v_held boolean; v_snapshot jsonb; v_payload jsonb; v_cap int; u uuid; v_burst int;
      v_has_reply boolean := false;
    begin
      perform public.cm_pre(p_actor);
      select * into ch from public.cm_channels where id = p_channel;
      if not found then perform public.cm_raise('channel_not_found'); end if;
      select * into sp from public.cm_spaces where id = ch.space_id;
      -- A retry with the same nonce returns the stored row, before any limit can refuse it.
      select * into same from public.cm_messages where author_id = p_actor and client_nonce = p_nonce;
      if found then
        return jsonb_build_object('message', public.cm_msg_out(same, p_actor), 'created', false, 'held', same.status = 'held', 'effects', fx);
      end if;
      perform public.cm_assert_not_restricted(p_actor, sp.id);
      v_role := public.cm_role_in(sp.id, p_actor);
      if ch.kind = 'mod' then
        if not public.cm_is_staff_of_site(sp.site_id, p_actor) then perform public.cm_raise('not_member'); end if;
      elsif v_role is null then perform public.cm_raise('not_member');
      end if;
      if ch.kind = 'board' then perform public.cm_raise('channel_not_chat'); end if;
      if sp.status = 'resting' then perform public.cm_raise('space_resting'); end if;
      if ch.kind <> 'mod' and sp.status <> 'open' then perform public.cm_raise('space_not_open'); end if;
      if sp.status = 'closed' then perform public.cm_raise('space_not_open'); end if;
      v_tier := public.cm_tier(sp.id, p_actor);
      v_staff := v_tier = 'staff';
      if ch.status = 'archived' then perform public.cm_raise('channel_closed', jsonb_build_object('reason', 'archived')); end if;
      if public.cm_eff_status(ch) = 'locked' and not v_staff then perform public.cm_raise('channel_closed', jsonb_build_object('reason', 'locked')); end if;
      if ch.kind = 'event' then
        if ch.starts_at is not null and ch.starts_at > now() then perform public.cm_raise('channel_closed', jsonb_build_object('reason', 'not_open')); end if;
        if ch.ends_at is not null and ch.ends_at <= now() then perform public.cm_raise('channel_closed', jsonb_build_object('reason', 'ended')); end if;
      end if;
      if ch.min_write_role = 'trusted' and v_tier <> 'trusted' and not v_staff then perform public.cm_raise('role_required'); end if;
      if ch.min_write_role = 'moderator' and not v_staff then perform public.cm_raise('role_required'); end if;
      select created_at into v_created from public.profiles where id = p_actor;
      if not v_staff and now() - v_created < make_interval(secs => public.cm_const('accountAgeChat')) then
        perform public.cm_raise('account_too_new', jsonb_build_object('retry_after', ceil(extract(epoch from (v_created + make_interval(secs => public.cm_const('accountAgeChat')) - now())))::int));
      end if;
      if p_kind = 'system' then perform public.cm_raise('forbidden', jsonb_build_object('reason', 'system_kind')); end if;
      if p_kind not in ('text', 'quiz_card', 'result_card') then perform public.cm_raise('body_invalid'); end if;
      if p_kind <> 'text' and p_gif is not null then perform public.cm_raise('gif_invalid'); end if;
      if p_kind = 'quiz_card' and not (p_embed->>'kind' = 'quiz' and (p_embed->>'site' = sp.site_id or sp.site_id = 'hub')) then perform public.cm_raise('body_invalid'); end if;
      if p_kind = 'result_card' and not (p_embed->>'kind' = 'result' and (p_embed->>'site' = sp.site_id or sp.site_id = 'hub')) then perform public.cm_raise('body_invalid'); end if;
      v_body := coalesce(p_body, '');
      if char_length(v_body) > public.cm_const('chatBody') then perform public.cm_raise('too_long', jsonb_build_object('limit', public.cm_const('chatBody'))); end if;
      if cardinality(string_to_array(v_body, E'\n')) > public.cm_const('chatLines') then perform public.cm_raise('too_long', jsonb_build_object('limit', public.cm_const('chatLines'))); end if;
      if p_kind = 'text' and btrim(v_body) = '' and p_gif is null then perform public.cm_raise('body_invalid'); end if;
      -- mentions: at most the tier's cap in the entities; the ones that count are active members, never the author or a Team account
      v_ments := coalesce(p_entities->'mentions', '[]'::jsonb);
      if jsonb_typeof(v_ments) = 'array' and jsonb_array_length(v_ments) > public.cm_limit_num('mentions', v_tier) then
        perform public.cm_raise('mention_limit', jsonb_build_object('limit', public.cm_limit_num('mentions', v_tier)));
      end if;
      if p_reply_to is not null then
        select * into reply from public.cm_messages where id = p_reply_to;
        if not found or reply.channel_id <> ch.id or reply.status <> 'visible' then perform public.cm_raise('reply_invalid'); end if;
        v_has_reply := true;
        if reply.author_id is not null and public.cm_blocked(reply.author_id, p_actor) then perform public.cm_raise('blocked'); end if;
      end if;
      if p_gif is not null then
        v_gif := public.cm_gif_check(p_gif, v_tier, ch.kind);
        if public.cm_gif_duplicate(p_actor, v_gif) then perform public.cm_raise('duplicate'); end if;
      end if;
      if btrim(v_body) <> '' and exists (select 1 from public.cm_messages m where m.author_id = p_actor and m.body is not null and public.cm_norm(m.body) = public.cm_norm(v_body)
                                          and now() - m.created_at < make_interval(secs => public.cm_const('duplicateWindow'))) then
        perform public.cm_raise('duplicate');
      end if;
      if not v_staff then
        v_slow := greatest(ch.slow_mode_s, case when public.cm_slow_active(ch) and (not ch.slow_temp_new_only or v_tier = 'new') then coalesce(ch.slow_temp_s, 0) else 0 end);
        select max(created_at) into v_last from public.cm_messages where author_id = p_actor and channel_id = ch.id;
        if v_slow > 0 and v_last is not null and now() - v_last < make_interval(secs => v_slow) then
          perform public.cm_raise('slow_mode', jsonb_build_object('retry_after', ceil(extract(epoch from (v_last + make_interval(secs => v_slow) - now())))::int));
        end if;
      end if;
      select coalesce(array_agg(created_at), '{}') into v_stamps from public.cm_messages where author_id = p_actor and created_at > now() - interval '1 day';
      v_retry := public.cm_window_retry(v_stamps, public.cm_limit_windows('chat', v_tier));
      if v_retry > 0 then perform public.cm_raise('rate_limited', jsonb_build_object('retry_after', v_retry)); end if;
      if v_gif is not null then
        v_retry := public.cm_window_retry(public.cm_gif_stamps(p_actor), public.cm_limit_windows('gif', v_tier));
        if v_retry > 0 then perform public.cm_raise('gif_rate', jsonb_build_object('retry_after', v_retry)); end if;
      end if;
      -- ---- effect
      update public.cm_channels set last_seq = last_seq + 1 where id = ch.id returning last_seq into v_seq;
      v_held := p_hold is not null;
      insert into public.cm_messages (channel_id, space_id, site_id, seq, author_id, kind, body, entities, embed, gif, reply_to_id, client_nonce, status)
      values (ch.id, sp.id, sp.site_id, v_seq, p_actor, p_kind, case when btrim(v_body) <> '' or p_kind <> 'text' then v_body else null end, p_entities, p_embed, v_gif,
              case when v_has_reply then reply.id else null end, p_nonce, case when v_held then 'held' else 'visible' end)
      returning * into msg;
      if v_gif is not null then
        update public.cm_gif_media set sent_count = sent_count + 1, last_sent_at = now() where provider = v_gif->>'p' and gif_id = v_gif->>'id';
      end if;
      v_snapshot := jsonb_build_object('kind', 'message', 'body', msg.body, 'gif', msg.gif, 'channel_id', ch.id, 'at', public.cm_iso(msg.created_at));
      if p_hold is not null then
        fx := public.cm_filter_report(sp.site_id, sp.id, 'message', msg.id::text, p_actor, p_hold, v_snapshot, fx);
      end if;
      if not v_held then
        update public.cm_channels set last_message_at = msg.created_at where id = ch.id;
        update public.cm_spaces set last_activity_at = msg.created_at where id = sp.id;
        update public.cm_members set visible_messages = visible_messages + 1,
               active_days = active_days + case when last_seen_at is null or (last_seen_at at time zone 'UTC')::date <> (now() at time zone 'UTC')::date then 1 else 0 end,
               last_seen_at = now()
         where space_id = sp.id and user_id = p_actor;
        if p_flag is not null then
          fx := public.cm_filter_report(sp.site_id, sp.id, 'message', msg.id::text, p_actor, p_flag, v_snapshot, fx);
        end if;
        v_payload := jsonb_build_object('space_id', sp.id, 'channel_id', ch.id, 'message_id', msg.id);
        if v_has_reply and reply.author_id is not null then
          if public.cm_notify(reply.author_id, 'cm_reply', sp.site_id, 'reply:message:' || reply.id, p_actor, 'message:' || msg.id, v_payload, true, sp.id) then
            fx := public.cm_fx_add(fx, 'pings', jsonb_build_object('user_id', reply.author_id, 'type', 'cm_reply'));
          end if;
        end if;
        if jsonb_typeof(v_ments) = 'array' then
          for u in
            select t.u from (select (e->>'user_id')::uuid as u, min(o) as o from jsonb_array_elements(v_ments) with ordinality x(e, o) group by 1) t
             where t.u <> p_actor and exists (select 1 from public.cm_members mm where mm.space_id = sp.id and mm.user_id = t.u and mm.status = 'active')
               and not public.is_editorial(t.u) order by t.o
          loop
            if v_has_reply and u is not distinct from reply.author_id then continue; end if;
            if public.cm_notify(u, 'cm_mention', sp.site_id, 'mention:message:' || msg.id, p_actor, 'message:' || msg.id, v_payload, true, sp.id) then
              fx := public.cm_fx_add(fx, 'pings', jsonb_build_object('user_id', u, 'type', 'cm_mention'));
            end if;
          end loop;
        end if;
        select count(*) into v_burst from public.cm_messages where channel_id = ch.id and created_at >= now() - interval '30 seconds';
        if v_burst >= 30 then
          fx := public.cm_chat_raid_slow(ch.id, fx);
          fx := public.cm_fx_add(fx, 'alerts', jsonb_build_object('kind', 'raid', 'space_id', sp.id, 'ref', 'messages:' || ch.id));
        end if;
      end if;
      return jsonb_build_object('message', public.cm_msg_out(msg, p_actor), 'created', true, 'held', v_held, 'effects', fx);
    end $$;
  $f$;

  execute $f$
    create or replace function public.cm_edit_message(p_actor uuid, p_message bigint, p_body text, p_entities jsonb default null, p_remove_gif boolean default false) returns jsonb
      language plpgsql security definer set search_path = public as $$
    declare m public.cm_messages%rowtype; v_body text; v_keep boolean;
    begin
      perform public.cm_pre(p_actor);
      select * into m from public.cm_messages where id = p_message;
      if not found then perform public.cm_raise('not_found'); end if;
      if m.author_id is distinct from p_actor then perform public.cm_raise('not_author'); end if;
      if m.status = 'deleted' then perform public.cm_raise('not_found'); end if;
      if m.status = 'hidden' then perform public.cm_raise('forbidden', jsonb_build_object('reason', 'hidden')); end if;
      perform public.cm_assert_not_restricted(p_actor, m.space_id);
      if now() - m.created_at > make_interval(secs => public.cm_const('editWindowChat')) then perform public.cm_raise('edit_window'); end if;
      v_body := coalesce(p_body, '');
      if char_length(v_body) > public.cm_const('chatBody') then perform public.cm_raise('too_long', jsonb_build_object('limit', public.cm_const('chatBody'))); end if;
      if cardinality(string_to_array(v_body, E'\n')) > public.cm_const('chatLines') then perform public.cm_raise('too_long', jsonb_build_object('limit', public.cm_const('chatLines'))); end if;
      v_keep := not coalesce(p_remove_gif, false) and m.gif is not null and not jsonb_exists(m.gif, 'removed');
      if btrim(v_body) = '' and not v_keep and m.kind = 'text' then perform public.cm_raise('body_invalid'); end if;
      perform public.cm_rate_hit(p_actor, 'edit_message', public.cm_tier(m.space_id, p_actor));
      insert into public.cm_message_edits (message_id, old_body) values (m.id, m.body);
      update public.cm_messages set body = v_body, entities = coalesce(p_entities, entities), gif = case when coalesce(p_remove_gif, false) then null else gif end, edited_at = now()
       where id = m.id returning * into m;
      return jsonb_build_object('message', public.cm_msg_out(m, p_actor), 'effects', '{}'::jsonb);
    end $$;
  $f$;

  execute $f$
    create or replace function public.cm_delete_message(p_actor uuid, p_message bigint) returns jsonb language plpgsql security definer set search_path = public as $$
    declare m public.cm_messages%rowtype;
    begin
      perform public.cm_pre(p_actor);
      select * into m from public.cm_messages where id = p_message;
      if not found then perform public.cm_raise('not_found'); end if;
      if m.author_id is distinct from p_actor then perform public.cm_raise('not_author'); end if;
      if m.status = 'deleted' then perform public.cm_raise('not_found'); end if;
      update public.cm_messages set status = 'deleted', body = null, gif = null, entities = null, embed = null where id = m.id;
      delete from public.cm_message_edits where message_id = m.id;
      delete from public.cm_pins where message_id = m.id;
      return jsonb_build_object('id', m.id, 'channel_id', m.channel_id,
        'effects', jsonb_build_object('removed', jsonb_build_array(jsonb_build_object('channel_id', m.channel_id, 'id', m.id, 'status', 'deleted'))));
    end $$;
  $f$;

  execute $f$
    create or replace function public.cm_react(p_actor uuid, p_message bigint, p_reaction text, p_on boolean) returns jsonb language plpgsql security definer set search_path = public as $$
    declare m public.cm_messages%rowtype; ch public.cm_channels%rowtype; sp public.cm_spaces%rowtype; v_tier text; v_cap int; v_retry int; v_exists boolean;
    begin
      perform public.cm_pre(p_actor);
      if p_reaction is null or p_reaction not in ('love', 'haha', 'shook', 'crying', 'fire', 'cheer') then perform public.cm_raise('body_invalid'); end if;
      select * into m from public.cm_messages where id = p_message;
      if not found then perform public.cm_raise('not_found'); end if;
      select * into ch from public.cm_channels where id = m.channel_id;
      select * into sp from public.cm_spaces where id = ch.space_id;
      perform public.cm_assert_not_restricted(p_actor, sp.id);
      if public.cm_role_in(sp.id, p_actor) is null then perform public.cm_raise('not_member'); end if;
      -- F10: a staff room is not reacted to, and a room the fan cannot read is not either
      if ch.kind = 'mod' or not public.cm_can_read_channel(ch.id, p_actor) then perform public.cm_raise('not_member'); end if;
      if sp.status = 'resting' then perform public.cm_raise('space_resting'); end if;
      if ch.status = 'archived' then perform public.cm_raise('channel_closed', jsonb_build_object('reason', 'archived')); end if;
      if m.status <> 'visible' then perform public.cm_raise('not_found'); end if;
      if m.author_id is not null and public.cm_blocked(m.author_id, p_actor) then perform public.cm_raise('blocked'); end if;
      v_tier := public.cm_tier(sp.id, p_actor);
      select exists (select 1 from public.cm_reactions where message_id = m.id and user_id = p_actor and reaction = p_reaction) into v_exists;
      if p_on and not v_exists then
        v_cap := public.cm_limit_num('reactionsPerMinute', v_tier);
        if v_cap is not null then
          v_retry := public.cm_window_retry((select coalesce(array_agg(created_at), '{}') from public.cm_reactions where user_id = p_actor and created_at > now() - interval '1 minute'),
                                            jsonb_build_array(jsonb_build_object('seconds', 60, 'max', v_cap)));
          if v_retry > 0 then perform public.cm_raise('rate_limited', jsonb_build_object('retry_after', v_retry)); end if;
        end if;
        insert into public.cm_reactions (message_id, user_id, reaction) values (m.id, p_actor, p_reaction);
      elsif not p_on and v_exists then
        delete from public.cm_reactions where message_id = m.id and user_id = p_actor and reaction = p_reaction;
      end if;
      return jsonb_build_object('message_id', m.id, 'channel_id', m.channel_id, 'counts', (select reaction_counts from public.cm_messages where id = m.id),
        'mine', coalesce((select jsonb_agg(reaction order by id) from public.cm_reactions where message_id = m.id and user_id = p_actor), '[]'::jsonb));
    end $$;
  $f$;

  execute $f$
    create or replace function public.cm_pin(p_actor uuid, p_message bigint, p_on boolean) returns jsonb language plpgsql security definer set search_path = public as $$
    declare m public.cm_messages%rowtype; ch public.cm_channels%rowtype; sp public.cm_spaces%rowtype; v_have boolean;
    begin
      perform public.cm_pre(p_actor);
      select * into m from public.cm_messages where id = p_message;
      if not found then perform public.cm_raise('not_found'); end if;
      select * into ch from public.cm_channels where id = m.channel_id;
      select * into sp from public.cm_spaces where id = ch.space_id;
      if public.cm_rank(public.cm_role_in(sp.id, p_actor)) < public.cm_min_rank('pin') then perform public.cm_raise('forbidden'); end if;
      if m.status <> 'visible' then perform public.cm_raise('not_found'); end if;
      select exists (select 1 from public.cm_pins where message_id = m.id) into v_have;
      if p_on and not v_have then
        if (select count(*) from public.cm_pins where channel_id = ch.id) >= public.cm_const('pins') then
          perform public.cm_raise('limit_reached', jsonb_build_object('limit', public.cm_const('pins')));
        end if;
        insert into public.cm_pins (channel_id, message_id, pinned_by) values (ch.id, m.id, p_actor);
      elsif not p_on and v_have then
        delete from public.cm_pins where message_id = m.id;
      end if;
      perform public.cm_audit_write(p_actor => p_actor, p_role => public.cm_actor_role(sp.id, p_actor), p_site => sp.site_id, p_space => sp.id, p_action => case when p_on then 'pin' else 'unpin' end, p_target_type => 'message', p_target_id => m.id::text);
      return jsonb_build_object('channel_id', ch.id, 'pins', coalesce((select jsonb_agg(message_id order by id) from public.cm_pins where channel_id = ch.id), '[]'::jsonb), 'effects', '{}'::jsonb);
    end $$;
  $f$;

  -- ---- RPCs: reads for a signed-in viewer (auth.uid())
  execute $f$
    create or replace function public.cm_mark_read(p_channel bigint, p_seq bigint) returns jsonb language plpgsql security definer set search_path = public as $$
    declare v uuid := auth.uid(); ch public.cm_channels%rowtype; v_read bigint;
    begin
      if v is null then perform public.cm_raise('unauthorized'); end if;
      select * into ch from public.cm_channels where id = p_channel;
      if not found then perform public.cm_raise('channel_not_found'); end if;
      if ch.kind = 'board' or not public.cm_can_read_channel(ch.id, v) then perform public.cm_raise('not_member'); end if;
      insert into public.cm_reads (user_id, channel_id, last_read_seq) values (v, ch.id, greatest(0, least(p_seq, ch.last_seq)))
      on conflict (user_id, channel_id) do update set last_read_seq = greatest(public.cm_reads.last_read_seq, least(p_seq, ch.last_seq)), updated_at = now()
      returning last_read_seq into v_read;
      return jsonb_build_object('last_read_seq', v_read);
    end $$;
  $f$;

  execute $f$
    create or replace function public.cm_history(p_channel bigint, p_before_seq bigint default null, p_after_seq bigint default null, p_limit integer default 50) returns jsonb
      language plpgsql security definer set search_path = public as $$
    declare v uuid := auth.uid(); ch public.cm_channels%rowtype; lim int; v_min bigint; v_max bigint; v_before boolean; v_after boolean;
    begin
      if v is null then perform public.cm_raise('unauthorized'); end if;
      select * into ch from public.cm_channels where id = p_channel;
      if not found then perform public.cm_raise('channel_not_found'); end if;
      if ch.kind = 'board' or not public.cm_can_read_channel(ch.id, v) then perform public.cm_raise('not_member'); end if;
      lim := least(greatest(coalesce(p_limit, public.cm_const('historyPage')), 1), public.cm_const('historyMax'));
      if p_after_seq is not null then
        select min(seq), max(seq) into v_min, v_max from (
          select seq from public.cm_messages where channel_id = ch.id and seq > p_after_seq and (status <> 'held' or author_id is not distinct from v) order by seq limit lim) t;
        v_before := exists (select 1 from public.cm_messages where channel_id = ch.id and seq <= p_after_seq and (status <> 'held' or author_id is not distinct from v));
        v_after := (select count(*) from public.cm_messages where channel_id = ch.id and seq > p_after_seq and (status <> 'held' or author_id is not distinct from v)) > lim;
      else
        select min(seq), max(seq) into v_min, v_max from (
          select seq from public.cm_messages where channel_id = ch.id and (p_before_seq is null or seq < p_before_seq) and (status <> 'held' or author_id is not distinct from v) order by seq desc limit lim) t;
        v_before := (select count(*) from public.cm_messages where channel_id = ch.id and (p_before_seq is null or seq < p_before_seq) and (status <> 'held' or author_id is not distinct from v)) > lim;
        v_after := p_before_seq is not null and exists (select 1 from public.cm_messages where channel_id = ch.id and seq >= p_before_seq and (status <> 'held' or author_id is not distinct from v));
      end if;
      return public.cm_history_build(ch.id, v, v_min, v_max, v_before, v_after);
    end $$;
  $f$;

  execute $f$
    create or replace function public.cm_around(p_channel bigint, p_seq bigint, p_radius integer default 25) returns jsonb language plpgsql security definer set search_path = public as $$
    declare v uuid := auth.uid(); ch public.cm_channels%rowtype; rad int; v_min bigint; v_max bigint; v_before boolean; v_after boolean;
    begin
      if v is null then perform public.cm_raise('unauthorized'); end if;
      select * into ch from public.cm_channels where id = p_channel;
      if not found then perform public.cm_raise('channel_not_found'); end if;
      if ch.kind = 'board' or not public.cm_can_read_channel(ch.id, v) then perform public.cm_raise('not_member'); end if;
      rad := least(greatest(coalesce(p_radius, 25), 1), public.cm_const('aroundRadiusMax'));
      select min(seq), max(seq) into v_min, v_max from public.cm_messages
       where channel_id = ch.id and abs(seq - p_seq) <= rad and (status <> 'held' or author_id is not distinct from v);
      v_before := exists (select 1 from public.cm_messages where channel_id = ch.id and seq < coalesce(v_min, p_seq) and (status <> 'held' or author_id is not distinct from v));
      v_after := exists (select 1 from public.cm_messages where channel_id = ch.id and seq > coalesce(v_max, p_seq) and (status <> 'held' or author_id is not distinct from v));
      return public.cm_history_build(ch.id, v, v_min, v_max, v_before, v_after);
    end $$;
  $f$;

  execute $f$
    create or replace function public.cm_member_search(p_space bigint, p_prefix text) returns jsonb language plpgsql security definer set search_path = public as $$
    declare v uuid := auth.uid(); q text;
    begin
      if v is null then perform public.cm_raise('unauthorized'); end if;
      if not exists (select 1 from public.cm_spaces where id = p_space) then perform public.cm_raise('space_not_found'); end if;
      if not exists (select 1 from public.cm_members where space_id = p_space and user_id = v and status = 'active') and public.cm_global_role(v) is null then perform public.cm_raise('not_member'); end if;
      q := lower(regexp_replace(coalesce(p_prefix, ''), '^@', ''));
      return jsonb_build_object('members', coalesce((select jsonb_agg(public.cm_author(t.id, p_space) order by t.username) from (
        select pr.id, pr.username from public.cm_members m join public.profiles pr on pr.id = m.user_id
         where m.space_id = p_space and m.status = 'active' and m.user_id <> v and not public.cm_blocked(m.user_id, v) and not public.is_editorial(pr.id)
           and lower(pr.username) like replace(replace(q, '_', '\_'), '%', '\%') || '%'
         order by pr.username limit public.cm_const('memberSearchRows')) t), '[]'::jsonb));
    end $$;
  $f$;

  execute $f$
    create or replace function public.cm_reactors(p_message bigint, p_reaction text) returns jsonb language plpgsql security definer set search_path = public as $$
    declare v uuid := auth.uid(); m public.cm_messages%rowtype; ch public.cm_channels%rowtype; v_total int;
    begin
      if v is null then perform public.cm_raise('unauthorized'); end if;
      select * into m from public.cm_messages where id = p_message;
      if not found then perform public.cm_raise('not_found'); end if;
      select * into ch from public.cm_channels where id = m.channel_id;
      if not public.cm_can_read_channel(ch.id, v) or m.status <> 'visible' then perform public.cm_raise('not_member'); end if;
      select count(*) into v_total from public.cm_reactions r where r.message_id = m.id and r.reaction = p_reaction and not public.cm_blocked(r.user_id, v);
      return jsonb_build_object('users', coalesce((select jsonb_agg(public.cm_author(t.user_id, m.space_id) order by t.id) from (
        select r.id, r.user_id from public.cm_reactions r where r.message_id = m.id and r.reaction = p_reaction and not public.cm_blocked(r.user_id, v)
         order by r.id limit public.cm_const('reactorRows')) t), '[]'::jsonb), 'total', v_total);
    end $$;
  $f$;

  -- The Realtime policy function: a topic a user may join (11.5). false for a guest, an unknown topic, a board, another user's topic.
  execute $f$
    create or replace function public.cm_topic_ok(p_topic text) returns boolean language plpgsql stable security definer set search_path = public as $$
    declare v uuid := auth.uid(); ch public.cm_channels%rowtype;
    begin
      if v is null or not exists (select 1 from public.profiles where id = v and banned_at is null) then return false; end if;
      if p_topic ~ '^cm:c:[0-9]{1,18}$' then
        select * into ch from public.cm_channels where id = substring(p_topic from 6)::bigint;
        return found and ch.kind <> 'board' and public.cm_can_read_channel(ch.id, v);
      elsif p_topic ~ '^cm:u:[0-9a-f-]{36}$' then
        return substring(p_topic from 6) = v::text;
      end if;
      return false;
    end $$;
  $f$;

  if not exists (select 1 from pg_policies where schemaname = 'realtime' and tablename = 'messages' and policyname = 'cm_receive') then
    execute $f$
      create policy cm_receive on realtime.messages for select to authenticated
        using (realtime.messages.extension = 'broadcast' and public.cm_topic_ok((select realtime.topic())))
    $f$;
  end if;

  -- ---- events (8.10)
  execute $f$
    create or replace function public.cm_event_json(e public.cm_events) returns jsonb language sql stable as $$
      select jsonb_build_object('id', e.id, 'space_id', e.space_id, 'channel_id', e.channel_id, 'kind', e.kind, 'title', e.title, 'body', e.body,
        'starts_at', public.cm_iso(e.starts_at), 'ends_at', public.cm_iso(e.ends_at), 'live_room_code', e.live_room_code, 'status', e.status,
        'created_by', e.created_by, 'created_at', public.cm_iso(e.created_at),
        'spoiler_room', coalesce((select c.spoiler_room from public.cm_channels c where c.id = e.channel_id), false),
        'cancelled_by', (select p.username from public.profiles p where p.id = e.cancelled_by), 'cancel_note', e.cancel_note)
    $$;
  $f$;

  -- The train round added two arguments (p_spoiler_room, p_cancel_note): the first signature goes, or both would stay as overloads.
  drop function if exists public.cm_event_upsert(uuid, bigint, text, text, timestamptz, timestamptz, bigint, text, bigint, text, text);

  execute $f$
    create or replace function public.cm_event_upsert(p_actor uuid, p_space bigint, p_kind text, p_title text, p_starts_at timestamptz, p_ends_at timestamptz,
      p_event bigint default null, p_body text default null, p_channel bigint default null, p_live_room_code text default null, p_status text default null,
      p_spoiler_room boolean default null, p_cancel_note text default null) returns jsonb
      language plpgsql security definer set search_path = public as $$
    declare sp public.cm_spaces%rowtype; ch public.cm_channels%rowtype; e public.cm_events%rowtype; v_note text := nullif(btrim(coalesce(p_cancel_note, '')), ''); v_status text; v_room bigint;
      v_base text; v_slug text; v_i int := 1; v_made jsonb;
    begin
      perform public.cm_pre(p_actor);
      select * into sp from public.cm_spaces where id = p_space;
      if not found then perform public.cm_raise('space_not_found'); end if;
      if public.cm_rank(public.cm_role_in(sp.id, p_actor)) < public.cm_rank('moderator') then perform public.cm_raise('forbidden', jsonb_build_object('reason', 'role')); end if;
      if p_kind is null or p_kind not in ('office_hours', 'quiz_night', 'comeback', 'episode', 'other') then perform public.cm_raise('body_invalid'); end if;
      if p_status is not null and p_status not in ('scheduled', 'cancelled', 'done') then perform public.cm_raise('body_invalid'); end if;
      if btrim(coalesce(p_title, '')) = '' or char_length(p_title) > 80 or char_length(coalesce(p_body, '')) > 500 then perform public.cm_raise('body_invalid'); end if;
      if p_ends_at <= p_starts_at then perform public.cm_raise('duration_invalid'); end if;
      if char_length(coalesce(v_note, '')) > 140 then perform public.cm_raise('body_invalid'); end if;
      if p_channel is not null then
        select * into ch from public.cm_channels where id = p_channel;
        if not found or ch.space_id <> sp.id or ch.kind <> 'event' then perform public.cm_raise('channel_not_found'); end if;
        if public.cm_rank(public.cm_role_in(sp.id, p_actor)) < public.cm_rank('space_admin') then perform public.cm_raise('forbidden', jsonb_build_object('reason', 'role')); end if;
      end if;
      if p_event is not null then
        select * into e from public.cm_events where id = p_event and space_id = sp.id;
        if not found then perform public.cm_raise('not_found'); end if;
        v_status := coalesce(p_status, e.status);
        v_room := coalesce(p_channel, e.channel_id);
        -- The cancel path: the first cancel records who and the note; a later save keeps the canceller and changes the note only when one is sent; any other status clears both.
        update public.cm_events set kind = p_kind, title = p_title, body = p_body, starts_at = p_starts_at, ends_at = p_ends_at, channel_id = coalesce(p_channel, channel_id),
               live_room_code = p_live_room_code, status = v_status,
               cancelled_by = case when v_status <> 'cancelled' then null when e.status <> 'cancelled' then p_actor else cancelled_by end,
               cancel_note = case when v_status <> 'cancelled' then null when e.status <> 'cancelled' then v_note else coalesce(v_note, cancel_note) end
         where id = e.id returning * into e;
      else
        v_status := coalesce(p_status, 'scheduled');
        v_room := p_channel;
        -- A comeback or episode event opens its own event room (board S33: "Room: New event room"): a space admin only, one open room per space
        -- (cm_channel_create raises limit_reached), the room takes the event's title and dates and the spoiler option the editor sent.
        if p_channel is null and p_kind in ('comeback', 'episode') and v_status <> 'cancelled' then
          if public.cm_rank(public.cm_role_in(sp.id, p_actor)) < public.cm_rank('space_admin') then perform public.cm_raise('forbidden', jsonb_build_object('reason', 'role')); end if;
          v_base := coalesce(nullif(left(btrim(regexp_replace(lower(p_title), '[^a-z0-9]+', '-', 'g'), '-'), 24), ''), 'event-room');
          v_slug := v_base;
          while exists (select 1 from public.cm_channels where space_id = sp.id and slug = v_slug) loop v_i := v_i + 1; v_slug := v_base || '-' || v_i; end loop;
          v_made := public.cm_channel_create(p_actor, sp.id, 'event', v_slug, left(p_title, 32), null, 'member', coalesce(p_spoiler_room, false), p_starts_at, p_ends_at);
          v_room := (v_made->'channel'->>'id')::bigint;
        end if;
        insert into public.cm_events (space_id, channel_id, kind, title, body, starts_at, ends_at, live_room_code, status, created_by, cancelled_by, cancel_note)
        values (sp.id, v_room, p_kind, p_title, p_body, p_starts_at, p_ends_at, p_live_room_code, v_status, p_actor,
                case when v_status = 'cancelled' then p_actor else null end, case when v_status = 'cancelled' then v_note else null end) returning * into e;
      end if;
      -- The spoiler option belongs to the event room (board S33): it is set on the room this event opens, by a space admin. An event held in #general has no room to mark.
      if p_spoiler_room is not null and v_room is not null then
        if public.cm_rank(public.cm_role_in(sp.id, p_actor)) < public.cm_rank('space_admin') then perform public.cm_raise('forbidden', jsonb_build_object('reason', 'role')); end if;
        update public.cm_channels set spoiler_room = p_spoiler_room, updated_at = now() where id = v_room and space_id = sp.id and kind = 'event';
      end if;
      return jsonb_build_object('event', public.cm_event_json(e));
    end $$;
  $f$;

  execute $f$
    create or replace function public.cm_event_remind(p_actor uuid, p_event bigint, p_on boolean) returns jsonb language plpgsql security definer set search_path = public as $$
    declare e public.cm_events%rowtype;
    begin
      perform public.cm_pre(p_actor);
      select * into e from public.cm_events where id = p_event;
      if not found or e.status <> 'scheduled' or e.ends_at <= now() then perform public.cm_raise('not_found'); end if;
      if public.cm_role_in(e.space_id, p_actor) is null then perform public.cm_raise('not_member'); end if;
      if p_on then
        insert into public.cm_event_reminders (event_id, user_id) values (e.id, p_actor) on conflict (event_id, user_id) do nothing;
      else
        delete from public.cm_event_reminders where event_id = e.id and user_id = p_actor;
      end if;
      return jsonb_build_object('reminder_count', (select count(*) from public.cm_event_reminders where event_id = e.id), 'reminded', p_on);
    end $$;
  $f$;

  execute $f$
    create or replace function public.cm_list_events(p_space bigint default null, p_site text default null) returns jsonb language plpgsql security definer set search_path = public as $$
    declare v uuid := auth.uid();
    begin
      return jsonb_build_object('events', coalesce((select jsonb_agg(public.cm_event_json(e) || jsonb_build_object(
          'reminder_count', (select count(*) from public.cm_event_reminders r where r.event_id = e.id),
          'reminded', v is not null and exists (select 1 from public.cm_event_reminders r where r.event_id = e.id and r.user_id = v),
          'live', e.status = 'scheduled' and e.starts_at <= now() and e.ends_at > now()) order by e.starts_at, e.id)
        from public.cm_events e join public.cm_spaces s on s.id = e.space_id
       where (   (e.status = 'scheduled' and e.ends_at > now() - interval '24 hours')
              or (e.status = 'done' and e.ends_at <= now() and e.ends_at > now() - interval '24 hours')
              or (e.status = 'cancelled' and e.ends_at > now()))
         and (p_space is null or e.space_id = p_space) and (p_site is null or s.site_id = p_site)), '[]'::jsonb));
    end $$;
  $f$;

  -- ---- GIFs, the chat side (17.5)
  execute $f$
    create or replace function public.cm_gif_gate(p_actor uuid, p_space bigint, p_channel bigint default null) returns jsonb language plpgsql security definer set search_path = public as $$
    declare sp public.cm_spaces%rowtype; v_s bigint; v_kind text;
    begin
      perform public.cm_pre(p_actor);
      select * into sp from public.cm_spaces where id = p_space;
      if not found then perform public.cm_raise('space_not_found'); end if;
      if not exists (select 1 from public.cm_profiles where user_id = p_actor and onboarded_at is not null) then return jsonb_build_object('gate', 'not_onboarded'); end if;
      v_s := public.cm_active_sanction(p_actor, sp.id);
      if v_s is not null then
        select kind into v_kind from public.cm_sanctions where id = v_s;
        return jsonb_build_object('gate', case when v_kind in ('ban', 'age_hold') then 'banned' else 'muted' end);
      end if;
      if public.cm_role_in(sp.id, p_actor) is null then return jsonb_build_object('gate', 'not_member'); end if;
      if p_channel is not null and exists (select 1 from public.cm_channels where id = p_channel and kind = 'mod') then return jsonb_build_object('gate', 'mod_room'); end if;
      if public.cm_tier(sp.id, p_actor) = 'new' then return jsonb_build_object('gate', 'new_member'); end if;
      return jsonb_build_object('gate', 'ok');
    end $$;
  $f$;

  execute $f$
    create or replace function public.cm_gif_media_upsert(p_rows jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
    declare r jsonb; n int := 0; u text; urls text[];
    begin
      if jsonb_typeof(p_rows) is distinct from 'array' or jsonb_array_length(p_rows) > 50 then perform public.cm_raise('body_invalid'); end if;
      for r in select * from jsonb_array_elements(p_rows) loop
        urls := array[r->>'thumb_url', r->>'thumb_loop_url', r->>'still_url', r->>'loop_url'];
        if r->>'webm_url' is not null then urls := urls || (r->>'webm_url'); end if;
        if (r->>'provider') is null or (r->>'provider') not in ('klipy', 'fixture') or (r->>'gif_id') is null or (r->>'gif_id') !~ '^[A-Za-z0-9_-]{1,64}$'
           or (r->>'w') is null or (r->>'h') is null or (r->>'w') !~ '^[0-9]{1,5}$' or (r->>'h') !~ '^[0-9]{1,5}$'
           or (r->>'w')::int not between 16 and 4000 or (r->>'h')::int not between 16 and 4000
           or char_length(coalesce(r->>'title', '')) > 200 or (jsonb_typeof(r->'tags') = 'array' and jsonb_array_length(r->'tags') > 20) then
          perform public.cm_raise('gif_invalid');
        end if;
        foreach u in array urls loop
          -- https only, a host name with a dot, never an IP literal
          if u is null or u !~ '^https://[a-z0-9-]+(\.[a-z0-9-]+)+/' or u ~ '^https://[0-9.]+/' then perform public.cm_raise('gif_invalid'); end if;
          -- F15: the host is one of the provider's own (the adapters of lib/community/gifs keep the same lists)
          if substring(u from '^https://([^/]+)/') <> all (case r ->> 'provider' when 'klipy' then array['static.klipy.com', 'media.klipy.com', 'cdn.klipy.com', 'static.klipy.co', 'media.klipy.co'] else array['media.fixture.test'] end) then perform public.cm_raise('gif_invalid'); end if;
        end loop;
      end loop;
      for r in select * from jsonb_array_elements(p_rows) loop
        insert into public.cm_gif_media (provider, gif_id, title, tags, rating, w, h, thumb_url, thumb_loop_url, still_url, loop_url, webm_url, resolved_at)
        values (r->>'provider', r->>'gif_id', r->>'title',
                coalesce(array(select jsonb_array_elements_text(case when jsonb_typeof(r->'tags') = 'array' then r->'tags' else '[]'::jsonb end)), '{}'),
                r->>'rating', (r->>'w')::int, (r->>'h')::int, r->>'thumb_url', r->>'thumb_loop_url', r->>'still_url', r->>'loop_url', r->>'webm_url',
                coalesce((r->>'resolved_at')::timestamptz, now()))
        on conflict (provider, gif_id) do update set title = excluded.title, tags = excluded.tags, rating = excluded.rating, w = excluded.w, h = excluded.h,
          thumb_url = excluded.thumb_url, thumb_loop_url = excluded.thumb_loop_url, still_url = excluded.still_url, loop_url = excluded.loop_url,
          webm_url = excluded.webm_url, resolved_at = excluded.resolved_at, gone_at = null;
        n := n + 1;
      end loop;
      return jsonb_build_object('upserted', n);
    end $$;
  $f$;

  -- ---- R1 and R2 of lane B: the reads the routes need (service role only)
  execute $f$
    create or replace function public.cm_message_ctx(p_message bigint) returns jsonb language plpgsql stable security definer set search_path = public as $$
    declare m public.cm_messages%rowtype;
    begin
      select * into m from public.cm_messages where id = p_message;
      if not found then perform public.cm_raise('not_found'); end if;
      return jsonb_build_object('channel_id', m.channel_id, 'space_id', m.space_id);
    end $$;
  $f$;

  execute $f$
    create or replace function public.cm_message_out(p_message bigint) returns jsonb language plpgsql stable security definer set search_path = public as $$
    declare m public.cm_messages%rowtype;
    begin
      select * into m from public.cm_messages where id = p_message and status = 'visible';
      if not found then return null; end if;
      return public.cm_msg_out(m, null);
    end $$;
  $f$;

  execute $f$
    create or replace function public.cm_room_state(p_channel bigint) returns jsonb language plpgsql stable security definer set search_path = public as $$
    declare c public.cm_channels%rowtype; eff text;
    begin
      select * into c from public.cm_channels where id = p_channel;
      if not found then perform public.cm_raise('channel_not_found'); end if;
      eff := public.cm_eff_status(c);
      return jsonb_build_object('channel_id', c.id, 'status', eff, 'slow_mode_s', c.slow_mode_s,
        'slow_temp_s', case when public.cm_slow_active(c) then c.slow_temp_s else null end,
        'slow_temp_until', case when public.cm_slow_active(c) then public.cm_iso(c.slow_temp_until) else null end,
        'locked_until', case when eff = 'locked' then public.cm_iso(c.locked_until) else null end);
    end $$;
  $f$;

  -- ---- grants: every function above to the role of its contract entry, internal helpers to nobody
  perform public.cm_grant_fn('cm_send', 'service');
  perform public.cm_grant_fn('cm_edit_message', 'service');
  perform public.cm_grant_fn('cm_delete_message', 'service');
  perform public.cm_grant_fn('cm_react', 'service');
  perform public.cm_grant_fn('cm_pin', 'service');
  perform public.cm_grant_fn('cm_event_upsert', 'service');
  perform public.cm_grant_fn('cm_event_remind', 'service');
  perform public.cm_grant_fn('cm_gif_gate', 'service');
  perform public.cm_grant_fn('cm_gif_media_upsert', 'service');
  perform public.cm_grant_fn('cm_message_ctx', 'service');
  perform public.cm_grant_fn('cm_message_out', 'service');
  perform public.cm_grant_fn('cm_room_state', 'service');
  perform public.cm_grant_fn('cm_mark_read', 'authenticated');
  perform public.cm_grant_fn('cm_history', 'authenticated');
  perform public.cm_grant_fn('cm_around', 'authenticated');
  perform public.cm_grant_fn('cm_member_search', 'authenticated');
  perform public.cm_grant_fn('cm_reactors', 'authenticated');
  perform public.cm_grant_fn('cm_topic_ok', 'authenticated');
  perform public.cm_grant_fn('cm_list_events', 'public');
  for v_fn in select unnest(array['cm_gif_shape_ok', 'cm_norm', 'cm_eff_status', 'cm_slow_active', 'cm_reactions_count_trg', 'cm_chat_raid_slow', 'cm_gif_stamps',
                                  'cm_gif_duplicate', 'cm_gif_check', 'cm_msg_out', 'cm_msg_view', 'cm_join_lines', 'cm_history_build', 'cm_event_json']) loop
    for v_oid in select p.oid from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = v_fn loop
      execute format('revoke all on function %s from public, anon, authenticated, service_role', v_oid::regprocedure);
    end loop;
  end loop;

  -- ---- self-check
  if (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'cm_events' and column_name in ('cancelled_by', 'cancel_note')) <> 2 then
    raise exception 'C02 self-check: cm_events needs cancelled_by and cancel_note';
  end if;
  if (select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname = 'cm_event_upsert') <> 1 then raise exception 'C02 self-check: cm_event_upsert must have one signature'; end if;
  if (select count(*) from pg_class where relname in ('cm_messages', 'cm_message_edits', 'cm_reactions', 'cm_pins', 'cm_reads', 'cm_events', 'cm_event_reminders', 'cm_gif_media') and relrowsecurity and relnamespace = 'public'::regnamespace) <> 8 then
    raise exception 'C02 self-check: the 8 chat tables are not all there with RLS on';
  end if;
  if (select count(*) from pg_constraint where conname in ('cm_messages_gif_shape', 'cm_messages_gif_kind', 'cm_messages_has_content')) <> 3 then raise exception 'C02 self-check: the 3 message constraints'; end if;
  if (select count(*) from pg_policies where schemaname = 'realtime' and policyname = 'cm_receive') <> 1 then raise exception 'C02 self-check: policy cm_receive'; end if;
  if (select count(*) from pg_policies where schemaname = 'realtime' and policyname = 'live_rooms_receive') < 1 then raise exception 'C02 self-check: the Live mode policy live_rooms_receive is gone'; end if;
  if (select count(*) from pg_policies where tablename = 'cm_gif_media') <> 0 then raise exception 'C02 self-check: cm_gif_media must have no policy'; end if;
  if has_function_privilege('anon', 'public.cm_topic_ok(text)', 'execute') or not has_function_privilege('authenticated', 'public.cm_topic_ok(text)', 'execute') then raise exception 'C02 self-check: cm_topic_ok grants'; end if;
  if has_function_privilege('authenticated', 'public.cm_send(uuid,bigint,text,uuid,text,jsonb,jsonb,bigint,text,text,jsonb)', 'execute') then raise exception 'C02 self-check: cm_send must not be executable by authenticated'; end if;
  if has_function_privilege('authenticated', 'public.cm_message_ctx(bigint)', 'execute') or has_function_privilege('authenticated', 'public.cm_message_out(bigint)', 'execute') or has_function_privilege('authenticated', 'public.cm_room_state(bigint)', 'execute')
     or not has_function_privilege('service_role', 'public.cm_room_state(bigint)', 'execute') then raise exception 'C02 self-check: cm_message_ctx, cm_message_out and cm_room_state are service role only'; end if;
end $cm02$;
