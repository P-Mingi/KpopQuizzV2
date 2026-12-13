// AUTOMOD-1 piece 9 (MOD10): the pure screen of a legacy text.
import { describe, expect, it } from 'vitest';

import { buildTermSet } from '../filters';

import { docText, screenLegacy, screenLegacyItem } from './screen';

const lists = { terms: buildTermSet([{ term: 'idiotface', action: 'block' }]) };

describe('screenLegacy', () => {
  it('passes an ordinary text and an empty one', () => {
    expect(screenLegacy('Felix is my bias and I love this comeback', lists)).toEqual({ verdict: 'pass', category: null, reason: null });
    expect(screenLegacy('   ', lists).verdict).toBe('pass');
  });

  it('blocks contact details and abuse, with a category and a reason code, never the text', () => {
    const c = screenLegacy('write me on snap: jaefan_99 or at jae.fan@example.com', lists);
    expect(c.verdict).toBe('block');
    expect(c.category).toBe('contact');
    expect(c.reason).toMatch(/^[a-z_]+$/);
    const a = screenLegacy('what an idiotface', lists);
    expect([a.verdict, a.category]).toEqual(['block', 'abuse']);
    expect(JSON.stringify([c, a])).not.toMatch(/jae\.fan|idiotface/);
  });

  it('screens a comment through the comment channel', () => {
    expect(screenLegacy('what an idiotface', lists, 'comment').verdict).toBe('block');
  });
});

describe('screenLegacyItem', () => {
  it('a thread is screened on its title', () => {
    expect(screenLegacyItem('verse_threads', { title: 'Stay together, my snap: jaefan_99' }, lists).verdict).toBe('block');
    expect(screenLegacyItem('verse_threads', { title: 'Best b-sides of the year' }, lists).verdict).toBe('pass');
  });

  it('a blog is screened on its title and on the text of its document', () => {
    const doc = { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'hello' }, { type: 'text', text: 'what an idiotface' }] }] };
    expect(docText(doc)).toBe('hello what an idiotface');
    expect(screenLegacyItem('verse_essays', { title: 'My ranking', content: doc }, lists).verdict).toBe('block');
    expect(screenLegacyItem('verse_essays', { title: 'My ranking', content: { type: 'doc', content: [] } }, lists).verdict).toBe('pass');
    expect(screenLegacyItem('verse_essays', { title: 'My ranking', content: null }, lists).verdict).toBe('pass');
  });

  it('a comment is screened on its body, a missing body passes', () => {
    expect(screenLegacyItem('verse_discussions', { body: 'what an idiotface' }, lists).verdict).toBe('block');
    expect(screenLegacyItem('verse_discussions', { body: null }, lists).verdict).toBe('pass');
  });

  it('docText survives anything that is not a document', () => {
    for (const v of [null, undefined, 4, 'x', [], {}, { content: 'no' }]) expect(docText(v)).toBe('');
  });
});
