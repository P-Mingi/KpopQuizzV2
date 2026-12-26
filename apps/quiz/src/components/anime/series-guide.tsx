import type { GuideView } from '@/lib/anime/guides/view';

/**
 * The written guide of a series on its hub: its title as H2, its headings as H3, all of it in the server HTML and visible
 * at load, each paragraph followed by its sources. Under the title, who signs it and the day it was published (the same
 * day the page's JSON-LD gives). `intro` is the series' own curated text, when it has one.
 */
export function SeriesGuide({ view, intro, author, published }: { view: GuideView; intro: string | null; author: string; published: string }): React.ReactElement {
  const day = new Date(`${published}T00:00:00Z`).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
  return (
    <section aria-labelledby="guide-h" style={{ marginBottom: 40 }}>
      <h2 id="guide-h" className="ux-h2">{view.title}</h2>
      <p className="p3-updated">By the {author}. Published <time dateTime={published}>{day}</time>.</p>
      {intro ? <div className="p3-prose"><p>{intro}</p></div> : null}
      {view.sections.map((s) => (
        <div key={s.heading} className="p3-prose">
          <h3 className="p3-acc-q">{s.heading}</h3>
          {s.paragraphs.map((p) => (
            <p key={p.text} style={{ marginTop: 8 }}>
              {p.text}
              {p.sources.length > 0 ? (
                <>
                  {' '}
                  <span className="p3-src">
                    {p.sources.length > 1 ? 'Sources: ' : 'Source: '}
                    {p.sources.map((src, i) => (
                      <span key={src.url}>{i > 0 ? '; ' : null}<a href={src.url} rel="noopener" target="_blank">{src.label}</a></span>
                    ))}
                    .
                  </span>
                </>
              ) : null}
            </p>
          ))}
        </div>
      ))}
    </section>
  );
}
