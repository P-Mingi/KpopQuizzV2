import { describe, expect, it } from 'vitest';

import { computeSpeed, median } from './speed';

import type { SongRef } from './dedupe';
import type { BtRunRow } from './speed';

const ref = (id: string, title: string, artist = 'ATEEZ', groupSlug: string | null = 'ateez'): [string, SongRef] => [id, { id, title, artist, groupSlug }];

/** One run per answer: `n` answers on a song, the first `right` of them correct. */
function answers(songId: string, n: number, right: number, ms = 2000, over: Partial<BtRunRow> = {}, kind = 'title'): BtRunRow[] {
  return Array.from({ length: n }, (_, i) => ({
    created_at: `2026-12-${String((i % 24) + 1).padStart(2, '0')}T10:00:00Z`,
    songs: [{ song_id: songId, kind, correct: i < right, ms: i < right ? ms : 9000 }],
    ...over,
  }));
}

describe('computeSpeed', () => {
  it('never counts artist questions, test runs or bots', () => {
    const refs = new Map([ref('a', 'BAD')]);
    const rows = [
      ...answers('a', 200, 200),
      ...answers('a', 50, 50, 100, {}, 'artist'),
      ...answers('a', 50, 50, 100, { is_test: true }),
      ...answers('a', 50, 50, 100, { user_agent_class: 'bot' }),
    ];
    const r = computeSpeed(rows, refs);
    expect(r.answers).toBe(200);
    expect(r.songs).toEqual([{ title: 'BAD', artist: 'ATEEZ', groupSlug: 'ateez', ms: 2000, rate: 1, listens: 200 }]);
    expect([r.from, r.to]).toEqual(['2026-12-01', '2026-12-24']);
  });

  it('publishes a song at 200 listens, not at 199', () => {
    const refs = new Map([ref('a', 'At'), ref('b', 'Under')]);
    const r = computeSpeed([...answers('a', 200, 150), ...answers('b', 199, 199, 500)], refs);
    expect(r.songs.map((s) => s.title)).toEqual(['At']);
    expect(r.answers).toBe(399);
  });

  it('takes the median of the correct answers only', () => {
    const refs = new Map([ref('a', 'BAD')]);
    const rows = [...answers('a', 101, 101, 1700), ...answers('a', 99, 0)];
    expect(computeSpeed(rows, refs).songs[0]).toMatchObject({ ms: 1700, listens: 200, rate: 0.505 });
    expect(median([1, 9, 3])).toBe(3);
    expect(median([1, 2, 3, 10])).toBe(3);
  });

  it('holds a song under 35% out of every list and names it for the admin; 35% is published', () => {
    const refs = new Map([ref('a', 'Chance'), ref('b', 'Floor'), ref('c', 'Easy')]);
    const r = computeSpeed([...answers('a', 200, 69, 100), ...answers('b', 200, 70, 3000), ...answers('c', 200, 190)], refs);
    expect(r.songs.map((s) => s.title)).toEqual(['Easy', 'Floor']);
    expect(r.hard?.title).toBe('Floor');
    expect(r.review.lowRate.map((s) => s.title)).toEqual(['Chance']);
    expect(r.heldIds.has('a')).toBe(true);
  });

  it('keeps the excluded songs out, every entry of them, heard or not', () => {
    const refs = new Map([ref('a', 'That Way', 'KATSEYE'), ref('a2', 'that way ', 'katseye'), ref('h', 'Hootie Frutti', 'KATSEYE'), ref('o', 'Touch', 'KATSEYE')]);
    const r = computeSpeed([...answers('a', 200, 200, 100), ...answers('a2', 200, 200, 100), ...answers('o', 200, 180)], refs);
    expect(r.songs.map((s) => s.title)).toEqual(['Touch']);
    expect(r.hard?.title).toBe('Touch');
    expect([...r.heldIds].sort()).toEqual(['a', 'a2', 'h']);
    expect(r.review.excluded).toEqual([{ artist: 'KATSEYE', title: expect.stringMatching(/that way/i), listens: 400 }]);
  });
});
