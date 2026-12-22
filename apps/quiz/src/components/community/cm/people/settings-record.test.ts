import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { RecordLines, recordDate } from './settings-community';

import type { CmReportSummary, CmViewerState } from '@/lib/community/contract.types';

const me = (over: Record<string, unknown>): CmViewerState => ({ rules: { accepted_version: 1 }, rules_accepted_at: null, age_declared_at: null, ...over }) as unknown as CmViewerState;
const html = (m: CmViewerState, reports: CmReportSummary | null = null): string => renderToStaticMarkup(h(RecordLines, { me: m, reports })).replace(/<!-- -->/g, '');

describe('Settings, your record (R-C-21, board S36)', () => {
  it('prints the two dates from data, with three-letter months and no final period', () => {
    const out = html(me({ rules_accepted_at: '2026-09-23T10:00:00.000Z', age_declared_at: '2026-11-03T08:30:00.000Z' }));
    expect(out).toContain('Rules accepted on 23 Sep 2026 ');
    expect(out).toContain('Age declared on 3 Nov 2026 · ');
    expect(out).toContain('Contact us to correct it</a></p>');
    expect(out).not.toMatch(/\.<\/p>/);
  });
  it('prints no date when the data has none, and never invents one', () => {
    const out = html(me({}));
    expect(out).toContain('Rules accepted <a');
    expect(out).toContain('Age declared · ');
    expect(out).not.toMatch(/ on \d/);
    expect(recordDate('not a date')).toBe('');
    expect(recordDate(undefined)).toBe('');
  });
  it('keeps the board order: rules, age, then the reports', () => {
    const out = html(me({ rules_accepted_at: '2026-11-23T10:00:00.000Z', age_declared_at: '2026-11-23T09:00:00.000Z' }), { total: 3, led_to_action: 2, month: '2026-11', items: [] });
    const at = (t: string): number => out.indexOf(t);
    expect(at('Rules accepted on 23 Nov 2026')).toBeGreaterThanOrEqual(0);
    expect(at('Rules accepted')).toBeLessThan(at('Age declared'));
    expect(at('Age declared')).toBeLessThan(at('Your reports: 3 this month, 2 led to action'));
  });
});
