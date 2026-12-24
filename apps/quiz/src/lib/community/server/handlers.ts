// The handlers behind the routes of lane D (fan side and staff side). Route files are one-line wrappers, so the same functions run in the
// route tests against the fake store. Order of every handler: lib/community/server/route-kit.ts `run`. Staff handlers answer 404 to
// everyone who is not staff at aal2. The admin handlers live in admin-handlers.ts (they need requireAdmin first).

import { createHmac } from 'node:crypto';

import { clientIp } from '@/lib/passport/ticket';
import { SITE, siteConfig } from '@/lib/site/registry';

import { chatOn, safetyMailOn } from '../flags';
import { MODERATION } from '../limits';
import { CmError, FILTER_ACTIONS, FILTER_CATEGORIES, REPORT_REASONS, RULE_CODES } from '../types';

import { ackMail, sendToAddress } from './email';
import { applyEffects, defer, sendNoticeEmailAfterUndo } from './notify';
import { mailDecision, notifierOfReport } from './notifier';
import { buildStatement } from './notices';
import { dutySet, readCoverage } from './presence';
import { cmAnon, cmService, cmUser, plainRefusal } from './rpc';
import { fail, flagOff, json, notFound, query, run, sameSiteOrigin, toInt } from './route-kit';
import { any, arr, bool, int, lit, nullable, obj, opt, str } from './shape';

import type { NextRequest, NextResponse } from 'next/server';
import type { CmQueueItem, ModActBody, ReportBody } from '../contract.types';
import type { ModAction, RuleCode, ReportReason } from '../types';

const SITE_ID = SITE.id;
const FAN = { write: true, who: 'signed_in', site: SITE_ID, flag: 'community' } as const;
const STAFF_WRITE = { write: true, who: 'staff', site: SITE_ID, flag: 'community' } as const;
const STAFF_READ = { write: false, who: 'staff', site: SITE_ID, flag: 'community' } as const;

export { defer };

const reason = lit(...REPORT_REASONS);
const ruleCode = lit(...RULE_CODES);

// ---------------------------------------------------------------------------------------------
// Fan side

const reportBody = obj({
  target_type: lit('message', 'post', 'comment', 'member', 'space'),
  target_id: str(1, 64),
  reason,
  details: opt(str(0, 500)),
  space: opt(int(1)),
});

/** POST /api/community/reports */
export function postReport(req: NextRequest): Promise<NextResponse> {
  return run<ReportBody>(req, { ...FAN, parse: reportBody as never }, async ({ userId, body }) => {
    const r = await cmService().call('cm_report', {
      p_actor: userId,
      p_site: SITE_ID,
      p_space: body.space ?? null,
      p_target_type: body.target_type,
      p_target_id: body.target_id,
      p_reason: body.reason,
      p_details: body.details ?? null,
    });
    await applyEffects(r.effects);
    return { ok: true, report_id: r.report_id, hidden: r.hidden };
  });
}

/** GET /api/community/reports: "You reported 3 things this month; 2 led to action". */
export function getMyReports(req: NextRequest): Promise<NextResponse> {
  return run(req, { ...FAN, write: false }, async ({ userId }) => cmUser(userId).call('cm_my_reports', {}));
}

// The public notice form (S37): no sign-in, honeypot `website`, hashed-IP limiter, same Origin rule.
const noticeBody = obj({
  url: str(8, 500),
  reason,
  explanation: str(10, 2000),
  name: opt(str(0, 100)),
  email: opt(str(0, 200)),
  good_faith: lit(true),
  website: opt(str(0, 200)),
});

/** F4: the URL of a public notice is an http(s) link to one of our three sites, with no credentials and no fragment games; anything else is refused. */
export function noticeUrl(raw: string): string | null {
  const t = raw.trim();
  if (t.length < 8 || t.length > 500) return null;
  let u: URL;
  try {
    u = new URL(t);
  } catch {
    return null;
  }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
  if (u.username || u.password) return null;
  const host = u.hostname.toLowerCase().replace(/\.$/, '');
  const ours = (['kpop', 'anime', 'hub'] as const).map((s) => siteConfig(s).domain.toLowerCase());
  return ours.some((d) => host === d || host.endsWith(`.${d}`)) ? u.toString() : null;
}

/** The key of the public form's limiter (F4): an HMAC of the caller's address and the UTC day with the server secret that already hashes addresses
 *  (`NET_IP_HASH_SALT`), never the raw address, no new variable. If it is unset the key falls back to another server-only secret (the service role key), so the limiter neither lets everyone through nor refuses everyone. */
export function noticeKey(ip: string | null, now: Date): string {
  const secret = process.env.NET_IP_HASH_SALT?.trim() || process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || 'no-secret';
  return createHmac('sha256', secret).update(`${ip ?? 'no-address'}|${now.toISOString().slice(0, 10)}`).digest('hex');
}

/** 5 an hour per key, counted in the database (`cm_notice_take`) so every serverless instance shares it. Returns the seconds to wait, 0 when allowed. */
export type NoticeLimiter = (key: string) => Promise<number>;
const dbLimiter: NoticeLimiter = async (key) => (await cmService().call('cm_notice_take', { p_key: key, p_window_s: 3600, p_max: MODERATION.publicNoticePerHour })).retry_after;
let limiter: NoticeLimiter = dbLimiter;
export function useNoticeLimiter(l: NoticeLimiter | null): void {
  limiter = l ?? dbLimiter;
}

/** The space a notified URL points at (`/community/{slug}/...` on this site), so staff of that space can act on the notice. Null when none. */
async function spaceOfUrl(raw: string): Promise<number | null> {
  try {
    const u = new URL(raw);
    const m = /^\/community\/([a-z0-9-]{2,60})(?:\/|$)/.exec(u.pathname);
    if (!m) return null;
    const all = await cmAnon().call('cm_list_spaces', { p_site: SITE_ID });
    return all.spaces.find((s) => s.slug === m[1])?.id ?? null;
  } catch {
    return null;
  }
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** POST /api/community/notice */
export async function postNotice(req: NextRequest): Promise<NextResponse> {
  try {
    const { communityOn } = await import('../flags');
    if (!communityOn()) return flagOff();
    if (!sameSiteOrigin(req)) return json({ error: 'bad_origin' }, 403);
    let raw: unknown;
    try {
      raw = await req.json();
    } catch {
      return json({ error: 'bad_shape' }, 400);
    }
    const body = noticeBody(raw);
    if (!body) return json({ error: 'bad_shape' }, 400);
    const url = noticeUrl(body.url);
    if (!url) return json({ error: 'bad_shape' }, 400);
    // The honeypot: a bot fills it. Answer like a success, store nothing.
    if (body.website && body.website.trim() !== '') return json({ ok: true });
    if (body.email && body.email !== '' && !EMAIL.test(body.email)) return json({ error: 'bad_shape' }, 400);
    const key = noticeKey(clientIp(req.headers), new Date());
    const wait = await limiter(key);
    if (wait > 0) return json({ error: 'rate_limited', retry_after: wait }, 429);
    const email = body.email && body.email !== '' ? body.email : undefined;
    const space = await spaceOfUrl(url);
    const r = await cmService().call('cm_report', {
      p_actor: null,
      p_site: SITE_ID,
      ...(space ? { p_space: space } : {}),
      p_target_type: 'url',
      p_target_id: url.slice(0, 500),
      p_reason: body.reason,
      p_notifier: { explanation: body.explanation.trim(), good_faith: true, ...(body.name ? { name: body.name } : {}), ...(email ? { email } : {}) },
      p_ip_hash: key,
    });
    await applyEffects(r.effects);
    if (email && safetyMailOn()) defer(() => sendToAddress(email, ackMail(SITE.brand.name, 'received', r.reference)));
    // U1: the reference of the notice (`N-YYMM-NNNN`), shown on the success screen.
    return json({ ok: true, reference: r.reference });
  } catch (e) {
    return fail(e);
  }
}

/** GET /api/community/notices/[id]: the notice of the viewer with its statement of reasons (six parts). */
export function getNotice(req: NextRequest, id: string): Promise<NextResponse> {
  return run(req, { ...FAN, write: false }, async ({ userId }) => {
    const nid = toInt(id);
    if (!nid || nid < 1) return notFound();
    const notice = await cmUser(userId).call('cm_my_notice', { p_id: nid });
    return { notice, statement: buildStatement(notice), chat_on: chatOn() };
  });
}

const appealBody = obj({ body: str(1, 1000) });

/** POST /api/community/notices/[id]/appeals */
export function postAppeal(req: NextRequest, id: string): Promise<NextResponse> {
  return run(req, { ...FAN, parse: appealBody }, async ({ userId, body }) => {
    const nid = toInt(id);
    if (!nid || nid < 1) return notFound();
    const r = await cmService().call('cm_appeal', { p_actor: userId, p_bundle: nid, p_body: body.body });
    // The fan is never told who will decide, only when.
    return { ok: true, appeal_id: r.appeal_id, due_at: r.due_at };
  });
}

const applyBody = obj({
  target: str(2, 60),
  timezone: str(1, 60),
  hours: int(2, 80),
  languages: arr(str(2, 30), 1, 8),
  why: str(1, 300),
  answers: arr(str(1, 500), 3, 3),
  adult: lit(true),
  code_accepted: lit(true),
});

/** POST /api/community/apply */
export function postApply(req: NextRequest): Promise<NextResponse> {
  return run(req, { ...FAN, parse: applyBody }, async ({ userId, body }) => {
    const r = await cmService().call('cm_apply', {
      p_actor: userId,
      p_space_target: body.target,
      p_site: SITE_ID,
      p_answers: { timezone: body.timezone, hours: body.hours, languages: body.languages, why: body.why, answers: body.answers },
      p_adult: body.adult,
      p_code_accepted: body.code_accepted,
    });
    return { ok: true, application_id: r.application_id };
  });
}

/** GET /api/community/apply: the fan's own application and whether they may apply (the status page of S24). */
export function getApplyStatus(req: NextRequest): Promise<NextResponse> {
  return run(req, { ...FAN, write: false }, async ({ userId }) => cmService().call('cm_apply_status', { p_actor: userId, p_site: SITE_ID }));
}

const withdrawBody = obj({ application: int(1) });
/** DELETE /api/community/apply */
export function deleteApply(req: NextRequest): Promise<NextResponse> {
  return run(req, { ...FAN, parse: withdrawBody }, async ({ userId, body }) => {
    await cmService().call('cm_apply_withdraw', { p_actor: userId, p_application: body.application });
    return { ok: true };
  });
}

// ---------------------------------------------------------------------------------------------
// Staff side (aal2, 404 for everyone else)

const SOURCES = ['all', 'reports', 'held', 'flags', 'appeals', 'escalations'] as const;

/** GET /api/community/mod/queue?space=&site=&filter=&cursor=&limit=  or  ?key= (one item with its context) */
export function getQueue(req: NextRequest): Promise<NextResponse> {
  return run(req, STAFF_READ, async ({ userId }) => {
    const q = query(req);
    if (q.key) {
      const radius = toInt(q.radius);
      return cmService().call('cm_queue_item', { p_actor: userId, p_key: q.key, ...(radius !== undefined ? { p_radius: Math.min(50, Math.max(10, radius)) } : {}) });
    }
    const filter = (SOURCES as readonly string[]).includes(q.filter ?? 'all') ? ((q.filter ?? 'all') as CmQueueItem['source'] | 'all') : 'all';
    return cmService().call('cm_queue', {
      p_actor: userId,
      p_space: toInt(q.space) ?? null,
      p_site: q.site === 'kpop' || q.site === 'anime' || q.site === 'hub' ? q.site : SITE_ID,
      p_filter: filter,
      p_cursor: q.cursor ?? null,
      p_limit: toInt(q.limit) ?? 50,
    });
  });
}

const claimBody = (raw: unknown): ({ report_ids: number[]; space?: number | undefined } | { reveal: string }) | null =>
  obj({ reveal: str(3, 80) })(raw) ?? obj({ report_ids: arr(int(1), 1, 50), space: opt(int(1)) })(raw);
/** POST /api/community/mod/queue: "Lucie is looking at this" */
export function postClaim(req: NextRequest): Promise<NextResponse> {
  return run(req, { ...STAFF_WRITE, parse: claimBody }, async ({ userId, body }) => {
    // U2: "Show" on a blurred text logs one audit line.
    if ('reveal' in body) return cmService().call('cm_queue_reveal', { p_actor: userId, p_key: body.reveal });
    return cmService().call('cm_queue_claim', { p_actor: userId, p_report_ids: body.report_ids, p_space: body.space ?? null });
  });
}

const actItem = obj({ action: lit(...(['hide', 'restore', 'approve', 'delete', 'warn', 'mute', 'unmute', 'ban', 'unban', 'community_mute', 'community_ban', 'lift', 'lock', 'unlock', 'feature', 'unfeature', 'move', 'mark_spoiler', 'flair', 'slow_mode', 'lockdown', 'age_hold', 'report_dismiss', 'escalate'] as const)), duration_s: opt(nullable(int(0))), detail: opt(any) });
const modActBody = (raw: unknown): ({ undo: number } | ModActBody) | null => {
  const undo = obj({ undo: int(1) })(raw);
  if (undo) return undo;
  const b = obj({
    space: opt(int(1)),
    target_type: lit('message', 'post', 'comment', 'member', 'channel', 'space', 'gif', 'report', 'appeal', 'filter', 'link', 'dm_message'),
    target_id: str(1, 64),
    actions: arr(any, 1, 4),
    rule: opt(ruleCode),
    reason: opt(str(0, 500)),
    report: opt(int(1)),
  })(raw);
  if (!b) return null;
  const items = (b.actions as unknown[]).map((a) => actItem(a));
  if (items.some((x) => x === null)) return null;
  return b as unknown as ModActBody;
};

/** POST /api/community/mod/actions: a whole decision (several actions, one rule, one reason), or `{ undo: bundle }` within 10 seconds. */
export function postAction(req: NextRequest): Promise<NextResponse> {
  return run(req, { ...STAFF_WRITE, parse: modActBody }, async ({ userId, body }) => {
    if ('undo' in body) {
      const r = await cmService().call('cm_mod_undo', { p_actor: userId, p_bundle: body.undo });
      await applyEffects(r.effects);
      return { ok: true, bundle_id: r.bundle_id };
    }
    const b = body as ModActBody;
    // CM-6: a direct message has its own decision (cm_dm_mod_act, global staff only): one content action, a rule and a reason to hide or delete it.
    if ((b.target_type as string) === 'dm_message') {
      const one = b.actions.length === 1 ? b.actions[0]!.action : null;
      const id = /^[0-9]{1,15}$/.test(b.target_id) ? Number(b.target_id) : null;
      if (id === null || (one !== 'hide' && one !== 'delete' && one !== 'restore' && one !== 'approve')) throw new CmError('action_invalid');
      const r = await cmService().call('cm_dm_mod_act', { p_actor: userId, p_message: id, p_action: one, p_rule: b.rule ?? null, p_reason: b.reason ?? null });
      await applyEffects(r.effects);
      return { ok: true, bundle_id: r.bundle_id, notice_id: r.notice_id, actions: [one], undo_seconds: 0 };
    }
    // D4: the notifier of a public notice (art. 16) gets the decision by email. Read the address before the report leaves the queue.
    const notifier = b.report ? await notifierOfReport(userId, b.report) : null;
    const r = await cmService().call('cm_mod_act', {
      p_actor: userId,
      p_space: b.space ?? null,
      p_site: SITE_ID,
      p_target_type: b.target_type,
      p_target_id: b.target_id,
      p_actions: b.actions,
      p_rule: b.rule ?? null,
      p_reason: b.reason ?? null,
      p_report: b.report ?? null,
    });
    await applyEffects(r.effects);
    if (notifier && !b.actions.every((a) => a.action === 'escalate')) mailDecision(notifier, b.actions.every((a) => a.action === 'report_dismiss') ? 'dismissed' : 'actioned');
    if (r.notify_email) defer(() => sendNoticeEmailAfterUndo({ actor: userId, space: b.space ?? null, target: { type: b.target_type, id: b.target_id }, result: r }));
    return {
      ok: true,
      bundle_id: r.bundle_id,
      notice_id: r.notice_id,
      actions: b.actions.map((a) => a.action as ModAction),
      /** The sheet shows "Undo" for this long. */
      undo_seconds: r.notice_id !== null || b.actions.some((a) => ['hide', 'delete', 'mute', 'ban', 'community_mute', 'community_ban', 'age_hold', 'lock', 'warn'].includes(a.action)) ? 10 : 0,
    };
  });
}

/** GET /api/community/mod/log?space=&site=&staff=&action=&from=&cursor=&limit= */
export function getLog(req: NextRequest): Promise<NextResponse> {
  return run(req, STAFF_READ, async ({ userId }) => {
    const q = query(req);
    return cmService().call('cm_audit', {
      p_actor: userId,
      p_space: toInt(q.space) ?? null,
      p_site: q.site === 'kpop' || q.site === 'anime' || q.site === 'hub' ? q.site : null,
      p_staff: q.staff ?? null,
      p_action: (q.action as ModAction | undefined) ?? null,
      p_from: q.from ?? null,
      p_cursor: q.cursor ?? null,
      p_limit: toInt(q.limit) ?? 50,
    });
  });
}

/** GET /api/community/mod/appeals/[id]: the appeal as a queue item with its action rows. */
export function getAppeal(req: NextRequest, id: string): Promise<NextResponse> {
  return run(req, STAFF_READ, async ({ userId }) => {
    const n = toInt(id);
    if (!n || n < 1) return notFound();
    return cmService().call('cm_queue_item', { p_actor: userId, p_key: `appeal:${n}` });
  });
}

const decideBody = obj({ outcome: lit('upheld', 'reversed'), note: str(1, 500) });
/** POST /api/community/mod/appeals/[id] */
export function postDecide(req: NextRequest, id: string): Promise<NextResponse> {
  return run(req, { ...STAFF_WRITE, parse: decideBody }, async ({ userId, body }) => {
    const n = toInt(id);
    if (!n || n < 1) return notFound();
    const r = await cmService().call('cm_appeal_decide', { p_actor: userId, p_appeal: n, p_outcome: body.outcome, p_note: body.note });
    await applyEffects(r.effects);
    return { ok: true, status: r.status, restored: r.restored };
  });
}

// Rooms and space settings (space admin and above; the RPC checks the role).
const channelCreate = obj({
  space: int(1),
  kind: lit('chat', 'event'),
  slug: str(2, 32),
  name: str(1, 32),
  topic: opt(nullable(str(0, 160))),
  min_write_role: opt(lit('member', 'trusted', 'moderator')),
  spoiler_room: opt(bool),
  starts_at: opt(nullable(str(10, 40))),
  ends_at: opt(nullable(str(10, 40))),
});
const channelPatch = obj({ channel: int(1), patch: any });

/** GET /api/community/mod/channels?site=&slug= : the rooms of a space (public read, for the settings screen) */
export function getChannels(req: NextRequest): Promise<NextResponse> {
  return run(req, STAFF_READ, async () => {
    const q = query(req);
    if (!q.slug) return json({ error: 'bad_shape' }, 400);
    const r = await cmAnon().call('cm_get_space', { p_site: q.site === 'anime' || q.site === 'hub' ? q.site : SITE_ID, p_slug: q.slug });
    return r ?? notFound();
  });
}

export function postChannel(req: NextRequest): Promise<NextResponse> {
  return run(req, { ...STAFF_WRITE, parse: channelCreate }, async ({ userId, body }) =>
    cmService().call('cm_channel_create', {
      p_actor: userId,
      p_space: body.space,
      p_kind: body.kind,
      p_slug: body.slug,
      p_name: body.name,
      p_topic: body.topic ?? null,
      ...(body.min_write_role ? { p_min_write_role: body.min_write_role } : {}),
      ...(body.spoiler_room !== undefined ? { p_spoiler_room: body.spoiler_room } : {}),
      p_starts_at: body.starts_at ?? null,
      p_ends_at: body.ends_at ?? null,
    }),
  );
}

export function patchChannel(req: NextRequest): Promise<NextResponse> {
  return run(req, { ...STAFF_WRITE, parse: channelPatch }, async ({ userId, body }) => {
    const r = await cmService().call('cm_channel_update', { p_actor: userId, p_channel: body.channel, p_patch: body.patch as never });
    await applyEffects(r.effects);
    return { channel: r.channel };
  });
}

/** GET /api/community/mod/spaces/[id]?q=&cursor= : members with tier, sanctions, notes */
export function getSpaceMembers(req: NextRequest, id: string): Promise<NextResponse> {
  return run(req, STAFF_READ, async ({ userId }) => {
    const sid = toInt(id);
    if (!sid) return notFound();
    const q = query(req);
    if (q.stats === '1') {
      // U2 #4: the space's own numbers for the Stats tab (the last 8 days, whole days only; the view applies the floors).
      const to = new Date().toISOString().slice(0, 10);
      const from = new Date(Date.now() - 8 * 86_400_000).toISOString().slice(0, 10);
      return cmService().call('cm_stats', { p_actor: userId, p_site: SITE_ID, p_space: sid, p_from: from, p_to: to });
    }
    return cmService().call('cm_member_list', { p_actor: userId, p_space: sid, p_q: q.q ?? null, p_cursor: q.cursor ?? null, p_limit: toInt(q.limit) ?? 50 });
  });
}

const spacePatch = obj({
  tagline: opt(nullable(str(0, 120))),
  welcome: opt(nullable(str(0, 280))),
  join_notices: opt(bool),
  default_tab: opt(lit('posts', 'chat')),
  rules_extra: opt(arr(str(1, 200), 0, 3)),
});
/** PATCH /api/community/mod/spaces/[id] */
export function patchSpace(req: NextRequest, id: string): Promise<NextResponse> {
  return run(req, { ...STAFF_WRITE, parse: spacePatch }, async ({ userId, body }) => {
    const sid = toInt(id);
    if (!sid) return notFound();
    return cmService().call('cm_space_update', { p_actor: userId, p_space: sid, p_patch: body as never });
  });
}

const noteBody = obj({ user: str(8, 64), body: str(1, 500) });
/** POST /api/community/mod/spaces/[id]: a private note on a member */
export function postNote(req: NextRequest, id: string): Promise<NextResponse> {
  return run(req, { ...STAFF_WRITE, parse: noteBody }, async ({ userId, body }) => {
    const sid = toInt(id);
    if (!sid) return notFound();
    return cmService().call('cm_member_note', { p_actor: userId, p_space: sid, p_user: body.user, p_body: body.body });
  });
}

/** GET /api/community/mod/roles?space= */
export function getRoles(req: NextRequest): Promise<NextResponse> {
  return run(req, STAFF_READ, async ({ userId }) => cmService().call('cm_staff_list', { p_actor: userId, p_space: toInt(query(req).space) ?? null }));
}

const roleBody = obj({ space: int(1), target: str(8, 64), role: nullable(lit('moderator', 'space_admin')) });
/** POST /api/community/mod/roles: appoint (role) or revoke (role null) */
export function postRole(req: NextRequest): Promise<NextResponse> {
  return run(req, { ...STAFF_WRITE, parse: roleBody }, async ({ userId, body }) => {
    const r = body.role
      ? await cmService().call('cm_grant_role', { p_actor: userId, p_space: body.space, p_target: body.target, p_role: body.role }).catch((e: unknown) => { throw plainRefusal(e); })
      : await cmService().call('cm_revoke_role', { p_actor: userId, p_space: body.space, p_target: body.target });
    await applyEffects(r.effects);
    return { ok: true, member: r.member };
  });
}

const proposeBody = obj({
  kind: lit('term', 'link'),
  term: opt(str(1, 100)),
  lang: opt(lit('en', 'fr', 'es', 'id', 'pt', 'ko')),
  category: opt(lit(...FILTER_CATEGORIES)),
  action: opt(lit(...FILTER_ACTIONS)),
  near_name: opt(bool),
  domain: opt(str(3, 100)),
  site: opt(nullable(lit('kpop', 'anime', 'hub'))),
  note: opt(nullable(str(0, 200))),
});

/** POST /api/community/mod/filters/propose: a staff member proposes a term or a link; the RPC checks what a role may propose. */
export function postPropose(req: NextRequest): Promise<NextResponse> {
  return run(req, { ...STAFF_WRITE, parse: proposeBody }, async ({ userId, body }) =>
    cmService().call('cm_filter_propose', {
      p_actor: userId, p_kind: body.kind, p_term: body.term ?? null, p_lang: body.lang ?? null, p_category: body.category ?? null, p_action: body.action ?? null,
      p_near_name: body.near_name ?? false, p_domain: body.domain ? body.domain.toLowerCase() : null, p_site: body.site ?? null, p_note: body.note ?? null,
    }),
  );
}

/** GET /api/community/mod/filters/propose: the pending proposals (global staff; the RPC refuses the others). */
export function getProposals(req: NextRequest): Promise<NextResponse> {
  return run(req, STAFF_READ, async ({ userId }) => cmService().call('cm_filter_proposals', { p_actor: userId, p_status: 'pending' }));
}

const gifBlockBody = obj({ provider: lit('klipy', 'fixture'), id: str(1, 64), rule: ruleCode, reason: str(1, 500), report: opt(int(1)) });
/** POST /api/community/mod/gifs/block: "Block this GIF everywhere" (moderator and above, not probation: the RPC checks) */
export function postGifBlock(req: NextRequest): Promise<NextResponse> {
  return run(req, { ...STAFF_WRITE, flag: 'gifs', parse: gifBlockBody }, async ({ userId, body }) => {
    const r = await cmService().call('cm_gif_block', {
      p_actor: userId,
      p_provider: body.provider,
      p_gif_id: body.id,
      p_rule: body.rule as RuleCode,
      p_reason: body.reason,
      p_report: body.report ?? null,
    });
    await applyEffects(r.effects, { gif: { p: body.provider, id: body.id } });
    return { ok: true, places: r.places, authors: r.authors, block_id: r.block_id };
  });
}

export type { ReportReason };

// ---------------------------------------------------------------------------------------------
// CM-2 (D5): "I'm on duty". Staff at aal2 only (the route gate), and the database function checks the role again (`forbidden`, reason `not_staff`).

const dutyBody = obj({ on: bool });

/** GET /api/community/mod/duty: is a moderator on duty right now (the database's own answer; unreadable is `staffed: false`). */
export function getDuty(req: NextRequest): Promise<NextResponse> {
  return run(req, STAFF_READ, async () => {
    const c = await readCoverage();
    return { staffed: c?.staffed === true, last_seen_at: c?.last_seen_at ?? null };
  });
}

/** POST /api/community/mod/duty { on }: on or off for the caller. The page calls it again every 5 minutes while the console is open. */
export function postDuty(req: NextRequest): Promise<NextResponse> {
  return run(req, { ...STAFF_WRITE, parse: dutyBody }, async ({ userId, body }) => {
    const c = await dutySet(userId, body.on);
    return { staffed: c.staffed, last_seen_at: c.last_seen_at };
  });
}
