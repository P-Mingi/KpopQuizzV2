// AUTOMOD-1 piece 10: the Automatic rules panel of the Filters tab, and its view model.
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { AUTOMOD_COUNT_TEXT, automodRows } from '@/lib/community/console-view';
import { RULES } from '@/lib/community/filters/rules';

import { RulesPanel } from './rules-panel';

import type { AutomodOverview } from '@/lib/community/contract.types';

const text = (html: string): string => html.replace(/<[^>]+>/g, ' ').replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/\s+/g, ' ');
const first = RULES[0]!;
const second = RULES[1]!;
const overview: AutomodOverview = {
  rules: [{ id: first.id, mode: 'shadow', note: 'watching', updated_at: '2026-12-14T10:00:00Z' }, { id: 'gone_rule', mode: 'off', note: null, updated_at: '2026-12-14T10:00:00Z' }],
  counts: [{ rule_id: first.id, mode: 'on', n_7d: 1240 }, { rule_id: first.id, mode: 'shadow', n_7d: 10 }, { rule_id: second.id, mode: 'on', n_7d: 1 }],
};

describe('automodRows', () => {
  it('lists every rule of RULES, takes the stored mode, else the default, sums the counts, drops a rule the code no longer has', () => {
    const rows = automodRows(overview);
    expect(rows.map((r) => r.id)).toEqual(RULES.map((r) => r.id));
    expect(rows[0]).toMatchObject({ id: first.id, mode: 'shadow', changed: first.defaultMode !== 'shadow', n7d: 1250, note: 'watching' });
    expect(rows[1]).toMatchObject({ id: second.id, mode: second.defaultMode, changed: false, n7d: 1 });
    expect(rows.find((r) => r.id === 'gone_rule')).toBeUndefined();
  });
  it('an empty or missing overview still lists every rule with its default mode and zero hits', () => {
    for (const o of [null, undefined, { rules: [], counts: [] }]) {
      const rows = automodRows(o);
      expect(rows).toHaveLength(RULES.length);
      expect(rows.every((r) => r.mode === r.defaultMode && r.n7d === 0 && !r.changed)).toBe(true);
    }
  });
  it('count text is plain', () => {
    expect([AUTOMOD_COUNT_TEXT(0), AUTOMOD_COUNT_TEXT(1), AUTOMOD_COUNT_TEXT(1250)]).toEqual(['0 hits in 7 days', '1 hit in 7 days', '1,250 hits in 7 days']);
  });
});

describe('RulesPanel', () => {
  it('shows every rule with a mode select and its count, in plain English with no dash, ellipsis or emoji', () => {
    const html = renderToStaticMarkup(h(RulesPanel, { initial: overview }));
    const t = text(html);
    expect(t).toContain('Automatic rules');
    for (const r of RULES) expect(t).toContain(r.id);
    expect((html.match(/<select/g) ?? []).length).toBe(RULES.length);
    expect(html).toContain(`aria-label="Mode of ${first.id}"`);
    expect(t).toContain('1,250 hits in 7 days');
    expect(t).toContain('Changed');
    expect(html).not.toMatch(/[\u2013\u2014\u2026]/);
    expect(html).not.toMatch(/\p{Extended_Pictographic}/u);
  });
  it('turning a rule off asks first and says what off means', () => {
    const t = text(renderToStaticMarkup(h(RulesPanel, { initial: overview, ask: { id: first.id } })));
    expect(t).toContain(`Turn off ${first.id}?`);
    expect(t).toContain('Off means this rule stops acting and stops logging.');
  });
});
