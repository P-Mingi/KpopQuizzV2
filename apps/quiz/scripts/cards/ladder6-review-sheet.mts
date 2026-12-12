// Bunnyverse Cards, lot CARDS-LADDER-6: the review sheet of the owner (D7), written from the committed 143 file and out/ladder6/plan.json.
// One HTML file: the fallback pairs side by side (the photo of the first row and the second framing of it), the photos with a doubt (look 3 of a new
// file, a Gold of a group), each with its thumbnail (a Commons link), subject, proposed edition, reason and Commons page. Never a birth date or an age.
//   tsx scripts/cards/ladder6-review-sheet.mts <output.html>
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../..');
const sql = readFileSync(path.join(REPO, 'docs/pending-migrations/cards/143-ladder6.sql'), 'utf8');
const data = JSON.parse(/\$l6\$([\s\S]*)\$l6\$/.exec(sql)![1]!) as { units: any[] };
const esc = (s: unknown): string => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const fileOf = (page: string): string => decodeURIComponent(page.replace(/^.*\/wiki\/File:/, ''));
const thumb = (page: string, w = 220): string => `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(fileOf(page))}?width=${w}`;
const cell = (page: string, label: string): string => `<td><a href="${esc(page)}"><img loading="lazy" src="${esc(thumb(page))}" width="220" alt="${esc(label)}"></a><br><small>${esc(label)}</small></td>`;

const pairs: string[] = [];
const doubts: string[] = [];
for (const u of data.units) {
  const by = new Map<string, any>(u.add.map((a: any) => [a.key, a]));
  for (const e of u.editions) {
    const a = by.get(e.photo);
    if (!a) continue;
    if (a.twin) {
      const how = a.zoom ? `zoom ${a.zoom}, focal point ${a.fx}/${a.fy}` : `centre shift, focal point ${a.fx}/${a.fy}`;
      pairs.push(`<tr><td>${esc(u.entity)}</td><td>${esc(e.rarity)}</td>${cell(a.page, 'the first row (full window)')}${cell(a.page, `second framing: ${how}`)}<td>Same photo, a second card with another framing (owner yes 2026-12-10). The card shows ${a.zoom ? 'a closer crop' : 'the other side of the photo'}.</td></tr>`);
    } else if (a.quality <= 3 || u.entity.startsWith('group:')) {
      doubts.push(`<tr><td>${esc(u.entity)}</td><td>${esc(e.rarity)}</td>${cell(a.page, a.event ?? 'new photo')}<td>${u.entity.startsWith('group:') ? 'A group Gold: check the whole group is in the window.' : 'Eye review look 3 (acceptable): check the face is sharp and centred.'}</td></tr>`);
    }
  }
}
const html = `<!doctype html><meta charset="utf-8"><title>Ladder 6 review sheet</title><style>body{font:14px system-ui;margin:24px}table{border-collapse:collapse}td,th{border:1px solid #ccc;padding:6px;vertical-align:top}img{display:block}</style>
<h1>Ladder 6: fallback pairs and doubts</h1>
<p>${pairs.length} fallback rows and ${doubts.length} photos with a doubt. Thumbnails load from Commons.</p>
<h2>Fallback pairs</h2><table><tr><th>Subject</th><th>Edition</th><th>First row</th><th>Second framing</th><th>Reason</th></tr>${pairs.join('')}</table>
<h2>Doubts</h2><table><tr><th>Subject</th><th>Edition</th><th>Photo</th><th>Reason</th></tr>${doubts.join('')}</table>`;
const outFile = process.argv[2];
if (!outFile) throw new Error('usage: ladder6-review-sheet.mts <output.html>');
writeFileSync(outFile, html);
console.log(`wrote ${outFile}: ${pairs.length} pairs, ${doubts.length} doubts`);
