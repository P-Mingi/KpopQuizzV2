// BV2-c (lot BUNNYVERSE-CONTENT-2, 2026-12-14): the site text uses straight apostrophes and straight double quotes.
// This guard reads EVERY text file under apps/quiz/src and apps/quiz/public (code, comments, tests, JSON, HTML, MD, TXT,
// fixtures) and fails when one of the four curly characters comes back:
//   U+2018 and U+2019 (single quotes, the curly apostrophe), U+201C and U+201D (double quotes),
// written as the character itself, as a "\uXXXX" escape, or as an HTML entity that draws it (&rsquo; &lsquo; &ldquo; &rdquo;
// and their numeric forms). Comments are not shown to anyone, but the guard covers them too: one rule with no exception
// is simpler to keep than a parser that tells a comment from a string.
// The files below must keep the character to work (an input normalizer, a glyph set, a test of a normalizer). Each has a
// reason, and the guard fails when a listed file no longer holds the character, so the list never goes stale.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

const APP = fileURLToPath(new URL('../../../', import.meta.url));
// Built from code points so this file never holds the characters it forbids.
const CURLY = '\\u2018\\u2019\\u201C\\u201D'.replace(/\\u([0-9A-F]{4})/g, (_m, h: string) => String.fromCharCode(parseInt(h, 16)));
const ESCAPE = '\\\\u(2018|2019|201[cCdD])';
const FORMS = new RegExp(
  `[${CURLY}]|${ESCAPE}|&(?:rsquo|lsquo|ldquo|rdquo|#8216|#8217|#8220|#8221|#x2018|#x2019|#x201[cdCD]);`,
);

const KEPT: Readonly<Record<string, string>> = {
  'src/lib/insta/ai/draft.ts': 'the check that rejects an AI draft holding curly quotes: the regex must name them',
  'src/lib/insta/ai/ai.test.ts': 'the test of that check: its input must hold curly quotes',
  'src/lib/trivia/fact-quality.ts': 'the regex accepts both the straight and the curly apostrophe of "you\'re right" in user-written facts',
  'src/lib/trivia/fact-quality.test.ts': 'the test of that regex: its input must hold the curly apostrophe',
  'src/lib/soundtrack-album.test.ts': 'the album classifier reads titles from the music catalog, which holds curly apostrophes: its test input must too',
  'src/lib/og/families.ts': 'the share-image text filter keeps these four characters in the glyph set the fonts cover, so it must name them',
  'src/lib/seo/prod-crawl.ts': 'the audit crawler decodes the HTML entities of other sites\' pages, so the table must give the curly characters back',
  'src/lib/seo/prod-crawl-counts.ts': 'the crawler\'s word regex must match words written with the curly apostrophe in crawled pages',
  'src/lib/dle/step-value-fr.ts': 'the key "Tohru\\u2019s friends" must equal the stored step value, which can use the curly apostrophe (the straight twin sits next to it)',
  'src/lib/community/filters/grooming.ts': 'the contact detector skips the straight and the curly apostrophe between letters, so it must name the curly one',
  'src/lib/community/filters/safety.ts': 'the quoted-speech regex of the moderation filter must match the curly double quotes users type',
  'src/lib/community/slugs.ts': 'the slug maker drops the straight and the curly apostrophe of a typed name, so the regex must name the curly one',
  'src/lib/search/group-match.ts': 'the alias key drops the curly apostrophe of typed group names (Girls\\u2019 Generation)',
  'src/lib/search/group-match.test.ts': 'the test of that alias key: its input must hold the curly apostrophe',
  'src/lib/community/sql/am02.test.ts': 'a check that the seed holds no curly quote: the regex must name them',
  'src/lib/daily-hub.test.ts': 'a check that the copy holds no curly quote: the regex must name them',
  'src/lib/groups/play-formats.test.ts': 'a check that the copy holds no curly quote: the regex must name them',
  'src/lib/ux-v1/p10/device-runs.test.ts': 'a check that the copy holds no curly quote: the regex must name them',
};

const SKIP_EXT = /\.(png|jpe?g|gif|webp|avif|ico|svg|woff2?|ttf|otf|eot|mp3|mp4|webm|ogg|wav|pdf|zip|gz|map)$/i;

function walk(dir: string, out: string[]): string[] {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name === '.next') continue;
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) walk(p, out);
    else if (!SKIP_EXT.test(name)) out.push(p);
  }
  return out;
}

function offenders(): Map<string, number> {
  const found = new Map<string, number>();
  for (const root of ['src', 'public']) {
    for (const file of walk(join(APP, root), [])) {
      const text = readFileSync(file, 'utf8');
      if (text.includes('\u0000')) continue;
      const lines = text.split('\n');
      const hits = lines.filter((l) => FORMS.test(l)).length;
      if (hits > 0) found.set(relative(APP, file).split('\\').join('/'), hits);
    }
  }
  return found;
}

describe('straight quotes and apostrophes (BV2-c)', () => {
  const found = offenders();

  it('no file under apps/quiz/src or apps/quiz/public holds a curly quote or apostrophe, except the kept files', () => {
    const stray = [...found.keys()].filter((f) => !(f in KEPT) && f !== 'src/lib/copy/straight-quotes.test.ts');
    expect(stray, `use the straight character (or list the file in KEPT with its reason): ${stray.join(', ')}`).toEqual([]);
  });

  it('every kept file still needs its exception, and says why', () => {
    for (const [file, reason] of Object.entries(KEPT)) {
      expect(reason.length, file).toBeGreaterThan(20);
      expect(found.has(file), `${file} no longer holds a curly character: remove it from KEPT`).toBe(true);
    }
  });
});
