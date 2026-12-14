// CARDS-DESIGN-2: the Era plate shows the YEAR of the photo; no full date may leave the server (pure buildCatalog, no database).
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/supabase/server', () => ({ createServiceRoleClient: () => ({}) }));

import { buildCatalog, photoYearOf } from './catalog';
import { slimCard } from './ui-model';

const entities = [{ id: 'group:Q1', kind: 'group' as const, name: 'Aurora', group_id: null, debut_year: 2016, sort_key: 'aurora', lock_reasons: null }];
const photoRow = (id: number, event: string | null) => ({
  id, slot: 1, source: 'commons' as const, source_page: 'p', author: 'A', author_url: null, licence: 'CC BY 4.0', licence_url: 'l', share_alike: false, modified: 'm',
  focal_x: 50, focal_y: 30, storage_path: 'aurora', source_path: null, file_focal_x: 50, file_focal_y: 30, small_2x: false, event_date: event,
});
const cardRow = (n: number, photo: number) => ({ card_no: n, num: `BV1-${String(n).padStart(4, '0')}`, entity_id: 'group:Q1', rarity: 'C' as const, edition: 'std' as const, photo_id: photo, part: 0, small_2x: false });

describe('the year of a photo', () => {
  it('photoYearOf keeps the year only, and null for anything that is not a plausible date', () => {
    expect(photoYearOf('2018-07-14')).toBe(2018);
    expect(photoYearOf(null)).toBeNull();
    expect(photoYearOf(undefined)).toBeNull();
    expect(photoYearOf('')).toBeNull();
    expect(photoYearOf('July 2018')).toBeNull();
    expect(photoYearOf('1850-01-01')).toBeNull();
  });
  it('a card whose photo has an event date carries photoYear, a card without one carries none (the plate falls back to the debut year)', () => {
    const cat = buildCatalog([cardRow(1, 1), cardRow(2, 2)] as never, entities as never, [photoRow(1, '2018-07-14'), photoRow(2, null)] as never, 'now', 'https://x.supabase.co');
    expect(cat.cards[0]!.photoYear).toBe(2018);
    expect('photoYear' in cat.cards[1]!).toBe(false);
    expect(cat.cards[1]!.debutYear).toBe(2016);
  });
  it('no full date leaves the server: the payload and the slim card hold the year, never the date', () => {
    const cat = buildCatalog([cardRow(1, 1)] as never, entities as never, [photoRow(1, '2018-07-14')] as never, 'now', 'https://x.supabase.co');
    expect(JSON.stringify(cat)).not.toContain('2018-07-14');
    expect(JSON.stringify(cat)).not.toContain('event_date');
    const slim = slimCard(cat.cards[0] as never);
    expect(slim.photoYear).toBe(2018);
    expect(JSON.stringify(slim)).not.toMatch(/\d{4}-\d{2}-\d{2}/);
  });
});
