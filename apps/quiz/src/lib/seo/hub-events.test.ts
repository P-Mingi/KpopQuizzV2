import { describe, expect, it } from 'vitest';

import { HUB_EVENTS, activeHubEvents } from './hub-events';

// SEO-2B, A6-06: the dated event lines of the hubs show until the show's day and then leave the page; each one names its sources, with no
// lead site (Soompi, allkpop, TopStarNews: rulebook 5.2) among them; no dash; nothing but the show, its date and its place.

const LEADS = /soompi|allkpop|topstarnews|koreaboo|kprofiles|fandom\.com/i;
const DASHES = /[\u2013\u2014\u2026]/;

describe('hub event lines', () => {
  it('each line is dated, sourced and plain', () => {
    for (const [slug, events] of Object.entries(HUB_EVENTS)) {
      for (const e of events) {
        expect(e.until, slug).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        expect(e.sources.length, slug).toBeGreaterThan(0);
        for (const s of e.sources) {
          expect(s.url, slug).toMatch(/^https:\/\//);
          expect(s.url, slug).not.toMatch(LEADS);
        }
        const line = e.line('NAME');
        expect(line, slug).toMatch(/^NAME is in the (announced )?lineup of /);
        expect(line, slug).toMatch(/(December|January) \d{1,2}( and \d{1,2})?, 20(26|27)/);
        // The day in the line is the day the line stops showing (the last day of the show).
        expect(line, slug).toContain(`${new Date(`${e.until}T00:00:00Z`).toLocaleDateString('en-US', { month: 'long', timeZone: 'UTC' })} `);
        expect(line, slug).not.toMatch(DASHES);
      }
    }
  });

  it('a line shows up to and including the show day (UTC), and is gone the day after', () => {
    expect(activeHubEvents('illit', new Date('2026-12-03T10:00:00Z'))).toHaveLength(1);
    expect(activeHubEvents('illit', new Date('2026-12-31T23:59:00Z'))).toHaveLength(1);
    expect(activeHubEvents('illit', new Date('2027-01-01T00:00:00Z'))).toHaveLength(0);
    expect(activeHubEvents('cortis', new Date('2026-12-26T00:00:00Z')).map((e) => e.until)).toEqual(['2027-01-10']);
    expect(activeHubEvents('cortis', new Date('2027-01-11T00:00:00Z'))).toEqual([]);
    expect(activeHubEvents('bts', new Date('2026-12-03T10:00:00Z'))).toEqual([]);
  });

  it('the lines the audit asked for: ILLIT at Kohaku, CORTIS at the Golden Disc Awards, Stray Kids and BABYMONSTER at the SBS Gayo Daejeon', () => {
    const at = new Date('2026-12-03T10:00:00Z');
    expect(activeHubEvents('illit', at)[0]!.line('ILLIT')).toBe('ILLIT is in the lineup of the 77th NHK Kohaku Uta Gassen on December 31, 2026, its third Kohaku in a row.');
    expect(activeHubEvents('cortis', at).map((e) => e.line('CORTIS'))).toEqual([
      'CORTIS is in the announced lineup of the 2026 SBS Gayo Daejeon at KINTEX in Goyang, on December 25, 2026.',
      'CORTIS is in the lineup of the 41st Golden Disc Awards, held in Hanoi, Vietnam, on January 9 and 10, 2027.',
    ]);
    expect(activeHubEvents('stray-kids', at)).toHaveLength(1);
    expect(activeHubEvents('babymonster', at)).toHaveLength(1);
  });
});
