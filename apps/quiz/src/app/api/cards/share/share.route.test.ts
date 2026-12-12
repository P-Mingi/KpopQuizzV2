// CARDS-UPGRADE-1 lane C: GET /api/cards/share/{n}?f=story|og. The 404 rules (build, the two flags, the private launch, a card not in packs, a card that is neither
// Gold nor Full Art, a bad format), the PNG size of both formats, the cache header, and that the image carries no nickname (the route reads no session and no profile:
// the test counts the calls to the database client, and the bytes of the PNG carry no text, so the guard is the code path itself).
import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { fixtureCatalog } from '@/lib/cards/ui-fixture';

import type { UiCatalog } from '@/lib/cards/ui-types';

const h = vi.hoisted(() => ({ site: 'hub', sessions: 0, services: 0, cat: null as unknown, pl: false }));
vi.mock('@/lib/cards/private', () => ({ privateLaunchOn: () => h.pl, privateLaunchBars: () => h.pl }));
vi.mock('@/lib/cards/ui-catalog', () => ({ loadCatalog: async () => h.cat }));
vi.mock('@/lib/site/registry', async (orig) => ({ ...(await orig<typeof import('@/lib/site/registry')>()), get SITE_ID() { return h.site; } }));
vi.mock('@/lib/supabase/server', () => ({
  createServerClient: async () => { h.sessions += 1; return { auth: { getUser: async () => ({ data: { user: null } }) } }; },
  createServiceRoleClient: () => { h.services += 1; return {}; },
}));

import { GET } from './[n]/route';

const call = async (n: string, f?: string): Promise<Response> => GET(new NextRequest(`http://localhost/api/cards/share/${n}${f === undefined ? '' : `?f=${f}`}`), { params: Promise.resolve({ n }) });
const size = (b: Uint8Array): { w: number; h: number } => { const v = new DataView(b.buffer, b.byteOffset, b.byteLength); return { w: v.getUint32(16), h: v.getUint32(20) }; };
// The fixture has no Full Art card (the prototype's binder shows it as not issued yet): one Gold card becomes a Full Art card of this test's own catalog.
const base = fixtureCatalog();
const gold = base.cards.find((c) => c.edition === 'gold' && c.photo)!;
const other = base.cards.find((c) => c.edition === 'gold' && c.photo && c.n !== gold.n)!;
const full = { ...other, edition: 'full' as const, rarity: 'L' as const };
const cat: UiCatalog = { ...base, cards: base.cards.map((c) => (c.n === other.n ? full : c)) };
const retired = base.cards.find((c) => c.edition === 'gold' && c.photo && c.n !== gold.n && c.n !== other.n)!;
const cat2: UiCatalog = { ...cat, cards: cat.cards.filter((c) => c.n !== retired.n), retired: [retired] };
const std = cat.cards.find((c) => c.edition === 'std' && c.photo)!;

const ENV = ['NET_CARDS', 'NET_CARDS_INVITES', 'CARDS_UI_FIXTURE', 'NET_PRIVATE_LAUNCH'] as const;
const saved: Record<string, string | undefined> = {};
beforeEach(() => {
  for (const k of ENV) saved[k] = process.env[k];
  process.env.NET_CARDS = '1'; process.env.NET_CARDS_INVITES = '1'; process.env.CARDS_UI_FIXTURE = '1';
  h.site = 'hub'; h.sessions = 0; h.services = 0; h.cat = cat2; h.pl = false;
});
afterEach(() => { for (const k of ENV) { if (saved[k] === undefined) delete process.env[k]; else process.env[k] = saved[k]; } });

describe('the share image route: the 404 rules', () => {
  it('the fixture has a Gold, a Full Art and a Standard card with a photo', () => {
    expect(gold && full && std).toBeTruthy();
  });
  it('404 not_found on another build, with NET_CARDS off and with NET_CARDS_INVITES off', async () => {
    h.site = 'kpop';
    expect((await call(String(gold.n))).status).toBe(404);
    h.site = 'hub';
    process.env.NET_CARDS = '0';
    expect((await call(String(gold.n))).status).toBe(404);
    process.env.NET_CARDS = '1'; process.env.NET_CARDS_INVITES = '0';
    const r = await call(String(gold.n));
    expect(r.status).toBe(404);
    expect(await r.json()).toEqual({ error: 'not_found' });
  });
  it('404 while the private launch bars the visitor, like every other Cards route', async () => {
    h.pl = true;
    const r = await call(String(gold.n));
    expect(r.status).toBe(404);
    expect(await r.json()).toEqual({ error: 'not_found' });
  });
  it('404 for a Gold card that is out of packs (retired)', async () => {
    expect((await call(String(retired.n))).status).toBe(404);
  });
  it('404 for a card that is not Gold or Full Art, a card that does not exist, and a bad number or format', async () => {
    expect((await call(String(std.n))).status).toBe(404);
    expect((await call('999999')).status).toBe(404);
    expect((await call('abc')).status).toBe(404);
    expect((await call('-1')).status).toBe(404);
    expect((await call(String(gold.n), 'pdf')).status).toBe(404);
  });
});

describe('the share image route: the PNG', () => {
  it('a Gold card in the story format is 1080 x 1920, cached for a day', async () => {
    const r = await call(String(gold.n), 'story');
    expect(r.status).toBe(200);
    expect(r.headers.get('content-type')).toBe('image/png');
    expect(r.headers.get('cache-control')).toBe('public, max-age=86400');
    expect(size(new Uint8Array(await r.arrayBuffer()))).toEqual({ w: 1080, h: 1920 });
  }, 60_000);
  it('a Full Art card in the og format is 1200 x 630, and the story is the default format', async () => {
    const og = await call(String(full.n), 'og');
    expect(og.status).toBe(200);
    expect(size(new Uint8Array(await og.arrayBuffer()))).toEqual({ w: 1200, h: 630 });
    const dflt = await call(String(full.n));
    expect(size(new Uint8Array(await dflt.arrayBuffer()))).toEqual({ w: 1080, h: 1920 });
  }, 60_000);
  it('reads no session and no profile: no database client is made for an image', async () => {
    await call(String(gold.n), 'og');
    expect(h.sessions).toBe(0);
    expect(h.services).toBe(0);
  }, 60_000);
});
