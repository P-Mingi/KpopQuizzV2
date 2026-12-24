// The browser side of lane D's routes: one typed fetch per route. Safe to import from client components (no server module, no Next).
// Every call returns `{ ok: true, data }` or `{ ok: false, status, error }` (the `CmErrorBody` of CONTRACT.md section 5), never throws, so a
// component renders the error code it got (the words of each code are in lib/community/mod-errors.ts). Writes are same-origin JSON.
// A staff or admin route answers 404 to anyone who is not staff at aal2: `status === 404` means "this screen is not for you".
// Every address goes through withClientBase: on the anime build the routes live under /anime, and a bare '/api/community/...' would reach the root of
// bunnyverse.org (the hub), which is not this site (found by gifs.spec on the anime build: Block this GIF everywhere got the 404 page of the root).

import { withClientBase } from '@/lib/site/client-base-path';

import type {
  AppealBody, ApplyBody, CmAuditPage, CmBlockView, CmBoardPage, CmErrorBody, CmQueueDetail, CmQueuePage, CmReportSummary, CmStaffRowView, CmApplicationView,
  CmAdminSpace, CmSiteFacts, CmStatsRow, CmFilterTermRow, CmLinkAllowRow, CmNotice, ModActBody, ModGifBlockBody, NoticeFormBody, ReportBody, Id,
  CmSpaceRow, CmMemberRow, CmSanctionRow, CmAuthor, CmQueueItem, CmRequestRow, CmModApplicationRow, CmChannelRow, CmSpaceView, JsonObject, CmApplyStatus, CmFilterProposalView,
  AutomodMode, AutomodOverview,
} from './contract.types';
import type { Statement } from './server/notices';
import type { ModAction, RuleCode, SiteId } from './types';

export type ApiResult<T> = { ok: true; data: T } | { ok: false; status: number; error: CmErrorBody };

async function call<T>(method: string, path: string, body?: unknown): Promise<ApiResult<T>> {
  try {
    const init: RequestInit = { method, credentials: 'same-origin', cache: 'no-store' };
    if (body !== undefined) {
      init.headers = { 'Content-Type': 'application/json' };
      init.body = JSON.stringify(body);
    }
    const res = await fetch(withClientBase(path), init);
    const text = await res.text();
    let data: unknown = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      data = null;
    }
    if (res.ok) return { ok: true, data: data as T };
    const err = (data && typeof data === 'object' && 'error' in data ? (data as CmErrorBody) : { error: 'internal' }) as CmErrorBody;
    return { ok: false, status: res.status, error: err };
  } catch {
    // Offline or a network error: the component shows "You are offline" and keeps the text.
    return { ok: false, status: 0, error: { error: 'internal' } };
  }
}

const qs = (o: Record<string, string | number | boolean | null | undefined>): string => {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(o)) if (v !== undefined && v !== null && v !== '') p.set(k, String(v));
  const s = p.toString();
  return s ? `?${s}` : '';
};

// ---------------------------------------------------------------------------------------------
// Fan side

export const fanApi = {
  report: (b: ReportBody) => call<{ ok: true; report_id: Id; hidden: boolean }>('POST', '/api/community/reports', b),
  myReports: () => call<CmReportSummary>('GET', '/api/community/reports'),
  /** The public form. `website` is the honeypot: leave it empty. */
  notice: (b: NoticeFormBody) => call<{ ok: true; reference?: string }>('POST', '/api/community/notice', b),
  getNotice: (id: number) => call<{ notice: CmNotice; statement: Statement; chat_on?: boolean }>('GET', `/api/community/notices/${id}`),
  appeal: (id: number, b: AppealBody) => call<{ ok: true; appeal_id: Id; due_at: string }>('POST', `/api/community/notices/${id}/appeals`, b),
  apply: (b: ApplyBody) => call<{ ok: true; application_id: Id }>('POST', '/api/community/apply', b),
  /** The fan's own application and whether they may apply (U1, `cm_apply_status`). */
  applyStatus: () => call<CmApplyStatus>('GET', '/api/community/apply'),
  withdrawApplication: (application: Id) => call<{ ok: true }>('DELETE', '/api/community/apply', { application }),
};

// ---------------------------------------------------------------------------------------------
// Staff side (aal2)

export interface QueueParams { space?: Id; site?: SiteId; filter?: CmQueueItem['source'] | 'all'; cursor?: string; limit?: number }
export interface LogParams { space?: Id; site?: SiteId; staff?: string; action?: ModAction; from?: string; cursor?: string; limit?: number }
export interface SpacePatch { tagline?: string | null; welcome?: string | null; join_notices?: boolean; default_tab?: 'posts' | 'chat'; rules_extra?: string[] }
export interface MemberRowView {
  user: CmAuthor; role: CmMemberRow['role']; probation_until: string | null; joined_at: string; tier: 'new' | 'member' | 'trusted' | 'staff';
  sanctions: Array<{ kind: CmSanctionRow['kind']; ends_at: string | null; rule: RuleCode | null }>; notes: Array<{ id: Id; body: string; at: string }>;
}

/** CM-2 (D5): the answer of the duty routes. `staffed` is the whole team: somebody clicked "I'm on duty" or opened the queue in the last 15 minutes. */
export interface DutyState { staffed: boolean; last_seen_at: string | null }

export const modApi = {
  duty: () => call<DutyState>('GET', '/api/community/mod/duty'),
  setDuty: (on: boolean) => call<DutyState>('POST', '/api/community/mod/duty', { on }),
  queue: (p: QueueParams = {}) => call<CmQueuePage>('GET', `/api/community/mod/queue${qs({ ...p })}`),
  /** `radius` 10 to 50: the messages shown before and after (Show 10 earlier, Show 10 later). */
  queueItem: (key: string, radius?: number) => call<CmQueueDetail>('GET', `/api/community/mod/queue${qs({ key, radius })}`),
  /** A staff member showed blurred text: one audit line. */
  reveal: (key: string) => call<{ ok: true }>('POST', '/api/community/mod/queue', { reveal: key }),
  claim: (report_ids: Id[], space?: Id) => call<{ assigned: Id[]; taken_by: Array<{ report_id: Id; handle: string }> }>('POST', '/api/community/mod/queue', { report_ids, ...(space ? { space } : {}) }),
  /** One decision: 1 to 4 actions, one rule, one reason. `undo_seconds` > 0 means the sheet shows Undo for that long. */
  act: (b: ModActBody) => call<{ ok: true; bundle_id: Id; notice_id: Id | null; actions: ModAction[]; undo_seconds: number }>('POST', '/api/community/mod/actions', b),
  undo: (bundle: Id) => call<{ ok: true; bundle_id: Id }>('POST', '/api/community/mod/actions', { undo: bundle }),
  log: (p: LogParams = {}) => call<CmAuditPage>('GET', `/api/community/mod/log${qs({ ...p })}`),
  appeal: (id: Id) => call<CmQueueDetail>('GET', `/api/community/mod/appeals/${id}`),
  decideAppeal: (id: Id, outcome: 'upheld' | 'reversed', note: string) => call<{ ok: true; status: 'upheld' | 'reversed'; restored: ModAction[] }>('POST', `/api/community/mod/appeals/${id}`, { outcome, note }),
  space: (site: SiteId, slug: string) => call<{ space: CmSpaceView; channels: CmChannelRow[] }>('GET', `/api/community/mod/channels${qs({ site, slug })}`),
  createChannel: (b: { space: Id; kind: 'chat' | 'event'; slug: string; name: string; topic?: string | null; min_write_role?: 'member' | 'trusted' | 'moderator'; spoiler_room?: boolean; starts_at?: string | null; ends_at?: string | null }) =>
    call<{ channel: CmChannelRow }>('POST', '/api/community/mod/channels', b),
  patchChannel: (channel: Id, patch: Partial<Pick<CmChannelRow, 'name' | 'topic' | 'sort' | 'status' | 'min_write_role' | 'slow_mode_s' | 'spoiler_room' | 'starts_at' | 'ends_at'>>) =>
    call<{ channel: CmChannelRow }>('PATCH', '/api/community/mod/channels', { channel, patch }),
  members: (space: Id, p: { q?: string; cursor?: string } = {}) => call<{ members: MemberRowView[]; next_cursor: string | null }>('GET', `/api/community/mod/spaces/${space}${qs(p)}`),
  /** The space's own daily numbers (Stats tab). */
  spaceStats: (space: Id) => call<{ rows: CmStatsRow[] }>('GET', `/api/community/mod/spaces/${space}${qs({ stats: 1 })}`),
  patchSpace: (space: Id, patch: SpacePatch) => call<{ space: CmSpaceRow }>('PATCH', `/api/community/mod/spaces/${space}`, patch),
  note: (space: Id, user: string, body: string) => call<{ note_id: Id }>('POST', `/api/community/mod/spaces/${space}`, { user, body }),
  staff: (space?: Id) => call<{ staff: CmStaffRowView[] }>('GET', `/api/community/mod/roles${qs({ space })}`),
  /** `role: null` revokes. */
  setRole: (space: Id, target: string, role: 'moderator' | 'space_admin' | null) => call<{ ok: true }>('POST', '/api/community/mod/roles', { space, target, role }),
  /** A space staff member proposes a term or a link; global staff decide in the console. */
  proposeTerm: (b: { term: string; lang: CmFilterTermRow['lang']; category: CmFilterTermRow['category']; action: CmFilterTermRow['action']; near_name?: boolean; note?: string | null }) =>
    call<{ proposal: CmFilterProposalView }>('POST', '/api/community/mod/filters/propose', { kind: 'term', ...b }),
  proposeLink: (b: { domain: string; site?: SiteId | null; note?: string | null }) => call<{ proposal: CmFilterProposalView }>('POST', '/api/community/mod/filters/propose', { kind: 'link', ...b }),
  /** The newest posts of a space (the pinned post picker of Settings, Welcome). */
  posts: (space: Id) => call<CmBoardPage>('GET', `/api/community/spaces/${space}/posts`),
  /** Pin or unpin a post on the overview (staff at aal2). */
  pinPost: (post: Id, on: boolean) => call<{ pinned: Id[] }>('POST', `/api/community/posts/${post}/pin`, { on }),
  blockGif: (b: ModGifBlockBody) => call<{ ok: true; places: number; authors: number; block_id: Id }>('POST', '/api/community/mod/gifs/block', b),
};

// ---------------------------------------------------------------------------------------------
// Owner console (requireAdmin at aal2)

export interface UnlockGateRow { target: string; name: string; ready: boolean; gates: Array<{ id: 'D' | 'T' | 'S' | 'C'; label: string; text: string; value: number; needed: number; ok: boolean }> }
export interface FilterTestResult { verdict: 'pass' | 'block' | 'hold' | 'flag' | 'care'; category: string | null; rule: string | null; priority: string | null; reason: string | null; message: string | null; care: boolean; hits: Array<{ category: string; verdict: string }> }
export interface GifBlockedView { id: Id; provider: string | null; gif_id: string | null; alt: string | null; rule: RuleCode | null; reason: string | null; at: string; places_removed: number; blocked_by: string | null; has_still: boolean }
/** CM-7: a request for a new space as the console reads it. The author is a handle; nothing here tells the age of the fan. */
export interface SpaceProposalView { id: number; name: string; why: string; rules: string[]; flagged: boolean; status: 'pending' | 'opened' | 'declined'; decline_code: string | null; author: string | null; known: boolean; created_at: string }
export type ProposalDeclineCode = 'not_allowed' | 'about_one_person' | 'meetups' | 'not_busy_yet' | 'duplicate' | 'other';
export interface GifTermView { id: Id; term: string | null; at: string; added_by: string | null }

const A = '/api/admin/community';
export const adminApi = {
  duty: () => call<DutyState>('GET', `${A}/duty`),
  setDuty: (on: boolean) => call<DutyState>('POST', `${A}/duty`, { on }),
  spaces: () => call<{ spaces: CmAdminSpace[] }>('GET', `${A}/spaces`),
  createSpace: (b: { site: SiteId; kind: 'fandom' | 'lounge'; slug: string; name: string; group_id?: number | null; fandom_name?: string | null; tagline?: string | null; welcome?: string | null; color?: string | null; text_color?: string | null; access?: 'invite' | 'open' }) =>
    call<{ space: CmSpaceRow; channels: CmChannelRow[] }>('POST', `${A}/spaces`, b),
  setStatus: (space: Id, status: CmSpaceRow['status'], access?: 'invite' | 'open' | null) => call<{ space: CmSpaceRow }>('PATCH', `${A}/spaces/${space}`, { status, access: access ?? null }),
  /** CM-9: the owner names a moderator of one space by handle (cm_user_by_handle then cm_grant_role on the server). */
  addModerator: (space: Id, handle: string) => call<{ ok: true }>('POST', `${A}/spaces/${space}/moderator`, { handle }),
  approveRules: (space: Id, approve: boolean) => call<{ space: CmSpaceRow }>('POST', `${A}/spaces/${space}/rules`, { approve }),
  siteFacts: (site: SiteId, plays: Record<string, number> = {}) =>
    call<{ facts: CmSiteFacts; spaces: CmAdminSpace[]; gates: UnlockGateRow[] }>('GET', `${A}/site-facts${qs({ site, ...Object.fromEntries(Object.entries(plays).map(([k, v]) => [`plays_${k}`, v])) })}`),
  staff: (space?: Id) => call<{ staff: CmStaffRowView[] }>('GET', `${A}/staff${qs({ space })}`),
  /** Whether the viewer is the owner (the appointment by name is the owner's). */
  me: () => call<{ owner: boolean }>('GET', `${A}/me`),
  setGlobalAdmin: (user: string, on: boolean, note?: string) => call<{ ok: true }>('POST', `${A}/staff`, { user, role: on ? 'global_admin' : null, ...(note ? { note } : {}) }),
  /** A global admin by handle (`cm_user_by_handle`), with or without the @. */
  setGlobalAdminByHandle: (handle: string, on: boolean, note?: string) => call<{ ok: true }>('POST', `${A}/staff`, { handle, role: on ? 'global_admin' : null, ...(note ? { note } : {}) }),
  /** Confirm or extend (once) a probation, or remind a moderator who is away. */
  probation: (space: Id, user: string, action: 'confirm' | 'extend' | 'remind') => call<{ ok: true }>('POST', `${A}/staff/probation`, { space, user, action }),
  /** The groups of a site that have no space yet (the create wizard). */
  groups: (site: SiteId) => call<{ groups: Array<{ id: number; slug: string; name: string }> }>('GET', `${A}/groups${qs({ site })}`),
  applications: (status?: CmModApplicationRow['status']) => call<{ applications: CmApplicationView[] }>('GET', `${A}/applications${qs({ status })}`),
  decideApplication: (id: Id, status: 'interview' | 'accepted' | 'declined', note?: string) => call<{ application: CmModApplicationRow }>('PATCH', `${A}/applications/${id}`, { status, ...(note ? { note } : {}) }),
  spaceProposals: (site: SiteId, status: 'pending' | 'opened' | 'declined' = 'pending') => call<{ proposals: SpaceProposalView[] }>('GET', `${A}/space-proposals${qs({ site, status })}`),
  decideSpaceProposal: (id: number, status: 'opened' | 'declined', reason?: ProposalDeclineCode) => call<{ id: number; status: string; decline_code: string | null }>('PATCH', `${A}/space-proposals/${id}`, { status, ...(reason ? { reason } : {}) }),
  requests: (site: SiteId) => call<{ rows: CmRequestRow[]; votes_left: number | null }>('GET', `${A}/requests${qs({ site })}`),
  filters: () => call<{ terms: CmFilterTermRow[]; links: CmLinkAllowRow[] }>('GET', `${A}/filters`),
  saveTerm: (b: { term: string; lang: CmFilterTermRow['lang']; category: CmFilterTermRow['category']; action: CmFilterTermRow['action']; near_name?: boolean; note?: string | null }) => call<{ ok: true }>('POST', `${A}/filters`, b),
  removeTerm: (b: { term: string; lang: CmFilterTermRow['lang']; category: CmFilterTermRow['category']; action: CmFilterTermRow['action'] }) => call<{ ok: true }>('DELETE', `${A}/filters`, b),
  testSentence: (sentence: string, space: Id, channel?: 'chat' | 'board' | 'comment') => call<{ result: FilterTestResult }>('POST', `${A}/filters/test`, { sentence, space, ...(channel ? { channel } : {}) }),
  /** AUTOMOD-1: the rules with their mode and 7-day count (owner and global admin). */
  automod: () => call<AutomodOverview>('GET', `${A}/automod`),
  setRuleMode: (id: string, mode: AutomodMode, note?: string) => call<{ rule: { id: string; mode: AutomodMode; note: string | null } }>('POST', `${A}/automod/rules`, { id, mode, ...(note ? { note } : {}) }),
  saveLink: (domain: string, site: SiteId | null, note?: string) => call<{ ok: true }>('POST', `${A}/links`, { domain, site, ...(note ? { note } : {}) }),
  removeLink: (domain: string, site: SiteId | null) => call<{ ok: true }>('DELETE', `${A}/links`, { domain, site }),
  sanctions: (p: { space?: Id; active?: boolean } = {}) => call<{ sanctions: Array<CmSanctionRow & { user: CmAuthor }> }>('GET', `${A}/sanctions${qs({ space: p.space, active: p.active ? 1 : undefined })}`),
  stats: (site: SiteId, from?: string, to?: string, space?: Id) => call<{ rows: CmStatsRow[] }>('GET', `${A}/stats${qs({ site, from, to, space })}`),
  escalations: (site?: SiteId) => call<CmQueuePage>('GET', `${A}/escalations${qs({ site })}`),
  resolveEscalation: (key: string, outcome: 'action_taken' | 'no_action' | 'authorities', note: string) => call<{ ok: true; bundle_id: Id }>('POST', `${A}/escalations/resolve`, { key, outcome, note }),
  appeals: (site?: SiteId, all = false) => call<CmQueuePage>('GET', `${A}/appeals${qs({ site, all: all ? 1 : undefined })}`),
  /** Owner-only: the code is returned once. */
  invite: (space: Id, max_uses: number, days?: number) => call<{ invite_id: Id; code: string }>('POST', `${A}/invites`, { space, max_uses, ...(days ? { days } : {}) }),
  /** Hide the rest proposal of a space until the next quiet window (`on` false brings it back). */
  dismissRest: (space: Id, on = true) => call<{ until: string | null }>('POST', `${A}/spaces/${space}/rest-dismiss`, { on }),
  proposals: () => call<{ proposals: CmFilterProposalView[] }>('GET', `${A}/proposals`),
  decideProposal: (id: Id, approve: boolean) => call<{ proposal: CmFilterProposalView }>('POST', `${A}/proposals/${id}`, { approve }),
  gifs: () => call<{ gifs: GifBlockedView[]; terms: GifTermView[]; blocklist: { ids: string[]; terms: string[] } }>('GET', `${A}/gifs`),
  addGifWord: (term: string) => call<{ ok: true }>('POST', `${A}/gifs`, { term }),
  removeGifWord: (term: string) => call<{ ok: true }>('DELETE', `${A}/gifs`, { term }),
  unblockGif: (block: Id) => call<{ ok: true }>('DELETE', `${A}/gifs`, { block }),
  testGifSearch: (q: string) => call<{ result: { verdict: string; category: string | null; rule: string | null; care: boolean; message: string | null } }>('POST', `${A}/gifs`, { test: true, q }),
  gifStillUrl: (block: Id) => `${A}/gifs/${block}/still`,
};

export type { CmBlockView, JsonObject };
