// INSTA-1 integration: the birthday post as the owner rules it. Only bday-2 is drawn; a photo (credited) or the text version of the same card;
// day and month only, never a year or an age; the usable list (adults, alive, no flag, two sources) is the database function's job (insta-sql.test.ts).
// Every name and date below is invented.
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';

import { composeCaption, compose } from '../compose';
import { BIRTHDAY, like } from '../compose/fixtures';
import { birthdayPayloadIsClean } from '../contract';
import { assertCleanPayload, RenderRefused } from '../render/guards';
import { renderJpeg } from '../render/render';
import { frameToStory } from '../compose/story-frame';

const PHOTO = { dataUri: `data:image/png;base64,${Buffer.from('x').toString('base64')}`, credit: 'Photo: Invented Author, CC BY, via Wikimedia Commons' };

describe('birthday post', () => {
  it('the caption carries the day and the month and nothing about the year or the age', () => {
    const c = composeCaption(like('birthday', BIRTHDAY, 'story'));
    expect(c.text).toContain('7 December');
    expect(c.text).not.toMatch(/\b(19|20)\d{2}\b|years? old|\bage\b|turns?\b|born/i);
    expect(c.hashtags.length).toBeLessThanOrEqual(5);
  });

  it('without an approved photo the card is the text version of the same template; with one, the photo slot carries it and its credit', () => {
    const none = compose(like('birthday', BIRTHDAY, 'story'), { mode: 'kit' }).slides[0]!.spec;
    expect(none).toMatchObject({ template: 'birthday', input: { slot: { mode: 'none' }, dayMonth: '7 December' } });
    const withPhoto = compose(like('birthday', BIRTHDAY, 'story'), { mode: 'kit', photo: PHOTO }).slides[0]!.spec;
    expect(withPhoto).toMatchObject({ template: 'birthday', input: { slot: { mode: 'photo', photo: { credit: PHOTO.credit } } } });
    expect(compose(like('birthday', BIRTHDAY, 'story'), { mode: 'canva' }).slides[0]!.spec).toMatchObject({ input: { slot: { mode: 'transparent' } } });
  });

  it('only bday-2 is drawn: another board in the row falls back to bday-2 and says so', () => {
    expect(compose(like('birthday', BIRTHDAY, 'story', { template: 'bday-4-photocard' }), { mode: 'kit' }).warnings).toHaveLength(1);
    expect(compose(like('birthday', BIRTHDAY, 'story', { template: 'bday-2-bunnypop' }), { mode: 'kit' }).warnings).toEqual([]);
  });

  it('no year, no age, no birth key can reach a render: the payload has none, and the renderer refuses one', () => {
    expect(birthdayPayloadIsClean(BIRTHDAY)).toBe(true);
    expect(birthdayPayloadIsClean({ ...BIRTHDAY, birthYear: 1999 } as never)).toBe(false);
    for (const k of ['birthYear', 'birth_date', 'age', 'born', 'dateOfBirth']) {
      expect(() => assertCleanPayload({ name: 'Seora', [k]: 1 })).toThrow(RenderRefused);
    }
  });

  it('both variants draw to a real JPEG, and the Story is the same card centred on 1080x1920', async () => {
    for (const slot of [{ mode: 'none' as const }, { mode: 'placeholder' as const }]) {
      const spec = { template: 'birthday' as const, input: { name: 'Seora', dayMonth: '7 December', group: 'LUMINA', wishLine: 'Leave your wishes below', path: 'kpopquiz.org/lumina-quiz', slot } };
      const jpeg = await renderJpeg(spec);
      expect(await sharp(jpeg).metadata()).toMatchObject({ width: 1080, height: 1350 });
      expect(await sharp(await frameToStory(jpeg)).metadata()).toMatchObject({ width: 1080, height: 1920 });
    }
  }, 60000);
});
