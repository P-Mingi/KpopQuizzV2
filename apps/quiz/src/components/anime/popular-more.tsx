// ADSENSE-2 (thin pages): the words under the weekly list of OtakuQuiz. The numbers are the ones of lib/db/queries/popular.ts.
import { pr } from '@/components/pages/class';
import { Faq, Rows, Sec, Steps } from '@/components/pages/filled';
import { UxPage } from '@/components/ux-v1/page';
import { ANIME_MIN_PLAYS_SHOWN } from '@/lib/anime/plays';
import { POPULAR_MIN_PLAYS, POPULAR_MIN_QUIZZES } from '@/lib/db/queries/popular';
import { dleGame } from '@/lib/dle/games';
import { editorialHref } from '@/lib/network/links';
import { hubGameOpen } from '@/lib/passerelles/open';

export function AnimePopularMore(): React.ReactElement {
  return (
    <UxPage width="full" padded={false} className={pr('wrap')}>
      <Sec title="How this list is made">
        <Steps items={[
          { title: 'Seven days of plays', body: 'Finished plays of the last 7 days are counted for each quiz, and the list is rebuilt every hour.' },
          { title: 'A floor to get in', body: `A quiz needs ${POPULAR_MIN_PLAYS} plays in the week to be ranked. Nothing is added to fill the list.` },
          { title: 'A quiet week says so', body: `With fewer than ${POPULAR_MIN_QUIZZES} ranked quizzes, you see the most played of all time instead, and a note above the list tells you.` },
        ]} />
      </Sec>
      <Sec title="Other ways to pick">
        <Rows items={[
          ...(hubGameOpen('otakudle') ? [{ title: 'Not in a quiz mood?', body: 'Otakudle gives one anime character a day, the same for everyone, and each guess tells you how close you are.', href: editorialHref('hub', dleGame('otakudle').path), label: 'Play Otakudle' }] : []),
          { title: 'Want something untouched?', body: 'The newest quizzes have had few plays, so your run is among the first.', href: '/new', label: 'See new quizzes' },
          { title: 'Stay with one story', body: 'Each series page gathers its quizzes and lets you set how far you have watched.', href: '/series', label: 'Choose a series' },
        ]} />
      </Sec>
      <Sec title="About the numbers">
        <Faq items={[
          { q: 'Why does a card say New?', a: `A quiz with fewer than ${ANIME_MIN_PLAYS_SHOWN} plays shows New in place of a count. It can be months old and simply not played much yet.` },
          { q: 'Why do the ranks move during the day?', a: 'The week is a moving window. Old plays drop out as new ones come in, so two quizzes can swap places from one hour to the next.' },
          { q: 'Can I push a quiz up the list?', a: 'Play it and share it. Only finished plays count, so opening a quiz and leaving it changes nothing.' },
          { q: 'Where do the plays come from?', a: 'From finished runs recorded on this site. Nothing is bought, taken from another site or estimated, and a quiz nobody finished this week simply has no place here.' },
        ]} />
      </Sec>
    </UxPage>
  );
}
