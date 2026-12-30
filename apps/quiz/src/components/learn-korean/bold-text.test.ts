import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { COURSE_ARTICLES } from '@/lib/learn/korean/articles';

import { BoldText } from './bold-text';

const render = (text: string): string => renderToStaticMarkup(h(BoldText, { text }));

describe('BoldText', () => {
  it('renders <b> and escapes every other tag', () => {
    expect(render('a <b>지</b> b')).toBe('a <b><span lang="ko">지</span></b> b');
    expect(render('<i>x</i> <img src=x onerror=1> <b onclick=1>y</b>')).not.toMatch(/<(i|img|b)[ >]/);
  });

  it('knows every tag the articles use', () => {
    const tags = new Set(JSON.stringify(COURSE_ARTICLES).match(/<\/?[a-zA-Z][^>]*>/g));
    expect([...tags].sort()).toEqual(['</b>', '<b>']);
  });
});
