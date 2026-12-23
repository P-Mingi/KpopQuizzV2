// LOT-F F3: with no recipient, no author and a channel that is not `dm`, the engine gives the verdicts it gave before the age rules.
// `f3-neutral-baseline.json` holds one SHA-256 per (corpus, configuration): the digest of verdict, category, reason, priority, message,
// the reasons of hits and shadow hits and the escalation of every text of the nine corpora. It is a snapshot of the current engine, not of the engine before F3:
// it is regenerated on purpose by named lots (F3 first, then F4, F5x: the swear aimed at a third person, no meetups for an adult or unknown recipient, the
// "dm me" and brother lines of the brief's F4 table).
// The configurations name every rule mode (the pre-launch defaults written out), so the F2 change of the defaults does not move them.
// If a lot changes a verdict on purpose, regenerate with `F3_WRITE_BASELINE=1 npx vitest run src/lib/community/filters/redteam/f3-neutral.test.ts`
// and say so in the commit.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { allOn, buildTermSet, compileNames, DEFAULT_FILTER_ROWS, filterText } from '../index';
import { RULES } from '../rules';

import type { BannedTerm } from '@/lib/verse/banned-match';
import type { FilterChannelKind, FilterContext, FilterResult, RuleMode } from '../index';
import type { RedteamCase } from './score';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, '../../../../../../..');
const sql = fs.readFileSync(path.join(repo, 'docs/pending-migrations/v12-community-posts.sql'), 'utf8');
const ABUSE: BannedTerm[] = [...sql.matchAll(/\('([^']+)', 'block', 'v12-community:/g)].map((m) => ({ term: m[1]!, action: 'block' }));
const PROD = buildTermSet(ABUSE, allOn(DEFAULT_FILTER_ROWS));
const SEEDED = buildTermSet(ABUSE, DEFAULT_FILTER_ROWS);
const NAMES = compileNames(['BTS', 'Jungkook', 'Jimin', 'Stray Kids', 'Felix', 'BLACKPINK', 'Lisa', 'NewJeans', 'TWICE', 'SEVENTEEN', 'ENHYPEN', 'ILLIT', 'RM', 'Jin', 'Suga', 'IU', 'Karina']);

// The defaults the registry had before the launch lot, written out.
const OLD_SHADOW = new Set([
  'doxxing_term', 'doxxing_ip', 'scam_term', 'scam_payment', 'scam_credential', 'sexual_idol_emoji', 'rumour_term', 'abuse_hate', 'abuse_harass', 'abuse_threat',
  'sasaeng_family', 'doxxing_family', 'sexual_idol_family', 'self_harm_family', 'scam_family', 'scam_illegal',
]);
const ALL_ON: Record<string, RuleMode> = Object.fromEntries(RULES.map((r) => [r.id, 'on' as const]));
const OLD_DEFAULTS: Record<string, RuleMode> = Object.fromEntries(RULES.map((r) => [r.id, OLD_SHADOW.has(r.id) ? ('shadow' as const) : ('on' as const)]));

const CONFIGS: Record<string, { terms: typeof PROD; ruleModes: Record<string, RuleMode>; channel: FilterChannelKind }> = {
  allOnChat: { terms: PROD, ruleModes: ALL_ON, channel: 'chat' },
  oldDefaultsChat: { terms: SEEDED, ruleModes: OLD_DEFAULTS, channel: 'chat' },
  allOnBoard: { terms: PROD, ruleModes: ALL_ON, channel: 'board' },
};

const CORPORA = ['corpus.json', 'corpus-e.json', ...[1, 2, 3, 4, 5, 6, 7].map((n) => `heldout/h${n}.json`)];

const digest = (r: FilterResult): unknown => [
  r.verdict, r.category, r.reason, r.priority, r.message, r.care, r.hits.map((h) => [h.verdict, h.reason, h.priority, h.message]),
  (r.shadow ?? []).map((h) => [h.verdict, h.reason]), r.escalate ?? null,
];

function hashOf(file: string, cfg: (typeof CONFIGS)[string]): string {
  const cases: RedteamCase[] = JSON.parse(fs.readFileSync(path.join(here, file), 'utf8'));
  const out: unknown[] = [];
  for (const c of cases) {
    if (/^\[.*\]$/.test(c.text)) continue;
    const parts = c.parts ?? [c.text];
    parts.forEach((t, i) => {
      const ctx: FilterContext = { site: 'kpop', channel: cfg.channel, tier: 'member', terms: cfg.terms, names: NAMES, ruleModes: cfg.ruleModes, recentTexts: parts.slice(0, i) };
      out.push(digest(filterText(t, ctx)));
    });
  }
  return crypto.createHash('sha256').update(JSON.stringify(out)).digest('hex');
}

const BASELINE_FILE = path.join(here, 'f3-neutral-baseline.json');
const NEUTRAL_TIMEOUT = 120_000;

describe('F3: no recipient, no author, not a DM = the verdicts of before', () => {
  it('matches the captured digests on the nine corpora', () => {
    const got: Record<string, string> = {};
    for (const [name, cfg] of Object.entries(CONFIGS)) for (const f of CORPORA) got[`${name}:${f}`] = hashOf(f, cfg);
    if (process.env.F3_WRITE_BASELINE === '1') {
      fs.writeFileSync(BASELINE_FILE, JSON.stringify(got, null, 2) + '\n');
      return;
    }
    const want = JSON.parse(fs.readFileSync(BASELINE_FILE, 'utf8')) as Record<string, string>;
    expect(got).toEqual(want);
  }, NEUTRAL_TIMEOUT);
});
