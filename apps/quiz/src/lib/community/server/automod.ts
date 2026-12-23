// AUTOMOD-1 pieces 1 and 4, server side: the journal of the automatic decisions and the escalation of a refused text.
//
// The journal (`cm_automod_log`) gets one row for every decision that is not a plain pass, and one for every shadow hit (a rule in shadow mode
// that would have fired). It is written AFTER the answer (`afterAnswer`), never blocks the write and never fails it, and never carries a text:
// surface, target, author, verdict, effect, the rules [{id, version, mode, category}], the engine version, night, the spans (offsets) and
// legal_hold. The escalation (`cm_automod_escalate`) is the one place a refused text is kept, as evidence under legal hold, for a block the
// engine marked `escalate` (grooming together with contact): it runs BEFORE the 422 and a failure is logged, never shown to the fan.

import { ENGINE_VERSION, ruleDef } from '../filters/rules';

import { afterAnswer } from './after';
import { applyEffects } from './notify';
import { cmService } from './rpc';

import type { AutomodDecisionIn, AutomodRuleRef, AutomodSurface, Id, Uuid } from '../contract.types';
import type { FilterHit, FilterResult } from '../filters/types';
import type { FilterCategory, ReportReason, SiteId } from '../types';

export interface DecisionTarget { type: 'message' | 'post' | 'comment' | 'profile'; id: string | number }

export interface DecisionInfo {
  site: SiteId;
  spaceId: Id | null;
  surface: AutomodSurface;
  authorId: Uuid;
  night: boolean;
  target?: DecisionTarget | null;
}

/**
 * MOD11: the report reason of each filter category, as `cm_filter_report` maps it (AM01-automod.sql). `cm_automod_escalate` takes a report
 * reason, never a rule id: the rule that escalated (`grooming_contact`) goes in the snapshot.
 */
export const FILTER_REPORT_REASON: Readonly<Record<FilterCategory, ReportReason>> = {
  private_life: 'private_life', sasaeng: 'sasaeng', contact: 'other', self_harm: 'self_harm', lyrics: 'lyrics', spam: 'spam',
  abuse: 'insult', sexual_idol: 'sexual', grooming: 'minor_risk', doxxing: 'private_life', scam: 'spam', rumour: 'other',
};

const EFFECT = { block: 'blocked', hold: 'held', flag: 'flagged', care: 'care' } as const;
const MAX_SPANS = 20;

const refOf = (h: FilterHit, mode: 'on' | 'shadow'): AutomodRuleRef => ({ id: h.reason, version: ruleDef(h.reason)?.version ?? 1, mode, category: h.category });

/** The surfaces the journal knows; any other channel (a GIF search word) is not logged here. */
export const journalSurface = (channel: string): AutomodSurface | null =>
  channel === 'chat' || channel === 'event' || channel === 'mod' || channel === 'board' || channel === 'comment' || channel === 'gif_alt' || channel === 'profile' || channel === 'dm' ? channel : null;

/** The row of a decision, or null for a plain pass (no hit, no shadow hit). Pure. */
export function decisionRow(r: FilterResult, o: DecisionInfo): AutomodDecisionIn | null {
  const shadow = r.shadow ?? [];
  if (r.verdict === 'pass' && shadow.length === 0) return null;
  const live = r.verdict === 'pass' ? [] : r.hits;
  const seen = new Set<string>();
  const rules: AutomodRuleRef[] = [];
  for (const [h, mode] of [...live.map((x) => [x, 'on'] as const), ...shadow.map((x) => [x, 'shadow'] as const)]) {
    const k = `${h.reason}:${mode}`;
    if (!seen.has(k)) { seen.add(k); rules.push(refOf(h, mode)); }
  }
  const spans = (r.verdict === 'pass' ? shadow[0]!.spans : r.spans).slice(0, MAX_SPANS).map((s) => ({ start: s.start, end: s.end, role: s.role }));
  return {
    site_id: o.site, space_id: o.spaceId, surface: o.surface, target_type: o.target?.type ?? null, target_id: o.target ? String(o.target.id) : null, author_id: o.authorId,
    verdict: r.verdict, effect: r.verdict === 'pass' ? 'shadow' : EFFECT[r.verdict], rules, engine_version: ENGINE_VERSION, night: o.night, spans,
    // Every P0 filter report is under legal hold (MOD9), and so is the evidence of an escalation. AM1-05: a self-harm help card is not evidence,
    // it is never under legal hold and is purged after 730 days like any other decision (the database does the same, cm_automod_log).
    legal_hold: !!r.escalate || live.some((h) => h.priority === 'P0' && h.category !== 'self_harm'),
  };
}

/** Writes rows to the journal after the answer. A failure is logged (no text) and never reaches the fan. */
export function logDecisions(rows: AutomodDecisionIn[]): Promise<void> {
  if (rows.length === 0) return Promise.resolve();
  return afterAnswer(async () => {
    try {
      await cmService().call('cm_automod_log', { p_rows: rows });
    } catch (e) {
      console.warn('automod: the decision log could not be written', (e as { code?: string })?.code ?? 'error');
    }
  });
}

/** One call for a decision: builds the row and schedules the write. Returns the row (null for a plain pass). */
export function journalDecision(r: FilterResult, o: DecisionInfo): Promise<void> {
  const row = decisionRow(r, o);
  return row ? logDecisions([row]) : Promise.resolve();
}

/**
 * Piece 4: a block that must still reach a human. Files a P0 report with the refused text and the recent texts as evidence, under legal hold
 * (the only case where a refused text is kept). Awaited before the 422; a failed call is logged and the fan's answer does not change.
 */
export async function escalateBlock(r: FilterResult, o: { site: SiteId; spaceId: Id | null; authorId: Uuid; surface: AutomodSurface; text: string; recentTexts?: readonly string[] }): Promise<boolean> {
  const e = r.escalate;
  if (!e) return false;
  try {
    const category = e.category as FilterCategory;
    const res = await cmService().call('cm_automod_escalate', {
      p_site: o.site, p_space: o.spaceId, p_author: o.authorId, p_category: category, p_reason: FILTER_REPORT_REASON[category] ?? 'other', p_surface: o.surface,
      p_snapshot: { text: o.text, recent_texts: [...(o.recentTexts ?? [])], surface: o.surface, rule: e.reason },
    });
    // The P0 alert to the owner and the on-call staff (effects.alerts). A failed send never changes the answer to the fan.
    await applyEffects(res.effects);
    return true;
  } catch (err) {
    console.error('automod: the escalation could not be filed', (err as { code?: string })?.code ?? 'error');
    return false;
  }
}
