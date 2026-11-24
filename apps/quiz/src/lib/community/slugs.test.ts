import { describe, expect, it } from 'vitest';

import { RELATED_GROUPS } from '../related-groups';
import { RESERVED_SLUGS, fandomSlugOk, isLegacyKind, isReservedSlug, parsePostParam, postPath, postSlug, reservedConflicts } from './slugs';

const RELATED_GROUP_SLUGS = [...new Set(Object.entries(RELATED_GROUPS).flatMap(([k, v]) => [k, ...v]))];

describe('reserved slugs', () => {
  it('lists the 22 words of plan 3.2', () => {
    expect(RESERVED_SLUGS).toHaveLength(22);
    for (const s of ['lounge', 'requests', 'rules', 'welcome', 'notices', 'apply', 'report', 'thread', 'blog', 'debate', 'challenge', 'write', 'mod', 'settings', 'search', 'new', 'p', 'chat', 'posts', 'about', 'admin', 'api']) {
      expect(isReservedSlug(s)).toBe(true);
    }
  });
  it('refuses a reserved word as a fandom slug and accepts a group slug', () => {
    expect(fandomSlugOk('lounge')).toBe(false);
    expect(fandomSlugOk('stray-kids')).toBe(true);
    expect(fandomSlugOk('a')).toBe(false);
    expect(fandomSlugOk('Bts')).toBe(false);
  });
  it('no known group slug is reserved (the 204 group slugs are checked again against the table on o1-dev in S3)', () => {
    expect(RELATED_GROUP_SLUGS.length).toBeGreaterThan(20);
    expect(reservedConflicts(RELATED_GROUP_SLUGS)).toEqual([]);
  });
  it('knows the four legacy kinds', () => {
    for (const k of ['thread', 'blog', 'debate', 'challenge']) expect(isLegacyKind(k)).toBe(true);
    expect(isLegacyKind('stray-kids')).toBe(false);
  });
});

describe('post slugs', () => {
  it('builds a slug of 1 to 80 characters of a to z, 0 to 9 and hyphens', () => {
    expect(postSlug("Why ODDINARY is the turning point of Stray Kids' discography")).toBe('why-oddinary-is-the-turning-point-of-stray-kids-discography');
    expect(postSlug(`Caf${String.fromCharCode(0xe9)} ${String.fromCharCode(0x2014)} night!!`)).toBe('cafe-night');
    expect(postSlug('!!!')).toBe('post');
    expect(postSlug('x'.repeat(200)).length).toBeLessThanOrEqual(80);
    expect(postSlug('word '.repeat(40))).toMatch(/^[a-z0-9-]{1,80}$/);
  });
  it('round-trips the path param', () => {
    expect(postPath('stray-kids', 1842, 'why')).toBe('/community/stray-kids/p/1842-why');
    expect(parsePostParam('1842-why-oddinary')).toEqual({ id: 1842, slug: 'why-oddinary' });
    expect(parsePostParam('1842')).toEqual({ id: 1842, slug: '' });
    expect(parsePostParam('abc')).toBeNull();
    expect(parsePostParam('0-x')).toBeNull();
  });
});
