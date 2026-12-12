/**
 * SEO-2B, A4-04: writes lib/seo/hub-intro-facts.json, the debut year, agency and kind of every act of the generations file that its
 * Wikipedia side (the generations file) and its Wikidata item agree on (lib/seo/hub-intro-facts.ts). Not a gate; it reads public data only.
 *
 *   npx tsx src/lib/seo/hub-intro-facts.cli.ts            # print the differences, write nothing
 *   npx tsx src/lib/seo/hub-intro-facts.cli.ts --write    # rewrite hub-intro-facts.json
 *
 * The Wikidata ids come from the generations file (written by scripts/wikidata-group-generations.mts), never typed. Requests go to the
 * public Wikidata API, one a second, with a generic User-Agent and nothing about the person running the script.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { agreeFacts } from './hub-intro-facts';

import type { IntroFacts, WikidataAct } from './hub-intro-facts';

const UA = 'KpopQuizSeoLane/1.0 (editorial research)';
const GEN = fileURLToPath(new URL('../generations/group-generations.json', import.meta.url));
const OUT = fileURLToPath(new URL('./hub-intro-facts.json', import.meta.url));

interface GenRow { name: string; debutYear: number; agency: string | null; wikipedia: string; wikidata: string }
type Snak = { mainsnak?: { datavalue?: { value?: unknown } }; rank?: string };
type Entity = { claims?: Record<string, Snak[]>; labels?: { en?: { value: string } }; aliases?: { en?: Array<{ value: string }> } };

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

async function entities(ids: readonly string[], props: string): Promise<Record<string, Entity>> {
  const out: Record<string, Entity> = {};
  for (let i = 0; i < ids.length; i += 50) {
    const url = `https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${ids.slice(i, i + 50).join('|')}&props=${props}&languages=en&format=json`;
    const res = await fetch(url, { headers: { 'User-Agent': UA } });
    if (!res.ok) throw new Error(`Wikidata answered ${res.status}`);
    Object.assign(out, ((await res.json()) as { entities: Record<string, Entity> }).entities);
    await sleep(1100);
  }
  return out;
}

const live = (e: Entity, p: string): Snak[] => (e.claims?.[p] ?? []).filter((c) => c.rank !== 'deprecated');
const itemIds = (e: Entity, p: string): string[] => live(e, p).map((c) => (c.mainsnak?.datavalue?.value as { id?: string } | undefined)?.id).filter((x): x is string => !!x);
const years = (e: Entity, p: string): number[] => live(e, p)
  .map((c) => (c.mainsnak?.datavalue?.value as { time?: string } | undefined)?.time)
  .map((t) => (t ? Number(t.slice(1, 5)) : NaN))
  .filter((y) => Number.isFinite(y));

async function main(): Promise<void> {
  const write = process.argv.includes('--write');
  const gen = (JSON.parse(readFileSync(GEN, 'utf8')) as { groups: Record<string, GenRow> }).groups;
  const acts = await entities(Object.values(gen).map((g) => g.wikidata), 'claims');
  const linked = [...new Set(Object.values(acts).flatMap((e) => [...itemIds(e, 'P31'), ...itemIds(e, 'P264')]))];
  const names = await entities(linked, 'labels|aliases');
  const label = (id: string): { label: string; aliases: string[] } => ({
    label: names[id]?.labels?.en?.value ?? id,
    aliases: (names[id]?.aliases?.en ?? []).map((a) => a.value),
  });
  const groups: Record<string, IntroFacts> = {};
  for (const [slug, g] of Object.entries(gen)) {
    const e = acts[g.wikidata];
    if (!e) { console.error(`${slug}: no Wikidata item ${g.wikidata}`); continue; }
    const wd: WikidataAct = {
      instanceOf: itemIds(e, 'P31').map((id) => label(id).label),
      years: [...years(e, 'P571'), ...years(e, 'P2031')],
      labels: itemIds(e, 'P264').map(label),
    };
    const f = agreeFacts(g, wd);
    groups[slug] = f;
    if (f.debutYear === null) console.error(`${slug}: debut ${g.debutYear} (Wikipedia) not in Wikidata years ${wd.years.join(', ') || 'none'}: left out`);
    if (g.agency && f.agency === null) console.error(`${slug}: agency "${g.agency}" (Wikipedia) not among Wikidata labels ${wd.labels.map((l) => l.label).join('; ') || 'none'}: left out`);
  }
  const doc = {
    version: 1,
    checked: new Date().toISOString().slice(0, 10),
    about: 'Written by src/lib/seo/hub-intro-facts.cli.ts (SEO-2B, A4-04), never typed: the debut year, agency and kind of each act that its Wikipedia article (the generations file) and its Wikidata item agree on. A field that the two do not both give is null and the hub says nothing about it.',
    groups,
  };
  if (write) writeFileSync(OUT, `${JSON.stringify(doc, null, 2)}\n`);
  console.error(`${Object.keys(groups).length} acts${write ? `, written to ${OUT}` : ' (dry run)'}`);
}

main().catch((err: unknown) => { console.error(err); process.exit(1); });
