// UX-1 Q16 (prototype D, UT4): what "Copy link" of the end-screen share sheet writes. With the challenge link ready it is a
// sentence and the challenge link (the friend plays the same questions and sees the score to beat); without it (a relaxed
// run, or the link not minted yet) it is the quiz link, and the toast says which one was copied.

export const CHALLENGE_COPIED = 'Challenge link copied. Valid 48 h';
export const QUIZ_LINK_COPIED = 'Quiz link copied';
export const CHALLENGE_NOTE = 'Your friends play your exact questions and see your score.';

export interface ShareCopy {
  /** What Copy link writes to the clipboard. */
  text: string;
  /** The toast after a successful copy. */
  toast: string;
  /** The challenge link: Copy link is the sheet's first action (pink tile). */
  primary: boolean;
}

/** "I got 3/7 on How well do you know IVE? Beat me: <link>": a title without its own end mark gets a period. */
export function challengeSentence(score: number, max: number, title: string, url: string): string {
  const t = title.trim();
  return `I got ${score}/${max} on ${/[.!?]$/.test(t) ? t : `${t}.`} Beat me: ${url}`;
}

export function resultShareCopy(o: { score: number; max: number; title: string; challengeUrl: string | null; quizUrl: string }): ShareCopy {
  return o.challengeUrl
    ? { text: challengeSentence(o.score, o.max, o.title, o.challengeUrl), toast: CHALLENGE_COPIED, primary: true }
    : { text: o.quizUrl, toast: QUIZ_LINK_COPIED, primary: false };
}
