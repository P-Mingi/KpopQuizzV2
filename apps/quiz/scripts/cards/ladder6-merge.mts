// Bunnyverse Cards, lot CARDS-LADDER-6 (phase 2b): merges the eye-review verdicts (~/kpq-o1/notes/cards-ladder6/verdicts, out of git, read only) with the
// screened files, applies the identity check to every OK file and writes out/ladder6/merged.json (git-ignored): per subject, the files that stay OK with their
// look, window, stage flag and parts, and the REPLACE ones with their reason. Prints the counts. No network.
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { identityOf, type Identity } from '../../src/lib/cards/ladder6';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../..');
const OUT = path.join(REPO, 'out/ladder6');
const VER = path.join(process.env.HOME!, 'kpq-o1/notes/cards-ladder6/verdicts');
const read = (f: string): any => JSON.parse(readFileSync(f, 'utf8'));
const ents = read(path.join(OUT, 'cards-entities-2026-12-10.json')) as Array<{ id: string; kind: string; name: string; group_id: string | null }>;
const labels = read(path.join(OUT, 'labels.json')) as Record<string, string[]>;
const index = read(path.join(OUT, 'sheets/index.json')) as Array<{ n: number; entity: string }>;
const sheetEntity = new Map(index.map((s) => [`${String(s.n).padStart(3, '0')}-${s.entity.split(':')[1]}`, s.entity]));

// the verdicts: part-1 to part-3, then the ORCH overrides win (a "confirm" entry keeps the reviewer's verdict)
const verdicts = new Map<string, any>();
for (const p of ['part-1', 'part-2', 'part-3']) for (const [k, v] of Object.entries<any>(read(path.join(VER, `${p}.json`)))) if (!k.startsWith('_')) verdicts.set(k, v);
const overrides = read(path.join(VER, 'orch-overrides.json'));
for (const [k, v] of Object.entries<any>(overrides)) if (!k.startsWith('_') && !v.confirm) verdicts.set(k, v);

const confirmed = new Set(Object.entries<any>(overrides).filter(([, v]) => v.confirm).map(([k]) => k.split('@')[0]!));
const slugOf = (id: string): string => id.replace(/^(idol|group):/, '').replace(/:/g, '-');
const shown = new Map<string, Map<string, any>>(); // entity -> key -> file
for (const e of ents) {
  let s: any;
  try { s = read(path.join(OUT, 'screened', `${e.id.replace(':', '-')}.json`)); } catch { continue; }
  const raw = new Map<string, any>(((read(path.join(OUT, 'files', `${e.id.replace(':', '-')}.json`)).files ?? []) as any[]).map((r) => [r.title, r]));
  const m = new Map<string, any>();
  for (const f of [...(s.picks ?? []), ...(s.reserve ?? [])]) m.set(f.key, { ...f, desc: raw.get(f.title)?.desc ?? f.desc ?? '', cats: raw.get(f.title)?.cats ?? [] });
  shown.set(e.id, m);
}
const namesOf = (id: string): string[] => labels[id] ?? [];
const othersOf = (e: { id: string; group_id: string | null }): string[] =>
  ents.filter((o) => o.kind === 'idol' && o.id !== e.id && o.group_id === e.group_id && e.group_id).flatMap((o) => namesOf(o.id));

interface Out { entity: string; key: string; sheet: string; v: string; look?: number; fx?: number; fy?: number; stage?: boolean; parts?: number | null; note?: string; reason?: string; identity: Identity; file: any }
const merged: Record<string, Out[]> = {};
const counts = { cells: 0, ok: 0, replace: 0, identityOthers: 0, identityNone: 0, withOthersKept: 0, withOthersDropped: 0, namedOk: 0 };
const ONE = /\b(one person|single|alone|solo|only him|only her|only the subject)\b/i;
for (const [k, v] of verdicts) {
  counts.cells++;
  const [key] = k.split('@') as [string];
  const sheet = v.sheet as string;
  const entity = sheetEntity.get(sheet) ?? sheetEntity.get(sheet.replace(/-[a-z]$/, ''));
  if (!entity) throw new Error(`no entity for sheet ${sheet}`);
  const file = shown.get(entity)?.get(key);
  if (!file) throw new Error(`no file ${key} for ${entity}`);
  const e = ents.find((x) => x.id === entity)!;
  const o: Out = { entity, key, sheet, v: v.v, ...(v.v === 'OK' ? { look: v.look, fx: v.fx, fy: v.fy, stage: v.stage === true, parts: v.parts ?? null, note: v.note } : { reason: v.reason }), identity: 'named', file };
  if (v.v === 'OK') {
    counts.ok++;
    if (e.kind === 'idol') {
      o.identity = identityOf(file, namesOf(entity), othersOf(e));
      if (o.identity === 'others') { o.v = 'REPLACE'; o.reason = 'not the subject: the file names another person of the group'; counts.identityOthers++; }
      else if (o.identity === 'none') { o.v = 'REPLACE'; o.reason = 'the subject is not named in the title, description or categories'; counts.identityNone++; }
      else if (o.identity === 'named-with-others') {
        if (ONE.test(String(v.note ?? '')) || confirmed.has(key)) counts.withOthersKept++;
        else { o.v = 'REPLACE'; o.reason = 'the file names other people as well and the review does not say the window shows one person'; counts.withOthersDropped++; }
      } else counts.namedOk++;
    }
  } else counts.replace++;
  (merged[entity] ??= []).push(o);
}
writeFileSync(path.join(OUT, 'merged.json'), JSON.stringify(merged));
const okAfter = Object.values(merged).flat().filter((x) => x.v === 'OK').length;
console.log(JSON.stringify({ ...counts, okAfterIdentity: okAfter }));

// the filter rerun on every candidate of the cache: how many files passed before the identity check and are refused now
const rerun = { idolSubjects: 0, candidates: 0, others: 0, none: 0, named: 0, withOthers: 0, shownBefore: 0, shownRefused: 0 };
for (const e of ents) {
  if (e.kind !== 'idol') continue;
  let s: any, raw: any;
  try { s = read(path.join(OUT, 'screened', `${e.id.replace(':', '-')}.json`)); raw = read(path.join(OUT, 'files', `${e.id.replace(':', '-')}.json`)); } catch { continue; }
  rerun.idolSubjects++;
  const by = new Map<string, any>((raw.files as any[]).map((r) => [r.title, r]));
  const shownKeys = new Set([...(s.picks ?? []), ...(s.reserve ?? [])].map((p: any) => p.key));
  for (const r of raw.files as any[]) {
    rerun.candidates++;
    const id = identityOf({ title: r.title, desc: r.desc ?? '', cats: r.cats ?? [] }, namesOf(e.id), othersOf(e));
    if (id === 'others') rerun.others++; else if (id === 'none') rerun.none++; else if (id === 'named') rerun.named++; else rerun.withOthers++;
  }
  for (const p of [...(s.picks ?? []), ...(s.reserve ?? [])]) {
    rerun.shownBefore++;
    const r = by.get(p.title);
    const id = identityOf({ title: p.title, desc: r?.desc ?? '', cats: r?.cats ?? [] }, namesOf(e.id), othersOf(e));
    if (id === 'others' || id === 'none') rerun.shownRefused++;
  }
}
console.log(JSON.stringify(rerun));
