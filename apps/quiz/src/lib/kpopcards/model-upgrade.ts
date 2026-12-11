// KpopCards CARDS-UPGRADE-1 (lane A): the pure views of the lot's database answers (131 to 138). The functions answer snake_case JSON (the contract's section 3);
// these turn it into the camelCase shapes of upgrade-contract.ts. No I/O, no clock of its own: the server (server-upgrade.ts) reads, these map.
import { cardRef } from './model';
import { INVITE, MY_GROUP, TOPLOADERS, WAIT_GAME, WELCOME_GIFTS, FULL_ART_GUARANTEE_PACKS } from './upgrade-contract';

import type { CardRef, GroupRef, LobbyState } from './contract';
import type { PlayerData, World } from './model';
import type {
  ConvertLine, ConvertPreview, ConvertResponse, FullArtPick, FullArtState, GroupOption, InviteAcceptResponse, InvitePeek, InviteState, LobbyUpgrade, MyGroupMini, MyGroupState,
  NextPack, StarterGoal, WaitAnswer, WaitMini, WaitRound, WelcomeDay, WelcomeGift, WelcomeMini, WelcomeState, WishlistPage, ZoneResponse,
} from './upgrade-contract';

const iso = (v: unknown): string | null => (typeof v === 'string' || typeof v === 'number' || v instanceof Date ? new Date(v).toISOString() : null);
const num = (v: unknown, d = 0): number => (typeof v === 'number' && Number.isFinite(v) ? v : typeof v === 'string' && v !== '' && Number.isFinite(Number(v)) ? Number(v) : d);

/** The public origin the invite links carry (the same as the mock's). */
export const INVITE_ORIGIN = 'https://bunnyverse.org';

/* ------------------------------------------------------------------ the zone, My group, the starter goal */

export interface ZoneJson { zone: string; changed: boolean; next_change_at: string | null }
export const zoneResponse = (j: ZoneJson): ZoneResponse => ({ zone: j.zone, changed: j.changed === true, nextChangeAt: iso(j.next_change_at) });

export interface GroupOptionJson { id: string; slug: string; name: string; cards: number; members: number }
export const groupOptions = (list: readonly GroupOptionJson[] | null | undefined): GroupOption[] =>
  (list ?? []).map((g) => ({ id: g.id, slug: g.slug, name: g.name, kind: 'group' as const, cards: num(g.cards), members: num(g.members) }));

export interface StarterJson { owned: number; total: number; done: boolean; claimed: boolean; reward_packs: number; missing: number[] | null }
export function starterGoal(w: World, j: StarterJson | null | undefined): StarterGoal {
  const by = new Map(w.cards.map((c) => [c.n, c]));
  const missing = (j?.missing ?? []).map((n) => by.get(n)).filter((c): c is NonNullable<typeof c> => c !== undefined).map(cardRef);
  return { owned: num(j?.owned), total: num(j?.total), done: j?.done === true, claimed: j?.claimed === true, rewardPacks: num(j?.reward_packs, MY_GROUP.starterRewardPacks), missing };
}

export interface MyGroupJson {
  group: { id: string; slug: string; name: string } | null;
  set_at: string | null;
  change_from: string | null;
  pack_ready: boolean;
  next_at: string;
  zone: string;
  starter: StarterJson | null;
}
/** The mini card of My group, null while no group is chosen. */
export function myGroupMini(w: World, j: MyGroupJson): MyGroupMini | null {
  if (!j.group) return null;
  const group: GroupRef = { id: j.group.id, slug: j.group.slug, name: j.group.name, kind: 'group' };
  return { group, packReady: j.pack_ready === true, nextAt: iso(j.next_at) ?? new Date(0).toISOString(), changeFrom: iso(j.change_from), starter: starterGoal(w, j.starter) };
}
export const myGroupState = (w: World, j: MyGroupJson, options: readonly GroupOptionJson[] | null | undefined): MyGroupState => ({ group: myGroupMini(w, j), options: groupOptions(options), zone: j.zone });

/* ------------------------------------------------------------------ the welcome week */

export interface WelcomeJson {
  days: { day: number; packs: number; shards: number; claimed_at: string | null }[];
  claimed: number;
  ready_now: boolean;
  next_at: string | null;
  done: boolean;
}
const giftOf = (d: { day: number; packs: number; shards: number }): WelcomeGift => ({ day: d.day as WelcomeGift['day'], packs: num(d.packs), shards: num(d.shards) });
export function welcomeState(j: WelcomeJson): WelcomeState {
  const days: WelcomeDay[] = j.days.map((d) => ({ gift: giftOf(d), claimedAt: iso(d.claimed_at) }));
  return { days, claimed: num(j.claimed), readyNow: j.ready_now === true, nextAt: iso(j.next_at), done: j.done === true };
}
export function welcomeMini(j: WelcomeJson): WelcomeMini {
  const claimed = num(j.claimed);
  return { claimed, readyNow: j.ready_now === true, next: claimed >= WELCOME_GIFTS.length ? null : (WELCOME_GIFTS[claimed] ?? null), done: j.done === true };
}

/* ------------------------------------------------------------------ "Your next packs" */

/** The lines of "Your next packs", in the order daily, group, timer (or full), bonus. Pure: everything comes from the lobby state and My group. */
export function nextPacks(s: Pick<LobbyState, 'daily' | 'stock' | 'cap' | 'nextAt' | 'bonusLeft'>, group: MyGroupMini | null): NextPack[] {
  const out: NextPack[] = [{ kind: 'daily', at: s.daily.used ? s.daily.endsAt : null, packs: 1 }];
  if (group) out.push({ kind: 'group', at: group.packReady ? null : group.nextAt, packs: 1 });
  if (s.stock >= s.cap) out.push({ kind: 'full', at: null, packs: s.stock });
  else if (s.nextAt) out.push({ kind: 'timer', at: s.nextAt, packs: 1 });
  if (s.bonusLeft > 0) out.push({ kind: 'bonus', at: null, packs: s.bonusLeft });
  return out;
}

/* ------------------------------------------------------------------ the Full Art guarantee */

/** The rule that would pick the guaranteed Full Art now (the twin of cards_fa_pick, 132): a wished Full Art in packs and not owned, else a missing one of My group,
 *  else any missing one, else any. Null while no Full Art card is in packs. */
export function faPickRule(w: World, p: Pick<PlayerData, 'owned' | 'wishlist'>, groupId: string | null): FullArtPick | null {
  const pool = w.cards.filter((c) => c.rarity === 'L');
  if (pool.length === 0) return null;
  const missing = pool.filter((c) => !p.owned.has(c.n));
  if (missing.some((c) => p.wishlist.has(c.n))) return 'wish';
  if (groupId) {
    const g = w.entities.find((e) => e.id === groupId);
    const members = new Set([groupId, ...w.entities.filter((e) => e.kind === 'idol' && e.group === g?.name).map((e) => e.id)]);
    if (missing.some((c) => members.has(c.entity))) return 'group';
  }
  return missing.length > 0 ? 'missing' : 'random';
}

/** The Full Art state of the lobby: `since` from cards_fa_count; `left` null while no Full Art card is in packs. */
export function fullArtState(since: number, w: World, p: Pick<PlayerData, 'owned' | 'wishlist'>, groupId: string | null): FullArtState {
  const pick = faPickRule(w, p, groupId);
  const s = Math.max(0, Math.min(FULL_ART_GUARANTEE_PACKS - 1, Math.floor(since)));
  return { since: s, left: pick === null ? null : FULL_ART_GUARANTEE_PACKS - s, every: FULL_ART_GUARANTEE_PACKS, pick };
}

/* ------------------------------------------------------------------ play while you wait */

export interface WaitStartJson { id: string; card_no: number; options: { id: string; name: string }[]; ends_at: string; left: number; replayed: boolean }
export const waitRound = (j: WaitStartJson): WaitRound => ({
  id: j.id, n: j.card_no, options: j.options.map((o) => ({ id: o.id, name: o.name })), endsAt: iso(j.ends_at) ?? new Date(0).toISOString(), left: num(j.left), replayed: j.replayed === true,
});
export interface WaitAnswerJson { won: boolean; late: boolean; answer: { id: string; name: string }; shards: number; left: number; shards_after: number }
export const waitAnswer = (j: WaitAnswerJson, state: LobbyState): WaitAnswer => ({ won: j.won === true, late: j.late === true, answer: { id: j.answer.id, name: j.answer.name ?? '' }, shards: num(j.shards), left: num(j.left), state });
/** The mini of the lobby: `used` rounds started in the player's local day; a round needs one owned idol card. */
export const waitMini = (used: number, canPlay: boolean): WaitMini => ({ left: Math.max(0, WAIT_GAME.roundsPerLocalDay - Math.max(0, used)), perDay: WAIT_GAME.roundsPerLocalDay, reward: WAIT_GAME.rewardShards, canPlay });

/* ------------------------------------------------------------------ invites */

export interface InviteJson {
  link: { code: string; created_at: string; uses: number; cap: number } | null;
  rewarded: number;
  reward_cap: number;
  reward_packs: number;
  friends: number;
  friend_cap: number;
}
export const inviteState = (j: InviteJson): InviteState => ({
  link: j.link ? { code: j.link.code, url: `${INVITE_ORIGIN}/kpopcards/add/${encodeURIComponent(j.link.code)}`, createdAt: iso(j.link.created_at) ?? new Date(0).toISOString(), uses: num(j.link.uses), cap: num(j.link.cap, INVITE.linkUseCap) } : null,
  rewarded: num(j.rewarded), rewardCap: num(j.reward_cap, INVITE.rewardCap), rewardPacks: num(j.reward_packs, INVITE.rewardPacks), friends: num(j.friends), friendCap: num(j.friend_cap),
});
export interface InviteAcceptJson { friend: string; already: boolean; reward: 'paid' | 'pending' | 'none'; replayed: boolean }
export const inviteAccept = (j: InviteAcceptJson, state: LobbyState): InviteAcceptResponse => ({ friend: j.friend, already: j.already === true, reward: j.reward, state });
export interface InvitePeekJson { code: string; valid: boolean; nickname: string | null; cards: number[] | null }
/** The landing page's data: the inviter's nickname and up to 3 cards, only while the link is valid. */
export function invitePeekOf(w: World, j: InvitePeekJson): InvitePeek {
  const by = new Map(w.cards.map((c) => [c.n, c]));
  const cards = j.valid ? (j.cards ?? []).map((n) => by.get(n)).filter((c): c is NonNullable<typeof c> => c !== undefined).slice(0, 3).map(cardRef) : [];
  return { code: j.code, valid: j.valid === true, nickname: j.valid ? j.nickname : null, cards };
}

/* ------------------------------------------------------------------ the one-time conversion */

export interface ConvertPreviewJson {
  lines: { n: number; edition: ConvertLine['edition']; extras: number; kept: number; shards: number; kept_shards: number }[];
  copies: number;
  shards: number;
  kept_shards: number;
  locked: number;
  done: boolean;
}
export const convertPreview = (j: ConvertPreviewJson): ConvertPreview => ({
  lines: j.lines.map((l) => ({ n: l.n, edition: l.edition, extras: num(l.extras), kept: num(l.kept), shards: num(l.shards), keptShards: num(l.kept_shards) })),
  copies: num(j.copies), shards: num(j.shards), keptShards: num(j.kept_shards), locked: num(j.locked), done: j.done === true,
});
export interface ConvertJson { converted: number; shards: number; kept_shards: number; replayed: boolean }
export const convertResponse = (j: ConvertJson, state: LobbyState): ConvertResponse => ({ converted: num(j.converted), shards: num(j.shards), keptShards: num(j.kept_shards), replayed: j.replayed === true, state });

/* ------------------------------------------------------------------ the collector */

export interface WishlistRowJson { card_no: number; in_packs: boolean; price: number | null }
/** The wishlist page: the cards in the order they were wished, with the craft price in free shards (null when the card is not in packs). */
export function wishlistPage(w: World, rowsIn: readonly WishlistRowJson[], freeShards: number, cap: number): WishlistPage {
  const by = new Map([...w.cards, ...(w.retired ?? [])].map((c) => [c.n, c]));
  const items = rowsIn.map((r) => {
    const c = by.get(r.card_no);
    return c ? { ...cardRef(c), craft: r.in_packs && r.price !== null ? num(r.price) : null, issued: r.in_packs === true } : null;
  }).filter((x): x is NonNullable<typeof x> => x !== null);
  const shardsToCraft = items.reduce((s, x) => s + (x.craft ?? 0), 0);
  return { items, count: items.length, cap: cap as WishlistPage['cap'], shardsToCraft, freeShards: Math.max(0, freeShards) };
}

/** The cards of the toploaders, in the stored order; a card the catalog does not know is left out. */
export function toploaderRefs(w: World, ns: readonly number[] | null | undefined): CardRef[] {
  const by = new Map([...w.cards, ...(w.retired ?? [])].map((c) => [c.n, c]));
  return (ns ?? []).slice(0, TOPLOADERS).map((n) => by.get(n)).filter((c): c is NonNullable<typeof c> => c !== undefined).map(cardRef);
}

/* ------------------------------------------------------------------ the lobby's `up` */

export interface UpInput {
  /** NET_CARDS_RHYTHM is effective: "Your next packs" is filled. */
  rhythm: boolean;
  fullArt: FullArtState;
  zone: string;
  /** null while NET_CARDS_RHYTHM is off. */
  group: MyGroupMini | null;
  welcome: WelcomeJson | null;
  wait: { used: number; canPlay: boolean } | null;
  convert: ConvertPreviewJson | null;
  invite: InviteJson | null;
}
/** `LobbyState.up` from what the database said; each part is null or empty while its flag is off (the caller passes null for what it did not read). */
export function lobbyUpgrade(s: Pick<LobbyState, 'daily' | 'stock' | 'cap' | 'nextAt' | 'bonusLeft'>, i: UpInput): LobbyUpgrade {
  return {
    fullArt: i.fullArt,
    zone: i.zone,
    myGroup: i.group,
    welcome: i.welcome ? welcomeMini(i.welcome) : null,
    next: i.rhythm ? nextPacks(s, i.group) : [],
    wait: i.wait ? waitMini(i.wait.used, i.wait.canPlay) : null,
    convert: i.convert ? { extras: num(i.convert.copies), shards: num(i.convert.shards), keptShards: num(i.convert.kept_shards), done: i.convert.done === true } : null,
    invite: i.invite ? { friends: num(i.invite.friends), rewarded: num(i.invite.rewarded), rewardCap: num(i.invite.reward_cap, INVITE.rewardCap) } : null,
  };
}
