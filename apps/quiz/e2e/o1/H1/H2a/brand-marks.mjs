// Run O1, lot H2a (owner, 2026-10-25), redone by lot BRAND-OG-1 (owner, 2026-11-27: "the image on the right is not beautiful, it should be perfect"): the static share images of
// bunnyverse.org, in the family "Big mark" (BRAND-OG.md 2.3): a full-bleed ground, the white rabbit and the name big inside the centre square.
// The template is src/lib/og/big-mark.ts and the words and colours are src/lib/og/families.ts, the ones the og routes use too; this script only renders and writes the four files:
//   public/brand/hub/og-default.png     the hub home (the rabbit on the pink tile, "Bunny" + "verse")
//   public/brand/anime/og-default.png   OtakuQuiz home and its browse pages
//   public/brand/hub/og-daily.png       /daily
//   public/brand/hub/og-kpopcards.png   /kpopcards
// Same renderer as the routes (satori through @vercel/og), the faces of public/fonts (DM Sans 800) and public/fonts/og (Inter, M PLUS Rounded 1c, Unbounded), the rabbit of
// public/brand/og/rabbit-white.png (scripts/gen-og-rabbit.mjs). Run with tsx, which imports the TypeScript of the template:
//   pnpm tsx e2e/o1/H1/H2a/brand-marks.mjs            writes the files
//   pnpm tsx e2e/o1/H1/H2a/brand-marks.mjs --check    exit 1 when a file differs from a fresh render
// The hub's wordmark below is the wordmark of the site (HUB_WORDMARK_TAIL of src/lib/site/brand.ts, a test compares them); the icons and logos are scripts/gen-kpop-icons.mjs --site hub.
// e2e/o1/L1/brand-og.mjs (the first share images of the new sites) stays as it was.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { ImageResponse } from '@vercel/og';

const QUIZ = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..');
const PUBLIC = join(QUIZ, 'public');
const og = (name) => import(pathToFileURL(join(QUIZ, 'src', 'lib', 'og', name)).href);
const { bigMarkTree } = await og('big-mark.ts');
const { ogFamily } = await og('families.ts');
const { ogFontsAt, rabbitDataUriAt } = await og('assets.ts');

const SITES = {
  hub: {
    head: 'Bunny', tail: 'verse', ink: '#1F1B17', accent: '#D13A6E',
    line: 'One account for the fan quiz sites',
  },
  anime: {
    head: 'Otaku', tail: 'Quiz', ink: '#1F1B17', accent: '#C2410C',
    line: 'Anime quizzes made by fans',
  },
};

// What is drawn is what the site is called: the family specs carry the same head, tail and line as the table above, or the script stops.
for (const [site, family] of [['hub', 'hub'], ['anime', 'anime']]) {
  const s = SITES[site];
  const [first] = ogFamily(family).title.lines;
  if (first[0].text !== s.head || first[1].text !== s.tail || ogFamily(family).sub.text !== s.line) throw new Error(`families.ts drifted from the wordmark of ${site}`);
  // The hub's accent is its tail ink (the pink of "verse"): the literal of the table above is checked against what is drawn (final review gap 3). OtakuQuiz's accent is its ground, not its tail.
  if (site === 'hub' && first[1].ink.toUpperCase() !== s.accent.toUpperCase()) throw new Error(`families.ts draws the tail of ${site} in ${first[1].ink}, the table says ${s.accent}`);
}

const FILES = [
  ['hub', 'og-default.png', 'hub'],
  ['anime', 'og-default.png', 'anime'],
  ['hub', 'og-daily.png', 'daily'],
  ['hub', 'og-kpopcards.png', 'kpopcards'],
];

async function render(family) {
  const node = bigMarkTree(ogFamily(family), { rabbit: rabbitDataUriAt(QUIZ) });
  const fonts = ogFontsAt(QUIZ).map((f) => ({ ...f }));
  return Buffer.from(await new ImageResponse(node, { width: 1200, height: 630, fonts }).arrayBuffer());
}

const check = process.argv.includes('--check');
let differs = 0;
for (const [site, name, family] of FILES) {
  const file = join(PUBLIC, 'brand', site, name);
  const png = await render(family);
  let have = null;
  try { have = readFileSync(file); } catch { /* missing */ }
  if (check) {
    if (!have || !have.equals(png)) { differs += 1; console.log(`differs: public/brand/${site}/${name}`); }
  } else {
    writeFileSync(file, png);
    console.log(`wrote public/brand/${site}/${name} (${png.length} bytes)`);
  }
}
if (check) { console.log(`brand marks check, differing files: ${differs}`); process.exit(differs ? 1 : 0); }
