// AUTOMOD-1 piece 4, ORCH review: the escalation speaks the SQL's language. `cm_automod_escalate` (AM01-automod.sql) takes a REPORT reason
// and refuses a rule id with body_invalid, so a grooming plus contact block must send `minor_risk`, keep the rule id in the snapshot and
// raise the P0 alert the SQL returns in `effects.alerts`. The category to reason table must be the one of `cm_filter_report` (MOD11).

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { escalateBlock, FILTER_REPORT_REASON } from './automod';
import { chatWorld } from './chat-test-support';
import { readSql } from '../sql/harness';
import { FILTER_CATEGORIES, REPORT_REASONS } from '../types';

import type { ChatWorld } from './chat-test-support';
import type { FilterResult } from '../filters';

const alerts: Array<{ kind: string; ref: string }> = [];
vi.mock('./email', async (orig) => {
  const real = await orig<typeof import('./email')>();
  return { ...real, sendAlert: async (a: { kind: string; ref: string }) => { alerts.push({ kind: a.kind, ref: a.ref }); return 1; } };
});

const block = (category: FilterResult['category'], reason: string): FilterResult => ({
  verdict: 'block', category: 'contact', rule: 'R1', priority: null, spans: [], term: null, reason: 'contact_handle', message: 'No contact details.', repeat: null,
  care: false, hits: [], escalate: { priority: 'P0', category: category!, reason },
});

/** The `(values ...) as m(cat, reason, prio)` table of `cm_filter_report` in AM01. */
function sqlReasonTable(): Record<string, string> {
  const sql = readSql('AM01-automod.sql');
  const at = sql.indexOf('as m(cat, reason, prio)');
  expect(at).toBeGreaterThan(0);
  const head = sql.slice(sql.lastIndexOf('(values', at), at);
  const out: Record<string, string> = {};
  for (const m of head.matchAll(/\('([a-z_]+)', '([a-z_]+)', \d\)/g)) out[m[1]!] = m[2]!;
  return out;
}

let w: ChatWorld;
beforeEach(async () => { w = await chatWorld(); alerts.length = 0; vi.spyOn(console, 'error').mockImplementation(() => {}); });
afterEach(() => { w.done(); vi.restoreAllMocks(); });

describe('the escalation against the SQL contract', () => {
  it('maps every filter category to the report reason cm_filter_report uses, and only to a report reason', () => {
    const table = sqlReasonTable();
    expect(Object.keys(table).sort()).toEqual([...FILTER_CATEGORIES].sort());
    expect(FILTER_REPORT_REASON).toEqual(table);
    for (const r of Object.values(FILTER_REPORT_REASON)) expect(REPORT_REASONS).toContain(r);
  });

  it('files grooming plus contact as minor_risk, keeps the rule id in the snapshot and raises the P0 alert', async () => {
    const o = { site: 'kpop', spaceId: w.d.world.space.stay, authorId: w.uid('hanbyul'), surface: 'chat', text: 'the refused text', recentTexts: ['one'] } as const;
    expect(await escalateBlock(block('grooming', 'grooming_contact'), o)).toBe(true);
    const row = w.store.reports.at(-1)!;
    expect(row).toMatchObject({ reason: 'minor_risk', priority: 0, legal_hold: true, filter_category: 'grooming' });
    expect(row.snapshot).toMatchObject({ kind: 'escalation', rule: 'grooming_contact', text: 'the refused text', recent_texts: ['one'] });
    expect(alerts).toEqual([{ kind: 'p0', ref: `report:${row.id}` }]);
  });

  it('a rule id where the SQL wants a report reason is refused, as AM01 refuses it', () => {
    expect(() => w.store.rpc_cm_automod_escalate({
      p_site: 'kpop', p_space: null, p_author: w.uid('hanbyul'), p_category: 'grooming', p_reason: 'grooming_contact' as never, p_surface: 'chat', p_snapshot: {},
    })).toThrow(/body_invalid/);
  });
});
