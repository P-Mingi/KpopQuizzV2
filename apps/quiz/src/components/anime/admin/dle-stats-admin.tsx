// DLE4 (owner, 2026-11-27): the tab "Jeux du jour" of /admin on bunnyverse.org/anime. A summary card per daily game, a table per day, simple CSS bars for the
// number of guesses of the wins, and for Otakudle its two steps. The page has already passed the admin gate (requireAdmin) and read dle_admin_stats (SQL L43)
// with the service role (admin/page.tsx); this only draws the answer. Only aggregates are ever drawn. The filters are real links (the URL), so a view is a
// bookmark and works before any script.
import Link from 'next/link';

import { DLE_GAME_IDS, DLE_PERIODS, buildDleView, dleGameLabel, dleHref } from '@/lib/dle/admin-stats';

import type { DleQuery, DleResult, ViewBar, ViewStat } from '@/lib/dle/admin-stats';

const DAY_COLS = ['Jour', 'Jeu', 'Joueurs', 'Victoires', 'Abandons', 'Non terminées', 'Taux de victoire', 'Essais, moyenne', 'Essais, médiane', 'Du premier coup', 'Connectés', 'Invités', 'Temps médian'] as const;

function Stats({ items, testId, className }: { items: readonly ViewStat[]; testId?: string; className: string }): React.ReactElement {
  return (
    <dl className={className} data-testid={testId}>
      {items.map((s) => <div key={s.label} title={s.hint}><dt>{s.label}</dt><dd>{s.value}</dd></div>)}
    </dl>
  );
}

function Bars({ bars, label }: { bars: readonly ViewBar[]; label: string }): React.ReactElement {
  return (
    <ol className="anime-adm-dle-bars" aria-label={label}>
      {bars.map((b) => (
        <li key={b.label}>
          <span className="anime-adm-dle-bar-label">{b.label}</span>
          <span className="anime-adm-dle-bar-track" aria-hidden="true"><span className="anime-adm-dle-bar" style={{ width: `${b.width}%` }} /></span>
          <span className="anime-adm-dle-bar-count">{b.count.toLocaleString('fr-FR')}</span>
        </li>
      ))}
    </ol>
  );
}

function Hints({ hints }: { hints: readonly { label: string; text: string }[] }): React.ReactElement {
  return <ul className="anime-adm-dle-hints">{hints.map((h) => <li key={h.label}><strong>{h.label}</strong> {h.text}</li>)}</ul>;
}

function Filters({ query }: { query: DleQuery }): React.ReactElement {
  return (
    <nav className="anime-adm-dle-filters" aria-label="Filtres des statistiques">
      <ul aria-label="Période">
        {DLE_PERIODS.map((p) => (
          <li key={p.value}>
            <Link href={dleHref(query, { period: p.value })} aria-current={query.period === p.value ? 'true' : undefined}>{p.label}</Link>
          </li>
        ))}
      </ul>
      <ul aria-label="Jeu">
        <li><Link href={dleHref(query, { game: null })} aria-current={query.game === null ? 'true' : undefined}>Tous</Link></li>
        {DLE_GAME_IDS.map((g) => (
          <li key={g}><Link href={dleHref(query, { game: g })} aria-current={query.game === g ? 'true' : undefined}>{dleGameLabel(g)}</Link></li>
        ))}
      </ul>
    </nav>
  );
}

/** What the tab draws for an answer of the database (or its absence). Pure: the tests render it with made-up answers. */
export function DleStatsView({ result, query }: { result: DleResult; query: DleQuery }): React.ReactElement {
  if (result.state === 'missing') {
    return <p className="anime-adm-state" data-testid="dle-stats-missing">Statistiques indisponibles : colle L43 dans l&apos;éditeur SQL de Supabase.</p>;
  }
  if (result.state === 'error') {
    return <p className="anime-adm-state" data-testid="dle-stats-error">Les statistiques n&apos;ont pas pu être lues. Recharge l&apos;onglet dans un instant.</p>;
  }
  const view = buildDleView(result.data);
  return (
    <section data-testid="dle-stats">
      <h2 className="anime-adm-sub">Jeux du jour</h2>
      <Filters query={query} />
      <p className="anime-adm-counts" data-testid="dle-stats-scope">{view.scope}</p>
      <Stats items={view.totals} testId="dle-stats-totals" className="anime-adm-kc-totals" />
      <div className="anime-adm-dle-games">
        {view.games.map((g) => (
          <article key={g.id} className="anime-adm-dle-card" data-testid={`dle-game-${g.id}`} aria-labelledby={`dle-h-${g.id}`}>
            <h3 id={`dle-h-${g.id}`} className="anime-adm-dle-h">{g.label}</h3>
            <Stats items={g.stats} className="anime-adm-dle-stats" />
            {g.empty ? (
              <p className="anime-adm-state">Aucune partie sur cette période.</p>
            ) : (
              <>
                <h4 className="anime-adm-dle-h4">Essais des victoires</h4>
                <Bars bars={g.bars} label={`Victoires par nombre d'essais, ${g.label}`} />
                {g.hints.length > 0 ? (
                  <>
                    <h4 className="anime-adm-dle-h4">Indices ouverts par les victoires</h4>
                    <Hints hints={g.hints} />
                  </>
                ) : null}
                {g.steps ? (
                  <>
                    <h4 className="anime-adm-dle-h4">Les deux étapes</h4>
                    <Stats items={g.steps} testId="dle-steps" className="anime-adm-dle-stats" />
                  </>
                ) : null}
              </>
            )}
          </article>
        ))}
      </div>
      <h3 className="anime-adm-sub">Jour par jour</h3>
      {view.days.length === 0 ? (
        <p className="anime-adm-state">Aucune partie sur cette période.</p>
      ) : (
        <div className="anime-adm-kc-scroll" tabIndex={0} role="region" aria-label="Statistiques jour par jour">
          <table className="anime-adm-kc-table anime-adm-dle-table" data-testid="dle-days">
            <thead><tr>{DAY_COLS.map((c) => <th key={c} scope="col">{c}</th>)}</tr></thead>
            {view.days.map((d) => (
              <tbody key={`${d.date}-${d.game}`}>
                <tr>
                  {d.cells.map((c, i) => (i === 0 ? <th key={DAY_COLS[i]} scope="row">{c}</th> : <td key={DAY_COLS[i]}>{c}</td>))}
                </tr>
                <tr className="anime-adm-dle-detail-row">
                  <td colSpan={DAY_COLS.length} className="anime-adm-dle-detail-cell">
                    <details className="anime-adm-dle-detail" data-testid={`dle-day-${d.date}-${d.game}`}>
                      <summary aria-label={`Détails du ${d.cells[0]}, ${d.cells[1]}`}>Détails</summary>
                      <div className="anime-adm-dle-detail-body">
                        {d.detail.empty ? (
                          <p className="anime-adm-state">Aucune victoire ce jour-là.</p>
                        ) : (
                          <>
                            <h4 className="anime-adm-dle-h4">Essais des victoires</h4>
                            <Bars bars={d.detail.bars} label={`Victoires par nombre d'essais, ${d.cells[1]}, ${d.cells[0]}`} />
                            {d.detail.hints.length > 0 ? (
                              <>
                                <h4 className="anime-adm-dle-h4">Indices ouverts par les victoires</h4>
                                <Hints hints={d.detail.hints} />
                              </>
                            ) : null}
                          </>
                        )}
                        {d.detail.steps ? (
                          <>
                            <h4 className="anime-adm-dle-h4">Les deux étapes</h4>
                            <Stats items={d.detail.steps} className="anime-adm-dle-stats" />
                          </>
                        ) : null}
                      </div>
                    </details>
                  </td>
                </tr>
              </tbody>
            ))}
          </table>
        </div>
      )}
      <p className="anime-adm-hint">
        Les jours sont des jours UTC, ceux des jeux. Un joueur est une partie commencée : le jeu la compte au premier essai, donc un visiteur qui n&apos;essaie rien n&apos;est pas compté.
        Le temps médian va du premier essai à la victoire. Les indices ne sont pas enregistrés : leur part est recalculée avec la règle du jeu (ouvert quand les erreurs
        atteignent le seuil et que la réponse du jour a cet indice). Connecté veut dire une partie liée à un compte. Aucun identifiant, pseudo, e-mail ni adresse n&apos;est lu.
      </p>
    </section>
  );
}
