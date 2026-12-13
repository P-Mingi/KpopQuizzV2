// O1 audit 03 P1-6: the rule 1.3 gate is fed by the triage of the 2026-11-09 Performance export (zero-click pages only).
import { describe, expect, it } from 'vitest';

import { DEMAND_DEMOTED, demandRobots, isDemoted, isDemotedPath, variantOfPath } from './demand-gate';
import { prettyPath } from '@/lib/name-all/round';
import { whichMemberPath } from '@/lib/personality/view';

describe('demand gate', () => {
  it('demotes exactly the variant pages of the 2026-11-09 export, of SEO-2A, of the owner decision of SEO-3 and the new pages of KQ-FIX-1 P10', () => {
    expect(Object.fromEntries(Object.entries(DEMAND_DEMOTED).map(([k, v]) => [k, v.length]))).toEqual({ 'bt-group': 80, 'name-all': 15 + 5, 'which-member': 11 });
    for (const [template, slugs] of Object.entries(DEMAND_DEMOTED)) {
      expect(new Set(slugs).size, template).toBe(slugs.length);
      for (const s of slugs) expect(isDemoted(template as 'bt-group', s), `${template} ${s}`).toBe(true);
    }
    expect(demandRobots('bt-group', 'twice')).toEqual({ robots: { index: false, follow: true } });
    expect(isDemotedPath('/blindtest/group-twice')).toBe(true);
    // A group not listed keeps today's head and its sitemap entry.
    expect(isDemoted('bt-group', 'babymonster')).toBe(false);
    expect(demandRobots('name-all', 'twice')).toEqual({});
    expect(isDemotedPath('/blindtest/group-babymonster')).toBe(false);
  });

  // KQ-FIX-1 P10 (2026-12-13): a new Name them all page has no impression yet (rulebook 1.2 and 1.3): it starts demoted.
  it('KQ-FIX-1 P10: the five new Name them all pages start noindex,follow and out of the sitemap', () => {
    for (const s of ['illit', 'cortis', 'katseye', 'babymonster', 'hearts2hearts']) {
      expect(isDemoted('name-all', s), s).toBe(true);
      expect(demandRobots('name-all', s)).toEqual({ robots: { index: false, follow: true } });
      expect(isDemotedPath(prettyPath(s)), s).toBe(true);
    }
    // the two pages the owner kept stay indexable
    expect(isDemoted('name-all', 'twice')).toBe(false);
    expect(isDemoted('name-all', 'ive')).toBe(false);
  });

  // SEO-3 (owner, 2026-12-09, A7-05): of the 37 variant pages with 1 or more clicks and under 300 impressions in 3 months
  // (docs/o1/reports/SEO2/low-demand-lists.md section 1), 31 go noindex,follow and out of the sitemap; the owner keeps 6.
  it('SEO-3: the 31 demoted pages leave, the 6 kept pages stay indexable', () => {
    const demoted: Record<'bt-group' | 'name-all' | 'which-member', string[]> = {
      'bt-group': ['aespa', 'astro', 'ateez', 'cortis', 'hearts2hearts', 'illit', 'itzy', 'iu', 'jay-park', 'katseye', 'kickflip', 'le-sserafim', 'nmixx', 'rescene', 'riize', 'stray-kids', 'triples', 'zerobaseone'],
      'name-all': ['bts', 'blackpink', 'stray-kids', 'aespa', 'seventeen', 'le-sserafim', 'ateez', 'enhypen', 'itzy'],
      'which-member': ['g-i-dle', 'ive', 'le-sserafim', 'nmixx'],
    };
    const kept: Record<'bt-group' | 'name-all' | 'which-member', string[]> = { 'bt-group': ['babymonster', 'nct-wish', 'newjeans'], 'name-all': ['twice', 'ive'], 'which-member': ['ateez'] };
    const pathOf = (t: 'bt-group' | 'name-all' | 'which-member', s: string): string => (t === 'bt-group' ? `/blindtest/group-${s}` : t === 'name-all' ? prettyPath(s) : whichMemberPath(s));
    expect(Object.values(demoted).flat()).toHaveLength(31);
    expect(Object.values(kept).flat()).toHaveLength(6);
    for (const [t, slugs] of Object.entries(demoted) as ['bt-group' | 'name-all' | 'which-member', string[]][]) {
      for (const s of slugs) {
        expect(demandRobots(t, s), `${t} ${s}`).toEqual({ robots: { index: false, follow: true } });
        expect(isDemotedPath(pathOf(t, s)), pathOf(t, s)).toBe(true);
      }
    }
    for (const [t, slugs] of Object.entries(kept) as ['bt-group' | 'name-all' | 'which-member', string[]][]) {
      for (const s of slugs) {
        expect(demandRobots(t, s), `${t} ${s}`).toEqual({});
        expect(isDemotedPath(pathOf(t, s)), pathOf(t, s)).toBe(false);
      }
    }
  });

  it('reads a variant page from its public path, with the helpers the sitemap uses', () => {
    expect(variantOfPath('/blindtest/group-stray-kids')).toEqual({ template: 'bt-group', slug: 'stray-kids' });
    expect(variantOfPath(prettyPath('bts'))).toEqual({ template: 'name-all', slug: 'bts' });
    expect(variantOfPath(whichMemberPath('twice'))).toEqual({ template: 'which-member', slug: 'twice' });
    expect(variantOfPath('/q/some-quiz')).toBeNull();
    expect(variantOfPath('/blindtest/classic')).toBeNull();
    expect(variantOfPath('/bts-quiz')).toBeNull();
  });
});
