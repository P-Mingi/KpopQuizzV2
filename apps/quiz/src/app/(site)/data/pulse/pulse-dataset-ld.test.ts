import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

import { DATA_LICENCE } from '@/lib/seo/org';

import type { PulsePayload } from '@/lib/pulse/compute';

// Google asked for creator and license on the Datasets listed in the hasPart of /data/pulse. Each of them must carry the same
// creator, license and description as the Dataset of its own month page (both read lib/pulse/dataset-ld.ts).

const payload = (month: string, monthLabel: string, fandom: string | null, plays: number): PulsePayload => ({
  month,
  monthLabel,
  windowStart: `${month}-01T00:00:00.000Z`,
  windowEnd: `${month}-28T00:00:00.000Z`,
  generatedAt: `${month}-28T10:00:00.000Z`,
  fandom: fandom ? { name: fandom, slug: 'x', plays: 120, sentence: 's' } : null,
  mostPlayed: [],
  duel: null,
  debate: null,
  community: { plays, quizzesCreated: 4, newFans: 9 },
  recognition: null,
  citations: [],
});
const ROWS = [
  { month: '2026-11', payload: payload('2026-11', 'November 2026', 'Stray Kids', 12345), updatedAt: '2026-12-01T00:00:00.000Z' },
  { month: '2026-10', payload: payload('2026-10', 'October 2026', null, 987), updatedAt: '2026-11-01T00:00:00.000Z' },
];

vi.mock('@/lib/pulse/data', () => ({
  PULSE_MONTH_RE: /^\d{4}-\d{2}$/,
  listPulseReports: async () => ROWS,
  getPulseReport: async (m: string) => ROWS.find((r) => r.month === m) ?? null,
}));
vi.mock('@/components/pulse/report-view', () => ({ PulseReportView: () => null }));

type Ld = Record<string, unknown> & { '@type': string };
const ldOf = (html: string): Ld[] =>
  [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]!) as Ld);

describe('Pulse index: the Datasets of hasPart carry creator, license and description of their month page', () => {
  it('each hasPart Dataset equals the Dataset of its month page for creator, license and description', async () => {
    const index = (await import('./page')).default;
    const monthPage = (await import('./[month]/page')).default;
    const collection = ldOf(renderToStaticMarkup(await index())).find((l) => l['@type'] === 'CollectionPage')!;
    const parts = collection.hasPart as Array<Record<string, unknown>>;
    expect(parts).toHaveLength(ROWS.length);
    for (const row of ROWS) {
      const part = parts.find((p) => p.url === `https://kpopquiz.org/data/pulse/${row.month}`)!;
      const dataset = ldOf(renderToStaticMarkup(await monthPage({ params: Promise.resolve({ month: row.month }) }))).find((l) => l['@type'] === 'Dataset')!;
      expect(part['@type']).toBe('Dataset');
      expect(part.creator).toEqual(dataset.creator);
      expect(part.license).toBe(dataset.license);
      expect(part.license).toBe(DATA_LICENCE.url);
      expect(part.description).toBe(dataset.description);
      expect(typeof part.description === 'string' && part.description.length > 0).toBe(true);
      expect(part.creator).toMatchObject({ '@type': 'Organization', name: 'KpopQuiz' });
      expect(part.name).toBe(dataset.name);
      expect(part.dateModified).toBe(dataset.dateModified);
    }
  });

  it('no other schema type was added to the index page', async () => {
    const index = (await import('./page')).default;
    const types = ldOf(renderToStaticMarkup(await index())).map((l) => l['@type']);
    expect(types).toEqual(['CollectionPage', 'BreadcrumbList']);
  });
});
