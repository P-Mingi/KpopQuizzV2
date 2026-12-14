// CARDS-DESIGN-2, lane ART: the ladder says the number of editions the subject really has, in text, and lists owned and missing editions for a reader.
import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';
import { describe, expect, it } from 'vitest';

import { EditionLadder, ladderCount, ladderLabel } from './edition-ladder';

describe('ladder text', () => {
  it('counts the editions that exist, not six by default', () => {
    expect(ladderCount(['C', 'R'])).toBe('2 of 6 editions');
    expect(ladderCount(['C', 'R'], ['C', 'U', 'R'])).toBe('2 of 3 editions');
    expect(ladderCount(['C'], ['C'])).toBe('1 of 1 edition');
    expect(ladderCount(['L'], ['C', 'U'])).toBe('0 of 2 editions');
  });
  it('lists owned and missing by name', () => {
    expect(ladderLabel(['C', 'UR'])).toBe('2 of 6 editions. Owned: Standard, Gold. Missing: Stage, Holo, Era, Full Art.');
    expect(ladderLabel(['C', 'U', 'R', 'SR', 'UR', 'L'])).toContain('Missing: none');
  });
});

describe('EditionLadder', () => {
  it('draws only the gems of editions that exist, lit or hollow, with the count in text', () => {
    const html = renderToStaticMarkup(createElement(EditionLadder, { owned: ['C', 'R'], exists: ['C', 'U', 'R'] }));
    expect(html.match(/kb-lg-gem /g)?.length).toBe(3);
    expect(html).toContain('lg-C on');
    expect(html).toContain('lg-U off');
    expect(html).toContain('2 of 3 editions');
    expect(html).toContain('role="img"');
    expect(html).not.toMatch(/lg-SR|lg-UR|lg-L/);
  });
  it('lights the fresh gem and can drop the count', () => {
    const html = renderToStaticMarkup(createElement(EditionLadder, { owned: ['R'], fresh: 'R', label: false }));
    expect(html).toContain('lg-R on fresh');
    expect(html).not.toContain('kb-lg-txt');
  });
  it('has no em dash, en dash, ellipsis or emoji', () => {
    const html = renderToStaticMarkup(createElement(EditionLadder, { owned: [] }));
    expect(html).not.toMatch(/[\u2014\u2013\u2026]|\p{Extended_Pictographic}/u);
  });
});
