import { describe, expect, it } from 'vitest';

import {
  ACTION_DEFS, ACTION_IDS, MAX_ACTIONS, buildBulkBodies, buildModActBody, buildPreview, canConfirm, chipsOf, decisionActions, dismissBody, doneMessage, effectiveReason,
  emailLine, escalateBody, initialDraft, isUndoable, minRoleOf, notifyEmail, previewNotice, reasonTemplate, roleGate, ruleChips, sheetErrorText, staffMenuItems,
  suggestRule, templateLine, togglePick, validateDecision, validateGifBlock, REFUSED_TEXT, PROBATION_TITLE,
} from './action-sheet';
import { can, STAFF_ROLES } from './permissions';
import { buildStatement } from './server/notices';
import { LOCKDOWN_MAX_SECONDS, MIN_ROLE, ROLE_RANK } from './types';

import type { DecisionDraft, SheetContext, SheetTarget } from './action-sheet';
import type { StaffRole } from './permissions';

const NOW = new Date('2026-11-23T18:40:00.000Z');
const TARGET: SheetTarget = {
  type: 'message', id: '88412', spaceId: 7, site: 'kpop', spaceName: 'STAY', spaceSlug: 'stray-kids', channel: { id: 3, slug: 'general' },
  authorHandle: 'yuna_dive', noun: 'message', excerpt: 'A message about a member.', reasons: ['private_life'], reportCount: 1, reportId: 5531, status: 'visible',
};
const ctx = (role: StaffRole, t: Partial<SheetTarget> = {}, rules: string[] = ['One quiz link per message.']): SheetContext => ({ role, target: { ...TARGET, ...t }, spaceRules: rules, now: NOW });
const draft = (picks: DecisionDraft['picks'], rule: DecisionDraft['rule'] = 'R2', reason: string | null = null): DecisionDraft => ({ picks, rule, reason });

describe('catalog against MIN_ROLE and the permission matrix', () => {
  it('every action of the catalog has a MIN_ROLE key that exists', () => {
    for (const id of ACTION_IDS) expect(MIN_ROLE[ACTION_DEFS[id].minKey], id).toBeDefined();
  });

  // table: every action that has a cell in the 6.2 matrix, against each of the five staff columns
  const rows = ACTION_IDS.filter((i) => ACTION_DEFS[i].perm !== null).flatMap((id) => STAFF_ROLES.map((role) => [id, role] as const));
  it.each(rows)('%s for %s: the sheet gate equals the matrix cell and MIN_ROLE', (id, role) => {
    const perm = ACTION_DEFS[id].perm!;
    const matrixAllows = ['Y', 'L'].includes(can(role, perm).code) ? can(role, perm).allowed || can(role, perm).code === 'L' : false;
    const byRank = ROLE_RANK[role] >= ROLE_RANK[minRoleOf(id)];
    expect(roleGate(role, id).allowed).toBe(byRank);
    // lockdown is Y with a per-minute cap for admins and moderators: the cell says yes
    expect(matrixAllows).toBe(byRank);
  });

  it('min role is the one of MIN_ROLE for the duration (mute short and long, ban timed and permanent)', () => {
    expect(minRoleOf('mute_1h')).toBe(MIN_ROLE.mute_short);
    expect(minRoleOf('mute_24h')).toBe(MIN_ROLE.mute_short);
    expect(minRoleOf('mute_7d')).toBe(MIN_ROLE.mute_long);
    expect(minRoleOf('ban_7d')).toBe(MIN_ROLE.ban_timed);
    expect(minRoleOf('ban_perm')).toBe(MIN_ROLE.ban_permanent);
    expect(minRoleOf('cban_perm')).toBe(MIN_ROLE.community_ban);
    expect(minRoleOf('delete')).toBe('moderator');
  });

  it('a probation moderator keeps hide, warn, mute 1 h and 24 h and loses the heavier ones with the board words', () => {
    for (const id of ['hide', 'warn', 'mute_1h', 'mute_24h'] as const) expect(roleGate('probation', id).allowed).toBe(true);
    for (const id of ['mute_7d', 'ban_7d', 'ban_30d', 'ban_perm'] as const) expect(roleGate('probation', id)).toEqual({ allowed: false, why: PROBATION_TITLE });
    expect(roleGate('moderator', 'ban_perm').why).toBe('Space admins only');
    expect(roleGate('space_admin', 'cmute_24h').why).toBe('Global staff only');
    expect(roleGate('global_admin', 'cban_perm').allowed).toBe(true);
  });
});

describe('picks', () => {
  it('a content action, a sanction and a community action each swap inside their group', () => {
    let p = togglePick([], 'hide');
    p = togglePick(p, 'mute_24h');
    expect(p).toEqual(['hide', 'mute_24h']);
    p = togglePick(p, 'ban_7d');
    expect(p).toEqual(['hide', 'ban_7d']);
    p = togglePick(p, 'delete');
    expect(p).toEqual(['ban_7d', 'delete']);
    expect(togglePick(p, 'ban_7d')).toEqual(['delete']);
  });
  it('lock and unlock exclude each other', () => expect(togglePick(['lock'], 'unlock')).toEqual(['unlock']));
  it('chips only list what applies to the target and its status', () => {
    const ids = (c: SheetContext): string[] => chipsOf('content', c, draft([])).map((x) => x.id);
    expect(ids(ctx('moderator'))).toEqual(['hide', 'delete']);
    expect(ids(ctx('moderator', { status: 'hidden' }))).toEqual(['delete', 'restore']);
    expect(ids(ctx('moderator', { status: 'held' }))).toEqual(['hide', 'delete', 'approve']);
  });
});

describe('rules and reason templates', () => {
  it('has a template for R1 to R10, with the item word of the target', () => {
    for (let n = 1; n <= 10; n++) expect(reasonTemplate(`R${n}` as 'R1', 'post', []), `R${n}`).toMatch(/^Your post /);
    expect(reasonTemplate('R2', 'message', [])).toBe('Your message spread a dating rumour about a member.');
  });
  it('a space rule uses its own text and an unset one is empty', () => {
    expect(reasonTemplate('S1', 'message', ['Stream links go in the pinned post'])).toBe('Stream links go in the pinned post.');
    expect(reasonTemplate('S2', 'message', ['x'])).toBe('');
  });
  it('S chips are disabled until the space sets that rule', () => {
    const chips = ruleChips(draft([]), ['One']);
    expect(chips.find((c) => c.code === 'S1')!.disabled).toBe(false);
    expect(chips.find((c) => c.code === 'S2')!.disabled).toBe(true);
    expect(chips.filter((c) => c.code.startsWith('R'))).toHaveLength(10);
  });
  it('suggests the rule of the first report reason and follows an edit', () => {
    expect(suggestRule(['private_life'], [])).toBe('R2');
    expect(suggestRule(['other', 'sasaeng'], [])).toBe('R3');
    const c = ctx('moderator');
    expect(templateLine(draft(['hide']), c)).toBe('Template for R2, edit freely.');
    expect(templateLine(draft(['hide'], 'R2', 'Own words.'), c)).toContain('Edited from the R2 template');
    expect(initialDraft(c, ['hide', 'lock']).picks).toEqual(['hide']);
  });
});

describe('validation mirrors cm_mod_act', () => {
  const codes = (d: DecisionDraft, c = ctx('moderator')): string[] => validateDecision(d, c).map((i) => i.code);
  it('needs 1 to 4 actions', () => {
    expect(codes(draft([]))).toEqual(['no_action']);
    expect(codes(draft(['hide', 'mute_24h', 'age_hold', 'mark_spoiler', 'lock']))).toContain('too_many');
    expect(MAX_ACTIONS).toBe(4);
  });
  it('a restricting action needs a rule and a reason; the template counts as a reason', () => {
    expect(codes(draft(['hide'], null))).toEqual(['rule_required', 'reason_required']);
    expect(codes(draft(['hide'], 'R2'))).toEqual([]);
    expect(codes(draft(['hide'], 'R2', '   '))).toEqual(['reason_required']);
    expect(codes(draft(['hide'], 'R2', 'x'.repeat(501)))).toEqual(['reason_too_long']);
    expect(codes(draft(['hide'], 'S2'))).toEqual(['rule_unset', 'reason_required']);
  });
  it('a non restricting decision needs neither', () => {
    expect(codes(draft(['lock'], null))).toEqual([]);
    expect(codes(draft(['approve'], null), ctx('moderator', { status: 'held' }))).toEqual([]);
  });
  it('a role below the minimum is refused for that action only', () => {
    expect(codes(draft(['hide', 'ban_7d']), ctx('probation'))).toEqual(['not_allowed']);
    expect(validateDecision(draft(['ban_perm']), ctx('moderator'))[0]!.message).toBe('Space admins only');
  });
  it('move needs a destination, slow mode and lockdown need a duration from the lists', () => {
    expect(codes(draft(['move'], null))).toEqual(['detail_missing']);
    expect(codes({ ...draft(['move'], null), toSpace: 9 })).toEqual([]);
    expect(codes({ ...draft(['slow_mode'], null), slowSeconds: 7, forSeconds: 600 })).toEqual(['duration_invalid']);
    expect(codes({ ...draft(['slow_mode'], null), slowSeconds: 30, forSeconds: 4000 })).toEqual(['duration_invalid']);
    expect(codes({ ...draft(['slow_mode'], null), slowSeconds: 30, forSeconds: 3600 })).toEqual([]);
    expect(codes({ ...draft(['lockdown'], null), forSeconds: LOCKDOWN_MAX_SECONDS.moderator + 1 })).toEqual(['duration_invalid']);
    expect(codes({ ...draft(['lockdown'], null), forSeconds: 900 })).toEqual([]);
    // the owner stops at 7 days like the database: no open end (CM-1b)
    expect(codes({ ...draft(['lockdown'], null), forSeconds: LOCKDOWN_MAX_SECONDS.owner }, ctx('owner'))).toEqual([]);
    expect(codes({ ...draft(['lockdown'], null), forSeconds: LOCKDOWN_MAX_SECONDS.owner + 1 }, ctx('owner'))).toEqual(['duration_invalid']);
  });
  it('canConfirm follows the issues', () => {
    expect(canConfirm(draft(['hide']), ctx('moderator'))).toBe(true);
    expect(canConfirm(draft(['hide'], 'R2', ''), ctx('moderator'))).toBe(false);
  });
});

describe('the ModActBody', () => {
  it('Hide + Mute 24 h on a message with a report', () => {
    const b = buildModActBody(draft(['hide', 'mute_24h']), ctx('moderator'));
    expect(b).toEqual({
      space: 7, target_type: 'message', target_id: '88412', actions: [{ action: 'hide' }, { action: 'mute', duration_s: 86400 }], rule: 'R2',
      reason: 'Your message spread a dating rumour about a member.', report: 5531,
    });
  });
  it('permanent ban has a null duration; a non restricting decision carries no rule or reason', () => {
    expect(decisionActions(draft(['ban_perm']))).toEqual([{ action: 'ban', duration_s: null }]);
    const b = buildModActBody(draft(['lock'], 'R2'), ctx('moderator', { type: 'post', reportId: null }));
    expect(b).toEqual({ space: 7, target_type: 'post', target_id: '88412', actions: [{ action: 'lock' }] });
  });
  it('dismiss, escalate and bulk', () => {
    expect(dismissBody(TARGET)).toMatchObject({ actions: [{ action: 'report_dismiss' }], report: 5531 });
    expect(dismissBody({ ...TARGET, reportId: null })).toBeNull();
    expect(escalateBody(TARGET, ' Sent to the owner. ').reason).toBe('Sent to the owner.');
    const bodies = buildBulkBodies(draft(['hide', 'mute_24h']), [ctx('moderator'), ctx('moderator', { id: '88413' })]);
    expect(bodies.map((x) => x.actions.map((a) => a.action))).toEqual([['hide', 'mute'], ['hide']]);
  });
});

describe('the preview is what the fan reads', () => {
  const cases: Array<[string, DecisionDraft, StaffRole?]> = [
    ['hide', draft(['hide'])],
    ['hide and mute 24 h', draft(['hide', 'mute_24h'])],
    ['warn with an edited reason', draft(['warn'], 'R5', 'Please keep it kind.')],
    ['ban 30 d', draft(['ban_30d'], 'R3')],
    ['space rule', draft(['hide'], 'S1')],
  ];
  it.each(cases)('%s equals buildStatement of the notice built from the form', (_n, d, role) => {
    const c = ctx(role ?? 'moderator');
    const notice = previewNotice(d, c)!;
    expect(buildPreview(d, c)).toEqual(buildStatement(notice));
    const s = buildPreview(d, c)!;
    expect(s.parts.map((p) => p.label)).toEqual(['What we did', 'Why', 'The facts', 'How we decided', 'Your message (visible only to you)', 'Your options']);
    expect(s.parts[2]!.lines).toEqual([effectiveReason(d, c).trim()]);
  });
  it('quotes the board texts for hide + mute 24 h on R2', () => {
    const s = buildPreview(draft(['hide', 'mute_24h']), ctx('moderator'))!;
    expect(s.title).toBe('We removed your message in #general of STAY space.');
    expect(s.parts[0]!.lines).toEqual(['Removed.', 'You are muted in STAY space for 24 hours, until 24 Nov 2026, 18:40 UTC.']);
    expect(s.parts[1]!.lines).toEqual(['Rule R2: talk about the work, not the private life.']);
    expect(s.parts[3]!.lines).toEqual(['A moderator decided.']);
    expect(s.parts[5]!.lines.join(' ')).toContain('Appeal within 6 months');
  });
  it('sends no notice when nothing restricts and never names the moderator', () => {
    expect(buildPreview(draft(['lock'], null), ctx('moderator'))).toBeNull();
    expect(JSON.stringify(buildPreview(draft(['hide']), ctx('moderator', {}, [])))).not.toMatch(/lucie|moderator_handle/i);
  });
});

describe('email, undo, done, errors', () => {
  it('heavy: mute 24 h or more, any ban, a post hidden', () => {
    expect(notifyEmail([{ action: 'mute', duration_s: 3600 }], 'message')).toBe(false);
    expect(notifyEmail([{ action: 'mute', duration_s: 86400 }], 'message')).toBe(true);
    expect(notifyEmail([{ action: 'ban', duration_s: null }], 'message')).toBe(true);
    expect(notifyEmail([{ action: 'hide' }], 'post')).toBe(true);
    expect(notifyEmail([{ action: 'hide' }], 'message')).toBe(false);
    expect(notifyEmail([{ action: 'lock' }], 'post')).toBe(false);
    expect(emailLine(true)).toBe('yes, automatic for a mute of 24 h or more and any ban');
    expect(emailLine(false)).toBe('no, in-app notice only');
  });
  it('undo for hide, delete, mute, ban, community, age hold, lock and warn, not for approve or dismiss', () => {
    for (const a of ['hide', 'delete', 'mute', 'ban', 'community_mute', 'community_ban', 'age_hold', 'lock', 'warn'] as const) expect(isUndoable([{ action: a }]), a).toBe(true);
    for (const a of ['approve', 'report_dismiss', 'escalate', 'restore'] as const) expect(isUndoable([{ action: a }]), a).toBe(false);
  });
  it('toast words', () => {
    expect(doneMessage({ notice_id: 12, actions: ['hide'], undo_seconds: 10 })).toBe('Done. The fan got a notice.');
    expect(doneMessage({ notice_id: null, actions: ['hide'], undo_seconds: 10 })).toBe('Message hidden.');
    expect(doneMessage({ notice_id: null, actions: ['lock'], undo_seconds: 10 })).toBe('Done.');
  });
  it('a refusal reads the board words and offers Escalate', () => {
    expect(sheetErrorText('forbidden', 'x')).toEqual({ text: REFUSED_TEXT, offerEscalate: true });
    expect(sheetErrorText('rate_limited', 'Slow down.')).toEqual({ text: 'Slow down.', offerEscalate: false });
  });
});

describe('the staff menu', () => {
  it('lists hide, warn, mute, ban, pin for a message and adds Block this GIF everywhere for a moderator', () => {
    expect(staffMenuItems('moderator', 'message').map((i) => i.id)).toEqual(['hide', 'warn', 'mute', 'ban', 'pin', 'spoiler']);
    expect(staffMenuItems('moderator', 'message', true).map((i) => i.label).at(-1)).toBe('Block this GIF everywhere');
    expect(staffMenuItems('moderator', 'post').map((i) => i.id)).toEqual(['hide', 'warn', 'mute', 'ban', 'pin', 'lock', 'spoiler', 'move']);
    expect(staffMenuItems('moderator', 'comment').map((i) => i.id)).not.toContain('pin');
  });
  it('probation: ban and pin disabled, the GIF block hidden', () => {
    const m = staffMenuItems('probation', 'message', true);
    expect(m.find((i) => i.id === 'ban')).toMatchObject({ disabled: true, why: PROBATION_TITLE });
    expect(m.find((i) => i.id === 'pin')).toMatchObject({ disabled: true });
    expect(m.find((i) => i.id === 'hide')!.disabled).toBe(false);
    expect(m.find((i) => i.id === 'block_gif')).toBeUndefined();
  });
  it('every item that opens the sheet preselects picks that exist and apply to the kind', () => {
    for (const role of STAFF_ROLES) for (const kind of ['message', 'post', 'comment'] as const) {
      for (const i of staffMenuItems(role, kind, true)) for (const p of i.picks) expect(ACTION_DEFS[p].targets).toContain(kind);
    }
  });
});

describe('Block this GIF everywhere', () => {
  it('needs a rule and a reason', () => {
    expect(validateGifBlock({ rule: null, reason: '' }, []).map((i) => i.code)).toEqual(['rule_required', 'reason_required']);
    expect(validateGifBlock({ rule: 'R5', reason: 'This GIF is used to mock other fandoms.' }, [])).toEqual([]);
  });
});
