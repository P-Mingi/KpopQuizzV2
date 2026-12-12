// CARDS-UPGRADE-1 lane G: runs the economy simulation and writes docs/design/cards/upgrade-1/sim/out.txt and out.json.
//
//   ../../node_modules/.bin/tsx scripts/cards/upgrade-1-sim/run.mts [--seed N] [--players N] [--sens N] [--out <dir>]
//
// Same seed, same output, byte for byte: no clock, no timing, no network, no environment read. Defaults: seed 20261209, 240 players per group size for
// the baseline, 60 for each sensitivity run.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { CAP, SHARD_PACK_COST } from '../../../src/lib/cards/rules';
import { KC } from '../../../src/lib/kpopcards/contract';
import {
  COPY_SHARDS, CRAFT_PRICES, DUP_BIAS_RULE, FULL_ART_GUARANTEE_PACKS, INVITE, MY_GROUP, WAIT_GAME, WELCOME_GIFTS,
} from '../../../src/lib/kpopcards/upgrade-contract';
import {
  ASSUMPTIONS, ASSUMPTION_KEYS, CATALOG_COUNTS, CHECKPOINTS, LEVELS, POLICY, RANGE_LABELS, RARITY_ORDER, SHAPE,
  behaviourAt, behaviourWith, buildCatalog, ladderCounts, runScenario,
} from './sim-core';

import type { Behaviour, FinishStat, ScenarioResult, Stat } from './sim-core';

const here = dirname(fileURLToPath(import.meta.url));
const arg = (name: string, d: string): string => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] !== undefined ? (process.argv[i + 1] as string) : d;
};
const SEED = Number(arg('seed', '20261209'));
const PLAYERS = Number(arg('players', '240'));
const SENS = Number(arg('sens', '60'));
const OUT = resolve(arg('out', resolve(here, '../../../../../docs/design/cards/upgrade-1/sim')));

/* ------------------------------------------------------------------ formatting (fixed decimals, no locale) */

const f0 = (x: number): string => (Number.isFinite(x) ? String(Math.round(x)) : 'n/a');
const f1 = (x: number): string => (Number.isFinite(x) ? (Math.round(x * 10) / 10).toFixed(1) : 'n/a');
const pct = (x: number): string => (Number.isFinite(x) ? `${(Math.round(x * 1000) / 10).toFixed(1)}%` : 'n/a');
const pad = (s: string, w: number): string => (s.length >= w ? s : s + ' '.repeat(w - s.length));
const lpad = (s: string, w: number): string => (s.length >= w ? s : ' '.repeat(w - s.length) + s);
const med = (s: Stat, f: (x: number) => string = f0): string => f(s.p50);
const range = (s: Stat, f: (x: number) => string = f0): string => `${f(s.p50)} (${f(s.p10)}-${f(s.p90)})`;
const fin = (x: FinishStat, pick: 'packs' | 'playedDays' | 'calendarDays'): string => {
  const s = x[pick];
  if (!s) return `none (0% done)`;
  return `${range(s)}${x.done < 1 ? ` ${pct(x.done)} done` : ''}`;
};

const lines: string[] = [];
const out = (s = ''): void => { lines.push(s); };
const table = (head: string[], rows: string[][], widths?: number[]): void => {
  const w = widths ?? head.map((h, i) => Math.max(h.length, ...rows.map((r) => (r[i] ?? '').length)));
  out(head.map((h, i) => (i === 0 ? pad(h, w[i] as number) : lpad(h, w[i] as number))).join('  '));
  out(w.map((x) => '-'.repeat(x)).join('  '));
  for (const r of rows) out(r.map((c, i) => (i === 0 ? pad(c, w[i] as number) : lpad(c, w[i] as number))).join('  '));
};

/* ------------------------------------------------------------------ the runs */

const cat = buildCatalog();
const mid = behaviourAt('mid');
const baseline = runScenario(cat, { name: 'baseline (all mid)', behaviour: mid, players: PLAYERS, seed: SEED });
const results: ScenarioResult[] = [baseline];

const sens: Array<{ key: string; level: string; r: ScenarioResult }> = [];
let k = 1;
for (const key of ASSUMPTION_KEYS) {
  for (const level of ['low', 'high'] as const) {
    const b = behaviourWith(mid, key, level);
    const r = runScenario(cat, { name: `${key} ${level} (${ASSUMPTIONS[key][level]})`, behaviour: b, players: SENS, seed: SEED + 100 * k++ });
    sens.push({ key, level, r });
    results.push(r);
  }
}
const allLow = runScenario(cat, { name: 'all low', behaviour: behaviourAt('low'), players: PLAYERS, seed: SEED + 7001 });
const allHigh = runScenario(cat, { name: 'all high', behaviour: behaviourAt('high'), players: PLAYERS, seed: SEED + 7002 });
results.push(allLow, allHigh);

// Controls: what each rule of the upgrade changes, all other things as in the baseline.
const noCraft = runScenario(cat, { name: 'control: never crafts', behaviour: mid, players: PLAYERS, seed: SEED + 8001, craft: false });
const oldBias = runScenario(cat, { name: 'control: bias 0.35 from pack 1 (before the upgrade)', behaviour: mid, players: SENS, seed: SEED + 8002, biasFreeThrough: 0 });
const noFa = runScenario(cat, { name: 'control: no Full Art guarantee', behaviour: mid, players: SENS, seed: SEED + 8003, faEvery: 1_000_000 });
const faAt50 = runScenario(cat, { name: 'control: Full Art guarantee at 50 packs (NOT the contract, a what-if)', behaviour: mid, players: SENS, seed: SEED + 8004, faEvery: 50 });
results.push(noCraft, oldBias, noFa, faAt50);

/* ------------------------------------------------------------------ the text */

out('KpopCards CARDS-UPGRADE-1, lane G: economy simulation');
out('========================================================');
out(`seed ${SEED}; ${PLAYERS} players per group size (x2 sizes) for the baseline and the two extremes; ${SENS} per group size for each sensitivity run and control.`);
out('A median is written "p50 (p10-p90)" over the players. Same seed, same file, byte for byte. No rule, price or contract value is changed here.');
out();
out('1. What is real and what is assumed');
out('-------------------------------------');
out('Real (read from the code, never retyped):');
out(`  draw           planKcPack + resolvePlan + applyDupBias (lib/kpopcards/draw.ts), rarity odds and subject pick of lib/cards/rules.ts (drawOne, no event cards: uniform subject)`);
out(`  golden pack    every ${KC.GOLDEN_EVERY}th pack, Gold guarantee after ${KC.GOLD_BY_PACK - 1} packs without Gold or Full Art, stack ${CAP}, a timer pack every ${KC.PERIOD_MIN} min, at most ${KC.TIMER_PER_DAY} a day`);
out(`  bias           0 up to pack ${DUP_BIAS_RULE.freeThroughPack}, then ${DUP_BIAS_RULE.after} (decision 2; golden and guarantee 5th cards exempt)`);
out(`  craft prices   ${RARITY_ORDER.map((r) => `${r} ${CRAFT_PRICES[r]}`).join(', ')} (free shards only; a shard pack is ${SHARD_PACK_COST})`);
out(`  copy shards    ${RARITY_ORDER.map((r) => `${r} ${COPY_SHARDS[r]}`).join(', ')}, a copy converts at once (decision 7); copies of bound packs give kept shards`);
out(`  Full Art       the ${FULL_ART_GUARANTEE_PACKS}th pack since the last pack holding a Full Art gives one as its 5th card (pick: my group missing, else any missing, else any; the wish rule is off, the wishlist is empty)`);
out(`  ads            ${KC.AD_SHARDS} kept shards an ad, kept shards only open packs (a ${KC.SHARD_PACK}-shard pack is bound: its copies give kept shards)`);
out(`  group pack     one a played day, cards 2 and 4 from the group (110); pack of the day: a random group's cards; My group chosen on day ${POLICY.myGroupFromDay}`);
out(`  welcome week   ${WELCOME_GIFTS.map((g) => `d${g.day}:${g.packs}p${g.shards > 0 ? `+${g.shards}s` : ''}`).join(' ')}, one gift a played day`);
out(`  wait game      ${WAIT_GAME.roundsPerLocalDay} rounds a day, ${WAIT_GAME.rewardShards} free shards a win`);
out(`  invites        ${INVITE.rewardPacks} pack to the inviter per new player who opens a pack, at most ${INVITE.rewardCap}; starter goal pays ${MY_GROUP.starterRewardPacks} packs once`);
out('Assumed (the repo holds no catalog rows, the database does):');
const lc = ladderCounts();
out(`  catalog        ${cat.cards.length} cards in packs: ${RARITY_ORDER.map((r) => `${r} ${CATALOG_COUNTS[r]}`).join(', ')} (the live numbers of 2026-12-08 quoted by C3; the total is the one of REFILL.md)`);
out(`  shape          ${SHAPE.groups} groups with 2 cards an edition (halves), ${SHAPE.memberSizes.reduce((a, b) => a + b, 0)} group members, ${lc.idolsAt[0]! - SHAPE.memberSizes.reduce((a, b) => a + b, 0)} soloists; subjects reaching each rarity: groups ${lc.groupsAt.join('/')}, idols ${lc.idolsAt.join('/')}`);
out(`                 group sizes: 3 of 13, 10 of 5, 8 of 4, 9 of 3, 6 of 2 members. Editions are a ladder from Standard up, assigned by a fixed shuffle (seed ${SHAPE.seed}). Same shape as lib/kpopcards/simulation.test.ts (groups of 2 to 7 idols, halves), scaled to the live counts.`);
out(`  starter goal   the Standard of each member plus both halves of the group Standard (members + 2 cards); full set = every card of the group and its members`);
out(`  not modelled   weekly missions and set rewards (2 packs and 25 shards a week), the Kpopdle/Quiz of the day beyond the bonus packs, the wishlist, trading and the auction (paused), the one-time conversion (a new player holds no copies)`);
out(`  free shards    spent on crafts only: cheapest missing card of the group first, then of the catalog; never on shard packs. Kept shards (ads, bound copies) open bound packs as soon as they reach ${KC.SHARD_PACK}.`);
out(`  horizon        a player stops at ${POLICY.maxPacks} packs, or when the group full set is done and 500 packs are open`);
out();
out('Behaviour assumptions (each a named constant of sim-core.ts, one value changed at a time in section 5):');
table(
  ['constant', 'low', 'mid', 'high', 'meaning and reason'],
  ASSUMPTION_KEYS.map((key) => [key, String(ASSUMPTIONS[key].low), String(ASSUMPTIONS[key].mid), String(ASSUMPTIONS[key].high), `${ASSUMPTIONS[key].what}. ${ASSUMPTIONS[key].why}`]),
  [18, 5, 5, 5, 120],
);
out();
out(`Packs a played day at mid: ${Math.min(KC.TIMER_PER_DAY, mid.sessionsPerDay * KC.STACK_CAP)} stack + 1 daily + 1 group + ${mid.bonusPerDay} bonus + ${mid.adsPerDay} ad-paid (kept shards) = ${Math.min(KC.TIMER_PER_DAY, mid.sessionsPerDay * KC.STACK_CAP) + 2 + mid.bonusPerDay + mid.adsPerDay}, plus gifts and the packs the kept shards of copies buy.`);
out();

const cp = (r: ScenarioResult, n: number) => r.checkpoints[n]!;

out('2. The player at 6, 30, 100 and 500 packs (baseline, all mid)');
out('-------------------------------------------------------------');
table(
  ['at pack', ...CHECKPOINTS.map(String)],
  [
    ['players reaching it', ...CHECKPOINTS.map((n) => pct(cp(baseline, n).reached))],
    ['played day', ...CHECKPOINTS.map((n) => range(cp(baseline, n).days))],
    ['calendar days', ...CHECKPOINTS.map((n) => range(cp(baseline, n).calendar))],
    ['distinct cards (of 1050)', ...CHECKPOINTS.map((n) => range(cp(baseline, n).distinct))],
    ['  of them pulled', ...CHECKPOINTS.map((n) => range(cp(baseline, n).pulled))],
    ['  share of the binder', ...CHECKPOINTS.map((n) => pct(cp(baseline, n).distinct.p50 / cat.cards.length))],
    ['new cards, last 10 packs', ...CHECKPOINTS.map((n) => pct(cp(baseline, n).newShareLast10))],
    ['free shards earned', ...CHECKPOINTS.map((n) => range(cp(baseline, n).freeEarned))],
    ['kept shards earned', ...CHECKPOINTS.map((n) => range(cp(baseline, n).keptEarned))],
    ['free shards held', ...CHECKPOINTS.map((n) => range(cp(baseline, n).freeHeld))],
    ['crafts made', ...CHECKPOINTS.map((n) => range(cp(baseline, n).crafted))],
    ['crafts still affordable', ...CHECKPOINTS.map((n) => range(cp(baseline, n).affordable))],
    ['packs paid by ads (kept)', ...CHECKPOINTS.map((n) => pct(cp(baseline, n).adPackShare))],
  ],
);
out('"crafts made" are the policy crafts (the player crafts whenever a missing card of the group is affordable); "crafts still affordable" are further crafts the shards held could pay.');
out();
out('3. Time to finish a group (baseline, all mid)');
out('---------------------------------------------');
table(
  ['group', 'cards', 'goal', 'packs', 'played days', 'calendar days'],
  baseline.groups.flatMap((g) => [
    [`${g.size} members`, f0(g.groupCards.p50), `starter set (${g.starterCards} cards)`, fin(g.starter, 'packs'), fin(g.starter, 'playedDays'), fin(g.starter, 'calendarDays')],
    [`${g.size} members`, f0(g.groupCards.p50), 'full set, with crafts', fin(g.fullSet, 'packs'), fin(g.fullSet, 'playedDays'), fin(g.fullSet, 'calendarDays')],
  ]).concat(noCraft.groups.map((g) => [`${g.size} members`, f0(g.groupCards.p50), 'full set, never crafts', fin(g.fullSet, 'packs'), fin(g.fullSet, 'playedDays'), fin(g.fullSet, 'calendarDays')])),
);
out('The starter set counts both halves of the group Standard. Full set = every edition of every member and of the group, Full Art included. A player not done by the horizon is counted out of the median and shown as "x% done".');
out();
out('4. What the rules change (baseline)');
out('-------------------------------------');
table(
  ['pack range', 'cards that are new'],
  RANGE_LABELS.map((n, i) => [n, pct(baseline.newShareByRange[i] as number)]),
);
out(`Bias 0 holds to pack ${DUP_BIAS_RULE.freeThroughPack}; after it the new-card share falls. Control with the bias at ${DUP_BIAS_RULE.after} from pack 1 (the rule before the upgrade): ${RANGE_LABELS.map((n, i) => `${n} ${pct(oldBias.newShareByRange[i] as number)}`).join(', ')}.`);
out();
const fa = baseline.fullArt;
out(`Full Art, with the guarantee: ${pct(fa.firstBy100)} of players hold a Full Art by pack 100 (${pct(fa.naturalFirstBefore100)} got a natural one before pack 100, the rest got the guaranteed one at pack 100), ${pct(fa.firstBy500)} by pack 500; ${f1(fa.guaranteeFirePerPlayer)} guarantees fired per player over the run, ${pct(fa.guaranteeShareOfFullArt)} of all Full Art cards pulled; first Full Art at pack ${fa.firstFullArtPacks ? range(fa.firstFullArtPacks) : 'never'}.`);
out(`Without the guarantee: ${pct(noFa.fullArt.firstBy100)} hold a Full Art by pack 100, ${pct(noFa.fullArt.firstBy500)} by pack 500; first at pack ${noFa.fullArt.firstFullArtPacks ? range(noFa.fullArt.firstFullArtPacks) : 'never'}.`);
out();
table(
  ['control (mid)', 'distinct@100', 'distinct@500', 'free earned@500', 'crafts@500', 'starter 5', 'full set 5 (calendar d)'],
  [baseline, noCraft, oldBias, noFa, faAt50].map((r) => [
    r.name, med(cp(r, 100).distinct), med(cp(r, 500).distinct), med(cp(r, 500).freeEarned), med(cp(r, 500).crafted),
    r.groups[0]!.starter.packs ? `${f0(r.groups[0]!.starter.packs.p50)} packs` : 'none', r.groups[0]!.fullSet.calendarDays ? `${f0(r.groups[0]!.fullSet.calendarDays.p50)} (${pct(r.groups[0]!.fullSet.done)})` : `none (${pct(r.groups[0]!.fullSet.done)})`,
  ]),
);
out('The baseline and never-crafts rows run the full player count, the other controls run the sensitivity count: small gaps are noise.');
out();

out('5. Sensitivity: one assumption at a time, the others at mid');
out('------------------------------------------------------------');
const row = (r: ScenarioResult): string[] => [
  r.name, med(cp(r, 30).distinct), med(cp(r, 100).distinct), med(cp(r, 500).distinct), med(cp(r, 500).freeEarned), med(cp(r, 500).crafted),
  med(cp(r, 500).calendar), fin(r.groups[0]!.starter, 'calendarDays'), fin(r.groups[0]!.fullSet, 'calendarDays'), fin(r.groups[1]!.fullSet, 'calendarDays'),
];
table(
  ['run', 'dist@30', 'dist@100', 'dist@500', 'free sh@500', 'crafts@500', 'days to 500', 'starter 5 (cal d)', 'full set 5 (cal d)', 'full set 13 (cal d)'],
  [baseline, ...sens.map((s) => s.r), allLow, allHigh].map(row),
);
out('Days are calendar days at the run\'s own days-a-week. Medians over the players that finished.');
out();

out('6. Numbers to read twice (computed from the runs above, nothing is changed)');
out('---------------------------------------------------------------------------');
const late = (r: ScenarioResult): number => (cp(r, 500).freeEarned.p50 - cp(r, 100).freeEarned.p50) / 400;
const fullArtPacks = CRAFT_PRICES.L / late(baseline);
out(`a) Free shards a pack late (packs 101 to 500, baseline): ${f1(late(baseline))}. A Full Art craft (${CRAFT_PRICES.L}) is ${f0(fullArtPacks)} packs of shards; the guarantee gives one every ${FULL_ART_GUARANTEE_PACKS} packs at most.`);
const fullSet5 = baseline.groups[0]!.fullSet;
const fullSet13 = baseline.groups[1]!.fullSet;
out(`b) Group of 5, full set with crafts: ${fin(fullSet5, 'calendarDays')} calendar days (${fin(fullSet5, 'packs')} packs). Group of 13: ${fin(fullSet13, 'calendarDays')} calendar days (${fin(fullSet13, 'packs')} packs).`);
out(`c) All-high player: starter set of 5 in ${fin(allHigh.groups[0]!.starter, 'calendarDays')} calendar days, full set of 5 in ${fin(allHigh.groups[0]!.fullSet, 'calendarDays')}, of 13 in ${fin(allHigh.groups[1]!.fullSet, 'calendarDays')}.`);
out(`d) All-low player: 6 packs on day ${med(cp(allLow, 6).days)}, 30 packs on day ${med(cp(allLow, 30).days)}, 100 packs on day ${med(cp(allLow, 100).days)} (calendar ${med(cp(allLow, 100).calendar)}); distinct at 100 packs ${med(cp(allLow, 100).distinct)}.`);
out(`e) Share of the binder at 500 packs: baseline ${pct(cp(baseline, 500).distinct.p50 / cat.cards.length)}, all low ${pct(cp(allLow, 500).distinct.p50 / cat.cards.length)}, all high ${pct(cp(allHigh, 500).distinct.p50 / cat.cards.length)}.`);
out(`f) Welcome week gives ${WELCOME_GIFTS.reduce((a, g) => a + g.packs, 0)} packs and ${WELCOME_GIFTS.reduce((a, g) => a + g.shards, 0)} free shards in 7 played days: ${f0(WELCOME_GIFTS.reduce((a, g) => a + g.shards, 0) / CRAFT_PRICES.C)} Standard crafts of shards.`);
out(`g) Ads at the cap (3 a day): ${pct(cp(allHigh, 500).adPackShare)} of the packs of the all-high player are paid by kept shards (ads and the copies of bound packs).`);
out(`h) Wait game at the cap and 80% right: ${f0(WAIT_GAME.roundsPerLocalDay * 0.8 * WAIT_GAME.rewardShards)} free shards a day, ${f1((WAIT_GAME.roundsPerLocalDay * 0.8 * WAIT_GAME.rewardShards) / CRAFT_PRICES.C)} of a Standard craft a day.`);
out();

const text = lines.join('\n') + '\n';
mkdirSync(OUT, { recursive: true });
writeFileSync(resolve(OUT, 'out.txt'), text);
writeFileSync(
  resolve(OUT, 'out.json'),
  JSON.stringify(
    {
      seed: SEED, playersBaseline: PLAYERS, playersSensitivity: SENS,
      catalog: { counts: CATALOG_COUNTS, cards: cat.cards.length, shape: SHAPE },
      assumptions: ASSUMPTIONS, levels: LEVELS, policy: POLICY,
      behaviourMid: mid satisfies Behaviour,
      results,
    },
    (_k, v: unknown) => (typeof v === 'number' && !Number.isFinite(v) ? null : typeof v === 'number' ? Math.round(v * 10000) / 10000 : v),
    1,
  ) + '\n',
);
process.stdout.write(text);
