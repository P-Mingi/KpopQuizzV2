// PU-1: which groups of a Pulse table may be linked: those whose hub is live and indexable, by the same rule as the
// generations table (rowHubHref: an empty hub is noindex). A failed read links nothing.

import { rowHubHref } from '@/lib/generations/rows';
import { getGroupsIndex } from '@/lib/ux-v1/p3/data';

import type { PulseHubs } from '@/components/pulse/report-v2';

export async function getPulseHubs(read: () => Promise<ReadonlyArray<{ slug: string; name: string; quizzes: number }>> = getGroupsIndex): Promise<PulseHubs> {
  try {
    const out = new Map<string, { href: string; name: string }>();
    for (const g of await read()) {
      const href = rowHubHref({ slug: g.slug, name: g.name, quizzes: g.quizzes, gen: null });
      if (href) out.set(g.slug, { href, name: g.name });
    }
    return out;
  } catch {
    return new Map();
  }
}
