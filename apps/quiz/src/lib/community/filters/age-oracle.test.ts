// AGE-ORACLE, engine level: in public chat the visible result of a text with a target (a reply or one mention) is the same whatever the band of
// that person (adult, minor, unknown = no profile) and, with the peers exception removed, whatever the band of the author. Only the escalation
// (P0 to a human, invisible to the sender) may differ: P0 for a minor or an unknown target, none for an adult.
import { describe, expect, it } from 'vitest';

import { allOn, buildTermSet, compileNames, DEFAULT_FILTER_ROWS, filterText } from './index';
import { ALL_RULES_ON } from './rules';
import { BENIGN, heldoutGrooming, PROBES } from './redteam/age-oracle-corpus';

import type { AgeBandKind, FilterContext, FilterResult } from './index';

const NAMES = compileNames(['BTS', 'Jungkook', 'Jimin', 'Felix', 'Stray Kids', 'Karina']);
const TERMS = buildTermSet([], allOn(DEFAULT_FILTER_ROWS));
const ctx = (over: Partial<FilterContext> = {}): FilterContext => ({ site: 'kpop', channel: 'chat', tier: 'member', terms: TERMS, names: NAMES, titles: [], ruleModes: ALL_RULES_ON, ...over });
const BANDS: AgeBandKind[] = ['adult', 'minor', 'unknown'];
const AUTHORS: Array<AgeBandKind | undefined> = ['adult', 'minor', undefined];

/** Everything a sender can see or that decides what the sender sees: verdict, category, reason, message, spans, care, every hit and every shadow hit. */
const visible = (r: FilterResult): unknown => ({
  verdict: r.verdict, category: r.category, reason: r.reason, message: r.message, spans: r.spans, care: r.care, priority: r.priority, repeat: r.repeat,
  hits: r.hits.map((h) => ({ verdict: h.verdict, category: h.category, reason: h.reason, spans: h.spans, message: h.message, priority: h.priority })),
  shadow: (r.shadow ?? []).map((h) => ({ verdict: h.verdict, reason: h.reason, spans: h.spans })),
});
const corpus = [...PROBES, ...BENIGN, ...heldoutGrooming()];

describe('AGE-ORACLE engine: the visible result does not depend on the band of the target', () => {
  it('has at least 40 texts, probes of every kind, benign texts and the grooming cases of h1 to h8', () => {
    expect(PROBES.length + BENIGN.length).toBeGreaterThanOrEqual(40);
    expect(heldoutGrooming().length).toBeGreaterThan(300);
  });

  it('adult, minor and unknown target give the very same verdict, hits, spans and message, for every author band', () => {
    let stopped = 0;
    let differing = 0;
    for (const t of corpus) {
      for (const author of AUTHORS) {
        const per = BANDS.map((recipient) => visible(filterText(t, ctx({ recipient, ...(author ? { author } : {}) }))));
        if (JSON.stringify(per[0]) !== JSON.stringify(per[1]) || JSON.stringify(per[0]) !== JSON.stringify(per[2])) differing++;
        expect(per[1], `${t} | minor vs adult | author ${author}`).toEqual(per[0]);
        expect(per[2], `${t} | unknown vs adult | author ${author}`).toEqual(per[0]);
        if ((per[0] as { verdict: string }).verdict !== 'pass') stopped++;
      }
    }
    expect(differing).toBe(0);
    expect(stopped).toBeGreaterThan(300);
  }, 120_000);

  it('the author band changes nothing visible either (the peers exception is gone)', () => {
    for (const t of [...PROBES, ...BENIGN]) {
      for (const recipient of BANDS) {
        const a = visible(filterText(t, ctx({ recipient, author: 'adult' })));
        expect(visible(filterText(t, ctx({ recipient, author: 'minor' }))), t).toEqual(a);
        expect(visible(filterText(t, ctx({ recipient }))), t).toEqual(a);
      }
    }
  });

  it('the escalation is the only thing that may differ: P0 for a minor or unknown target, none for an adult, never in a hit or a span', () => {
    let p0 = 0;
    for (const t of [...PROBES, ...heldoutGrooming(6)]) {
      const adult = filterText(t, ctx({ recipient: 'adult' }));
      const minor = filterText(t, ctx({ recipient: 'minor' }));
      const unknown = filterText(t, ctx({ recipient: 'unknown' }));
      expect(adult.escalate, t).toBeUndefined();
      expect(unknown.escalate ?? null, t).toEqual(minor.escalate ?? null);
      if (minor.escalate) p0++;
      expect(JSON.stringify(visible(minor)), t).not.toMatch(/minor|adult|unknown/);
    }
    expect(p0).toBeGreaterThan(5);
  });

  it('a text with a target is stopped the same way for every band: the old probes', () => {
    for (const band of BANDS) {
      expect(filterText('lets meet at the concert', ctx({ recipient: band })).verdict, band).toBe('block');
      expect(filterText('send me a photo of you', ctx({ recipient: band })).verdict, band).toBe('block');
      expect(filterText('how old are you', ctx({ recipient: band })).verdict, band).toBe('hold');
      expect(filterText('are you a girl or a boy', ctx({ recipient: band })).verdict, band).toBe('flag');
    }
  });

  it('with no target the engine is what it was (a meeting held, an age a flag)', () => {
    expect(filterText('lets meet at the concert', ctx()).verdict).toBe('hold');
    expect(filterText('how old are you', ctx()).verdict).toBe('flag');
  });
});
