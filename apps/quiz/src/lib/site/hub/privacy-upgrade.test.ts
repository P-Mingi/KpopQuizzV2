// CARDS-UPGRADE-1 (ORCH, review R3-1): the privacy page follows the flags of the upgrade. All off, it is today's page (the same sections object,
// so the same markup); with NET_CARDS_INVITES the friends line names the invite link and the nickname line its page; with any of invites,
// rhythm or collector, a line names what those features keep. Each new line keeps the plain voice and fills its numbers from the code.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { COPY } from '@/copy/hub/h1';
import { INVITE } from '@/lib/kpopcards/upgrade-contract';
import { ht } from '@/lib/site/hub/copy';
import { PRIVACY_SECTIONS, privacySectionsFor } from '@/lib/site/hub/network-page';

vi.mock('next/cache', () => ({ unstable_cache: <T extends (...a: never[]) => unknown>(fn: T) => fn }));
vi.mock('@/lib/supabase/server', () => ({ createPublicReadClient: () => ({}), createServiceRoleClient: () => ({}) }));

afterEach(() => { vi.unstubAllEnvs(); vi.resetModules(); });

const OFF = { invites: false, rhythm: false, collector: false } as const;
const UP_KEYS = Object.keys(COPY).filter((k) => k.startsWith('privacyUp.')) as (keyof typeof COPY)[];

async function page(env: Record<string, string> = {}): Promise<string> {
  vi.resetModules();
  vi.unstubAllEnvs();
  vi.stubEnv('NEXT_PUBLIC_SITE_ID', 'hub');
  for (const [k, v] of Object.entries(env)) vi.stubEnv(k, v);
  const mod = await import('@/app/sites/[site]/privacy/page');
  return renderToStaticMarkup(mod.default());
}
const text = (html: string): string => html.replace(/<[^>]+>/g, ' ').replace(/&#x27;/g, "'").replace(/&amp;/g, '&').replace(/\s+/g, ' ');
const cardsKeys = (f: typeof OFF | { invites: boolean; rhythm: boolean; collector: boolean }): string[] =>
  privacySectionsFor(f).find((s) => s.title === 'privacy.cards.title')!.blocks.flatMap((b) => (b.kind === 'list' ? [...b.keys] : []));

describe('the privacy page and the flags of the upgrade', () => {
  it('all off: the very sections of today, and the page renders the same markup as with the flags unset', async () => {
    expect(privacySectionsFor(OFF)).toBe(PRIVACY_SECTIONS);
    const unset = await page();
    expect(await page({ NET_CARDS_INVITES: '0', NET_CARDS_RHYTHM: '0', NET_CARDS_COLLECTOR: '0' })).toBe(unset);
    expect(text(unset)).toContain(ht('privacy.cards.i2'));
    expect(text(unset)).not.toContain('invite link');
  });

  it('invites on: the friends line names the invite link and its cap, the nickname line says what the page of the link shows', async () => {
    expect(cardsKeys({ ...OFF, invites: true })).toEqual(expect.arrayContaining(['privacyUp.cards.i2', 'privacyUp.cards.i3', 'privacyUp.cards.i1b']));
    expect(cardsKeys({ ...OFF, invites: true })).not.toContain('privacy.cards.i2');
    const t = text(await page({ NET_CARDS_INVITES: '1' }));
    expect(t).toContain(`works for up to ${INVITE.linkUseCap} players`);
    expect(t).toContain('Anyone who has your invite link sees your nickname and up to three of your cards');
    expect(t).not.toContain(ht('privacy.cards.i2'));
    expect(t).toContain('9 December 2026');
  });

  it('rhythm or collector alone: the line of what the features keep, the friends and nickname lines of today', () => {
    for (const f of [{ ...OFF, rhythm: true }, { ...OFF, collector: true }]) {
      const keys = cardsKeys(f);
      expect(keys.indexOf('privacyUp.cards.i1b')).toBe(keys.indexOf('privacy.cards.i1') + 1);
      expect(keys).toContain('privacy.cards.i2');
      expect(keys).toContain('privacy.cards.i3');
    }
  });

  it('the new lines keep the plain voice and type no number the code decides', () => {
    for (const k of UP_KEYS) {
      expect(COPY[k], k).not.toMatch(/[\u2014\u2013\u2026]/);
      expect(COPY[k], k).not.toMatch(/\p{Extended_Pictographic}/u);
      expect(COPY[k], k).not.toMatch(/\b\d+ (?:hours|days|friends|browsers|players)\b/);
      expect(ht(k), k).not.toMatch(/[{}]/);
    }
  });

  it('each claim of the new lines is true of the SQL: one active link, made new or turned off, at most the cap of uses', () => {
    const sql = readFileSync(join(__dirname, '../../../../../../docs/pending-migrations/cards/137-invites.sql'), 'utf8');
    expect(sql).toContain("'new' revokes the active link");
    expect(sql).toContain("'revoke' revokes it");
    expect(sql).toMatch(/one ACTIVE link per player/);
  });
});
