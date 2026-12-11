-- 137-invites.sql (KpopCards CARDS-UPGRADE-1, 2026-12-09; the reusable invite link and its reward)
--
-- What:   in ONE DO block:
--           cards_invites                  NEW table: the links (code of 8 Crockford base 32 characters, owner, created, revoked, uses 0 to 50); one ACTIVE link per player
--           cards_invite_uses              NEW table: one row per invited player, ever (invited is the key): the link used, the reward (paid, pending or none), paid_at
--           cards_invite_get(user)         NEW, the active link, the rewards paid, the friends
--           cards_invite_set(user, action, code, now)   NEW, 'new' revokes the active link and stores the code the server made (3 new links a Paris day), 'revoke' revokes it
--           cards_invite_peek(code)        NEW, public: is the link valid, the nickname of its owner and up to 3 of the owner's best cards; never an error
--           cards_invite_accept(user, key, code, now)   NEW, makes the friendship of 112 (both ways, 100 friends at most each) and counts a use (50 at most);
--                                          reward: 1 pack in both stacks when the invited player's account (auth.users.created_at, not the wallet: accepting creates one) is at most 48 hours old and the owner has fewer than 10 rewards
--                                          (paid and pending count), paid at once when the invited player has opened a pack, else pending
--           cards_invite_settle(user, now) NEW, pays a pending reward of this invited player once, after a pack was opened (the server calls it after each open)
--         A player is invited once: accepting a second link makes the friendship only (reward none). The 24 hour friend codes of 112 are not touched.
-- Why:    CARDS-UPGRADE-1, contract section 3.3 (decisions D-16 to D-19).
-- Rows:   0 rows changed when it runs.
-- Needs:  131 applied (cards_credit), 112 (cards_friends, cards_profile_of) and the profiles table (nicknames).
-- Errors: exceptions starting "137-invites:". The functions raise 'cards: user', key, no_nickname, invite_invalid, invite_revoked, invite_full, self, friend_limit,
--         invite_new_limit, pack, idem_conflict. A second run changes nothing.
-- Verify: select count(*) from information_schema.tables where table_schema = 'public' and table_name in ('cards_invites', 'cards_invite_uses');   expect 2
-- Verify: select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname in ('cards_invite_get', 'cards_invite_set', 'cards_invite_peek', 'cards_invite_accept', 'cards_invite_settle');   expect 5
-- Verify: select md5(string_agg(md5(regexp_replace(prosrc, '[ \t\n\r\f\v]+', ' ', 'g')), ',' order by proname)) from pg_proc where pronamespace = 'public'::regnamespace and proname in ('cards_invite_get', 'cards_invite_set', 'cards_invite_peek', 'cards_invite_accept', 'cards_invite_settle');   expect 48e772d3735c33d1b91410957a8f3913
-- Verify: select bool_or(has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute')) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('cards_invite_get', 'cards_invite_set', 'cards_invite_peek', 'cards_invite_accept', 'cards_invite_settle');   expect f
-- Verify: select bool_and(has_function_privilege('service_role', p.oid, 'execute')) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('cards_invite_get', 'cards_invite_set', 'cards_invite_peek', 'cards_invite_accept', 'cards_invite_settle');   expect t
-- Verify: select count(*) from pg_tables where schemaname = 'public' and tablename in ('cards_invites', 'cards_invite_uses') and rowsecurity;   expect 2
-- Verify: select count(*) from public.cards_invites where uses > 50;   expect 0
-- Verify: select count(*) from (select inviter from public.cards_invite_uses where reward in ('paid', 'pending') group by inviter having count(*) > 10) x;   expect 0
-- Undo:   137-invites.rollback.sql (drops the five functions and the two tables; refused once a link was made)
-- o1-transaction: single, ONE DO block (atomic on its own, in psql and in the Supabase SQL Editor). Idempotent: a second run changes nothing.

do $c137$
declare
  v_tabs integer;
  v_funcs integer;
begin
  perform set_config('lock_timeout', '5s', true);

  if to_regprocedure('public.cards_credit(uuid, integer, integer, timestamptz, integer)') is null then
    raise exception '137-invites: run 131-zone-and-group.sql first (cards_credit is missing)';
  end if;
  if to_regclass('public.cards_friends') is null or to_regprocedure('public.cards_profile_of(uuid, uuid)') is null or to_regclass('public.profiles') is null then
    raise exception '137-invites: run 112-social.sql first (friends and profiles are missing)';
  end if;
  select count(*) into v_tabs from information_schema.tables where table_schema = 'public' and table_name in ('cards_invites', 'cards_invite_uses');
  select count(*) into v_funcs from pg_proc where pronamespace = 'public'::regnamespace
     and proname in ('cards_invite_get', 'cards_invite_set', 'cards_invite_peek', 'cards_invite_accept', 'cards_invite_settle');
  if v_tabs = 2 and v_funcs = 5 then
    raise notice '137-invites: already applied, nothing changed';
    return;
  end if;
  if v_tabs > 0 or v_funcs > 0 then
    raise exception '137-invites: the state is mixed (% of 2 tables, % of 5 functions), nothing changed', v_tabs, v_funcs;
  end if;

  create table public.cards_invites (
    code text constraint cards_invites_pkey primary key constraint cards_invites_code_check check (code ~ '^[0-9A-HJKMNP-TV-Z]{8}$'),
    user_id uuid not null constraint cards_invites_user_id_fkey references auth.users(id) on delete cascade,
    created_at timestamptz not null,
    revoked_at timestamptz,
    uses integer not null default 0 constraint cards_invites_uses_check check (uses between 0 and 50)
  );
  create unique index cards_invites_active_idx on public.cards_invites (user_id) where revoked_at is null;
  alter table public.cards_invites enable row level security;
  revoke all on table public.cards_invites from public, anon, authenticated;
  grant all on table public.cards_invites to service_role;

  create table public.cards_invite_uses (
    invited uuid constraint cards_invite_uses_pkey primary key constraint cards_invite_uses_invited_fkey references auth.users(id) on delete cascade,
    inviter uuid not null constraint cards_invite_uses_inviter_fkey references auth.users(id) on delete cascade,
    code text not null constraint cards_invite_uses_code_fkey references public.cards_invites(code),
    accepted_at timestamptz not null,
    reward text not null constraint cards_invite_uses_reward_check check (reward in ('paid', 'pending', 'none')),
    paid_at timestamptz
  );
  create index cards_invite_uses_inviter_idx on public.cards_invite_uses (inviter);
  alter table public.cards_invite_uses enable row level security;
  revoke all on table public.cards_invite_uses from public, anon, authenticated;
  grant all on table public.cards_invite_uses to service_role;

  create or replace function public.cards_invite_get(p_user uuid)
    returns jsonb
    language plpgsql stable security definer set search_path = public
    as $f$
  declare
    l public.cards_invites%rowtype;
  begin
    if p_user is null then raise exception 'cards: user'; end if;
    select * into l from public.cards_invites i where i.user_id = p_user and i.revoked_at is null;
    return jsonb_build_object(
      'link', case when l.code is null then null else jsonb_build_object('code', l.code, 'created_at', l.created_at, 'uses', l.uses, 'cap', 50) end,
      'rewarded', (select count(*) from public.cards_invite_uses u where u.inviter = p_user and u.reward = 'paid')::integer,
      'reward_cap', 10, 'reward_packs', 1,
      'friends', (select count(*) from public.cards_friends f where f.user_id = p_user)::integer, 'friend_cap', 100);
  end
  $f$;

  create or replace function public.cards_invite_set(p_user uuid, p_action text, p_code text, p_now timestamptz default now())
    returns jsonb
    language plpgsql security definer set search_path = public
    as $f$
  declare
    v_today date := (p_now at time zone 'Europe/Paris')::date;
    v_made integer;
  begin
    if p_user is null then raise exception 'cards: user'; end if;
    if p_action is null or p_action not in ('new', 'revoke') then raise exception 'cards: pack'; end if;
    if not exists (select 1 from public.profiles where id = p_user) then raise exception 'cards: no_nickname'; end if;
    insert into public.cards_wallets (user_id, stock, anchor, paris_day, ads_today, bonus_today, shards, version, updated_at)
    values (p_user, 5, p_now, v_today, 0, 0, 0, 0, p_now)
    on conflict (user_id) do nothing;
    perform 1 from public.cards_wallets where user_id = p_user for update;
    if p_action = 'revoke' then
      update public.cards_invites set revoked_at = p_now where user_id = p_user and revoked_at is null;
      return public.cards_invite_get(p_user);
    end if;
    if p_code is null or p_code !~ '^[0-9A-HJKMNP-TV-Z]{8}$' then raise exception 'cards: pack'; end if;
    select count(*) into v_made from public.cards_invites i
     where i.user_id = p_user and (i.created_at at time zone 'Europe/Paris')::date = v_today;
    if v_made >= 3 then raise exception 'cards: invite_new_limit'; end if;
    if exists (select 1 from public.cards_invites i where i.code = p_code) then raise exception 'cards: pack'; end if;
    update public.cards_invites set revoked_at = p_now where user_id = p_user and revoked_at is null;
    insert into public.cards_invites (code, user_id, created_at, uses) values (p_code, p_user, p_now, 0);
    return public.cards_invite_get(p_user);
  end
  $f$;

  create or replace function public.cards_invite_peek(p_code text)
    returns jsonb
    language plpgsql stable security definer set search_path = public
    as $f$
  declare
    v_norm text := upper(regexp_replace(coalesce(p_code, ''), '[^0-9A-Za-z]', '', 'g'));
    l public.cards_invites%rowtype;
    v_nick text;
    v_cards jsonb;
  begin
    select * into l from public.cards_invites i where i.code = v_norm;
    if not found or l.revoked_at is not null or l.uses >= 50 then
      return jsonb_build_object('code', v_norm, 'valid', false, 'nickname', null, 'cards', '[]'::jsonb);
    end if;
    select username into v_nick from public.profiles where id = l.user_id;
    if v_nick is null then
      return jsonb_build_object('code', v_norm, 'valid', false, 'nickname', null, 'cards', '[]'::jsonb);
    end if;
    select coalesce(jsonb_agg(s.card_no), '[]'::jsonb) into v_cards from (
      select o.card_no from public.cards_owned o join public.cards_catalog c on c.card_no = o.card_no
       where o.user_id = l.user_id and c.in_packs
       order by o.favorite desc, array_position(array['C', 'U', 'R', 'SR', 'UR', 'L'], c.rarity) desc, o.card_no limit 3) s;
    return jsonb_build_object('code', v_norm, 'valid', true, 'nickname', v_nick, 'cards', v_cards);
  end
  $f$;

  create or replace function public.cards_invite_accept(p_user uuid, p_key text, p_code text, p_now timestamptz default now())
    returns jsonb
    language plpgsql security definer set search_path = public
    as $f$
  declare
    v_today date := (p_now at time zone 'Europe/Paris')::date;
    v_norm text := upper(regexp_replace(coalesce(p_code, ''), '[^0-9A-Za-z]', '', 'g'));
    v_hit public.cards_idem%rowtype;
    l public.cards_invites%rowtype;
    v_inviter uuid;
    v_nick text;
    v_created timestamptz;
    v_opened integer;
    v_rewards integer;
    v_reward text := 'none';
    v_out jsonb;
  begin
    if p_user is null then raise exception 'cards: user'; end if;
    if p_key is null or length(p_key) not between 8 and 64 then raise exception 'cards: key'; end if;
    if not exists (select 1 from public.profiles where id = p_user) then raise exception 'cards: no_nickname'; end if;
    select i.user_id into v_inviter from public.cards_invites i where i.code = v_norm;
    if v_inviter is null then
      select * into v_hit from public.cards_idem where user_id = p_user and idem_key = p_key;
      if found and v_hit.op = 'invite_accept' then return v_hit.response || jsonb_build_object('replayed', true); end if;
      raise exception 'cards: invite_invalid';
    end if;
    -- both wallets are locked in the order of their ids (two players inviting each other cannot wait for each other)
    insert into public.cards_wallets (user_id, stock, anchor, paris_day, ads_today, bonus_today, shards, version, updated_at, created_at)
    values (p_user, 5, p_now, v_today, 0, 0, 0, 0, p_now, p_now) on conflict (user_id) do nothing;
    insert into public.cards_wallets (user_id, stock, anchor, paris_day, ads_today, bonus_today, shards, version, updated_at, created_at)
    values (v_inviter, 5, p_now, v_today, 0, 0, 0, 0, p_now, p_now) on conflict (user_id) do nothing;
    perform 1 from public.cards_wallets where user_id in (p_user, v_inviter) order by user_id for update;
    select * into v_hit from public.cards_idem where user_id = p_user and idem_key = p_key;
    if found then
      if v_hit.op <> 'invite_accept' then raise exception 'cards: idem_conflict'; end if;
      return v_hit.response || jsonb_build_object('replayed', true);
    end if;
    select * into l from public.cards_invites i where i.code = v_norm for update;
    if l.revoked_at is not null then raise exception 'cards: invite_revoked'; end if;
    if l.user_id = p_user then raise exception 'cards: self'; end if;
    select username into v_nick from public.profiles where id = l.user_id;
    if v_nick is null then raise exception 'cards: invite_invalid'; end if;
    if exists (select 1 from public.cards_friends f where f.user_id = p_user and f.friend_id = l.user_id) then
      v_out := jsonb_build_object('friend', v_nick, 'already', true, 'reward', 'none', 'replayed', false);
      insert into public.cards_idem (user_id, idem_key, op, response, created_at) values (p_user, p_key, 'invite_accept', v_out, p_now);
      return v_out;
    end if;
    if l.uses >= 50 then raise exception 'cards: invite_full'; end if;
    if (select count(*) from public.cards_friends f where f.user_id = p_user) >= 100 or (select count(*) from public.cards_friends f where f.user_id = l.user_id) >= 100 then
      raise exception 'cards: friend_limit';
    end if;
    insert into public.cards_friends (user_id, friend_id, created_at) values (p_user, l.user_id, p_now), (l.user_id, p_user, p_now) on conflict do nothing;
    update public.cards_invites set uses = uses + 1 where code = v_norm;
    if not exists (select 1 from public.cards_invite_uses u where u.invited = p_user) then
      select u.created_at into v_created from auth.users u where u.id = p_user;
      select w.packs_opened into v_opened from public.cards_wallets w where w.user_id = p_user;
      select count(*) into v_rewards from public.cards_invite_uses u where u.inviter = l.user_id and u.reward in ('paid', 'pending');
      if coalesce(v_created >= p_now - interval '48 hours', false) and v_rewards < 10 then
        v_reward := case when v_opened >= 1 then 'paid' else 'pending' end;
      end if;
      insert into public.cards_invite_uses (invited, inviter, code, accepted_at, reward, paid_at)
      values (p_user, l.user_id, v_norm, p_now, v_reward, case when v_reward = 'paid' then p_now else null end);
      if v_reward = 'paid' then
        perform public.cards_credit(p_user, 1, 0, p_now);
        perform public.cards_credit(l.user_id, 1, 0, p_now);
      end if;
    end if;
    v_out := jsonb_build_object('friend', v_nick, 'already', false, 'reward', v_reward, 'replayed', false);
    insert into public.cards_idem (user_id, idem_key, op, response, created_at) values (p_user, p_key, 'invite_accept', v_out, p_now);
    insert into public.cards_audit (user_id, kind, idem_key, detail, created_at) values (p_user, 'friend', p_key, jsonb_build_object('invite', v_norm, 'reward', v_reward), p_now);
    return v_out;
  end
  $f$;

  create or replace function public.cards_invite_settle(p_user uuid, p_now timestamptz default now())
    returns jsonb
    language plpgsql security definer set search_path = public
    as $f$
  declare
    v_today date := (p_now at time zone 'Europe/Paris')::date;
    u public.cards_invite_uses%rowtype;
    v_opened integer;
  begin
    if p_user is null then raise exception 'cards: user'; end if;
    select * into u from public.cards_invite_uses x where x.invited = p_user and x.reward = 'pending';
    if not found then return jsonb_build_object('paid', false); end if;
    insert into public.cards_wallets (user_id, stock, anchor, paris_day, ads_today, bonus_today, shards, version, updated_at, created_at)
    values (p_user, 5, p_now, v_today, 0, 0, 0, 0, p_now, p_now) on conflict (user_id) do nothing;
    insert into public.cards_wallets (user_id, stock, anchor, paris_day, ads_today, bonus_today, shards, version, updated_at, created_at)
    values (u.inviter, 5, p_now, v_today, 0, 0, 0, 0, p_now, p_now) on conflict (user_id) do nothing;
    perform 1 from public.cards_wallets where user_id in (p_user, u.inviter) order by user_id for update;
    select w.packs_opened into v_opened from public.cards_wallets w where w.user_id = p_user;
    if coalesce(v_opened, 0) < 1 then return jsonb_build_object('paid', false); end if;
    update public.cards_invite_uses set reward = 'paid', paid_at = p_now where invited = p_user and reward = 'pending';
    if not found then return jsonb_build_object('paid', false); end if;
    perform public.cards_credit(p_user, 1, 0, p_now);
    perform public.cards_credit(u.inviter, 1, 0, p_now);
    return jsonb_build_object('paid', true);
  end
  $f$;

  revoke all on function public.cards_invite_get(uuid) from public, anon, authenticated;
  revoke all on function public.cards_invite_set(uuid, text, text, timestamptz) from public, anon, authenticated;
  revoke all on function public.cards_invite_peek(text) from public, anon, authenticated;
  revoke all on function public.cards_invite_accept(uuid, text, text, timestamptz) from public, anon, authenticated;
  revoke all on function public.cards_invite_settle(uuid, timestamptz) from public, anon, authenticated;
  grant execute on function public.cards_invite_get(uuid) to service_role;
  grant execute on function public.cards_invite_set(uuid, text, text, timestamptz) to service_role;
  grant execute on function public.cards_invite_peek(text) to service_role;
  grant execute on function public.cards_invite_accept(uuid, text, text, timestamptz) to service_role;
  grant execute on function public.cards_invite_settle(uuid, timestamptz) to service_role;

  if exists (select 1 from pg_tables where schemaname = 'public' and tablename in ('cards_invites', 'cards_invite_uses') and not rowsecurity) then
    raise exception '137-invites: a new table has row level security off';
  end if;
  raise notice '137-invites: the invite link is in place';
  notify pgrst, 'reload schema';
end $c137$;
