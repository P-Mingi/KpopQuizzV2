import { describe, expect, it } from 'vitest';

import { fakeDb } from '../fake-db';
import { resolveGatewayAuth } from './auth';
import { DEFAULT_MODEL, draftFailureMessage, estimateCostUsd, GATEWAY_URL, generateDraft, runDraft, SYSTEM_PROMPT, validateDraft } from './draft';
import { copiesSource, longestSharedRun, words } from './overlap';

import type { DraftInput, HttpPost } from './draft';

const INPUT: DraftInput = {
  title: 'Sample Group wins the grand prize at the year end awards show in Seoul',
  lede: 'The five member group thanked their fans on stage after a night of record breaking performances in front of a sold out crowd.',
  link: 'https://example.org/story',
};
const GOOD = { title: 'Sample Group takes the top prize', summary: 'A big night in Seoul for the group.\nFans filled the hall to cheer them on.' };

function gateway(content: unknown, usage: { prompt_tokens: number; completion_tokens: number } | null = { prompt_tokens: 320, completion_tokens: 110 }, status = 200): { post: HttpPost; calls: Array<{ url: string; headers: Record<string, string>; body: string }> } {
  const calls: Array<{ url: string; headers: Record<string, string>; body: string }> = [];
  const post: HttpPost = async (url, init) => {
    calls.push({ url, headers: init.headers, body: init.body });
    return { ok: status === 200, status, text: async () => JSON.stringify({ choices: [{ message: { content: typeof content === 'string' ? content : JSON.stringify(content) } }], ...(usage ? { usage } : {}) }) };
  };
  return { post, calls };
}
const AUTH = { kind: 'api-key', token: 'test-key-123456' } as const;

describe('word overlap', () => {
  it('counts the longest shared run, ignoring case and punctuation', () => {
    expect(words('Hello, WORLD! It is 5.')).toEqual(['hello', 'world', 'it', 'is', '5']);
    expect(longestSharedRun('one two three four five', 'x two three four y')).toBe(3);
    expect(longestSharedRun('', 'a b')).toBe(0);
  });
  it('7 shared words pass, 8 are copying', () => {
    const src = 'a b c d e f g h i j';
    expect(copiesSource(src, 'a b c d e f g z')).toBe(false);
    expect(copiesSource(src, 'a b c d e f g h')).toBe(true);
    expect(copiesSource(src, 'The, A-B-C: d e f g h!!')).toBe(true);
  });
});

describe('validateDraft', () => {
  it('accepts a good answer, also as a fenced block or with the summary as an array', () => {
    expect(validateDraft(JSON.stringify(GOOD), INPUT)).toEqual({ ok: true, ...GOOD });
    expect(validateDraft('```json\n' + JSON.stringify(GOOD) + '\n```', INPUT).ok).toBe(true);
    expect(validateDraft(JSON.stringify({ title: 'T', summary: ['one', 'two'] }), INPUT)).toEqual({ ok: true, title: 'T', summary: 'one\ntwo' });
  });
  it.each([
    ['not json', 'bad_json'],
    [JSON.stringify({ title: 'x'.repeat(61), summary: 'a\nb' }), 'title_too_long'],
    [JSON.stringify({ title: ' ', summary: 'a\nb' }), 'title_empty'],
    [JSON.stringify({ title: 'T', summary: 'only one line' }), 'summary_lines'],
    [JSON.stringify({ title: 'T', summary: '1\n2\n3\n4\n5' }), 'summary_lines'],
    [JSON.stringify({ title: 'They said "wow"', summary: 'a\nb' }), 'quotes'],
    [JSON.stringify({ title: 'T', summary: 'a\n\u201Cwow\u201D' }), 'quotes'],
    [JSON.stringify({ title: 'T', summary: "it was 'huge'\nb" }), 'quotes'],
    [JSON.stringify({ title: 'Big \u2014 news', summary: 'a\nb' }), 'forbidden_text'],
    [JSON.stringify({ title: 'T', summary: 'a...\nb' }), 'forbidden_text'],
    [JSON.stringify({ title: 'T #kpop', summary: 'a\nb' }), 'forbidden_text'],
  ])('rejects %s', (raw, reason) => {
    expect(validateDraft(raw, INPUT)).toMatchObject({ ok: false, reason });
  });
  it('keeps an apostrophe inside a word', () => {
    expect(validateDraft(JSON.stringify({ title: "Group's big night", summary: "Fans didn't leave\nIt's a record" }), INPUT).ok).toBe(true);
  });
  it('NO RUN OF 8 OR MORE CONSECUTIVE WORDS of the input appears in an accepted output', () => {
    const copied = { title: 'T', summary: 'The five member group thanked their fans on stage after a night\nand then went home' };
    const r = validateDraft(JSON.stringify(copied), INPUT);
    expect(r).toMatchObject({ ok: false, reason: 'copied_source' });
    const fromTitle = { title: 'Sample Group wins the grand prize at the year', summary: 'a\nb' };
    expect(validateDraft(JSON.stringify(fromTitle), INPUT)).toMatchObject({ ok: false, reason: 'copied_source' });
    const accepted = validateDraft(JSON.stringify(GOOD), INPUT);
    if (accepted.ok) {
      expect(longestSharedRun(`${INPUT.title}\n${INPUT.lede}`, accepted.title)).toBeLessThan(8);
      expect(longestSharedRun(`${INPUT.title}\n${INPUT.lede}`, accepted.summary)).toBeLessThan(8);
    }
  });
});

describe('generateDraft (gateway mocked)', () => {
  it('sends the title, the lead and the link only, to the gateway, with the key as a bearer header', async () => {
    const g = gateway(GOOD);
    const r = await generateDraft({ post: g.post, auth: AUTH }, INPUT);
    expect(r).toMatchObject({ ok: true, title: GOOD.title, model: DEFAULT_MODEL });
    expect(g.calls).toHaveLength(1);
    expect(g.calls[0]!.url).toBe(GATEWAY_URL);
    expect(g.calls[0]!.headers.Authorization).toBe('Bearer test-key-123456');
    const sent = JSON.parse(g.calls[0]!.body) as { messages: Array<{ role: string; content: string }> };
    expect(sent.messages[1]!.content).toBe(`Headline: ${INPUT.title}\nLead: ${INPUT.lede}\nLink: ${INPUT.link}`);
    expect(sent.messages[0]!.content).toBe(SYSTEM_PROMPT);
  });
  it('estimates the cost from the usage the gateway reports', async () => {
    const r = await generateDraft({ post: gateway(GOOD).post, auth: AUTH }, INPUT);
    expect(r.costUsd).toBeCloseTo((320 * 1 + 110 * 5) / 1e6, 10);
    expect(estimateCostUsd('some/other-model', 1_000_000, 0)).toBe(3);
    const noUsage = await generateDraft({ post: gateway(GOOD, null).post, auth: AUTH }, INPUT);
    expect(noUsage.costUsd).toBeGreaterThan(0);
  });
  it('a rejected draft still costs money and says why; a gateway error costs nothing', async () => {
    const bad = await generateDraft({ post: gateway('nope').post, auth: AUTH }, INPUT);
    expect(bad).toMatchObject({ ok: false, reason: 'bad_json' });
    expect(bad.costUsd).toBeGreaterThan(0);
    expect(await generateDraft({ post: gateway(GOOD, null, 500).post, auth: AUTH }, INPUT)).toEqual({ ok: false, reason: 'gateway_error', costUsd: 0, detail: 'http_500' });
    const down: HttpPost = async () => { throw new Error('boom key=test-key-123456'); };
    expect(await generateDraft({ post: down, auth: AUTH }, INPUT)).toMatchObject({ ok: false, reason: 'gateway_error', detail: 'network' });
  });
});

describe('runDraft: monthly cap, log, secrets', () => {
  const NOW = new Date('2026-12-09T10:00:00Z');
  const base = (log: Array<Record<string, unknown>> = []) => fakeDb({ insta_log: log });

  it('logs one ai row with the cost and nothing of the source or the draft', async () => {
    const db = base();
    const r = await runDraft({ db: db.client, post: gateway(GOOD).post, auth: AUTH, runId: 'run-1', postId: 5, now: NOW, cap: 5 }, INPUT);
    expect(r.ok).toBe(true);
    const rows = db.tables.insta_log!;
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ kind: 'ai', outcome: 'ok', post_id: 5 });
    expect(Number(rows[0]!.cost_usd)).toBeGreaterThan(0);
    const text = JSON.stringify(rows);
    for (const secret of [INPUT.title, INPUT.lede, GOOD.title, GOOD.summary, 'test-key-123456']) expect(text).not.toContain(secret);
  });
  it('stops at the cap before any call, and says so', async () => {
    const at = new Date(NOW).toISOString();
    const db = base([{ kind: 'ai', at, cost_usd: 4.6 }, { kind: 'ai', at, cost_usd: 0.4 }]);
    const g = gateway(GOOD);
    const r = await runDraft({ db: db.client, post: g.post, auth: AUTH, runId: 'run-2', now: NOW, cap: 5 }, INPUT);
    expect(r).toEqual({ ok: false, reason: 'cap_reached', costUsd: 0 });
    expect(g.calls).toHaveLength(0);
    expect(draftFailureMessage(r as never, 5)).toContain('Plafond mensuel atteint');
  });
  it('last month spend does not count', async () => {
    const db = base([{ kind: 'ai', at: '2026-11-20T10:00:00.000Z', cost_usd: 99 }]);
    expect((await runDraft({ db: db.client, post: gateway(GOOD).post, auth: AUTH, runId: 'r', now: NOW, cap: 5 }, INPUT)).ok).toBe(true);
  });
  it('without authentication or with a bad input nothing is called', async () => {
    const g = gateway(GOOD);
    expect(await runDraft({ db: base().client, post: g.post, auth: null, runId: 'r', now: NOW, cap: 5 }, INPUT)).toMatchObject({ reason: 'no_auth' });
    expect(await runDraft({ db: base().client, post: g.post, auth: AUTH, runId: 'r', now: NOW, cap: 5 }, { ...INPUT, link: 'http://x.org' })).toMatchObject({ reason: 'bad_input' });
    expect(g.calls).toHaveLength(0);
  });
  it('a copied draft is rejected, logged as a failure with its cost', async () => {
    const db = base();
    const copied = { title: 'T', summary: 'The five member group thanked their fans on stage after a night\nsecond line' };
    const r = await runDraft({ db: db.client, post: gateway(copied).post, auth: AUTH, runId: 'r', now: NOW, cap: 5 }, INPUT);
    expect(r).toMatchObject({ ok: false, reason: 'copied_source' });
    expect(db.tables.insta_log![0]).toMatchObject({ outcome: 'fail' });
    expect(draftFailureMessage(r as never, 5)).toContain('reprend le texte de la source');
  });
});

describe('gateway auth: the OIDC token first, then the key, never both printed', () => {
  it('picks in order', () => {
    expect(resolveGatewayAuth({ AI_GATEWAY_API_KEY: 'k' }, 'oidc-from-header')).toEqual({ kind: 'oidc', token: 'oidc-from-header' });
    expect(resolveGatewayAuth({ VERCEL_OIDC_TOKEN: 'env-oidc', AI_GATEWAY_API_KEY: 'k' }, null)).toEqual({ kind: 'oidc', token: 'env-oidc' });
    expect(resolveGatewayAuth({ AI_GATEWAY_API_KEY: ' k ' }, null)).toEqual({ kind: 'api-key', token: 'k' });
    expect(resolveGatewayAuth({}, '')).toBeNull();
  });
});
