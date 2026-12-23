// ME-PASSPORT (owner, 2026-12-23): kpopquiz.org/me stays the detailed KpopQuiz passport (badges, groups, collection, Community and
// Leaderboard rows) and always links the common Bunnyverse passport, as the OtakuQuiz /me does. No redirect, so no loop: the common
// passport (bunnyverse.org/passport) links each site's /me, and /me links it back.
import { readFileSync } from 'node:fs';

import { afterEach, describe, expect, it, vi } from 'vitest';

afterEach(() => { vi.unstubAllEnvs(); });

const ME = readFileSync('src/app/(site)/me/page.tsx', 'utf8');
/** The code of /me without its comment lines (a comment may name the passport host). */
const CODE = ME.split('\n').filter((l) => !l.trim().startsWith('//')).join('\n');

describe('kpopquiz.org/me links the Bunnyverse passport', () => {
  it('the UX passport footer always holds the link, after the collection when there is one', () => {
    expect(ME).toContain("const whole = <p className=\"ux-help\"><a className=\"ux-lnk\" href={commonPassportHref()}>{p1('me.wholePassport')}</a></p>;");
    expect(ME).toContain('footer={uxCollection ? <>{uxCollection}{whole}</> : whole}');
  });

  it('/me never redirects a signed-in fan to the passport (the common passport links /me: a redirect would loop)', () => {
    expect(CODE).not.toMatch(/redirect\([^)]*passport/);
    expect(CODE).not.toContain('bunnyverse.org');
  });

  it('on the kpop build the link is the signed-in jump to the hub /passport, a path kpop serves, and the copy names the network', async () => {
    vi.resetModules();
    vi.stubEnv('NEXT_PUBLIC_SITE_ID', 'kpop');
    const [{ commonPassportHref }, { p1 }, routing] = await Promise.all([import('./common-passport'), import('./copy'), import('@/lib/site/routing')]);
    expect(commonPassportHref()).toBe('/auth/passport/out?to=hub&next=%2Fpassport&via=k.pp');
    expect(routing.isKnownRouteFor('kpop', '/auth/passport/out', { v1: true, v12: true })).toBe(true);
    expect(p1('me.wholePassport')).toBe('See your whole Bunnyverse passport');
  });
});
