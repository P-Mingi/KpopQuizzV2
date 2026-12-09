// INSTA-1 lane A: the contract, flags, redaction and the store helpers, on an in-memory fake client. Invented data only.
import { describe, expect, it } from 'vitest';

import { ALWAYS_APPROVED, AUTO_ALLOWED, POST_TYPES, STATUSES, TEMPLATES, TRANSITIONS, birthdayPayloadIsClean, canTransition, laneOf, payloadMatches } from './contract';
import { fakeDb } from './fake-db';
import { aiMonthlyCap, birthdaysImportOn, dryRun, dryRunEnv, instaEnabledFrom, instaMode } from './flags';
import { errorText, redact, redactText } from './redact';
import { approvePost, claimPost, editPost, insertIdeas, insertPost, logRun, markPublishedByHand, aiSpendThisMonth, rejectPost, transitionPost } from './store';

import type { BirthdayPayload } from './contract';

describe('contract', () => {
  it('lists the six post types and the seven statuses of the lot', () => {
    expect([...POST_TYPES]).toEqual(['quiz', 'kpopdle', 'article', 'explainer', 'birthday', 'debate']);
    expect([...STATUSES]).toEqual(['draft', 'to_approve', 'scheduled', 'published', 'published_by_hand', 'failed', 'rejected']);
    for (const t of POST_TYPES) expect(TEMPLATES[t].length).toBeGreaterThan(0);
  });
  it('final statuses have no way out; every target is a known status', () => {
    expect(TRANSITIONS.published).toEqual([]);
    expect(TRANSITIONS.published_by_hand).toEqual([]);
    for (const [, to] of Object.entries(TRANSITIONS)) for (const t of to) expect(STATUSES).toContain(t);
    expect(canTransition('to_approve', 'scheduled')).toBe(true);
    expect(canTransition('draft', 'scheduled')).toBe(false);
    expect(canTransition('failed', 'scheduled')).toBe(true);
  });
  it('articles, explainers, birthdays and debates are never automatic; only quiz and Kpopdle may be', () => {
    expect([...AUTO_ALLOWED].sort()).toEqual(['kpopdle', 'quiz']);
    expect([...ALWAYS_APPROVED].sort()).toEqual(['article', 'birthday', 'debate', 'explainer']);
  });
  it('a story is the story lane, anything else is feed', () => {
    expect(laneOf('story')).toBe('story');
    expect(laneOf('carousel')).toBe('feed');
    expect(laneOf('single')).toBe('feed');
  });
  it('a birthday payload has a month and a day and no year, age or date field', () => {
    const p: BirthdayPayload = { type: 'birthday', idolId: 1, idolName: 'Invented One', groupSlug: 'invented', groupName: 'INVENTED', month: 3, day: 14, photo: null, hubPath: '/invented-quiz', placement: 'story' };
    expect(birthdayPayloadIsClean(p)).toBe(true);
    expect(birthdayPayloadIsClean({ ...p, ...{ birthYear: 1990 } } as BirthdayPayload)).toBe(false);
    expect(birthdayPayloadIsClean({ ...p, month: 13 })).toBe(false);
    expect(payloadMatches('birthday', p)).toBe(true);
    expect(payloadMatches('quiz', p)).toBe(false);
    expect(payloadMatches('quiz', null)).toBe(false);
  });
});

describe('flags', () => {
  it('off by default, kpop only, dry run on unless exactly 0', () => {
    expect(instaEnabledFrom(undefined, 'kpop')).toBe(false);
    expect(instaEnabledFrom('1', 'kpop')).toBe(true);
    expect(instaEnabledFrom('1', 'anime')).toBe(false);
    expect(birthdaysImportOn()).toBe(false);
    expect(instaMode(undefined)).toBe('kit');
    expect(instaMode('api')).toBe('api');
    expect(instaMode('yes')).toBe('kit');
    expect(dryRunEnv(undefined)).toBe(true);
    expect(dryRunEnv('')).toBe(true);
    expect(dryRunEnv('0')).toBe(false);
    expect(dryRun(true, '0')).toBe(true);
    expect(dryRun(false, '0')).toBe(false);
  });
  it('the AI cap is 5 unless a valid number', () => {
    expect(aiMonthlyCap(undefined)).toBe(5);
    expect(aiMonthlyCap('')).toBe(5);
    expect(aiMonthlyCap('abc')).toBe(5);
    expect(aiMonthlyCap('-2')).toBe(5);
    expect(aiMonthlyCap('12.5')).toBe(12.5);
    expect(aiMonthlyCap('0')).toBe(0);
  });
});

describe('redact', () => {
  const FAKE = 'IGAAfake' + 'tokenvalue123';
  it('removes a known secret, bearer values and access_token pairs', () => {
    expect(redactText(`GET /me?access_token=${FAKE}&x=1 failed`, [FAKE])).not.toContain(FAKE);
    expect(redactText(`Authorization: Bearer ${FAKE}`)).not.toContain(FAKE);
    expect(redactText(`boom ${FAKE} boom`, [FAKE])).toBe('boom [redacted] boom');
    expect(redactText('access_token=abc123xyz&b=2')).toBe('access_token=[redacted]&b=2');
  });
  it('blanks secret-named keys deeply and leaves other values', () => {
    const out = redact({ ok: 1, token: FAKE, nested: { Authorization: 'x', list: [`Bearer ${FAKE}`, 'fine'] } }, [FAKE]);
    expect(JSON.stringify(out)).not.toContain(FAKE);
    expect(out).toMatchObject({ ok: 1, nested: { list: ['Bearer [redacted]', 'fine'] } });
  });
  it('an error text is redacted and cut to 500 characters', () => {
    expect(errorText(new Error(`bad ${FAKE}`), [FAKE])).not.toContain(FAKE);
    expect(errorText('x'.repeat(900)).length).toBe(500);
  });
});

const NOW = new Date('2026-12-09T10:00:00Z');
const draft = (key: string, extra: Record<string, unknown> = {}) => ({ dedupe_key: key, post_type: 'quiz' as const, format: 'carousel' as const, ...extra });

describe('store helpers', () => {
  it('insertPost: the same content is never two rows', async () => {
    const db = fakeDb({ insta_posts: [] }, { identity: { insta_posts: 'id' } });
    const a = await insertPost(db.client, draft('quiz:1:2026-12-14'));
    const b = await insertPost(db.client, draft('quiz:1:2026-12-14'));
    expect(a?.id).toBe(1);
    expect(b).toBeNull();
    expect(db.tables.insta_posts).toHaveLength(1);
  });

  it('transitionPost moves only from an allowed status and returns null when someone moved it first', async () => {
    const db = fakeDb({ insta_posts: [{ id: 1, status: 'to_approve' }, { id: 2, status: 'published' }] });
    expect((await approvePost(db.client, 1, 'admin-1', '2030-01-07T12:00:00Z', NOW))?.status).toBe('scheduled');
    expect(await approvePost(db.client, 1, 'admin-1', '2030-01-07T12:00:00Z', NOW)).toBeNull();
    expect(await rejectPost(db.client, 2, 'no')).toBeNull();
    expect(db.tables.insta_posts![1]!.status).toBe('published');
    await expect(transitionPost(db.client, 1, ['draft'], 'scheduled')).rejects.toThrow(/no move/);
  });

  it('an edit sends an approved post back to draft with the approval and the claim cleared', async () => {
    const db = fakeDb({ insta_posts: [{ id: 1, status: 'scheduled', approved_by: 'a', approved_at: 'x', claim_token: 'r', claimed_at: 'y', media_ready: true }, { id: 2, status: 'published_by_hand' }] });
    const r = await editPost(db.client, 1, { caption: 'new' });
    expect(r).toMatchObject({ status: 'draft', approved_by: null, approved_at: null, claim_token: null, media_ready: false, caption: 'new' });
    expect(await editPost(db.client, 2, { caption: 'x' })).toBeNull();
  });

  it('"published by hand" takes the same status condition as the API path', async () => {
    const db = fakeDb({ insta_posts: [{ id: 1, status: 'scheduled' }, { id: 2, status: 'published' }, { id: 3, status: 'draft' }] });
    expect((await markPublishedByHand(db.client, 1, 'https://example.test/p/x', NOW))).toMatchObject({ status: 'published_by_hand', published_via: 'hand' });
    expect(await markPublishedByHand(db.client, 2, null, NOW)).toBeNull();
    expect(await markPublishedByHand(db.client, 3, null, NOW)).toBeNull();
  });

  it('claimPost reads the atomic SQL function: a row of nulls means someone else holds it', async () => {
    const db = fakeDb({});
    db.rpcResult.insta_claim_post = (a) => (a.p_run === 'run-a' ? { id: 7, claim_token: 'run-a' } : { id: null });
    expect((await claimPost(db.client, 7, 'run-a'))?.id).toBe(7);
    expect(await claimPost(db.client, 7, 'run-b')).toBeNull();
    expect(db.rpcs[0]).toEqual({ fn: 'insta_claim_post', args: { p_id: 7, p_run: 'run-a', p_stale_minutes: 20 } });
  });

  it('insertIdeas ignores a source link already stored', async () => {
    const db = fakeDb({ insta_ideas: [] });
    const i = { source: 'gdelt' as const, source_title: 'Invented headline', source_url: 'https://example.test/a' };
    expect(await insertIdeas(db.client, [i, { ...i, source_url: 'https://example.test/b' }])).toBe(2);
    expect(await insertIdeas(db.client, [i])).toBe(0);
    expect(await insertIdeas(db.client, [])).toBe(0);
  });

  it('logRun redacts the detail before it is stored and sums the AI spend of the month', async () => {
    const db = fakeDb({ insta_log: [] });
    await logRun(db.client, { runId: 'r1', kind: 'publish', outcome: 'fail', detail: { error: 'x access_token=SECRETVALUE9 y', token: 'SECRETVALUE9' } });
    expect(JSON.stringify(db.tables.insta_log)).not.toContain('SECRETVALUE9');
    db.tables.insta_log!.push(
      { kind: 'ai', at: '2026-12-02T00:00:00Z', cost_usd: 0.004 }, { kind: 'ai', at: '2026-12-08T00:00:00Z', cost_usd: '0.006' }, { kind: 'ai', at: '2026-11-30T23:59:59Z', cost_usd: 1 },
    );
    expect(await aiSpendThisMonth(db.client, NOW)).toBeCloseTo(0.01, 6);
  });
});
