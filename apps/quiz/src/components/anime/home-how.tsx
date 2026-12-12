// BUNNYVERSE-CONTENT-1 (AdSense "low value content", 2026-12-10): the visible text of the OtakuQuiz home that says how a quiz is played, what the spoiler shield does
// and how to make a quiz. Plain server HTML under the answer block (home-answer.tsx), in the foot of UxHome. Rules read from the code that enforces them:
//   - points per question: lib/quiz/scoring.ts maxPointsPerQuestion (1, and 3 for guess_from_clues, "fewer clues used = more points");
//   - the spoiler shield: components/spoilers/spoiler-shield.tsx (the reader says anime or manga and the arc seen so far; with nothing stored the page shows the
//     spoiler-free view, "Show everything" is one click away);
//   - no account to play, a free account to save scores and make quizzes: app/sites/[site]/(anime)/faq/page.tsx.
// No FAQPage markup (SKILL.md section 7). English, no number typed: the points come from scoring.ts.
import Link from 'next/link';

import { maxPointsPerQuestion } from '@/lib/quiz/scoring';

export interface HowItem { readonly id: string; readonly q: string; readonly a: string }

/** The questions of the block, each answered in its first sentence. Pure, so a test can read every sentence and every number. */
export function animeHowItems(): readonly HowItem[] {
  const one = maxPointsPerQuestion('multiple_choice');
  const clues = maxPointsPerQuestion('guess_from_clues');
  return [
    {
      id: 'play',
      q: 'How do you play a quiz?',
      a: `Pick a series or a quiz, then answer the questions one by one. You do not need an account. A question is worth ${one} point, except in a Guess from Clues quiz, where it is worth up to ${clues} points: the fewer clues you open, the more you score. A free account saves your scores.`,
    },
    {
      id: 'shield',
      q: 'What is the spoiler shield?',
      a: 'The spoiler shield hides what you have not seen yet. On a series page, say if you follow the anime or the manga and which arc you have reached, and the quizzes show only what is safe for you. Until you choose, you see the spoiler-free view, and Show everything is one click away.',
    },
    {
      id: 'make',
      q: 'Can you make your own quiz?',
      a: 'Yes. Sign in with a free account, choose a quiz type, add your questions and publish. Quizzes are made by fans and by the labelled Team accounts, and you can report a mistake on any of them.',
    },
  ];
}

export function AnimeHowItWorks(): React.ReactElement {
  return (
    <section className="ux-sec ux-sec-lg" aria-label="How OtakuQuiz works" id="how-it-works">
      {animeHowItems().map((x) => (
        <div key={x.id} id={`how-${x.id}`}>
          <h2 className="ux-h2">{x.q}</h2>
          <p className="p1-answer-t">{x.a}</p>
        </div>
      ))}
      <p className="p1-answer-t">
        More answers are in the <Link href="/faq">FAQ</Link>. The <Link href="/series">series list</Link> shows every series with quizzes, and <Link href="/editorial-policy">how quizzes are made and checked</Link> is written down.
      </p>
    </section>
  );
}
