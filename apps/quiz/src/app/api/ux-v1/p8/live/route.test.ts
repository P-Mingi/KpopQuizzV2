import { afterEach, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ fail: false }));
vi.mock('@/lib/ux-v1', () => ({ UX_V1: true }));
vi.mock('@/lib/ux-v1/p8/rail', () => ({ readCommunityLive: async () => { if (h.fail) throw new Error('db'); return { happening: [], debate: { date: '2026-12-26', votes: [3, 4] } }; } }));

import { GET } from './route';

afterEach(() => { h.fail = false; });

it('the answer is public and kept a minute by the CDN', async () => {
  const r = await GET();
  expect(r.headers.get('cache-control')).toContain('s-maxage=60');
  expect(await r.json()).toEqual({ happening: [], debate: { date: '2026-12-26', votes: [3, 4] } });
});

it('an error is never kept', async () => {
  h.fail = true;
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  const r = await GET();
  expect(r.status).toBe(503);
  expect(r.headers.get('cache-control')).toBe('no-store');
});
