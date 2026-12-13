import { describe, expect, it } from 'vitest';

import { BASE_LINK_ALLOW, disallowedLinks, extractLinks, hostAllowed } from './links';

const hosts = (t: string): string[] => extractLinks(t).map((l) => l.host);

describe('links: disguised links are read before the scan', () => {
  it('"dot", brackets and hxxp', () => {
    expect(hosts('see example dot com/page')).toEqual(['example.com']);
    expect(hosts('see example[.]com')).toEqual(['example.com']);
    expect(hosts('see example(dot)org')).toEqual(['example.org']);
    expect(hosts('hxxps://evil[.]example/x')).toEqual(['evil.example']);
    expect(hosts('hxxp://evil.example/x')).toEqual(['evil.example']);
    expect(hosts('go to t dot me/jae')).toEqual(['t.me']);
  });

  it('a disguised link is refused like the plain one', () => {
    expect(disallowedLinks('stagez dot xyz/maniac', BASE_LINK_ALLOW)).toHaveLength(1);
    expect(disallowedLinks('https://kpopquiz.org/quiz/1', BASE_LINK_ALLOW)).toHaveLength(0);
  });

  it('homoglyphs and invisible characters in a host are read', () => {
    expect(hosts('https://examрle.com/x')).toEqual(['example.com']);
    expect(hosts('https://exa​mple.com/x')).toEqual(['example.com']);
  });

  it('ordinary sentences are not links', () => {
    expect(hosts('connect the dot to the line, it is great')).toEqual([]);
    expect(hosts('polka dot dress')).toEqual([]);
  });

  it('the span covers the disguised text in the original', () => {
    const t = 'try example[.]com now';
    const l = extractLinks(t)[0]!;
    expect(t.slice(l.span.start, l.span.end)).toBe('example[.]com');
  });

  it('a listed host still passes', () => {
    expect(hostAllowed('www.youtube.com', BASE_LINK_ALLOW)).toBe(true);
    expect(hostAllowed('evil-kpopquiz.org', BASE_LINK_ALLOW)).toBe(false);
  });
});
