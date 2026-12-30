import { afterEach, describe, expect, it, vi } from 'vitest';

import { isKnownRouteWith } from '@/lib/route-allowlist';

import { VOICE_SOURCE, koreanCourseFrom, voiceBlocksFor } from './gate';

interface Rule { source: string; destination: string }
interface Config {
  headers: () => Promise<{ source: string; headers: { key: string; value: string }[] }[]>;
  rewrites: () => Promise<{ beforeFiles: Rule[] }>;
}

async function build(site: 'kpop' | 'anime' | 'hub', course: '' | '1'): Promise<{ before: Rule[]; robots: string[] }> {
  vi.resetModules();
  const env = { NEXT_PUBLIC_SITE_ID: site === 'kpop' ? '' : site, SITE_ID: site === 'kpop' ? '' : site, NEXT_PUBLIC_UX_V1: '1', NEXT_PUBLIC_KOREAN_COURSE: course, PRIVATE_LAUNCH: '0', NET_INDEXING: '1' };
  for (const [k, v] of Object.entries(env)) vi.stubEnv(k, v);
  const config = (await import('../../../../next.config')).default as unknown as Config;
  const before = (await config.rewrites()).beforeFiles;
  const robots = (await config.headers()).filter((r) => r.source === VOICE_SOURCE).flatMap((r) => r.headers.map((x) => `${x.key}: ${x.value}`));
  vi.unstubAllEnvs();
  return { before, robots };
}

afterEach(() => { vi.unstubAllEnvs(); });

describe('the sound files of the course (public/ is shared by the three builds)', () => {
  it('kpop with the switch off: a 404 rule before the filesystem, noindex', async () => {
    const { before, robots } = await build('kpop', '');
    expect(before).toContainEqual({ source: VOICE_SOURCE, destination: '/page-not-found' });
    expect(robots).toEqual(['X-Robots-Tag: noindex']);
  }, 30_000);

  it('kpop with the switch on: served, still noindex', async () => {
    const { before, robots } = await build('kpop', '1');
    expect(before.some((r) => r.source === VOICE_SOURCE)).toBe(false);
    expect(robots).toEqual(['X-Robots-Tag: noindex']);
  }, 30_000);

  it.each(['anime', 'hub'] as const)('%s: a 404 whatever the switch says', async (site) => {
    const { before, robots } = await build(site, '1');
    expect(before).toContainEqual({ source: VOICE_SOURCE, destination: `/sites/${site}/gone` });
    expect(robots).toEqual([]); // no header rule needed: the answer is a 404
  }, 30_000);

  it('the switch is on only for kpop with UX v1', () => {
    expect(koreanCourseFrom('1', true, 'anime')).toBe(false);
    expect(voiceBlocksFor('kpop', true)).toEqual([]);
  });

  it('the allowlist knows no page under /learn or /learn-hangul with the switch off', () => {
    for (const p of ['/learn', '/learn/voice', '/learn-hangul']) expect(isKnownRouteWith(p, { v1: true, v12: true }), p).toBe(false);
  });
});
