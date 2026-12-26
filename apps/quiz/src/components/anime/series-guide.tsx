import type { GuideView } from '@/lib/anime/guides/view';

/**
 * The written guide of a series on its hub: its title as H2, its headings as H3, all of it in the server HTML and visible
 * at load, each paragraph followed by its sources. `intro` is the series' own curated text, when it has one.
 */
export function SeriesGuide({ view, intro }: { view: GuideView; intro: string | null }): React.ReactElement {
  return (
    <section aria-labelledby="guide-h" style={{ marginBottom: 40 }}>
      <h2 id="guide-h" className="ux-h2">{view.title}</h2>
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
