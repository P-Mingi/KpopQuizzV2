// SEO-2 R1-G8 (rulebook 11.2): the /q/ pages whose head SEO-2A changes through the widened generic-title test (A7-01) are listed for one manual
// IndexNow submission, because their lastmod does not move. A page is listed when the widened test calls its title generic, the narrow test of
// main did not, and its head is not frozen. Fixtures use invented titles; mingi is the only handle.
import { describe, expect, it } from 'vitest';

import { listedUrls } from '@/app/api/indexnow/route';

import { retitledBySeo2a, retitledList, retitledListText } from './retitled-list';

const CSV = [
  'slug,title,group_name,group_slug,fandom_name',
  'katseye,Katseye,KATSEYE,katseye,EYEKON', // the bare name: widened only, listed
  'katseye-quiz-2,KATSEYE quiz 2,KATSEYE,katseye,EYEKON', // a number: widened only, listed
  'eyekon-quiz,EYEKON quiz,KATSEYE,katseye,EYEKON', // the fandom with a quiz word: widened only, listed
  'katseye-quiz,KATSEYE quiz,KATSEYE,katseye,EYEKON', // the narrow form: main already qualified it, not listed
  'katseye-debut-era,KATSEYE debut era,KATSEYE,katseye,EYEKON', // a specific title: unchanged, not listed
  'illit-quiz,ILLIT Quiz,ILLIT,illit,GLLIT', // frozen (top-clicks-freeze.ts): unchanged in SEO-2A
  '"mingi-trivia","ATEEZ trivia",ATEEZ,ateez,ATINY', // quoted cells: widened only, listed
].join('\n');

describe('R1-G8: the retitled /q/ pages of SEO-2A', () => {
  it('lists the widened-only generic titles, never the narrow ones main already changed, the specific ones or a frozen page', () => {
    expect(retitledList(CSV)).toEqual({ slugs: ['eyekon-quiz', 'katseye', 'katseye-quiz-2', 'mingi-trivia'], total: 7 });
    expect(retitledBySeo2a({ slug: 'illit-quiz', title: 'ILLIT', groupName: 'ILLIT', groupSlug: 'illit', fandomName: 'GLLIT' })).toBe(false);
  });

  it('prints one absolute URL per line after two comment lines, the body the IndexNow route takes with mode=urls', () => {
    const text = retitledListText(CSV);
    expect(text.split('\n').slice(0, 2).every((l) => l.startsWith('# '))).toBe(true);
    expect(listedUrls(text)).toEqual(['eyekon-quiz', 'katseye', 'katseye-quiz-2', 'mingi-trivia'].map((s) => `https://kpopquiz.org/q/${s}`));
  });

  it('a CSV without a needed column is refused, never read as no page', () => {
    expect(() => retitledList('slug,title\nkatseye,Katseye')).toThrow(/group_name/);
  });
});
