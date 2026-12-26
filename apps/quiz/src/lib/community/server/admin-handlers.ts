// The owner console API (plan 6.5, boards S29 to S32): everything behind `/api/admin/community/[...path]`. The route file runs
// `requireAdmin('api')` first (the admin lock: 404 for everyone but a listed admin at aal2) and then calls `adminDispatch` with the verified
// admin's id. Writes then check the Origin. Every write goes through a service-role RPC that logs to `cm_mod_actions` (actor_role owner).
//
//   GET    spaces                      cm_admin_spaces          POST spaces                   cm_space_create (+ invite codes: POST invites)
//   PATCH  spaces/{id}                 cm_space_set_status      POST spaces/{id}/rules        cm_rules_extra_approve
//                                                               POST spaces/{id}/moderator   cm_user_by_handle + cm_grant_role (CM-9, name a moderator by handle)
//   GET    site-facts?site=            cm_site_facts + the unlock gates (unlock.ts)
//   GET    staff?space=                cm_staff_list            POST staff                    cm_staff_set (global admins)
//   GET    me                          { owner }, read from cm_staff_list (the console shows the appointment by name to the owner only)
//   GET    applications?status=        cm_application_list      PATCH applications/{id}       cm_application_decide
//   GET    requests?site=              cm_request_board
//   GET    filters                     cm_filter_list           POST filters                  cm_filter_upsert    DELETE filters (same body)
//   POST   filters/test                the write-route engine on a sentence, nothing saved
//   GET    automod                     cm_automod_overview      POST automod/rules            cm_automod_rule_set (a mode: on, shadow, off)
//   POST   links                       cm_link_upsert           DELETE links
//   GET    sanctions?space=&active=    cm_sanction_list
//   GET    stats?site=&from=&to=       cm_stats (+ KPI rows with floors in lib/community/kpis)
//   GET    escalations / appeals       the queue, filtered     POST escalations/resolve      cm_mod_act (report_dismiss, note in the log)
//   POST   invites                     cm_invite_create (the code is shown once)
//   GET    space-proposals?site=&status=  cm_space_proposal_queue  PATCH space-proposals/{id}  cm_space_proposal_decide (CM-7, Request a space; owner and global admins)
//   GET    duty / POST duty            cm_coverage / cm_duty_set ("I'm on duty", AM04)

import { createHash, randomBytes } from 'node:crypto';

import { NextResponse } from 'next/server';

import { SITE } from '@/lib/site/registry';

import { filterBudgetMs, filterText } from '../filters';
import { ruleDef } from '../filters/rules';
import { dropFilterCache, loadFilterData, loadSpaceNames } from '../filters/load';
import { CmError, FILTER_ACTIONS, FILTER_CATEGORIES } from '../types';
import { unlockGates } from '../unlock';

import { applyEffects } from './notify';
import { dutySet, readCoverage, unstaffedNow } from './presence';
import { mailDecision, notifierOfReport } from './notifier';
import { cmAnon, cmService, plainRefusal } from './rpc';
import { proposalRpc } from './space-proposals';
import { fail, json, notFound, query, sameSiteOrigin, toInt } from './route-kit';
import { bool, int, lit, nullable, obj, opt, str } from './shape';

import type { NextRequest } from 'next/server';
import type { CmFilterTermRow, CmSpaceRow } from '../contract.types';
import type { SiteId } from '../types';

const SITES = ['kpop', 'anime', 'hub'] as const;
const site = (v: string | undefined): SiteId => (v === 'kpop' || v === 'anime' || v === 'hub' ? v : SITE.id);

const spaceCreate = obj({
  site: lit(...SITES),
  kind: lit('fandom', 'lounge'),
  slug: str(2, 60),
  name: str(1, 60),
  group_id: opt(nullable(int(1))),
  fandom_name: opt(nullable(str(0, 40))),
  tagline: opt(nullable(str(0, 120))),
  welcome: opt(nullable(str(0, 280))),
  color: opt(nullable(str(4, 9))),
  text_color: opt(nullable(str(4, 9))),
  access: opt(lit('invite', 'open')),
});
const statusBody = obj({ status: lit('planned', 'open', 'resting', 'closed'), access: opt(nullable(lit('invite', 'open'))) });
const rulesBody = obj({ approve: bool });
const restBody = obj({ on: bool });
const moderatorBody = obj({ handle: str(2, 41) });
const staffBody = obj({ user: opt(str(8, 64)), handle: opt(str(2, 40)), role: nullable(lit('global_admin')), note: opt(nullable(str(0, 200))) });
const probationBody = obj({ space: int(1), user: str(8, 64), action: lit('confirm', 'extend', 'remind') });
const appBody = obj({ status: lit('interview', 'accepted', 'declined'), note: opt(nullable(str(0, 500))) });
const termBody = obj({
  term: str(1, 100),
  lang: lit('en', 'fr', 'es', 'id', 'pt', 'ko'),
  category: lit(...FILTER_CATEGORIES),
  action: lit(...FILTER_ACTIONS),
  near_name: opt(bool),
  note: opt(nullable(str(0, 200))),
});
const ruleModeBody = obj({ id: str(3, 60), mode: lit('on', 'shadow', 'off'), note: opt(nullable(str(0, 200))) });
const testBody = obj({ sentence: str(1, 1000), space: int(1), channel: opt(lit('chat', 'board', 'comment')) });
const linkBody = obj({ domain: str(3, 100), site: opt(nullable(lit(...SITES))), note: opt(nullable(str(0, 200))) });
const resolveBody = obj({ key: str(3, 80), outcome: lit('action_taken', 'no_action', 'authorities'), note: str(1, 500) });
const inviteBody = obj({ space: int(1), max_uses: int(1, 500), days: opt(int(1, 90)) });
const dutyBody = obj({ on: bool });
const proposalDecideBody = obj({ status: lit('opened', 'declined'), reason: opt(nullable(lit('not_allowed', 'about_one_person', 'meetups', 'not_busy_yet', 'duplicate', 'other'))) });

async function body<B>(req: NextRequest, parse: (raw: unknown) => B | null): Promise<B | null> {
  try {
    return parse(await req.json());
  } catch {
    return null;
  }
}
const bad = (): NextResponse => json({ error: 'bad_shape' }, 400);

const OUTCOME_TEXT = { action_taken: 'Action taken, nothing more to do', no_action: 'No action needed', authorities: 'Reported to the authorities (PHAROS), legal hold on' } as const;

/** `segs` = the path after /api/admin/community/. The route has already run requireAdmin('api'); a write checks the Origin here. */
export async function adminDispatch(method: string, req: NextRequest, segs: string[], actor: string): Promise<NextResponse> {
  try {
    const { communityOn } = await import('../flags');
    if (!communityOn()) return json({ error: 'flag_off' }, 404);
    const write = method !== 'GET';
    if (write && !sameSiteOrigin(req)) return json({ error: 'bad_origin' }, 403);
    const q = query(req);
    const [a, b, c] = segs;
    const seg = (v: string | undefined): string => (/^\d+$/.test(v ?? '') ? ':' : (v ?? ''));
    const key = `${method} ${[a, b, c].filter((v) => v !== undefined).map(seg).join('/')}`;
    const svc = cmService();

    switch (key) {
      case 'GET spaces':
        return json(await svc.call('cm_admin_spaces', { p_actor: actor }));
      case 'POST spaces': {
        const x = await body(req, spaceCreate);
        if (!x) return bad();
        const r = await svc.call('cm_space_create', {
          p_actor: actor, p_site: x.site, p_kind: x.kind, p_slug: x.slug, p_name: x.name, p_group_id: x.group_id ?? null, p_fandom_name: x.fandom_name ?? null,
          p_tagline: x.tagline ?? null, p_welcome: x.welcome ?? null, p_color: x.color ?? null, p_text_color: x.text_color ?? null, ...(x.access ? { p_access: x.access } : {}),
        });
        return json(r);
      }
      case 'PATCH spaces/:': {
        const id = toInt(b);
        const x = await body(req, statusBody);
        if (!id || !x) return bad();
        const r = await svc.call('cm_space_set_status', { p_actor: actor, p_space: id, p_status: x.status, p_access: x.access ?? null });
        await applyEffects(r.effects, { spaceName: r.space.name });
        return json({ space: r.space });
      }
      case 'POST spaces/:/rules': {
        const id = toInt(b);
        const x = await body(req, rulesBody);
        if (!id || !x) return bad();
        return json(await svc.call('cm_rules_extra_approve', { p_actor: actor, p_space: id, p_approve: x.approve }));
      }
      case 'POST spaces/:/moderator': {
        // CM-9: the owner names a moderator of one space by handle, in two clicks of the Spaces tab. Two existing RPCs: cm_user_by_handle (global admin and up) then
        // cm_grant_role (the owner may appoint before the space opens). The answer carries no member row: nothing about the fan leaves the server but "ok".
        const id = toInt(b);
        const x = await body(req, moderatorBody);
        if (!id || !x) return bad();
        const uid = (await svc.call('cm_user_by_handle', { p_actor: actor, p_handle: x.handle.replace(/^@/, '') })).user.id;
        try {
          const r = await svc.call('cm_grant_role', { p_actor: actor, p_space: id, p_target: uid, p_role: 'moderator' });
          await applyEffects(r.effects);
        } catch (e) {
          // The appointment answers one generic refusal for everything that depends on the person, whoever asks: the console never reads a reason, so none leaves the server.
          const refusal = plainRefusal(e);
          if (refusal instanceof CmError) return fail(refusal);
          throw refusal;
        }
        return json({ ok: true });
      }
      case 'POST spaces/:/rest-dismiss': {
        // U3 #8: the owner hides the "rest this space" proposal until the next quiet window.
        const id = toInt(b);
        const x = await body(req, restBody);
        if (!id || !x) return bad();
        return json(await svc.call('cm_rest_dismiss', { p_actor: actor, p_space: id, p_on: x.on }));
      }
      case 'GET proposals':
        return json(await svc.call('cm_filter_proposals', { p_actor: actor, p_status: 'pending' }));
      case 'POST proposals/:': {
        // U3 #7: global staff approve or decline a proposal of a space staff member.
        const id = toInt(b);
        const x = await body(req, rulesBody);
        if (!id || !x) return bad();
        const r = await svc.call('cm_filter_decide', { p_actor: actor, p_id: id, p_approve: x.approve });
        dropFilterCache();
        return json(r);
      }
      case 'GET site-facts': {
        const s = site(q.site);
        const facts = await svc.call('cm_site_facts', { p_actor: actor, p_site: s });
        const spaces = (await svc.call('cm_admin_spaces', { p_actor: actor })).spaces.filter((x) => x.site_id === s && x.kind === 'fandom');
        const board = s === 'hub' ? null : await cmAnon().call('cm_request_board', { p_site: s });
        // Plays come from the site's documented plays query (lib/community/unlock.ts takes them as input): the route cannot invent them.
        const gates =
          s === 'hub' || !board
            ? []
            : board.rows
                .filter((r) => r.status === 'none' || r.status === 'planned')
                .map((r) => ({
                  target: r.target,
                  name: r.name,
                  ...unlockGates({ site: s, voters: r.eligible_voters, activeVoters: r.active_voters, plays90: r.plays90 ?? null, moderators: r.moderators_ready, openSpaces: facts.open_fandom_spaces, wap: facts.wap_mean_2w }),
                }));
        return json({ facts, spaces, gates });
      }
      case 'GET me': {
        // Whether the viewer is the owner: the console offers the appointment by name to the owner only (the database enforces it either way).
        const owner = await svc.call('cm_staff_list', { p_actor: actor, p_space: null }).then((r) => r.staff.some((x) => x.role === 'owner' && x.user.id === actor), () => false);
        return json({ owner });
      }
      case 'GET staff':
        return json(await svc.call('cm_staff_list', { p_actor: actor, p_space: toInt(q.space) ?? null }));
      case 'POST staff': {
        const x = await body(req, staffBody);
        if (!x || (!x.user && !x.handle)) return bad();
        // U3: a global admin by handle (`cm_user_by_handle`), the id if the console has it.
        const uid = x.user ?? (await svc.call('cm_user_by_handle', { p_actor: actor, p_handle: x.handle!.replace(/^@/, '') })).user.id;
        return json(await svc.call('cm_staff_set', { p_actor: actor, p_user: uid, p_role: x.role, p_note: x.note ?? null }));
      }
      case 'POST staff/probation': {
        // U3: confirm or extend (once) a probation, or remind a moderator who is away (`cm_probation_review`).
        const x = await body(req, probationBody);
        if (!x) return bad();
        const r = await svc.call('cm_probation_review', { p_actor: actor, p_space: x.space, p_user: x.user, p_action: x.action });
        await applyEffects(r.effects);
        return json({ ok: true, member: r.member });
      }
      case 'GET groups': {
        // U3 #14: the groups of a site that have no space yet, for the create wizard.
        const s = site(q.site);
        const have = new Set((await cmAnon().call('cm_list_spaces', { p_site: s })).spaces.map((x) => x.group_id).filter((g): g is number => g !== null));
        return json({ groups: (await listGroups(s)).filter((g) => !have.has(g.id)) });
      }
      case 'GET applications':
        return json(await svc.call('cm_application_list', { p_actor: actor, p_status: (q.status as never) ?? null }));
      case 'PATCH applications/:': {
        const id = toInt(b);
        const x = await body(req, appBody);
        if (!id || !x) return bad();
        return json(await svc.call('cm_application_decide', { p_actor: actor, p_application: id, p_status: x.status, p_note: x.note ?? null }));
      }
      case 'GET space-proposals': {
        // CM-7: the requests for a new space. The functions are outside the typed contract (their SQL file is private); a missing one is a 503 not_live through the same error answer.
        const status = q.status === 'opened' || q.status === 'declined' ? q.status : 'pending';
        return json({ proposals: await proposalRpc('cm_space_proposal_queue', { p_actor: actor, p_site: site(q.site), p_status: status, p_limit: 50 }) });
      }
      case 'PATCH space-proposals/:': {
        const id = toInt(b);
        const x = await body(req, proposalDecideBody);
        if (!id || !x) return bad();
        return json(await proposalRpc('cm_space_proposal_decide', { p_actor: actor, p_id: id, p_status: x.status, p_reason: x.status === 'declined' ? (x.reason ?? null) : null }));
      }
      case 'GET requests':
        return json(await cmAnon().call('cm_request_board', { p_site: site(q.site) }));
      case 'GET filters':
        return json(await svc.call('cm_filter_list', { p_actor: actor }));
      case 'POST filters':
      case 'DELETE filters': {
        const x = await body(req, termBody);
        if (!x) return bad();
        await svc.call('cm_filter_upsert', { p_actor: actor, p_term: x.term, p_lang: x.lang, p_category: x.category, p_action: x.action, p_near_name: x.near_name ?? false, p_note: x.note ?? null, p_on: method === 'POST' });
        dropFilterCache();
        return json({ ok: true });
      }
      case 'POST filters/test': {
        const x = await body(req, testBody);
        if (!x) return bad();
        // The same engine as the write route: normalise, contact, links, terms, proximity. Nothing is saved.
        const space = (await svc.call('cm_admin_spaces', { p_actor: actor })).spaces.find((s) => s.id === x.space);
        if (!space) return notFound();
        const row = await spaceRef(space.id, space.site_id, space.kind);
        const [data, sp] = await Promise.all([loadFilterData(), loadSpaceNames(row)]);
        // U3 #10: `[member]` stands for a stage name of the chosen space (the first name after the group's own), chosen here, never in the browser.
        const stage = sp.rawNames[1] ?? sp.rawNames[0] ?? 'Felix';
        const sentence = x.sentence.replace(/\[member\]/gi, stage);
        const replayChannel = x.channel ?? 'chat';
        // The replay answers what the live path would: the same cap as the channel's call site.
        const r = filterText(sentence, { site: space.site_id, channel: replayChannel, budgetMs: filterBudgetMs(replayChannel, sentence.length), tier: 'member', terms: data.terms, names: sp.names, titles: sp.titles, linkAllow: data.linkAllow, night: await unstaffedNow(Date.now(), data.night), ...(data.ruleModes ? { ruleModes: data.ruleModes } : {}) });
        return json({ result: { verdict: r.verdict, category: r.category, rule: r.rule, priority: r.priority, reason: r.reason, message: r.message, care: r.care, hits: r.hits.map((h) => ({ category: h.category, verdict: h.verdict })) } });
      }
      case 'GET automod':
        // The rules of the engine with their mode and their 7-day count (the SQL says who may read: owner and global admin only).
        return json(await svc.call('cm_automod_overview', { p_actor: actor }));
      case 'POST automod/rules': {
        const x = await body(req, ruleModeBody);
        if (!x || !ruleDef(x.id)) return bad();
        const r = await svc.call('cm_automod_rule_set', { p_actor: actor, p_id: x.id, p_mode: x.mode, p_note: x.note ?? null });
        dropFilterCache();
        return json({ rule: r.rule });
      }
      case 'POST links':
      case 'DELETE links': {
        const x = await body(req, linkBody);
        if (!x) return bad();
        await svc.call('cm_link_upsert', { p_actor: actor, p_domain: x.domain.toLowerCase(), p_site: x.site ?? null, p_note: x.note ?? null, p_on: method === 'POST' });
        dropFilterCache();
        return json({ ok: true });
      }
      case 'GET sanctions':
        return json(await svc.call('cm_sanction_list', { p_actor: actor, p_space: toInt(q.space) ?? null, p_active: q.active === '1' }));
      case 'GET stats': {
        const to = q.to ?? new Date().toISOString().slice(0, 10);
        const from = q.from ?? new Date(Date.parse(to) - 7 * 86_400_000).toISOString().slice(0, 10);
        return json(await svc.call('cm_stats', { p_actor: actor, p_site: site(q.site), p_space: toInt(q.space) ?? null, p_from: from, p_to: to }));
      }
      case 'GET escalations':
        return json(await svc.call('cm_queue', { p_actor: actor, p_site: site(q.site), p_filter: 'escalations', p_limit: 100 }));
      case 'GET appeals': {
        const page = await svc.call('cm_queue', { p_actor: actor, p_site: site(q.site), p_filter: 'appeals', p_limit: 100 });
        // Older than 7 days: the ones the owner may need to decide (the assignee did not).
        const cutoff = Date.now() - 7 * 86_400_000;
        return json({ items: page.items.filter((i) => Date.parse(i.created_at) <= cutoff || q.all === '1'), next_cursor: page.next_cursor });
      }
      case 'POST escalations/resolve': {
        const x = await body(req, resolveBody);
        if (!x) return bad();
        const detail = await svc.call('cm_queue_item', { p_actor: actor, p_key: x.key });
        const t = detail.item.target;
        // F11: the notifier of a public notice gets the decision here too (read by report id before the report leaves the queue).
        const notifier = detail.item.report_ids[0] ? await notifierOfReport(actor, detail.item.report_ids[0]) : null;
        const r = await svc.call('cm_mod_act', {
          p_actor: actor, p_space: detail.item.space_id, p_site: null, p_target_type: t.type === 'appeal' ? 'appeal' : t.type === 'url' ? 'report' : t.type === 'member' ? 'member' : (t.type as 'message'),
          p_target_id: t.type === 'url' ? String(detail.item.report_ids[0] ?? '') : t.id, p_actions: [{ action: 'report_dismiss', detail: { outcome: x.outcome } }], p_report: detail.item.report_ids[0] ?? null, p_reason: `${OUTCOME_TEXT[x.outcome]}. ${x.note}`.slice(0, 500),
        });
        await applyEffects(r.effects);
        mailDecision(notifier, x.outcome === 'no_action' ? 'dismissed' : 'actioned');
        return json({ ok: true, bundle_id: r.bundle_id });
      }
      case 'POST invites': {
        const x = await body(req, inviteBody);
        if (!x) return bad();
        // The code is made here, only its hash is stored, and it is shown once.
        const code = randomBytes(9).toString('base64url');
        const hash = createHash('sha256').update(code).digest('hex');
        const expires = x.days ? new Date(Date.now() + x.days * 86_400_000).toISOString() : null;
        const r = await svc.call('cm_invite_create', { p_actor: actor, p_space: x.space, p_code_hash: hash, p_max_uses: x.max_uses, p_expires_at: expires });
        return json({ invite_id: r.invite_id, code });
      }
      case 'GET duty': {
        const c = await readCoverage();
        return json({ staffed: c?.staffed === true, last_seen_at: c?.last_seen_at ?? null });
      }
      case 'POST duty': {
        // CM-2 (D5): "I'm on duty" for the owner. The database function checks that the actor is the owner or staff.
        const x = await body(req, dutyBody);
        if (!x) return bad();
        const c = await dutySet(actor, x.on);
        return json({ staffed: c.staffed, last_seen_at: c.last_seen_at });
      }
      default:
        return notFound();
    }
  } catch (e) {
    return fail(e);
  }
}

/** Groups of a site, paged past the 1000-row cap (`groups` is site scoped). Replaced by tests. */
export type GroupsReader = (site: SiteId) => Promise<Array<{ id: number; slug: string; name: string }>>;
let groupsReader: GroupsReader | null = null;
export function useGroupsReader(r: GroupsReader | null): void {
  groupsReader = r;
}
async function listGroups(s: SiteId): Promise<Array<{ id: number; slug: string; name: string }>> {
  if (groupsReader) return groupsReader(s);
  const [{ createServiceRoleClient }, { fetchAllRows }, { forSite }] = await Promise.all([import('@/lib/supabase/server'), import('@/lib/db/fetch-all'), import('@/lib/site/scope')]);
  const db = createServiceRoleClient();
  return fetchAllRows<{ id: number; slug: string; name: string }>(() => forSite(db.from('groups').select('id, slug, name'), s).order('name', { ascending: true }));
}

async function spaceRef(id: number, site_id: SiteId, kind: 'fandom' | 'lounge'): Promise<{ site_id: SiteId; kind: 'fandom' | 'lounge'; group_id: number | null }> {
  // `cm_admin_spaces` has no group id; the public space read has it.
  const all = await cmAnon().call('cm_list_spaces', { p_site: site_id });
  const sp = all.spaces.find((s: CmSpaceRow) => s.id === id);
  return { site_id, kind, group_id: sp?.group_id ?? null };
}

export type { CmFilterTermRow };
