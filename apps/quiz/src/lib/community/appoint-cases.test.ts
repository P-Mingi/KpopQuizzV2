// AM08 and AM09 on the fake store: the appointment cases (contract-cases.ts, APPOINT_CASES) and the daily thread that goes to the Lounge only.
// The same cases run on the SQL with AM08 applied in sql/am08.test.ts (the private file, skipped when absent).

import { describe, expect, it } from 'vitest';

import { APPOINT_CASES, fakeDriver, runCase, seedWorld } from './contract-cases';

describe('fake store: the appointment cases', () => {
  for (const c of APPOINT_CASES) {
    it(`${c.id}: ${c.title}`, async () => {
      await runCase(fakeDriver(), c);
    });
  }
});

describe('fake store: the daily thread goes to the Lounge only, never to News', () => {
  async function world() {
    const d = fakeDriver();
    await seedWorld(d);
    const store = d.store as unknown as { spaces: Array<Record<string, unknown>>; channels: Array<Record<string, unknown>> };
    const lounge = store.spaces.find((s) => s.id === d.world.space.lounge)!;
    // News is a second space of kind lounge on the K-pop site, with its own board (5-LC01-v2)
    store.spaces.push({ ...lounge, id: 9000, slug: 'news', name: 'News', status: 'open' });
    store.channels.push({ ...store.channels.find((c) => c.space_id === lounge.id && c.kind === 'board')!, id: 9001, space_id: 9000 });
    const thread = async (day: string): Promise<{ created: boolean; post_id: number | null }> => (await d.call('service', 'cm_daily_thread', { p_site: 'kpop', p_quiz: 'quiz-1', p_day: day })) as { created: boolean; post_id: number | null };
    const spaceOf = (id: number | null): unknown => (id === null ? null : (d.store as unknown as { posts: Array<{ id: number; space_id: number }> }).posts.find((p) => p.id === id)?.space_id);
    return { d, lounge, thread, spaceOf };
  }

  it('the Lounge open: the thread is in the Lounge even with News open', async () => {
    const { d, thread, spaceOf } = await world();
    const r = await thread('2027-01-02');
    expect(r.created).toBe(true);
    expect(spaceOf(r.post_id)).toBe(d.world.space.lounge);
  });

  it('the Lounge closed or planned with News open: no thread that day, nothing in News', async () => {
    const { d, lounge, thread } = await world();
    for (const status of ['closed', 'planned', 'resting']) {
      lounge.status = status;
      expect(await thread(`2027-01-0${status.length}`)).toEqual({ post_id: null, created: false });
    }
    expect((d.store as unknown as { posts: Array<{ space_id: number }> }).posts.some((p) => p.space_id === 9000)).toBe(false);
  });
});
