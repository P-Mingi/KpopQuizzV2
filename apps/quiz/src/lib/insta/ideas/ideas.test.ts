import { describe, expect, it } from 'vitest';

import { fakeDb } from '../fake-db';
import { FEEDS, isExcludedHost, normalizeLink, parseAtom, parseFeed, parseGdelt, parseRss, pickItems } from './feeds';
import { refreshIdeas } from './ideas';

import type { FetchText, IdeaItem } from './feeds';

const RSS = `<?xml version="1.0"?><rss><channel>
<item><title><![CDATA[Sample Group &amp; friends announce a pop-up]]></title><link>https://example.org/news/one/?utm_source=x&amp;id=2#top</link><pubDate>Tue, 08 Dec 2026 09:00:00 GMT</pubDate><description>Never stored text</description></item>
<item><title>Old one</title><link>https://example.org/news/old</link><pubDate>Mon, 01 Jan 2024 09:00:00 GMT</pubDate></item>
<item><title>Plain http</title><link>http://example.org/insecure</link></item>
<item><title></title><link>https://example.org/empty-title</link></item>
</channel></rss>`;
const ATOM = `<feed xmlns="http://www.w3.org/2005/Atom"><entry><title>Album release event locations</title><link rel="alternate" type="text/html" href="https://example.net/blogs/announcements/event"/><published>2026-12-07T10:00:00-08:00</published></entry>
<entry><title>No link</title></entry></feed>`;
const GDELT = JSON.stringify({ articles: [
  { url: 'https://news.example.com/a', title: 'A sample award show', seendate: '20261208T123000Z', language: 'English', domain: 'news.example.com' },
  { url: 'https://www.soompi.com/article/1', title: 'Excluded outlet', seendate: '20261208T123000Z', language: 'English' },
  { url: 'https://de.example.com/b', title: 'Anderes', seendate: '20261208T123000Z', language: 'German' },
] });

const NOW = new Date('2026-12-09T00:00:00Z');

describe('feed parsing', () => {
  it('rss: title, normalized link, date; text never kept', () => {
    const items = parseRss(RSS);
    expect(items.map((i) => i.source_title)).toEqual(['Sample Group & friends announce a pop-up', 'Old one']);
    expect(items[0]).toEqual({ source: 'yg_life_rss', source_title: 'Sample Group & friends announce a pop-up', source_url: 'https://example.org/news/one/?id=2', source_date: '2026-12-08T09:00:00.000Z' });
    expect(JSON.stringify(items)).not.toContain('Never stored');
  });
  it('atom: the alternate link and the published date', () => {
    expect(parseAtom(ATOM)).toEqual([{ source: 'hello82_atom', source_title: 'Album release event locations', source_url: 'https://example.net/blogs/announcements/event', source_date: '2026-12-07T18:00:00.000Z' }]);
  });
  it('gdelt: english only, Soompi dropped even if returned, date parsed', () => {
    const items = parseGdelt(GDELT);
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ source: 'gdelt', source_url: 'https://news.example.com/a', source_date: '2026-12-08T12:30:00.000Z' });
    expect(parseGdelt('not json')).toEqual([]);
    expect(parseFeed('atom', 'garbage')).toEqual([]);
  });
  it('links: https only, tracking removed, hosts excluded with subdomains', () => {
    expect(normalizeLink('http://a.org/x')).toBeNull();
    expect(normalizeLink('https://u:p@a.org/x')).toBeNull();
    expect(normalizeLink('https://a.org/x?utm_medium=a&b=1#f')).toBe('https://a.org/x?b=1');
    expect(isExcludedHost('https://www.soompi.com/a')).toBe(true);
    expect(isExcludedHost('https://m.soompi.com/a')).toBe(true);
    expect(isExcludedHost('https://notsoompi.com/a')).toBe(false);
  });
  it('pickItems: drops the old, dedupes by link across feeds, newest first', () => {
    const mk = (u: string, d: string | null): IdeaItem => ({ source: 'gdelt', source_title: 't', source_url: u, source_date: d });
    const seen = new Set<string>();
    const a = pickItems([mk('https://a.org/1', '2026-12-01T00:00:00Z'), mk('https://a.org/2', '2026-12-08T00:00:00Z'), mk('https://a.org/old', '2026-01-01T00:00:00Z'), mk('https://a.org/1', '2026-12-01T00:00:00Z')], NOW, seen);
    expect(a.map((i) => i.source_url)).toEqual(['https://a.org/2', 'https://a.org/1']);
    expect(pickItems([mk('https://a.org/1', '2026-12-01T00:00:00Z')], NOW, seen)).toEqual([]);
  });
  it('only the three allowed feeds are configured', () => {
    expect(FEEDS.map((f) => f.source)).toEqual(['yg_life_rss', 'hello82_atom', 'gdelt']);
    expect(FEEDS.every((f) => f.url.startsWith('https://'))).toBe(true);
    expect(FEEDS.some((f) => /soompi/i.test(f.url))).toBe(false);
  });
});

function fetcher(map: Record<string, { ok?: boolean; status?: number; body?: string } | 'throw'>): { fn: FetchText; calls: string[] } {
  const calls: string[] = [];
  const fn: FetchText = async (url) => {
    calls.push(url);
    const hit = Object.entries(map).find(([k]) => url.includes(k))?.[1];
    if (!hit || hit === 'throw') throw new Error('network down');
    return { ok: hit.ok ?? true, status: hit.status ?? 200, text: async () => hit.body ?? '' };
  };
  return { fn, calls };
}

describe('refreshIdeas (fetch mocked, store in memory)', () => {
  const ok = { 'yg-life': { body: RSS }, hello82: { body: ATOM }, gdeltproject: { body: GDELT } };
  it('stores new ideas once; a second run adds nothing (dedupe by link)', async () => {
    const db = fakeDb({ insta_ideas: [], insta_log: [] });
    const f = fetcher(ok);
    const r1 = await refreshIdeas(db.client, f.fn, NOW);
    expect(r1.errors).toEqual([]);
    expect(r1.added).toBe(3);
    expect(f.calls).toHaveLength(3);
    expect(db.tables.insta_ideas).toHaveLength(3);
    const r2 = await refreshIdeas(db.client, f.fn, NOW);
    expect(r2.added).toBe(0);
    expect(db.tables.insta_ideas).toHaveLength(3);
  });
  it('one feed down does not stop the others, and nothing but counts is logged', async () => {
    const db = fakeDb({ insta_ideas: [], insta_log: [] });
    const r = await refreshIdeas(db.client, fetcher({ 'yg-life': 'throw', hello82: { body: ATOM }, gdeltproject: { ok: false, status: 429 } }).fn, NOW);
    expect(r.errors).toEqual(['yg_life_rss:fetch_failed', 'gdelt:http_429']);
    expect(r.added).toBe(1);
    const log = JSON.stringify(db.tables.insta_log);
    expect(log).toContain('"added":1');
    expect(log).not.toContain('Album release');
  });
  it('writes only to insta_ideas and insta_log', async () => {
    const db = fakeDb({ insta_ideas: [], insta_log: [] });
    await refreshIdeas(db.client, fetcher(ok).fn, NOW);
    expect([...new Set(db.writes.map((w) => w.table))].sort()).toEqual(['insta_ideas', 'insta_log']);
  });
});
