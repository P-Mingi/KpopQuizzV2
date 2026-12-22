// DLE4 (owner, 2026-11-27): what the tab "Jeux du jour" draws, for each answer of the database.
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { DEFAULT_DLE_QUERY } from '@/lib/dle/admin-stats';
import { FIXTURE_DLE_ANSWER, fixtureForQuery } from '@/lib/dle/admin-stats-fixture';

import { DleStatsView } from './dle-stats-admin';

import type { DleQuery, DleResult } from '@/lib/dle/admin-stats';

const view = (result: DleResult, q: DleQuery = DEFAULT_DLE_QUERY): string => renderToStaticMarkup(h(DleStatsView, { result, query: q }));
const ready = (): string => view({ state: 'ready', data: FIXTURE_DLE_ANSWER });

describe('the Jeux du jour tab', () => {
  it('before L43 it says only that the statistics are unavailable and what to paste', () => {
    const out = view({ state: 'missing' });
    expect(out).toBe('<p class="anime-adm-state" data-testid="dle-stats-missing">Statistiques indisponibles : colle L43 dans l&#x27;éditeur SQL de Supabase.</p>');
    expect(out).not.toContain('<table');
    expect(out).not.toContain('dle-stats-totals');
    expect(out).not.toContain('<nav');
  });
  it('says when the database could not be read, without the L43 line', () => {
    const out = view({ state: 'error' });
    expect(out).toContain('data-testid="dle-stats-error"');
    expect(out).not.toContain('L43');
  });
  it('draws the scope, the totals, a card for each game and the table of the days', () => {
    const out = ready();
    expect(out).toContain('data-testid="dle-stats-totals"');
    expect(out).toContain('Du 04/03/2026 au 10/03/2026');
    for (const s of ['Joueurs', 'Abandons', 'Non terminées', 'Taux de victoire', '72,4', 'Connectés', 'Invités']) expect(out).toContain(s);
    for (const id of ['kpopdle-idol', 'otakudle', 'otakudle-one-piece', 'otakudle-dragon-ball']) expect(out).toContain(`data-testid="dle-game-${id}"`);
    expect(out.match(/<article/g)).toHaveLength(4);
    expect(out).toContain('data-testid="dle-days"');
    expect(out.match(/<tr/g)).toHaveLength(17);
    expect(out).toContain('>10/03/2026<');
  });
  it('draws the bars as widths, and the two steps for Otakudle only', () => {
    const out = ready();
    expect(out).toContain('style="width:100%"');
    expect(out.match(/anime-adm-dle-bar-track/g)).toHaveLength(40 + 80);
    expect(out.match(/data-testid="dle-steps"/g)).toHaveLength(1);
    expect(out).toContain('Anime trouvé');
    expect(out).toContain("Abandons à l&#x27;étape 1");
    expect(out).toContain('Nom du fandom');
  });
  it('each day has a Détails disclosure with no script: details and summary, closed, its bars, its hints, and the steps for Otakudle only', () => {
    const out = ready();
    expect(out.match(/<details/g)).toHaveLength(8);
    expect(out.match(/<summary[^>]*>Détails<\/summary>/g)).toHaveLength(8);
    expect(out).not.toMatch(/<details[^>]* open/);
    expect(out).not.toContain('<script');
    expect(out).toContain('<summary aria-label="Détails du 10/03/2026, Kpopdle">Détails</summary>');
    const day = (id: string): string => { const at = out.indexOf(`data-testid="dle-day-${id}"`); return out.slice(at, out.indexOf('</details>', at)); };
    const k = day('2026-03-10-kpopdle-idol');
    expect(k.match(/anime-adm-dle-bar-track/g)).toHaveLength(10);
    expect(k).toContain('dès 5 erreurs : 70 sur 158 victoires (44,3');
    expect(k).toContain('Nom du fandom');
    expect(k).not.toContain('Les deux étapes');
    const o = day('2026-03-10-otakudle');
    expect(o).toContain('Les deux étapes');
    expect(o).toContain('Anime trouvé');
    expect(o).toContain('193');
    expect(out.match(/Les deux étapes/g)).toHaveLength(3);
    expect(day('2026-03-09-otakudle-dragon-ball')).toContain('Technique signature');
    expect(out).not.toMatch(/<details[^>]*>(?:(?!<\/details>)[\s\S])*?[a-z]+_[a-z]+/);
  });
  it('a day without a win says so in its disclosure and draws no bars', () => {
    const day = { ...FIXTURE_DLE_ANSWER.days[0]!, wins: 0, dist: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0] };
    const out = view({ state: 'ready', data: { ...FIXTURE_DLE_ANSWER, days: [day] } });
    const d = out.slice(out.indexOf('<details'), out.indexOf('</details>'));
    expect(d).toContain('Aucune victoire ce jour-là.');
    expect(d).not.toContain('anime-adm-dle-bars');
  });
  it('no card shows a raw snake_case hint key, and the per-day table has the median, the split and the time', () => {
    const out = ready();
    const hints = [...out.matchAll(/<ul class="anime-adm-dle-hints">(.*?)<\/ul>/g)].map((m) => m[1]!).join('');
    expect(hints).toContain('Technique signature');
    expect(hints).not.toMatch(/[a-z]+_[a-z]+/);
    for (const c of ['Essais, médiane', 'Connectés', 'Invités', 'Temps médian']) expect(out.slice(out.indexOf('data-testid="dle-days"'))).toContain(`>${c}<`);
  });
  it('an empty game says so and draws no bars', () => {
    const empty = { ...FIXTURE_DLE_ANSWER.games[3]!, players: 0, wins: 0, give_ups: 0, unfinished: 0, win_rate: null, avg_guesses: null, median_guesses: null, first_try: 0, dist: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0], signed_in: 0, guests: 0, median_solve_seconds: null };
    const out = view({ state: 'ready', data: { ...FIXTURE_DLE_ANSWER, games: [...FIXTURE_DLE_ANSWER.games.slice(0, 3), empty] } });
    const card = out.slice(out.indexOf('data-testid="dle-game-otakudle-dragon-ball"'));
    expect(card).toContain('Aucune partie sur cette période.');
    expect(card.slice(0, card.indexOf('</article>'))).not.toContain('anime-adm-dle-bars');
  });
  it('the filters are links that keep the other one, with the current one marked', () => {
    const out = view({ state: 'ready', data: FIXTURE_DLE_ANSWER }, { period: 'today', game: 'otakudle' });
    expect(out).toContain('href="/admin?tab=dle-stats&amp;g=otakudle"');
    expect(out).toMatch(/aria-current="true" href="\/admin\?tab=dle-stats&amp;p=today&amp;g=otakudle">Aujourd/);
    expect(out).toMatch(/href="\/admin\?tab=dle-stats&amp;p=all&amp;g=otakudle"/);
    expect(out).toMatch(/href="\/admin\?tab=dle-stats&amp;p=today&amp;g=otakudle-one-piece"/);
    expect(out).toMatch(/aria-current="true" href="[^"]*">Otakudle<\/a>/);
    expect(out.match(/aria-current="true"/g)).toHaveLength(2);
  });
  it('a one-game view has that game only: its card, its days and its own totals', () => {
    const data = fixtureForQuery(FIXTURE_DLE_ANSWER, 'otakudle');
    const out = view({ state: 'ready', data }, { period: '7d', game: 'otakudle' });
    expect(out.match(/<article/g)).toHaveLength(1);
    expect(out).toContain('data-testid="dle-game-otakudle"');
    expect(data.days.every((d) => d.game === 'otakudle')).toBe(true);
    expect(data.totals).toEqual({ players: 520, wins: 360, give_ups: 100, unfinished: 60, win_rate: 69.2, signed_in: 120, guests: 400 });
    expect(out).not.toContain('Kpopdle</td>');
    expect(fixtureForQuery(FIXTURE_DLE_ANSWER, null)).toBe(FIXTURE_DLE_ANSWER);
  });
  it('a period with no play at all says so in the table', () => {
    const out = view({ state: 'ready', data: { ...FIXTURE_DLE_ANSWER, days: [] } });
    expect(out).not.toContain('data-testid="dle-days"');
    expect(out).toContain('Aucune partie sur cette période.');
  });
  it('draws nothing private: no e-mail address, no account id, no token', () => {
    const out = ready();
    expect(out).not.toMatch(/@|user_id|token|[0-9a-f]{8}-[0-9a-f]{4}-/i);
  });
});
