// COUTS-1 (F1, M2 of the 2026-12-27 reviews): a quiz the moderation queue removes or puts back expires like every other status change,
// with IndexNow only for a quiz of the build's own site; a community post it restores or hides again refreshes /community. The queue runs
// in the hub build, so these reach that build's cache only (see expireQuizzes in queue-actions.ts).
import { beforeEach, describe, expect, it, vi } from 'vitest';

const changed = vi.fn();
const refreshed = vi.fn();
vi.mock('@/lib/seo/quiz-freshness', () => ({ onQuizzesChanged: (...a: unknown[]) => changed(...a) }));
vi.mock('@/lib/ux-v1/p8/refresh', () => ({ refreshCommunityHome: () => refreshed() }));
vi.mock('@/lib/site/registry', async (orig) => ({ ...(await orig<typeof import('@/lib/site/registry')>()), SITE_ID: 'hub' }));
vi.mock('@/lib/admin/journal', () => ({ logAdminAction: vi.fn() }));

import { applyQueue, undoQueue } from './queue-actions';
import { memoryDb, type Tables } from './queue-test-db';
import { signUndo } from './undo-token';

const ADMIN = '00000000-0000-4000-8000-0000000000ad';
const R = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;
const Q = (n: number) => `10000000-0000-4000-8000-00000000000${n}`;

function seed(): Tables {
  return {
    reports: [
      { id: R(1), quiz_id: Q(1), debate_vote_id: null, status: 'pending' },
      { id: R(2), quiz_id: Q(2), debate_vote_id: null, status: 'pending' },
    ],
    quizzes: [
      { id: Q(1), slug: 'bts-army', status: 'published', site_id: 'kpop', groups: { slug: 'bts' } },
      { id: Q(2), slug: 'hub-quiz', status: 'flagged', site_id: 'hub', groups: [{ slug: 'fans' }] },
    ],
    community_autohidden: [{ id: 3, target_type: 'thread', target_id: 11, target_ref: null, prev_status: 'published', restored_at: null, restored_by: null }],
    verse_threads: [{ id: 11, status: 'hidden' }],
    verse_flags: [],
    admin_actions: [],
  };
}

let db: ReturnType<typeof memoryDb>['db'];
beforeEach(() => {
  vi.stubEnv('ADMIN_RELAY_SECRET', 'test-relay-secret-not-a-real-one');
  ({ db } = memoryDb(seed()));
  changed.mockReset();
  refreshed.mockReset();
});

describe('the queue expires what it changes', () => {
  it('a removal expires the quiz, its hub and the lists; IndexNow only for the build\'s own site', async () => {
    const r = await applyQueue(db, 'remove', [`report:${R(1)}`, `report:${R(2)}`], ADMIN);
    expect(r.done).toBe(2);
    expect(changed.mock.calls).toEqual([
      ['removed', [{ slug: 'bts-army', groupSlug: 'bts', announce: false }]],
      ['removed', [{ slug: 'hub-quiz', groupSlug: 'fans', announce: true }]],
    ]);
    changed.mockReset();
    expect((await undoQueue(db, signUndo(r.undo, ADMIN, r.at), ADMIN)).failed).toBe(0);
    expect(changed.mock.calls).toEqual([
      ['published', [{ slug: 'bts-army', groupSlug: 'bts', announce: false }]],
      ['published', [{ slug: 'hub-quiz', groupSlug: 'fans', announce: true }]],
    ]);
  });

  it('a keep on a report expires nothing; a refused removal expires nothing', async () => {
    await applyQueue(db, 'keep', [`report:${R(1)}`], ADMIN);
    await applyQueue(db, 'remove', [`report:${R(1)}`], ADMIN); // already filed: refused
    expect(changed).not.toHaveBeenCalled();
  });

  it('a restored post and its undo refresh /community', async () => {
    const r = await applyQueue(db, 'keep', ['hidden:3'], ADMIN);
    expect(refreshed).toHaveBeenCalledTimes(1);
    await undoQueue(db, signUndo(r.undo, ADMIN, r.at), ADMIN);
    expect(refreshed).toHaveBeenCalledTimes(2);
  });
});
