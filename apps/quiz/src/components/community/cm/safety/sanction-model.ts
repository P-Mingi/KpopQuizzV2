// S22 mute and ban: the view model of every banner the fan sees when a sanction is active. Lanes B and C place the banners (the composer,
// the space page, the community page); they pass the `CmSanctionView` of `cm_viewer_state` and the label of the space. Pure.

import { ANIME_NAME, KPOP_DOMAIN } from '@/lib/community/site-names';
import { ruleLine } from '@/lib/community/rules-text';

import { formatDateTime, formatDay, formatTime, sameDay, wordsRemaining } from './time';

import type { CmSanctionView } from '@/lib/community/contract.types';

export type BannerKind = 'mute' | 'space_ban' | 'community_ban' | 'community_mute' | 'age_hold';

export interface SanctionCtx {
  /** "STAY space" (the label of the space, with the word "space" when it is a fandom space). Default "this space". */
  spaceLabel?: string | undefined;
  /** The clock (ms). Default: now. */
  now?: number | undefined;
  /** The time zone the times are written in. Default: the browser's own. */
  timeZone?: string | undefined;
}

export interface SanctionBannerModel {
  kind: BannerKind;
  permanent: boolean;
  /** The sentence is `lead + time.label + tail`, then `rule`, then `extra`. */
  lead: string;
  time: { iso: string; label: string; format: 'time' | 'datetime' | 'day' } | null;
  tail: string;
  /** "Rule R5: no fan wars." */
  rule: string | null;
  /** "You can still read posts." */
  extra: string | null;
  /** The whole text, for the screen reader and the tests. */
  text: string;
  noticeHref: string | null;
  /** "Appeal": the notice page with the form open. Only for a sanction of a space. */
  appealHref: string | null;
  /** "Play a quiz" next to a community suspension. */
  playQuiz: boolean;
  /** When the banner turns into the "ended" line by itself (ms since epoch), or null. */
  endsAtMs: number | null;
}

export const SEE_NOTICE = 'See the notice';
export const APPEAL = 'Appeal';
export const PLAY_A_QUIZ = 'Play a quiz';

const COMMUNITY_READ_ONLY = `Every space is read-only for you on ${KPOP_DOMAIN}, ${ANIME_NAME} and the hub. Quizzes and daily games still work.`;

export function bannerKind(view: Pick<CmSanctionView, 'scope' | 'kind'>): BannerKind {
  if (view.kind === 'age_hold') return 'age_hold';
  if (view.scope === 'community') return view.kind === 'ban' ? 'community_ban' : 'community_mute';
  return view.kind === 'ban' ? 'space_ban' : 'mute';
}

/** The banner of one active sanction. */
export function sanctionBanner(view: CmSanctionView, ctx: SanctionCtx = {}): SanctionBannerModel {
  const kind = bannerKind(view);
  const now = ctx.now ?? Date.now();
  const tz = ctx.timeZone;
  const space = ctx.spaceLabel ?? 'this space';
  const end = view.ends_at;
  const permanent = end === null && kind !== 'age_hold';

  const clock = (iso: string): NonNullable<SanctionBannerModel['time']> =>
    sameDay(iso, now, tz) ? { iso, label: formatTime(iso, tz), format: 'time' } : { iso, label: formatDateTime(iso, tz), format: 'datetime' };
  const dayOnly = (iso: string): NonNullable<SanctionBannerModel['time']> => ({ iso, label: formatDay(iso, tz), format: 'day' });
  const left = end ? ` (${wordsRemaining(Math.max(0, new Date(end).getTime() - now))}).` : '.';

  let lead = '';
  let time: SanctionBannerModel['time'] = null;
  let tail = '';
  let extra: string | null = null;
  switch (kind) {
    case 'mute':
      if (end) { lead = `You are muted in ${space} until `; time = clock(end); tail = left; } else lead = `You are muted in ${space}.`;
      break;
    case 'community_mute':
      if (end) { lead = 'You are muted in every space until '; time = clock(end); tail = left; } else lead = 'You are muted in every space.';
      break;
    case 'space_ban':
      if (end) { lead = `You cannot take part in ${space} until `; time = dayOnly(end); tail = '.'; } else lead = `You cannot take part in ${space}. This ban is permanent.`;
      extra = 'You can still read posts.';
      break;
    case 'community_ban':
      if (end) { lead = 'Your community access is suspended until '; time = dayOnly(end); tail = '.'; extra = COMMUNITY_READ_ONLY; }
      else { lead = 'Your community access is suspended. This is permanent.'; extra = 'You can appeal for 6 months from the notice.'; }
      break;
    case 'age_hold':
      lead = 'Your access to the community is paused while we check your age.';
      break;
  }

  const rule = kind === 'age_hold' ? null : ruleLine(view.rule);
  const noticeHref = view.notice_id && kind !== 'age_hold' ? `/community/notices/${view.notice_id}` : null;
  const text = [`${lead}${time?.label ?? ''}${tail}`, rule, extra].filter(Boolean).join(' ');
  return {
    kind,
    permanent,
    lead,
    time,
    tail,
    rule,
    extra,
    text,
    noticeHref,
    appealHref: noticeHref && view.scope === 'space' ? `${noticeHref}#appeal` : null,
    playQuiz: kind === 'community_ban' && end !== null,
    endsAtMs: end ? new Date(end).getTime() : null,
  };
}

/** The line that replaces a banner once a sanction was lifted early (state 5) or ran out while the page was open. */
export function liftedText(kind: BannerKind): string {
  switch (kind) {
    case 'mute':
    case 'community_mute':
      return 'Your mute was lifted.';
    case 'space_ban':
      return 'Your ban was lifted.';
    case 'community_ban':
      return 'Your community access is back.';
    case 'age_hold':
      return 'Your access is back.';
  }
}

/** The kick moment (state 4): the sanction lands while the fan is typing. */
export function kickText(kind: BannerKind): { title: string; body: string | null } {
  switch (kind) {
    case 'mute':
    case 'community_mute':
      return { title: 'You were muted by a moderator.', body: 'Your unsent text stays here, it is not sent. The composer turns into the muted line.' };
    case 'space_ban':
      return { title: 'You were banned from this space by a moderator.', body: 'Your unsent text stays here, it is not sent. You can still read posts.' };
    case 'community_ban':
      return { title: 'Your community access was suspended by a moderator.', body: 'Your unsent text stays here, it is not sent.' };
    case 'age_hold':
      return { title: 'Your access to the community is paused.', body: null };
  }
}

/** The most restrictive active sanction first: a community ban, a space ban, a community mute, a mute, an age hold. */
export function mostRestrictive(views: readonly CmSanctionView[], spaceId: number | null): CmSanctionView | null {
  const rank: Record<BannerKind, number> = { community_ban: 0, age_hold: 1, space_ban: 2, community_mute: 3, mute: 4 };
  const here = views.filter((v) => v.scope === 'community' || v.space_id === null || v.space_id === spaceId);
  return [...here].sort((a, b) => rank[bannerKind(a)] - rank[bannerKind(b)])[0] ?? null;
}
