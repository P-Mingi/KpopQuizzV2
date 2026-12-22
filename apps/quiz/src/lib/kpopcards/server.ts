// KpopCards: the server side of the contract. Reads load the catalog and the player's rows and call the pure views of model.ts; every write is
// ONE database function (110-core.sql and friends) called with an idempotency key. The randomness is crypto.randomInt (server-rng.ts), the
// plan of each pack (plain five, golden fifth, Gold fifth) is drawn here and the database chooses among it under the wallet lock.
import { randomInt } from 'node:crypto';

import { loadCatalog } from '../cards/catalog';
import { fetchAllRows } from '@/lib/db/fetch-all';
import { adRewardMode } from '../cards/ad-reward';
import { adsPerDay, bonusPerDay, cardsAdsOn, cardsBridgesOn, timerPerDay } from '../cards/flags';
import { EDITIONS, SHARDS, cardsOfRarity, drawOne } from '../cards/rules';
import { upgradeFlags } from '../cards/upgrade-flags';
import { ERROR_STATUS, KC, THEME_IDS, levelOf, titleOf } from './contract';
import { planKcPack, indexPool } from './draw';
import { helpData } from './help-data';
import { fullArtState, toploaderRefs } from './model-upgrade';
import { lobbyUp, settleInvite, toploadersOf } from './up-lobby';
import {
  QUIZ_BASE, momentQuiz, almostState, badgesOf, cardRef, panoRef, collectionState, dailyGroup, emptyPlayer, groupCards, groupRef, idolPage, lobbyState, missionsState, oddsState, pctOf,
  ownedRetired, playerPage, poolCards, rankRows, recyclePreview, sectionsOf, showcaseOf, themeCards, totalOf,
} from './model';

import type { createServiceRoleClient } from '@/lib/supabase/server';
import type { CatalogPayload } from '../cards/types';
import type { Rng } from '../cards/types';
import type { UiCard, UiEntity } from '../cards/ui-types';
import type {
  ApiError, ApiResult, CardMoment, CardRef, PanoRef, ClaimResponse, CollectionQuery, CraftResponse, ErrorCode, FinishedSetV, FriendRow, FriendsState, LobbyState, LockResponse,
  OpenRequest, OpenResponse, OpenedPack, PackKind, PlayerPage, PrefsRequest, RankingState, RecycleResponse, Edition, ThemeId,
} from './contract';
import type { OwnedRow, PlayerData, PlayerSummary, World } from './model';
import type { FullArtPick } from './upgrade-contract';

type ServiceDb = ReturnType<typeof createServiceRoleClient>;

/** What an ad gives on this server (CARDS_AD_REWARD): in the state so the screens promise what the claim route delivers. */
const adRewardNow = (): 'shards' | 'pack' => adRewardMode({ CARDS_AD_REWARD: process.env.CARDS_AD_REWARD });

export const serverRng: Rng = (max) => randomInt(max);

/* ------------------------------------------------------------------ errors */

const WORDS: Record<string, ErrorCode> = {
  bonus: 'bonus', empty: 'empty', stack_short: 'stack_short', shards: 'shards', daily_used: 'daily_used', pack: 'pack', source: 'source',
  theme: 'bad_request', key: 'idem_missing', idem_conflict: 'idem_conflict', locked: 'locked', lastcopy: 'last_copy', nothing: 'nothing_to_recycle',
  notowned: 'not_owned', owned: 'owned', card: 'card', no_craft: 'no_craft', ad_limit: 'ad_limit', ticket: 'ticket', claimed: 'already_claimed', set: 'set_unknown',
  nickname: 'no_nickname', code: 'bad_request', user: 'bad_request', pref: 'pref', wish_limit: 'wish_limit', scope: 'bad_request', goal: 'set_not_done',
  // CARDS-UPGRADE-1 (131 to 138): the words the new functions raise ('self' is the invite to oneself, the route answers self_friend)
  group_unknown: 'group_unknown', group_locked: 'group_locked', group_none: 'group_none', focus_used: 'focus_used', focus: 'pack', starter_not_done: 'starter_not_done', zone: 'zone',
  welcome_done: 'welcome_done', welcome_today: 'welcome_today', wait_limit: 'wait_limit', wait_none: 'wait_none', wait_unknown: 'wait_unknown', wait_done: 'wait_done',
  invite_invalid: 'invite_invalid', invite_revoked: 'invite_revoked', invite_full: 'invite_full', invite_new_limit: 'invite_new_limit', nothing_to_convert: 'nothing_to_convert',
  no_nickname: 'no_nickname', self: 'self_friend', friend_limit: 'friend_limit', not_owned: 'not_owned',
};

/** The error code of a database refusal ("cards: word"), or null when the message is not one of ours. */
export function errorOf(message: string | undefined): ErrorCode | null {
  const m = /cards: ([a-z_]+)/.exec(message ?? '');
  return m ? (WORDS[m[1]!] ?? null) : null;
}

export const fail = (error: ErrorCode, message?: string): ApiError => (message ? { error, message } : { error });
export const statusOf = (e: ApiError): number => ERROR_STATUS[e.error];

/* ------------------------------------------------------------------ the world */

const GENDER_THEME: Record<string, ThemeId | undefined> = { girl: 'girls', boy: 'boys' };

/**
 * CARDS-C1a: an idol whose group has no card in packs shows its real group (lib/cards/catalog.ts groupLineOf), but its PACK follows the database, so the
 * draw and the pool checks of cards_open always agree: until the file C1a is applied, cards_theme_of (110) calls it a soloist and so does the draw
 * (`lineGroupThemes` false: the Soloists pack, as before this lot); once loadWorld has seen the database answer with the new rule, it takes the type of
 * its group (Girl groups or Boy groups, or no themed pack for a group of no type). A soloist, and an idol whose group is unknown, stay 'solo'.
 */
export interface WorldOpts { lineGroupThemes?: boolean }

/** The theme an idol of a group with no card would take once the database follows (null: none). Pure. */
function lineThemeOf(types: ReadonlyMap<string, string>, groupId: string): ThemeId | null {
  return GENDER_THEME[types.get(groupId) ?? ''] ?? null;
}

/** One idol that sits under a group with no card (its pack depends on the database), and the theme the new rule gives it (null: no themed pack). Pure. */
export function lineThemeProbe(cat: Pick<CatalogPayload, 'cards' | 'entities'>, types: ReadonlyMap<string, string>): { id: string; theme: ThemeId | null } | null {
  const withCard = new Set(cat.cards.map((c) => c.entity));
  const byId = new Map(cat.entities.map((e) => [e.id, e]));
  for (const e of cat.entities) {
    if (e.kind !== 'idol' || e.locked || !e.groupId || withCard.has(e.groupId) || byId.get(e.groupId)?.kind !== 'group') continue;
    return { id: e.id, theme: lineThemeOf(types, e.groupId) };
  }
  return null;
}

/** Whether the database answers the probe with the new rule (file C1a applied). Fail closed: an error, or the old answer 'solo', keeps the rule of 110. */
export function dbFollowsLineThemes(probe: { theme: ThemeId | null }, r: { error: unknown; data: unknown }): boolean {
  return !r.error && (r.data ?? null) === probe.theme;
}

/** The catalog as a World: the theme of each group and idol, the way cards_theme_of (110) decides it. Pure. */
export function worldFrom(cat: Pick<CatalogPayload, 'cards' | 'entities'> & Partial<Pick<CatalogPayload, 'panoramas' | 'retired' | 'variants'>>, types: ReadonlyMap<string, string>, opts: WorldOpts = {}): World {
  const entities: UiEntity[] = cat.entities.map((e) => ({
    id: e.id, kind: e.kind, name: e.name, group: e.group, debutYear: e.debutYear, sortKey: e.sortKey, lockReasons: e.lockReasons, ...(e.endYear !== undefined ? { endYear: e.endYear } : {}),
    ...(e.locked ? { locked: true as const } : {}),
  }));
  const cards = cat.cards as unknown as UiCard[];
  const groupHasCard = new Set<string>();
  for (const e of cat.entities) {
    if (!cat.cards.some((c) => c.entity === e.id)) continue;
    if (e.kind === 'group') groupHasCard.add(e.id);
  }
  const byId = new Map(cat.entities.map((e) => [e.id, e]));
  const themeOf = new Map<string, ThemeId>();
  for (const e of cat.entities) {
    if (e.locked) continue; // Lot 6: an age-locked subject belongs to no pack
    if (e.kind === 'group') {
      const t = GENDER_THEME[types.get(e.id) ?? ''];
      if (t) themeOf.set(e.id, t);
    } else if (e.kind === 'idol') {
      const g = e.groupId ? byId.get(e.groupId) : undefined;
      if (!e.groupId || !g || g.kind !== 'group') themeOf.set(e.id, 'solo');
      else if (groupHasCard.has(e.groupId) || opts.lineGroupThemes) {
        const t = lineThemeOf(types, e.groupId);
        if (t) themeOf.set(e.id, t);
      } else themeOf.set(e.id, 'solo'); // a member of a group with no card, while the database still says solo (110): the Soloists pack, as before this lot
    }
  }
  // Lot 7: the panoramas of the catalog (absent before file 118: then no answer carries a panorama).
  return { cards, entities, themeOf, ...(cat.panoramas ? { panoramas: cat.panoramas } : {}), ...(cat.retired?.length ? { retired: cat.retired as unknown as UiCard[] } : {}),
    ...(cat.variants?.length ? { variants: cat.variants as unknown as UiCard[] } : {}) };
}

let cachedWorld: { at: number; world: World } | null = null;
const WORLD_TTL_MS = 5 * 60 * 1000;

export async function loadWorld(db: ServiceDb, now: number = Date.now()): Promise<World> {
  if (cachedWorld && now - cachedWorld.at < WORLD_TTL_MS) return cachedWorld.world;
  const cat = await loadCatalog(now);
  const { data } = await db.from('cards_group_types').select('entity_id, gender').limit(1000);
  const types = new Map(((data ?? []) as { entity_id: string; gender: string }[]).map((r) => [r.entity_id, r.gender]));
  // CARDS-C1a: the database answers for ONE idol of a group with no card; fail closed (a failed call or the old answer keeps the rule of 110: Soloists).
  const probe = lineThemeProbe(cat, types);
  let follows = false;
  if (probe) {
    const r = await db.rpc('cards_theme_of', { p_entity: probe.id });
    follows = dbFollowsLineThemes(probe, r);
  }
  const world = worldFrom(cat, types, { lineGroupThemes: follows });
  cachedWorld = { at: now, world };
  return world;
}

export function resetWorldCache(): void {
  cachedWorld = null;
}

/* ------------------------------------------------------------------ the player */

interface PlayerJson {
  wallet: { stock: number; anchor: string; paris_day: string; ads_today: number; timer_today: number; shards: number; packs_opened: number; seen_at: string; created_at: string };
  owned: { n: number; copies: number; fav: boolean; locked: boolean; seen: boolean; first: string; last: string; fpn: number | null }[];
  wishlist: number[];
  gold_count: number;
  bonus_earned: number;
  bonus_today: number;
  claimed: string[];
  week: { week_start: string; packs_opened: number; kpopdle_wins: number; new_cards: number; claimed: boolean };
  prefs: { sound: boolean; vibration: boolean; theme: ThemeId };
  recent: { opened_at: string; best: PlayerData['recent'][number]['best'] | null; source: PlayerData['recent'][number]['source']; new_count: number | null }[];
  daily_used: boolean;
  last: { at: string; pack_no: number; cards: number[] } | null;
}

/** The rows of cards_player as a PlayerData (pure). `today` is the Paris day, to read the daily flag. */
export function playerFrom(j: PlayerJson, nickname: string | null, friends: string[], today: string): PlayerData {
  const t = (v: string): number => Date.parse(v);
  const owned = new Map<number, OwnedRow>(j.owned.map((o) => [o.n, { copies: o.copies, fav: o.fav, locked: o.locked, seen: o.seen, firstAt: t(o.first), lastAt: t(o.last) }]));
  const fpn = new Map(j.owned.map((o) => [o.n, o.fpn]));
  const w = j.wallet;
  const last = j.last ? (() => {
    const seenHere = new Set<number>();
    return {
      at: t(j.last!.at), packNo: j.last!.pack_no,
      cards: j.last!.cards.map((n) => {
        const isNew = fpn.get(n) === j.last!.pack_no && !seenHere.has(n);
        seenHere.add(n);
        return { n, isNew };
      }),
    };
  })() : null;
  return {
    nickname, createdAt: t(w.created_at), owned, wishlist: new Set(j.wishlist), shards: w.shards, stock: w.stock, anchor: t(w.anchor), timerToday: w.timer_today,
    parisDay: w.paris_day, adsToday: w.ads_today, opened: w.packs_opened, sinceGold: j.gold_count, bonusEarned: j.bonus_earned ?? 0, bonusUsed: j.bonus_today ?? 0, dailyDay: j.daily_used ? today : null,
    claimedSets: new Set(j.claimed),
    week: { id: j.week.week_start, packs: j.week.packs_opened, dle: j.week.kpopdle_wins, newc: j.week.new_cards, claimed: j.week.claimed },
    prefs: j.prefs, lastSeen: t(w.seen_at),
    recent: j.recent.filter((r) => r.best).map((r) => ({ at: t(r.opened_at), best: r.best!, source: r.source, newCount: r.new_count === null ? null : Number(r.new_count) })),
    last, friends, code: null,
  };
}

/** Bonus packs a Paris day (the Kpopdle wins and the quiz of the day share it): CARDS_BONUS_PER_DAY, and 0 while the bridges are off. */
export const bonusCap = (): number => (cardsBridgesOn() ? bonusPerDay() : 0);

export interface Ctx { db: ServiceDb; userId: string; now: number; rng?: Rng }

async function nicknameOf(db: ServiceDb, userId: string): Promise<string | null> {
  const { data } = await db.from('profiles').select('username').eq('id', userId).maybeSingle();
  return (data as { username?: string } | null)?.username ?? null;
}

export async function loadPlayer(c: Ctx): Promise<PlayerData> {
  const { data, error } = await c.db.rpc('cards_player', { p_user: c.userId, p_now: new Date(c.now).toISOString(), p_timer_cap: timerPerDay() });
  if (error || !data) throw new Error(`cards_player: ${error?.message ?? 'no data'}`);
  const day = (data as PlayerJson).wallet.paris_day;
  const nick = await nicknameOf(c.db, c.userId);
  const p = playerFrom(data as PlayerJson, nick, [], day);
  const kept = await loadShardsKept(c);
  if (kept === null) p.keptUnknown = true; else p.shardsKept = kept;
  p.panos = await loadPanos(c);
  const today = new Date(c.now).toLocaleDateString('en-CA', { timeZone: 'Europe/Paris' });
  if (p.dailyDay) p.dailyDay = today;
  // The ads left today are the ad packs not yet earned (cards_ad_events), the one cap of the ad: a pack ad does not move the wallet's own counter.
  if (cardsAdsOn()) {
    try {
      const { data: ev } = await c.db.from('cards_ad_events').select('transaction_id').eq('user_id', c.userId).eq('paris_day', today).eq('granted', true);
      p.adsToday = Array.isArray(ev) ? ev.length : p.adsToday;
    } catch { /* keep the wallet's counter: the lobby only shows a hint, the ticket route enforces the cap */ }
  }
  return p;
}

/** ADS-READY-1: the kept part of the wallet (cards_wallets.shards_kept, file 127), read with the service role next to cards_player (which does not return it).
 *  A database without file 127 (no such column) answers 0. Any other failed read answers null = unknown: the page then offers no craft (the server decides which
 *  shards pay a craft and would refuse one that kept shards cannot cover), never an error page. */
export async function loadShardsKept(c: Ctx): Promise<number | null> {
  try {
    const { data, error } = await c.db.from('cards_wallets').select('shards_kept').eq('user_id', c.userId).maybeSingle();
    if (error) return noColumn(error) ? 0 : null;
    const v = Number((data as { shards_kept?: number } | null)?.shards_kept ?? 0);
    return Number.isFinite(v) && v > 0 ? Math.floor(v) : 0;
  } catch { return null; }
}
const noColumn = (e: { code?: string; message?: string }): boolean => e.code === '42703' || /shards_kept/i.test(e.message ?? '') && /does not exist|schema cache/i.test(e.message ?? '');

/** Lot 7: the panoramas the player holds (cards_panoramas_owned, read with the service role, paged). Only when the catalog has panoramas; a failed read, or a database
 *  without file 118, answers none (fail soft: never an error page). */
export async function loadPanos(c: Ctx): Promise<NonNullable<PlayerData['panos']>> {
  const out: NonNullable<PlayerData['panos']> = new Map();
  try {
    const w = await loadWorld(c.db, c.now);
    if (!w.panoramas || w.panoramas.length === 0) return out;
    const rows = await fetchAllRows<{ pano_no: number; granted_at: string; source: 'pack' | 'craft'; seen: boolean | null }>(() =>
      c.db.from('cards_panoramas_owned').select('pano_no, granted_at, source, seen').eq('user_id', c.userId).order('pano_no', { ascending: true }));
    for (const r of rows) out.set(r.pano_no, { at: Date.parse(r.granted_at), source: r.source === 'craft' ? 'craft' : 'pack', seen: r.seen === true });
  } catch {
    out.clear();
  }
  return out;
}

export async function lobbyOf(c: Ctx, w: World, p?: PlayerData, quizDone?: boolean): Promise<LobbyState> {
  // The recording comes first: cards_player (read by loadPlayer) counts the rows it writes.
  const done = quizDone ?? (p ? false : await recordBonus(c));
  const pd = p ?? (await loadPlayer(c));
  return withUp(c, w, pd, lobbyState({ w, p: pd, now: c.now, timerCap: timerPerDay(), adsPerDay: adsPerDay(), adsEnabled: cardsAdsOn(), adReward: adRewardNow(), bonusPerDay: bonusCap(), quizDone: done }));
}

/** CARDS-UPGRADE-1: `LobbyState.up` when at least one flag of the lot is effective; otherwise the state is returned as it is (no read, no field). */
export async function withUp(c: Ctx, w: World, p: PlayerData, s: LobbyState): Promise<LobbyState> {
  const up = await lobbyUp(c, w, p, s);
  if (up) s.up = up;
  return s;
}

/**
 * The hub's server records the bonus packs of the player's Paris day itself (115-quiz-of-day-bonus.sql): the Kpopdle wins and the quiz of the day, decided in
 * the database and idempotent, so no browser report and no cross-site call (refused with 403) is needed. Returns whether the quiz of the day's pack is earned
 * today. Without 115 (the code may deploy first) it falls back to cards_bonus_record (the Kpopdle wins only) and reads as "not done"; a network error
 * records nothing and reads the same: the lobby then shows what it showed before, and the next read records.
 */
async function recordBonus(c: Ctx): Promise<boolean> {
  if (bonusCap() <= 0) return false;
  const at = new Date(c.now).toISOString();
  try {
    const { data, error } = await c.db.rpc('cards_bonus_sync', { p_user: c.userId, p_now: at });
    if (!error) return (data as { quiz?: unknown } | null)?.quiz === true;
    // 115 not applied yet (the code may deploy first): record the Kpopdle wins the way 002 does, the quiz of the day is not a source yet.
    await c.db.rpc('cards_bonus_record', { p_user: c.userId, p_now: at });
  } catch {
    // A network error records nothing; the player's next read does.
  }
  return false;
}

/* ------------------------------------------------------------------ reads */

export async function state(c: Ctx): Promise<ApiResult<LobbyState>> {
  const w = await loadWorld(c.db, c.now);
  return lobbyOf(c, w);
}

export async function collection(c: Ctx, q: CollectionQuery) {
  const [w, p] = await Promise.all([loadWorld(c.db, c.now), loadPlayer(c)]);
  const st = collectionState(w, p, q);
  // CARDS-UPGRADE-1 (COLLECTOR): each panorama says whether the player starred it. Fail soft: a database without 138 stars nothing.
  if (upgradeFlags().collector && st.panoramas) {
    try {
      const { data } = await c.db.from('cards_panoramas_owned').select('pano_no').eq('user_id', c.userId).eq('starred', true);
      const starred = new Set(((data ?? []) as { pano_no: number }[]).map((r) => r.pano_no));
      for (const it of st.panoramas.items) it.starred = starred.has(it.p);
    } catch { /* no stars */ }
  }
  return st;
}

export async function almost(c: Ctx, limit: number) {
  const [w, p] = await Promise.all([loadWorld(c.db, c.now), loadPlayer(c)]);
  return almostState(w, p, limit);
}

export async function missions(c: Ctx) {
  const [w, p] = await Promise.all([loadWorld(c.db, c.now), loadPlayer(c)]);
  return missionsState(w, p, c.now);
}

export async function level(c: Ctx) {
  const [w, p] = await Promise.all([loadWorld(c.db, c.now), loadPlayer(c)]);
  const l = lobbyState({ w, p, now: c.now, odds: false }).level;
  const n = l.cards;
  // Owner decision 2026-11-18: his cards out of packs are in his count and in his total.
  const total = w.cards.length + ownedRetired(w, p).length;
  return { level: l, pct: pctOf(n, total), owned: n, total, badges: badgesOf(w, new Set(p.owned.keys()), p.createdAt) };
}

export async function odds(c: Ctx) {
  const w = await loadWorld(c.db, c.now);
  const day = new Date(c.now).toLocaleDateString('en-CA', { timeZone: 'Europe/Paris' });
  return oddsState(w, c.now, dailyGroup(w, day));
}

export const help = () => helpData();

interface MomentJson {
  n: number;
  event: { name: string; date: string | null; precision: 'day' | 'month' | 'year' | null } | null;
  yours: { first_at: string; pack_no: number | null; how: 'pack' | 'craft' | 'demo'; copies: number } | null;
  quiz_slug: string | null;
}

/** "The moment" of the card view: the photo's event, the player's first copy of the card, the quiz link. */
export async function card(c: Ctx, n: number): Promise<ApiResult<CardMoment>> {
  const w = await loadWorld(c.db, c.now);
  const { data, error } = await c.db.rpc('cards_moment', { p_user: c.userId, p_card_no: n });
  if (error || !data) return fail(errorOf(error?.message) ?? 'server');
  const j = data as MomentJson;
  return {
    n: j.n, event: j.event ? { name: j.event.name, date: j.event.date, precision: j.event.date ? j.event.precision ?? 'day' : null } : null,
    yours: j.yours ? { firstAt: new Date(j.yours.first_at).toISOString(), packNo: j.yours.pack_no, how: j.yours.how, copies: j.yours.copies } : null,
    quiz: momentQuiz(w, n, j.quiz_slug),
  };
}

export async function recyclePreviewOf(c: Ctx) {
  const [w, p] = await Promise.all([loadWorld(c.db, c.now), loadPlayer(c)]);
  return recyclePreview(w, p);
}

export async function idol(c: Ctx, slug: string): Promise<ApiResult<ReturnType<typeof idolPage> & object>> {
  const [w, p] = await Promise.all([loadWorld(c.db, c.now), loadPlayer(c)]);
  return idolPage(w, p, slug) ?? fail('idol_unknown');
}

/* ------------------------------------------------------------------ people */

interface ProfileJson { nickname: string; owned: number; /** 124: how many of `owned` are out of packs (absent before the file is applied). */ retired?: number; showcase: number[]; badges: string[]; friend: boolean; me: boolean; wishlist: number[] | null }

/** `owned`: the list is cards the person holds (a showcase), so a card that is out of packs keeps its place (owner decision 2026-11-18); a wishlist is not: nobody can get that card now. */
const refOf = (w: World, n: number, owned: boolean): CardRef | null => {
  const card = w.cards.find((x) => x.n === n) ?? (owned ? w.retired?.find((x) => x.n === n) : undefined);
  return card ? cardRef(card) : null;
};
const refs = (w: World, ns: number[] | null, owned = false): CardRef[] => (ns ?? []).map((n) => refOf(w, n, owned)).filter((x): x is CardRef => x !== null);

const summaryOf = (w: World, j: ProfileJson): PlayerSummary => ({ nickname: j.nickname, owned: j.owned, retired: j.retired ?? 0, showcase: refs(w, j.showcase, true), badges: j.badges, friend: j.friend, me: j.me });

export async function ranking(c: Ctx, scope: 'friends' | 'all'): Promise<ApiResult<RankingState>> {
  const w = await loadWorld(c.db, c.now);
  const { data, error } = await c.db.rpc('cards_ranking', { p_user: c.userId, p_scope: scope, p_limit: 50 });
  if (error) return fail(errorOf(error.message) ?? 'server');
  const list = ((data ?? []) as ProfileJson[]).map((j) => summaryOf(w, j));
  const rows = rankRows(list, w.cards.length);
  return { scope, rows, me: rows.find((r) => r.me) ?? null };
}

export async function player(c: Ctx, nickname: string): Promise<ApiResult<PlayerPage>> {
  const w = await loadWorld(c.db, c.now);
  const { data, error } = await c.db.rpc('cards_profile', { p_viewer: c.userId, p_nickname: nickname });
  if (error) return fail('server');
  if (!data) return fail('player_unknown');
  const j = data as ProfileJson;
  const page = playerPage(summaryOf(w, j), w.cards.length, j.wishlist === null ? null : refs(w, j.wishlist));
  // CARDS-UPGRADE-1 (COLLECTOR): the 3 cards the player chose, shown instead of the showcase by the page; absent while the flag is off.
  if (upgradeFlags().collector) {
    try {
      const { data: pr } = await c.db.from('profiles').select('id').eq('username', j.nickname).maybeSingle();
      const id = (pr as { id?: string } | null)?.id;
      if (id) page.toploaders = toploaderRefs(w, await toploadersOf(c, id));
    } catch { /* no toploaders */ }
  }
  return page;
}

export async function friends(c: Ctx): Promise<ApiResult<FriendsState>> {
  const w = await loadWorld(c.db, c.now);
  const { data, error } = await c.db.rpc('cards_friends', { p_user: c.userId });
  if (error || !data) return fail('server');
  const d = data as { friends: ProfileJson[]; code: { code: string; expires_at: string } | null };
  const rows: FriendRow[] = d.friends.map((j) => {
    const lv = levelOf(j.owned);
    return { nickname: j.nickname, level: lv, title: titleOf(lv), pct: pctOf(j.owned, totalOf(w.cards.length, j.retired)), wishlist: refs(w, j.wishlist) };
  });
  return { friends: rows, code: d.code ? { code: d.code.code, expiresAt: new Date(d.code.expires_at).toISOString() } : null, max: KC.FRIENDS_MAX };
}

const CODE_ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

export function newFriendCode(rng: Rng = serverRng): string {
  let s = '';
  for (let i = 0; i < 8; i++) s += CODE_ALPHABET[rng(CODE_ALPHABET.length)]!;
  return s;
}

export async function friendCode(c: Ctx) {
  const code = newFriendCode(c.rng);
  const { data, error } = await c.db.rpc('cards_friend_code_new', { p_user: c.userId, p_code: code, p_now: new Date(c.now).toISOString() });
  if (error || !data) return fail(errorOf(error?.message) ?? 'server');
  const d = data as { code: string; expires_at: string };
  return { code: `${d.code.slice(0, 4)}-${d.code.slice(4)}`, expiresAt: new Date(d.expires_at).toISOString() };
}

const FRIEND_FAIL: Record<string, ErrorCode> = { code_invalid: 'code_invalid', code_used: 'code_used', code_expired: 'code_expired', self: 'self_friend', already: 'self_friend', friend_limit: 'friend_limit', rate: 'rate_limited' };

export async function friendRedeem(c: Ctx, key: string, code: string) {
  const { data, error } = await c.db.rpc('cards_friend_redeem', { p_user: c.userId, p_key: key, p_code: code, p_now: new Date(c.now).toISOString() });
  if (error || !data) return fail(errorOf(error?.message) ?? 'server');
  const d = data as { ok: boolean; error?: string; nickname?: string };
  if (!d.ok) return fail(FRIEND_FAIL[d.error ?? ''] ?? 'code_invalid');
  const list = await friends(c);
  if ('error' in list) return list;
  const friend = list.friends.find((f) => f.nickname === d.nickname) ?? list.friends[0];
  if (!friend) return fail('server');
  return { friend, friends: list };
}

export async function friendRemove(c: Ctx, nickname: string) {
  const { error } = await c.db.rpc('cards_friend_remove', { p_user: c.userId, p_nickname: nickname });
  if (error) return fail('server');
  return friends(c);
}

/* ------------------------------------------------------------------ writes */

interface OpenJson {
  replayed: boolean;
  packs: { id: string; pack_no: number; source: OpenRequest['source']; theme: PackKind | null; group: string | null; golden: boolean; guarantee: boolean; new_count: number;
    /** 127: true when the pack used kept shards. */
    bound?: boolean;
    /** Lot 7 (118): the pano_no of the panorama a card gave, and the pack's list of them. */
    panoramas?: number[];
    /** 132 (CARDS-UPGRADE-1): the Full Art guarantee, the bias and the conversions of the pack. Absent in an answer stored before 132 (a replay): then the fields are left out. */
    fa_guarantee?: boolean; fa_since?: number; bias?: number | string; shards_gained?: number; kept_gained?: number;
    cards: { n: number; isNew: boolean; completesPair: boolean; golden: boolean; guarantee: boolean; pano?: number | null;
      copy?: number; converted?: boolean; shards?: number; kept?: boolean; wished?: boolean; fa_guarantee?: boolean; fa_pick?: FullArtPick | null }[] }[];
  finished: FinishedSetV[];
  owned_before: number;
  owned_after: number;
  /** 132: the request-level keys. */
  fa_since?: number; fa_left?: number | null; auto?: boolean;
}

const EDITION_ORDER: Edition[] = ['std', 'stage', 'holo', 'era', 'gold', 'full'];

/** The answer of POST /open from cards_open's answer (pure). */
/**
 * `retiredOwned`: how many cards the player owns that are out of packs. cards_open counts the cards in packs only (owned_before, owned_after); a card out of packs
 * counts for the level (owner decision 2026-11-18) and no opening changes how many he has, so it is added to both: a level-up is read the way the lobby reads it.
 */
export function openResponseFrom(w: World, j: OpenJson, state: LobbyState, retiredOwned = 0): OpenResponse {
  const sections = sectionsOf(w);
  // CARDS-UPGRADE-1 lane E: a card of the day of a new type can come out of a pack (132 draws it with the flag on); it is not in w.cards.
  const cardOf = new Map([...w.cards, ...(w.variants ?? [])].map((x) => [x.n, x]));
  // Lot 7: a pano_no of the answer as the contract's reference; one the catalog does not list (a panorama of a locked group) is left out.
  const panoOf = (no: number): PanoRef | null => { const q = w.panoramas?.find((x) => x.p === no); return q ? panoRef(q) : null; };
  const packs: OpenedPack[] = j.packs.map((p) => {
    const theme: PackKind = p.theme ?? 'all';
    const cards = p.cards.map(({ pano, fa_guarantee, fa_pick, ...x }) => {
      const ref = pano !== undefined && pano !== null ? panoOf(pano) : null;
      return { ...x, edition: cardOf.get(x.n)?.edition ?? 'std', theme, ...(ref ? { pano: ref } : {}),
        ...(fa_guarantee !== undefined ? { fullArtGuarantee: fa_guarantee } : {}), ...(fa_guarantee === true && fa_pick ? { fullArtPick: fa_pick } : {}) };
    });
    const best = cards.reduce<Edition>((m, x) => (EDITION_ORDER.indexOf(x.edition) > EDITION_ORDER.indexOf(m) ? x.edition : m), 'std');
    const g = p.group ? sections.find((s) => s.id === p.group) : null;
    return { id: p.id, packNo: p.pack_no, source: p.source, theme, group: g ? groupRef(g) : null, golden: p.golden, guarantee: p.guarantee, cards, newCount: p.new_count, best,
      ...(p.bound === true ? { bound: true } : {}), ...(w.panoramas || p.panoramas ? { panoramas: (p.panoramas ?? []).map(panoOf).filter((x): x is PanoRef => x !== null) } : {}),
      ...(p.fa_guarantee !== undefined ? { fullArtGuarantee: p.fa_guarantee } : {}), ...(p.fa_since !== undefined ? { fullArtSince: p.fa_since } : {}),
      ...(p.bias !== undefined ? { bias: Number(p.bias) } : {}), ...(p.shards_gained !== undefined ? { shardsGained: p.shards_gained } : {}), ...(p.kept_gained !== undefined ? { keptGained: p.kept_gained } : {}) };
  });
  const all = packs.flatMap((p) => p.cards);
  const newCards = all.filter((x) => x.isNew).length;
  const copies = all.length - newCards;
  const copiesShards = all.filter((x) => !x.isNew).reduce((s, x) => s + SHARDS[cardOf.get(x.n)!.rarity], 0);
  const best = packs.reduce<Edition>((m, p) => (EDITION_ORDER.indexOf(p.best) > EDITION_ORDER.indexOf(m) ? p.best : m), 'std');
  const before = levelOf(j.owned_before + retiredOwned);
  const after = levelOf(j.owned_after + retiredOwned);
  return {
    packs, replayed: j.replayed, state,
    summary: {
      newCards, copies, copiesShards, best, goldenPacks: packs.filter((p) => p.golden).length, guaranteePacks: packs.filter((p) => p.guarantee).length, finished: j.finished,
      levelUp: after > before ? { from: before, to: after, title: titleOf(after) } : null,
      ...(w.panoramas || packs.some((p) => p.panoramas) ? { panoramas: packs.flatMap((p) => p.panoramas ?? []) } : {}),
      // CARDS-UPGRADE-1: what the conversions of the whole request gave (only when the request asked for them)
      ...(j.auto === true ? { autoShards: { copies: all.filter((x) => x.converted === true).length, shards: packs.reduce((a, x) => a + (x.shardsGained ?? 0), 0), keptShards: packs.reduce((a, x) => a + (x.keptGained ?? 0), 0) } } : {}),
      headline: newCards > 0 ? `${newCards} new card${newCards === 1 ? '' : 's'} for your collection` : 'No new cards this time',
    },
  };
}

/** The plans of the packs of one request: the pool of the pack kind, drawn with the rng. Needs the daily group for 'daily' and the stored My group for 'focus'. */
export function plansFor(w: World, req: Pick<OpenRequest, 'source' | 'theme'>, dailyGroupId: string | null, n: number, rng: Rng, theme: ThemeId, focusGroupId: string | null = null) {
  // CARDS-UPGRADE-1 lane E (141): the cards of the day of a new type (birthday, debut anniversary, fact) join the pool of a pack of every idol. The database draws
  // one only through cards_variant_drawable (132), with the flag on, on its day; a quiz card is never drawn. Off, w.variants is absent and the pool is today's.
  const drawable = (w.variants ?? []).filter((c) => c.variant === 'birthday' || c.variant === 'debut' || c.variant === 'fact');
  const all = indexPool(drawable.length > 0 ? [...poolCards(w), ...poolCards({ ...w, cards: drawable })] : poolCards(w));
  let pool = all;
  if (req.source === 'daily') {
    if (!dailyGroupId) return null;
    const cs = groupCards(w, dailyGroupId);
    if (cs.length === 0) return null;
    pool = indexPool(cs.map((x) => ({ n: x.n, kind: x.kind, rarity: x.rarity, entity: x.entity })));
  } else if (theme !== 'all') {
    const cs = themeCards(w, theme);
    if (cs.length === 0) return null;
    pool = indexPool(cs.map((x) => ({ n: x.n, kind: x.kind, rarity: x.rarity, entity: x.entity })));
  }
  // CARDS-UPGRADE-1 (the group pack, 132): cards 2 and 4 are a card of My group of the rarity they rolled, when the group has one in packs (cards_open refuses
  // anything else with 'pack'); the other cards, the rarities and the fifth-card candidates are drawn as for any pack of the whole pool.
  let focusPool: ReturnType<typeof indexPool> | null = null;
  if (req.source === 'focus') {
    if (!focusGroupId) return null;
    focusPool = indexPool(groupCards(w, focusGroupId).map((x) => ({ n: x.n, kind: x.kind, rarity: x.rarity, entity: x.entity })));
  }
  const rarityOf = new Map([...all.values()].flat().map((c) => [c.n, c.rarity] as const));
  const out = [];
  for (let i = 0; i < n; i++) {
    const p = planKcPack(pool, all, rng);
    if (focusPool) {
      for (const k of [1, 3]) {
        const r = rarityOf.get(p.c[k]!);
        if (r && cardsOfRarity(focusPool, r).length > 0) p.c[k] = drawOne(focusPool, rng, false, { rarity: r }).n;
      }
    }
    out.push(p);
  }
  return out;
}

export async function open(c: Ctx, req: OpenRequest): Promise<ApiResult<OpenResponse>> {
  const flags = upgradeFlags();
  // CARDS-UPGRADE-1: 'focus' (the group pack of My group) and 2 to 4 packs of the stack are NET_CARDS_RHYTHM's; off, today's rules (the group pack and 2 to 4 are refused as today, 400).
  if (req.source === 'focus' && !flags.rhythm) return fail('bad_request');
  const stackMany = flags.rhythm ? [1, 2, 3, 4, 5] : [1, 5];
  const n = req.packs === undefined ? 1 : req.packs;
  if (!['stock', 'daily', 'shards', 'bonus', 'focus'].includes(req.source) || (req.packs !== undefined && !stackMany.includes(req.packs))) return fail('bad_request');
  if (n > 1 && req.source !== 'stock') return fail('bad_request');
  if (req.theme !== undefined && !THEME_IDS.includes(req.theme)) return fail('bad_request');
  const w = await loadWorld(c.db, c.now);
  const day = new Date(c.now).toLocaleDateString('en-CA', { timeZone: 'Europe/Paris' });
  let theme: ThemeId = req.theme ?? 'all';
  let focusId: string | null = null;
  if (req.source === 'focus') {
    // The group pack is a gift of the stored My group: the server always sends that group, the database refuses any other (pack) and a second pack in the local day (focus_used).
    const g = await c.db.rpc('cards_my_group_get', { p_user: c.userId, p_now: new Date(c.now).toISOString() });
    focusId = (g.data as { group?: { id?: string } | null } | null)?.group?.id ?? null;
    if (g.error || !focusId) return fail(g.error ? (errorOf(g.error.message) ?? 'server') : 'group_none');
  }
  if (req.theme === undefined && (req.source === 'stock' || req.source === 'shards' || req.source === 'bonus')) {
    const { data } = await c.db.rpc('cards_prefs_get', { p_user: c.userId });
    const t = (data as { theme?: ThemeId } | null)?.theme;
    if (t && THEME_IDS.includes(t)) theme = t;
  }
  let dailyId: string | null = null;
  if (req.source === 'daily') {
    const { data } = await c.db.rpc('cards_daily_group', { p_day: day });
    dailyId = typeof data === 'string' ? data : null;
  }
  if (req.source === 'bonus' && n !== 1) return fail('bad_request');
  // The wins and the quiz of the day are read again by the database before any opening (a win whose line never posted, a quiz finished on kpopquiz.org,
  // still count, once each); a bonus pack needs it, and the lobby answer after the opening tells whether the quiz's pack is earned.
  const quizDone = await recordBonus(c);
  const rng = c.rng ?? serverRng;
  const plans = plansFor(w, req, dailyId, n, rng, theme, focusId);
  if (!plans) return fail('pack');
  const lim = { ads: adsPerDay(), timer: timerPerDay() };
  const { data, error } = await c.db.rpc('cards_open', {
    p_user: c.userId, p_key: req.key, p_source: req.source, p_theme: req.source === 'stock' || req.source === 'shards' || req.source === 'bonus' ? theme : null,
    p_focus: focusId, p_draws: plans, p_now: new Date(c.now).toISOString(), p_ads_limit: lim.ads, p_bonus_cap: bonusCap(), p_timer_cap: lim.timer,
    // CARDS-UPGRADE-1: only what a flag asks for (invariant 11: with every flag off the call carries 127's named arguments and nothing else).
    ...(flags.autoShards ? { p_auto: true } : {}), ...(flags.newTypes ? { p_new_types: true } : {}),
  });
  if (error || !data) return fail(errorOf(error?.message) ?? 'server');
  // The invite reward of a new player is paid by his first opening: before the player is read, so the answer's stack has it.
  await settleInvite(c, flags);
  const p = await loadPlayer(c);
  const st = await withUp(c, w, p, lobbyState({ w, p, now: c.now, timerCap: lim.timer, adsPerDay: lim.ads, adsEnabled: cardsAdsOn(), adReward: adRewardNow(), bonusPerDay: bonusCap(), quizDone }));
  const j = data as OpenJson;
  const res = openResponseFrom(w, j, st, ownedRetired(w, p).length);
  if (j.fa_since !== undefined) {
    const fa = fullArtState(Number(j.fa_since), w, p, st.up?.myGroup?.group.id ?? null);
    res.fullArt = j.fa_left === null || j.fa_left === undefined ? { ...fa, left: null, pick: null } : { ...fa, left: Number(j.fa_left) };
  }
  if (flags.rhythm) res.bonus = { left: st.bonusLeft, perDay: st.bridges.kpopdle.perDay };
  return res;
}

export async function claim(c: Ctx, key: string, target: string): Promise<ApiResult<ClaimResponse>> {
  const { data, error } = await c.db.rpc('cards_claim', { p_user: c.userId, p_key: key, p_target: target, p_now: new Date(c.now).toISOString(), p_timer_cap: timerPerDay() });
  if (error || !data) {
    const e = errorOf(error?.message);
    return fail(e === 'set_not_done' && target === 'week' ? 'week_not_done' : (e ?? 'server'));
  }
  const d = data as { replayed: boolean; target: string; packs: number; shards: number };
  const quizDone = await recordBonus(c);
  const [w, p] = await Promise.all([loadWorld(c.db, c.now), loadPlayer(c)]);
  return { target: d.target, packs: d.packs, shards: d.shards, replayed: d.replayed, missions: missionsState(w, p, c.now), state: await withUp(c, w, p, lobbyState({ w, p, now: c.now, timerCap: timerPerDay(), adsPerDay: adsPerDay(), adsEnabled: cardsAdsOn(), adReward: adRewardNow(), bonusPerDay: bonusCap(), quizDone })) };
}

export async function craft(c: Ctx, key: string, n: number): Promise<ApiResult<CraftResponse>> {
  const { data, error } = await c.db.rpc('cards_craft', { p_user: c.userId, p_key: key, p_card_no: n, p_now: new Date(c.now).toISOString(), p_timer_cap: timerPerDay() });
  if (error || !data) return fail(errorOf(error?.message) ?? 'server');
  const d = data as { replayed: boolean; card_no: number; cost: number; finished: FinishedSetV[]; pano?: number | null };
  const w = await loadWorld(c.db, c.now);
  // Lot 7: the panorama the craft gave (pano_no or null; absent before file 118).
  const q = d.pano === undefined || d.pano === null ? null : w.panoramas?.find((x) => x.p === d.pano);
  return { n: d.card_no, cost: d.cost, finished: d.finished ?? [], replayed: d.replayed, state: await lobbyOf(c, w), ...(d.pano !== undefined || w.panoramas ? { pano: q ? panoRef(q) : null } : {}) };
}

export async function recycle(c: Ctx, key: string, confirm: boolean, n?: number): Promise<ApiResult<RecycleResponse>> {
  if (confirm !== true) return fail('confirm_required');
  const { data, error } = await c.db.rpc('cards_recycle', { p_user: c.userId, p_key: key, p_n: n ?? null, p_now: new Date(c.now).toISOString(), p_timer_cap: timerPerDay() });
  if (error || !data) return fail(errorOf(error?.message) ?? 'server');
  const d = data as { replayed: boolean; recycled: number; shards: number; skipped: { locked: number; goldAndFullArt: number } };
  return { recycled: d.recycled, shards: d.shards, skipped: d.skipped, replayed: d.replayed, state: await lobbyOf(c, await loadWorld(c.db, c.now)) };
}

export async function lock(c: Ctx, n: number, on: boolean): Promise<ApiResult<LockResponse>> {
  const { data, error } = await c.db.rpc('cards_lock', { p_user: c.userId, p_card_no: n, p_on: on, p_now: new Date(c.now).toISOString() });
  if (error || !data) return fail(errorOf(error?.message) ?? 'server');
  const d = data as { n: number; locked: boolean; locks: number };
  return { n: d.n, locked: d.locked, locks: d.locks };
}

export async function prefs(c: Ctx, req: PrefsRequest) {
  const patch: Record<string, unknown> = {};
  if (req.sound !== undefined) patch.sound = req.sound;
  if (req.vibration !== undefined) patch.vibration = req.vibration;
  if (req.theme !== undefined) patch.theme = req.theme;
  if (req.showInRanking !== undefined && typeof req.showInRanking !== 'boolean') return fail('bad_request');
  // An empty request is a read (the Ranking page asks for the ranking choice): cards_prefs_get writes nothing.
  const readOnly = Object.keys(patch).length === 0 && req.showInRanking === undefined;
  const { data, error } = readOnly
    ? await c.db.rpc('cards_prefs_get', { p_user: c.userId })
    : await c.db.rpc('cards_prefs_set', { p_user: c.userId, p_patch: patch, p_now: new Date(c.now).toISOString() });
  if (error || !data) return fail(errorOf(error?.message) ?? 'server');
  // "Show me in the Everyone ranking" (130-ranking-optout.sql): its own two functions, so the 107 prefs functions are left as they are. Without 130 applied the
  // read fails and the answer says "on" (the default); a write then answers an error rather than pretend it was saved.
  const now = new Date(c.now).toISOString();
  if (req.showInRanking !== undefined) {
    const w = await c.db.rpc('cards_ranking_pref_set', { p_user: c.userId, p_show: req.showInRanking, p_now: now });
    if (w.error) return fail('server');
  }
  const r = await c.db.rpc('cards_ranking_pref_get', { p_user: c.userId });
  const showInRanking = r.error || typeof r.data !== 'boolean' ? true : r.data;
  return { prefs: { ...(data as LobbyState['prefs']), showInRanking } };
}

export async function seen(c: Ctx, ns: number[]) {
  const { data, error } = await c.db.rpc('cards_seen', { p_user: c.userId, p_cards: ns.slice(0, 500) });
  if (error) return fail('server');
  return { newCards: Number(data) };
}

export async function stillThere(c: Ctx) {
  const { error } = await c.db.rpc('cards_still_there', { p_user: c.userId, p_now: new Date(c.now).toISOString(), p_timer_cap: timerPerDay() });
  if (error) return fail('server');
  return { ok: true as const, state: await lobbyOf(c, await loadWorld(c.db, c.now)) };
}

export { QUIZ_BASE, emptyPlayer, showcaseOf, EDITIONS };
