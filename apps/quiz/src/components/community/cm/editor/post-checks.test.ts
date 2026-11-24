import { describe, expect, it } from 'vitest';

import { bodyProblem, dailyLimitText } from './post-checks';

describe('dailyLimitText', () => {
  it('a new member: 1 post, singular', () => expect(dailyLimitText('new')).toBe('You can write 1 post a day. Try again tomorrow.'));
  it('a member: 3 posts, a trusted one: 6', () => {
    expect(dailyLimitText('member')).toBe('You can write 3 posts a day. Try again tomorrow.');
    expect(dailyLimitText('trusted')).toBe('You can write 6 posts a day. Try again tomorrow.');
  });
});

describe('bodyProblem (the count of the editor now, not of the last render)', () => {
  it('text that was just typed is a body: no complaint', () => expect(bodyProblem('Discussion', 11, false)).toBeNull());
  it('an empty body is refused', () => expect(bodyProblem('Discussion', 0, false)).toBe('Write something first.'));
  it('an empty body with a GIF or a quiz card is a body', () => expect(bodyProblem('Discussion', 0, true)).toBeNull());
  it('a Blog needs its words and says how many there are', () => {
    expect(bodyProblem('Blog', 12, false)).toMatch(/^Blog posts need \d+ words\. 12 now\.$/);
    expect(bodyProblem('Blog', 100000, false)).toBeNull();
  });
});
