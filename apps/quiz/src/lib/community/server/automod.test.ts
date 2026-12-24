// AUTOMOD-1 pieces 1 and 4: the journal row, its after-the-answer write, the escalation, the recent texts, the compiled names cache and the
// wiring in the chat handlers (the engine of lane CMB is replaced by a scripted answer, so these tests do not depend on its rules).

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { decisionRow, escalateBlock, journalSurface, logDecisions } from './automod';
import { RECENT_MAX, RECENT_WINDOW_MS, recentTextsOf, rememberText, resetRecentTexts } from './recent-texts';
import { ENGINE_VERSION } from '../filters/rules';
import { chatWorld, ctx, freshNonce, patch, post } from './chat-test-support';
import { messagePatch, messagesPost } from './chat-handlers';
import { compiledNamesOf, filterContextFor } from './chat-http';

import type { ChatWorld } from './chat-test-support';
import type { FilterHit, FilterResult } from '../filters';

const scripted: { next: FilterResult | null; seen: Array<{ text: string; recent: readonly string[] | undefined; night: boolean | undefined; ruleModes: unknown }> } = { next: null, seen: [] };
vi.mock('../filters', async (orig) => {
  const real = await orig<typeof import('../filters')>();
  return {
    ...real,
    filterText: (text: string, c: import('../filters').FilterContext) => {
      scripted.seen.push({ text, recent: c.recentTexts, night: c.night, ruleModes: c.ruleModes });
      return scripted.next ?? real.filterText(text, c);
    },
  };
});

const hit = (over: Partial<FilterHit> = {}): FilterHit => ({
  verdict: 'hold', category: 'grooming', rule: 'R6', priority: 'P0', spans: [{ start: 0, end: 5, role: 'term' }], term: 'secret', reason: 'grooming_term', message: null, repeat: null, ...over,
});
const result = (over: Partial<FilterResult> = {}): FilterResult => {
  const h = hit();
  return { verdict: 'hold', category: h.category, rule: h.rule, priority: h.priority, spans: h.spans, term: h.term, reason: h.reason, message: null, repeat: null, care: false, hits: [h], ...over };
};
const PASS: FilterResult = { verdict: 'pass', category: null, rule: null, priority: null, spans: [], term: null, reason: null, message: null, repeat: null, care: false, hits: [] };
const AUTHOR = '00000000-0000-4000-8000-0000000000a1';
const INFO = { site: 'kpop', spaceId: 7, surface: 'chat', authorId: AUTHOR, night: false } as const;

describe('decisionRow', () => {
  it('is null for a plain pass', () => {
    expect(decisionRow(PASS, INFO)).toBeNull();
  });

  it('files a hold with its rule, its version, the engine version, the spans and the legal hold of a P0', () => {
    const row = decisionRow(result(), { ...INFO, night: true, target: { type: 'message', id: 12 } })!;
    expect(row).toEqual({
      site_id: 'kpop', space_id: 7, surface: 'chat', target_type: 'message', target_id: '12', author_id: AUTHOR, verdict: 'hold', effect: 'held',
      rules: [{ id: 'grooming_term', version: 1, mode: 'on', category: 'grooming' }], engine_version: ENGINE_VERSION, night: true,
      spans: [{ start: 0, end: 5, role: 'term' }], legal_hold: true,
    });
  });

  it('maps every verdict to its effect and keeps no text', () => {
    const effects = (['block', 'hold', 'flag', 'care'] as const).map((v) => decisionRow(result({ verdict: v, hits: [hit({ verdict: v, priority: 'P2' })] }), INFO)!.effect);
    expect(effects).toEqual(['blocked', 'held', 'flagged', 'care']);
    expect(JSON.stringify(decisionRow(result(), INFO))).not.toContain('secret');
  });

  it('a shadow hit on a plain pass is a row of its own: verdict pass, effect shadow, mode shadow', () => {
    const s = hit({ mode: 'shadow', reason: 'scam_term', category: 'scam', priority: 'P2' });
    const row = decisionRow({ ...PASS, shadow: [s] }, INFO)!;
    expect(row).toMatchObject({ verdict: 'pass', effect: 'shadow', rules: [{ id: 'scam_term', version: 1, mode: 'shadow', category: 'scam' }], legal_hold: false });
    expect(row.spans).toEqual(s.spans);
  });

  it('lists live and shadow rules of one decision, once each, and holds the legal hold only for live P0 hits', () => {
    const live = hit({ priority: 'P2', verdict: 'flag', reason: 'abuse_term', category: 'abuse' });
    const sh = hit({ mode: 'shadow', priority: 'P0', reason: 'grooming_term' });
    const row = decisionRow({ ...result({ verdict: 'flag', hits: [live, live] }), shadow: [sh, sh] }, INFO)!;
    expect(row.rules).toEqual([{ id: 'abuse_term', version: 1, mode: 'on', category: 'abuse' }, { id: 'grooming_term', version: 1, mode: 'shadow', category: 'grooming' }]);
    expect(row.legal_hold).toBe(false);
  });

  it('an escalation is under legal hold whatever the priority', () => {
    const r = result({ verdict: 'block', hits: [hit({ verdict: 'block', priority: null })], escalate: { priority: 'P0', category: 'grooming', reason: 'grooming_contact' } });
    expect(decisionRow(r, INFO)!.legal_hold).toBe(true);
  });

  it('AM1-05: a self-harm help card is a journal row with no legal hold (normal retention), a P0 hit of any other category keeps it', () => {
    const care = hit({ verdict: 'care', priority: 'P0', reason: 'self_harm_term', category: 'self_harm' });
    const row = decisionRow(result({ verdict: 'care', category: 'self_harm', hits: [care], care: true }), INFO)!;
    expect(row).toMatchObject({ verdict: 'care', effect: 'care', rules: [{ id: 'self_harm_term', mode: 'on', category: 'self_harm' }], legal_hold: false });
    for (const category of ['sasaeng', 'grooming', 'doxxing'] as const) {
      expect(decisionRow(result({ hits: [hit({ priority: 'P0', category, reason: `${category}_term` })] }), INFO)!.legal_hold, category).toBe(true);
    }
    // a care card next to a P0 grooming hit: the grooming hit still holds the row
    const both = decisionRow(result({ hits: [care, hit({ priority: 'P0', category: 'grooming', reason: 'grooming_term' })] }), INFO)!;
    expect(both.legal_hold).toBe(true);
  });

  it('knows the surfaces it logs', () => {
    expect(['chat', 'event', 'mod', 'board', 'comment', 'gif_alt', 'profile', 'dm', 'gif_search'].map(journalSurface)).toEqual(['chat', 'event', 'mod', 'board', 'comment', 'gif_alt', 'profile', 'dm', null]);
  });
});

let w: ChatWorld;
beforeEach(async () => { w = await chatWorld(); scripted.next = null; scripted.seen = []; resetRecentTexts(); vi.spyOn(console, 'warn').mockImplementation(() => {}); vi.spyOn(console, 'error').mockImplementation(() => {}); });
afterEach(() => { w.done(); vi.restoreAllMocks(); for (const f of ['NET_COMMUNITY', 'NET_COMMUNITY_CHAT', 'NET_COMMUNITY_GIFS', 'NET_COMMUNITY_GIF_PROVIDER']) delete process.env[f]; });

describe('the journal write and the escalation call', () => {
  it('logDecisions writes the rows through cm_automod_log and never throws when the call fails', async () => {
    const row = decisionRow(result(), INFO)!;
    await logDecisions([row]);
    expect(w.store.automodDecisions).toHaveLength(1);
    expect(w.store.automodDecisions[0]).toMatchObject({ verdict: 'hold', surface: 'chat' });
    const spy = vi.spyOn(w.store, 'rpc_cm_automod_log').mockImplementation(() => { throw new Error('down'); });
    await expect(logDecisions([row])).resolves.toBeUndefined();
    expect(spy).toHaveBeenCalled();
    expect(w.store.automodDecisions).toHaveLength(1);
  });

  it('logDecisions with no row calls nothing', async () => {
    const spy = vi.spyOn(w.store, 'rpc_cm_automod_log');
    await logDecisions([]);
    expect(spy).not.toHaveBeenCalled();
  });

  it('escalateBlock files a P0 report under legal hold with the text and the recent texts; a failure returns false', async () => {
    const r = result({ verdict: 'block', escalate: { priority: 'P0', category: 'grooming', reason: 'grooming_contact' } });
    const o = { site: 'kpop', spaceId: w.d.world.space.stay, authorId: w.uid('hanbyul'), surface: 'chat', text: 'the refused text', recentTexts: ['one', 'two'] } as const;
    expect(await escalateBlock(r, o)).toBe(true);
    const row = w.store.reports.at(-1)!;
    expect(row).toMatchObject({ priority: 0, legal_hold: true, source: 'filter', filter_category: 'grooming', target_author: w.uid('hanbyul') });
    expect(row.snapshot).toMatchObject({ text: 'the refused text', recent_texts: ['one', 'two'] });
    vi.spyOn(w.store, 'rpc_cm_automod_escalate').mockImplementation(() => { throw new Error('down'); });
    expect(await escalateBlock(r, o)).toBe(false);
    expect(await escalateBlock(result({ verdict: 'block' }), o)).toBe(false);
  });
});

describe('the chat write', () => {
  const U = 'https://kpopquiz.org/api/community';
  const send = async (body: string): Promise<{ status: number; json: Record<string, any> }> => { // eslint-disable-line @typescript-eslint/no-explicit-any
    w.as('hanbyul');
    const ch = w.d.world.channel.stay_general;
    const r = await messagesPost(post(`${U}/channels/${ch}/messages`, { kind: 'text', body, client_nonce: freshNonce() }), ctx({ id: String(ch) }));
    return { status: r.status, json: await r.json() };
  };

  it('a plain pass writes nothing to the journal', async () => {
    expect((await send('hello stay')).status).toBe(200);
    expect(w.store.automodDecisions).toHaveLength(0);
  });

  it('a hold is journalled after the write, with the message it made, and the text is not in the row', async () => {
    scripted.next = result();
    const r = await send('a private plan about a secret');
    expect(r.status).toBe(200);
    expect(r.json.held).toBe(true);
    const rows = w.store.automodDecisions;
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ verdict: 'hold', effect: 'held', surface: 'chat', target_type: 'message', target_id: String(r.json.message.id), author_id: w.uid('hanbyul'), engine_version: ENGINE_VERSION, night: expect.any(Boolean) });
    expect(JSON.stringify(rows[0])).not.toContain('private plan');
  });

  it('a shadow hit on a message that passes is journalled and the message goes through', async () => {
    scripted.next = { ...PASS, shadow: [hit({ mode: 'shadow', reason: 'scam_term', category: 'scam', priority: 'P2' })] };
    const r = await send('wts a photocard');
    expect([r.status, r.json.held]).toEqual([200, false]);
    expect(w.store.automodDecisions[0]).toMatchObject({ verdict: 'pass', effect: 'shadow', rules: [{ id: 'scam_term', mode: 'shadow' }] });
  });

  it('a block is journalled with no target, and an escalation is filed before the 422; the fan sees the usual refusal', async () => {
    scripted.next = result({ verdict: 'block', category: 'contact', message: 'No contact details.', hits: [hit({ verdict: 'block', category: 'contact', reason: 'contact_handle', priority: null })], escalate: { priority: 'P0', category: 'grooming', reason: 'grooming_contact' } });
    const before = w.store.reports.length;
    const r = await send('how old are you, add my snap');
    expect([r.status, r.json.error]).toEqual([422, 'contact_blocked']);
    expect(w.store.reports.length).toBe(before + 1);
    expect(w.store.reports.at(-1)).toMatchObject({ priority: 0, legal_hold: true, snapshot: expect.objectContaining({ text: 'how old are you, add my snap' }) });
    expect(w.store.automodDecisions[0]).toMatchObject({ verdict: 'block', effect: 'blocked', target_id: null, legal_hold: true });
  });

  it('a failing escalation or journal never changes the answer of the block or of the write', async () => {
    scripted.next = result({ verdict: 'block', category: 'contact', message: 'No contact details.', hits: [hit({ verdict: 'block', category: 'contact', reason: 'contact_handle', priority: null })], escalate: { priority: 'P0', category: 'grooming', reason: 'grooming_contact' } });
    vi.spyOn(w.store, 'rpc_cm_automod_escalate').mockImplementation(() => { throw new Error('down'); });
    vi.spyOn(w.store, 'rpc_cm_automod_log').mockImplementation(() => { throw new Error('down'); });
    const blocked = await send('how old are you, add my snap');
    expect([blocked.status, blocked.json.error]).toEqual([422, 'contact_blocked']);
    scripted.next = result();
    const held = await send('another text');
    expect([held.status, held.json.held]).toEqual([200, true]);
  });

  it('passes the previous texts of the room, oldest first, at most 5, and the night flag and rule modes of the base', async () => {
    w.done();
    w = await chatWorld({ filterBase: { terms: { abuse: [], rows: [] }, linkAllow: undefined, ruleModes: { scam_term: 'off' as const }, night: { day_start: '00:00', day_end: '00:01', tz: 'Europe/Paris' } } });
    for (let i = 1; i <= 7; i++) await send(`line ${i}`);
    const last = scripted.seen.at(-1)!;
    expect(last.recent).toEqual(['line 2', 'line 3', 'line 4', 'line 5', 'line 6']);
    expect(scripted.seen[0]!.recent).toBeUndefined();
    expect(last.night).toBe(true);
    expect(last.ruleModes).toEqual({ scam_term: 'off' });
  });

  it('an edit is journalled with its message and a held edit still refuses', async () => {
    const sent = await send('first');
    w.as('hanbyul');
    scripted.next = result({ verdict: 'flag', hits: [hit({ verdict: 'flag', priority: 'P2' })] });
    const r = await messagePatch(patch(`${U}/messages/${sent.json.message.id}`, { body: 'edited' }), ctx({ id: String(sent.json.message.id) }));
    expect(r.status).toBe(200);
    expect(w.store.automodDecisions.at(-1)).toMatchObject({ verdict: 'flag', target_type: 'message', target_id: String(sent.json.message.id) });
  });
});

describe('recent texts', () => {
  it('keeps at most 5, drops what is older than 10 minutes, keeps rooms and authors apart', () => {
    for (let i = 0; i < 8; i++) rememberText('u1', 1, `m${i}`, 1_000 + i);
    expect(recentTextsOf('u1', 1, 2_000)).toEqual(['m3', 'm4', 'm5', 'm6', 'm7']);
    expect(recentTextsOf('u1', 2, 2_000)).toEqual([]);
    expect(recentTextsOf('u2', 1, 2_000)).toEqual([]);
    expect(recentTextsOf('u1', 1, 1_007 + RECENT_WINDOW_MS)).toEqual(['m7']);
    expect(recentTextsOf('u1', 1, 1_008 + RECENT_WINDOW_MS)).toEqual([]);
    expect(RECENT_MAX).toBe(5);
  });
  it('ignores empty texts', () => {
    rememberText('u1', 1, '   ', 1);
    expect(recentTextsOf('u1', 1, 2)).toEqual([]);
  });
});

describe('compiled names are cached', () => {
  it('the same names give the same compiled object; other names do not', () => {
    const a = compiledNamesOf(['Felix', 'Hyunjin']);
    expect(compiledNamesOf(['Felix', 'Hyunjin'])).toBe(a);
    expect(compiledNamesOf(['Felix'])).not.toBe(a);
  });

  it('filterContextFor compiles once for a room, not once per message', async () => {
    const info = { space: { id: 1, name: 'STAY', fandom_name: null, group_id: 1, kind: 'fandom' as const } as never, tier: 'member' as const, channelKind: 'chat' as const, channelId: 5 };
    const a = await filterContextFor(info, 'chat');
    const b = await filterContextFor(info, 'chat');
    expect(a.names).toBe(b.names);
  });
});

describe('the Hangul and romanised names reach the chat', () => {
  it('defaultNames reads name_hangul and name_romanized next to name', async () => {
    const calls: string[] = [];
    vi.doMock('@/lib/supabase/server', () => ({
      createServiceRoleClient: () => ({ from: () => ({ select: (cols: string) => { calls.push(cols); const q = { eq: () => q, range: () => Promise.resolve({ data: [{ name: 'Felix', name_hangul: '필릭스', name_romanized: 'Pilliks', groups: { name: 'Stray Kids' } }], error: null }), eq2: 0 }; return q; } }) }),
    }));
    const { kit, useChatKit } = await import('./chat-kit');
    useChatKit(null);
    const names = await kit().names({ id: 99, name: 'STAY', fandom_name: null, group_id: 3, kind: 'lounge' });
    expect(calls[0]).toContain('name_hangul');
    expect(calls[0]).toContain('name_romanized');
    expect(names).toEqual(expect.arrayContaining(['Felix', '필릭스', 'Pilliks', 'Stray Kids']));
    vi.doUnmock('@/lib/supabase/server');
  });
});
