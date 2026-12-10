// Bunnyverse Cards, lot CARDS-LADDER-6 (identity check, 2026-12-11): the NAMES of the subjects from Wikidata (labels and aliases in English, Korean and
// Japanese), 50 items a request, one request a second. Names only: no date, no age. Writes out/ladder6/labels.json (git-ignored): { entity id: [names] }.
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { wd } from './ladder6-wd.mts';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../..');
const OUT = path.join(REPO, 'out/ladder6');
const ents = JSON.parse(readFileSync(path.join(OUT, 'cards-entities-2026-12-10.json'), 'utf8')) as Array<{ id: string; kind: string; name: string; qid: string | null }>;
const groupsWd = JSON.parse(readFileSync(path.join(process.env.HOME!, 'kpq-o1/archive/launch-prep-2026-11/refill/refill/groups-wd.json'), 'utf8'));
const qidOf = (e: { id: string; kind: string; qid: string | null }): string | null => e.qid ?? (e.kind === 'group' ? (groupsWd[e.id.split(':')[1]!]?.item ?? groupsWd[e.id]?.item ?? null) : null);
const todo = ents.map((e) => ({ e, q: qidOf(e) })).filter((x) => x.q);
const out: Record<string, string[]> = {};
for (const e of ents) out[e.id] = [e.name];
for (let i = 0; i < todo.length; i += 50) {
  const chunk = todo.slice(i, i + 50);
  const j = await wd({ action: 'wbgetentities', ids: chunk.map((x) => x.q).join('|'), props: 'labels|aliases', languages: 'en|ko|ja' });
  for (const x of chunk) {
    const it = j.entities?.[x.q!];
    const names = [
      ...Object.values<{ value: string }>(it?.labels ?? {}).map((l) => l.value),
      ...Object.values<Array<{ value: string }>>(it?.aliases ?? {}).flat().map((a) => a.value),
    ];
    out[x.e.id] = [...new Set([x.e.name, ...names])];
  }
}
writeFileSync(path.join(OUT, 'labels.json'), JSON.stringify(out));
console.log(`labels for ${Object.keys(out).length} subjects (${todo.length} read from Wikidata)`);
