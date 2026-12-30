// ADSENSE-2 (thin pages): the words under the first page of /quizzes on OtakuQuiz. The example is the first question of a live
// quiz, read from the database: its options, its right answer and its checked explanation, never typed here.
import { Fragment } from 'react';

import { pr } from '@/components/pages/class';
import { IntentLink } from '@/components/ux-v1/intent-link';
import { Faq, Rows, Sec } from '@/components/pages/filled';
import { UxPage } from '@/components/ux-v1/page';
import { listed } from '@/lib/anime/release/state';
import { getQuizBySlug } from '@/lib/db/queries/quizzes';
import { getQuizExplanations } from '@/lib/db/queries/quiz-explanations';
import { safeFetch } from '@/lib/error-handling';
import { buildAnswerRows } from '@/lib/quiz/answers';

export const DEMO_QUIZ_SLUG = 'naruto-from-zero-the-friendly-start';

const TYPES = [
  { title: 'Classic', body: 'One question and four answers. Pick one. Worth 1 point.', key: 'classic' },
  { title: 'Guess from Clues', body: 'Three clues, one name to find. Up to 3 points: the fewer clues you open, the more you score.', key: 'clue' },
  { title: 'Odd one out', body: 'Four names that look alike, and one that does not belong. Worth 1 point.', key: 'intruder' },
  { title: 'True or False', body: 'A statement to accept or reject. Watch the dates and the publishers. Worth 1 point.', key: 'tf' },
];

/** The example, or null: the quiz is not live and released, or its first question is not four written options. */
async function readDemo(): Promise<React.ReactElement | null> {
  const found = await getQuizBySlug(DEMO_QUIZ_SLUG);
  const [quiz] = await listed(found ? [found] : []);
  const first = quiz?.questions?.[0];
  const options: unknown[] = first && 'options' in first && Array.isArray(first.options) ? first.options : [];
  if (!quiz || !first || options.length !== 4 || !options.every((o): o is string => typeof o === 'string')) return null;
  const explanations = await safeFetch(getQuizExplanations(quiz.id, quiz.slug), [], '[quizzes] demo explanation');
  const [row] = buildAnswerRows([{ q: first, qIndex: 0 }], explanations, { labelOptions: true });
  if (!row) return null;
  return (
    <Sec title="Try one now">
      <div className={`ux-panel ${pr('quiz')}`}>
        <fieldset>
          <legend>{row.question}</legend>
          {(options as string[]).map((o, i) => (
            <Fragment key={o}>
              <input type="radio" name="try" id={`try${i}`} />
              <label className={pr(o.trim() === row.answer ? 'ok' : 'no')} htmlFor={`try${i}`}>{o}</label>
            </Fragment>
          ))}
        </fieldset>
        <p className={pr('res')}>
          {`Answer: ${row.answer}. `}
          {row.explanation ? `${row.explanation.text} ` : null}
          {row.explanation?.kind === 'verified' ? <a href={row.explanation.sourceUrl} className="ux-lnk" rel="nofollow noopener noreferrer" target="_blank">Source</a> : null}
        </p>
      </div>
      <p className={pr('note')}>
        This is the first question of <IntentLink href={`/q/${quiz.slug}`} className="ux-lnk">{quiz.title}</IntentLink>. Tap an answer to see how a result looks.
      </p>
    </Sec>
  );
}

export async function AnimeQuizzesGuide(): Promise<React.ReactElement> {
  const demo = await safeFetch(readDemo(), null, '[quizzes] demo');
  return (
    <UxPage width="wide" padded={false} className={pr('wrap')}>
      <Sec title="Four quiz types">
        <Rows two items={TYPES.map((t) => ({ title: t.title, body: t.body, href: `/quizzes?type=${t.key}`, label: 'Show these quizzes' }))} />
      </Sec>
      {demo}
      <p className={pr('note')}>Each question has 15 seconds, or none at all if you choose to play without a timer. No account is needed, and each card shows the level: easy, medium or hard. Your score shows at the end, with the right answers.</p>
      <Sec title="Before you pick">
        <Faq items={[
          { q: 'Which type should I start with?', a: 'Start with a Classic quiz on a series you are watching now. Move to Guess from Clues once the cast feels familiar, since a clue can point to a habit or a technique more than to a face.' },
          { q: 'Will a quiz spoil the story for me?', a: 'Some quizzes go deep into a story. Before you start, check the series guide: it says how far you should be for each of its quizzes. On a series page you can also set your progress so the rest stays covered.' },
        ]} />
      </Sec>
    </UxPage>
  );
}
