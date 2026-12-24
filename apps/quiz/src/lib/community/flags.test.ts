// COMMUNITY-1 flags: off by default, the dependencies between them, the provider switch.

import { describe, expect, it } from 'vitest';

import { O1_FLAGS } from '@/lib/site/registry';

import { chatOn, communityOn, communityPublicOn, emailOn, gifProvider, gifsOn, indexingOn, legalDraftsOn, safetyMailOn } from './flags';

const COMMUNITY_FLAGS = ['NET_COMMUNITY', 'NEXT_PUBLIC_NET_COMMUNITY', 'NET_COMMUNITY_CHAT', 'NET_COMMUNITY_EMAIL', 'NET_COMMUNITY_INDEXING', 'NET_COMMUNITY_GIFS', 'NET_COMMUNITY_GIF_PROVIDER', 'NET_COMMUNITY_LEGAL'];

describe('community flags', () => {
  it('the eight names are in O1_FLAGS, server or public by their prefix, none reserved', () => {
    const rows = O1_FLAGS.filter((f) => f.name.startsWith('NET_COMMUNITY') || f.name.startsWith('NEXT_PUBLIC_NET_COMMUNITY'));
    expect(rows.map((f) => f.name)).toEqual(COMMUNITY_FLAGS);
    for (const f of rows) { expect(f.reserved).toBe(false); expect(f.scope).toBe(f.name.startsWith('NEXT_PUBLIC_') ? 'public' : 'server'); }
  });

  it('everything is off with an empty environment', () => {
    const ctx = { env: {} };
    expect([communityOn(ctx), communityPublicOn(ctx), chatOn(ctx), emailOn(ctx), indexingOn(ctx), gifsOn(ctx)]).toEqual([false, false, false, false, false, false]);
    expect(gifProvider(ctx)).toBeNull();
  });

  it("'1' and 'true' are on, '0', 'false' and anything else are off", () => {
    for (const v of ['1', 'true']) expect(communityOn({ env: { NET_COMMUNITY: v } })).toBe(true);
    for (const v of ['0', 'false', '', 'yes', 'on', ' 1']) expect(communityOn({ env: { NET_COMMUNITY: v } })).toBe(false);
  });

  it('chat, email, indexing and GIFs need NET_COMMUNITY', () => {
    const env = { NET_COMMUNITY_CHAT: '1', NET_COMMUNITY_EMAIL: '1', NET_COMMUNITY_INDEXING: '1', NET_COMMUNITY_GIFS: '1', NET_COMMUNITY_GIF_PROVIDER: 'fixture' };
    expect([chatOn({ env }), emailOn({ env }), indexingOn({ env }), gifsOn({ env })]).toEqual([false, false, false, false]);
    const on = { env: { ...env, NET_COMMUNITY: '1' } };
    expect([chatOn(on), emailOn(on), indexingOn(on), gifsOn(on)]).toEqual([true, true, true, true]);
  });

  it('CM-1b MOD1: the safety mails follow NET_COMMUNITY alone, the digest also needs NET_COMMUNITY_EMAIL', () => {
    expect(safetyMailOn({ env: {} })).toBe(false);
    expect(safetyMailOn({ env: { NET_COMMUNITY_EMAIL: '1' } })).toBe(false);
    expect(safetyMailOn({ env: { NET_COMMUNITY: '1' } })).toBe(true);
    expect(emailOn({ env: { NET_COMMUNITY: '1' } })).toBe(false);
    expect([safetyMailOn({ env: { NET_COMMUNITY: '1', NET_COMMUNITY_EMAIL: '1' } }), emailOn({ env: { NET_COMMUNITY: '1', NET_COMMUNITY_EMAIL: '1' } })]).toEqual([true, true]);
  });

  it('CM-1b CMB5: the legal drafts need NET_COMMUNITY, its public twin and NET_COMMUNITY_LEGAL', () => {
    expect(legalDraftsOn({ env: {} })).toBe(false);
    expect(legalDraftsOn({ env: { NET_COMMUNITY: '1' } })).toBe(false);
    expect(legalDraftsOn({ env: { NET_COMMUNITY_LEGAL: '1' } })).toBe(false);
    expect(legalDraftsOn({ env: { NET_COMMUNITY: '1', NET_COMMUNITY_LEGAL: '0' } })).toBe(false);
    // kq-security L3: without the public twin the side rail treats a known minor as a guest, so the promise is not published.
    expect(legalDraftsOn({ env: { NET_COMMUNITY: '1', NET_COMMUNITY_LEGAL: '1' } })).toBe(false);
    expect(legalDraftsOn({ env: { NET_COMMUNITY: '1', NEXT_PUBLIC_NET_COMMUNITY: '1', NET_COMMUNITY_LEGAL: '1' } })).toBe(true);
  });

  it('GIFs need a valid provider; the public twin is independent', () => {
    expect(gifsOn({ env: { NET_COMMUNITY: '1', NET_COMMUNITY_GIFS: '1' } })).toBe(false);
    expect(gifsOn({ env: { NET_COMMUNITY: '1', NET_COMMUNITY_GIFS: '1', NET_COMMUNITY_GIF_PROVIDER: 'giphy' } })).toBe(false);
    expect(gifsOn({ env: { NET_COMMUNITY: '1', NET_COMMUNITY_GIFS: '1', NET_COMMUNITY_GIF_PROVIDER: 'klipy' } })).toBe(true);
    expect(gifProvider({ env: { NET_COMMUNITY_GIF_PROVIDER: ' fixture ' } })).toBe('fixture');
    expect(communityPublicOn({ env: { NEXT_PUBLIC_NET_COMMUNITY: '1' } })).toBe(true);
    expect(communityOn({ env: { NEXT_PUBLIC_NET_COMMUNITY: '1' } })).toBe(false);
  });

  it('the fixture provider is refused on a production deployment and in a production build without the test switch', () => {
    const fx = { NET_COMMUNITY: '1', NET_COMMUNITY_GIFS: '1', NET_COMMUNITY_GIF_PROVIDER: 'fixture' };
    expect(gifProvider({ env: { ...fx, VERCEL_ENV: 'preview', NODE_ENV: 'production' } })).toBeNull();
    expect(gifProvider({ env: { ...fx, VERCEL_ENV: 'production' } })).toBeNull();
    expect(gifProvider({ env: { ...fx, VERCEL_ENV: 'production', NODE_ENV: 'production', NET_COMMUNITY_ALLOW_FIXTURE: '1' } })).toBeNull();
    expect(gifsOn({ env: { ...fx, VERCEL_ENV: 'production' } })).toBe(false);
    expect(gifProvider({ env: { ...fx, NODE_ENV: 'production', NET_COMMUNITY_ALLOW_FIXTURE: '1' } })).toBe('fixture');
    expect(gifProvider({ env: { ...fx, VERCEL_ENV: 'preview', NODE_ENV: 'development' } })).toBe('fixture');
    expect(gifProvider({ env: { NET_COMMUNITY_GIF_PROVIDER: 'klipy', VERCEL_ENV: 'production', NODE_ENV: 'production' } })).toBe('klipy');
  });
});
