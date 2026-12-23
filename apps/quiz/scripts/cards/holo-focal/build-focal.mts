// CARDS-C1b: the Holo face frame data. Reads the public catalog (GET /api/cards/catalog, saved to a file) and the faces measured on the 191 idol Holo
// files (faces.swift, macOS Vision, one JSON line per file), applies the rule of src/lib/cards/holo-focal.ts and writes
// docs/design/cards/data/holo-focal/focal.json. No network, no database.
//   tsx scripts/cards/holo-focal/build-focal.mts <catalog.json> <faces.jsonl> [out.json]
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { holoFocalOf } from '../../../src/lib/cards/holo-focal';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../../..');

interface Face { x: number; y: number; w: number; h: number; eyes?: [number, number] }
interface Line { file: string; faces: Face[] }
interface Card { num: string; kind: string; rarity: string; name: string; photo: { id: number } | null; image: { focalX: number; focalY: number; sourceUrl: string | null } | null }

/** A face Vision could not find, read by eye on the file (a hat, glasses and a microphone over the mouth). The card number only. */
export const MANUAL: Record<string, Face> = { 'BV1-1434': { x: 0.34, y: 0.07, w: 0.25, h: 0.1, eyes: [0.46, 0.095] } };
/** A move of 2 points or less on both axes is left out of the file (the photo is already framed). */
export const MIN_MOVE = 3;

export function buildRows(catalog: { cards: Card[] }, lines: Line[]): Array<Record<string, unknown>> {
  const faces = new Map(lines.map((l) => [l.file.replace(/\.png$/, ''), l.faces]));
  const rows: Array<Record<string, unknown>> = [];
  for (const c of catalog.cards.filter((x) => x.rarity === 'R' && x.kind === 'idol' && x.photo && x.image)) {
    const found = faces.get(c.num) ?? [];
    const flags: string[] = [];
    let face: Face | undefined = MANUAL[c.num];
    if (face) flags.push('by-eye');
    else {
      if (found.length !== 1) flags.push(`faces:${found.length}`);
      face = found.slice().sort((a, b) => b.w * b.h - a.w * a.h)[0];
    }
    if (!face) continue;
    if (face.w > 0.45) flags.push('big-face');
    const from = { fx: c.image!.focalX, fy: c.image!.focalY };
    const to = holoFocalOf(face);
    const move = Math.max(Math.abs(to.fx - from.fx), Math.abs(to.fy - from.fy));
    rows.push({ photo: c.photo!.id, num: c.num, name: c.name, from, to, face, flags, write: move >= MIN_MOVE });
  }
  return rows;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [catalogF, facesF, outF = path.join(REPO, 'docs/design/cards/data/holo-focal/focal.json')] = process.argv.slice(2);
  if (!catalogF || !facesF) throw new Error('usage: build-focal.mts <catalog.json> <faces.jsonl> [out.json]');
  const catalog = JSON.parse(readFileSync(catalogF, 'utf8')) as { generatedAt: string; cards: Card[] };
  const lines = readFileSync(facesF, 'utf8').split('\n').filter((l) => l.startsWith('{')).map((l) => JSON.parse(l) as Line);
  const rows = buildRows(catalog, lines);
  const out = {
    checked_on: catalog.generatedAt.slice(0, 10),
    source: 'GET /api/cards/catalog (focal now, read once) and macOS Vision face landmarks on the 2x card files (1x when the card is small_2x)',
    rule: 'src/lib/cards/holo-focal.ts holoFocalOf: across, the middle of the eyes and of the face rectangle; down, halfway between the eye line and the middle of the rectangle, less 1 / 1.26',
    rows,
  };
  writeFileSync(outF, JSON.stringify(out, null, 1) + '\n');
  console.log(`wrote ${outF}: ${rows.length} photos, ${rows.filter((r) => r.write).length} to write`);
}
