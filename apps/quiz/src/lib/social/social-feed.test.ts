// SOCIAL-1 S1d: the Pinterest feed (items, XML) and the panel's computed "Dans le flux Pinterest". Every text and id is INVENTED.
import { describe, expect, it } from 'vitest';

import { isBoard, PINTEREST_BOARDS } from './boards';
import { feedItems, inFeed, quizSlugOf, rssXml } from './feed';

import type { FeedRow } from './feed';

const img = { path: 'k/1.jpg', url: 'https://storage.invented/social-media/k/1.jpg', alt: 'x', mime: 'image/jpeg' as const, width: 1000, height: 1500, bytes: 123456, sha256: 'a'.repeat(64) };
const row = (id: string, over: Partial<FeedRow> = {}): FeedRow => ({
  id, title: 'Invented <quiz> & "fun"', caption: "Invented description, it's 10 questions", scheduled_at: '2026-12-20T10:00:00.000Z', media: [img],
  link_url: 'https://kpopquiz.org/q/invented-quiz?utm_source=pinterest&utm_medium=social&utm_campaign=bts-quiz', ...over,
});

describe('boards', () => {
  it('holds the five boards of the owner, all valid slugs, and nothing else', () => {
    expect(Object.keys(PINTEREST_BOARDS)).toEqual(['kpop-quizzes', 'kpop-games', 'stray-kids-quiz', 'bts-quiz', 'cortis-quiz']);
    for (const b of Object.keys(PINTEREST_BOARDS)) expect(isBoard(b)).toBe(true);
    for (const b of ['BTS-quiz', 'bts--quiz', 'toString', '__proto__', 'twice-quiz', '']) expect(isBoard(b)).toBe(false);
  });
});

describe('feed items', () => {
  it('keeps a due Pin whose quiz is indexable, drops one whose quiz is gone or floored, or whose link is not a quiz page', () => {
    const items = feedItems([
      row('00000000-0000-4000-8000-000000000001'),
      row('00000000-0000-4000-8000-000000000002', { link_url: 'https://kpopquiz.org/q/removed-quiz?utm_source=pinterest&utm_medium=social&utm_campaign=bts-quiz' }),
      row('00000000-0000-4000-8000-000000000003', { link_url: 'https://www.kpopquiz.org/q/invented-quiz' }),
      row('00000000-0000-4000-8000-000000000004', { link_url: 'https://kpopquiz.org/bts-quiz?utm_source=pinterest&utm_medium=social&utm_campaign=bts-quiz' }),
      row('00000000-0000-4000-8000-000000000005', { link_url: 'https://kpopquiz.org/no-such-page-at-all-x?utm_source=pinterest&utm_medium=social&utm_campaign=bts-quiz' }),
      row('00000000-0000-4000-8000-000000000006', { media: [] }),
      row('00000000-0000-4000-8000-000000000007', { link_url: 'https://kpopquiz.org/admin?utm_source=pinterest&utm_medium=social&utm_campaign=bts-quiz' }),
      row('00000000-0000-4000-8000-000000000008', { link_url: 'https://kpopquiz.org/settings/profile?utm_source=pinterest&utm_medium=social&utm_campaign=bts-quiz' }),
    ], new Set(['invented-quiz']));
    expect(items.map((i) => i.guid)).toEqual(['00000000-0000-4000-8000-000000000001']);
    expect(items[0]!.pubDate).toBe('Sun, 20 Dec 2026 10:00:00 GMT');
    expect(quizSlugOf('https://kpopquiz.org/q/abc-1?x=1')).toBe('abc-1');
    expect(quizSlugOf('https://kpopquiz.org/bts-quiz')).toBeNull();
    expect(quizSlugOf('https://www.kpopquiz.org/q/abc-1')).toBeNull();
    expect(quizSlugOf('http://kpopquiz.org/q/abc-1')).toBeNull();
    expect(quizSlugOf('https://kpopquiz.org/q/abc/x')).toBeNull();
  });
  it('writes escaped RSS 2.0 with enclosure, media:content, a stable guid and the UTM link', () => {
    const xml = rssXml('bts-quiz', feedItems([row('00000000-0000-4000-8000-000000000001')], new Set(['invented-quiz'])));
    expect(xml).toMatch(/^<\?xml version="1.0" encoding="UTF-8"\?>\n<rss version="2.0" xmlns:media="http:\/\/search.yahoo.com\/mrss\/">/);
    expect(xml).toContain('<title>BTS quiz | kpopquiz.org</title>');
    expect(xml).toContain('<title>Invented &lt;quiz&gt; &amp; &quot;fun&quot;</title>');
    expect(xml).toContain('<description>Invented description, it&apos;s 10 questions</description>');
    expect(xml).toContain('<link>https://kpopquiz.org/q/invented-quiz?utm_source=pinterest&amp;utm_medium=social&amp;utm_campaign=bts-quiz</link>');
    expect(xml).toContain('<guid isPermaLink="false">00000000-0000-4000-8000-000000000001</guid>');
    expect(xml).toContain('<enclosure url="https://storage.invented/social-media/k/1.jpg" length="123456" type="image/jpeg"/>');
    expect(xml).toContain('<media:content url="https://storage.invented/social-media/k/1.jpg" medium="image" type="image/jpeg" fileSize="123456"/>');
    expect(xml).not.toMatch(/[\u2013\u2014]/);
  });
  it('an empty board is a valid channel with no item', () => {
    const xml = rssXml('kpop-games', []);
    expect(xml).toContain('<channel>');
    expect(xml).not.toContain('<item>');
  });
});

describe('in the feed (computed, nothing written)', () => {
  const now = new Date('2026-12-22T12:00:00Z');
  it('only an approved Pin whose time has passed', () => {
    expect(inFeed({ platform: 'pinterest', status: 'approved', scheduled_at: '2026-12-22T11:59:00Z' }, now)).toBe(true);
    expect(inFeed({ platform: 'pinterest', status: 'approved', scheduled_at: '2026-12-22T12:01:00Z' }, now)).toBe(false);
    expect(inFeed({ platform: 'pinterest', status: 'guarded', scheduled_at: '2026-12-22T11:00:00Z' }, now)).toBe(false);
    expect(inFeed({ platform: 'instagram', status: 'approved', scheduled_at: '2026-12-22T11:00:00Z' }, now)).toBe(false);
  });
});

describe('link targets (kq-guardian S1d)', () => {
  it('a Pin links only to a quiz page; no post links to an admin, account, API or noindex page', async () => {
    const { checkLink } = await import('./draft');
    const pin = (path: string) => checkLink('pinterest', 'bts-quiz', `https://kpopquiz.org${path}?utm_source=pinterest&utm_medium=social&utm_campaign=bts-quiz`);
    expect(pin('/q/invented-quiz').reason).toBeNull();
    for (const p of ['/bts-quiz', '/admin', '/settings', '/', '/q/a/b']) expect(pin(p).reason, p).not.toBeNull();
    const ig = (path: string) => checkLink('instagram', 'kpopquiz', `https://kpopquiz.org${path}?utm_source=instagram&utm_medium=social&utm_campaign=week_52`);
    expect(ig('/bts-quiz').reason).toBeNull();
    expect(ig('/q/invented-quiz').reason).toBeNull();
    for (const p of ['/admin', '/admin/social', '/api/x', '/auth/callback', '/settings', '/onboarding', '/login', '/me', '/notifications', '/profile/x', '/feeds/pinterest/bts-quiz.xml']) {
      expect(ig(p).reason, p).not.toBeNull();
    }
  });
});
