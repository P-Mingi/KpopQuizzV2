// KpopCards CARDS-UPGRADE-1, checkpoint A0: the in-memory twin of the lot's new routes (upgrade-contract.ts KpopCardsUpgradeApi), on the same player as createMockApi.
// It also makes `base.open`, `base.state` (and every answer that carries a lobby state) answer the new fields (LobbyState.up, the open answer additions of the
// contract's section 3.4), so a screen built against the mock sees what the server will answer. Dev fixture and tests only: cards-provider.tsx imports it
// dynamically behind a NODE_ENV production check, like mock-api.ts. Never a source of truth: nothing is stored outside the closure, the clock is the mock's.
// The shapes and names of this file are frozen at A0 (lanes B, C and D build on them).
import { KC, isApiError } from './contract';
import { groupCards, cardRef, groupRef, sectionsOf } from './model';
import {
  COPY_SHARDS, CRAFT_PRICES, DUP_BIAS_RULE, FULL_ART_GUARANTEE_PACKS, INVITE, MY_GROUP, OPEN_PACKS, TOPLOADERS, UPGRADE_FLAGS_OFF, UPGRADE_FLAG_NEEDS, WAIT_GAME,
  WELCOME_GIFTS, WISHLIST_CAP, ZONE,
} from './upgrade-contract';
import { seededRng } from './mock-api';
import { helpData } from './help-data';
import { SHARDS } from '../cards/rules';

import type { MockApi } from './mock-api';
import type { ApiError, ApiResult, CardRef, LobbyState, OpenRequest, OpenResponse } from './contract';
import type { Section } from './model';
import type { UiCard } from '../cards/ui-types';
import type { Rarity } from '../cards/types';
import type {
  ConvertLine, ConvertPreview, ConvertRequest, ConvertResponse, FullArtPick, FullArtState, GroupOption, InviteAcceptRequest, InviteAcceptResponse, InviteSetRequest, InviteState,
  KpopCardsUpgradeApi, LobbyUpgrade, MyGroupMini, MyGroupRequest, MyGroupState, NextPack, PanoStarRequest, PanoStarResponse, StarterClaimRequest, StarterClaimResponse, StarterGoal,
  ToploadersRequest, ToploadersResponse, UpgradeFlagKey, UpgradeFlags, WaitAnswer, WaitAnswerRequest, WaitRound, WaitStartRequest, WelcomeClaimRequest, WelcomeClaimResponse,
  WelcomeDay, WelcomeState, WishlistPage, ZoneRequest, ZoneResponse,
} from './upgrade-contract';

const HOUR = 3_600_000;
const RANK: readonly Rarity[] = ['C', 'U', 'R', 'SR', 'UR', 'L'];
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

const err = (error: ApiError['error']): ApiError => ({ error });

/** The hooks a test or the dev page can use on the mock (docs: contract section 7). */
export interface MockUpgradeHooks {
  /** Packs the player has opened in all (the next pack is number n + 1). */
  setPacksOpened(n: number): void;
  /** Packs since the last Full Art (0 to 99): 99 makes the next pack the guarantee. */
  setFaSince(n: number): void;
  /** `day` 1 to 7 is the next gift; `readyNow` false means today's gift is already claimed. Gifts before `day` are marked claimed. */
  setWelcomeDay(day: number, readyNow: boolean): void;
  /** Set (a section id of the catalog) or clear My group. `changeFrom` (ISO) locks a change until then; null or absent: changeable now. The group pack is ready. */
  setMyGroup(entity: string | null, changeFrom?: string | null): void;
  /** Rounds of "Play while you wait" left today (0 to 3). */
  setWaitLeft(n: number): void;
  /** Make these cards hold `1 + extras` copies (the copies the one-time conversion offers). */
  setExtras(list: readonly { n: number; extras: number }[]): void;
  /** Replace the invite state (link, rewards, friends). */
  setInvite(state: InviteState): void;
  /** Bonus packs waiting ("Bonus pack ready": the Kpopdle bonus packs). */
  setBonusLeft(n: number): void;
  /** Dev control: the 3rd card of the next opening is a wishlist card (the "Wished!" ribbon). */
  armWished(): void;
  /** Dev control: the next pack holds copies only (the copy and shards moments). */
  armCopies(): void;
}

export type MockUpgrade = KpopCardsUpgradeApi & MockUpgradeHooks;

/** What `?kcup=` can switch on (comma separated: `?kcup=fa99,copies`). */
export interface UpgradeParams {
  fa99: boolean; copies: boolean; wished: boolean; welcome3: boolean; group: boolean; wait0: boolean; extras: boolean; invite: boolean; packs150: boolean; bonus: boolean;
}
export const UPGRADE_PARAM_NAMES = ['fa99', 'copies', 'wished', 'welcome3', 'group', 'wait0', 'extras', 'invite', 'packs150', 'bonus'] as const;

/** Reads `?kcup=` for the dev fixture. Unknown names are ignored. */
export function parseUpgradeParams(search: string): UpgradeParams {
  const raw = new URLSearchParams(search).get('kcup') ?? '';
  const set = new Set(raw.split(',').map((x) => x.trim()).filter(Boolean));
  return Object.fromEntries(UPGRADE_PARAM_NAMES.map((k) => [k, set.has(k)])) as unknown as UpgradeParams;
}

const FLAG_SHORT: Readonly<Record<string, UpgradeFlagKey>> = { v7: 'v7Opening', rhythm: 'rhythm', auto: 'autoShards', invites: 'invites', collector: 'collector', types: 'newTypes' };

/** Reads `?kcflags=v7,rhythm,auto,invites,collector,types` (dev fixture only). null when the parameter is absent. The same needs as the server's reader apply
 *  (`auto` reads as off without `v7`). An empty value means every flag off. */
export function parseUpgradeFlags(search: string): UpgradeFlags | null {
  const raw = new URLSearchParams(search).get('kcflags');
  if (raw === null) return null;
  const on = new Set(raw.split(',').map((x) => FLAG_SHORT[x.trim()]).filter((x): x is UpgradeFlagKey => !!x));
  const out: Record<UpgradeFlagKey, boolean> = { ...UPGRADE_FLAGS_OFF };
  for (const k of on) out[k] = true;
  for (const k of Object.keys(out) as UpgradeFlagKey[]) {
    const needs = UPGRADE_FLAG_NEEDS[k];
    if (out[k] && needs && !needs.every((d) => on.has(d))) out[k] = false;
  }
  return Object.freeze(out);
}

/** Every route answers this while its flag is off (the server answers 404 not_found before anything else). */
const off = (flags: UpgradeFlags, k: UpgradeFlagKey): ApiError | null => (flags[k] ? null : err('not_found'));

export function createMockUpgrade(base: MockApi, flags: UpgradeFlags): MockUpgrade {
  const w = base.world;
  const p = base.data;
  const rng = seededRng(4242);
  // The Help of the fixture follows the same flags as the screens (lane H, request 2): the base mock was made before ?kcflags= was read.
  base.help = async () => helpData(flags);
  const iso = (ms: number): string => new Date(ms).toISOString();
  const day = (): string => p.parisDay;
  // The mock's zone is Paris until a zone is sent; the local day is the mock's Paris day.
  let zone: string = ZONE.fallback;
  let zoneSetAt: number | null = null;

  let faSince = Math.max(0, p.opened % FULL_ART_GUARANTEE_PACKS);
  let myGroup: { id: string; setAt: number; changeFrom: number | null } | null = null;
  let groupPackDay: string | null = null;
  const starterClaimed = new Set<string>();
  const welcome: { day: number; localDay: string; at: number }[] = [];
  let waitDay = '';
  let waitUsed = 0;
  const rounds = new Map<string, { n: number; answer: string; endsAt: number; done: boolean }>();
  let invite: InviteState = { link: null, rewarded: 0, rewardCap: INVITE.rewardCap, rewardPacks: INVITE.rewardPacks, friends: 0, friendCap: KC.FRIENDS_MAX };
  const inviteDays: string[] = [];
  const revoked = new Set<string>();
  let converted = false;
  let toploaders: number[] = [];
  const starred = new Set<number>();
  let armWished = false;
  let armCopies = false;
  const idem = new Map<string, { op: string; res: unknown }>();

  base.setBiasRule((packNo) => (packNo <= DUP_BIAS_RULE.freeThroughPack ? 0 : DUP_BIAS_RULE.after));

  const anyOn = (Object.keys(flags) as UpgradeFlagKey[]).some((k) => flags[k]);
  const key = (k: string | undefined, op: string): ApiError | { hit: unknown } | null => {
    if (!k || !/^[0-9a-f-]{8,64}$/i.test(k)) return err('idem_missing');
    const h = idem.get(k);
    if (!h) return null;
    return h.op === op ? { hit: h.res } : err('idem_conflict');
  };
  const store = <T>(k: string, op: string, res: T): T => { idem.set(k, { op, res }); return res; };
  const cardOf = (n: number): UiCard | undefined => w.cards.find((c) => c.n === n);

  /* -------------------------------------------------------------- full art */
  const faPool = (): UiCard[] => {
    const l = w.cards.filter((c) => c.rarity === 'L');
    if (l.length) return l;
    const best = [...RANK].reverse().find((r) => w.cards.some((c) => c.rarity === r));
    return best ? w.cards.filter((c) => c.rarity === best) : [];
  };
  const hasFullArt = (): boolean => w.cards.some((c) => c.rarity === 'L');
  const faState = (): FullArtState => {
    const live = hasFullArt() || faSince >= FULL_ART_GUARANTEE_PACKS - 1;
    return { since: faSince, left: live ? Math.max(1, FULL_ART_GUARANTEE_PACKS - faSince) : null, every: FULL_ART_GUARANTEE_PACKS, pick: live ? faPickRule() : null };
  };
  const groupEntities = (): Set<string> => new Set(myGroup ? groupCards(w, myGroup.id).map((c) => c.entity) : []);
  function faPickRule(): FullArtPick {
    const pool = faPool().filter((c) => !p.owned.has(c.n));
    if (pool.some((c) => p.wishlist.has(c.n))) return 'wish';
    const ge = groupEntities();
    if (pool.some((c) => ge.has(c.entity))) return 'group';
    return pool.length ? 'missing' : 'random';
  }
  const faPick = (): { card: UiCard; pick: FullArtPick } | null => {
    const all = faPool();
    if (!all.length) return null;
    const rule = faPickRule();
    const missing = all.filter((c) => !p.owned.has(c.n));
    const ge = groupEntities();
    const set = rule === 'wish' ? missing.filter((c) => p.wishlist.has(c.n)) : rule === 'group' ? missing.filter((c) => ge.has(c.entity)) : rule === 'missing' ? missing : all;
    return { card: set[rng(set.length)]!, pick: rule };
  };

  /* -------------------------------------------------------------- my group */
  const groups = (): Section[] => sectionsOf(w).filter((s) => s.kind === 'group' && w.cards.some((c) => s.ids.includes(c.entity)));
  const options = (): GroupOption[] => {
    const all = groups().map((s) => ({ ...groupRef(s), cards: groupCards(w, s.id).length, members: s.ids.length - 1 }));
    const ok = all.filter((g) => g.cards >= MY_GROUP.minCardsInPacks);
    // The fixture catalog is small: when no group reaches the minimum, the mock lists every group (the server keeps the rule).
    return ok.length ? ok : all;
  };
  const starterOf = (s: Section): StarterGoal => {
    const cs = groupCards(w, s.id).filter((c) => c.rarity === 'C');
    const byEntity = new Map<string, UiCard>();
    for (const c of [...cs].sort((a, b) => a.n - b.n)) if (!byEntity.has(c.entity)) byEntity.set(c.entity, c);
    const goal = [...byEntity.values()].sort((a, b) => (a.entity === s.id ? 1 : 0) - (b.entity === s.id ? 1 : 0) || a.n - b.n);
    const miss = goal.filter((c) => !p.owned.has(c.n));
    return { owned: goal.length - miss.length, total: goal.length, done: goal.length > 0 && miss.length === 0, claimed: starterClaimed.has(s.id), rewardPacks: MY_GROUP.starterRewardPacks, missing: miss.map(cardRef) };
  };
  const nextMidnight = (): string => iso(Date.parse(`${day()}T00:00:00Z`) + 24 * HOUR);
  const groupMini = (): MyGroupMini | null => {
    if (!myGroup) return null;
    const s = groups().find((x) => x.id === myGroup!.id) ?? sectionsOf(w).find((x) => x.id === myGroup!.id);
    if (!s) return null;
    const lockedUntil = myGroup.changeFrom ?? myGroup.setAt + MY_GROUP.changeEveryDays * 24 * HOUR;
    return { group: groupRef(s), packReady: groupPackDay !== day(), nextAt: nextMidnight(), changeFrom: myGroup.changeFrom === null && myGroup.setAt === 0 ? null : lockedUntil > base.nowMs() ? iso(lockedUntil) : null, starter: starterOf(s) };
  };
  const groupState = (): MyGroupState => ({ group: groupMini(), options: options(), zone });

  /* -------------------------------------------------------------- welcome */
  const welcomeState = (): WelcomeState => {
    const claimed = welcome.length;
    const readyNow = claimed < 7 && welcome.every((x) => x.localDay !== day());
    return {
      days: WELCOME_GIFTS.map((g, i) => ({ gift: g, claimedAt: welcome[i] ? iso(welcome[i]!.at) : null }) satisfies WelcomeDay),
      claimed, readyNow, nextAt: claimed >= 7 ? null : readyNow ? null : nextMidnight(), done: claimed >= 7,
    };
  };

  /* -------------------------------------------------------------- one-time conversion */
  const extraLines = (): ConvertLine[] => {
    const out: ConvertLine[] = [];
    for (const [n, o] of p.owned) {
      if (o.copies < 2 || o.locked) continue;
      const c = cardOf(n);
      if (!c) continue;
      const extras = o.copies - 1;
      out.push({ n, edition: c.edition, extras, kept: 0, shards: extras * COPY_SHARDS[c.rarity], keptShards: 0 });
    }
    return out.sort((a, b) => a.n - b.n);
  };
  const convertPreview = (): ConvertPreview => {
    const lines = extraLines();
    const lockedExtras = [...p.owned.values()].filter((o) => o.locked && o.copies >= 2).reduce((a, o) => a + (o.copies - 1), 0);
    return { lines, copies: lines.reduce((a, l) => a + l.extras, 0), shards: lines.reduce((a, l) => a + l.shards, 0), keptShards: 0, locked: lockedExtras, done: converted };
  };

  /* -------------------------------------------------------------- lobby */
  const waitLeft = (): number => (waitDay === day() ? Math.max(0, WAIT_GAME.roundsPerLocalDay - waitUsed) : WAIT_GAME.roundsPerLocalDay);
  const canPlay = (): boolean => [...p.owned.keys()].some((n) => cardOf(n)?.kind === 'idol');
  const upOf = (s: LobbyState): LobbyUpgrade => {
    const gm = flags.rhythm ? groupMini() : null;
    const next: NextPack[] = [];
    if (flags.rhythm) {
      next.push({ kind: 'daily', at: s.daily.used ? s.daily.endsAt : null, packs: 1 });
      if (gm) next.push({ kind: 'group', at: gm.packReady ? null : gm.nextAt, packs: 1 });
      if (s.stock >= s.cap) next.push({ kind: 'full', at: null, packs: s.stock });
      else if (s.nextAt) next.push({ kind: 'timer', at: s.nextAt, packs: 1 });
      if (s.bonusLeft > 0) next.push({ kind: 'bonus', at: null, packs: s.bonusLeft });
    }
    const ws = welcomeState();
    const pv = convertPreview();
    return {
      fullArt: faState(), zone, myGroup: gm,
      welcome: flags.rhythm ? { claimed: ws.claimed, readyNow: ws.readyNow, next: ws.claimed >= 7 ? null : WELCOME_GIFTS[ws.claimed]!, done: ws.done } : null,
      next,
      wait: flags.rhythm ? { left: waitLeft(), perDay: WAIT_GAME.roundsPerLocalDay, reward: WAIT_GAME.rewardShards, canPlay: canPlay() } : null,
      convert: flags.autoShards ? { extras: pv.copies, shards: pv.shards, keptShards: pv.keptShards, done: pv.done } : null,
      invite: flags.invites ? { friends: invite.friends, rewarded: invite.rewarded, rewardCap: invite.rewardCap } : null,
    };
  };
  // LobbyState.up is absent while every flag is off (contract section 7).
  const decorateState = <S extends LobbyState>(s: S): S => (anyOn ? Object.assign(s, { up: upOf(s) }) : s);
  const withUp = <T>(res: T): T => {
    if (res && typeof res === 'object' && !isApiError(res) && 'state' in res) {
      const r = res as unknown as { state?: LobbyState };
      if (r.state) r.state = decorateState(r.state);
    }
    return res;
  };
  const lobby = async (): Promise<LobbyState> => (await base.state()) as LobbyState;

  /* -------------------------------------------------------------- the open answer */
  const original = {
    open: base.open.bind(base), state: base.state.bind(base), player: base.player.bind(base), collection: base.collection.bind(base),
    claim: base.claim.bind(base), recycle: base.recycle.bind(base), craft: base.craft.bind(base), adGrant: base.adGrant.bind(base), stillThere: base.stillThere.bind(base),
  };

  async function decorateOpen(res: OpenResponse, before: Map<number, { copies: number; locked: boolean }>, wishBefore: Set<number>, source: OpenRequest['source']): Promise<OpenResponse> {
    const plan = armWished;
    armWished = false;
    const running = new Map<number, number>();
    let shardsAll = 0, keptAll = 0, copiesAll = 0;
    // Full Art guarantee: the pack that makes the count reach 100 swaps its 5th card for a Full Art card.
    let since = faSince;
    for (let j = 0; j < res.packs.length; j++) {
      const pack = res.packs[j]!;
      let fired = false;
      let pickRule: FullArtPick | null = null;
      if (since + 1 >= FULL_ART_GUARANTEE_PACKS) {
        const fa = faPick();
        const old = pack.cards[4];
        if (fa && old && !old.pano) {
          const o = p.owned.get(old.n);
          if (o) { if (o.copies > 1) o.copies -= 1; else p.owned.delete(old.n); }
          const ex = p.owned.get(fa.card.n);
          const isNew = !ex;
          if (ex) { ex.copies += 1; ex.lastAt = base.nowMs(); } else p.owned.set(fa.card.n, { copies: 1, fav: false, locked: false, seen: false, firstAt: base.nowMs(), lastAt: base.nowMs(), packNo: pack.packNo, how: 'pack' });
          pack.cards[4] = { n: fa.card.n, edition: fa.card.edition, isNew, completesPair: false, golden: true, guarantee: false, theme: pack.theme, fullArtGuarantee: true, fullArtPick: fa.pick };
          pack.newCount = pack.cards.filter((c) => c.isNew).length;
          pack.best = fa.card.edition;
          fired = true;
          pickRule = fa.pick;
        }
      }
      void pickRule;
      const hasFA = pack.cards.some((c) => cardOf(c.n)?.rarity === 'L');
      since = hasFA || fired ? 0 : since + 1;
      pack.fullArtGuarantee = fired;
      pack.fullArtSince = since;
      pack.bias = pack.packNo <= DUP_BIAS_RULE.freeThroughPack ? 0 : DUP_BIAS_RULE.after;
    }
    // Copy numbers, wished flags, conversions: card by card, in the order of the request.
    for (const [pi, pack] of res.packs.entries()) {
      let sh = 0, kp = 0;
      for (const [ci, card] of pack.cards.entries()) {
        const prior = running.get(card.n) ?? before.get(card.n)?.copies ?? 0;
        const copy = prior + 1;
        running.set(card.n, copy);
        card.isNew = copy === 1;
        card.copy = copy;
        card.wished = wishBefore.has(card.n) || (plan && pi === 0 && ci === 2);
        if (card.fullArtGuarantee !== true) { card.fullArtGuarantee = false; }
        const c = cardOf(card.n);
        const lockedBefore = before.get(card.n)?.locked === true;
        const conv = flags.autoShards && copy >= 2 && !lockedBefore;
        card.converted = !!conv;
        card.shards = conv && c ? COPY_SHARDS[c.rarity] : 0;
        card.kept = !!conv && pack.bound === true;
        if (conv) {
          const o = p.owned.get(card.n);
          if (o && o.copies > 1) o.copies -= 1;
          p.shards += card.shards;
          if (card.kept) p.shardsKept = (p.shardsKept ?? 0) + card.shards;
          sh += card.shards;
          if (card.kept) kp += card.shards;
          copiesAll += 1;
        }
        p.wishlist.delete(card.n);
      }
      pack.shardsGained = sh;
      pack.keptGained = kp;
      shardsAll += sh; keptAll += kp;
    }
    faSince = since;
    // The summary follows the cards that were swapped.
    const all = res.packs.flatMap((x) => x.cards);
    const newCards = all.filter((c) => c.isNew).length;
    const copyCards = all.filter((c) => !c.isNew);
    res.summary.newCards = newCards;
    res.summary.copies = copyCards.length;
    res.summary.copiesShards = copyCards.reduce((a, c) => a + SHARDS[cardOf(c.n)?.rarity ?? 'C'], 0);
    res.summary.headline = newCards > 0 ? `${newCards} new card${newCards > 1 ? 's' : ''} for your collection` : 'No new cards this time';
    res.summary.autoShards = { copies: copiesAll, shards: shardsAll, keptShards: keptAll };
    const st = await lobby();
    res.state = decorateState(st);
    res.fullArt = faState();
    res.bonus = { left: st.bonusLeft, perDay: st.bridges.kpopdle.perDay };
    void source;
    return res;
  }

  base.open = async (req: OpenRequest): Promise<ApiResult<OpenResponse>> => {
    const packsAsked = req.packs ?? 1;
    if (!flags.rhythm && (packsAsked >= 2 && packsAsked <= 4)) return err('bad_request');
    if (req.source === 'focus' && !flags.rhythm) return err('not_found');
    const focus = req.source === 'focus';
    if (focus) {
      const k = key(req.key, 'open:focus:1');
      if (k && 'error' in k) return k;
      if (k && 'hit' in k) return { ...(k.hit as OpenResponse), replayed: true };
      if (!myGroup) return err('group_none');
      if (groupPackDay === day()) return err('focus_used');
    } else if (req.source !== 'stock' && packsAsked > OPEN_PACKS.min) return err('bad_request');
    const before = new Map<number, { copies: number; locked: boolean }>([...p.owned].map(([n, o]) => [n, { copies: o.copies, locked: o.locked }]));
    const wishBefore = new Set(p.wishlist);
    const since0 = faSince;
    if (armCopies) { base.forcePack([{ rarity: 'C', isNew: false }, { rarity: 'C', isNew: false }, { rarity: 'U', isNew: false }, { rarity: 'C', isNew: false }, { rarity: 'C', isNew: false }]); armCopies = false; }
    // A group pack is a gift: the stack is given back what the base mock takes from it.
    const stockBefore = p.stock;
    const r = await original.open(focus ? { ...req, source: 'stock', packs: 1 } : req);
    if (isApiError(r) || r.replayed) return isApiError(r) ? r : withUp(r);
    if (focus) {
      p.stock = stockBefore;
      groupPackDay = day();
      for (const pk of r.packs) { pk.source = 'focus'; pk.theme = 'all'; const g = groupMini(); if (g) pk.group = g.group; }
    }
    // The base mock counted the guarantee from its own state; the lot's own count is the one that decides here.
    faSince = since0;
    const out = await decorateOpen(r, before, wishBefore, req.source);
    if (focus) store(req.key, 'open:focus:1', out);
    return out;
  };
  base.state = async (): Promise<ApiResult<LobbyState>> => {
    const s = await original.state();
    return isApiError(s) ? s : decorateState(s as LobbyState);
  };
  for (const name of ['claim', 'recycle', 'craft', 'adGrant', 'stillThere'] as const) {
    const fn = original[name] as (...a: never[]) => Promise<unknown>;
    (base as unknown as Record<string, unknown>)[name] = async (...a: never[]): Promise<unknown> => withUp(await fn(...a));
  }
  base.player = async (nickname: string) => {
    const r = await original.player(nickname);
    if (!isApiError(r) && flags.collector && r.me && toploaders.length) return { ...r, toploaders: toploaders.map((n) => cardOf(n)).filter((c): c is UiCard => !!c).map(cardRef) };
    return r;
  };
  base.collection = async (q) => {
    const r = await original.collection(q);
    if (!isApiError(r) && r.panoramas && flags.collector) return { ...r, panoramas: { ...r.panoramas, items: r.panoramas.items.map((it) => ({ ...it, starred: starred.has(it.p) })) } };
    return r;
  };

  /* -------------------------------------------------------------- the new routes */
  const guard = off;
  const api: KpopCardsUpgradeApi = {
    async zone(req: ZoneRequest): Promise<ApiResult<ZoneResponse>> {
      const g = guard(flags, 'rhythm'); if (g) return g;
      try { new Intl.DateTimeFormat('en', { timeZone: req.tz }); } catch { return err('zone'); }
      if (typeof req.tz !== 'string' || req.tz.length < 1 || req.tz.length > 64) return err('zone');
      const now = base.nowMs();
      if (req.tz === zone) return { zone, changed: false, nextChangeAt: null };
      if (zoneSetAt !== null && now - zoneSetAt < ZONE.changeEveryHours * HOUR) return { zone, changed: false, nextChangeAt: iso(zoneSetAt + ZONE.changeEveryHours * HOUR) };
      zone = req.tz; zoneSetAt = now;
      return { zone, changed: true, nextChangeAt: iso(now + ZONE.changeEveryHours * HOUR) };
    },
    async group() { const g = guard(flags, 'rhythm'); return g ?? groupState(); },
    async groupSet(req: MyGroupRequest) {
      const g = guard(flags, 'rhythm'); if (g) return g;
      if (!options().some((o) => o.id === req.entity)) return err('group_unknown');
      const now = base.nowMs();
      if (myGroup && myGroup.id === req.entity) return groupState();
      if (myGroup && (myGroup.changeFrom ?? myGroup.setAt + MY_GROUP.changeEveryDays * 24 * HOUR) > now) return err('group_locked');
      myGroup = { id: req.entity, setAt: now, changeFrom: null };
      return groupState();
    },
    async starterClaim(req: StarterClaimRequest): Promise<ApiResult<StarterClaimResponse>> {
      const g = guard(flags, 'rhythm'); if (g) return g;
      const k = key(req.key, 'starter'); if (k && 'error' in k) return k;
      if (k && 'hit' in k) return { ...(k.hit as StarterClaimResponse), replayed: true };
      const gm = groupMini();
      if (!gm) return err('group_none');
      if (!gm.starter.done || gm.starter.claimed) return err('starter_not_done');
      starterClaimed.add(gm.group.id);
      p.stock += MY_GROUP.starterRewardPacks;
      return store(req.key, 'starter', { packs: MY_GROUP.starterRewardPacks, replayed: false, state: decorateState(await lobby()) });
    },
    async welcome() { const g = guard(flags, 'rhythm'); return g ?? welcomeState(); },
    async welcomeClaim(req: WelcomeClaimRequest): Promise<ApiResult<WelcomeClaimResponse>> {
      const g = guard(flags, 'rhythm'); if (g) return g;
      const k = key(req.key, 'welcome'); if (k && 'error' in k) return k;
      if (k && 'hit' in k) return { ...(k.hit as WelcomeClaimResponse), replayed: true };
      if (welcome.length >= 7) return err('welcome_done');
      if (welcome.some((x) => x.localDay === day())) return err('welcome_today');
      const gift = WELCOME_GIFTS[welcome.length]!;
      welcome.push({ day: gift.day, localDay: day(), at: base.nowMs() });
      p.stock += gift.packs; p.shards += gift.shards;
      return store(req.key, 'welcome', { gift, replayed: false, welcome: welcomeState(), state: decorateState(await lobby()) });
    },
    async waitStart(req: WaitStartRequest): Promise<ApiResult<WaitRound>> {
      const g = guard(flags, 'rhythm'); if (g) return g;
      const k = key(req.key, 'wait'); if (k && 'error' in k) return k;
      if (k && 'hit' in k) return { ...(k.hit as WaitRound), replayed: true };
      if (waitDay !== day()) { waitDay = day(); waitUsed = 0; }
      if (waitLeft() <= 0) return err('wait_limit');
      const mine = [...p.owned.keys()].map(cardOf).filter((c): c is UiCard => !!c && c.kind === 'idol');
      if (!mine.length) return err('wait_none');
      const card = mine[rng(mine.length)]!;
      const idols = w.entities.filter((e) => e.kind === 'idol' && e.id !== card.entity);
      const pool = [...idols];
      const picks: { id: string; name: string }[] = [];
      while (picks.length < WAIT_GAME.options - 1 && pool.length) { const e = pool.splice(rng(pool.length), 1)[0]!; picks.push({ id: e.id, name: e.name }); }
      const ans = w.entities.find((e) => e.id === card.entity)!;
      const opts = [...picks, { id: ans.id, name: ans.name }];
      for (let i = opts.length - 1; i > 0; i--) { const j = rng(i + 1); [opts[i], opts[j]] = [opts[j]!, opts[i]!]; }
      waitUsed += 1;
      const id = `00000000-0000-4000-8000-${String(rounds.size + 1).padStart(12, '0')}`;
      const endsAt = base.nowMs() + WAIT_GAME.seconds * 1000;
      rounds.set(id, { n: card.n, answer: ans.id, endsAt, done: false });
      return store(req.key, 'wait', { id, n: card.n, options: opts, endsAt: iso(endsAt), left: waitLeft(), replayed: false });
    },
    async waitAnswer(req: WaitAnswerRequest): Promise<ApiResult<WaitAnswer>> {
      const g = guard(flags, 'rhythm'); if (g) return g;
      const r = rounds.get(req.id);
      if (!r) return err('wait_unknown');
      if (r.done) return err('wait_done');
      r.done = true;
      const late = base.nowMs() > r.endsAt + WAIT_GAME.graceMs;
      const won = !late && req.pick === r.answer;
      const shards = won ? WAIT_GAME.rewardShards : 0;
      p.shards += shards;
      const e = w.entities.find((x) => x.id === r.answer)!;
      return { won, late, answer: { id: e.id, name: e.name }, shards, left: waitLeft(), state: decorateState(await lobby()) };
    },
    async invite() { const g = guard(flags, 'invites'); return g ?? invite; },
    async inviteSet(req: InviteSetRequest) {
      const g = guard(flags, 'invites'); if (g) return g;
      if (req.action === 'revoke') { if (invite.link) revoked.add(invite.link.code); invite = { ...invite, link: null }; return invite; }
      if (req.action !== 'new') return err('pack');
      if (!p.nickname) return err('no_nickname');
      if (inviteDays.filter((d) => d === day()).length >= INVITE.newLinksPerDay) return err('invite_new_limit');
      if (invite.link) revoked.add(invite.link.code);
      let code = '';
      for (let i = 0; i < 8; i++) code += ALPHABET[rng(ALPHABET.length)];
      inviteDays.push(day());
      invite = { ...invite, link: { code, url: `https://bunnyverse.org/kpopcards/add/${code}`, createdAt: iso(base.nowMs()), uses: 0, cap: INVITE.linkUseCap } };
      return invite;
    },
    async inviteAccept(req: InviteAcceptRequest): Promise<ApiResult<InviteAcceptResponse>> {
      const g = guard(flags, 'invites'); if (g) return g;
      const k = key(req.key, 'invite'); if (k && 'error' in k) return k;
      if (k && 'hit' in k) return { ...(k.hit as InviteAcceptResponse), replayed: true } as never;
      if (!p.nickname) return err('no_nickname');
      const code = String(req.code ?? '').toUpperCase();
      if (!new RegExp(INVITE.codePattern).test(code)) return err('invite_invalid');
      if (invite.link?.code === code) return err('self_friend');
      if (revoked.has(code)) return err('invite_revoked');
      const friend = 'dalgom_daisy';
      const already = p.friends.includes(friend);
      if (!already) p.friends.push(friend);
      const res: InviteAcceptResponse = { friend, already, reward: already ? 'none' : 'pending', state: decorateState(await lobby()) };
      return store(req.key, 'invite', res);
    },
    async convertPreview() { const g = guard(flags, 'autoShards'); return g ?? convertPreview(); },
    async convert(req: ConvertRequest): Promise<ApiResult<ConvertResponse>> {
      const g = guard(flags, 'autoShards'); if (g) return g;
      const k = key(req.key, 'convert'); if (k && 'error' in k) return k;
      if (k && 'hit' in k) return { ...(k.hit as ConvertResponse), replayed: true };
      if (converted) return err('nothing_to_convert');
      const lines = extraLines().filter((l) => req.cards.includes(l.n));
      if (!lines.length) return err('nothing_to_convert');
      let copies = 0, shards = 0;
      for (const l of lines) { p.owned.get(l.n)!.copies = 1; copies += l.extras; shards += l.shards; }
      p.shards += shards;
      converted = true;
      return store(req.key, 'convert', { converted: copies, shards, keptShards: 0, replayed: false, state: decorateState(await lobby()) });
    },
    async wishlist(): Promise<ApiResult<WishlistPage>> {
      const g = guard(flags, 'collector'); if (g) return g;
      const items = [...p.wishlist].map(cardOf).filter((c): c is UiCard => !!c).map((c) => ({ ...cardRef(c), craft: CRAFT_PRICES[c.rarity] ?? null, issued: true }));
      return { items, count: items.length, cap: WISHLIST_CAP, shardsToCraft: items.reduce((a, i) => a + (i.craft ?? 0), 0), freeShards: Math.max(0, p.shards - (p.shardsKept ?? 0)) };
    },
    async toploaders(req: ToploadersRequest): Promise<ApiResult<ToploadersResponse>> {
      const g = guard(flags, 'collector'); if (g) return g;
      const cards = req.cards;
      if (!Array.isArray(cards) || cards.length > TOPLOADERS || new Set(cards).size !== cards.length) return err('bad_request');
      if (cards.some((n) => !p.owned.has(n))) return err('not_owned');
      toploaders = [...cards];
      return { cards: toploaders.map((n) => cardRef(cardOf(n)!)) };
    },
    async panoStar(req: PanoStarRequest): Promise<ApiResult<PanoStarResponse>> {
      const g = guard(flags, 'collector'); if (g) return g;
      if (!p.panos?.has(req.p)) return err('not_owned');
      if (req.on) starred.add(req.p); else starred.delete(req.p);
      return { p: req.p, on: starred.has(req.p), starred: starred.size };
    },
  };

  const hooks: MockUpgradeHooks = {
    setPacksOpened(n) { p.opened = Math.max(0, Math.floor(n)); },
    setFaSince(n) { faSince = Math.min(FULL_ART_GUARANTEE_PACKS - 1, Math.max(0, Math.floor(n))); },
    setWelcomeDay(d, readyNow) {
      const dd = Math.min(7, Math.max(1, Math.floor(d)));
      welcome.length = 0;
      for (let i = 1; i < dd; i++) welcome.push({ day: i, localDay: `past-${i}`, at: base.nowMs() - (dd - i) * 24 * HOUR });
      if (!readyNow) welcome.push({ day: dd, localDay: day(), at: base.nowMs() });
    },
    setMyGroup(entity, changeFrom) {
      if (entity === null) { myGroup = null; return; }
      myGroup = { id: entity, setAt: changeFrom ? Date.parse(changeFrom) - MY_GROUP.changeEveryDays * 24 * HOUR : 0, changeFrom: changeFrom ? Date.parse(changeFrom) : null };
      groupPackDay = null;
    },
    setWaitLeft(n) { waitDay = day(); waitUsed = WAIT_GAME.roundsPerLocalDay - Math.min(WAIT_GAME.roundsPerLocalDay, Math.max(0, Math.floor(n))); },
    setExtras(list) {
      for (const { n, extras } of list) {
        const o = p.owned.get(n);
        if (o) { o.copies = 1 + Math.max(0, extras); o.locked = false; }
        else if (cardOf(n)) p.owned.set(n, { copies: 1 + Math.max(0, extras), fav: false, locked: false, seen: true, firstAt: base.nowMs() - 86400000, lastAt: base.nowMs() - 86400000, packNo: 1, how: 'pack' });
      }
      converted = false;
    },
    setInvite(state) { invite = state; },
    setBonusLeft(n) { p.bonusEarned = p.bonusUsed + Math.min(KC.BONUS_PER_DAY, Math.max(0, Math.floor(n))); },
    armWished() { armWished = true; },
    armCopies() { armCopies = true; },
  };
  return Object.assign(api, hooks);
}

/** Applies what `?kcup=` asks to a mock (the dev page and the named fixtures). */
export function applyUpgradeParams(up: MockUpgradeHooks, base: MockApi, params: UpgradeParams): void {
  if (params.packs150) up.setPacksOpened(150);
  if (params.fa99) up.setFaSince(99);
  if (params.copies) up.armCopies();
  if (params.wished) up.armWished();
  if (params.welcome3) up.setWelcomeDay(3, true);
  if (params.group) { const g = sectionsOf(base.world).find((s) => s.kind === 'group' && base.world.cards.some((c) => s.ids.includes(c.entity))); if (g) up.setMyGroup(g.id); }
  if (params.wait0) up.setWaitLeft(0);
  if (params.extras) {
    const picks = [...base.world.cards].filter((c) => c.rarity === 'C' || c.rarity === 'U').slice(0, 4);
    up.setExtras(picks.map((c, i) => ({ n: c.n, extras: 1 + (i % 2) })));
  }
  if (params.invite) up.setInvite({ link: { code: '7HQ2M9XK', url: 'https://bunnyverse.org/kpopcards/add/7HQ2M9XK', createdAt: new Date(base.nowMs() - 86400000).toISOString(), uses: 2, cap: INVITE.linkUseCap }, rewarded: 1, rewardCap: INVITE.rewardCap, rewardPacks: INVITE.rewardPacks, friends: 2, friendCap: KC.FRIENDS_MAX });
  if (params.bonus) up.setBonusLeft(1);
}

/** For the dev page only: `window.__kcUp` (the hooks, for Playwright) and the one-time read of `?kcup=`. Same form as mock-api's installDevHooks. */
export function installUpgradeDevHooks(api: MockUpgrade, target: Record<string, unknown>, search = '', base?: MockApi): void {
  target.__kcUp = {
    setPacksOpened: (n: number) => api.setPacksOpened(n), setFaSince: (n: number) => api.setFaSince(n), setWelcomeDay: (d: number, r: boolean) => api.setWelcomeDay(d, r),
    setMyGroup: (e: string | null, c?: string | null) => api.setMyGroup(e, c), setWaitLeft: (n: number) => api.setWaitLeft(n), setExtras: (l: { n: number; extras: number }[]) => api.setExtras(l),
    setInvite: (s: InviteState) => api.setInvite(s), setBonusLeft: (n: number) => api.setBonusLeft(n), armWished: () => api.armWished(), armCopies: () => api.armCopies(),
  };
  const params = parseUpgradeParams(search);
  if (base) applyUpgradeParams(api, base, params);
}

export type UpgradeFixtureName = 'fresh' | 'pack99' | 'copies' | 'wished' | 'welcome-day3' | 'my-group' | 'wait-empty' | 'extras' | 'invite' | 'veteran';

/** The named fixtures for unit tests: the `?kcup=` list each one stands for, the flags it needs and the player it starts from. Build it with `buildUpgradeFixture`. */
export interface UpgradeFixture { name: UpgradeFixtureName; kcup: string; example: boolean; flags: UpgradeFlags }
const ALL_ON: UpgradeFlags = Object.freeze({ v7Opening: true, rhythm: true, autoShards: true, invites: true, collector: true, newTypes: false });
const FIXTURES: Readonly<Record<UpgradeFixtureName, Omit<UpgradeFixture, 'name'>>> = {
  fresh: { kcup: '', example: false, flags: ALL_ON },
  pack99: { kcup: 'fa99', example: true, flags: ALL_ON },
  copies: { kcup: 'copies', example: true, flags: ALL_ON },
  wished: { kcup: 'wished', example: true, flags: ALL_ON },
  'welcome-day3': { kcup: 'welcome3', example: false, flags: ALL_ON },
  'my-group': { kcup: 'group', example: true, flags: ALL_ON },
  'wait-empty': { kcup: 'wait0', example: true, flags: ALL_ON },
  extras: { kcup: 'extras', example: true, flags: ALL_ON },
  invite: { kcup: 'invite', example: true, flags: ALL_ON },
  veteran: { kcup: 'packs150,group,invite,extras', example: true, flags: ALL_ON },
};
export function fixtureUpgrade(name: UpgradeFixtureName): UpgradeFixture { return { name, ...FIXTURES[name] }; }

/** A mock and its upgrade twin in the state a named fixture describes (tests and stories). */
export function buildUpgradeFixture(name: UpgradeFixtureName, make: (example: boolean) => MockApi, flags?: UpgradeFlags): { base: MockApi; up: MockUpgrade; flags: UpgradeFlags } {
  const f = fixtureUpgrade(name);
  const base = make(f.example);
  const fl = flags ?? f.flags;
  const up = createMockUpgrade(base, fl);
  applyUpgradeParams(up, base, parseUpgradeParams(`?kcup=${f.kcup}`));
  return { base, up, flags: fl };
}

export type { CardRef };
