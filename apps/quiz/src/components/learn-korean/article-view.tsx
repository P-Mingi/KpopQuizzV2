import { Fragment } from 'react';

import { IntentLink } from '@/components/ux-v1/intent-link';
import { UxPage } from '@/components/ux-v1/page';
import { ARTICLES_PUBLISHED_ON, dictEntry, type ArticleBlock, type CourseArticle } from '@/lib/learn/korean/articles';
import { COURSE_NAME } from '@/lib/learn/korean/course-text';
import { LESSONS } from '@/lib/learn/korean/lessons';
import { NUMBER_LESSONS } from '@/lib/learn/korean/numbers';
import { lessonHash, type LessonId } from '@/lib/learn/korean/part-steps';
import { WORD_LESSONS } from '@/lib/learn/korean/words';
import { RELATED_GROUP_NAMES } from '@/lib/related-groups';
import { FOUNDER } from '@/lib/seo/founder';

import { BoldText } from './bold-text';
import { CourseAd } from './course-ad';
import css from './course.module.css';

const rich = (text: string): React.ReactNode => <BoldText text={text} />;

export function practised({ part, lesson }: CourseArticle['practise']): { id: LessonId; label: string } {
  if (part === 'letters') return { id: `l${lesson}`, label: `Lesson ${lesson + 1}: read "${LESSONS[lesson]!.name}"` };
  if (part === 'words') return { id: `w${lesson}`, label: `Words: ${WORD_LESSONS[lesson]!.title}` };
  return { id: `n${lesson}`, label: `Numbers: ${NUMBER_LESSONS[lesson]!.title}` };
}

const month = (iso: string): string => new Date(iso).toLocaleDateString('en-US', { year: 'numeric', month: 'long', timeZone: 'UTC' });

function Block({ block }: { block: ArticleBlock }): React.ReactElement {
  if ('p' in block) return <p>{rich(block.p)}</p>;
  if ('h2' in block) return <h2 className="ux-h2">{rich(block.h2)}</h2>;
  if ('ul' in block) return <ul>{block.ul.map((li) => <li key={li}>{rich(li)}</li>)}</ul>;
  const [head, ...rows] = block.table;
  const dict = block.dict;
  return (
    <div className={css.tableWrap}>
      <table>
        <thead>
          <tr>
            {head!.map((c, j) => (c ? <th key={j} scope="col">{rich(c)}</th> : <td key={j} />))}
            {dict ? <th scope="col">Dictionary</th> : null}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={r.join()}>
              {r.map((c, j) => <td key={j}>{rich(c)}</td>)}
              {dict ? (
                <td>
                  {dict[i]!.map(([roman, wordNo], j) => (
                    <Fragment key={wordNo}>{j ? ', ' : null}<a href={dictEntry(wordNo)} rel="noopener">{roman}</a></Fragment>
                  ))}
                </td>
              ) : null}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function ArticleView({ article, next }: { article: CourseArticle; next: readonly CourseArticle[] }): React.ReactElement {
  const lesson = practised(article.practise);
  return (
    <UxPage width="stage">
      <nav className="ux-crumb" aria-label="Breadcrumb">
        <IntentLink href="/">Home</IntentLink>
        <span aria-hidden="true">/</span>
        <IntentLink href="/learn-hangul">{COURSE_NAME}</IntentLink>
        <span aria-hidden="true">/</span>
        <span aria-current="page">{rich(article.title)}</span>
      </nav>

      <article className={css.article}>
        <h1 className="ux-h1">{rich(article.title)}</h1>
        {article.answer ? <p className={css.answer}>{rich(article.answer)}</p> : null}
        <p className="ux-muted">
          By <a href="/about">{FOUNDER.name}</a>, founder of kpopquiz.org{article.updated && article.updated > ARTICLES_PUBLISHED_ON ? ` · Updated ${month(article.updated)}` : ''}
        </p>

        {article.body.map((block, i) => (
          <Fragment key={i}>
            <Block block={block} />
            {block.cite ? (
              <p className={css.cite}>
                Source: {block.cite.map((n, j) => { const s = article.sources![n - 1]!; return <Fragment key={s.url}>{j ? ', ' : null}<a href={s.url} rel="noopener">{s.label}</a></Fragment>; })}
              </p>
            ) : null}
          </Fragment>
        ))}

        {article.groupQuizzes?.length ? (
          <section aria-labelledby="kc-groups">
            <h2 id="kc-groups" className="ux-h2">Play the group quizzes</h2>
            <ul>{article.groupQuizzes.map((g) => <li key={g}><IntentLink href={`/${g}-quiz`}>{RELATED_GROUP_NAMES[g]} quiz</IntentLink></li>)}</ul>
          </section>
        ) : null}

        {article.sources?.length ? (
          <section aria-labelledby="kc-sources">
            <h2 id="kc-sources" className="ux-h2">Sources</h2>
            <ul>{article.sources.map((s) => <li key={s.url}><a href={s.url} rel="noopener">{s.label}</a></li>)}</ul>
          </section>
        ) : null}
      </article>

      <section className="ux-sec" aria-labelledby="kc-practise">
        <h2 id="kc-practise" className="ux-h2">Practise it now</h2>
        <p><a className="ux-chip" href={`/learn-hangul${lessonHash(lesson.id)}`}>{lesson.label}</a></p>
        <p>All the lessons are in <IntentLink href="/learn-hangul">{COURSE_NAME}</IntentLink>.</p>
      </section>

      <CourseAd place="art" />

      {next.length ? (
        <section className="ux-sec" aria-labelledby="kc-next">
          <h2 id="kc-next" className="ux-h2">Read next</h2>
          <ul className={css.how}>{next.map((a) => <li key={a.slug}><IntentLink href={`/learn-hangul/${a.slug}`}>{a.title}</IntentLink></li>)}</ul>
        </section>
      ) : null}
    </UxPage>
  );
}
