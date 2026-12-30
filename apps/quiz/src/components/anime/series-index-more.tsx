// ADSENSE-2 (thin pages): the words of /series on OtakuQuiz, around the A to Z list.
import { IntentLink } from '@/components/ux-v1/intent-link';
import { Faq, Rows, Sec, Steps, type Row } from '@/components/pages/filled';
import { getQuizCardsBySlugs } from '@/lib/db/queries/quizzes';
import { safeFetch } from '@/lib/error-handling';

/** Quizzes that need no story knowledge. A quiz that is not live and released is not shown (the read drops it). */
const FIRSTS: ReadonlyArray<{ readonly slug: string; readonly series: string; readonly body: string }> = [
  { slug: 'first-steps-behind-the-walls-attack-on-titan-basics', series: 'Attack on Titan', body: 'Asks who made it and when. Gives nothing of the plot away.' },
  { slug: 'inside-the-rear-palace-apothecary-diaries-basics', series: 'The Apothecary Diaries', body: 'About the author, the novels and the manga. No plot.' },
  { slug: 'the-alchemists-first-lesson-fma-basics', series: 'Fullmetal Alchemist', body: 'Author, magazine and studios. No story knowledge needed.' },
  { slug: 'ready-set-spike-haikyu-basics', series: 'Haikyu!!', body: 'The making of the series. Nothing about matches.' },
  { slug: 'naruto-from-zero-the-friendly-start', series: 'Naruto', body: 'You can try it before episode one.' },
];

export async function readFirstQuizzes(): Promise<Row[]> {
  const cards = await safeFetch(getQuizCardsBySlugs(FIRSTS.map((f) => f.slug)), [], '[series] first quizzes');
  return FIRSTS.flatMap((f) => {
    const card = cards.find((c) => c.slug === f.slug);
    return card ? [{ title: f.series, body: f.body, href: `/q/${card.slug}`, label: `Play ${card.title.split(':')[0]}` }] : [];
  });
}

export function AnimeSeriesStart({ rows }: { readonly rows: readonly Row[] }): React.ReactElement {
  return (
    <>
      <Sec title="Where to start">
        <Steps items={[
          { title: 'Open a series', body: 'Its page starts with the guide and lists the quizzes.' },
          { title: 'Say how far you are', body: 'Choose anime or manga and the last arc you finished. The spoiler shield keeps the rest covered.' },
          { title: 'Play the basics first', body: 'Then try a harder round, such as Guess from Clues or Odd one out.' },
        ]} />
      </Sec>
      {rows.length > 0 ? (
        <Sec title="Good first quizzes, before episode one">
          <Rows items={rows} />
        </Sec>
      ) : null}
    </>
  );
}

export function AnimeSeriesFaq(): React.ReactElement {
  return (
    <Sec title="About these pages">
      <Faq items={[
        { q: 'What is on a series page?', a: 'The quizzes of one series, grouped by arc where the series has arcs, and, where they exist, its characters, its openings and a short set of questions.' },
        { q: 'Do the guides contain spoilers?', a: 'The story part of each guide stays at the opening premise. Each guide then says how far you should be for each of its quizzes, and some quizzes do go much further than others. Check that line before you play.' },
        { q: 'Why is my series missing?', a: <>A series is listed once it has a quiz online. You can <IntentLink href="/create" className="ux-lnk">write the first one</IntentLink>.</> },
      ]} />
    </Sec>
  );
}
