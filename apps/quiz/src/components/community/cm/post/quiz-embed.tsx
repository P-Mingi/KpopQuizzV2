// COMMUNITY-1, lane C (CMC). The quiz card of a post (plan 8.6): title, group or series, question count, a Play button. The card is
// resolved on the server by quiz id; plays are shown only above the site's existing floor, so none is shown here. A quiz that cannot
// be read becomes a plain link, never an error. Kpop quizzes appear only in kpop spaces, anime in anime, both in the Bunnyverse Lounge.

import Link from 'next/link';

import { UxButton } from '@/components/ux-v1/button';
import { getQuizCardsByIds } from '@/lib/db/queries/quizzes';

import { initialsOf } from '../ui';

export async function QuizEmbed({ quizId }: { quizId: string }): Promise<React.ReactElement> {
  let card: Awaited<ReturnType<typeof getQuizCardsByIds>>[number] | undefined;
  try { card = (await getQuizCardsByIds([quizId]))[0]; } catch { card = undefined; }
  if (!card) return <p className="cm-small"><Link href={`/q/${encodeURIComponent(quizId)}`}>Play this quiz</Link></p>;
  return (
    <div className="cm-card cm-qz" style={{ flexDirection: 'row', alignItems: 'center', margin: '1em 0' }} data-testid="quiz-card">
      <span className="cm-initials" style={{ width: 44, height: 44, background: card.display_color, color: card.text_color }} aria-hidden="true">{initialsOf(card.group_name)}</span>
      <div style={{ minWidth: 0, flex: 1 }}>
        <div className="cm-h3">{card.title}</div>
        <div className="cm-meta">{card.group_name} {'·'} {card.question_count} questions</div>
      </div>
      <UxButton href={`/q/${card.slug}`} variant="primary" size="sm" icon="play">Play</UxButton>
    </div>
  );
}
