// KpopCards CARDS-UPGRADE-1: the frozen contract of the lot, hour 0 (docs/design/cards/upgrade-1/CONTRACT.md is the text, this file the types).
// Types and constants only: no logic, no import with a side effect. Every lane imports the new shapes from here, and nobody edits this file after
// hour 0 except the orchestrator (an amendment is a new commit named in the contract's section 12).
//
// Rules of the file:
//  - A field added to an answer that already exists in contract.ts is declared in the `declare module './contract'` block at the end, always
//    OPTIONAL: an answer stored before the lot's SQL (an idempotent replay), every older test and every older fixture still type-check.
//  - New answers and requests are new interfaces here. New routes are listed in UPGRADE_ROUTES (method, path, flag, rate bucket, lane).
//  - SQL answers are snake_case (the contract's section 3); these are the camelCase shapes the routes return, mapped by lane A's server.
import type { ApiResult, CardRef, GroupRef, LobbyState, ThemeId } from './contract';
import type { Edition, Rarity } from '../cards/types';

/* ------------------------------------------------------------------ flags (section 6 of the contract) */

/** The six server flags of the lot, off by default (docs/o1/contracts/flags-env.md, lib/site/registry.ts O1_FLAGS). Read in ONE place:
 *  lib/cards/upgrade-flags.ts `upgradeFlags()`; the pages get them from the provider (components/cards/use-upgrade.ts `useUpgrade()`). */
export const UPGRADE_FLAG_NAMES = {
  /** The v7 opening (lane B). Off: today's opening (components/cards/pack-opening.tsx), the lever back. */
  v7Opening: 'NET_CARDS_V7_OPENING',
  /** My group and its daily pack, the welcome week, the end of the stack ("Your next packs"), "Play while you wait", the phone lobby, Open all (2 to 5),
   *  the Full Art counter (lanes A, C). */
  rhythm: 'NET_CARDS_RHYTHM',
  /** Copies turn into shards at the reveal, and the one-time conversion of the copies players hold (lanes A, B, D). Only effective with v7Opening. */
  autoShards: 'NET_CARDS_AUTO_SHARDS',
  /** The reusable invite link, the friends panel back even under NET_CARDS_SOCIAL_HIDDEN, the share image of a Gold or Full Art pull (lanes A, B, C). */
  invites: 'NET_CARDS_INVITES',
  /** Backs per edition, edition looks, one rule for missing cards, the wishlist page, toploaders, starred panoramas, the copies review list (lanes A, B, D). */
  collector: 'NET_CARDS_COLLECTOR',
  /** Birthday, debut-anniversary, quiz and fact cards (lane E, wave 2). */
  newTypes: 'NET_CARDS_NEW_TYPES',
} as const;

export type UpgradeFlagKey = keyof typeof UPGRADE_FLAG_NAMES;
export type UpgradeFlagName = (typeof UPGRADE_FLAG_NAMES)[UpgradeFlagKey];
/** The effective flags (after UPGRADE_FLAG_NEEDS). */
export type UpgradeFlags = Readonly<Record<UpgradeFlagKey, boolean>>;

/** Every flag off: today's UI, exactly (the contract's section 6.3 and its test). */
export const UPGRADE_FLAGS_OFF: UpgradeFlags = Object.freeze({ v7Opening: false, rhythm: false, autoShards: false, invites: false, collector: false, newTypes: false });

/** A flag that is only effective when these are on too. NET_CARDS_AUTO_SHARDS without NET_CARDS_V7_OPENING reads as off: the conversion is shown by
 *  the v7 shatter (decision 7), and today's opening has no way to say "Duplicate: +5 shards", so the server must not convert behind its back. */
export const UPGRADE_FLAG_NEEDS: Readonly<Partial<Record<UpgradeFlagKey, readonly UpgradeFlagKey[]>>> = Object.freeze({ autoShards: ['v7Opening'] });

/* ------------------------------------------------------------------ economy (decisions 2, 3, 4, 7) */

/** Decision 3: the craft price of a missing card, in FREE shards (kept shards never craft). Full Art becomes craftable. SQL twin: 133-craft-prices.sql
 *  `cards_craft_price(text)`. Lane A moves lib/cards/rules.ts CRAFT_COST to these values; the prices follow the SQL, no flag. */
export const CRAFT_PRICES: Readonly<Record<Rarity, number>> = Object.freeze({ C: 100, U: 150, R: 300, SR: 600, UR: 1500, L: 6400 });

/** Decision 7: the shards one converted copy gives, today's SHARDS of lib/cards/rules.ts (pinned by upgrade-contract.test.ts). */
export const COPY_SHARDS: Readonly<Record<Rarity, number>> = Object.freeze({ C: 1, U: 2, R: 5, SR: 12, UR: 30, L: 80 });

/** Decision 4: the 100th pack since the last pack that held a Full Art gives a Full Art as its 5th card. */
export const FULL_ART_GUARANTEE_PACKS = 100;

/** Decision 4: the order the guaranteed Full Art is picked in (the first rule with a candidate wins; uniform inside a rule). */
export const FULL_ART_PICK_ORDER = ['wish', 'group', 'missing', 'random'] as const;
export type FullArtPick = (typeof FULL_ART_PICK_ORDER)[number];

/** Decision 2: the duplicate bias of 126 is 0 for a player's packs 1 to 100 (pack number = cards_wallets.packs_opened + 1 when the pack opens),
 *  then today's rule from pack 101: 126 has no ramp, its bias is the constant 0.35 (KC.DUP_BIAS, cards_dup_bias()). */
export const DUP_BIAS_RULE = Object.freeze({ freeThroughPack: 100, after: 0.35 });

/** cards_open accepts 1 to 5 draws for the stack (CARDS-WEEK1 gap: "Open all (N)" from 2 packs). Other sources: 1. */
export const OPEN_PACKS = Object.freeze({ min: 1, max: 5, openAllFrom: 2 });

/* ------------------------------------------------------------------ rhythm (decision 5, section B) */

export const MY_GROUP = Object.freeze({
  /** The group can be changed once in a rolling 7 days (the first choice is free). */
  changeEveryDays: 7,
  /** One group pack a local day (the `focus` source of 110, on the player's zone). */
  packsPerLocalDay: 1,
  /** A group can be chosen when at least this many of its cards (group and members) are in packs. */
  minCardsInPacks: 10,
  /** The starter goal pays this many packs, once per group (like a set). */
  starterRewardPacks: 2,
});

/** The welcome week: 7 one-time gifts, one per local day played (never consecutive days, never reset). Packs go to the stack (like a claim),
 *  shards are free shards. Contract decision D-12. */
export interface WelcomeGift { day: 1 | 2 | 3 | 4 | 5 | 6 | 7; packs: number; shards: number }
export const WELCOME_GIFTS: readonly WelcomeGift[] = Object.freeze([
  { day: 1, packs: 2, shards: 0 },
  { day: 2, packs: 2, shards: 0 },
  { day: 3, packs: 0, shards: 50 },
  { day: 4, packs: 3, shards: 0 },
  { day: 5, packs: 0, shards: 100 },
  { day: 6, packs: 3, shards: 0 },
  { day: 7, packs: 5, shards: 100 },
] as const);

/** "Play while you wait" (C1 #9): guess the idol of one of your own cards. */
export const WAIT_GAME = Object.freeze({ roundsPerLocalDay: 3, rewardShards: 5, seconds: 10, graceMs: 2000, options: 4 });

/** The player's zone (IANA), for every "local day" rule of the lot. Until the browser sends one: Paris. Changeable once in 20 hours. */
export const ZONE = Object.freeze({ fallback: 'Europe/Paris', changeEveryHours: 20 });

/* ------------------------------------------------------------------ invites and sharing */

export const INVITE = Object.freeze({
  /** The code of a link: 8 characters of Crockford base 32 (the friend code's alphabet). */
  codePattern: '^[0-9A-HJKMNP-TV-Z]{8}$',
  /** Friendships one link can make before it is full (a new link is one tap away). */
  linkUseCap: 50,
  /** Both players get this many packs in the stack when the invited player opens a pack, at most rewardCap times per inviter. */
  rewardPacks: 1,
  rewardCap: 10,
  /** The invited player counts as new when the account (auth.users.created_at, review R2-7) is at most this old at the acceptance. */
  newPlayerHours: 48,
  /** New links a player may make in a Paris day (a revocation makes a new one). */
  newLinksPerDay: 3,
});

/** The share image of a Gold or Full Art pull (lane C's route). No nickname on it (contract decision D-21). */
export const SHARE_IMAGE = Object.freeze({ story: { w: 1080, h: 1920 }, og: { w: 1200, h: 630 }, editions: ['gold', 'full'] as readonly Edition[] });

/* ------------------------------------------------------------------ collector (section C) */

export const WISHLIST_CAP = 100;
export const TOPLOADERS = 3;

/* ------------------------------------------------------------------ new card types (section E, lane E in wave 2) */

/** `cards_catalog.variant` (141): null for every card of today. Lane D adds the optional field to CatalogCard and SlimCard in wave 1, always
 *  null until lane E fills it; the faces and views of a variant go through D's seams card-face-ext.tsx and ui-model-ext.ts. */
export const CARD_VARIANTS = ['birthday', 'debut', 'quiz', 'fact'] as const;
export type CardVariant = (typeof CARD_VARIANTS)[number];

/* ------------------------------------------------------------------ texts fixed by the spec (fill {n}, {s}, {date}; never an em dash) */

export const UPGRADE_COPY = Object.freeze({
  copyShards: 'Duplicate: +{n} shards',
  noNewCards: 'No new cards, +{n} shards',
  fullArtIn: 'Full Art guaranteed in {n} packs',
  pulled: 'Pulled {date} · pack {n}',
  lookingFor: 'Looking for: {n} cards · {s} shards to craft them',
  wished: 'Wished!',
  wishedToast: 'Wishlist card: {name}, {edition}. Off your list.',
  nextPacks: 'Your next packs',
  playWhileYouWait: 'Play while you wait',
  welcomeDay: 'Day {d} of 7. Come back any day for gift {next}.',
  holdToSpeedUp: 'Hold to speed up',
  revealAll: 'Reveal all',
  reviewExtras: 'Review {n} duplicates',
  recycleFor: 'Recycle {n} cards for {s} shards',
  panoMissing: '{k} of {n} parts. Missing: {list}.',
  starter: 'Starter set: {k} of {n}. Finish it for 2 packs.',
  inviteLine: 'Invite your friends: send this link to your group chat.',
});

/* ------------------------------------------------------------------ error codes the lot adds (contract.ts ErrorCode includes them) */

export const UPGRADE_ERROR_STATUS = Object.freeze({
  // my group, the zone, the group pack
  group_unknown: 404, group_locked: 409, group_none: 409, focus_used: 409, starter_not_done: 409, zone: 400,
  // the welcome week
  welcome_done: 409, welcome_today: 409,
  // play while you wait
  wait_limit: 409, wait_none: 409, wait_unknown: 404, wait_done: 409,
  // invites
  invite_invalid: 404, invite_revoked: 410, invite_full: 409, invite_new_limit: 429,
  // the one-time conversion
  nothing_to_convert: 409,
} as const);
export type UpgradeErrorCode = keyof typeof UPGRADE_ERROR_STATUS;

/* ------------------------------------------------------------------ shapes the lobby state carries (LobbyState.up) */

/** The Full Art guarantee, the twin of GuaranteeState for Gold. Always filled by the server once 132 is applied (the guarantee follows the SQL). */
export interface FullArtState {
  /** Packs opened since the last pack that held a Full Art, any copy (0 to 99). */
  since: number;
  /** Packs left up to and including the guaranteed one (1 = the next pack); null while no Full Art card is in packs. */
  left: number | null;
  every: typeof FULL_ART_GUARANTEE_PACKS;
  /** The rule that would pick the guaranteed card now; null when `left` is null. */
  pick: FullArtPick | null;
}

/** My group's starter goal: one Standard of each member in packs plus the group's own Standard (the group photo). */
export interface StarterGoal {
  owned: number;
  total: number;
  done: boolean;
  claimed: boolean;
  rewardPacks: number;
  /** The missing cards, the members first in the catalog's order, the group card last. */
  missing: CardRef[];
}

export interface MyGroupMini {
  group: GroupRef;
  /** True while today's group pack (local day in `LobbyUpgrade.zone`) is still to open. */
  packReady: boolean;
  /** ISO time of the next local midnight, when the next group pack comes. */
  nextAt: string;
  /** ISO time from which the group can be changed; null: it can be changed now. */
  changeFrom: string | null;
  starter: StarterGoal;
}

export interface WelcomeMini {
  /** Gifts claimed so far, 0 to 7. */
  claimed: number;
  /** A gift can be claimed now (none claimed this local day, fewer than 7 claimed). */
  readyNow: boolean;
  /** The next gift, null once the 7 are claimed. */
  next: WelcomeGift | null;
  done: boolean;
}

/** One line of "Your next packs". `at` null: ready now. The page prints `at` in the browser's local time. */
export interface NextPack {
  kind: 'daily' | 'group' | 'timer' | 'full' | 'bonus';
  at: string | null;
  /** Packs it brings: daily 1, group 1, timer 1, full the packs up to the cap, bonus the packs waiting. */
  packs: number;
}

export interface WaitMini {
  /** Rounds left this local day (0 to 3). */
  left: number;
  perDay: number;
  reward: number;
  /** The player owns at least one idol card with a photo (a round can be built). */
  canPlay: boolean;
}

/** The one-time conversion offer (AUTO_SHARDS): the copies held before the lot. */
export interface ConvertMini { extras: number; shards: number; keptShards: number; done: boolean }

export interface LobbyUpgrade {
  fullArt: FullArtState;
  /** The IANA zone the server used for local days. */
  zone: string;
  /** null: NET_CARDS_RHYTHM off, or no group chosen yet (the page then offers "Who's your group?"). */
  myGroup: MyGroupMini | null;
  /** null: NET_CARDS_RHYTHM off. */
  welcome: WelcomeMini | null;
  /** Empty: NET_CARDS_RHYTHM off. Order: daily, group, timer, full, bonus. */
  next: NextPack[];
  /** null: NET_CARDS_RHYTHM off. */
  wait: WaitMini | null;
  /** null: NET_CARDS_AUTO_SHARDS not effective. */
  convert: ConvertMini | null;
  /** null: NET_CARDS_INVITES off. */
  invite: { friends: number; rewarded: number; rewardCap: number } | null;
}

/* ------------------------------------------------------------------ the open answer additions */

/** OpenSummary.autoShards: what the conversions of the whole request gave. */
export interface AutoShardsSummary { copies: number; shards: number; keptShards: number }

/** OpenResponse.bonus: the bonus packs still waiting after this opening (so the summary can offer the next prize pack). */
export interface BonusAfterOpen { left: number; perDay: number }

/* ------------------------------------------------------------------ new routes: requests and answers */

export interface ZoneRequest { tz: string }
export interface ZoneResponse { zone: string; changed: boolean; nextChangeAt: string | null }

export interface GroupOption extends GroupRef { cards: number; members: number }
export interface MyGroupState { group: MyGroupMini | null; options: GroupOption[]; zone: string }
export interface MyGroupRequest { entity: string }
export interface StarterClaimRequest { key: string }
export interface StarterClaimResponse { packs: number; replayed: boolean; state: LobbyState }

export interface WelcomeDay { gift: WelcomeGift; claimedAt: string | null }
export interface WelcomeState { days: WelcomeDay[]; claimed: number; readyNow: boolean; nextAt: string | null; done: boolean }
export interface WelcomeClaimRequest { key: string }
export interface WelcomeClaimResponse { gift: WelcomeGift; replayed: boolean; welcome: WelcomeState; state: LobbyState }

export interface WaitStartRequest { key: string }
export interface WaitOption { id: string; name: string }
export interface WaitRound {
  id: string;
  /** The card of the round (one of the player's own idol cards with a photo); the page blurs its picture. */
  n: number;
  /** Four names in a random order, one of them right. */
  options: WaitOption[];
  /** ISO time the answer is due (start + 10 s; the server accepts 2 s more for the network). */
  endsAt: string;
  left: number;
  replayed: boolean;
}
export interface WaitAnswerRequest { id: string; pick: string }
export interface WaitAnswer { won: boolean; late: boolean; answer: WaitOption; shards: number; left: number; state: LobbyState }

export interface InviteLink { code: string; url: string; createdAt: string; uses: number; cap: number }
export interface InviteState { link: InviteLink | null; rewarded: number; rewardCap: number; rewardPacks: number; friends: number; friendCap: number }
export interface InviteSetRequest { action: 'new' | 'revoke' }
export interface InviteAcceptRequest { key: string; code: string }
export interface InviteAcceptResponse {
  friend: string;
  already: boolean;
  /** 'paid': both stacks got the pack now; 'pending': paid at the invited player's next opening; 'none': not a new player, or the inviter's cap is reached. */
  reward: 'paid' | 'pending' | 'none';
  state: LobbyState;
}
/** What the landing page /kpopcards/add/{code} shows (server side, never an API route): the inviter and up to 3 cards. */
export interface InvitePeek { code: string; valid: boolean; nickname: string | null; cards: CardRef[] }

export interface ConvertLine {
  n: number;
  edition: Edition;
  /** Extra copies (copies - 1). */
  extras: number;
  /** How many of them are kept copies (127): their shards are kept shards. */
  kept: number;
  shards: number;
  keptShards: number;
}
export interface ConvertPreview { lines: ConvertLine[]; copies: number; shards: number; keptShards: number; locked: number; done: boolean }
export interface ConvertRequest { key: string; cards: number[] }
export interface ConvertResponse { converted: number; shards: number; keptShards: number; replayed: boolean; state: LobbyState }

export interface WishlistItem extends CardRef {
  /** The craft price in free shards (CRAFT_PRICES), null when the card cannot be crafted now (not in packs). */
  craft: number | null;
  /** The card is in packs now. */
  issued: boolean;
}
export interface WishlistPage { items: WishlistItem[]; count: number; cap: typeof WISHLIST_CAP; shardsToCraft: number; freeShards: number }

export interface ToploadersRequest { cards: number[] }
export interface ToploadersResponse { cards: CardRef[] }

export interface PanoStarRequest { p: number; on: boolean }
export interface PanoStarResponse { p: number; on: boolean; starred: number }

/* ------------------------------------------------------------------ the client of the new routes (lane A writes it: http-upgrade.ts, mock-upgrade.ts) */

export interface KpopCardsUpgradeApi {
  zone(req: ZoneRequest): Promise<ApiResult<ZoneResponse>>;
  group(): Promise<ApiResult<MyGroupState>>;
  groupSet(req: MyGroupRequest): Promise<ApiResult<MyGroupState>>;
  starterClaim(req: StarterClaimRequest): Promise<ApiResult<StarterClaimResponse>>;
  welcome(): Promise<ApiResult<WelcomeState>>;
  welcomeClaim(req: WelcomeClaimRequest): Promise<ApiResult<WelcomeClaimResponse>>;
  waitStart(req: WaitStartRequest): Promise<ApiResult<WaitRound>>;
  waitAnswer(req: WaitAnswerRequest): Promise<ApiResult<WaitAnswer>>;
  invite(): Promise<ApiResult<InviteState>>;
  inviteSet(req: InviteSetRequest): Promise<ApiResult<InviteState>>;
  inviteAccept(req: InviteAcceptRequest): Promise<ApiResult<InviteAcceptResponse>>;
  convertPreview(): Promise<ApiResult<ConvertPreview>>;
  convert(req: ConvertRequest): Promise<ApiResult<ConvertResponse>>;
  wishlist(): Promise<ApiResult<WishlistPage>>;
  toploaders(req: ToploadersRequest): Promise<ApiResult<ToploadersResponse>>;
  panoStar(req: PanoStarRequest): Promise<ApiResult<PanoStarResponse>>;
}

export interface UpgradeRouteSpec {
  method: 'GET' | 'POST';
  path: string;
  /** The flag that gates it: off, the route answers 404 { error: 'not_found' } before anything else (after cardsOpen()). */
  flag: UpgradeFlagKey;
  write?: true;
  key?: true;
  /** The rate-limit bucket of lib/kpopcards/rate-limit.ts (lane A adds the new ones). */
  bucket?: 'write' | 'group' | 'welcome' | 'wait' | 'invite' | 'inviteAccept' | 'convert';
}

/** Every new route of the lot. Lane A writes them all (app/api/cards/<path>/route.ts) except the share image, lane C's (UPGRADE_SHARE_IMAGE). */
export const UPGRADE_ROUTES = {
  zone: { method: 'POST', path: '/api/cards/zone', flag: 'rhythm', write: true, bucket: 'write' },
  group: { method: 'GET', path: '/api/cards/group', flag: 'rhythm' },
  groupSet: { method: 'POST', path: '/api/cards/group', flag: 'rhythm', write: true, bucket: 'group' },
  starterClaim: { method: 'POST', path: '/api/cards/group/claim', flag: 'rhythm', write: true, key: true, bucket: 'write' },
  welcome: { method: 'GET', path: '/api/cards/welcome', flag: 'rhythm' },
  welcomeClaim: { method: 'POST', path: '/api/cards/welcome/claim', flag: 'rhythm', write: true, key: true, bucket: 'welcome' },
  waitStart: { method: 'POST', path: '/api/cards/wait/start', flag: 'rhythm', write: true, key: true, bucket: 'wait' },
  waitAnswer: { method: 'POST', path: '/api/cards/wait/answer', flag: 'rhythm', write: true, bucket: 'wait' },
  invite: { method: 'GET', path: '/api/cards/invite', flag: 'invites' },
  inviteSet: { method: 'POST', path: '/api/cards/invite', flag: 'invites', write: true, bucket: 'invite' },
  inviteAccept: { method: 'POST', path: '/api/cards/invite/accept', flag: 'invites', write: true, key: true, bucket: 'inviteAccept' },
  convertPreview: { method: 'GET', path: '/api/cards/convert', flag: 'autoShards' },
  convert: { method: 'POST', path: '/api/cards/convert', flag: 'autoShards', write: true, key: true, bucket: 'convert' },
  wishlist: { method: 'GET', path: '/api/cards/wishlist', flag: 'collector' },
  toploaders: { method: 'POST', path: '/api/cards/toploaders', flag: 'collector', write: true, bucket: 'write' },
  panoStar: { method: 'POST', path: '/api/cards/pano-star', flag: 'collector', write: true, bucket: 'write' },
} as const satisfies Record<keyof KpopCardsUpgradeApi, UpgradeRouteSpec>;

/** The share image of a Gold or Full Art card (lane C): GET, no session, PNG. `f` is 'story' (1080 x 1920) or 'og' (1200 x 630). */
export const UPGRADE_SHARE_IMAGE = Object.freeze({ method: 'GET', path: '/api/cards/share/{n}', query: ['f'] as const, flag: 'invites' as UpgradeFlagKey });

/** The rate limits of the new buckets (lane A copies them into lib/kpopcards/rate-limit.ts LIMITS). */
export const UPGRADE_LIMITS = Object.freeze({
  group: { max: 10, windowMs: 3_600_000 },
  welcome: { max: 10, windowMs: 60_000 },
  wait: { max: 20, windowMs: 60_000 },
  invite: { max: 10, windowMs: 3_600_000 },
  inviteAccept: { max: 10, windowMs: 600_000 },
  convert: { max: 10, windowMs: 60_000 },
});

/** The new pages (lib/cards/kc-paths.ts holds them from hour 0, and the hub route map CARDS_PATHS). */
export const UPGRADE_PAGES = Object.freeze({ add: '/kpopcards/add/{code}', wishlist: '/kpopcards/wishlist', openGroup: '/kpopcards/open/group' });

/* ------------------------------------------------------------------ fields added to the answers of contract.ts (all optional) */

declare module './contract' {
  interface OpenedCardV {
    /** The copy this card is for the player after it was drawn: 1 = new, 2 = the first copy, and so on (earlier cards of the same request count). */
    copy?: number;
    /** The copy became shards at the reveal (AUTO_SHARDS effective, copy >= 2, card not locked). */
    converted?: boolean;
    /** Shards it gave (COPY_SHARDS of its rarity when converted, else 0). */
    shards?: number;
    /** Its shards are kept shards (the pack was paid with kept shards, 127): they open packs only. */
    kept?: boolean;
    /** The card was on the wishlist when it was drawn (the "Wished!" ribbon); the wishlist row is gone, as today. */
    wished?: boolean;
    /** This 5th card is the Full Art guarantee (decision 4). */
    fullArtGuarantee?: boolean;
    /** The rule that picked it, on the guarantee card only. */
    fullArtPick?: FullArtPick;
  }
  interface OpenedPack {
    /** The Full Art guarantee fired in this pack. */
    fullArtGuarantee?: boolean;
    /** Packs since the last Full Art once this pack is open (0 when it held one). */
    fullArtSince?: number;
    /** The duplicate bias this pack was drawn with (0 for packs 1 to 100, then 0.35). */
    bias?: number;
    /** Shards and kept shards its conversions gave. */
    shardsGained?: number;
    keptGained?: number;
  }
  interface OpenSummary {
    /** The conversions of the whole request; absent or zero copies when AUTO_SHARDS is not effective. */
    autoShards?: AutoShardsSummary;
  }
  interface OpenResponse {
    /** The Full Art guarantee after the opening. */
    fullArt?: FullArtState;
    bonus?: BonusAfterOpen;
  }
  interface LobbyState {
    /** Everything the lot adds to the lobby (filled by lane A's server; each part null or empty while its flag is off). */
    up?: LobbyUpgrade;
  }
  interface PanoItem {
    /** COLLECTOR: the player starred this panorama. */
    starred?: boolean;
  }
  interface PlayerPage {
    /** COLLECTOR: the 3 cards the player chose (toploaders); absent or empty: today's showcase is shown. */
    toploaders?: CardRef[];
  }
}

/** The ThemeId re-exported for the lanes that only import this file. */
export type { ThemeId };
