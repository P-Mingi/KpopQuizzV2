// COMMUNITY-1 (CMC, board S35 crop 4): the K-pop Lounge line under a solved Kpopdle. It reads in French on a French page and in English on an
// English one; with the community flags off communityBurrowHref gives no href, the page passes none and nothing is drawn. The fake store stands
// in for the database (an open K-pop Lounge), so the flags-on case is a real control of the flags-off one. Invented cast only (plan 14.1).
import { readFileSync } from 'node:fs';

import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { fakeDriver, seedWorld } from '@/lib/community/contract-cases';
import { communityBurrowHref } from '@/lib/community/server/burrow';
import { useFakeCommunity } from '@/lib/community/server/rpc';

import { DleLoungeLine } from './dle-game';

const FR = 'Parle du Kpopdle du jour dans le K-pop Lounge';
const EN = 'Talk about today&#x27;s Kpopdle in the K-pop Lounge';
const line = (locale: 'en' | 'fr', href: string | null): string => renderToStaticMarkup(h(DleLoungeLine, { locale, href }));

describe('the K-pop Lounge line under a solved Kpopdle', () => {
  beforeAll(async () => {
    const d = fakeDriver();
    await seedWorld(d);
    // the shared world opens the K-pop Lounge (contract section 13)
    useFakeCommunity(d.store);
  });
  afterEach(() => vi.unstubAllEnvs());
  afterAll(() => useFakeCommunity(null));

  it('reads in French on a fr page, in English on an en page, and links to the daily thread of the Lounge', async () => {
    vi.stubEnv('NET_COMMUNITY', '1');
    const href = await communityBurrowHref();
    expect(href).toMatch(/\/community\/lounge\/posts\?flair=Daily%20thread$/);
    const fr = line('fr', href);
    expect(fr).toContain('data-testid="dle-community-link"');
    expect(fr).toContain(`>${FR}</a>`);
    expect(fr).not.toContain('Talk about');
    expect(fr).toContain('href="');
    expect(fr).toContain('/community/lounge/posts?flair=Daily%20thread"');
    const en = line('en', href);
    expect(en).toContain(`>${EN}</a>`);
    expect(en).not.toContain(FR);
  });

  it('is absent with the flags off: no href, so nothing is drawn on a fr or an en page', async () => {
    vi.stubEnv('NET_COMMUNITY', '');
    const href = await communityBurrowHref();
    expect(href).toBeNull();
    expect(line('fr', href)).toBe('');
    expect(line('en', href)).toBe('');
  });

  it('the game draws it from the communityHref prop only, and the page sets that prop only from communityBurrowHref of a K-pop game', () => {
    const game = readFileSync(new URL('./dle-game.tsx', import.meta.url), 'utf8');
    expect(game).toContain('<DleLoungeLine locale={locale} href={communityHref} />');
    const page = readFileSync(new URL('./dle-game-page.tsx', import.meta.url), 'utf8');
    expect(page).toContain("const communityHref = world.universe === 'kpop' ? await communityBurrowHref() : null;");
    expect(page).toContain('...(communityHref ? { communityHref } : {})');
  });
});
