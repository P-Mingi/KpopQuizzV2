// CM-7: the News post of the day read into stories. No story is invented, an unsafe link never survives, a heading with nothing under it is still a story title with no text.
import { describe, expect, it } from 'vitest';

import { newsDayLabel, parseNewsDoc } from './news-doc';

import type { CmDoc } from './contract.types';

const t = (text: string, href?: string) => ({ type: 'text', text, ...(href ? { marks: [{ type: 'link', attrs: { href } }] } : {}) });
const h = (text: string, level = 3) => ({ type: 'heading', attrs: { level }, content: [t(text)] });
const p = (...c: unknown[]) => ({ type: 'paragraph', content: c });
const doc = (...content: unknown[]): CmDoc => ({ type: 'doc', content } as CmDoc);

describe('parseNewsDoc', () => {
  it('one story per heading, the text of its paragraphs, the source link', () => {
    const out = parseNewsDoc(doc(h('First story'), p(t('The agency set a date.')), p(t('Source: '), t('Agency notice', 'https://agency.example/notice')), h('Second story', 2), p(t('A second text.'), t(' And more.'))));
    expect(out).toEqual([
      { title: 'First story', text: 'The agency set a date.', source: { href: 'https://agency.example/notice', label: 'Agency notice' } },
      { title: 'Second story', text: 'A second text. And more.', source: null },
    ]);
  });
  it('a link in the text is the source when no source line exists, and stays part of the text', () => {
    const out = parseNewsDoc(doc(h('A'), p(t('Read the '), t('post', 'https://x.example/a'), t(' now.'))));
    expect(out[0]).toEqual({ title: 'A', text: 'Read the post now.', source: { href: 'https://x.example/a', label: 'post' } });
  });
  it('unsafe or relative links give no source', () => {
    for (const href of ['javascript:alert(1)', 'data:text/html,x', '//evil.example', '/community/rules', 'ftp://x.example']) {
      expect(parseNewsDoc(doc(h('A'), p(t('see '), t('this', href))))[0]!.source, href).toBeNull();
    }
  });
  it('text before the first heading, lists and empty headings are ignored; null and empty docs are no stories', () => {
    expect(parseNewsDoc(doc(p(t('Intro')), h('  '), p(t('orphan'))))).toEqual([]);
    expect(parseNewsDoc(null)).toEqual([]);
    expect(parseNewsDoc(doc())).toEqual([]);
    expect(parseNewsDoc({ type: 'doc' } as unknown as CmDoc)).toEqual([]);
  });
  it('caps at 8 stories and 600 characters of text', () => {
    const many = Array.from({ length: 12 }, (_, i) => [h(`S${i}`), p(t('x'.repeat(900)))]).flat();
    const out = parseNewsDoc(doc(...many));
    expect(out.length).toBe(8);
    expect(out[0]!.text.length).toBe(600);
  });
});

describe('newsDayLabel', () => {
  it('is the UTC day, short', () => {
    expect(newsDayLabel('2026-12-23T08:30:00Z')).toBe('Wed 23 Dec');
    expect(newsDayLabel('not a date')).toBe('');
  });
});
