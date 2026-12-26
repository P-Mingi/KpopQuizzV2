// AD-2: the queue keeps automatic image lines and question reports apart from real reports, never shows a community case, files and
// hides without deleting anything, and an undo puts every row back.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ db: null as unknown }));
vi.mock('@/lib/supabase/server', () => ({ createServiceRoleClient: () => state.db }));

import { loadQueue, reportCategory, uploadedImages } from './queue';
import { applyQueue, parseKey, parseSteps, undoQueue } from './queue-actions';
import { memoryDb, type Tables } from './queue-test-db';
import { openUndo, signUndo, UNDO_TTL_MS } from './undo-token';

const ADMIN = '00000000-0000-4000-8000-0000000000ad';
const R = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;
const Q = (n: number) => `10000000-0000-4000-8000-00000000000${n}`;
const KEY = { ADMIN_RELAY_SECRET: 'test-relay-secret-not-a-real-one' };
const token = (o: { undo: readonly unknown[]; at: string }, by = ADMIN) => signUndo(o.undo, by, o.at)!;
const IMG = 'https://x.supabase.co/storage/v1/object/public/quiz-images/u/a.png';

const report = (n: number, extra: Record<string, unknown>) => ({
  id: R(n), quiz_id: Q(n), reporter_id: null, reason: 'other', details: '', question_text: null, debate_vote_id: null,
  created_at: `2026-12-0${n}T10:00:00Z`, status: 'pending', site_id: 'kpop', ...extra,
});
const quiz = (n: number, extra: Record<string, unknown> = {}) => ({ id: Q(n), title: `Quiz ${n}`, slug: `quiz-${n}`, status: 'published', site_id: 'kpop', cover_image_url: null, questions: [], ...extra });

function seed(): Tables {
  return {
    reports: [
      report(1, { details: '[Auto] User-uploaded image(s) queued for moderation review.' }),
      report(2, { reason: 'wrong_answers', reporter_id: ADMIN, details: 'b is right' }),
      report(3, { question_text: 'Which group debuted first?' }),
      report(4, { reason: 'spam', reporter_id: ADMIN }),
      report(5, { debate_vote_id: R(9), quiz_id: null }),
    ],
    quizzes: [quiz(1, { cover_image_url: IMG }), quiz(2), quiz(3, { status: 'removed' }), quiz(4, { status: 'flagged' })],
    groups: [{ id: 7, name: 'Example Group', quiz_count: 1, created_at: '2026-12-01T00:00:00Z', needs_review: true, site_id: 'kpop' }],
    community_autohidden: [{ id: 3, target_type: 'thread', target_id: 11, target_ref: null, prev_status: 'published', reports: 3, hidden_at: '2026-12-02T00:00:00Z', restored_at: null, restored_by: null }],
    verse_threads: [{ id: 11, status: 'hidden' }],
    verse_flags: [{ id: 21, target_type: 'thread', target_id: 11, status: 'open', resolved_by: null, resolved_at: null }],
    verse_edit_suggestions: [{ id: 5, entity_type: 'group', section_key: 'story', summary: 'fix', created_at: '2026-12-03T00:00:00Z', status: 'pending', reviewer: null, reviewed_at: null }],
    cards_reports: [{ id: 2, message: 'wrong person', created_at: '2026-12-04T00:00:00Z', status: 'open' }],
    cm_reports: [{ id: 1, status: 'open', site_id: 'kpop', snapshot: 'SECRET CONTENT' }],
    debate_votes: [{ id: R(9), comment_hidden_at: null }],
    admin_actions: [],
  };
}
const snapshot = (t: Tables): string => JSON.stringify(Object.fromEntries(Object.entries(t).filter(([k]) => k !== 'admin_actions').map(([k, rows]) => [k, rows.map(({ updated_at: _u, ...r }) => r)])));

let tables: Tables;
let db: ReturnType<typeof memoryDb>['db'];
beforeEach(() => { vi.stubEnv('ADMIN_RELAY_SECRET', KEY.ADMIN_RELAY_SECRET); ({ db, tables } = memoryDb(seed())); state.db = db; });

describe('loadQueue', () => {
  it('sorts the items into their categories and counts the community cases without their content', async () => {
    const queue = await loadQueue(db, { site: null, cat: null, page: 1 }, {});
    expect(queue.counts).toEqual({ img: 1, bat: 1, rep: 1, grp: 1, aut: 5 });
    expect(queue.community).toBe(1);
    expect(queue.unread).toEqual([]);
    expect(JSON.stringify(queue)).not.toContain('SECRET CONTENT');
    const image = queue.items.find((i) => i.key === `report:${R(1)}`)!;
    expect(image.images).toEqual([IMG]);
    expect(image.cat).toBe('img');
    expect(queue.items.find((i) => i.key === 'group:7')!.remove).toBeNull();
    expect(queue.items.find((i) => i.key === 'card:2')).toMatchObject({ keep: null, remove: null });
    expect(queue.items.find((i) => i.key === `report:${R(3)}`)!.remove).toBeNull();
    expect(tables['reports']!.every((r) => r['status'] === 'pending')).toBe(true);
  });

  it('keeps to one category and one site', async () => {
    expect((await loadQueue(db, { site: null, cat: 'rep', page: 1 }, {})).items.map((i) => i.key)).toEqual([`report:${R(2)}`]);
    const anime = await loadQueue(db, { site: 'anime', cat: null, page: 1 }, {});
    expect(anime.items).toEqual([]);
  });

  it('says a source it cannot read, and a missing table holds nothing', async () => {
    delete tables['verse_edit_suggestions'];
    const queue = await loadQueue(db, { site: null, cat: null, page: 1 }, {});
    expect(queue.unread).toEqual([]);
    expect(queue.counts.aut).toBe(4);
  });

  it('classifies and finds uploaded images only', () => {
    expect(reportCategory({ reporter_id: ADMIN, details: '[Auto] x', reason: 'other', question_text: null })).toBe('aut');
    expect(uploadedImages({ cover_image_url: 'https://elsewhere.example/a.png', questions: [{ image: IMG }, { image: IMG }] })).toEqual([IMG]);
  });
});

describe('keep, remove, undo', () => {
  it('files a report on keep, hides the quiz on remove, deletes nothing, and the undo puts all back', async () => {
    const before = snapshot(tables);
    const kept = await applyQueue(db, 'keep', [`report:${R(1)}`, 'group:7', 'hidden:3'], ADMIN);
    expect(kept).toMatchObject({ done: 3, failed: 0 });
    expect(tables['reports']![0]!['status']).toBe('reviewed');
    expect(tables['verse_threads']![0]!['status']).toBe('published');
    const removed = await applyQueue(db, 'remove', [`report:${R(2)}`, `report:${R(4)}`, `report:${R(5)}`, 'suggestion:5'], ADMIN);
    expect(removed).toMatchObject({ done: 4, failed: 0 });
    expect(tables['quizzes']!.map((q) => q['status'])).toEqual(['published', 'removed', 'removed', 'removed']);
    expect(tables['debate_votes']![0]!['comment_hidden_at']).not.toBeNull();
    expect(Object.values(tables).every((rows) => rows.length > 0)).toBe(true);
    expect(tables['admin_actions']!.map((a) => a['action'])).toContain('queue.remove.report');

    for (const outcome of [kept, removed]) expect((await undoQueue(db, token(outcome), ADMIN)).failed).toBe(0);
    expect(snapshot(tables)).toBe(before);
  });

  it('a hidden post left hidden leaves the queue, and comes back when undone', async () => {
    const r = await applyQueue(db, 'remove', ['hidden:3'], ADMIN);
    tables['admin_actions']!.forEach((a) => { a['at'] = '1'; });
    expect((await loadQueue(db, { site: null, cat: null, page: 1 }, {})).items.map((i) => i.key)).not.toContain('hidden:3');
    await undoQueue(db, token(r), ADMIN);
    tables['admin_actions']!.reverse();
    expect((await loadQueue(db, { site: null, cat: null, page: 1 }, {})).items.map((i) => i.key)).toContain('hidden:3');
  });

  it('refuses what has no such action, a malformed key or step, and an item already handled', async () => {
    expect((await applyQueue(db, 'remove', ['group:7', 'card:2', 'report:1', 'quiz:x'], ADMIN)).done).toBe(0);
    await applyQueue(db, 'keep', [`report:${R(2)}`], ADMIN);
    expect((await applyQueue(db, 'remove', [`report:${R(2)}`], ADMIN)).done).toBe(0);
    expect(tables['quizzes']![1]!['status']).toBe('published');
    expect(parseKey('report:abc')).toBeNull();
    for (const bad of [null, [], [{ k: 'quiz', id: Q(1), prev: 'draft' }], [{ k: 'drop' }], [{ k: 'report', ids: ['x'] }]]) expect(parseSteps(bad)).toBeNull();
  });
});

describe('the undo list is signed, short lived and tied to what the action left', () => {
  const removeQuiz = () => applyQueue(db, 'remove', [`report:${R(2)}`], ADMIN);

  it('refuses a forged, an unsigned, a foreign or an expired list and writes nothing', async () => {
    const r = await removeQuiz();
    const good = token(r);
    const [body, mac] = good.split('.') as [string, string];
    const forged = Buffer.from(JSON.stringify({ at: r.at, by: ADMIN, steps: [{ k: 'quiz', id: Q(3), prev: 'published' }] })).toString('base64url');
    const before = snapshot(tables);
    for (const bad of [r.undo, `${forged}.${mac}`, `${body}.${'A'.repeat(mac.length)}`, body, `${good}.x`, token(r, R(7))]) {
      expect(await undoQueue(db, bad, ADMIN)).toMatchObject({ done: 0, failed: 1 });
    }
    expect(openUndo(good, ADMIN, Date.parse(r.at) + UNDO_TTL_MS)).not.toBeNull();
    expect(openUndo(good, ADMIN, Date.parse(r.at) + UNDO_TTL_MS + 1)).toBeNull();
    expect(openUndo(good, ADMIN, Date.parse(r.at), { ADMIN_RELAY_SECRET: 'another-secret-of-the-same-length' })).toBeNull();
    vi.useFakeTimers({ now: Date.parse(r.at) + UNDO_TTL_MS + 1000 });
    expect((await undoQueue(db, good, ADMIN)).done).toBe(0);
    vi.useRealTimers();
    expect(snapshot(tables)).toBe(before);
    expect(signUndo(r.undo, ADMIN, r.at, {})).toBeNull();
  });

  it('never republishes a quiz changed since the removal (its creator deleted it)', async () => {
    const r = await removeQuiz();
    // What DELETE /api/quiz/[id] writes.
    Object.assign(tables['quizzes']![1]!, { status: 'removed', updated_at: '2026-12-26T23:59:59.000Z' });
    const undone = await undoQueue(db, token(r), ADMIN);
    expect(undone.failed).toBe(1);
    expect(tables['quizzes']![1]!['status']).toBe('removed');
  });

  it('leaves a comment hidden again since, and a group already flagged again', async () => {
    const r = await applyQueue(db, 'remove', [`report:${R(5)}`], ADMIN);
    tables['debate_votes']![0]!['comment_hidden_at'] = '2026-12-26T23:00:00.000Z';
    await undoQueue(db, token(r), ADMIN);
    expect(tables['debate_votes']![0]!['comment_hidden_at']).toBe('2026-12-26T23:00:00.000Z');
    const kept = await applyQueue(db, 'keep', ['group:7'], ADMIN);
    tables['groups']![0]!['needs_review'] = true;
    expect((await undoQueue(db, token(kept), ADMIN)).failed).toBe(1);
  });
});
