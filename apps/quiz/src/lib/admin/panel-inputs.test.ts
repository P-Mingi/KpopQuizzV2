// AD-1: what the panel takes from the address: the site is checked against the site list, the search text is cut before any filter.
import { describe, expect, it } from 'vitest';

import { adminHref } from './menu';
import { searchText } from './search';
import { parseSite } from './site';

describe('parseSite', () => {
  it('keeps a site of the panel and ignores anything else', () => {
    expect(parseSite('kpop')).toBe('kpop');
    expect(parseSite(['anime', 'kpop'])).toBe('anime');
    for (const v of ['hub', 'KPOP', 'kpopquiz.org', '', undefined, "kpop' or 1=1"]) expect(parseSite(v), String(v)).toBeNull();
  });
});

describe('searchText', () => {
  it('leaves letters, digits, spaces, _ and -, at most 50 of them', () => {
    expect(searchText('  Mina_94  ')).toBe('Mina_94');
    expect(searchText('a,b).or(banned_at.is.null%*"')).toBe('a b or banned_at is null');
    expect(searchText('x'.repeat(80))).toHaveLength(50);
    expect(searchText(undefined)).toBe('');
  });
});

describe('adminHref', () => {
  it('carries the site choice', () => {
    expect(adminHref('/p', '/journal', 'kpop')).toBe('/p/journal?site=kpop');
    expect(adminHref('/p', '', null)).toBe('/p');
  });
});
