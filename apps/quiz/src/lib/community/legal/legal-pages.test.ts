// CM-1b MOD4, MOD5 and CMB5: the terms and privacy pages of the three sites. The drafts need NET_COMMUNITY and NET_COMMUNITY_LEGAL; with either off they are today's (old sentences present, no community block, Contact keeps its
// number); with it on they carry the community blocks, the replaced sentences are gone, and each site names itself.
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { fill, legalNamesFor } from './names';
import { COMMUNITY_PRIVACY_SECTIONS, PRIVACY_ADS_AGE, PRIVACY_CHILDREN, PRIVACY_KPOP_RETENTION } from './privacy';
import { COMMUNITY_TERMS_SECTIONS, TERMS_ACCOUNT_AGE, TERMS_HUB_MINORS, TERMS_MODERATION_SENTENCE } from './terms';

import type { SiteId } from '@/lib/site/types';

vi.setConfig({ testTimeout: 30_000 });

afterEach(() => { vi.unstubAllEnvs(); vi.resetModules(); });

type Kind = 'terms' | 'privacy';

const text = (html: string): string => html.replace(/<!-- -->/g, '').replace(/<[^>]+>/g, ' ').replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/&amp;/g, '&').replace(/\s+/g, ' ');

async function page(site: SiteId, kind: Kind, community: boolean, legal: boolean = community): Promise<{ html: string; plain: string }> {
  vi.resetModules();
  vi.unstubAllEnvs();
  if (site !== 'kpop') vi.stubEnv('NEXT_PUBLIC_SITE_ID', site);
  vi.stubEnv('NET_COMMUNITY', community ? '1' : '');
  vi.stubEnv('NEXT_PUBLIC_NET_COMMUNITY', community ? '1' : '');
  vi.stubEnv('NET_COMMUNITY_LEGAL', legal ? '1' : '');
  let element: React.ReactElement;
  if (kind === 'terms') {
    if (site === 'kpop') element = (await import('@/app/(site)/terms/page')).default();
    else element = (await import('@/app/sites/[site]/terms/page')).default();
  } else if (site === 'kpop') element = (await import('@/app/(site)/privacy/page')).default();
  else {
    const { HubPrivacy } = await import('@/components/hub/hub-privacy');
    element = HubPrivacy();
  }
  const html = renderToStaticMarkup(element);
  return { html, plain: text(html) };
}

async function names(site: SiteId) {
  const { REGISTRY } = await import('@/lib/site/registry');
  return legalNamesFor(REGISTRY[site]);
}

const SITES: readonly SiteId[] = ['kpop', 'anime', 'hub'];
const termsBlocks = COMMUNITY_TERMS_SECTIONS.flatMap((s) => [s.heading, ...s.paragraphs]);
const privacyBlocks = COMMUNITY_PRIVACY_SECTIONS.flatMap((s) => [s.heading, ...s.paragraphs]);

describe('terms pages', () => {
  const OLD_AGE: Record<SiteId, string> = { kpop: 'at least 15 years old to use KpopQuiz', anime: 'at least 13 years old to use OtakuQuiz', hub: 'at least 15 years old to have an account' };
  const CONTACT: Record<SiteId, string> = { kpop: '11. Contact', anime: '11. Contact', hub: '14. Contact' };
  const NEW_CONTACT: Record<SiteId, string> = { kpop: '13. Contact', anime: '13. Contact', hub: '16. Contact' };

  for (const site of SITES) {
    it(`${site}: flag off is today's page, with no community block`, async () => {
      const { html, plain } = await page(site, 'terms', false);
      expect(plain).toContain(OLD_AGE[site]);
      expect(html).toContain(`>${CONTACT[site]}</h2>`);
      if (site !== 'hub') expect(plain).toContain('Moderation decisions are final.');
      const n = await names(site);
      for (const t of [TERMS_ACCOUNT_AGE, TERMS_HUB_MINORS, TERMS_MODERATION_SENTENCE, ...termsBlocks]) expect(plain.includes(fill(t, n))).toBe(false);
    });

    it(`${site}: flag on carries the community blocks and drops the clashing sentences`, async () => {
      const { html, plain } = await page(site, 'terms', true);
      const n = await names(site);
      expect(plain).toContain(fill(TERMS_ACCOUNT_AGE, n));
      for (const s of COMMUNITY_TERMS_SECTIONS) for (const p of s.paragraphs) expect(plain, p.slice(0, 50)).toContain(fill(p, n));
      for (const s of COMMUNITY_TERMS_SECTIONS) expect(plain).toContain(fill(s.heading, n));
      expect(html).toContain(`>${NEW_CONTACT[site]}</h2>`);
      // OtakuQuiz already said 13: its first clause is unchanged, the parent clause is what is new.
      if (site !== 'anime') expect(plain).not.toContain(OLD_AGE[site]);
      expect(plain).not.toContain('Moderation decisions are final.');
      if (site === 'hub') expect(plain).toContain(fill(TERMS_HUB_MINORS, n));
      else expect(plain).toContain(fill(TERMS_MODERATION_SENTENCE, n));
      expect(plain).toContain(n.rulesUrl);
    });
  }
});

describe('privacy pages', () => {
  it('kpop: flag off is today\'s page, with no community block', async () => {
    const { plain } = await page('kpop', 'privacy', false);
    expect(plain).toContain('not directed at children under 15');
    expect(plain).toContain('We do not ask your age.');
    const n = await names('kpop');
    for (const t of [PRIVACY_CHILDREN, PRIVACY_ADS_AGE, ...privacyBlocks]) expect(plain.includes(fill(t, n))).toBe(false);
  });

  it('kpop: flag on carries the community sections and drops the clashing sentences', async () => {
    const { plain } = await page('kpop', 'privacy', true);
    const n = await names('kpop');
    for (const t of [PRIVACY_CHILDREN, PRIVACY_ADS_AGE, ...privacyBlocks]) expect(plain, t.slice(0, 50)).toContain(fill(t, n));
    expect(plain).not.toContain('not directed at children under 15');
    expect(plain).not.toContain('We do not ask your age.');
  });

  for (const site of ['anime', 'hub'] as const) {
    it(`${site}: the network policy with the flag off has no community block`, async () => {
      const { plain } = await page(site, 'privacy', false);
      const n = await names(site);
      const network = { ...n, site: n.sites };
      for (const t of [PRIVACY_CHILDREN, PRIVACY_ADS_AGE, ...privacyBlocks]) expect(plain.includes(fill(t, network))).toBe(false);
      expect(plain).toContain('We do not ask your age.');
    });

    it(`${site}: the network policy with the flag on carries the community sections before the rights section`, async () => {
      const { plain } = await page(site, 'privacy', true);
      const n = await names(site);
      const network = { ...n, site: n.sites };
      for (const t of [PRIVACY_CHILDREN, PRIVACY_ADS_AGE, ...privacyBlocks]) expect(plain, t.slice(0, 50)).toContain(fill(t, network));
      expect(plain).not.toContain('We do not ask your age.');
      expect(plain.indexOf(fill(COMMUNITY_PRIVACY_SECTIONS[3]!.heading, network))).toBeLessThan(plain.indexOf('Your rights'));
    });
  }
});

describe('CM-1b CMB5: NET_COMMUNITY alone keeps today\'s texts, the drafts need NET_COMMUNITY_LEGAL too', () => {
  for (const site of SITES) {
    for (const kind of ['terms', 'privacy'] as const) {
      it(`${site} ${kind}: NET_COMMUNITY=1 without NET_COMMUNITY_LEGAL is byte for byte the page with both off`, async () => {
        const off = await page(site, kind, false);
        const communityOnly = await page(site, kind, true, false);
        expect(communityOnly.html).toBe(off.html);
      });

      it(`${site} ${kind}: NET_COMMUNITY_LEGAL alone (no NET_COMMUNITY) renders today's page`, async () => {
        const off = await page(site, kind, false);
        const legalOnly = await page(site, kind, false, true);
        expect(legalOnly.html).toBe(off.html);
      });

      it(`${site} ${kind}: both flags render the drafts`, async () => {
        const off = await page(site, kind, false);
        const both = await page(site, kind, true, true);
        expect(both.html).not.toBe(off.html);
        const n = await names(site);
        const network = site === 'kpop' ? n : { ...n, site: n.sites };
        const first = kind === 'terms' ? COMMUNITY_TERMS_SECTIONS[0]!.heading : COMMUNITY_PRIVACY_SECTIONS[0]!.heading;
        expect(both.plain).toContain(fill(first, network));
      });
    }
  }
});

describe('CM-1b CMB1: the kpop privacy page says one deletion delay, the one the code applies', () => {
  it('drafts off: today\'s sentence, 30 days by hand, and no draft sentence', async () => {
    const { plain } = await page('kpop', 'privacy', false);
    expect(plain).toContain('We delete accounts by hand.');
    expect(plain).toContain('we delete your account within 30 days. Your published quizzes are deleted with it.');
    expect(plain).not.toContain('7 days');
    expect(plain).not.toContain('leaving a site');
  });

  it('drafts on: 7 days (DELETION_GRACE_DAYS), no 30 days, no reference to a section the page lacks', async () => {
    const { plain } = await page('kpop', 'privacy', true);
    const { DELETION_GRACE_DAYS } = await import('@/lib/passport/deletion/policy');
    expect(DELETION_GRACE_DAYS).toBe(7);
    const n = await names('kpop');
    expect(plain).toContain(fill(PRIVACY_KPOP_RETENTION, n));
    expect(plain).not.toContain('within 30 days');
    expect(plain).not.toContain('We delete accounts by hand');
    expect(plain).not.toContain('leaving a site');
    // The one delay of account deletion is 7 days, in the retention paragraph and in the community one.
    expect(plain).toContain('you have 7 days to change your mind. After that,');
    expect(plain.match(/delete an account (\d+) days after you ask/)?.[1]).toBe(String(DELETION_GRACE_DAYS));
  });

  it('drafts on, hub and anime: the section the deletion sentence used to point at is not named either', async () => {
    for (const site of ['hub', 'anime'] as const) {
      const { plain } = await page(site, 'privacy', true);
      expect(plain).not.toContain('as the section on leaving a site explains');
    }
  });
});

describe('CM-8: the direct message, photo and live update sections', () => {
  const NEW_HEADINGS = ['The community: direct messages', 'The community: photos on posts', 'The community: live updates'];
  const newPrivacy = COMMUNITY_PRIVACY_SECTIONS.filter((s) => NEW_HEADINGS.includes(s.heading));
  const newTerms = COMMUNITY_TERMS_SECTIONS.flatMap((s) => s.paragraphs).filter((p) => /direct message|photo/i.test(p));

  it('the module holds the three sections, after the retention section, so the order test above still means "before Your rights"', () => {
    expect(newPrivacy.map((s) => s.heading)).toEqual(NEW_HEADINGS);
    expect(COMMUNITY_PRIVACY_SECTIONS[3]!.heading).toBe('The community: how long we keep it');
    expect(newTerms.length).toBeGreaterThanOrEqual(4);
  });

  for (const site of SITES) {
    it(`${site}: flags on show the three privacy sections and the terms paragraphs before Your rights, flags off show none`, async () => {
      const on = await page(site, 'privacy', true);
      const off = await page(site, 'privacy', false);
      const n = await names(site);
      const network = site === 'kpop' ? n : { ...n, site: n.sites };
      for (const s of newPrivacy) {
        expect(on.plain, s.heading).toContain(fill(s.heading, network));
        for (const p of s.paragraphs) expect(on.plain, p.slice(0, 50)).toContain(fill(p, network));
        expect(off.plain.includes(fill(s.heading, network))).toBe(false);
      }
      expect(on.plain.indexOf(fill(NEW_HEADINGS[2]!, network))).toBeLessThan(on.plain.indexOf('Your rights'));
      const tOn = await page(site, 'terms', true);
      const tOff = await page(site, 'terms', false);
      for (const p of newTerms) { expect(tOn.plain, p.slice(0, 50)).toContain(fill(p, n)); expect(tOff.plain.includes(fill(p, n))).toBe(false); }
    });
  }
});
