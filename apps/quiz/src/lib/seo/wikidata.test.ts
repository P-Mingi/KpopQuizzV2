// SEO-2 S2/S3: the entity type follows the act. A soloist is a Person, a group or duo a MusicGroup; the ids come from the generations file (never typed).
import { describe, expect, it } from 'vitest';

import { groupGeneration } from '@/lib/generations/generations';
import { quizAbout } from '@/lib/seo/quiz-jsonld';
import { isSoloist, musicGroupEntity } from '@/lib/seo/wikidata';

import data from '@/lib/generations/group-generations.json';

const SOLO_SLUGS = Object.entries((data as { groups?: Record<string, { unlabelled?: string }> }).groups ?? (data as Record<string, { unlabelled?: string }>))
  .filter(([, v]) => v && typeof v === 'object' && v.unlabelled === 'solo')
  .map(([k]) => k);

describe('musicGroupEntity: the type follows the act', () => {
  it('every soloist of the generations file is a Person with its Wikidata item, never a MusicGroup', () => {
    expect(SOLO_SLUGS.length).toBeGreaterThan(10);
    for (const slug of SOLO_SLUGS) {
      const e = musicGroupEntity(slug, slug);
      if (!e) continue;
      expect(e['@type'], slug).toBe('Person');
      expect(isSoloist(slug), slug).toBe(true);
    }
    expect(musicGroupEntity('iu', 'IU')).toMatchObject({ '@type': 'Person', name: 'IU' });
  });

  it('a group stays a MusicGroup; a soloist with no item still is a Person in the quiz about', () => {
    expect(groupGeneration('illit')?.unlabelled).toBeNull();
    expect(musicGroupEntity('illit', 'ILLIT')?.['@type']).toBe('MusicGroup');
    expect(quizAbout('iu', 'IU').about?.['@type']).toBe('Person');
    expect(quizAbout('illit', 'ILLIT').about?.['@type']).toBe('MusicGroup');
  });
});
