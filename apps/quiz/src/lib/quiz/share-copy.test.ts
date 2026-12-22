// UX-1 Q16 (prototype D, UT4): Copy link of the end-screen share sheet copies the challenge link with a sentence.
import { describe, expect, it } from 'vitest';

import { CHALLENGE_COPIED, CHALLENGE_NOTE, QUIZ_LINK_COPIED, challengeSentence, resultShareCopy } from './share-copy';

const LINK = 'https://kpopquiz.org/q/how-well-do-you-know-ive?c=ab12';

describe('share copy', () => {
  it('writes the sentence of the prototype, a title with its own end mark keeps it', () => {
    expect(challengeSentence(3, 7, 'How well do you know IVE?', LINK)).toBe(`I got 3/7 on How well do you know IVE? Beat me: ${LINK}`);
    expect(challengeSentence(5, 8, 'BTS era quiz - only real ARMYs survive', LINK)).toBe(`I got 5/8 on BTS era quiz - only real ARMYs survive. Beat me: ${LINK}`);
  });

  it('with the challenge link: the sentence, its toast, Copy link first', () => {
    expect(resultShareCopy({ score: 3, max: 7, title: 'How well do you know IVE?', challengeUrl: LINK, quizUrl: 'https://kpopquiz.org/q/x' }))
      .toEqual({ text: `I got 3/7 on How well do you know IVE? Beat me: ${LINK}`, toast: 'Challenge link copied. Valid 48 h', primary: true });
  });

  it('without it (relaxed run, or not minted yet): the quiz link and "Quiz link copied"', () => {
    expect(resultShareCopy({ score: 3, max: 7, title: 'T', challengeUrl: null, quizUrl: 'https://kpopquiz.org/q/x' }))
      .toEqual({ text: 'https://kpopquiz.org/q/x', toast: 'Quiz link copied', primary: false });
  });

  it('the texts are the prototype\'s, plain punctuation only', () => {
    expect([CHALLENGE_COPIED, QUIZ_LINK_COPIED, CHALLENGE_NOTE]).toEqual(['Challenge link copied. Valid 48 h', 'Quiz link copied', 'Your friends play your exact questions and see your score.']);
  });
});
