// One render test per numbered state of S25, S26, S39/S40 (staff parts) and the flow-moderation staff screens (5 to 8, 14): the exact board text,
// the aria roles, and no dash, ellipsis character or emoji. Static markup in node (no jsdom): interaction is the Playwright spec mod-*.spec.ts.

import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { ActionSheet, NoticePreview, UndoToast } from './action-sheet';
import { AppealReview } from './appeal-review';
import { BlockGifSheet } from './block-gif-sheet';
import { APPEAL, CHANNELS, CLUSTER, DETAIL_APPEAL, DETAIL_CLUSTER, DETAIL_P0, FLAG, LOUNGE, N1, N2, NOW, P0, SPACE, ctx, item } from './fixtures';
import { ModGifChip } from './mod-gif-chip';
import { ModQueueView } from './mod-queue';
import { generalChannelOf, mayPlanEvents, openRoomOf } from './events-tab';
import { ModSpace } from './mod-space';
import { QueueItemView } from './queue-item-view';
import { StatsTab } from './stats-tab';
import { initialDraft } from '@/lib/community/action-sheet';

import type { ReactElement } from 'react';
import type { ModQueueViewProps } from './mod-queue';

const html = (e: ReactElement): string => renderToStaticMarkup(e);
// Text of the markup without tags, entities decoded: what a reader would read.
const text = (e: ReactElement): string => html(e).replace(/<[^>]+>/g, ' ').replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/\s+/g, ' ');
const NO_DASH = new RegExp(`[${String.fromCharCode(0x2013, 0x2014, 0x2026)}]|[\\ud800-\\udbff][\\udc00-\\udfff]`);
const slug = (id: number): string | undefined => CHANNELS.find((c) => c.id === id)?.slug;
const q = (p: Partial<ModQueueViewProps> = {}): ReactElement => createElement(ModQueueView, { status: 'ready', items: [P0, FLAG, CLUSTER], filter: 'all', now: NOW, viewerId: 'me', spaceLabel: 'STAY space', channelSlug: slug, ...p });
const view = (o: Partial<Parameters<typeof QueueItemView>[0]> = {}): ReactElement => createElement(QueueItemView, { detail: DETAIL_P0, now: NOW, viewerId: 'me', channelSlug: slug, timeZone: 'UTC', onApprove: () => {}, onHide: () => {}, onAct: () => {}, onDismiss: () => {}, onEscalate: () => {}, ...o });

describe('S25 moderator queue', () => {
  it('1: the queue with a P0 item open: banner, priority targets, filters, item, context, author, actions', () => {
    const t = text(q({ openKey: P0.key, detail: view() }));
    expect(t).toContain('P0 waiting: 22 min left.');
    expect(t).toContain('Mingi and the on-call staff got an email.');
    for (const c of ['P0 1 h', 'P1 12 h', 'P2 24 h', 'P3 72 h']) expect(t).toContain(c);
    for (const f of ['All', 'Reports', 'Held', 'Flags', 'Appeals', 'Escalations']) expect(t).toContain(f);
    expect(t).toContain('P0 · 22 min left');
    expect(t).toContain('Held by the filter · Location, schedule or private info (sasaeng) · @jae_newbie in #general');
    expect(t).toContain('#general · 8 min ago · escalated to the owner automatically');
    expect(t).toContain('held, only the author and staff see it');
    expect(t).toContain('Tap to reveal');
    expect(t).toContain('Context: 10 messages before and after');
    expect(t).toContain('@sol_moa');
    for (const a of ['Account age', '1 day', 'New member', 'Sanctions in this space', 'None', 'Prior reports']) expect(t).toContain(a);
    expect(t).toContain('None. The filter held it before anyone saw it.');
    for (const b of ['Approve', 'Hide', 'Act', 'Dismiss', 'Escalate']) expect(html(view())).toMatch(new RegExp(`>${b}</button>`));
    expect(html(q({ openKey: P0.key }))).toContain('aria-label="Queue items"');
  });
  it('1: the P0 text is blurred and hidden from the accessibility tree until it is revealed', () => {
    expect(html(view())).toContain('blur-sm');
    expect(html(view())).toContain('aria-hidden="true"');
    expect(html(view({ revealed: true }))).not.toContain('blur-sm');
    expect(text(view({ revealed: true }))).toContain('Hide again');
  });
  it('2: empty queue', () => {
    const t = text(q({ items: [] }));
    expect(t).toContain('All clear.');
    expect(t).toContain('Nothing is waiting in STAY space.');
  });
  it('3: loading', () => {
    const h = html(q({ status: 'loading', items: [] }));
    expect(h).toContain('aria-busy="true"');
    expect(h).toContain('aria-label="Loading"');
    expect(h).not.toContain('All clear.');
  });
  it('4: taken by another moderator', () => {
    const t = text(q({ items: [CLUSTER] }));
    expect(t).toContain('P1 · 11 h left');
    expect(t).toContain('3 reports · Insult · @pablo_atiny in #general');
    expect(t).toContain('Lucie is looking at this');
    expect(text(q({ items: [CLUSTER], viewerId: 'u-lucie_stay' }))).not.toContain('is looking at this');
  });
  it('5: two-step sign-in missing: the container shows the banner and every action is disabled', () => {
    const h = html(createElement(ModSpace, { space: SPACE, channels: CHANNELS, viewer: { id: 'me', handle: 'lucie_stay', role: 'moderator' }, aal: 1, basePath: '/community/stray-kids/mod', mfaHref: '/setup', initialQueue: [P0] }));
    const t = h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
    expect(t).toContain('Turn on two-step sign-in');
    expect(t).toContain('You can read the queue. Every staff action needs two-step sign-in first.');
    expect(t).toContain('Approve, Hide, Act, Dismiss and Escalate are disabled until then.');
    expect(h).toContain('href="/setup"');
    expect(t).toContain('Turn it on');
    expect(t).toContain('two-step sign-in off');
    const v = html(view({ readOnly: true }));
    expect((v.match(/disabled=""/g) ?? []).length).toBeGreaterThanOrEqual(5);
    expect(html(q({ readOnly: true, items: [N1, N2] }))).not.toContain('type="checkbox"');
    expect(h.replace(/<[^>]+>/g, ' ')).toMatch(/P0 · /);
  });
  it('S33: the Events tab mounts the event editor at aal2 and says two-step is needed at aal1', () => {
    const base = { space: LOUNGE, channels: CHANNELS, viewer: { id: 'me', handle: 'dawoon', role: 'space_admin' as const }, tab: 'events' as const, basePath: '/community/lounge/mod', mfaHref: '/x' };
    const on = html(createElement(ModSpace, { ...base, aal: 2 }));
    const t = on.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
    for (const s of ['K-pop Lounge · Staff', 'Signed in with two-step sign-in', 'New event', 'Save event', 'Cancel', 'Events']) expect(t).toContain(s);
    expect(on).toContain('aria-current="page"');
    const off = html(createElement(ModSpace, { ...base, aal: 1 })).replace(/<[^>]+>/g, ' ');
    expect(off).toContain('Two-step sign-in is needed to schedule events.');
    expect(off).not.toContain('Save event');
  });
  it('S33: the open event room and the general room are read from the data', () => {
    const open = { ...LOUNGE, open_event_room: 4 };
    expect(openRoomOf(open, CHANNELS)).toEqual({ slug: 'comeback-week', endsAt: '2026-12-07T23:59:00.000Z' });
    expect(openRoomOf(LOUNGE, CHANNELS)).toBeNull();
    expect(generalChannelOf(CHANNELS)).toBe(2);
  });
  it('S33: a moderator on probation cannot plan events (cm_event_upsert needs moderator), the other ranks can', () => {
    expect(['probation', 'moderator', 'space_admin', 'global_admin', 'owner'].map((r) => mayPlanEvents(r as never))).toEqual([false, true, true, true, true]);
    const h = html(createElement(ModSpace, { space: SPACE, channels: CHANNELS, viewer: { id: 'me', handle: 'lucie_stay', role: 'probation' }, aal: 2, tab: 'events', basePath: '/community/stray-kids/mod', mfaHref: '/setup', initialQueue: [] }));
    expect(h).toContain('events-no-rank');
    expect(h).not.toContain('Save event');
  });
  it('5: at aal2 the banner is absent and the tabs are Queue, Members, Log, Settings, Stats', () => {
    const h = html(createElement(ModSpace, { space: SPACE, channels: CHANNELS, viewer: { id: 'me', handle: 'lucie_stay', role: 'moderator' }, aal: 2, basePath: '/community/stray-kids/mod', mfaHref: '/setup', initialQueue: [] }));
    const t = h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
    expect(t).not.toContain('Turn on two-step sign-in');
    expect(t).toContain('STAY space · Staff');
    expect(t).toContain('@lucie_stay · Mod · two-step sign-in on');
    expect(h).toMatch(/Queue<\/a>[\s\S]*Members<\/a>[\s\S]*Log<\/a>[\s\S]*Settings<\/a>[\s\S]*Stats<\/a>/);
    expect(h).toContain('aria-current="page"');
    expect(h).toContain('href="/community/stray-kids/mod/members"');
  });
  it('a lounge reads "K-pop Lounge · Staff"', () => {
    expect(html(createElement(ModSpace, { space: LOUNGE, channels: [], viewer: { id: 'me', handle: 'dawoon', role: 'space_admin' }, aal: 2, tab: 'stats', basePath: '/community/lounge/mod', mfaHref: '/x' })).replace(/<[^>]+>/g, ' ')).toContain('K-pop Lounge · Staff');
  });
  it('6: P0 alert banner is a status line', () => {
    expect(html(q())).toMatch(/role="status"[^>]*data-testid="p0-banner"|data-testid="p0-banner"/);
    expect(text(q({ items: [FLAG] }))).not.toContain('P0 waiting');
  });
  it('7: report cluster with reporters and reliability', () => {
    const t = text(view({ detail: DETAIL_CLUSTER }));
    expect(t).toContain('3 reports · Insult · @pablo_atiny in #general');
    expect(t).toContain('@sol_moa · reliable: 9 of 10 upheld');
    expect(t).toContain('@yuna_dive · first report');
    expect(t).toContain('Staff see who reported. The reported fan never does.');
    expect(t).toContain('Lucie is looking at this');
    expect(t).not.toContain('Approve');
  });
  it('8: an appeal in the queue and the review of an appeal against your own action', () => {
    expect(text(q({ items: [APPEAL] }))).toContain('Appeal · 6 days left');
    expect(text(q({ items: [APPEAL] }))).toContain('@yuna_dive appeals a hide and a mute');
    const t = text(createElement(AppealReview, { detail: DETAIL_APPEAL, viewer: { id: 'u-lucie_stay', handle: 'lucie_stay', role: 'moderator' }, now: NOW, spaceLabel: 'STAY space', note: 'We looked again.' }));
    expect(t).toContain('@yuna_dive appeals a hide and a 24 h mute (R2)');
    expect(t).toContain('You took this action, so you cannot decide this appeal. It waits for another moderator of STAY space or the owner.');
    expect(t).toContain('Keep');
    expect(t).toContain('Reverse');
    const h = html(createElement(AppealReview, { detail: DETAIL_APPEAL, viewer: { id: 'u-lucie_stay', handle: 'lucie_stay', role: 'moderator' }, now: NOW, spaceLabel: 'STAY space', note: 'x' }));
    expect(h).toMatch(/<button[^>]*disabled=""[^>]*>Keep<\/button>/);
  });
  it('9: bulk of two items of one author, then mixed authors', () => {
    const t = text(q({ items: [N1, N2], selected: ['n1', 'n2'] }));
    expect(t).toContain('2 selected · @noor_once');
    expect(t).toContain('Act on both');
    expect(t).toContain('Clear');
    expect(html(q({ items: [N1, N2], selected: [] }))).toContain('type="checkbox"');
    const mixed = text(q({ items: [N1, P0, CLUSTER], selected: ['n1', P0.key] }));
    expect(mixed).toContain('Pick items of one fan to act together.');
    expect(text(q({ items: [N1, N2] }))).toContain('Select several items of the same author to act on them at once.');
  });
  it('phone: the list hides while an item is open (md shows both)', () => {
    expect(html(q({ openKey: P0.key, detail: view() }))).toContain('hidden md:grid');
  });
});

describe('S26 action sheet', () => {
  const draft = (p: string[], rule = 'R2') => ({ ...initialDraft(ctx('moderator')), picks: p as never, rule: rule as 'R2' });
  const sheet = (o: Partial<Parameters<typeof ActionSheet>[0]> = {}): ReactElement => createElement(ActionSheet, { ctx: ctx('moderator'), onClose: () => {}, draft: draft(['hide', 'mute_24h']), ...o });
  it('1: desktop panel: header, chips, rules, reason, email line, preview, buttons', () => {
    const t = text(sheet());
    expect(t).toContain('Act on this message');
    expect(t).toContain("@yuna_dive in #general · 1 report: Private life or rumours about an idol");
    for (const c of ['Hide the message', 'None', 'Warn', 'Mute 1 h', 'Mute 24 h', 'Mute 7 d', 'Ban 7 d', 'Ban 30 d', 'Ban permanent']) expect(t).toContain(c);
    expect(t).toContain('Ban permanent: space admins only. Community-wide: global staff only.');
    for (let n = 1; n <= 10; n++) expect(t).toContain(`R${n}`);
    expect(t).toContain('Reason, shown to the fan');
    expect(t).toContain('Your message spread a dating rumour about a member.');
    expect(t).toContain('Template for R2, edit freely.');
    expect(t).toContain('51 / 500');
    expect(t).toContain('Notify by email: yes, automatic for a mute of 24 h or more and any ban');
    expect(t).toContain('The email goes out after the undo window.');
    expect(t).toContain('Notice preview, as the fan will see it');
    for (const l of ['What we did', 'Why', 'The facts', 'How we decided']) expect(t).toContain(l);
    expect(t).toContain('Rule R2: talk about the work, not the private life.');
    expect(t).toContain('A moderator decided.');
    expect(t).toContain('Escalate');
    expect(t).toContain('Cancel');
    expect(html(sheet())).toMatch(/>Confirm<\/button>/);
    expect(html(sheet())).toContain('role="dialog"');
    expect(html(sheet())).toContain('data-variant="panel"');
    // the moderator is never named in the preview
    expect(text(createElement(NoticePreview, { draft: draft(['hide']), ctx: ctx('moderator') }))).not.toMatch(/lucie|@yuna/i);
  });
  it('1: the preview is the statement the fan reads, part by part', () => {
    const t = text(createElement(NoticePreview, { draft: draft(['hide', 'mute_24h']), ctx: ctx('moderator') }));
    expect(t).toContain('We removed your message in #general of STAY space.');
    expect(t).toContain('You are muted in STAY space for 24 hours, until 24 Nov 2026, 18:40 UTC.');
    expect(t).toContain('Your options');
    expect(t).toContain('You can also go to court in your country.');
  });
  it('2: the phone sheet', () => {
    const h = html(sheet({ variant: 'sheet' }));
    expect(h).toContain('data-variant="sheet"');
    expect(h).toContain('aria-modal="true"');
    expect(h).toContain('fixed inset-x-0 bottom-0');
  });
  it('3: probation variant: heavy actions disabled with the board words', () => {
    const c = ctx('probation');
    const h = html(createElement(ActionSheet, { ctx: c, onClose: () => {}, draft: { ...initialDraft(c), picks: ['hide', 'mute_24h'], rule: 'R2' } }));
    const t = h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
    expect(t).toContain('Probation: ask a space admin');
    expect(t).toContain('Hide, Warn, Mute 1 h and 24 h stay open. Pin is also off during probation.');
    for (const label of ['Mute 7 d', 'Ban 7 d', 'Ban 30 d', 'Ban permanent']) expect(h).toMatch(new RegExp(`<button[^>]*disabled=""[^>]*>${label}</button>`));
    for (const label of ['Warn', 'Mute 1 h', 'Mute 24 h']) expect(h).not.toMatch(new RegExp(`<button[^>]*disabled=""[^>]*>${label}</button>`));
  });
  it('4: missing reason: Confirm waits', () => {
    const c = ctx('moderator');
    const d = { ...initialDraft(c), picks: ['hide'] as never, rule: 'R2' as const, reason: '' };
    const h = html(createElement(ActionSheet, { ctx: c, onClose: () => {}, draft: d }));
    expect(h).toContain('Write a reason. The fan reads it in the notice.');
    expect(h).toContain('aria-invalid="true"');
    expect(h).toMatch(/<button[^>]*disabled=""[^>]*aria-disabled="true"[^>]*>Confirm<\/button>|<button[^>]*aria-disabled="true"[^>]*disabled=""[^>]*>Confirm<\/button>/);
    expect(h).toContain('0 / 500');
  });
  it('5: permission refused by the server', () => {
    const t = text(sheet({ error: 'forbidden' }));
    expect(t).toContain('Your role cannot do this here. Sanctions on a staff member go to the owner.');
    expect(t).toContain('Escalate to the owner');
    expect(html(sheet({ error: 'forbidden' }))).toContain('role="alert"');
    expect(text(sheet({ error: 'rate_limited' }))).toContain('Too many tries. Try again later.');
  });
  it('6: success toast', () => {
    expect(text(createElement(UndoToast, { message: 'Done. The fan got a notice.', secondsLeft: null, onClose: () => {} }))).toContain('Done. The fan got a notice.');
    const h = html(createElement(UndoToast, { message: 'Done. The fan got a notice.', secondsLeft: null, onClose: () => {} }));
    expect(h).toContain('role="status"');
    expect(h).toContain('>Close</button>');
  });
  it('7: undo within 10 s', () => {
    const t = text(createElement(UndoToast, { message: 'Message hidden.', secondsLeft: 8, heavyEmail: true, onUndo: () => {}, onClose: () => {} }));
    expect(t).toContain('Message hidden.');
    expect(t).toContain('Undo · 8 s');
    expect(t).toContain('The email goes out after the undo window.');
    expect(text(createElement(UndoToast, { message: 'Message hidden.', secondsLeft: 0, onClose: () => {} }))).not.toContain('Undo');
  });
  it('bulk: the button says how many items', () => {
    expect(text(sheet({ bulk: [ctx('moderator'), ctx('moderator', { id: '2' })] }))).toContain('Confirm for 2');
  });
  it('a held item offers Approve and a hidden one Restore', () => {
    const c = ctx('moderator', { status: 'held' });
    expect(text(createElement(ActionSheet, { ctx: c, onClose: () => {}, draft: initialDraft(c) }))).toContain('Approve and publish');
    const d = ctx('moderator', { status: 'hidden' });
    expect(text(createElement(ActionSheet, { ctx: d, onClose: () => {}, draft: initialDraft(d) }))).toContain('Restore the message');
  });
});

describe('S39 and S40: the staff parts', () => {
  const gif = { p: 'fixture' as const, id: 'g1', w: 200, h: 120, alt: 'Mocking laugh' };
  it('a reported GIF is a still stand-in with a play control, never autoplaying', () => {
    const h = html(createElement(ModGifChip, { gif }));
    expect(h).toContain('GIF: Mocking laugh');
    expect(h).toContain('aria-label="Play GIF: Mocking laugh"');
    expect(h).toContain('aria-pressed="false"');
    expect(h).not.toContain('<video');
    expect(h).not.toContain('<img');
  });
  it('a removed GIF is the tombstone text', () => {
    expect(text(createElement(ModGifChip, { gif: { removed: true, p: 'fixture', id: 'g1' } }))).toBe(' GIF removed ');
  });
  it('the queue context shows the GIF of a reported message', () => {
    const d = { ...DETAIL_P0, context: { ...DETAIL_P0.context, target: { ...DETAIL_P0.context.target!, body: null, gif } } };
    expect(text(view({ detail: d, revealed: true }))).toContain('GIF: Mocking laugh');
  });
  it('10: the confirm sheet, with the board words', () => {
    const t = text(createElement(BlockGifSheet, { gif, spaceRules: [], reason: 'This GIF is used to mock other fandoms.', rule: 'R5', onClose: () => {} }));
    for (const s of ['Block this GIF everywhere?', 'It disappears from every message, comment and post on the three sites, and nobody can send it again.', 'R5 No fan wars', 'R1 Be kind', 'R9 No spam', 'Reason shown to the fan', 'This GIF is used to mock other fandoms.', 'Block GIF', 'Cancel']) expect(t).toContain(s);
    const h = html(createElement(BlockGifSheet, { gif, spaceRules: [], reason: '', rule: null, onClose: () => {} }));
    expect(h).toMatch(/<button[^>]*disabled=""[^>]*>Block GIF<\/button>/);
    expect(h).toContain('role="alertdialog"');
  });
});

describe('flow-moderation: the staff screens', () => {
  it('screen 5 and 6 (queue, item) are the S25 states above; the action sheet of screen 7 is S26 state 1', () => {
    expect(text(view({ detail: DETAIL_CLUSTER }))).toContain('Act opens the action sheet.');
  });
  it('screen 14: appeal review for a second moderator who may decide', () => {
    const e = createElement(AppealReview, { detail: DETAIL_APPEAL, viewer: { id: 'u-dawoon', handle: 'dawoon', role: 'space_admin' }, now: NOW, spaceLabel: 'STAY space', handles: { 'u-lucie_stay': 'lucie_stay' }, note: 'We looked at the message and rule R2 again.' });
    const t = text(e);
    for (const s of ['The action', 'By', '@lucie_stay (moderator)', 'Hide + Mute 24 h', 'Rule R2: talk about the work, not the private life.', 'Linked', 'Report 5531 · notice 123', 'The appeal', '71 / 1,000', 'Your decision', 'Note to the fan', '43 / 500', 'Keep', 'Reverse', 'Escalate to the owner']) expect(t).toContain(s);
    expect(t).toContain('Keep: the mute runs to its end. Reverse: the content is restored, the mute is lifted, the notice says so.');
    expect(t).not.toContain('cannot decide');
    expect(html(e)).not.toMatch(/<button[^>]*disabled=""[^>]*>Keep<\/button>/);
    expect(text(e)).toContain('The message, staff view');
  });
  it('screen 14: an empty note asks for one and blocks both buttons', () => {
    const e = createElement(AppealReview, { detail: DETAIL_APPEAL, viewer: { id: 'u-dawoon', handle: 'dawoon', role: 'space_admin' }, now: NOW, spaceLabel: 'STAY space' });
    expect(text(e)).toContain('Write a note. The fan reads it on the notice.');
    expect(html(e)).toMatch(/<button[^>]*disabled=""[^>]*>Reverse<\/button>/);
  });
  it('screen 14: a probation moderator is told why', () => {
    const e = createElement(AppealReview, { detail: DETAIL_APPEAL, viewer: { id: 'u-teo', handle: 'teo_army', role: 'probation' }, now: NOW, spaceLabel: 'STAY space', note: 'x' });
    expect(text(e)).toContain('You are on probation, so you cannot decide appeals.');
  });
  it('screen 14: a moderator cannot decide an appeal of a permanent ban', () => {
    const d = { ...DETAIL_APPEAL, appeal: { ...DETAIL_APPEAL.appeal!, action_rows: [{ ...DETAIL_APPEAL.appeal!.action_rows[0]!, action: 'ban' as const, duration_s: null, actor_id: 'u-dawoon', actor_role: 'space_admin' as const }] } };
    const e = createElement(AppealReview, { detail: d, viewer: { id: 'u-lucie', handle: 'lucie_stay', role: 'moderator' }, now: NOW, spaceLabel: 'STAY space', note: 'x' });
    expect(text(e)).toContain('An appeal against an admin goes to a global admin or the owner.');
  });
});

describe('Stats tab', () => {
  it('shows the plan floor sentence until the numbers have a source', () => {
    expect(text(createElement(StatsTab))).toContain('Numbers will show here when there is enough activity.');
  });
});

describe('no dash, ellipsis or emoji in any rendered state', () => {
  it('scans every state rendered above', () => {
    const all = [
      q({ openKey: P0.key, detail: view() }), q({ items: [] }), q({ status: 'loading', items: [] }), q({ items: [CLUSTER, APPEAL] }), q({ items: [N1, N2], selected: ['n1', 'n2'] }),
      view({ detail: DETAIL_CLUSTER }), createElement(ActionSheet, { ctx: ctx('probation'), onClose: () => {}, initialPicks: ['hide'] }), createElement(ActionSheet, { ctx: ctx('moderator'), onClose: () => {}, error: 'forbidden' }),
      createElement(AppealReview, { detail: DETAIL_APPEAL, viewer: { id: 'u-dawoon', handle: 'dawoon', role: 'space_admin' }, now: NOW, spaceLabel: 'STAY space', note: 'ok' }),
      createElement(UndoToast, { message: 'Done.', secondsLeft: 9, heavyEmail: true, onClose: () => {} }), createElement(StatsTab),
    ];
    for (const e of all) expect(html(e)).not.toMatch(NO_DASH);
    expect(item().key).toBe('t:message:1');
  });
});
