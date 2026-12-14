// UX-1 T5 (prototype C, rulebook 4.2): one counter on /groups. With UX v11 the intro counts the groups with a quiz without the
// General K-pop category; the title and the description read that same number. The legacy page keeps its own row count.
import { afterEach, describe, expect, it, vi } from 'vitest';

const flags = vi.hoisted(() => ({ v1: true }));
vi.mock('@/lib/ux-v1', () => ({ get UX_V1() { return flags.v1; } }));
vi.mock('@/components/group/ux-v1/groups-index', () => ({ GroupsIndexV11: vi.fn() }));
vi.mock('@/lib/ux-v1/p3/data', () => ({
  getGroupsDirectoryIndex: vi.fn(async () => ({ groups: [], directory: { withQuizzes: 74, gens: [], noGen: 74 } })),
}));
vi.mock('@/lib/db/queries/group-directory', () => ({
  // 75 rows: the 74 groups and the General K-pop category.
  getDirectoryGroups: vi.fn(async () => Array.from({ length: 75 }, (_, i) => ({ group: { id: i }, quizzes: 1 }))),
  alphaKey: (n: string) => n.charAt(0),
}));

import { generateMetadata } from './page';

afterEach(() => { flags.v1 = true; });

describe('/groups metadata', () => {
  it('UX v11: the title gives the intro number (74), not the directory rows (75)', async () => {
    const m = await generateMetadata();
    expect(m.title).toBe('K-pop Groups A to Z: 74 Groups with Quizzes');
    expect(String(m.description)).toContain(', 74 in all,');
  });

  it('flag off: the legacy page keeps its own count', async () => {
    flags.v1 = false;
    expect((await generateMetadata()).title).toBe('K-pop Groups A to Z: 75 Groups with Quizzes');
  });
});
