// AUTOMOD-1 piece 1 (CMB): every reason the engine emits is a rule of the registry, every rule that AUTOMOD-1 adds starts in shadow, and the
// mean time of a filterText over the red team corpus stays small.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { allOn, buildTermSet, compileNames, DEFAULT_FILTER_ROWS, filterText } from './index';
import { ENGINE_VERSION, ruleDef, RULES, ruleMode } from './rules';
import { ALL_RULES_ON } from './rules';

import type { RedteamCase } from './redteam/score';

const here = path.dirname(fileURLToPath(import.meta.url));
const CORPUS: RedteamCase[] = JSON.parse(fs.readFileSync(path.join(here, 'redteam/corpus.json'), 'utf8'));
const NAMES = compileNames(['BTS', 'Jungkook', 'Jimin', 'Felix', 'Stray Kids', 'Lisa', 'Jennie', 'RM', 'Hyunjin', '정국', '지민']);
const TERMS = buildTermSet([{ term: 'kys', action: 'block' }], allOn(DEFAULT_FILTER_ROWS));
const SEEDED = buildTermSet([{ term: 'kys', action: 'block' }], DEFAULT_FILTER_ROWS);

const texts = CORPUS.filter((c) => !/^\[.*\]$/.test(c.text)).flatMap((c) => c.parts ?? [c.text]);
// The two tests below run filterText over the whole corpus. Measured on #279: about 2 s on the Mac, 5.5 to 6.8 s on a GitHub runner
// (mean 4.67 ms a call there), over the 5 s default. 30 s is the time budget only: the assertion is mean < 4 ms (AUTOMOD-PERF tightened it from 5).
// AUTOMOD-PERF (before any community flag) makes filterText fast enough on CI.
const CORPUS_TIMEOUT = 30_000;

describe('the rule registry', () => {
  it('lists each reason once', () => {
    expect(new Set(RULES.map((r) => r.id)).size).toBe(RULES.length);
  });
  it('every reason the engine emits over the whole corpus is in RULES (hits and shadow, all modes on and as seeded)', () => {
    const seen = new Set<string>();
    for (const [terms, ruleModes] of [[TERMS, ALL_RULES_ON], [SEEDED, undefined]] as const) {
      for (const t of texts) {
        const base = { site: 'kpop', channel: 'chat', tier: 'member', terms, names: NAMES, titles: ['Maniac', 'Run', 'Money'], recentTexts: [t] } as const;
        const r = filterText(t, ruleModes ? { ...base, ruleModes } : base);
        for (const h of [...r.hits, ...(r.shadow ?? [])]) seen.add(h.reason);
        if (r.escalate) seen.add(r.escalate.reason);
      }
    }
    expect(seen.size).toBeGreaterThan(15);
    expect([...seen].filter((id) => !ruleDef(id))).toEqual([]);
  }, CORPUS_TIMEOUT);
  it('grooming and contact rules start on (AM1-03)', () => {
    for (const id of ['grooming_term', 'grooming_age', 'grooming_place', 'grooming_alone', 'grooming_secret', 'grooming_photo', 'grooming_gift', 'grooming_meet', 'grooming_gap', 'grooming_repeat', 'grooming_contact', 'contact_handle_weak']) expect(ruleMode(id), id).toBe('on');
  });
  it('after the launch (LOT-F F2): the 15 rules of MODERATION-CONFIG 4 are on, rumour_term and the three spam shouting shapes are in shadow, the old ones are on', () => {
    const LAUNCHED = ['abuse_threat', 'abuse_hate', 'abuse_harass', 'self_harm_family', 'sexual_idol_family', 'sexual_idol_emoji', 'sasaeng_family', 'doxxing_family', 'doxxing_term', 'doxxing_ip', 'scam_family', 'scam_illegal', 'scam_credential', 'scam_payment', 'scam_term'];
    expect(LAUNCHED).toHaveLength(15);
    for (const id of LAUNCHED) {
      expect(ruleDef(id), id).toMatchObject({ defaultMode: 'on', version: 1 });
      expect(ruleMode(id), id).toBe('on');
    }
    for (const id of ['rumour_term', 'spam_caps', 'spam_run', 'spam_repeat']) {
      expect(ruleDef(id), id).toMatchObject({ defaultMode: 'shadow', version: 1 });
      expect(ruleMode(id)).toBe('shadow');
    }
    for (const id of ['abuse_term', 'sasaeng_near_name', 'private_life_near_name', 'self_harm_term', 'spam_links']) expect(ruleMode(id)).toBe('on');
    expect(ENGINE_VERSION).toBe('am1-1');
  });
  it('an override wins over the default', () => {
    expect(ruleMode('grooming_age', { grooming_age: 'on' })).toBe('on');
    expect(ruleMode('abuse_term', { abuse_term: 'off' })).toBe('off');
  });
});

describe('performance', () => {
  it('compiles the lists once: the mean time per filterText over the corpus is small', () => {
    const run = (): void => {
      for (const t of texts) filterText(t, { site: 'kpop', channel: 'chat', tier: 'member', terms: TERMS, names: NAMES, titles: ['Maniac'], ruleModes: ALL_RULES_ON });
    };
    run(); // compiles the lists
    const t0 = performance.now();
    for (let i = 0; i < 3; i++) run();
    const mean = (performance.now() - t0) / (3 * texts.length);
    console.info(`[perf] mean filterText over the corpus: ${mean.toFixed(3)} ms (${texts.length} texts, ${DEFAULT_FILTER_ROWS.length} rows)`);
    expect(mean).toBeLessThan(4);
  }, CORPUS_TIMEOUT);
});
