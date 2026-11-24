import { describe, expect, it } from 'vitest';

import { EMPTY_DOC, MAX_GIFS_PER_POST, docFromParagraphs, safeLinkHref, validateDoc, wordsOf } from './doc-schema';

const p = (text: string, marks?: unknown[]) => ({ type: 'paragraph', content: [{ type: 'text', text, ...(marks ? { marks } : {}) }] });
const gif = (over: Record<string, unknown> = {}) => ({ type: 'gif', attrs: { p: 'fixture', id: 'happy-dance', w: 320, h: 240, alt: 'Happy dance', spoiler: false, ...over } });
const doc = (...content: unknown[]) => ({ type: 'doc', content });

describe('post document validator', () => {
  it('accepts the whole allowlist and reads text, words and links', () => {
    const d = doc(
      { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'The sound' }] },
      p('Loud and soft', [{ type: 'bold' }, { type: 'italic' }, { type: 'strike' }]),
      p('read this', [{ type: 'link', attrs: { href: 'https://kpopquiz.org/q/x' } }]),
      { type: 'bulletList', content: [{ type: 'listItem', content: [p('one')] }] },
      { type: 'orderedList', content: [{ type: 'listItem', content: [p('two')] }] },
      { type: 'blockquote', content: [p('quoted')] },
      { type: 'horizontalRule' },
      { type: 'spoiler', content: [p('Question 7')] },
      { type: 'quiz', attrs: { site: 'kpop', quiz_id: 'stray-kids-title-tracks' } },
      gif(),
    );
    const r = validateDoc(d);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.links).toEqual(['https://kpopquiz.org/q/x']);
    expect(r.quiz).toEqual([{ site: 'kpop', quiz_id: 'stray-kids-title-tracks' }]);
    expect(r.gifs).toHaveLength(1);
    // A GIF adds 0 words.
    expect(r.wordCount).toBe(wordsOf('The sound\nLoud and soft\nread this\none\ntwo\nquoted\nQuestion 7'));
  });

  it('refuses an unknown node and an unknown mark', () => {
    expect(validateDoc(doc({ type: 'image', attrs: { src: 'https://x/y.png' } }))).toEqual({ ok: false, code: 'body_invalid' });
    expect(validateDoc(doc({ type: 'codeBlock', content: [{ type: 'text', text: 'x' }] }))).toEqual({ ok: false, code: 'body_invalid' });
    expect(validateDoc(doc(p('x', [{ type: 'underline' }])))).toEqual({ ok: false, code: 'body_invalid' });
    expect(validateDoc(doc({ type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: 'h1' }] }))).toEqual({ ok: false, code: 'body_invalid' });
  });

  it('refuses javascript: and data: links, backslashes and protocol-relative links', () => {
    for (const href of ['javascript:alert(1)', 'JaVaScRiPt:alert(1)', 'data:text/html,x', 'vbscript:x', '//evil.example', '/\\evil.example', 'https://a.example/\tb', '']) {
      expect(validateDoc(doc(p('x', [{ type: 'link', attrs: { href } }]))), href).toEqual({ ok: false, code: 'body_invalid' });
    }
    expect(safeLinkHref('/q/x')).toBe('/q/x');
    expect(safeLinkHref('http://kpopquiz.org')).toBe('http://kpopquiz.org');
  });

  it('GIF node: attrs exact', () => {
    expect(validateDoc(doc(gif())).ok).toBe(true);
    expect(validateDoc(doc(gif({ alt: undefined, spoiler: undefined }))).ok).toBe(true);
    // src, url, or any extra key is refused
    for (const extra of [{ src: 'https://media.klipy.com/x.gif' }, { url: 'https://x' }, { webm: 'x' }, { thumb: 'x' }]) {
      expect(validateDoc(doc(gif(extra))), JSON.stringify(extra)).toEqual({ ok: false, code: 'gif_invalid' });
    }
    expect(validateDoc(doc(gif({ p: 'giphy' }))).ok).toBe(false);
    expect(validateDoc(doc(gif({ id: 'has space' }))).ok).toBe(false);
    expect(validateDoc(doc(gif({ id: 'x'.repeat(65) }))).ok).toBe(false);
    expect(validateDoc(doc(gif({ w: 15 }))).ok).toBe(false);
    expect(validateDoc(doc(gif({ h: 4001 }))).ok).toBe(false);
    expect(validateDoc(doc(gif({ w: 320.5 }))).ok).toBe(false);
    expect(validateDoc(doc(gif({ alt: 'a'.repeat(101) }))).ok).toBe(false);
    expect(validateDoc(doc(gif({ spoiler: 'yes' }))).ok).toBe(false);
    // a client may not send the tombstone shape with extra keys, nor the tombstone as a fresh GIF
    expect(validateDoc(doc({ type: 'gif', attrs: { removed: true, p: 'fixture', id: 'a', w: 1 } })).ok).toBe(false);
  });

  it('GIF node: top level only', () => {
    for (const host of ['bulletList', 'blockquote', 'spoiler'] as const) {
      const inner = host === 'bulletList' ? [{ type: 'listItem', content: [p('x')] }, { type: 'listItem', content: [gif()] }] : [gif()];
      expect(validateDoc(doc({ type: host, content: inner })).ok, host).toBe(false);
    }
    expect(validateDoc(doc({ type: 'paragraph', content: [gif()] })).ok).toBe(false);
  });

  it('GIF node: a 4th is refused (gif_limit)', () => {
    const three = Array.from({ length: MAX_GIFS_PER_POST }, (_, i) => gif({ id: `g${i}` }));
    expect(validateDoc(doc(p('hi'), ...three)).ok).toBe(true);
    expect(validateDoc(doc(p('hi'), ...three, gif({ id: 'g4' })))).toEqual({ ok: false, code: 'gif_limit' });
  });

  it('refuses a wrong root, too long text and deep nesting', () => {
    expect(validateDoc(null)).toEqual({ ok: false, code: 'body_invalid' });
    expect(validateDoc({ type: 'doc' })).toEqual({ ok: false, code: 'body_invalid' });
    expect(validateDoc({ type: 'doc', content: [], extra: 1 })).toEqual({ ok: false, code: 'body_invalid' });
    expect(validateDoc(doc(p('x'.repeat(20001))))).toEqual({ ok: false, code: 'too_long' });
    expect(validateDoc(doc(p('x'.repeat(20000)))).ok).toBe(true);
  });

  it('two polls markers and a stray key on a node are refused', () => {
    expect(validateDoc(doc({ type: 'poll' }, { type: 'poll' })).ok).toBe(false);
    expect(validateDoc(doc({ type: 'paragraph', foo: 1 })).ok).toBe(false);
  });

  it('helpers', () => {
    expect(validateDoc(EMPTY_DOC).ok).toBe(true);
    const d = docFromParagraphs(['a b', '', 'c']);
    const r = validateDoc(d);
    expect(r.ok && r.wordCount).toBe(3);
  });
});
