// SEO-2B, A1-04 and A4-03 (rulebook 2.5): the CORTIS hub writes the official stylization before and after the owner renames the groups row "Cortis" to
// "CORTIS" on the merge day: the head is the same in both states, and the row's name wins once it says anything else.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it, vi } from 'vitest';

import { groupGeneration } from '@/lib/generations/generations';

import { officialGroupName, officialNameSources, withOfficialName } from './official-name';

import type { Group } from '@/lib/db/types';

vi.mock('@/lib/ux-v1/p3/data', () => ({ getHubQuizzes: async () => [] }));

const group = (name: string, fandom = 'FANDOM'): Group => ({
  id: 2, name, slug: 'cortis', fandom_name: fandom, display_color: '#111111', text_color: '#ffffff', logo_url: null, quiz_count: 15, total_plays: 100,
  seo_intro: null, is_custom: false, needs_review: false, created_by_user: false, created_at: '2025-08-18T00:00:00Z', generation: null,
});

describe('official stylization', () => {
  it('changes the letter case only, and only for the same word', () => {
    expect(officialGroupName('cortis', 'Cortis')).toBe('CORTIS');
    expect(officialGroupName('cortis', 'CORTIS')).toBe('CORTIS');
    expect(officialGroupName('cortis', 'cortis ')).toBe('CORTIS');
    expect(officialGroupName('cortis', 'Cortis Official')).toBe('Cortis Official');
    expect(officialGroupName('illit', 'ILLIT')).toBe('ILLIT');
    expect(officialGroupName('aespa', 'aespa')).toBe('aespa');
    const g = group('CORTIS');
    expect(withOfficialName(g)).toBe(g);
  });
  it('names two agreeing sources, one of them Wikidata', () => {
    const s = officialNameSources('cortis');
    expect(s.length).toBeGreaterThanOrEqual(2);
    expect(s.some((u) => u.startsWith('https://www.wikidata.org/wiki/Q'))).toBe(true);
  });
  it('reads the Wikidata item from the generations file, types no QID, and cites no page whose owner is not shown (check S2B-ADV-07)', () => {
    const s = officialNameSources('cortis');
    const q = groupGeneration('cortis')?.wikidata;
    expect(q).toMatch(/^Q\d+$/);
    expect(s).toContain(`https://www.wikidata.org/wiki/${q}`);
    expect(s).toContain('https://en.wikipedia.org/wiki/Cortis');
    expect(s.some((u) => u.includes('cortisofficial'))).toBe(false);
    const code = readFileSync(fileURLToPath(new URL('./official-name.ts', import.meta.url)), 'utf8');
    expect(code).not.toMatch(/\bQ\d{3,}\b/);
  });
});

describe('the CORTIS hub head, before and after the rename of the row', () => {
  const meta = async (g: Group) => {
    const { generateGroupQuizMetadata } = await import('@/app/(site)/[slug]/group-quiz-page');
    const m = generateGroupQuizMetadata(g, 3, 15);
    return { title: String(m.title), description: String(m.description), og: m.openGraph };
  };
  it('is the same for "Cortis" and "CORTIS", and says CORTIS and K-pop (audit A4-03)', async () => {
    const before = await meta(group('Cortis'));
    const after = await meta(group('CORTIS'));
    expect(before).toEqual(after);
    expect(before.title).toBe('CORTIS Quiz: 15 Free K-pop Tests, Easy to Hard');
    expect(before.description).toBe('Play 15 free CORTIS quizzes for K-pop fans, from easy to hard: members, songs and their debut era. Free to play, no sign-up needed.');
    expect(before.og).toMatchObject({ title: 'CORTIS Quiz | KpopQuiz', description: '15 free CORTIS quizzes. Can you pass them all?' });
    expect(JSON.stringify(before)).not.toContain('Cortis');
  });
  it('takes the fandom word from the row once the owner sets a real one', async () => {
    expect((await meta(group('CORTIS', 'COER'))).title).toBe('CORTIS Quiz: 15 Free K-pop Tests for COER');
  });
  it('the hub route renders the hub with the official name too (its H1, intro and JSON-LD read the same group)', () => {
    const page = readFileSync(fileURLToPath(new URL('../../app/(site)/[slug]/page.tsx', import.meta.url)), 'utf8');
    expect(page).toContain('GroupHubV11({ group: withOfficialName(group) })');
    expect(page).toContain('GroupQuizPage({ group: withOfficialName(group) })');
    // The share card of the hub (og:image) and the related-groups label of the flag-off page write it too.
    const og = readFileSync(fileURLToPath(new URL('../../app/api/og/group/[slug]/route.tsx', import.meta.url)), 'utf8');
    expect(og).toContain('const row = withOfficialName(');
    const related = readFileSync(fileURLToPath(new URL('../related-groups.ts', import.meta.url)), 'utf8');
    expect(related).toContain("'cortis': 'CORTIS'");
  });
});

// KQ-FIX-1 P3: (G)I-DLE is i-dle now (lib/groups/renamed.ts). The pages write the new name before and after the row is renamed.
describe('a renamed group', () => {
  it('is written i-dle whether the row holds the old name or the new one', () => {
    expect(officialGroupName('g-i-dle', '(G)I-DLE')).toBe('i-dle');
    expect(officialGroupName('g-i-dle', 'i-dle')).toBe('i-dle');
    expect(officialGroupName('g-i-dle', 'I-DLE')).toBe('i-dle');
    expect(withOfficialName({ slug: 'g-i-dle', name: '(G)I-DLE' }).name).toBe('i-dle');
  });
  it('leaves a row renamed to anything else as it is', () => {
    expect(officialGroupName('g-i-dle', 'Something Else')).toBe('Something Else');
  });
});
