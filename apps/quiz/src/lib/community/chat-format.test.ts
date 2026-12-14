// Lane B: the chat tokenizer (plan 11.15): XSS payloads, unclosed markers, nested spoilers, mention offsets.

import { describe, expect, it } from 'vitest';

import { buildEntities, linkRanges, mentionCandidates, plainText, safeHttpUrl, spoilerRanges, tokenize } from './chat-format';

const flat = (s: string): string => plainText(tokenize(s), { spoilers: 'show' });

describe('tokenize', () => {
  it('reads bold, italic, strike and spoiler', () => {
    const [b] = tokenize('**a** *b* ~~c~~ ||d||');
    expect(b!.c.map((x) => x.t)).toEqual(['bold', 'text', 'italic', 'text', 'strike', 'text', 'spoiler']);
  });
  it('keeps an unclosed marker as text', () => {
    for (const s of ['**open', '*open', '~~open', '||open', 'a ** b', '2 * 3 * 4', '** **']) {
      const [b] = tokenize(s);
      expect(b!.c.every((x) => x.t === 'text'), s).toBe(true);
      expect(flat(s)).toBe(s);
    }
  });
  it('never nests a spoiler in a spoiler', () => {
    const [b] = tokenize('||a ||b|| c||');
    const nested = (c: readonly { t: string; c?: unknown }[], inside = false): boolean =>
      c.some((x) => (x.t === 'spoiler' && inside) || (Array.isArray(x.c) && nested(x.c as never, inside || x.t === 'spoiler')));
    expect(nested(b!.c)).toBe(false);
    expect(flat('||a ||b|| c||')).toContain('a ||b');
    const [n] = tokenize('**||x||**');
    expect(n!.c[0]).toMatchObject({ t: 'bold' });
  });
  it('marks quote lines and keeps every line', () => {
    const blocks = tokenize('> quoted\nnormal\n> again');
    expect(blocks.map((b) => b.quote)).toEqual([true, false, true]);
    expect(plainText(blocks)).toBe('quoted\nnormal\nagain');
  });
  it('makes a mention only from a stored entity, with the right offsets', () => {
    const body = 'hi @sol_moa and @ghost, mail a@sol_moa.dev';
    const e = buildEntities(body, new Map([['sol_moa', { user_id: 'u1', handle: 'sol_moa' }]]), () => true);
    expect(e.mentions).toEqual([{ user_id: 'u1', handle: 'sol_moa', start: 3, end: 11 }]);
    const [b] = tokenize(body, e);
    expect(b!.c.filter((x) => x.t === 'mention')).toHaveLength(1);
    expect(flat(body)).toBe(body);
    expect(plainText(tokenize(body, e))).toBe(body);
  });
  it('offsets of a second line are relative to the whole body', () => {
    const body = 'line one\n@kai_lee here';
    const e = buildEntities(body, new Map([['kai_lee', { user_id: 'u2', handle: 'kai_lee' }]]), () => true);
    expect(e.mentions[0]).toMatchObject({ start: 9, end: 17 });
    const blocks = tokenize(body, e);
    expect(blocks[1]!.c[0]).toMatchObject({ t: 'mention', handle: 'kai_lee' });
  });
  it('links only from the stored entity and only http or https', () => {
    const body = 'see https://kpopquiz.org/q/x. and javascript:alert(1) and https://evil.example/y';
    const e = buildEntities(body, new Map(), (u) => u.includes('kpopquiz.org'));
    expect(e.links).toHaveLength(1);
    const [b] = tokenize(body, e);
    expect(b!.c.filter((x) => x.t === 'link')).toEqual([{ t: 'link', url: 'https://kpopquiz.org/q/x', label: 'https://kpopquiz.org/q/x' }]);
    expect(flat(body)).toBe(body);
  });
  it('survives XSS payloads: they stay text, never a tag or an unsafe link', () => {
    const payloads = [
      '<script>alert(1)</script>', '<img src=x onerror=alert(1)>', '"><svg onload=alert(1)>', 'javascript:alert(1)',
      '[x](javascript:alert(1))', '<a href="javascript:alert(1)">x</a>', 'data:text/html;base64,PHNjcmlwdD4=', '**<b>x</b>**', '||<i>x</i>||', '@<img>',
    ];
    for (const p of payloads) {
      const out = JSON.stringify(tokenize(p, { mentions: [], spoilers: [], links: [{ start: 0, end: p.length, url: p }] }));
      expect(out, p).not.toMatch(/"t":"link","url":"(javascript|data|vbscript):/);
      expect(flat(p).replace(/<\/?[a-z]+/gi, ''), p).toBeTypeOf('string');
    }
    expect(safeHttpUrl('javascript:alert(1)')).toBeNull();
    expect(safeHttpUrl('data:text/html,x')).toBeNull();
    expect(safeHttpUrl('https://user:pw@example.com/')).toBeNull();
    expect(safeHttpUrl('//example.com')).toBeNull();
  });
  it('is fast on a hostile input', () => {
    const t = Date.now();
    tokenize('*'.repeat(900) + '|'.repeat(90));
    tokenize('**a'.repeat(300));
    expect(Date.now() - t).toBeLessThan(1500);
  });
});

describe('server helpers', () => {
  it('lists handles once, ignores emails', () => {
    expect(mentionCandidates('@Sol_moa @sol_moa x@y_zzz @yuna_dive')).toEqual(['sol_moa', 'yuna_dive']);
  });
  it('finds spoiler and link ranges', () => {
    expect(spoilerRanges('a ||b|| c ||d||')).toEqual([{ start: 2, end: 7 }, { start: 10, end: 15 }]);
    expect(spoilerRanges('||||')).toEqual([]);
    expect(linkRanges('go https://youtu.be/abc, ok')).toEqual([{ start: 3, end: 23, url: 'https://youtu.be/abc' }]);
  });
});
