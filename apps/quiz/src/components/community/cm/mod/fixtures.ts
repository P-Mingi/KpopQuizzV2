// Invented data of plan 14.1 for the render tests and the board states of the staff screens. Never imported by a component.

import type { CmAuditRow, CmChannelRow, CmModActionRow, CmQueueDetail, CmQueueItem, CmSpaceView, CmStaffRowView } from '@/lib/community/contract.types';
import type { SheetContext, SheetTarget } from '@/lib/community/action-sheet';
import type { MemberRowView } from '@/lib/community/mod-client';

export const NOW = new Date('2026-11-23T18:40:00.000Z');
const at = (min: number): string => new Date(NOW.getTime() + min * 60000).toISOString();
export const author = (handle: string, flair: 'Mod' | 'Admin' | 'Owner' | null = null): CmQueueDetail['context']['before'][number]['author'] => ({ id: `u-${handle}`, handle, name: handle, avatar: null, flair });

export const SPACE: CmSpaceView = {
  id: 7, site_id: 'kpop', kind: 'fandom', group_id: 1, slug: 'stray-kids', name: 'Stray Kids', fandom_name: 'STAY', tagline: 'For STAY', welcome: 'Welcome to the STAY space.', color: '#E8457A', text_color: '#FFFFFF',
  status: 'open', access: 'open', rules_extra: ['One quiz link per message.'], rules_extra_pending: ['One quiz link per message.', 'Say which group you mean when you share news.'],
  settings: { join_notices: true, default_tab: 'posts' }, member_count: 120, last_activity_at: at(-5), opened_at: at(-9000), rested_at: null, created_by: null, created_at: at(-9000), updated_at: at(-5),
  posted_today: 4, last_message_at: at(-5), board_channel_id: 1, chat_channel_id: 2, open_event_room: 4, staff: [], 
};
export const LOUNGE: CmSpaceView = { ...SPACE, id: 1, kind: 'lounge', slug: 'lounge', name: 'K-pop Lounge', fandom_name: null, open_event_room: null, rules_extra_pending: null, rules_extra: [] };

const ch = (o: Partial<CmChannelRow> & Pick<CmChannelRow, 'id' | 'kind' | 'slug' | 'name'>): CmChannelRow => ({
  space_id: 7, topic: null, sort: o.id, status: 'open', read_role: 'member', min_write_role: 'member', slow_mode_s: 0, slow_temp_s: null, slow_temp_until: null, slow_temp_new_only: false,
  locked_until: null, spoiler_room: false, starts_at: null, ends_at: null, last_seq: 0, last_message_at: null, created_by: null, created_at: at(-9000), updated_at: at(-9000), ...o,
});
export const CHANNELS: CmChannelRow[] = [
  ch({ id: 1, kind: 'board', slug: 'posts', name: 'Posts', read_role: 'public' }),
  ch({ id: 2, kind: 'chat', slug: 'general', name: 'general', slow_mode_s: 5 }),
  ch({ id: 4, kind: 'event', slug: 'comeback-week', name: 'Comeback week: 1 to 7 Dec', starts_at: '2026-12-01T00:00:00.000Z', ends_at: '2026-12-07T23:59:00.000Z' }),
  ch({ id: 5, kind: 'mod', slug: 'mod', name: 'Mod room', read_role: 'staff' }),
];

export const item = (o: Partial<CmQueueItem> = {}): CmQueueItem => ({
  key: 't:message:1', source: 'reports', priority: 1, created_at: at(-60), sla_due_at: at(660), space_id: 7, channel_id: 2, target: { type: 'message', id: '1' }, title: 'raw', reasons: ['insult'],
  report_ids: [11, 12, 13], report_count: 3, appeal_id: null, hidden: false, assigned_to: null, author: { id: 'u-pablo_atiny', handle: 'pablo_atiny' }, excerpt: null, ...o,
});
export const P0 = item({ key: 't:message:88', source: 'held', priority: 0, created_at: at(-8), sla_due_at: at(22), target: { type: 'message', id: '88' }, reasons: ['sasaeng'], report_ids: [21], report_count: 1, author: { id: 'u-jae_newbie', handle: 'jae_newbie' }, excerpt: 'Do you know which hotel they...' });
export const FLAG = item({ key: 't:message:2', source: 'flags', priority: 1, created_at: at(-180), sla_due_at: at(540), reasons: ['other'], report_ids: [31], report_count: 1, author: { id: 'u-noor_once', handle: 'noor_once' } });
export const CLUSTER = item({ assigned_to: { id: 'u-lucie_stay', handle: 'lucie_stay', name: 'Lucie' } as CmQueueItem['assigned_to'] });
export const APPEAL = item({ key: 'appeal:41', source: 'appeals', priority: 2, created_at: at(-1440), sla_due_at: at(6 * 1440 + 30), target: { type: 'appeal', id: '41' }, title: 'Appeal by @yuna_dive · hide + mute', reasons: [], report_ids: [], report_count: 0, appeal_id: 41, author: { id: 'u-yuna_dive', handle: 'yuna_dive' }, excerpt: 'I did not mean to start a rumour.' });
export const N1 = item({ key: 'n1', author: { id: 'u-noor_once', handle: 'noor_once' } });
export const N2 = item({ key: 'n2', author: { id: 'u-noor_once', handle: 'noor_once' }, created_at: at(-30) });

const msg = (id: number, seq: number, handle: string, body: string, min: number, extra: Partial<CmQueueDetail['context']['before'][number]> = {}): CmQueueDetail['context']['before'][number] => ({
  id, seq, author: author(handle), body, gif: null, status: 'visible', at: at(min), reported: false, ...extra,
});
export const DETAIL_P0: CmQueueDetail = {
  item: P0, snapshot: {},
  context: {
    before: [msg(85, 85, 'sol_moa', 'The tour dates are on the official site now.', -53), msg(86, 86, 'hanbyul_skz', 'Seoul and two more cities, right?', -51)],
    target: msg(88, 88, 'jae_newbie', 'Do you know which hotel they stay at?', -48, { status: 'held', reported: true }),
    after: [msg(89, 89, 'lucie_stay', 'Only official news here, please. Rule R3.', -47), msg(90, 90, 'sol_moa', 'Back to the quiz, I got 8 out of 10.', -45)],
  },
  author: { id: 'u-jae_newbie', handle: 'jae_newbie', account_age_days: 1, is_new_member: true, sanctions_here: 0, prior_upheld_reports: 0 },
  reporters: [], appeal: null,
};
export const DETAIL_CLUSTER: CmQueueDetail = {
  ...DETAIL_P0, item: CLUSTER,
  author: { id: 'u-pablo_atiny', handle: 'pablo_atiny', account_age_days: 150, is_new_member: false, sanctions_here: 0, prior_upheld_reports: 1 },
  reporters: [
    { id: 'u-sol_moa', handle: 'sol_moa', reliability: 'reliable', led_to_action: 9, of: 10, reason: 'insult', at: at(-60) },
    { id: 'u-hanbyul_skz', handle: 'hanbyul_skz', reliability: 'reliable', led_to_action: 8, of: 8, reason: 'insult', at: at(-50) },
    { id: 'u-yuna_dive', handle: 'yuna_dive', reliability: 'new', led_to_action: 0, of: 0, reason: 'insult', at: at(-40) },
  ],
};

const row = (o: Partial<CmModActionRow>): CmModActionRow => ({
  id: 1, at: '2026-11-23T18:40:00.000Z', site_id: 'kpop', space_id: 7, actor_id: 'u-lucie_stay', actor_role: 'moderator', action: 'hide', target_type: 'message', target_id: '88412', target_user: 'u-yuna_dive',
  rule: 'R2', reason: 'Your message spread a dating rumour about a member.', automated: false, duration_s: null, report_id: 5531, appeal_id: null, bundle_id: 123, detail: {}, notice_sent_at: null, ...o,
});
export const APPEAL_ROWS = [row({ id: 1 }), row({ id: 2, action: 'mute', duration_s: 86400 })];
export const DETAIL_APPEAL: CmQueueDetail = {
  ...DETAIL_P0, item: APPEAL, reporters: [], author: null,
  context: { before: [], target: msg(88412, 1, 'yuna_dive', 'A message that claims a member is dating someone.', -1500, { status: 'hidden' }), after: [] },
  appeal: { id: 41, bundle_id: 123, action_id: 1, user_id: 'u-yuna_dive', body: 'I did not mean to start a rumour. I will keep to the music from now on.', status: 'open', assigned_to: 'u-dawoon', due_at: at(6 * 1440), decided_by: null, decided_at: null, decision_note: null, created_at: '2026-11-23T19:05:00.000Z', action_rows: APPEAL_ROWS },
};

export const TARGET: SheetTarget = {
  type: 'message', id: '88412', spaceId: 7, site: 'kpop', spaceName: 'STAY', spaceSlug: 'stray-kids', channel: { id: 2, slug: 'general' }, authorHandle: 'yuna_dive', noun: 'message',
  excerpt: "A message about a member's private life.", reasons: ['private_life'], reportCount: 1, reportId: 5531, status: 'visible',
};
export const ctx = (role: SheetContext['role'] = 'moderator', t: Partial<SheetTarget> = {}): SheetContext => ({ role, target: { ...TARGET, ...t }, spaceRules: ['Stream party links go in the pinned post.'], now: NOW });

export const STAFF: CmStaffRowView[] = [
  { user: author('mingi', 'Owner')!, role: 'owner', space_id: null, probation_until: null, actions_30d: 0, reversal_rate: null, appeals_decided: 0, last_staff_action_at: at(-100), away: false },
  { user: author('dawoon', 'Admin')!, role: 'space_admin', space_id: 7, probation_until: null, actions_30d: 10, reversal_rate: 0, appeals_decided: 1, last_staff_action_at: at(-100), away: false },
  { user: author('teo_army', 'Mod')!, role: 'moderator', space_id: 7, probation_until: '2026-12-15T00:00:00.000Z', actions_30d: 2, reversal_rate: null, appeals_decided: 0, last_staff_action_at: at(-100), away: false },
  { user: author('lucie_stay', 'Mod')!, role: 'moderator', space_id: 7, probation_until: null, actions_30d: 0, reversal_rate: null, appeals_decided: 0, last_staff_action_at: at(-32 * 1440), away: true },
];
export const MEMBER: MemberRowView = {
  user: author('hanbyul_skz')!, role: 'member', probation_until: null, joined_at: at(-90 * 1440), tier: 'trusted',
  sanctions: [{ kind: 'mute', ends_at: at(1440), rule: 'R5' }], notes: [{ id: 1, body: 'Asked for a rule explanation.', at: at(-1440) }],
};

export const AUDIT: CmAuditRow[] = [
  { id: 3, at: '2026-11-23T18:41:00.000Z', bundle_id: 123, actor: { id: 'u-lucie_stay', handle: 'lucie_stay' }, actor_role: 'moderator', action: 'hide', target_type: 'message', target_id: '88412', target_user: { id: 'u-yuna_dive', handle: 'yuna_dive' }, rule: 'R2', reason: 'Your message spread a dating rumour about a member.', automated: false, duration_s: null, report_id: 5531, appeal_id: null },
  { id: 2, at: '2026-11-23T18:41:00.000Z', bundle_id: 123, actor: { id: 'u-lucie_stay', handle: 'lucie_stay' }, actor_role: 'moderator', action: 'mute', target_type: 'member', target_id: 'u-yuna_dive', target_user: { id: 'u-yuna_dive', handle: 'yuna_dive' }, rule: 'R2', reason: 'Your message spread a dating rumour about a member.', automated: false, duration_s: 86400, report_id: 5531, appeal_id: null },
  { id: 1, at: '2026-11-23T17:20:00.000Z', bundle_id: 120, actor: null, actor_role: 'system', action: 'hide', target_type: 'message', target_id: '88100', target_user: null, rule: 'R1', reason: 'Hidden automatically after 3 reports, waiting for a moderator.', automated: true, duration_s: null, report_id: 5528, appeal_id: null },
];
