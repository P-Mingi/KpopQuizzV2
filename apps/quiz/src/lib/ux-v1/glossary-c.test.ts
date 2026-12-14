// UX-1 lot C, the glossary (prototype C table, prototype D "Passport" row): "Blind test" in two words wherever the
// player reads it on the lot C screens (bar and footer, group hubs, /live and /join, the blind test pages, ranked, search,
// the passport, the live feed), the /leaderboard meta without "fandom war map", the hub line to #fandoms. The game and its
// end (lot A) and the home (lot UX-2) are not in this list. The URLs keep their slug (/blindtest), the code its keys.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

const read = (rel: string): string => readFileSync(fileURLToPath(new URL(`../../${rel}`, import.meta.url)), 'utf8');

// lib/ux-v1/a0/nav.ts is not in the list: the kpopquiz.org bars say "Blind test" since T5 (kpop-tabbar-t5.test.ts), the
// other sites keep their own bar (SHARED_TAB_ITEMS, their owners' words).
const LOT_C = [
  'components/layout/ux-v1/ux-footer.tsx',
  'components/group/ux-v1/hub.tsx',
  'lib/ux-v1/p3/model.ts',
  'lib/ux-v1/p3/growth.ts',
  'app/(site)/live/page.tsx',
  'app/(site)/join/page.tsx',
  'app/(site)/join/[code]/page.tsx',
  'components/live/join-page.tsx',
  'components/live/phone.tsx',
  'components/live/client.ts',
  'components/live/stage.tsx',
  'app/(site)/blindtest/page.tsx',
  'components/blindtest/ux-v1/hub.tsx',
  'components/blindtest/ux-v1/hub-v12.tsx',
  'components/blindtest/ux-v1/islands.tsx',
  'components/blindtest/ux-v1/theme-page.tsx',
  'components/blindtest/ux-v1/group-page.tsx',
  'components/blindtest/ux-v1/mode-page.tsx',
  'components/blindtest/ux-v1/landing.tsx',
  'app/(site)/blindtest/ranked/page.tsx',
  'app/(site)/blindtest/leaderboard/page.tsx',
  'components/ranked/ux-v1/card.tsx',
  'app/(site)/kpop-demon-hunters-quiz/page.tsx',
  'components/search/ux-v1/search-results.tsx',
  'components/profile/ux-v1/passport.tsx',
  'lib/ux-v1/p10/passport-model.ts',
  'lib/ux-v1/p10/passport-data.ts',
  'app/api/activity/recent/route.ts',
  'components/leaderboard/ux-v1/leaderboard.tsx',
  'components/leaderboard/ux-v1/panes.tsx',
  'components/leaderboard/ux-v1/points.tsx',
  'components/leaderboard/ux-v1/around.tsx',
  'app/(site)/leaderboard/page.tsx',
  'lib/daily-hub.ts',
];

/** Comments out, then every string literal and JSX text that says blindtest as a word a player reads: a path
 *  (/blindtest...), a slug or key (blindtest, daily-blindtest), a log tag ([blindtest]) is not a word. */
const stripComments = (src: string): string => src
  .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '))
  .replace(/(^|[^:"'`\\])\/\/.*$/gm, '$1');

function shownBlindtest(src: string): string[] {
  const code = stripComments(src);
  const out: string[] = [];
  for (const m of code.matchAll(/'([^'\n]*)'|`([^`\n]*)`|"([^"\n]*)"|>([^<>{}\n]+)</g)) {
    const t = m[1] ?? m[2] ?? m[3] ?? m[4] ?? '';
    if (/^[a-z0-9_.:/-]+$/.test(t)) continue; // a key, a slug or a path: one lowercase token, never a sentence
    for (const w of t.matchAll(/(^|[^/\-_[\w.])([Bb]lindtests?)(?![\w\-/_\]])/g)) {
      out.push(`${w[2]} in "${t.slice(0, 80)}"`);
    }
  }
  return out;
}

describe('UX-1 C glossary: Blind test, two words', () => {
  it('the scan sees a shown word and skips paths, keys and tags', () => {
    expect(shownBlindtest(`const a = 'Play the blindtest'; const b = <h3>Blindtest of the day</h3>;`)).toHaveLength(2);
    expect(shownBlindtest(`href="/blindtest/group-bts" key: 'blindtest' tags: ['daily-blindtest'] '[blindtest] read failed' x={\`\${o}\${slots.blindtest.href}\`} // the blindtest`)).toEqual([]);
  });

  for (const rel of LOT_C) {
    it(`${rel} shows no "blindtest"`, () => {
      expect(shownBlindtest(read(rel))).toEqual([]);
    });
  }
});

describe('UX-1 C glossary: the leaderboard (tab Fandoms)', () => {
  it('/leaderboard keeps its title and canonical; its meta says fandom leaderboard, not fandom war map', () => {
    const src = stripComments(read('app/(site)/leaderboard/page.tsx'));
    const meta = src.slice(src.indexOf('export const metadata'), src.indexOf('export default'));
    expect(meta).toContain("title: 'K-pop Fandom Leaderboard: Who Wins This Week'");
    expect(meta).toContain("canonical: '/leaderboard'");
    const description = 'See which K-pop fandom leads this week on the fandom leaderboard, follow the top players and quiz creators, and climb the ranked season.';
    expect(meta.split(description).length - 1).toBe(2);
    expect(description.length).toBeLessThanOrEqual(160);
    expect(meta).not.toMatch(/fandom war/i);
  });

  it('the group hub line says the fandom leaderboard and links #fandoms', () => {
    const src = read('components/group/ux-v1/hub.tsx');
    expect(src).toContain('on this week&apos;s fandom leaderboard. <UxLink href="/leaderboard#fandoms">See the full board</UxLink>');
    expect(src).not.toContain('See the war');
  });
});
