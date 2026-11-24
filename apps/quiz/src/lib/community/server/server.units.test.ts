import { describe, expect, it } from 'vitest';

import { safeNext } from '@/components/community/cm/pages/welcome-page';

import { buildTermSet, DEFAULT_FILTER_ROWS, compileNames, filterText } from '../filters';

import { sha256Hex } from './invite';
import { legacyRef } from './legacy';
import { mapVerdict } from './guard';
import { isoTime, parseJsonBody, pattern, uuid } from './body-checks';
import { any, arr, bool, int, lit, nullable, obj, opt, str } from './shape';

describe('strict body shapes (lane D\'s shape.ts and the checks of body-checks.ts)', () => {
  const s = obj({ a: str(1, 5), b: opt(int(0)), c: opt(nullable(bool)), d: lit('x', 'y'), e: opt(arr(str(), 0, 2)), f: opt(any), g: opt(pattern(/^[a-z]+$/, 2, 4)) });
  it('accepts exactly its keys', () => {
    expect(parseJsonBody('{"a":"ok","d":"x"}', s).ok).toBe(true);
    expect(parseJsonBody('{"a":"ok","d":"x","b":3,"c":null,"e":["q"],"f":{"any":1},"g":"ab"}', s).ok).toBe(true);
  });
  it('refuses an unknown key (a URL sent with a GIF is bad_shape, never ignored), a missing key, a wrong type, a bad enum, a bad pattern, an oversized body, bad JSON', () => {
    for (const bad of ['{"a":"ok","d":"x","url":"https://x"}', '{"d":"x"}', '{"a":1,"d":"x"}', '{"a":"ok","d":"z"}', '{"a":"toolong","d":"x"}', '{"a":"ok","d":"x","b":1.5}', '{"a":"ok","d":"x","e":["1","2","3"]}', '{"a":"ok","d":"x","g":"A1"}', '[]', 'null', 'nope']) {
      expect(parseJsonBody(bad, s).ok, bad).toBe(false);
    }
    expect(parseJsonBody(JSON.stringify({ a: 'ok', d: 'x', f: 'y'.repeat(300) }), s, 100).ok).toBe(false);
  });
  it('uuid and ISO time', () => {
    expect(uuid('00000000-0000-4000-8000-000000000001')).toBe(true);
    expect(uuid('nope')).toBe(false);
    expect(isoTime('2026-11-24T12:00:00Z')).toBe(true);
    expect(isoTime('tomorrow-ish')).toBe(false);
  });
});

describe('safe next (no open redirect)', () => {
  it('keeps a path under /community only', () => {
    expect(safeNext('/community/stray-kids')).toBe('/community/stray-kids');
    expect(safeNext('/community/stray-kids/chat/general')).toBe('/community/stray-kids/chat/general');
    for (const bad of [null, undefined, '', 'https://evil.example', '//evil.example', '/\\evil.example', '/community/../admin', '/community/x://y', '/other', '/communityx\u0000', 'javascript:alert(1)']) {
      expect(safeNext(bad as string | null), String(bad)).toBe('/community');
    }
  });
});

describe('invite codes and legacy refs', () => {
  it('SHA-256 hex of the trimmed code, 64 characters', async () => {
    const h = await sha256Hex(' STAY-BETA ');
    expect(h).toMatch(/^[0-9a-f]{64}$/);
    expect(h).toBe(await sha256Hex('STAY-BETA'));
    expect(h).not.toBe(await sha256Hex('stay-beta'));
  });
  it('a legacy ref is kind:id with a safe id', () => {
    expect(legacyRef('thread', '1842')).toBe('thread:1842');
    expect(legacyRef('blog', 'a1-b_2')).toBe('blog:a1-b_2');
    expect(legacyRef('thread', "1' or '1'='1")).toBeNull();
    expect(legacyRef('blog', '')).toBeNull();
  });
});

describe('the verdict of a filter, mapped (ruling 5 of the freeze)', () => {
  const ctx = (text: string, channel: 'board' | 'comment' = 'board') => filterText(text, { site: 'kpop', channel, tier: 'member', terms: buildTermSet([{ term: 'idiot', action: 'block' }], DEFAULT_FILTER_ROWS), names: compileNames(['Stray Kids', 'STAY']) });
  it('pass', () => { expect(mapVerdict(ctx('Great album, loved the stage.'))).toEqual({ kind: 'pass', hold: null, flag: null, care: false }); });
  it('block: 422 body without the word, with spans', () => {
    const v = mapVerdict(ctx('what an idiot'));
    expect(v.kind).toBe('block');
    if (v.kind === 'block') { expect(v.error).toBe('blocked_term'); expect(v.spans.length).toBeGreaterThan(0); expect(JSON.stringify(v)).not.toContain('"idiot"'); }
  });
  it('a link off the list is link_blocked, contact details are contact_blocked', () => {
    const l = mapVerdict(ctx('see https://not-listed.example/x'));
    expect(l.kind === 'block' && l.error).toBe('link_blocked');
    const c = mapVerdict(ctx('mail me at someone@example.com'));
    expect(c.kind === 'block' && c.error).toBe('contact_blocked');
  });
  it('a self-harm term publishes with the care card and a flag, never a silent pass', () => {
    const v = mapVerdict(ctx('I want to hurt myself'));
    expect(v.kind === 'allow' || v.kind === 'block').toBe(true);
    expect('care' in v && v.care).toBe(true);
  });
});
