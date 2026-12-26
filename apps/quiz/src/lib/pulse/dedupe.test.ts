import { describe, expect, it } from 'vitest';

import { mergeSongs, sameTitleApart } from './dedupe';
import { computeSpeed } from './speed';

import type { SongRef, SongTally } from './dedupe';

const ref = (id: string, title: string, artist: string): [string, SongRef] => [id, { id, title, artist, groupSlug: null }];
const tally = (listens: number, ms: number): SongTally => ({ listens, correct: listens, ms: Array<number>(listens).fill(ms) });

describe('mergeSongs', () => {
  it('merges the entries of one artist and title, ignoring case and extra spaces, and keeps versions apart', () => {
    const refs = new Map([ref('1', 'BOOMPALA', 'LE SSERAFIM'), ref('2', ' Boompala ', 'Le  Sserafim'), ref('3', 'BOOMPALA (feat. X)', 'LE SSERAFIM')]);
    const out = mergeSongs(new Map([['1', tally(10, 1000)], ['2', tally(30, 3000)], ['3', tally(5, 1000)]]), refs);
    expect(out.map((s) => [s.title, s.listens, s.ids.length])).toEqual([[' Boompala ', 40, 2], ['BOOMPALA (feat. X)', 5, 1]]);
  });

  it('merges a shared song of the closed list under both artists', () => {
    const refs = new Map([ref('1', 'ICONIC BY MISTAKE', 'LE SSERAFIM'), ref('2', 'Iconic by Mistake', 'KATSEYE')]);
    const out = mergeSongs(new Map([['1', tally(10, 1000)], ['2', tally(20, 1000)]]), refs);
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ artist: 'LE SSERAFIM, KATSEYE', listens: 30 });
  });

  it('never merges the same title of two artists, and lists it', () => {
    const refs = new Map([ref('1', 'Fantastic Baby', 'BIGBANG'), ref('2', 'Fantastic Baby', 'Someone')]);
    const out = mergeSongs(new Map([['1', tally(10, 1000)], ['2', tally(20, 1000)]]), refs);
    expect(out).toHaveLength(2);
    expect(sameTitleApart(out)).toEqual([{ title: 'Fantastic Baby', artists: ['BIGBANG', 'Someone'] }]);
  });

  it('reads the 200 listen threshold and the median after the merge', () => {
    const refs = new Map([ref('1', 'flower', 'JISOO'), ref('2', 'FLOWER', 'Jisoo')]);
    const run = (id: string, ms: number) => ({ created_at: '2026-12-02T00:00:00Z', songs: [{ song_id: id, kind: 'title', correct: true, ms }] });
    const rows = [...Array.from({ length: 100 }, () => run('1', 1000)), ...Array.from({ length: 101 }, () => run('2', 3000))];
    const r = computeSpeed(rows, refs);
    expect(r.songs).toHaveLength(1);
    expect(r.songs[0]).toMatchObject({ listens: 201, ms: 3000 });
    expect(r.review.merged).toEqual([{ artist: 'Jisoo', title: 'FLOWER', entries: 2, listens: 201 }]);
  });
});
