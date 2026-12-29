import { IntentLink } from '@/components/ux-v1/intent-link';

import css from './course.module.css';

/** "Read about Korean" on the course page. Rendered by the server page and handed to the course. */
export function ReadList({ articles }: { articles: readonly { slug: string; title: string; tag: string; lead: string }[] }): React.ReactElement | null {
  if (!articles.length) return null;
  return (
    <section className="ux-sec" aria-labelledby="kc-read">
      <h2 id="kc-read" className="ux-h2">Read about Korean</h2>
      <ul className={css.how}>
        {articles.map((a) => (
          <li key={a.slug}><IntentLink href={`/learn-hangul/${a.slug}`}>{a.title}</IntentLink> <small className="ux-muted">{a.tag} · {a.lead}</small></li>
        ))}
      </ul>
    </section>
  );
}
