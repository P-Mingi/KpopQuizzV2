// The view models of the owner console (boards S29 to S32, route /admin/community): tab list, labels, number and time formats, the legal
// moves of `cm_space_set_status`, the unlock gate cards, term list grouping and masking, escalation order, the reversal-rate coaching rule.
// Pure and node-testable: the components are thin renderers of these. No dash, no ellipsis, no emoji in any text. Lane D (CMD).

import { siteConfig } from '@/lib/site/registry';

import { labelOfSpace } from './space-name';

import { QUIET } from './quiet';
import { UNLOCK, capacityLimit, hubLoungeReady, reopenGoal } from './unlock';

import { RULES } from './filters/rules';
import { LIMITS } from './types';

import type { AutomodMode, AutomodOverview, CmFilterProposalView, CmAdminSpace, CmApplicationView, CmFilterTermRow, CmQueueItem, CmSiteFacts, CmStaffRowView } from './contract.types';
import type { FilterAction, FilterCategory, ReportReason, SiteId, SpaceStatus } from './types';
import type { UnlockGateRow } from './mod-client';

// ---------------------------------------------------------------------------------------------
// Tabs

export type TabId = 'spaces' | 'roles' | 'unlock' | 'filters' | 'escalations' | 'appeals' | 'sanctions' | 'stats' | 'gifs';

export const CONSOLE_TABS: ReadonlyArray<{ id: TabId; label: string; gifsOnly?: true }> = [
  { id: 'spaces', label: 'Spaces' },
  { id: 'roles', label: 'Roles' },
  { id: 'unlock', label: 'Unlock queue' },
  { id: 'filters', label: 'Filters' },
  { id: 'escalations', label: 'Escalations' },
  { id: 'appeals', label: 'Appeals' },
  { id: 'sanctions', label: 'Sanctions' },
  { id: 'stats', label: 'Stats' },
  { id: 'gifs', label: 'GIFs', gifsOnly: true },
];

/** The tabs the owner sees: GIFs only when the GIFs flag is on. */
export const visibleTabs = (gifsOn: boolean): ReadonlyArray<{ id: TabId; label: string }> => CONSOLE_TABS.filter((t) => !t.gifsOnly || gifsOn);

/** `?tab=` to a tab id: missing, unknown or a GIFs tab with the flag off all fall back to Spaces. */
export function parseTab(raw: string | string[] | undefined, gifsOn: boolean): TabId {
  const v = Array.isArray(raw) ? raw[0] : raw;
  return visibleTabs(gifsOn).find((t) => t.id === v)?.id ?? 'spaces';
}

export const tabHref = (id: TabId): string => (id === 'spaces' ? '/admin/community' : `/admin/community?tab=${id}`);

// ---------------------------------------------------------------------------------------------
// Sites, counts, times

export const SITE_NAME: Readonly<Record<SiteId, string>> = { kpop: siteConfig('kpop').domain, anime: siteConfig('anime').brand.name, hub: siteConfig('hub').domain };
export const SITE_ORDER: readonly SiteId[] = ['kpop', 'anime', 'hub'];

/** 1240 gives "1,240". */
export function formatCount(n: number): string {
  const s = String(Math.round(Math.abs(n)));
  return (n < 0 ? '-' : '') + s.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;
const pad = (n: number): string => String(n).padStart(2, '0');

/** "24 Nov, 18:40". `utc` is for the server and the tests; the browser passes nothing and reads its own time zone. */
export function formatWhen(iso: string, utc = false): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return utc ? `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}, ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}` : `${d.getDate()} ${MONTHS[d.getMonth()]}, ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** "24 Nov". */
export function formatDay(iso: string, utc = false): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return utc ? `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}` : `${d.getDate()} ${MONTHS[d.getMonth()]}`;
}

/** "18 min ago", "2 h ago", "1 day ago", "9 days ago". */
export function formatAge(iso: string, nowMs: number): string {
  const min = Math.max(0, Math.floor((nowMs - Date.parse(iso)) / 60_000));
  if (min < 1) return 'just now';
  if (min < 60) return `${min} min ago`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.floor(h / 24);
  return d === 1 ? '1 day ago' : `${d} days ago`;
}

/** "42 min left", "10 h left", "5 days left", "overdue by 3 h". */
export function formatLeft(dueIso: string, nowMs: number): string {
  const min = Math.round((Date.parse(dueIso) - nowMs) / 60_000);
  const abs = Math.abs(min);
  const t = abs < 60 ? `${abs} min` : abs < 48 * 60 ? `${Math.floor(abs / 60)} h` : `${Math.floor(abs / 1440)} days`;
  return min >= 0 ? `${t} left` : `overdue by ${t}`;
}

/** Days between two instants, rounded down, never negative. */
export const daysBetween = (fromIso: string, nowMs: number): number => Math.max(0, Math.floor((nowMs - Date.parse(fromIso)) / 86_400_000));

/** "BTS space" for a fandom space, the plain name for a Lounge. */
export const spaceTitle = (s: Pick<CmAdminSpace, 'name'> & { kind?: CmAdminSpace['kind']; fandom_name?: string | null }): string => labelOfSpace(s);

/** Up to 3 letters for the colour initials: "Stray Kids" gives "SK", "BTS" gives "BTS". */
export function initials(name: string): string {
  const w = name.replace(/\bspace\b/i, '').trim().split(/\s+/).filter(Boolean);
  if (w.length === 0) return '?';
  if (w.length === 1) return w[0]!.slice(0, 3).toUpperCase();
  return w.slice(0, 3).map((x) => x[0]).join('').toUpperCase();
}

// ---------------------------------------------------------------------------------------------
// Spaces (S29)

export const STATUS_LABEL: Readonly<Record<SpaceStatus, string>> = { planned: 'Planned', open: 'Open', resting: 'Resting', closed: 'Closed' };

/** The legal moves of cm_space_set_status (CONTRACT.md): planned to open or closed, open to resting or closed, resting to open or closed. */
export function legalMoves(status: SpaceStatus): readonly SpaceStatus[] {
  switch (status) {
    case 'planned': return ['open', 'closed'];
    case 'open': return ['resting', 'closed'];
    case 'resting': return ['open', 'closed'];
    default: return [];
  }
}
export const isLegalMove = (from: SpaceStatus, to: SpaceStatus): boolean => legalMoves(from).includes(to);

export type SpaceActionId = 'open' | 'rest' | 'reopen' | 'close' | 'access' | 'invite';
export interface SpaceActionView { id: SpaceActionId; label: string; disabled: boolean; /** The reason shown as a tooltip and a note. */ why: string | null; move: SpaceStatus | null }

/** Moderators a space needs besides the owner before it opens: 2 for a fandom space and the hub Lounge, 1 for a site Lounge. */
export const moderatorsNeeded = (s: Pick<CmAdminSpace, 'kind' | 'site_id'>): number => (s.kind === 'lounge' && s.site_id !== 'hub' ? UNLOCK.moderatorsLounge : UNLOCK.moderatorsFandom);

/**
 * Row actions follow the status (callout b): planned (Open, Set access), open (Rest, Close, Set access), resting (Reopen, Close). A Lounge never rests.
 * `ownerOpensFree` (CM-9, LC03-open-gate): the owner opens every space by hand with or without volunteers, so Open is no longer held back by the moderator count.
 * The hub Lounge still waits for its own rule (`hubReady`).
 */
export function spaceActions(s: CmAdminSpace, hubReady = false, ownerOpensFree = false): SpaceActionView[] {
  const out: SpaceActionView[] = [];
  const act = (id: SpaceActionId, label: string, move: SpaceStatus | null, why: string | null = null): void => {
    out.push({ id, label, disabled: why !== null, why, move });
  };
  if (s.status === 'planned') {
    let why: string | null = null;
    if (s.kind === 'lounge' && s.site_id === 'hub' && !hubReady) why = 'Unlock rule not met';
    else if (!ownerOpensFree && s.staff < moderatorsNeeded(s)) why = s.kind === 'fandom' || s.site_id === 'hub' ? 'Needs 2 moderators and a welcome line' : 'Needs 1 moderator and a welcome line';
    act('open', 'Open', 'open', why);
  }
  if (s.status === 'open' && s.kind !== 'lounge') act('rest', 'Rest', 'resting');
  if (s.status === 'resting') act('reopen', 'Reopen', 'open');
  if (s.status === 'open' || s.status === 'resting') act('close', 'Close', 'closed');
  if (s.status === 'planned' || s.status === 'open') act('access', 'Set access', null);
  if (s.access === 'invite' && s.status !== 'closed') act('invite', 'Invite code', null);
  return out;
}

export const accessLabel = (a: 'invite' | 'open'): string => (a === 'open' ? 'Open' : 'Invite');

/** The quiet column: "Never rests" for a Lounge, windows for an open fandom space, a dot for a planned one. */
export function quietLabel(s: Pick<CmAdminSpace, 'kind' | 'status' | 'quiet_windows'>): string {
  if (s.kind === 'lounge') return 'Never rests';
  if (s.status !== 'open') return '·';
  return s.quiet_windows === 2 ? 'Quiet twice' : s.quiet_windows === 1 ? 'Quiet once' : 'No';
}

/** Spaces the owner is asked to rest: an open fandom space quiet for two windows in a row (plan 5.3). Lounges never rest. */
export const restProposals = (spaces: readonly CmAdminSpace[]): CmAdminSpace[] => spaces.filter((s) => s.kind === 'fandom' && s.status === 'open' && s.quiet_windows === 2);

/** The two 28-day windows behind a proposal, ending the day before `nowMs`: "28 Sep to 25 Oct and 26 Oct to 22 Nov". */
export function quietWindowsText(nowMs: number): string {
  const day = 86_400_000;
  const end2 = nowMs - day;
  const start2 = end2 - (QUIET.windowDays - 1) * day;
  const end1 = start2 - day;
  const start1 = end1 - (QUIET.windowDays - 1) * day;
  const f = (ms: number): string => formatDay(new Date(ms).toISOString(), true);
  return `${f(start1)} to ${f(end1)} and ${f(start2)} to ${f(end2)}`;
}

export const QUIET_RULE_TEXT = `Quiet means under ${QUIET.minActivity} messages, posts and comments, or under ${QUIET.minPosters} distinct posters.`;

export function restBanner(space: Pick<CmAdminSpace, 'name'>): string {
  return `This space is resting. Talk about ${space.name} in the K-pop Lounge.`;
}

export interface ConfirmView { title: string; body: string; confirm: string; lines: string[] }

export function spaceConfirm(kind: 'open' | 'rest' | 'reopen' | 'close', s: Pick<CmAdminSpace, 'name' | 'kind' | 'site_id'>): ConfirmView {
  const title = spaceTitle({ name: s.name, kind: s.kind });
  const site = s.site_id === 'anime' ? 'anime' : 'kpop';
  switch (kind) {
    case 'rest':
      return { title: `Rest ${title}?`, body: `Chat closes, the board turns read-only, members and staff keep their place. Nothing is deleted. Reopen goal: ${reopenGoal(site)} votes.`, confirm: 'Rest', lines: [] };
    case 'reopen':
      return { title: `Reopen ${title}?`, body: 'Chat opens again and the board accepts posts. Members and staff are still in place.', confirm: 'Reopen', lines: [] };
    case 'close':
      return { title: `Close ${title}?`, body: 'The space leaves the public list. Staff and members lose access. Closing is final. A closed space cannot reopen.', confirm: 'Close', lines: [] };
    default:
      return { title: `Open ${title}?`, body: 'Opening needs the space checklist green. The fans who asked are told.', confirm: 'Open', lines: [] };
  }
}

/** Slug rule shown as the user types: the server has the final word (slug_invalid, slug_taken, slug_reserved). */
export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export function slugProblem(slug: string): string | null {
  if (slug.length < 2 || slug.length > 60 || !SLUG_PATTERN.test(slug)) return 'Use 2 to 60 letters, digits or hyphens.';
  return null;
}
export function slugFromName(name: string): string {
  return name
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
}
export const isHexColour = (c: string): boolean => /^#[0-9a-fA-F]{6}$/.test(c);

export interface ChecklistItem { id: 'mods' | 'twostep' | 'rules' | 'welcome'; label: string; value: string; ok: boolean; /** Not measured: shown, but never blocks Open. */ info?: true }

/** Step 5 of the wizard: Open needs the moderators and the welcome line. Two-step status per staff member is not in the route data. */
export function wizardChecklist(a: { kind: 'fandom' | 'lounge'; site: SiteId; staffChosen: number; welcome: string; rulesExtra: number }): ChecklistItem[] {
  const needed = a.kind === 'lounge' && a.site !== 'hub' ? UNLOCK.moderatorsLounge : UNLOCK.moderatorsFandom;
  return [
    { id: 'mods', label: needed === 1 ? '1 moderator besides the owner' : `${needed} moderators besides the owner`, value: `${a.staffChosen} of ${needed}`, ok: a.staffChosen >= needed },
    { id: 'twostep', label: 'Two-step sign-in on for every staff member', value: 'checked at sign-in', ok: true, info: true },
    { id: 'rules', label: 'Rules R1 to R10 and space rules', value: `10 + ${a.rulesExtra}`, ok: true },
    { id: 'welcome', label: 'Welcome line', value: a.welcome.trim() ? 'set' : 'empty', ok: a.welcome.trim().length > 0 },
  ];
}
export const checklistReady = (c: readonly ChecklistItem[]): boolean => c.every((x) => x.ok);
export function checklistMissing(c: readonly ChecklistItem[]): string {
  const m = c.filter((x) => !x.ok).map((x) => (x.id === 'mods' ? `${x.label.split(' besides')[0]} (${x.value})` : x.id === 'welcome' ? 'a welcome line' : x.label));
  return m.length ? `Open needs: ${m.join(', ')}.` : '';
}

// ---------------------------------------------------------------------------------------------
// Unlock queue (S31)

export interface GateCard { id: 'D' | 'T' | 'S' | 'C'; label: string; met: boolean; /** Plays not connected: neither met nor failed. */ unknown: boolean; na?: boolean; value: string; sub: string; aria: string }

const GATE_LABEL = { D: 'Demand', T: 'Traffic', S: 'Supply', C: 'Capacity' } as const;

/** The four gates of one request as the board draws them. `playsKnown` is false while the plays query is not wired to the route. */
export function gateCards(row: UnlockGateRow, playsKnown: boolean): GateCard[] {
  return row.gates.map((g): GateCard => {
    let value = g.text;
    let sub = '';
    let unknown = false;
    if (g.id === 'D') {
      const m = /^Votes: (\d+) of (\d+), (\d+) of (\d+) active in 14 days$/.exec(g.text);
      value = m ? `Votes: ${m[1]} of ${m[2]}` : g.text;
      sub = m ? `Active 14 d: ${m[3]} of ${m[4]}` : '';
    } else if (g.id === 'T') {
      unknown = !playsKnown;
      value = playsKnown ? `Plays: ${formatCount(g.value)}` : 'Plays: not connected yet';
      sub = `of ${formatCount(g.needed)} in 90 days`;
    } else if (g.id === 'S') {
      value = `Mods: ${g.value} of ${g.needed}`;
      sub = 'trained, two-step';
    } else {
      value = `${g.ok ? 'Room' : 'No room'}: ${g.value} of ${g.needed}`;
      sub = 'open fandom spaces';
    }
    const met = unknown ? false : g.ok;
    return { id: g.id, label: GATE_LABEL[g.id], met, unknown, value, sub, aria: `${GATE_LABEL[g.id]} ${unknown ? 'unknown' : met ? 'met' : 'not yet'}: ${value}, ${sub}` };
  });
}

export interface UnlockRowView { target: string; name: string; initials: string; ready: boolean; /** The three other gates are green but plays are not connected. */ playsPending: boolean; waitingForRoom: boolean; toGo: string; cards: GateCard[] }

/** Ready = all four gates met, plays known. Waiting for room = the three other gates are green and Capacity is the only grey one. */
export function unlockRow(row: UnlockGateRow, playsKnown: boolean): UnlockRowView {
  const cards = gateCards(row, playsKnown);
  const left = cards.filter((c) => !c.met).length;
  const others = cards.filter((c) => c.id !== 'C' && c.id !== 'T');
  const othersOk = others.every((c) => c.met);
  const cap = cards.find((c) => c.id === 'C');
  const ready = cards.every((c) => c.met);
  return {
    target: row.target,
    name: row.name,
    initials: initials(row.name),
    ready,
    playsPending: !playsKnown && othersOk && !!cap?.met,
    waitingForRoom: playsKnown && othersOk && cards.find((c) => c.id === 'T')?.met === true && cap?.met === false,
    toGo: left === 0 ? 'Ready' : left === 1 ? '1 gate to go' : `${left} gates to go`,
    cards,
  };
}

/** Ready rows first, then the closest to ready, then by name. */
export function sortUnlockRows(rows: readonly UnlockRowView[]): UnlockRowView[] {
  return [...rows].sort((a, b) => Number(b.ready) - Number(a.ready) || a.cards.filter((c) => !c.met).length - b.cards.filter((c) => !c.met).length || a.name.localeCompare(b.name));
}

/** "Open fandom spaces 2 of 3 (WAP 27: next slot at 50)". */
export function capacityText(f: Pick<CmSiteFacts, 'open_fandom_spaces' | 'wap_mean_2w'>): { text: string; room: boolean } {
  const cap = capacityLimit(f.wap_mean_2w);
  const wap = Math.round(f.wap_mean_2w);
  const next = (Math.floor(Math.max(0, f.wap_mean_2w) / UNLOCK.capacityPerWap) + 1) * UNLOCK.capacityPerWap;
  return { text: `Open fandom spaces ${f.open_fandom_spaces} of ${cap} (WAP ${wap}: next slot at ${next})`, room: f.open_fandom_spaces < cap };
}

export function unlockSummary(readyCount: number, proposals: number): string {
  return `${readyCount ? `${readyCount} ${readyCount === 1 ? 'space' : 'spaces'} ready to open` : 'Nothing is ready to open'} · ${proposals ? `${proposals} rest ${proposals === 1 ? 'proposal' : 'proposals'}` : 'No rest proposals'}`;
}

/** The sentence under a site header when nothing is ready (state 2). */
export function nothingReadyText(rows: readonly UnlockRowView[]): { head: string; line: string } {
  const closest = [...rows].sort((a, b) => a.cards.filter((c) => !c.met).length - b.cards.filter((c) => !c.met).length)[0];
  const head = 'Nothing is ready to open this week.';
  if (!closest) return { head, line: 'Every request stays in its site list with its gates.' };
  const left = closest.cards.filter((c) => !c.met).map((c) => c.label);
  return { head, line: `Every request stays in its site list with its gates. The closest one is ${closest.name}: ${left.length} ${left.length === 1 ? 'gate' : 'gates'} to go (${left.join(', ')}).` };
}

export function openUnlockConfirm(name: string, voters: number): ConfirmView {
  return {
    title: `Open ${name} space?`,
    body: 'All four gates are green. Opening runs the space checklist first:',
    confirm: `Open ${name} space`,
    lines: ['2 moderators ready, two-step sign-in on', 'Rules and welcome line set', 'Posts board and #general preset', `The ${voters} fans who asked get: "${name} space is open. You asked for it."`],
  };
}

export function restUnlockConfirm(space: Pick<CmAdminSpace, 'name' | 'site_id'>): ConfirmView {
  const site = space.site_id === 'anime' ? 'anime' : 'kpop';
  return {
    title: `Rest ${spaceTitle(space)}?`,
    body: restBanner(space),
    confirm: `Rest ${spaceTitle(space)}`,
    lines: ['Chat closes and the board turns read-only.', 'Members keep their membership. Staff keep their role, inactive.', `The request board shows a reopen goal of ${reopenGoal(site)} votes (60% of ${UNLOCK[site].voters}).`, 'Nothing is deleted.'],
  };
}

/** The Staff column (CM-9): the count, or "No moderator yet" for a space nobody moderates. A closed space takes no new moderator. */
export function staffCell(s: Pick<CmAdminSpace, 'staff' | 'status'>): { text: string; none: boolean; canAdd: boolean } {
  return { text: s.staff > 0 ? String(s.staff) : 'No moderator yet', none: s.staff <= 0, canAdd: s.status !== 'closed' };
}

/** What the owner reads when naming a moderator fails. No age and no reason that could reveal one: eligibility is one plain sentence. */
export function moderatorFailText(code: string): string | null {
  switch (code) {
    case 'not_found': return 'No fan has that handle.';
    case 'not_onboarded': return 'This fan has not set up the community yet.';
    case 'no_stamp': return 'This fan has not joined this site yet.';
    case 'team_account': return 'A Team account cannot be a moderator.';
    case 'not_eligible': return 'This fan cannot be a moderator of this space.';
    case 'forbidden': return 'You cannot do this.';
    default: return null;
  }
}

export const toastText = {
  moderator: (handle: string, name: string): string => `@${handle} is now a moderator of ${name}. Their 30 days of probation start now.`,
  opened: (name: string, voters: number): string => `${name} space is open. The ${voters} fans who asked get a notification.`,
  rested: (name: string): string => `${name} space is resting. Nothing was deleted.`,
  dismissed: 'Proposal dismissed. We ask again after the next quiet window.',
} as const;

/** Bunnyverse Lounge card (rule 5.2): both Lounges at WAP 40+ for 2 weeks, or 50+ hub votes with 2 moderators. */
export function hubLoungeCard(i: { kpop: CmSiteFacts | null; anime: CmSiteFacts | null; hubVotes: number; hubMods: number; name?: string }): { ready: boolean; by: 'activity' | 'votes' | null; cards: GateCard[]; name: string } {
  const pair = (f: CmSiteFacts | null): [number, number] => {
    const l = f?.lounge_wap[0];
    return [l?.wap_w1 ?? 0, l?.wap_w2 ?? 0];
  };
  const k = pair(i.kpop);
  const a = pair(i.anime);
  const r = hubLoungeReady({ kpopLoungeWap: k, animeLoungeWap: a, hubVotes: i.hubVotes, moderators: i.hubMods });
  const busy = [k, a].every((w) => w.every((x) => x >= UNLOCK.hubLoungeWap));
  const cards: GateCard[] = [
    { id: 'D', label: 'Lounges busy', met: busy, unknown: false, value: `WAP ${k[0]} and ${a[0]}`, sub: `need ${UNLOCK.hubLoungeWap}+ each, ${UNLOCK.hubLoungeWeeks} weeks`, aria: '' },
    { id: 'T', label: 'Or hub votes', met: i.hubVotes >= UNLOCK.hubLoungeVotes, unknown: false, value: `Votes: ${i.hubVotes} of ${UNLOCK.hubLoungeVotes}`, sub: 'the second path', aria: '' },
    { id: 'S', label: 'Supply', met: i.hubMods >= UNLOCK.hubLoungeModerators, unknown: false, value: `Mods: ${i.hubMods} of ${UNLOCK.hubLoungeModerators}`, sub: 'needed with the votes', aria: '' },
    { id: 'C', label: 'Capacity', met: true, unknown: false, na: true, value: 'Not counted', sub: 'Lounges sit outside', aria: '' },
  ];
  for (const c of cards) c.aria = `${c.label} ${c.na ? '' : c.met ? 'met' : 'not yet'}: ${c.value}, ${c.sub}`.replace('  ', ' ');
  return { ready: r.ready, by: r.by, cards, name: i.name ?? 'Bunnyverse Lounge' };
}

// ---------------------------------------------------------------------------------------------
// Roles (S30)

export const ROLE_LABEL: Readonly<Record<CmStaffRowView['role'], string>> = {
  owner: 'Owner', global_admin: 'Global admin', space_admin: 'Space admin', moderator: 'Moderator', probation: 'Moderator, probation', system: 'System',
};

/** Coaching threshold of the reversal rate (plan 6.6 and 13.3). */
export const COACHING_ABOVE = 0.2;
/** A per-moderator reversal rate shows from this many decided appeals; below it the wording replaces it. */
export const REVERSAL_FLOOR = 5;

export interface ReversalView { shown: boolean; text: string; coaching: boolean; percent: number | null }

/**
 * "1 of 9 reversed (11%)" from 5 decided appeals, else "Shown from 5 appeals (2 so far)". Coaching above 20%, only when shown. R-D-31: both numbers are counts the
 * staff row holds (`appeals_reversed` of `appeals_against`, the decided appeals against the fan's own decisions), never a rate times another set.
 */
export function reversalView(reversed: number, against: number): ReversalView {
  if (against < REVERSAL_FLOOR) return { shown: false, text: `Shown from ${REVERSAL_FLOOR} appeals (${against} so far)`, coaching: false, percent: null };
  const rate = reversed / against;
  const percent = Math.round(rate * 100);
  return { shown: true, text: `${reversed} of ${against} reversed (${percent}%)`, coaching: rate > COACHING_ABOVE, percent };
}
/** The two counts of a staff row (R-D-31); a row without them (an older answer) counts nothing rather than guessing from the rate. */
export const reversalCounts = (s: Pick<CmStaffRowView, 'appeals_against' | 'appeals_reversed'>): { against: number; reversed: number } => ({ against: s.appeals_against ?? 0, reversed: s.appeals_reversed ?? 0 });

/** The sum over staff rows for the Appeals card and the Stats KPI: the decided appeals against staff decisions, and the reversed ones (R-D-31 counts). */
export function reversalTotals(staff: readonly Pick<CmStaffRowView, 'appeals_against' | 'appeals_reversed'>[]): { decided: number; reversed: number } {
  let decided = 0;
  let reversed = 0;
  for (const s of staff) {
    const c = reversalCounts(s);
    decided += c.against;
    reversed += c.reversed;
  }
  return { decided, reversed };
}

/** Make space admin: a moderator out of probation with 30+ days (probation ended), 50+ actions and a shown reversal rate under 20% (the rate the Roles table shows). */
export function canMakeSpaceAdmin(s: Pick<CmStaffRowView, 'role' | 'actions_30d' | 'appeals_against' | 'appeals_reversed'>): boolean {
  if (s.role !== 'moderator') return false;
  if (s.actions_30d < 50) return false;
  const c = reversalCounts(s);
  if (c.against >= REVERSAL_FLOOR && c.reversed / c.against >= COACHING_ABOVE) return false;
  return true;
}

/** Revoke applies to a moderator or space admin of one space; owner and global admin have their own place. */
export const canRevoke = (s: Pick<CmStaffRowView, 'role' | 'space_id'>): boolean => s.space_id !== null && (s.role === 'moderator' || s.role === 'probation' || s.role === 'space_admin');

/** Staff on probation whose review falls within 7 days (or is past): "Probation review due: @teo_army, day 30 on 15 Dec." */
export function probationDue(staff: readonly CmStaffRowView[], nowMs: number): CmStaffRowView[] {
  return staff.filter((s) => s.probation_until !== null && Date.parse(s.probation_until) - nowMs <= 7 * 86_400_000);
}
/** One banner per staff member (fidelity review S30): the rows of one fan on probation in several spaces are one group, the earliest day 30 first. */
export function probationGroups(rows: readonly CmStaffRowView[]): Array<{ user: CmStaffRowView['user']; rows: CmStaffRowView[] }> {
  const by = new Map<string, CmStaffRowView[]>();
  for (const r of rows) by.set(r.user.id, [...(by.get(r.user.id) ?? []), r]);
  return [...by.values()].map((g) => {
    const sorted = [...g].sort((a, b) => Date.parse(a.probation_until ?? '') - Date.parse(b.probation_until ?? ''));
    return { user: sorted[0]!.user, rows: sorted };
  });
}
export const probationLine = (s: CmStaffRowView): string => `Probation review due: @${s.user.handle}, day 30 on ${formatDay(s.probation_until ?? '')}.`;
/** The banner of board S30 state 1: the line, then (when the fan is on probation in several spaces) the count, then the three choices. */
export const probationBannerText = (s: CmStaffRowView, spaces: number): string => `${probationLine(s)}${spaces > 1 ? ` In ${spaces} spaces.` : ''} Confirm, extend 30 days once, or end.`;
/**
 * The counts of the review panel (board S30 state 3): "12 actions in 30 days, 2 appeals decided, 0 reversed". cm_staff_list counts these per USER (no space filter), so the rows
 * of a fan on probation in several spaces carry the same three numbers: they are read from one row, never added up. R-D-31: "appeals decided" is the decided appeals against the
 * fan's own decisions (`appeals_against`) and "reversed" how many of them were reversed (`appeals_reversed`), the same two counts as the Roles table's "N of M reversed";
 * `appeals_decided` (the appeals the fan judged) is another set, and a moderator on probation judges none.
 */
export function probationCounts(rows: readonly CmStaffRowView[]): { actions: number; decided: number; reversed: number } {
  const r = rows[0];
  if (!r) return { actions: 0, decided: 0, reversed: 0 };
  const c = reversalCounts(r);
  return { actions: r.actions_30d, decided: c.against, reversed: c.reversed };
}

export const APPLICATION_STATUS_LABEL = { submitted: 'Submitted', interview: 'Interview', accepted: 'Accepted', declined: 'Declined', withdrawn: 'Withdrawn' } as const;

/** Applications the owner still acts on, newest decision need first: submitted, then interview, then accepted not yet appointed. */
export function sortApplications<T extends Pick<CmApplicationView, 'status' | 'created_at'>>(a: readonly T[]): T[] {
  const order: Record<string, number> = { submitted: 0, interview: 1, accepted: 2, declined: 3, withdrawn: 4 };
  return [...a].sort((x, y) => (order[x.status] ?? 9) - (order[y.status] ?? 9) || Date.parse(y.created_at) - Date.parse(x.created_at));
}

/** Answers are stored as a JSON object: each key becomes a short question label, each value a string. */
export function answerRows(answers: Record<string, unknown>): Array<{ q: string; a: string }> {
  return Object.entries(answers)
    .filter(([, v]) => v !== null && v !== undefined && String(v).trim() !== '')
    .map(([k, v]) => ({ q: k.replace(/[_-]+/g, ' ').replace(/^./, (c) => c.toUpperCase()), a: typeof v === 'string' ? v : JSON.stringify(v) }));
}

/** The target of an application (a slug or a name) to a space of the same site. */
export function spaceForTarget<T extends Pick<CmAdminSpace, 'slug' | 'name' | 'site_id'>>(spaces: readonly T[], site: SiteId, target: string): T | null {
  const t = target.trim().toLowerCase();
  return spaces.find((s) => s.site_id === site && (s.slug.toLowerCase() === t || s.name.toLowerCase() === t || `${s.name} space`.toLowerCase() === t)) ?? null;
}

// ---------------------------------------------------------------------------------------------
// Filters (S32)

export interface CategoryMeta { id: FilterCategory; label: string; rule: string; action: FilterAction; near: boolean; queue: string; desc: string; /** Terms hidden until "Show terms". */ hidden: boolean; empty?: string }

export const CATEGORIES: readonly CategoryMeta[] = [
  { id: 'abuse', label: 'Abuse', rule: 'R1', action: 'block', near: false, queue: 'Queue: none', hidden: true, desc: 'The 175 verse_banned_terms plus our own. Whole words, disguises normalised. Refused, nothing stored, counted in cm_filter_hits.' },
  { id: 'sexual_idol', label: 'Sexual about idols', rule: 'R4', action: 'block', near: true, queue: 'Queue: none', hidden: false, desc: 'Blocked when it appears within 8 tokens of an idol or character name of the space.' },
  { id: 'private_life', label: 'Private life', rule: 'R2', action: 'hold', near: true, queue: 'Queue: P2', hidden: false, desc: 'Fires only within 8 tokens of a member, character or group name of the space. The author sees the message as held; staff decide.' },
  { id: 'sasaeng', label: 'Sasaeng', rule: 'R3', action: 'hold', near: true, queue: 'Queue: P0', hidden: false, desc: 'Near a name, plus any flight-number or plate-like pattern near a name. P0: email to you and on-call staff.' },
  { id: 'contact', label: 'Contact details', rule: 'R6', action: 'block', near: false, queue: '3 hits in 24 h: P1', hidden: false, desc: 'Blocked for everyone, staff too. Email and phone patterns are built into contact.ts.' },
  { id: 'self_harm', label: 'Self-harm care', rule: 'No rule', action: 'care', near: false, queue: 'Queue: P0', hidden: true, desc: 'Published. The author gets the private care card with help resources, staff get a P0 flag.' },
  { id: 'lyrics', label: 'Lyrics', rule: 'R7', action: 'flag', near: false, queue: 'Queue: P3', hidden: false, desc: 'A heuristic, not a word list: 4+ short lines in a row that match a song title of the space. Published, then flagged.', empty: 'No terms here. Lyrics are found by the heuristic, so this list stays empty.' },
  { id: 'spam', label: 'Spam', rule: 'R9', action: 'block', near: false, queue: 'Repeat: P2', hidden: false, desc: 'Plus built-in checks: duplicates in 60 s, 3+ links, 70%+ capitals over 20 characters, runs of 10+ characters, mention floods.' },
];
export const categoryMeta = (id: FilterCategory): CategoryMeta => CATEGORIES.find((c) => c.id === id) ?? CATEGORIES[2]!;

export const LANG_LABEL: Readonly<Record<CmFilterTermRow['lang'], string>> = { en: 'EN', fr: 'FR', es: 'ES', id: 'ID', pt: 'PT', ko: 'KO' };
export const LANGS: ReadonlyArray<CmFilterTermRow['lang']> = ['en', 'fr', 'es', 'id', 'pt', 'ko'];

/** Terms grouped by category, counts included. A category with no row still exists with 0. */
export function groupTerms(terms: readonly CmFilterTermRow[]): Record<FilterCategory, CmFilterTermRow[]> {
  const out = Object.fromEntries(CATEGORIES.map((c) => [c.id, [] as CmFilterTermRow[]])) as Record<FilterCategory, CmFilterTermRow[]>;
  for (const t of terms) out[t.category]?.push(t);
  for (const k of Object.keys(out) as FilterCategory[]) out[k].sort((a, b) => a.term.localeCompare(b.term));
  return out;
}

/** Abuse and self-harm terms read "Hidden term" until the owner presses Show terms. */
export function maskTerm(category: FilterCategory, term: string, revealed: boolean): string {
  return categoryMeta(category).hidden && !revealed ? 'Hidden term' : term;
}

export const TERM_ROWS_SHOWN = 50;
export const termFoot = (shown: number, total: number): string => (total === 0 ? '' : `Showing ${shown} of ${total} terms`);

export const TEST_RESULT_TEXT = {
  header: (sentence: string): string => `Result for "${sentence}"`,
  pass: 'Nothing matched. Published.',
} as const;

/** "hold · private_life · near a member name" for the result head. */
export function testHead(r: { verdict: string; category: string | null; rule: string | null }, nearName: boolean): string {
  return [r.verdict, r.category ?? 'no category', ...(nearName ? ['near a member name'] : [])].join(' · ');
}

/** [member] in a quick sentence stands for a name of the chosen space: the space's own name is a group name the proximity rule knows. */
export const fillMember = (sentence: string, spaceName: string): string => sentence.replace(/\[member\]/gi, spaceName.replace(/\s+space$/i, ''));

export const QUICK_SENTENCES: readonly string[] = ['Is [member] dating someone?', 'This dating sim quiz is hard', 'Which hotel is [member] in tonight?', 'add me on insta', 'https://example-shop.com/sale', 'The MANIAC stage was incredible.'];

export const OUTCOMES = [
  { id: 'action_taken', label: 'Action taken, nothing more to do' },
  { id: 'no_action', label: 'No action needed' },
  { id: 'authorities', label: 'Reported to the authorities (PHAROS), legal hold on' },
] as const;
export type OutcomeId = (typeof OUTCOMES)[number]['id'];

// ---------------------------------------------------------------------------------------------
// Escalations and appeals

export const PRIORITY_LABEL = ['P0', 'P1', 'P2', 'P3'] as const;

/** P0 first, then age (oldest first). Does not mutate. */
export function sortEscalations<T extends Pick<CmQueueItem, 'priority' | 'created_at'>>(items: readonly T[]): T[] {
  return [...items].sort((a, b) => a.priority - b.priority || Date.parse(a.created_at) - Date.parse(b.created_at));
}

/** A threat to life or a minor at risk: the Resolve sheet then offers the authorities report. A P0 item always may. */
export function threatToLife(item: Pick<CmQueueItem, 'priority' | 'reasons'>): boolean {
  const r: readonly ReportReason[] = item.reasons;
  return item.priority === 0 || r.includes('self_harm') || r.includes('minor_risk') || r.includes('illegal');
}
export const outcomesFor = (item: Pick<CmQueueItem, 'priority' | 'reasons'>): ReadonlyArray<(typeof OUTCOMES)[number]> => OUTCOMES.filter((o) => o.id !== 'authorities' || threatToLife(item));

/** "P0 · 42 min left", for a P3 appeal "Appeal · 5 days left". */
export function slaText(item: Pick<CmQueueItem, 'priority' | 'sla_due_at' | 'source'>, nowMs: number): string {
  return `${item.source === 'appeals' ? 'Appeal' : PRIORITY_LABEL[item.priority]} · ${formatLeft(item.sla_due_at, nowMs)}`;
}

export const NOTE_MAX = 500;
export const noteProblem = (note: string): string | null => (note.trim().length === 0 ? 'Write a short note for the log.' : note.length > NOTE_MAX ? 'That is too long.' : null);

export function reversalSummaryText(totals: { decided: number; reversed: number }, nowMs: number): { head: string; sub: string; coaching: boolean } {
  const month = new Date(nowMs).toLocaleString('en-GB', { month: 'long', timeZone: 'UTC' });
  if (totals.decided < REVERSAL_FLOOR) return { head: `Reversal rate, ${month}: shown from ${REVERSAL_FLOOR} decided appeals (${totals.decided} so far)`, sub: reversalSubText(), coaching: false };
  const p = Math.round((totals.reversed / totals.decided) * 100);
  return { head: `Reversal rate, ${month}: ${totals.reversed} of ${totals.decided} decided (${p}%)`, sub: reversalSubText(), coaching: totals.reversed / totals.decided > COACHING_ABOVE };
}
const reversalSubText = (): string => `Reviewed monthly. A moderator above ${COACHING_ABOVE * 100}% gets coaching. Per moderator it shows from ${REVERSAL_FLOOR} decided appeals.`;

// ---------------------------------------------------------------------------------------------
// Sanctions

export const SANCTION_KIND_LABEL = { mute: 'Mute', ban: 'Ban', age_hold: 'Age hold' } as const;

/** The action that lifts one sanction through cm_mod_act: a community sanction takes `lift`, a space mute or ban its own undo. */
export function liftAction(s: { scope: 'space' | 'community'; kind: 'mute' | 'ban' | 'age_hold' }): 'lift' | 'unmute' | 'unban' {
  if (s.scope === 'community') return 'lift';
  return s.kind === 'mute' ? 'unmute' : s.kind === 'ban' ? 'unban' : 'lift';
}

export const endsText = (endsAt: string | null): string => (endsAt === null ? 'Permanent' : `Until ${formatWhen(endsAt)}`);

export function removeTermBody(meta: Pick<CategoryMeta, 'near' | 'action'>): string {
  const first = meta.action === 'care' ? 'New messages with this word will no longer show the care card.' : meta.near ? 'New messages with this word near a name will be published.' : 'New messages with this word will be published.';
  return `${first} Items already held stay in the queue. Logged as filter_update.`;
}

/** Test a sentence: the space picker label. A Lounge reads every group of its site. */
export const testSpaceLabel = (s: Pick<CmAdminSpace, 'name' | 'kind'>): string => (s.kind === 'lounge' ? `${s.name} (every group of the site)` : spaceTitle(s));

export const SITE_CHOICE: ReadonlyArray<{ id: SiteId | 'all'; label: string }> = [{ id: 'all', label: 'Every site' }, { id: 'kpop', label: SITE_NAME.kpop }, { id: 'anime', label: SITE_NAME.anime }, { id: 'hub', label: SITE_NAME.hub }];
export const linkSiteLabel = (site: SiteId | null): string => (site === null ? 'Every site' : SITE_NAME[site]);

/** "@lucie_stay proposes "airport photos" for Sasaeng, hold, only near a name" / "@dawoon proposes namu.wiki for kpopquiz.org: "Korean wiki."" (S32 strip). */
export function proposalLine(p: CmFilterProposalView): string {
  const who = `@${p.by.replace(/^@/, '')}`;
  if (p.kind === 'link') {
    const where = p.site ? siteConfig(p.site).domain : 'every site';
    return `${who} proposes ${p.domain ?? ''} for ${where}${p.note ? `: "${p.note}"` : ''}`;
  }
  const cat = p.category ? categoryMeta(p.category).label : '';
  return `${who} proposes "${p.term ?? ''}" for ${cat}, ${p.action ?? ''}${p.near_name ? ', only near a name' : ''}${p.note ? `: "${p.note}"` : ''}`;
}

// ---------------------------------------------------------------------------------------------
// AUTOMOD-1: the rules of the engine with their mode and their 7-day count (Filters tab, owner and global admin).

export const AUTOMOD_MODES: ReadonlyArray<{ id: AutomodMode; label: string; help: string }> = [
  { id: 'on', label: 'On', help: 'The rule acts: it blocks, holds or flags.' },
  { id: 'shadow', label: 'Shadow', help: 'The rule only writes to the decision log. Nothing changes for the fan.' },
  { id: 'off', label: 'Off', help: 'The rule does nothing and writes nothing.' },
];

export interface AutomodRuleRow {
  id: string;
  category: string;
  version: number;
  defaultMode: AutomodMode;
  /** The mode now: the stored one, else the default of the code. */
  mode: AutomodMode;
  /** True when the owner changed it (a stored row differs from the default). */
  changed: boolean;
  /** Hits of the last 7 days while the rule was on or in shadow, 0 when none. */
  n7d: number;
  note: string | null;
}

/** Every rule of `RULES` (even one that has no stored row), with its mode and its count. A stored row of a rule the code no longer has is dropped. */
export function automodRows(o: AutomodOverview | null | undefined): AutomodRuleRow[] {
  const stored = new Map((o?.rules ?? []).map((r) => [r.id, r]));
  const counts = new Map<string, number>();
  for (const c of o?.counts ?? []) counts.set(c.rule_id, (counts.get(c.rule_id) ?? 0) + c.n_7d);
  return RULES.map((d) => {
    const s = stored.get(d.id);
    const mode = s?.mode ?? d.defaultMode;
    return { id: d.id, category: d.category, version: d.version, defaultMode: d.defaultMode, mode, changed: mode !== d.defaultMode, n7d: counts.get(d.id) ?? 0, note: s?.note ?? null };
  });
}

export const modeLabel = (m: AutomodMode): string => AUTOMOD_MODES.find((x) => x.id === m)?.label ?? m;
export const AUTOMOD_OFF_WARNING = 'Off means this rule stops acting and stops logging. Use Shadow to watch it first.';
export const AUTOMOD_COUNT_TEXT = (n: number): string => (n === 1 ? '1 hit in 7 days' : `${n.toLocaleString('en-US')} hits in 7 days`);

/**
 * "Eligible for staff: yes" on an application card. Only the criteria that do not depend on anyone's age: account seniority, quiz plays and a clean
 * record over 90 days. A count the answer does not carry yet is not held against the applicant. The refusal that rests on age stays in the RPC, at the
 * appointment, and reaches the console as the same plain "not eligible" as every other refusal.
 */
export function applicantEligible(a: Pick<CmApplicationView, 'account_age_days' | 'plays' | 'clean_90d'>): boolean {
  return a.account_age_days >= LIMITS.applicantAccountDays && (a.plays === undefined || a.plays >= LIMITS.applicantPlays) && a.clean_90d !== false;
}
