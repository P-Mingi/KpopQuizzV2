// AUTOMOD-1: the chat's filter base reads the term modes, the rule overrides and the night window, and still fails closed on the abuse list.
import { describe, expect, it } from 'vitest';

import { DEFAULT_NIGHT_WINDOW } from '../filters/night';
import { loadFilterBase } from './chat-kit';

type Res = { data: unknown[] | null; error: unknown };
/** `cm_filter_terms` may answer differently with and without the mode column. */
function db(tables: Record<string, Res | ((cols: string) => Res)>) {
  return { from: (t: string) => ({ select: (cols: string) => ({ range: () => Promise.resolve((() => { const r = tables[t]; return typeof r === 'function' ? r(cols) : r ?? { data: [], error: null }; })()) }) }) };
}
const verse: Res = { data: [{ term: 'idiotface', action: 'block' }], error: null };

describe('loadFilterBase, AUTOMOD-1', () => {
  it('drops off rows, keeps shadow rows and routes shadow abuse rows aside', async () => {
    const base = await loadFilterBase(db({
      verse_banned_terms: verse,
      cm_filter_terms: { data: [
        { term: 'gone', lang: 'en', category: 'contact', action: 'block', near_name: false, mode: 'off' },
        { term: 'quiet', lang: 'en', category: 'grooming', action: 'hold', near_name: false, mode: 'shadow' },
        { term: 'loud', lang: 'en', category: 'scam', action: 'flag', near_name: false, mode: 'on' },
        { term: 'rude', lang: 'en', category: 'abuse', action: 'block', near_name: false, mode: 'shadow' },
      ], error: null },
    }));
    expect(base.terms.rows.map((r) => r.term)).toEqual(['quiet', 'loud']);
    expect(base.terms.rows[0]).toMatchObject({ mode: 'shadow' });
    expect(base.terms.abuseShadow).toEqual([{ term: 'rude', action: 'block' }]);
    expect(base.terms.abuse).toEqual([{ term: 'idiotface', action: 'block' }]);
  });

  it('reads the rule overrides and the night window', async () => {
    const base = await loadFilterBase(db({
      verse_banned_terms: verse,
      cm_automod_rules: { data: [{ id: 'abuse_term', mode: 'shadow' }, { id: 'x', mode: 'weird' }], error: null },
      cm_automod_settings: { data: [{ key: 'night', value: { day_start: '07:00', day_end: '23:00', tz: 'Europe/Paris' } }], error: null },
    }));
    expect(base.ruleModes).toEqual({ abuse_term: 'shadow' });
    expect(base.night).toEqual({ day_start: '07:00', day_end: '23:00', tz: 'Europe/Paris' });
  });

  it('before AM01 (no mode column, no automod tables) it reads as before', async () => {
    const down: Res = { data: null, error: { message: 'does not exist' } };
    const base = await loadFilterBase(db({
      verse_banned_terms: verse,
      cm_filter_terms: (cols) => (cols.includes('mode') ? down : { data: [{ term: 'hotel', lang: 'EN', category: 'sasaeng', action: 'hold', near_name: true }], error: null }),
      cm_automod_rules: down,
      cm_automod_settings: down,
    }));
    expect(base.terms.rows).toEqual([{ term: 'hotel', lang: 'EN', category: 'sasaeng', action: 'hold', nearName: true }]);
    expect(base.ruleModes).toEqual({});
    expect(base.night).toBe(DEFAULT_NIGHT_WINDOW);
  });

  it('an empty abuse table falls back to the embedded list, never to nothing', async () => {
    const base = await loadFilterBase(db({ verse_banned_terms: { data: [], error: null } }));
    expect(base.terms.abuse.length).toBeGreaterThan(150);
  });
});
